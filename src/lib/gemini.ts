const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const SAFE_MODEL_RE = /^[a-zA-Z0-9._-]+$/;
const DEFAULT_MIN_REMAINING_MS = 1500;
const RETRY_NO_THINKING_MIN_MS = 2500;

export const CLUSTER_MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-4-hydrogen',
] as const;

export const ASK_MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
] as const;

const DEFAULT_MIN_BUDGET_BY_MODEL: Record<string, number> = {
  'gemini-4-hydrogen': 9000,
};

type ThinkingConfig = { thinkingLevel: 'minimal' } | { thinkingBudget: number };

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiCandidate {
  content?: { parts?: GeminiPart[] };
  finishReason?: string;
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: { blockReason?: string };
}

export interface GeminiJsonOptions<T> {
  models: readonly string[];
  systemInstruction: string;
  taskPrompt: string;
  untrustedData: string;
  temperature?: number;
  maxOutputTokens?: number;
  perModelTimeoutMs?: number;
  totalBudgetMs?: number;
  minRemainingBudgetByModel?: Record<string, number>;
  validate?: (raw: unknown) => T | null;
}

export interface GeminiJsonResult<T> {
  data: T;
  modelUsed: string;
}

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function hasGeminiKey(): boolean {
  return getApiKey() !== null;
}

function redactKey(text: string, apiKey: string): string {
  if (!apiKey) return text;
  return text.split(apiKey).join('[REDACTED]');
}

/**
 * Per-model thinkingConfig (verified in Wave 1 live probe):
 * - gemini-3.5-flash-lite requires thinkingLevel: 'minimal' (thinkingBudget: 0 returns HTTP 400)
 * - gemini-3-flash-preview / gemini-3.1-flash-lite(-preview) accept thinkingBudget: 0
 * - gemini-4-hydrogen and unknown models omit thinkingConfig
 */
export function getThinkingConfig(model: string): ThinkingConfig | undefined {
  const normalized = model.toLowerCase();
  if (normalized === 'gemini-3.5-flash-lite' || normalized.startsWith('gemini-3.5-flash-lite-')) {
    return { thinkingLevel: 'minimal' };
  }
  if (
    normalized === 'gemini-3-flash-preview' ||
    normalized === 'gemini-3.1-flash-lite' ||
    normalized === 'gemini-3.1-flash-lite-preview'
  ) {
    return { thinkingBudget: 0 };
  }
  return undefined;
}

export function resolveModelChain(defaults: readonly string[]): string[] {
  const override = process.env.GEMINI_MODEL?.trim();
  const raw = override && SAFE_MODEL_RE.test(override) ? [override, ...defaults] : [...defaults];
  return [...new Set(raw.filter((m) => SAFE_MODEL_RE.test(m)))];
}

/** Neutralize closing tags so untrusted text cannot break out of the XML fence. */
function fenceUntrustedData(raw: string): string {
  const neutralized = raw
    .replace(/<\/\s*untrusted_data\s*>/gi, '<\\/untrusted_data>')
    .replace(/<\s*untrusted_data\b/gi, '<\\untrusted_data');
  return `<untrusted_data>\n${neutralized}\n</untrusted_data>`;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

function extractTextSkippingThoughts(response: GeminiResponse): { text: string; finishReason?: string; blockReason?: string } {
  const blockReason = response.promptFeedback?.blockReason;
  const candidate = response.candidates?.[0];
  const finishReason = candidate?.finishReason;
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((part) => part.thought !== true && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('')
    .trim();
  return { text, finishReason, blockReason };
}

class RetryWithoutThinkingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetryWithoutThinkingError';
  }
}

class FatalAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FatalAuthError';
  }
}

