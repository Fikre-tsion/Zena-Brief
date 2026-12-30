import { NextResponse } from 'next/server';
import { getMarketsSnapshot } from '@/lib/markets-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload = await getMarketsSnapshot();
  if (!payload) {
    return NextResponse.json(
      { ok: false, error: 'Live public FX feeds are temporarily unavailable.' },
      { status: 503 },
    );
  }
  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
    },
  });
}
