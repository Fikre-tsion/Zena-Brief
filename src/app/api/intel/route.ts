import { NextResponse } from 'next/server';
import { fetchGlobalIntel, GLOBAL_INTEL_TTL_MS } from '@/lib/global-intel';
import { getGlobalIntelCache, saveGlobalIntelCache } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=21600',
};

export async function GET(): Promise<NextResponse> {
  const cached = await getGlobalIntelCache();
  if (cached) {
    const ageMs = Date.now() - Date.parse(cached.fetchedAt);
    if (!Number.isNaN(ageMs) && ageMs >= 0 && ageMs < GLOBAL_INTEL_TTL_MS) {
      return NextResponse.json(
        { ok: true, cached: true, ...cached },
        { headers: CACHE_HEADERS },
      );
    }
  }

  try {
    const snapshot = await fetchGlobalIntel();
    const anyOk = snapshot.sources.some((s) => s.status === 'ok');
    if (anyOk) {
      await saveGlobalIntelCache(snapshot);
    } else if (cached) {
      return NextResponse.json(
        { ok: true, cached: true, stale: true, ...cached },
        { headers: CACHE_HEADERS },
      );
    }
    return NextResponse.json(
      { ok: anyOk, cached: false, ...snapshot },
      { status: anyOk ? 200 : 503, headers: anyOk ? CACHE_HEADERS : { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.warn('Global intel fetch failed:', err instanceof Error ? err.message : 'Unknown error');
    if (cached) {
      return NextResponse.json(
        { ok: true, cached: true, stale: true, ...cached },
        { headers: CACHE_HEADERS },
      );
    }
    return NextResponse.json(
      { ok: false, error: 'Global intelligence sources temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
