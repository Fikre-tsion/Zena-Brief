import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { runIngest } from '@/lib/ingest';
import { SOURCE_TIERS, type SourceTier } from '@/lib/sources';
import { getLatest, persistence } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MIN_MANUAL_GAP_MS = 60_000;
const NO_STORE = { 'Cache-Control': 'no-store' };

function getConfiguredSecrets(): string[] {
  const candidates = [process.env.INGEST_SECRET?.trim(), process.env.CRON_SECRET?.trim()];
  return [...new Set(candidates.filter((s): s is string => Boolean(s && s.length > 0)))];
}

function isAuthorizedBearer(authHeader: string | null, secrets: string[]): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const providedDigest = createHash('sha256').update(authHeader.slice(7), 'utf8').digest();
  let matched = false;
  for (const secret of secrets) {
    const expectedDigest = createHash('sha256').update(secret, 'utf8').digest();
    if (timingSafeEqual(providedDigest, expectedDigest)) {
      matched = true;
    }
  }
  return matched;
}

async function handleIngest(req: NextRequest): Promise<NextResponse> {
  // Check authorization BEFORE reading Redis or triggering any upstream call.
  const secrets = getConfiguredSecrets();
  const hasSecret = secrets.length > 0;

  // Fail closed in production when ingest secrets are unset.
  if (!hasSecret && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { ok: false, error: 'Ingest secret is not configured.' },
      { status: 503, headers: NO_STORE },
    );
  }

  if (hasSecret && !isAuthorizedBearer(req.headers.get('authorization'), secrets)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  }

  // Only authenticated callers may bypass the cooldown with ?force=1.
  const canForce = hasSecret && req.nextUrl.searchParams.get('force') === '1';
  const rawTier = req.nextUrl.searchParams.get('tier')?.trim() ?? '';
  if (rawTier && !(SOURCE_TIERS as readonly string[]).includes(rawTier)) {
    return NextResponse.json(
      { ok: false, error: 'Invalid tier parameter.' },
      { status: 400, headers: NO_STORE },
    );
  }
  const tier: SourceTier | undefined = rawTier ? (rawTier as SourceTier) : undefined;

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

    const snapshot = await runIngest(latest, tier);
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