async function invokeModel<T>(
  model: string,
  apiKey: string,
  opts: GeminiJsonOptions<T>,
  includeThinking: boolean,
  timeoutMs: number,
): Promise<T> {
  const thinkingConfig = includeThinking ? getThinkingConfig(model) : undefined;
  const generationConfig: Record<string, unknown> = {
    responseMimeType: 'application/json',
    temperature: opts.temperature ?? 0.1,
    maxOutputTokens: opts.maxOutputTokens ?? 4096,
  };
  if (thinkingConfig) {
    generationConfig.thinkingConfig = thinkingConfig;
  }

  const userText = `${opts.taskPrompt.trim()}\n\n${fenceUntrustedData(opts.untrustedData)}`;
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: opts.systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userText }],
        },
      ],
      generationConfig,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errPreview = redactKey((await res.text().catch(() => '')).slice(0, 240), apiKey);
    if (res.status === 401 || res.status === 403) {
      throw new FatalAuthError(`HTTP ${res.status}`);
    }
    if (res.status === 400 && thinkingConfig) {
      throw new RetryWithoutThinkingError(`HTTP 400 with thinkingConfig: ${errPreview}`);
    }
    throw new Error(`HTTP ${res.status}${errPreview ? ` (${errPreview.replace(/\s+/g, ' ')})` : ''}`);
  }

  const payload = (await res.json()) as GeminiResponse;
  const { text, finishReason, blockReason } = extractTextSkippingThoughts(payload);

  if (blockReason) {
    throw new Error(`Blocked (${blockReason})`);
  }
  if (finishReason === 'MAX_TOKENS') {
    throw new Error('Response truncated (MAX_TOKENS)');
  }
  if (finishReason && finishReason !== 'STOP') {
    throw new Error(`Unexpected finishReason (${finishReason})`);
  }
  if (!text) {
    throw new Error('Empty model response');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFences(text));
  } catch {
    throw new Error('Malformed JSON output');
  }

  if (opts.validate) {
    const validated = opts.validate(parsed);
    if (validated === null) {
      throw new Error('Schema validation failed');
    }
    return validated;
  }

  return parsed as T;
}

export async function callGeminiJson<T>(opts: GeminiJsonOptions<T>): Promise<GeminiJsonResult<T>> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const models = resolveModelChain(opts.models);
  if (models.length === 0) {
    throw new Error('No valid Gemini models configured');
  }

  const totalBudgetMs = opts.totalBudgetMs ?? 15_000;
  const perModelTimeoutMs = opts.perModelTimeoutMs ?? 10_000;
  const deadline = Date.now() + totalBudgetMs;
  const minBudgets = { ...DEFAULT_MIN_BUDGET_BY_MODEL, ...opts.minRemainingBudgetByModel };

  const failures: string[] = [];

  for (const model of models) {
    const remaining = deadline - Date.now();
    const minRequired = minBudgets[model] ?? DEFAULT_MIN_REMAINING_MS;
    if (remaining < minRequired) {
      failures.push(`${model}: skipped (budget ${Math.max(0, remaining)}ms < ${minRequired}ms)`);
      continue;
    }

    const attemptTimeout = Math.max(1000, Math.min(perModelTimeoutMs, remaining));
    try {
      const data = await invokeModel(model, apiKey, opts, true, attemptTimeout);
      return { data, modelUsed: model };
    } catch (error) {
      if (error instanceof FatalAuthError) {
        const msg = redactKey(error.message, apiKey);
        console.warn(`Gemini auth error on ${model}: ${msg}`);
        throw new Error(`Gemini authentication failed (${msg})`);
      }

      if (error instanceof RetryWithoutThinkingError) {
        const retryRemaining = deadline - Date.now();
        if (retryRemaining >= RETRY_NO_THINKING_MIN_MS) {
          try {
            const retryTimeout = Math.max(1000, Math.min(perModelTimeoutMs, retryRemaining));
            const data = await invokeModel(model, apiKey, opts, false, retryTimeout);
            return { data, modelUsed: model };
          } catch (retryError) {
            const retryMsg = redactKey(retryError instanceof Error ? retryError.message : 'Unknown error', apiKey);
            if (retryError instanceof FatalAuthError) {
              throw new Error(`Gemini authentication failed (${retryMsg})`);
            }
            failures.push(`${model} (no-thinking retry): ${retryMsg}`);
            console.warn(`Gemini ${model} retry failed: ${retryMsg}`);
            continue;
          }
        }
      }

      const message = redactKey(error instanceof Error ? error.message : 'Unknown error', apiKey);
      failures.push(`${model}: ${message}`);
      console.warn(`Gemini ${model} failed: ${message}`);
    }
  }

  throw new Error(`All Gemini models failed (${failures.join('; ')})`);
}
