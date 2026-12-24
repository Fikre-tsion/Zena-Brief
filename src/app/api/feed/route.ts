import { NextResponse, type NextRequest } from 'next/server';
import { COOLDOWN_MS, ingest, publicRefreshAllowed } from '@/lib/ingest';
import { rankClusters } from '@/lib/rank';
import type { FeedResponse } from '@/lib/sources';
import { getHistory, getLatest, persistence } from '@/lib/store';

export const maxDuration = 60; // only the first, empty-store request is slow

export async function GET(request: NextRequest) {
  let snapshot = await getLatest();
  // Read path: stored stories only. Ingest here just when there is nothing to show.
  const empty = !snapshot?.clusters.length;
  if (!snapshot || (empty && Date.now() - Date.parse(snapshot.fetchedAt) > COOLDOWN_MS)) {
    snapshot = (await ingest()).snapshot;
  }

  const body: FeedResponse = {
    fetchedAt: snapshot.fetchedAt,
    clusters: rankClusters(snapshot.clusters), // recency moves between ingests
    grouping: snapshot.grouping,
    sourceStatuses: snapshot.sourceStatuses,
    health: {
      live: snapshot.sourceStatuses.filter((s) => s.ok).length,
      total: snapshot.sourceStatuses.length,
    },
    persistence,
    canRefresh: publicRefreshAllowed(),
    history: request.nextUrl.searchParams.get('history') === '1' ? await getHistory() : undefined,
  };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
