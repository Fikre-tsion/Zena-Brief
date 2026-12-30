import { randomUUID } from 'node:crypto';
import { canStoreFullText } from './source-catalog';
import { normalizeUrl } from './fetcher';
import { type GlobalIntelSnapshot, isGlobalIntelSnapshot } from './global-intel';
import { isAllowedImageUrl } from './image-policy';
import {
  type CorpusModel,
  type OnlineRerankerState,
  createInitialRerankerState,
  validateCorpusModel,
  validateRerankerState,
} from './ml/retrieval';
import type { Article, FeedSnapshot } from './sources';

export const FRESH_TTL_MS = 10 * 60 * 1000;
export const HISTORY_DAYS = 7;
export const HISTORY_WINDOW_MS = HISTORY_DAYS * 24 * 60 * 60 * 1000;

const LATEST_KEY = 'zena:latest';
const HISTORY_KEY = 'zena:history';
const ML_CORPUS_KEY = 'zena:ml:corpus';
const ML_WEIGHTS_KEY = 'zena:ml:weights';
const CHAPA_TX_PREFIX = 'zena:chapa:tx:';
const DIGEST_SLOT_PREFIX = 'zena:digest:sent:';
const INTEL_CACHE_KEY = 'zena:intel:v1';
const FEEDBACK_LOG_KEY = 'zena:feedback:log';
const FEEDBACK_LOG_MAX = 200;
const FEEDBACK_KEEP_SECONDS = 30 * 24 * 60 * 60;
const TTS_CACHE_PREFIX = 'zena:tts:v1:';
const INTEL_KEEP_SECONDS = 6 * 60 * 60;
const TTS_KEEP_SECONDS = 24 * 60 * 60;
const TTS_REDIS_MAX_BYTES = 180_000;
const INGEST_LOCK_KEY = 'zena:ingest:lock';
const RATE_LIMIT_PREFIX = 'zena:rl:';
const HISTORY_MAX = 1000;
const MEMORY_CHAPA_MAX = 500;
const KEEP_SECONDS = HISTORY_DAYS * 24 * 60 * 60;
const WEIGHTS_KEEP_SECONDS = 180 * 24 * 60 * 60;
const MEMORY_RATE_LIMIT_MAX_KEYS = 2000;

