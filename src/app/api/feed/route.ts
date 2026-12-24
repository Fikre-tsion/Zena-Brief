import { NextResponse, type NextRequest } from 'next/server';
import { clusterStories } from '@/lib/cluster';
import { fetchAll, rank } from '@/lib/fetcher';
import type { FeedResponse, FeedSnapshot } from '@/lib/sources';
import { FRESH_TTL_MS, getHistory, getLatest, persistence, save } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MIN_REFRESH_GAP_MS = 60 * 1000; // ?refresh=1 is public, so limit it
let inFlight: Promise<FeedSnapshot> | null = null;

async function ingest(previous: FeedSnapshot | null): Promise<FeedSnapshot> {
  const { articles, sourceStatuses } = await fetchAll();
  // A source that fails this round keeps its last known items.
  const failed = new Set(sourceStatuses.filter((s) => !s.ok).map((s) => s.id));
  const carried = previous?.articles.filter((a) => failed.has(a.sourceId)) ?? [];
  const ranked = rank([...articles, ...carried]);
  const { stories, grouping } = await clusterStories(ranked);
  const snapshot: FeedSnapshot = {
    fetchedAt: new Date().toISOString(),
    articles: ranked,
    stories,
    grouping,
    sourceStatuses,
  };
  await save(snapshot);
  return snapshot;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  let snapshot = await getLatest();
  const age = snapshot ? Date.now() - Date.parse(snapshot.fetchedAt) : Infinity;
  const forced = params.get('refresh') === '1' && age > MIN_REFRESH_GAP_MS;

  // !snapshot.stories: saved by the Phase 1 code
  if (!snapshot?.stories || age > FRESH_TTL_MS || forced) {
    inFlight ??= ingest(snapshot).finally(() => {
      inFlight = null;
    });
    snapshot = await inFlight;
  }

  const body: FeedResponse = {
    ...snapshot,
    articles: params.get('history') === '1' ? await getHistory() : snapshot.articles,
    health: {
      live: snapshot.sourceStatuses.filter((s) => s.ok).length,
      total: snapshot.sourceStatuses.length,
    },
    persistence,
  };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
