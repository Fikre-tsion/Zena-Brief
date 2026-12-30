import { clusterStories, mergePreservedGeminiStories } from './cluster';
import { enrichMissingImages, fetchAll, normalizeUrl, rank } from './fetcher';
import { trainCorpusModel } from './ml/retrieval';
import type { Article, FeedSnapshot, SourceStatus, SourceTier } from './sources';
import {
  HISTORY_WINDOW_MS,
  acquireIngestLock,
  getCachedHistory,
  getLatest,
  releaseIngestLock,
  save,
  saveCorpusModel,
} from './store';

const INGEST_LOCK_TTL_SECONDS = 45;
const LOCK_WAIT_ATTEMPTS = 5;
const LOCK_WAIT_INTERVAL_MS = 700;

const globalIngest = globalThis as typeof globalThis & {
  zenaIngestPromises?: Map<string, Promise<FeedSnapshot>>;
};

export function mergePartialTierSnapshot(
  fetchedArticles: Article[],
  polledStatuses: SourceStatus[],
  previous: FeedSnapshot | null,
  now: number,
  isPartialTier: boolean,
): { articles: Article[]; sourceStatuses: SourceStatus[] } {
  const polledIds = new Set(polledStatuses.map((s) => s.id));
  const failedIds = new Set(polledStatuses.filter((s) => !s.ok).map((s) => s.id));
  const byId = new Map<string, Article>();

  for (const a of fetchedArticles) {
    const cleanUrl = normalizeUrl(a.url);
    if (!cleanUrl || !a.id) continue;
    byId.set(a.id, cleanUrl === a.url ? a : { ...a, url: cleanUrl });
  }

  // Carry forward failed-source items (within 7d) AND preserve non-polled sources on partial `?tier=` ingests (H-6).
  if (previous) {
    const cutoff = now - HISTORY_WINDOW_MS;
    for (const a of previous.articles) {
      const shouldCarry = failedIds.has(a.sourceId) || (isPartialTier && !polledIds.has(a.sourceId));
      if (!shouldCarry || byId.has(a.id)) continue;
      const pubMs = Date.parse(a.publishedAt);
      const cleanUrl = normalizeUrl(a.url);
      if (cleanUrl && !Number.isNaN(pubMs) && pubMs >= cutoff) {
        byId.set(a.id, cleanUrl === a.url ? a : { ...a, url: cleanUrl });
      }
    }
  }

  const mergedStatuses = isPartialTier && previous
    ? [
        ...polledStatuses,
        ...previous.sourceStatuses.filter((s) => !polledIds.has(s.id)),
      ]
    : polledStatuses;

  return { articles: [...byId.values()], sourceStatuses: mergedStatuses };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForPeerSnapshot(previous: FeedSnapshot | null): Promise<FeedSnapshot | null> {
  const prevFetchedAt = previous?.fetchedAt ?? null;
  for (let i = 0; i < LOCK_WAIT_ATTEMPTS; i += 1) {
    await delay(LOCK_WAIT_INTERVAL_MS);
    const latest = await getLatest();
    if (latest && latest.articles.length > 0 && latest.fetchedAt !== prevFetchedAt) {
      return latest;
    }
  }
  return null;
}

async function executeIngest(
  providedPrevious?: FeedSnapshot | null,
  tier?: SourceTier,
): Promise<FeedSnapshot> {
  const previous = providedPrevious !== undefined ? providedPrevious : await getLatest();

  const lockToken = await acquireIngestLock(INGEST_LOCK_TTL_SECONDS);
  if (!lockToken) {
    if (previous && previous.articles.length > 0) {
      return previous;
    }
    const peerSnapshot = await waitForPeerSnapshot(previous);
    if (peerSnapshot) return peerSnapshot;
    // If peer still produced nothing on a cold start, proceed best-effort.
  }

  try {
    const now = Date.now();
    const { articles: fetched, sourceStatuses: polledStatuses } = await fetchAll(tier ? { tier } : undefined);
    const { articles: merged, sourceStatuses } = mergePartialTierSnapshot(
      fetched,
      polledStatuses,
      previous,
      now,
      Boolean(tier),
    );
    const enriched = await enrichMissingImages(merged, previous?.articles ?? []);

    // Never cache an empty outage snapshot as fresh if all sources failed.
    if (enriched.length === 0) {
      console.warn('All news sources returned zero articles; refusing to overwrite cache.');
      if (previous && previous.articles.length > 0) {
        return { ...previous, sourceStatuses };
      }
      return {
        fetchedAt: new Date(now).toISOString(),
        articles: [],
        stories: [],
        grouping: 'basic',
        sourceStatuses,
      };
    }

    const ranked = rank(enriched, now);
    const clustered = await clusterStories(ranked, now);

    let stories = clustered.stories;
    let grouping: FeedSnapshot['grouping'] = clustered.grouping;
    let groupingModel = clustered.groupingModel;
    let groupingCachedAt = clustered.groupingCachedAt;

    const previousHadGemini =
      previous != null &&
      previous.grouping === 'gemini' &&
      previous.stories.some((s) => s.summarySource === 'gemini' || s.summarySource === 'carried');

    if (clustered.grouping === 'basic' && previousHadGemini && previous) {
      const preserved = mergePreservedGeminiStories(ranked, previous, now);
      if (preserved.grouping === 'gemini') {
        stories = preserved.stories;
        grouping = preserved.grouping;
        groupingModel = preserved.groupingModel;
        groupingCachedAt = preserved.groupingCachedAt;
      }
    }

    const snapshot: FeedSnapshot = {
      fetchedAt: new Date(now).toISOString(),
      articles: ranked,
      stories,
      grouping,
      ...(groupingModel ? { groupingModel } : {}),
      ...(groupingCachedAt ? { groupingCachedAt } : {}),
      sourceStatuses,
    };

    await save(snapshot);
    try {
      const trainingPool = getCachedHistory();
      const corpusModel = trainCorpusModel(trainingPool.length > 0 ? trainingPool : ranked, now);
      await saveCorpusModel(corpusModel);
    } catch (mlError) {
      console.warn('ML corpus training failed:', mlError instanceof Error ? mlError.message : 'Unknown error');
    }
    return snapshot;
  } finally {
    if (lockToken) {
      await releaseIngestLock(lockToken);
    }
  }
}

/**
 * Single-flight ingest across both the current Node process and Redis-backed instances.
 */
export async function runIngest(
  previous?: FeedSnapshot | null,
  tier?: SourceTier,
): Promise<FeedSnapshot> {
  const key = tier ?? 'default';
  const promises = (globalIngest.zenaIngestPromises ??= new Map());
  const existing = promises.get(key);
  if (existing) {
    return existing;
  }

  const task = executeIngest(previous, tier).finally(() => {
    promises.delete(key);
  });
  promises.set(key, task);
  return task;
}