const RATE_LIMIT_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`;

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

interface MemoryRateBucket {
  count: number;
  resetAt: number;
}

interface MemoryLock {
  token: string;
  expiresAt: number;
}

export interface ChapaPaymentRecord {
  paymentReference: string;
  merchantReference: string;
  planTier: 'pro' | 'enterprise';
  amount: number;
  currency: 'ETB';
  status: string;
  userId?: string;
  paymentMethod?: string;
  testMode: boolean;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

export interface StoredFeedbackEntry {
  id: string;
  category: string;
  note: string;
  topics: string[];
  lang: 'en' | 'am';
  verified: boolean;
  telegramUserId?: number;
  telegramUsername?: string;
  createdAt: string;
}

interface MemoryStore {
  latest: FeedSnapshot | null;
  history: Article[];
  rateLimits?: Map<string, MemoryRateBucket>;
  lock?: MemoryLock | null;
  mlCorpus?: CorpusModel | null;
  mlReranker?: OnlineRerankerState | null;
  chapaTxs?: Map<string, ChapaPaymentRecord>;
  digestSlots?: Map<string, number>;
  globalIntel?: GlobalIntelSnapshot | null;
  feedbackLog?: StoredFeedbackEntry[];
}

// globalThis survives hot reloads and warm serverless invocations.
const globalStore = globalThis as typeof globalThis & { zenaMemory?: MemoryStore };
const memory: MemoryStore = (globalStore.zenaMemory ??= {
  latest: null,
  history: [],
  rateLimits: new Map(),
  lock: null,
  mlCorpus: null,
  mlReranker: null,
  chapaTxs: new Map(),
  digestSlots: new Map(),
});
memory.chapaTxs ??= new Map();
memory.digestSlots ??= new Map();
memory.globalIntel ??= null;
memory.rateLimits ??= new Map();
memory.lock ??= null;
memory.mlCorpus ??= null;
memory.mlReranker ??= null;

const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim() || '';
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
export const persistence: 'upstash' | 'memory' = redisUrl && redisToken ? 'upstash' : 'memory';

type RedisResult<T> = { ok: true; result: T } | { ok: false };

async function redis<T = unknown>(command: (string | number)[]): Promise<RedisResult<T>> {
  if (!redisUrl || !redisToken) return { ok: false };
  try {
    const res = await fetch(redisUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { result?: T; error?: string };
    if (data.error) throw new Error(data.error);
    return { ok: true, result: data.result as T };
  } catch (error) {
    console.warn('Upstash unavailable, falling back to memory:', error instanceof Error ? error.message : 'Unknown error');
    return { ok: false };
  }
}

async function readJson<T>(key: string, validate?: (value: unknown) => value is T): Promise<T | null> {
  const res = await redis<string | null>(['GET', key]);
  if (!res.ok || typeof res.result !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(res.result);
    if (validate && !validate(parsed)) {
      console.warn(`Invalid cached schema for key ${key}; ignoring.`);
      return null;
    }
    return parsed as T;
  } catch {
    console.warn(`Corrupted JSON for key ${key}; ignoring.`);
    return null;
  }
}

function isFeedSnapshot(value: unknown): value is FeedSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.fetchedAt === 'string' &&
    Array.isArray(obj.articles) &&
    Array.isArray(obj.stories) &&
    Array.isArray(obj.sourceStatuses) &&
    (obj.grouping === 'gemini' || obj.grouping === 'basic')
  );
}

function isArticleArray(value: unknown): value is Article[] {
  return Array.isArray(value);
}

function sanitizeArticle(raw: Article): Article | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || !raw.id || typeof raw.sourceId !== 'string' || !raw.sourceId) return null;
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const url = normalizeUrl(raw.url);
  const pubMs = Date.parse(raw.publishedAt);
  if (!url || Number.isNaN(pubMs)) return null;
  const safeImage = isAllowedImageUrl(raw.imageUrl);
  const allowedFull = canStoreFullText(raw.sourceId);
  const fullText =
    allowedFull && typeof raw.fullText === 'string' && raw.fullText.trim()
      ? raw.fullText.trim().slice(0, 2400)
      : undefined;
  const { imageUrl: _dropped, fullText: _droppedFull, ...rest } = raw;
  void _dropped;
  void _droppedFull;
  return {
    ...rest,
    url,
    ...(safeImage ? { imageUrl: safeImage } : {}),
    ...(fullText ? { fullText } : {}),
    publishedAt: new Date(pubMs).toISOString(),
    score: Number.isFinite(raw.score) ? raw.score : 0,
  };
}

function sanitizeSnapshot(snapshot: FeedSnapshot): FeedSnapshot {
  const cleanArticles = snapshot.articles
    .map(sanitizeArticle)
    .filter((a): a is Article => a !== null);
  const cleanStories = snapshot.stories
    .map((story) => {
      const cleanStoryArticles = story.articles
        .map(sanitizeArticle)
        .filter((a): a is Article => a !== null);
      if (cleanStoryArticles.length === 0) return null;
      return { ...story, articles: cleanStoryArticles };
    })
    .filter((s): s is FeedSnapshot['stories'][number] => s !== null);
  return {
    ...snapshot,
    articles: cleanArticles,
    stories: cleanStories,
  };
}

/** Newest stored snapshot, however old. The caller decides whether it is fresh. */
export async function getLatest(): Promise<FeedSnapshot | null> {
  const cached = await readJson<FeedSnapshot>(LATEST_KEY, isFeedSnapshot);
  if (cached) {
    const cleaned = sanitizeSnapshot(cached);
    memory.latest = cleaned;
    return cleaned;
  }
  return memory.latest ? sanitizeSnapshot(memory.latest) : null;
}

export async function getHistory(): Promise<Article[]> {
  const cached = await readJson<Article[]>(HISTORY_KEY, isArticleArray);
  if (cached) {
    const cleaned = cached.map(sanitizeArticle).filter((a): a is Article => a !== null);
    memory.history = cleaned;
    return cleaned;
  }
  return memory.history;
}

export async function save(snapshot: FeedSnapshot): Promise<void> {
  const now = Date.now();
  const cutoff = now - HISTORY_WINDOW_MS;

  const sanitizedSnapshot = sanitizeSnapshot(snapshot);
  const cleanSnapshotArticles = sanitizedSnapshot.articles;

  const existingHistory = await getHistory();
  const byId = new Map<string, Article>();
  for (const a of existingHistory) {
    const clean = sanitizeArticle(a);
    if (clean) byId.set(clean.id, clean);
  }
  for (const a of cleanSnapshotArticles) {
    byId.set(a.id, a);
  }

  const prunedHistory = [...byId.values()]
    .filter((a) => Date.parse(a.publishedAt) >= cutoff)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .slice(0, HISTORY_MAX);

  // Update in-memory state only after sanitizing and pruning.
  memory.latest = sanitizedSnapshot;
  memory.history = prunedHistory;

  await Promise.all([
    redis(['SET', LATEST_KEY, JSON.stringify(sanitizedSnapshot), 'EX', KEEP_SECONDS]),
    redis(['SET', HISTORY_KEY, JSON.stringify(prunedHistory), 'EX', KEEP_SECONDS]),
  ]);
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function pruneMemoryRateLimits(now: number): void {
  const map = memory.rateLimits;
  if (!map) return;
  for (const [key, bucket] of map) {
    if (bucket.resetAt <= now) {
      map.delete(key);
    }
  }
  if (map.size > MEMORY_RATE_LIMIT_MAX_KEYS) {
    const excess = map.size - MEMORY_RATE_LIMIT_MAX_KEYS;
    let removed = 0;
    for (const key of map.keys()) {
      map.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function checkMemoryRateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Date.now();
  const map = (memory.rateLimits ??= new Map());
  pruneMemoryRateLimits(now);

  const windowMs = windowSeconds * 1000;
  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: 1 <= limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds,
  };
}

/**
 * Atomic fixed-window rate limiter (Redis EVAL Lua when Upstash is configured,
 * bounded pruning in-memory Map fallback otherwise).
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindow = Math.max(1, Math.floor(windowSeconds));
  const redisKey = `${RATE_LIMIT_PREFIX}${key.slice(0, 128)}`;

  if (persistence === 'upstash') {
    const res = await redis<unknown>(['EVAL', RATE_LIMIT_LUA, 1, redisKey, safeWindow]);
    if (res.ok && Array.isArray(res.result) && res.result.length >= 2) {
      const count = Number(res.result[0]);
      const ttl = Number(res.result[1]);
      if (Number.isFinite(count) && Number.isFinite(ttl)) {
        return {
          allowed: count <= safeLimit,
          remaining: Math.max(0, safeLimit - count),
          retryAfterSeconds: Math.max(1, Math.ceil(ttl)),
        };
      }
    }
  }

  return checkMemoryRateLimit(redisKey, safeLimit, safeWindow);
}

/**
 * Acquires a distributed ingest lock (Redis SET NX EX + in-memory fallback).
 * Returns the lock ownership token on success, or null if another worker holds it.
 */
export async function acquireIngestLock(ttlSec: number = 45): Promise<string | null> {
  const safeTtl = Math.max(5, Math.floor(ttlSec));
  const token = randomUUID();
  const now = Date.now();

  if (persistence === 'upstash') {
    const res = await redis<string | null>(['SET', INGEST_LOCK_KEY, token, 'NX', 'EX', safeTtl]);
    if (res.ok) {
      if (res.result === 'OK') {
        memory.lock = { token, expiresAt: now + safeTtl * 1000 };
        return token;
      }
      // Redis responded cleanly with null => another worker actively holds the lock.
      return null;
    }
  }

  if (memory.lock && memory.lock.expiresAt > now) {
    return null;
  }
  memory.lock = { token, expiresAt: now + safeTtl * 1000 };
  return token;
}

/** Releases the ingest lock only if still owned by `token`. */
export async function releaseIngestLock(token: string): Promise<void> {
  if (memory.lock?.token === token) {
    memory.lock = null;
  }
  if (persistence === 'upstash') {
    await redis(['EVAL', RELEASE_LOCK_LUA, 1, INGEST_LOCK_KEY, token]);
  }
}

/** Returns the in-memory pruned history immediately (populated by save()) without extra Redis I/O. */
export function getCachedHistory(): Article[] {
  return memory.history;
}

export async function getCorpusModel(): Promise<CorpusModel | null> {
  if (memory.mlCorpus && validateCorpusModel(memory.mlCorpus)) {
    const ageMs = Date.now() - Date.parse(memory.mlCorpus.trainedAt);
    // Warm serverless reuse within 10 minutes avoids redundant Redis fetches.
    if (!Number.isNaN(ageMs) && ageMs >= 0 && ageMs < FRESH_TTL_MS) {
      return memory.mlCorpus;
    }
  }
  const cached = await readJson<CorpusModel>(ML_CORPUS_KEY, validateCorpusModel);
  if (cached) {
    memory.mlCorpus = cached;
    return cached;
  }
  return memory.mlCorpus && validateCorpusModel(memory.mlCorpus) ? memory.mlCorpus : null;
}

export async function saveCorpusModel(model: CorpusModel): Promise<void> {
  if (!validateCorpusModel(model)) return;
  const serialized = JSON.stringify(model);
  // Strict payload guard so Upstash Redis state stays tiny (<220KB).
  if (serialized.length > 220_000) {
    console.warn('CorpusModel exceeded 220KB cap; skipping Redis write.');
    memory.mlCorpus = model;
    return;
  }
  memory.mlCorpus = model;
  await redis(['SET', ML_CORPUS_KEY, serialized, 'EX', KEEP_SECONDS]);
}

export async function getRerankerState(): Promise<OnlineRerankerState> {
  const cached = await readJson<OnlineRerankerState>(ML_WEIGHTS_KEY, validateRerankerState);
  if (cached) {
    memory.mlReranker = cached;
    return cached;
  }
  if (memory.mlReranker && validateRerankerState(memory.mlReranker)) {
    return memory.mlReranker;
  }
  const initial = createInitialRerankerState();
  memory.mlReranker = initial;
  return initial;
}

export async function saveRerankerState(state: OnlineRerankerState): Promise<void> {
  if (!validateRerankerState(state)) return;
  memory.mlReranker = state;
  await redis(['SET', ML_WEIGHTS_KEY, JSON.stringify(state), 'EX', WEIGHTS_KEEP_SECONDS]);
}

function isChapaPaymentRecord(value: unknown): value is ChapaPaymentRecord {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.paymentReference === 'string' &&
    typeof obj.merchantReference === 'string' &&
    (obj.planTier === 'pro' || obj.planTier === 'enterprise') &&
    typeof obj.amount === 'number' &&
    Number.isFinite(obj.amount) &&
    obj.currency === 'ETB' &&
    typeof obj.status === 'string' &&
    typeof obj.testMode === 'boolean' &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

export async function getChapaPayment(paymentReference: string): Promise<ChapaPaymentRecord | null> {
  const key = `${CHAPA_TX_PREFIX}${paymentReference.slice(0, 80)}`;
  const cached = await readJson<ChapaPaymentRecord>(key, isChapaPaymentRecord);
  if (cached) {
    memory.chapaTxs ??= new Map();
    memory.chapaTxs.set(paymentReference, cached);
    return cached;
  }
  return memory.chapaTxs?.get(paymentReference) ?? null;
}

export async function saveChapaPayment(record: ChapaPaymentRecord): Promise<void> {
  if (!isChapaPaymentRecord(record)) return;
  memory.chapaTxs ??= new Map();
  if (memory.chapaTxs.size >= MEMORY_CHAPA_MAX && !memory.chapaTxs.has(record.paymentReference)) {
    const oldestKey = memory.chapaTxs.keys().next().value;
    if (oldestKey) memory.chapaTxs.delete(oldestKey);
  }
  memory.chapaTxs.set(record.paymentReference, record);
  const key = `${CHAPA_TX_PREFIX}${record.paymentReference.slice(0, 80)}`;
  await redis(['SET', key, JSON.stringify(record), 'EX', KEEP_SECONDS]);
}

/**
 * Idempotently claims a Telegram digest slot (e.g. `2026-12-28:morning`) so
 * overlapping Vercel Cron + GitHub Actions triggers never double-post.
 */
export async function claimDigestSlot(slotKey: string, ttlSeconds = 12 * 60 * 60): Promise<boolean> {
  const safeKey = slotKey.replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 64);
  if (!safeKey) return false;
  const safeTtl = Math.max(60, Math.floor(ttlSeconds));
  const now = Date.now();

  if (persistence === 'upstash') {
    const res = await redis<string | null>([
      'SET',
      `${DIGEST_SLOT_PREFIX}${safeKey}`,
      String(now),
      'NX',
      'EX',
      safeTtl,
    ]);
    if (res.ok) {
      if (res.result === 'OK') {
        memory.digestSlots ??= new Map();
        memory.digestSlots.set(safeKey, now + safeTtl * 1000);
        return true;
      }
      return false;
    }
  }

  memory.digestSlots ??= new Map();
  const existingExp = memory.digestSlots.get(safeKey);
  if (existingExp && existingExp > now) return false;
  memory.digestSlots.set(safeKey, now + safeTtl * 1000);
  return true;
}

export async function getGlobalIntelCache(): Promise<GlobalIntelSnapshot | null> {
  if (memory.globalIntel && isGlobalIntelSnapshot(memory.globalIntel)) {
    const ageMs = Date.now() - Date.parse(memory.globalIntel.fetchedAt);
    if (!Number.isNaN(ageMs) && ageMs >= 0 && ageMs < INTEL_KEEP_SECONDS * 1000) {
      return memory.globalIntel;
    }
  }
  const cached = await readJson<GlobalIntelSnapshot>(INTEL_CACHE_KEY, isGlobalIntelSnapshot);
  if (cached) {
    memory.globalIntel = cached;
    return cached;
  }
  return memory.globalIntel && isGlobalIntelSnapshot(memory.globalIntel) ? memory.globalIntel : null;
}

export async function saveGlobalIntelCache(snapshot: GlobalIntelSnapshot): Promise<void> {
  if (!isGlobalIntelSnapshot(snapshot)) return;
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > 120_000) {
    console.warn('GlobalIntel snapshot exceeded 120KB cap; keeping in memory only.');
    memory.globalIntel = snapshot;
    return;
  }
  memory.globalIntel = snapshot;
  await redis(['SET', INTEL_CACHE_KEY, serialized, 'EX', INTEL_KEEP_SECONDS]);
}

interface StoredTtsPayload {
  b64: string;
  contentType: string;
  provider: string;
}

function isStoredTtsPayload(value: unknown): value is StoredTtsPayload {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.b64 === 'string' &&
    obj.b64.length > 0 &&
    obj.contentType === 'audio/mpeg' &&
    typeof obj.provider === 'string'
  );
}

/**
 * Fetches a compact MP3 audio entry from Upstash Redis (L2 cache).
 * Only compact `audio/mpeg` payloads (<= 180 KB raw) are stored persistently.
 */
export async function getCachedTtsAudio(
  cacheKey: string,
): Promise<{ bytes: Uint8Array; contentType: string; provider: string } | null> {
  const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safeKey) return null;
  const cached = await readJson<StoredTtsPayload>(`${TTS_CACHE_PREFIX}${safeKey}`, isStoredTtsPayload);
  if (!cached) return null;
  const raw = Buffer.from(cached.b64, 'base64');
  if (raw.byteLength < 512 || raw.byteLength > TTS_REDIS_MAX_BYTES) return null;
  return { bytes: new Uint8Array(raw), contentType: cached.contentType, provider: cached.provider };
}

export async function saveCachedTtsAudio(
  cacheKey: string,
  entry: { bytes: Uint8Array; contentType: string; provider: string },
): Promise<void> {
  if (entry.contentType !== 'audio/mpeg') return;
  if (entry.bytes.byteLength < 512 || entry.bytes.byteLength > TTS_REDIS_MAX_BYTES) return;
  const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safeKey) return;
  const payload: StoredTtsPayload = {
    b64: Buffer.from(entry.bytes).toString('base64'),
    contentType: entry.contentType,
    provider: entry.provider.slice(0, 80),
  };
  await redis(['SET', `${TTS_CACHE_PREFIX}${safeKey}`, JSON.stringify(payload), 'EX', TTS_KEEP_SECONDS]);
}

function isFeedbackLogArray(value: unknown): value is StoredFeedbackEntry[] {
  return Array.isArray(value);
}

/** Appends a sanitized reader feedback item to Redis (capped at 200 items, 30-day TTL). */
export async function appendFeedbackEntry(entry: StoredFeedbackEntry): Promise<void> {
  const existing = (await readJson<StoredFeedbackEntry[]>(FEEDBACK_LOG_KEY, isFeedbackLogArray)) ?? memory.feedbackLog ?? [];
  const next = [entry, ...existing].slice(0, FEEDBACK_LOG_MAX);
  memory.feedbackLog = next;
  await redis(['SET', FEEDBACK_LOG_KEY, JSON.stringify(next), 'EX', FEEDBACK_KEEP_SECONDS]);
}
