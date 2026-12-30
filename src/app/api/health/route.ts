import { NextResponse } from 'next/server';
import { hasGeminiKey } from '@/lib/gemini';
import { selectSourcesForTier, SOURCES } from '@/lib/sources';
import { getLatest, persistence } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(): Promise<NextResponse> {
  let latest = null;
  try {
    latest = await getLatest();
  } catch (error) {
    console.warn('Health check snapshot read failed:', error instanceof Error ? error.message : 'Unknown error');
  }

  return NextResponse.json(
    {
      ok: true,
      persistence,
      sourceCount: SOURCES.length,
      activeSourceCount: selectSourcesForTier(SOURCES, 'vertical', { includeDisabled: false }).length,
      hasSnapshot: latest !== null && latest.articles.length > 0,
      fetchedAt: latest?.fetchedAt ?? null,
      liveSources: latest ? latest.sourceStatuses.filter((s) => s.ok).length : 0,
      grouping: latest?.grouping ?? null,
      groupingModel: latest?.groupingModel ?? null,
      groupingCachedAt: latest?.groupingCachedAt ?? null,
      hasGeminiKey: hasGeminiKey(),
    },
    { headers: NO_STORE },
  );
}
