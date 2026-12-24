import { fetchAll, rank } from './fetcher';
import { clusterArticles } from './gemini';
import type { FeedSnapshot } from './sources';
import { getLatest, save } from './store';

export const COOLDOWN_MS = 60_000;

export interface IngestResult {
  snapshot: FeedSnapshot;
  geminiError?: string;
}

let inFlight: Promise<IngestResult> | null = null;

async function run(): Promise<IngestResult> {
  const previous = await getLatest();
  const { articles, sourceStatuses } = await fetchAll();
  // A source that fails this round keeps its last known items.
  const failed = new Set(sourceStatuses.filter((s) => !s.ok).map((s) => s.id));
  const carried = previous?.articles.filter((a) => failed.has(a.sourceId)) ?? [];
  const ranked = rank([...articles, ...carried]);
  const { clusters, grouping, error } = await clusterArticles(ranked, previous?.clusters);
  const snapshot: FeedSnapshot = {
    fetchedAt: new Date().toISOString(),
    articles: ranked,
    clusters,
    grouping,
    sourceStatuses,
  };
  await save(snapshot);
  return { snapshot, geminiError: error };
}

/** Concurrent callers share one run, so Gemini is called once. */
export function ingest(): Promise<IngestResult> {
  inFlight ??= run().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Whether visitors without the secret may press Refresh (local dev, or demo day). */
export function publicRefreshAllowed(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ALLOW_PUBLIC_REFRESH === 'true';
}
