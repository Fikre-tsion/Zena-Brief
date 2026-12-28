import { clusterStories, mergePreservedGeminiStories } from './cluster';
import { enrichMissingImages, fetchAll, normalizeUrl, rank } from './fetcher';
import { trainCorpusModel } from './ml/retrieval';
import type { Article, FeedSnapshot, SourceTier } from './sources';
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
  zenaIngestPromise?: Promise<FeedSnapshot>;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mergeWithRecentCarriedArticles(
  fetchedArticles: Article[],
  failedSourceIds: Set<string>,
  previous: FeedSnapshot | null,
  now: number,
): Article[] {
  const byId = new Map<string, Article>();

  for (const a of fetchedArticles) {
    const cleanUrl = normalizeUrl(a.url);
    if (!cleanUrl || !a.id) continue;
    byId.set(a.id, cleanUrl === a.url ? a : { ...a, url: cleanUrl });
  }

  // Carry forward failed-source items ONLY if published within the last 7 days.
  if (previous && failedSourceIds.size > 0) {
    const cutoff = now - HISTORY_WINDOW_MS;
    for (const a of previous.articles) {
      if (!failedSourceIds.has(a.sourceId) || byId.has(a.id)) continue;
      const pubMs = Date.parse(a.publishedAt);
      const cleanUrl = normalizeUrl(a.url);
      if (cleanUrl && !Number.isNaN(pubMs) && pubMs >= cutoff) {
        byId.set(a.id, cleanUrl === a.url ? a : { ...a, url: cleanUrl });
      }
    }
  }

  return [...byId.values()];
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
    const { articles: fetched, sourceStatuses } = await fetchAll(tier ? { tier } : undefined);
    const failedSourceIds = new Set(sourceStatuses.filter((s) => !s.ok).map((s) => s.id));

    const merged = mergeWithRecentCarriedArticles(fetched, failedSourceIds, previous, now);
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
  if (globalIngest.zenaIngestPromise) {
    return globalIngest.zenaIngestPromise;
  }

  const task = executeIngest(previous, tier).finally(() => {
    globalIngest.zenaIngestPromise = undefined;
  });
  globalIngest.zenaIngestPromise = task;
  return task;
}
