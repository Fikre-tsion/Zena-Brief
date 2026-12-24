import type { Article, FeedSnapshot } from './sources';

export const FRESH_TTL_MS = 10 * 60 * 1000;
const LATEST_KEY = 'zena:v2:latest';
const HISTORY_KEY = 'zena:history';
const HISTORY_DAYS = 7;
const HISTORY_MAX = 600;
const KEEP_SECONDS = HISTORY_DAYS * 24 * 60 * 60;

interface Memory {
  latest: FeedSnapshot | null;
  history: Article[];
}

// globalThis survives hot reloads and warm serverless invocations.
const globalStore = globalThis as typeof globalThis & { zenaMemory?: Memory };
const memory: Memory = (globalStore.zenaMemory ??= { latest: null, history: [] });

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
export const persistence: 'upstash' | 'memory' = url && token ? 'upstash' : 'memory';

async function redis(command: (string | number)[]): Promise<string | null> {
  if (!url || !token) return null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(command),
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { result: string | null };
    return data.result;
  } catch (error) {
    console.warn('Upstash unavailable, using memory:', error);
    return null;
  }
}

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await redis(['GET', key]);
  return raw ? (JSON.parse(raw) as T) : null;
}

/** Newest stored snapshot, however old. The caller decides whether it is fresh. */
export async function getLatest(): Promise<FeedSnapshot | null> {
  return (await readJson<FeedSnapshot>(LATEST_KEY)) ?? memory.latest;
}

export async function getHistory(): Promise<Article[]> {
  return (await readJson<Article[]>(HISTORY_KEY)) ?? memory.history;
}

export async function save(snapshot: FeedSnapshot): Promise<void> {
  const cutoff = Date.now() - KEEP_SECONDS * 1000;
  const byId = new Map((await getHistory()).map((a) => [a.id, a]));
  for (const a of snapshot.articles) byId.set(a.id, a);
  memory.latest = snapshot;
  memory.history = [...byId.values()]
    .filter((a) => Date.parse(a.publishedAt) >= cutoff)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, HISTORY_MAX);
  await redis(['SET', LATEST_KEY, JSON.stringify(snapshot), 'EX', KEEP_SECONDS]);
  await redis(['SET', HISTORY_KEY, JSON.stringify(memory.history), 'EX', KEEP_SECONDS]);
}

// ---- Phase 4: followed sectors ----
import type { Sector } from './sources';

const prefsStore = globalThis as typeof globalThis & { zenaPrefs?: Map<string, Sector[]> };
const prefsMemory = (prefsStore.zenaPrefs ??= new Map<string, Sector[]>());

/** null means nothing is stored for this user. */
export async function getPrefs(userId: string): Promise<Sector[] | null> {
  return (await readJson<Sector[]>(`zena:prefs:${userId}`)) ?? prefsMemory.get(userId) ?? null;
}

export async function savePrefs(userId: string, sectors: Sector[]): Promise<void> {
  prefsMemory.set(userId, sectors);
  await redis(['SET', `zena:prefs:${userId}`, JSON.stringify(sectors)]);
}

