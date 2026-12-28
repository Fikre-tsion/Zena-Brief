import { createHash } from 'node:crypto';
import { hasGeminiKey } from './gemini';
import type { Lang } from './sources';
import { getCachedTtsAudio, saveCachedTtsAudio } from './store';
import { buildAzureSsml, cleanTextForSpeech, normalizeForBroadcastSpeech } from './tts';
import { ensureWavBytes } from './wav';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

const TTS_MODEL_CHAIN = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
] as const;

const VOICE_MAP = {
  female: 'Kore',
  male: 'Orus',
} as const;

const AZURE_VOICE_MAP: Record<Lang, Record<'female' | 'male', string>> = {
  am: {
    female: 'am-ET-MekdesNeural',
    male: 'am-ET-AmehaNeural',
  },
  en: {
    female: 'en-US-AvaNeural',
    male: 'en-US-AndrewNeural',
  },
};

export const TTS_MAX_INPUT_CHARS = 900;
const TTS_MAX_NORMALIZED_CHARS = 1150;
const MAX_CACHE_ENTRIES = 64;

export interface CachedAudio {
  bytes: Uint8Array;
  contentType: string;
  provider: string;
}

export type SynthesizeResult =
  | ({ ok: true; cache: 'mem' | 'redis' | 'miss' } & CachedAudio)
  | { ok: false; status: 400 | 502 | 503; error: string };

const audioCache = new Map<string, CachedAudio>();

export function hashTtsCacheKey(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 32);
}

function writeMemCache(key: string, entry: CachedAudio): void {
  if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const first = audioCache.keys().next().value;
    if (first) audioCache.delete(first);
  }
  audioCache.set(key, entry);
}

export function isServerTtsConfigured(): boolean {
  const hasAzure = Boolean(
    process.env.AZURE_SPEECH_KEY?.trim() && process.env.AZURE_SPEECH_REGION?.trim(),
  );
  return hasAzure || hasGeminiKey();
}

async function synthesizeWithAzure(
  text: string,
  lang: Lang,
  voice: 'female' | 'male',
): Promise<CachedAudio | null> {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  if (!key || !region || !/^[a-z0-9-]+$/i.test(region)) return null;

  const voiceName = AZURE_VOICE_MAP[lang][voice];
  const ssml = buildAzureSsml(text, lang, voiceName);

  try {
    const res = await fetch(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'ZenaBrief/1.0',
        },
        body: ssml,
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 512) return null;
    return {
      bytes: new Uint8Array(arr),
      contentType: 'audio/mpeg',
      provider: `azure:${voiceName}`,
    };
  } catch {
    return null;
  }
}

async function synthesizeWithGemini(
  text: string,
  voice: 'female' | 'male',
  budgetMs = 18000,
): Promise<CachedAudio | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const voiceName = VOICE_MAP[voice];
  const deadline = Date.now() + budgetMs;

  for (const model of TTS_MODEL_CHAIN) {
    const remaining = deadline - Date.now();
    if (remaining < 2500) break;

    try {
      const res = await fetch(`${GEMINI_BASE_URL}/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(Math.min(11500, remaining)),
      });

      if (!res.ok) continue;

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
          };
        }>;
      };

      const audioPart = data.candidates?.[0]?.content?.parts?.find(
        (p) => typeof p.inlineData?.data === 'string' && p.inlineData.data.length > 0,
      );
      if (!audioPart?.inlineData?.data) continue;

      const raw = Buffer.from(audioPart.inlineData.data, 'base64');
      if (raw.byteLength < 512) continue;

      const wavBytes = ensureWavBytes(new Uint8Array(raw), audioPart.inlineData.mimeType);
      return {
        bytes: wavBytes,
        contentType: 'audio/wav',
        provider: `${model}:${voiceName}`,
      };
    } catch {
      // Try next TTS model in chain.
    }
  }

  return null;
}

export async function synthesizeSpeechAudio(args: {
  text: string;
  lang: Lang;
  voice: 'female' | 'male';
  geminiBudgetMs?: number;
  persistToRedis?: boolean;
}): Promise<SynthesizeResult> {
  const { lang, voice } = args;
  // Reject oversized payloads BEFORE executing regex cleaning or normalization (H-2).
  if (args.text.length > TTS_MAX_INPUT_CHARS) {
    return { ok: false, status: 400, error: `Text must be at most ${TTS_MAX_INPUT_CHARS} characters.` };
  }
  const cleaned = cleanTextForSpeech(args.text).trim();
  if (!cleaned) {
    return { ok: false, status: 400, error: 'Empty text' };
  }

  const spoken = normalizeForBroadcastSpeech(cleaned, lang).slice(0, TTS_MAX_NORMALIZED_CHARS).trim();
  const key = hashTtsCacheKey(`v3:${lang}:${voice}:${spoken}`);

  const memHit = audioCache.get(key);
  if (memHit) {
    return { ok: true, cache: 'mem', ...memHit };
  }

  const redisHit = await getCachedTtsAudio(key);
  if (redisHit) {
    writeMemCache(key, redisHit);
    return { ok: true, cache: 'redis', ...redisHit };
  }

  const hasAzure = Boolean(
    process.env.AZURE_SPEECH_KEY?.trim() && process.env.AZURE_SPEECH_REGION?.trim(),
  );
  if (!hasAzure && !hasGeminiKey()) {
    return {
      ok: false,
      status: 503,
      error: 'No server TTS provider configured; fall back to device voice.',
    };
  }

  // Prefer native Azure Ethiopian neural voice (MP3 + Redis persistent cache); fall back to Gemini TTS.
  const synthesized =
    (hasAzure ? await synthesizeWithAzure(spoken, lang, voice) : null) ??
    (await synthesizeWithGemini(spoken, voice, args.geminiBudgetMs ?? 18000));

  if (!synthesized) {
    return {
      ok: false,
      status: 502,
      error: 'Studio voice temporarily unavailable; use device voice fallback.',
    };
  }

  writeMemCache(key, synthesized);
  // Only trusted prewarm jobs persist compact MP3s to shared Upstash Redis (prevents unauth L2 exhaustion/poisoning).
  if (args.persistToRedis && synthesized.contentType === 'audio/mpeg') {
    await saveCachedTtsAudio(key, synthesized);
  }

  return { ok: true, cache: 'miss', ...synthesized };
}
