import { after, NextRequest, NextResponse } from 'next/server';
import { runIngest } from '@/lib/ingest';
import type { FeedResponse, FeedSnapshot } from '@/lib/sources';
import { FRESH_TTL_MS, getHistory, getLatest, persistence } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MIN_REFRESH_GAP_MS = 30_000;
const DEFAULT_HISTORY_LIMIT = 100;
const MAX_HISTORY_LIMIT = 300;
const NO_STORE = { 'Cache-Control': 'no-store' };

function toFeedResponse(snapshot: FeedSnapshot, stale?: boolean): FeedResponse {
  return {
    ...snapshot,
    health: {
      live: snapshot.sourceStatuses.filter((s) => s.ok).length,
      total: snapshot.sourceStatuses.length,
    },
    persistence,
    ...(stale ? { stale: true } : {}),
  };
}

function scheduleBackgroundRefresh(previous: FeedSnapshot): void {
  const task = async () => {
    try {
      await runIngest(previous);
    } catch (error) {
      console.warn(
        'Background feed refresh failed:',
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
  };

  try {
    after(task);
  } catch {
    void task();
  }
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const params = req.nextUrl.searchParams;

    if (params.get('history') === '1') {
      const rawLimit = Number.parseInt(params.get('limit') ?? String(DEFAULT_HISTORY_LIMIT), 10);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(MAX_HISTORY_LIMIT, Math.max(1, rawLimit))
        : DEFAULT_HISTORY_LIMIT;
      const history = await getHistory();
      return NextResponse.json(
        {
          articles: history.slice(0, limit),
          total: history.length,
          persistence,
        },
        { headers: NO_STORE },
      );
    }

    const snapshot = await getLatest();

    // Cold start or empty legacy snapshot: run ingest synchronously.
    if (!snapshot || snapshot.articles.length === 0) {
      try {
        const fresh = await runIngest(null);
        if (fresh.articles.length === 0) {
          return NextResponse.json(
            {
              error: 'All news sources are temporarily unavailable.',
              sourceStatuses: fresh.sourceStatuses,
              persistence,
            },
            { status: 503, headers: NO_STORE },
          );
        }
        return NextResponse.json(toFeedResponse(fresh), { headers: NO_STORE });
      } catch (error) {
        console.warn(
          'Cold-start feed ingest failed:',
          error instanceof Error ? error.message : 'Unknown error',
        );
        return NextResponse.json(
          { error: 'Unable to load news feed right now.', persistence },
          { status: 503, headers: NO_STORE },
        );
      }
    }

    const ageMs = Date.now() - Date.parse(snapshot.fetchedAt);
    const hasInvalidAge = Number.isNaN(ageMs);
    // Guard against empty-stories infinite refresh loop.
    const needsUpgrade = snapshot.stories.length > 0 && !snapshot.stories[0]?.scoreBreakdown;
    const isStale = hasInvalidAge || ageMs > FRESH_TTL_MS || needsUpgrade;
    const wantsRefresh = params.get('refresh') === '1';

    if (wantsRefresh && (hasInvalidAge || ageMs > MIN_REFRESH_GAP_MS || needsUpgrade)) {
      try {
        const fresh = await runIngest(snapshot);
        return NextResponse.json(toFeedResponse(fresh), { headers: NO_STORE });
      } catch (error) {
        console.warn(
          'Manual feed refresh failed, serving cached snapshot:',
          error instanceof Error ? error.message : 'Unknown error',
        );
        return NextResponse.json(toFeedResponse(snapshot, true), { headers: NO_STORE });
      }
    }

    if (isStale) {
      scheduleBackgroundRefresh(snapshot);
      return NextResponse.json(toFeedResponse(snapshot, true), { headers: NO_STORE });
    }

    return NextResponse.json(toFeedResponse(snapshot), { headers: NO_STORE });
  } catch (error) {
    console.warn('Feed route failed:', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json(
      { error: 'Feed service unavailable.', persistence },
      { status: 503, headers: NO_STORE },
    );
  }
}
