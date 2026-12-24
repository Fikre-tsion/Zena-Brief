import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { runIngest } from '@/lib/ingest';
import { getLatest, persistence } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const MIN_MANUAL_GAP_MS = 60_000;
const NO_STORE = { 'Cache-Control': 'no-store' };

function getConfiguredSecrets(): string[] {
  const candidates = [process.env.INGEST_SECRET?.trim(), process.env.CRON_SECRET?.trim()];
  return [...new Set(candidates.filter((s): s is string => Boolean(s && s.length > 0)))];
}

function isAuthorizedBearer(authHeader: string | null, secrets: string[]): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = Buffer.from(authHeader.slice(7), 'utf8');
  let matched = false;
  for (const secret of secrets) {
    const expected = Buffer.from(secret, 'utf8');
    if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
      matched = true;
    }
  }
  return matched;
}

async function handleIngest(req: NextRequest): Promise<NextResponse> {
  // Check authorization BEFORE reading Redis or triggering any upstream call.
  const secrets = getConfiguredSecrets();
  const hasSecret = secrets.length > 0;

  if (hasSecret && !isAuthorizedBearer(req.headers.get('authorization'), secrets)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  }

  // Only authenticated callers may bypass the cooldown with ?force=1.
  const canForce = hasSecret && req.nextUrl.searchParams.get('force') === '1';

  try {
    const latest = await getLatest();

    if (!canForce && latest && latest.articles.length > 0) {
      const ageMs = Date.now() - Date.parse(latest.fetchedAt);
      if (!Number.isNaN(ageMs) && ageMs < MIN_MANUAL_GAP_MS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((MIN_MANUAL_GAP_MS - ageMs) / 1000));
        return NextResponse.json(
          {
            ok: true,
            skipped: true,
            reason: 'cooldown',
            retryAfterSeconds,
            fetchedAt: latest.fetchedAt,
            count: latest.articles.length,
            storyCount: latest.stories.length,
            grouping: latest.grouping,
            persistence,
          },
          { headers: NO_STORE },
        );
      }
    }

    const snapshot = await runIngest(latest);
    if (snapshot.articles.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'All sources failed during ingest.',
          sourceStatuses: snapshot.sourceStatuses,
          persistence,
        },
        { status: 503, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        skipped: false,
        fetchedAt: snapshot.fetchedAt,
        count: snapshot.articles.length,
        storyCount: snapshot.stories.length,
        grouping: snapshot.grouping,
        ...(snapshot.groupingModel ? { groupingModel: snapshot.groupingModel } : {}),
        ...(snapshot.groupingCachedAt ? { groupingCachedAt: snapshot.groupingCachedAt } : {}),
        health: {
          live: snapshot.sourceStatuses.filter((s) => s.ok).length,
          total: snapshot.sourceStatuses.length,
        },
        sourceStatuses: snapshot.sourceStatuses,
        persistence,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    console.warn('Ingest route failed:', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json(
      { ok: false, error: 'Ingest failed.' },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return handleIngest(req);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return handleIngest(req);
}
