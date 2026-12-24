import { NextResponse, type NextRequest } from 'next/server';
import { COOLDOWN_MS, ingest, publicRefreshAllowed } from '@/lib/ingest';
import { getLatest } from '@/lib/store';


export const maxDuration = 60;

function hasSecret(request: NextRequest): boolean {
  const secret = process.env.INGEST_SECRET;
  const given = request.headers.get('x-ingest-secret') ?? request.nextUrl.searchParams.get('secret');
  return Boolean(secret) && given === secret;
}

async function respond(trusted: boolean) {
  const latest = await getLatest();
  if (!trusted && latest && Date.now() - Date.parse(latest.fetchedAt) < COOLDOWN_MS) {
    return NextResponse.json({ skipped: true, reason: 'Updated less than a minute ago' });
  }
  const { snapshot, geminiError } = await ingest();
  return NextResponse.json({
    skipped: false,
    fetchedAt: snapshot.fetchedAt,
    articles: snapshot.articles.length,
    stories: snapshot.clusters.length,
    multiSource: snapshot.clusters.filter((c) => c.uniqueSourceCount > 1).length,
    grouping: snapshot.grouping,
    geminiError,
    sources: snapshot.sourceStatuses,
  });
}

export async function POST(request: NextRequest) {
  const trusted = hasSecret(request);
  if (!trusted && !publicRefreshAllowed()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return respond(trusted);
}

export async function GET(request: NextRequest) {
  if (!hasSecret(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return respond(true);
}
