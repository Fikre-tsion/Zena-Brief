import type { CopilotMode } from './copilot-schema';
import type { AskResponse } from './sources';

export const CHAT_HISTORY_STORAGE_KEY = 'zb:ask-threads:v1';
export const MAX_STORED_THREADS = 25;
export const MAX_TURNS_PER_THREAD = 30;
const MAX_QUESTION_LEN = 280;
const MAX_ANSWER_LEN = 4000;

export type AskToolId =
  | 'fx'
  | 'compare'
  | 'calc'
  | 'diagram'
  | 'donut'
  | 'timeline'
  | 'matrix'
  | 'checklist'
  | 'simple'
  | 'analogy';

export interface StoredAskTurn {
  id: string;
  question: string;
  modeRequested: CopilotMode;
  toolId?: AskToolId;
  response?: AskResponse;
  error?: string;
  createdAt: number;
}

export interface StoredChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
  turns: StoredAskTurn[];
}

const VALID_MODES = new Set<string>(['brief', 'simple', 'analogy', 'diagram', 'quant']);
const VALID_TOOLS = new Set<string>([
  'fx',
  'compare',
  'calc',
  'diagram',
  'donut',
  'timeline',
  'matrix',
  'checklist',
  'simple',
  'analogy',
]);

export function deriveThreadTitle(question: string): string {
  const clean = question.replace(/^\/[a-z]+\s*/i, '').replace(/\s+/g, ' ').trim();
  const base = clean || question.trim() || 'New conversation';
  const chars = Array.from(base);
  return chars.length <= 44 ? base : `${chars.slice(0, 43).join('').trimEnd()}…`;
}

export function createThreadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `thr-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `thr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeResponse(raw: unknown): AskResponse | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.answer !== 'string' || typeof obj.covered !== 'boolean') return undefined;
  const citations = Array.isArray(obj.citations) ? obj.citations.slice(0, 8) : [];
  const visuals = Array.isArray(obj.visuals) ? obj.visuals.slice(0, 6) : undefined;
  const regulatoryRefs = Array.isArray(obj.regulatoryRefs) ? obj.regulatoryRefs.slice(0, 6) : undefined;
  return {
    ...(obj as unknown as AskResponse),
    answer: obj.answer.slice(0, MAX_ANSWER_LEN),
    citations: citations as AskResponse['citations'],
    ...(visuals ? { visuals } : {}),
    ...(regulatoryRefs ? { regulatoryRefs } : {}),
  };
}

function sanitizeTurn(raw: unknown): StoredAskTurn | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.question !== 'string' || !obj.question.trim()) return null;
  const modeRequested =
    typeof obj.modeRequested === 'string' && VALID_MODES.has(obj.modeRequested)
      ? (obj.modeRequested as CopilotMode)
      : 'brief';
  const toolId =
    typeof obj.toolId === 'string' && VALID_TOOLS.has(obj.toolId)
      ? (obj.toolId as AskToolId)
      : undefined;
  const response = sanitizeResponse(obj.response);
  const error = typeof obj.error === 'string' && obj.error.trim() ? obj.error.slice(0, 240) : undefined;
  // Drop orphaned pending turns restored after a reload with no response or error.
  if (!response && !error) return null;
  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now();
  return {
    id: obj.id.slice(0, 64),
    question: obj.question.trim().slice(0, MAX_QUESTION_LEN),
    modeRequested,
    ...(toolId ? { toolId } : {}),
    ...(response ? { response } : {}),
    ...(error ? { error } : {}),
    createdAt,
  };
}

export function sanitizeThreads(raw: unknown): StoredChatThread[] {
  if (!Array.isArray(raw)) return [];
  const out: StoredChatThread[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const obj = row as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim() || seen.has(obj.id)) continue;
    const turns = Array.isArray(obj.turns)
      ? obj.turns
          .map(sanitizeTurn)
          .filter((t): t is StoredAskTurn => t !== null)
          .slice(-MAX_TURNS_PER_THREAD)
      : [];
    if (turns.length === 0) continue;
    seen.add(obj.id);
    const createdAt =
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : turns[0].createdAt;
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : turns[turns.length - 1].createdAt;
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 60)
        : deriveThreadTitle(turns[0].question);
    const pinned = obj.pinned === true;
    out.push({ id: obj.id.slice(0, 64), title, createdAt, updatedAt, ...(pinned ? { pinned: true } : {}), turns });
  }
  return out
    .sort((a, b) => b.updatedAt - a.updatedAt || b.id.localeCompare(a.id))
    .slice(0, MAX_STORED_THREADS);
}

export function loadChatThreads(): StoredChatThread[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeThreads(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveChatThreads(threads: readonly StoredChatThread[]): void {
  if (typeof window === 'undefined') return;
  const cleaned = sanitizeThreads(threads);
  try {
    window.localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Retry with fewer threads if storage quota is tight.
    try {
      window.localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(cleaned.slice(0, 8)));
    } catch {
      // Non-fatal quota error.
    }
  }
}

export function upsertChatThread(
  threads: readonly StoredChatThread[],
  thread: StoredChatThread,
): StoredChatThread[] {
  const sanitized = sanitizeThreads([thread, ...threads.filter((t) => t.id !== thread.id)]);
  return sanitized;
}

export function deleteChatThread(
  threads: readonly StoredChatThread[],
  threadId: string,
): StoredChatThread[] {
  return threads.filter((t) => t.id !== threadId);
}

export function togglePinChatThread(
  threads: readonly StoredChatThread[],
  threadId: string,
): StoredChatThread[] {
  return sanitizeThreads(
    threads.map((t) => (t.id === threadId ? { ...t, pinned: !t.pinned } : t)),
  );
}

export function groupThreadsByRecency(
  threads: readonly StoredChatThread[],
  nowMs: number = Date.now(),
): {
  today: StoredChatThread[];
  yesterday: StoredChatThread[];
  earlier: StoredChatThread[];
} {
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const yesterdayMs = todayMs - 86_400_000;

  const today: StoredChatThread[] = [];
  const yesterday: StoredChatThread[] = [];
  const earlier: StoredChatThread[] = [];

  for (const t of threads) {
    if (t.updatedAt >= todayMs) today.push(t);
    else if (t.updatedAt >= yesterdayMs) yesterday.push(t);
    else earlier.push(t);
  }
  return { today, yesterday, earlier };
}
