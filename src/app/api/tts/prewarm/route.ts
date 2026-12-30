import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { selectDigestStories } from '@/lib/digest';
import type { Lang } from '@/lib/sources';
import { getLatest } from '@/lib/store';
import { extractStoryBody, formatStorySpeechScript } from '@/lib/tts';
import { isServerTtsConfigured, synthesizeSpeechAudio } from '@/lib/tts-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const NO_STORE = { 'Cache-Control': 'no-store' };
const PREWARM_DEADLINE_MS = 22_000;

function getConfiguredSecrets(): string[] {
  const candidates = [process.env.CRON_SECRET?.trim(), process.env.INGEST_SECRET?.trim()];
  return [...new Set(candidates.filter((s): s is string => Boolean(s && s.length > 0)))];
}

function isAuthorizedBearer(authHeader: string | null, secrets: string[]): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = createHash('sha256').update(authHeader.slice(7).trim(), 'utf8').digest();
  let matched = false;
  for (const secret of secrets) {
    const expected = createHash('sha256').update(secret, 'utf8').digest();
    if (timingSafeEqual(provided, expected)) matched = true;
  }
  return matched;
}

function parseLangs(raw: string | null): Lang[] {
  if (!raw) return ['am', 'en'];
  const tokens = raw
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter((t): t is Lang => t === 'am' || t === 'en');
  return tokens.length > 0 ? [...new Set(tokens)] : ['am', 'en'];
}

async function handlePrewarm(req: NextRequest): Promise<NextResponse> {
  const secrets = getConfiguredSecrets();
  const hasSecret = secrets.length > 0;
  if (!hasSecret && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { ok: false, error: 'Prewarm secret is not configured.' },
      { status: 503, headers: NO_STORE },
    );
  }
  if (hasSecret && !isAuthorizedBearer(req.headers.get('authorization'), secrets)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  }

  if (!isServerTtsConfigured()) {
    return NextResponse.json(
      { ok: false, providerConfigured: false, error: 'No server TTS provider configured.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const rawCount = Number.parseInt(req.nextUrl.searchParams.get('count') ?? '5', 10);
  const count = Number.isFinite(rawCount) ? Math.max(1, Math.min(5, rawCount)) : 5;
  const langs = parseLangs(req.nextUrl.searchParams.get('langs'));
  const voice: 'female' | 'male' =
    req.nextUrl.searchParams.get('voice') === 'male' ? 'male' : 'female';

  const snapshot = await getLatest();
  const topStories = selectDigestStories(snapshot?.stories ?? [], count);
  if (topStories.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'No stories available to prewarm.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const startedAt = Date.now();
  const deadline = startedAt + PREWARM_DEADLINE_MS;
  let warmed = 0;
  let cacheHits = 0;
  let failed = 0;
  let timedOut = false;

  for (const lang of langs) {
    for (let i = 0; i < topStories.length; i += 1) {
      const remaining = deadline - Date.now();
      if (remaining < 3000) {
        timedOut = true;
        break;
      }
      const story = topStories[i];
      const lead = story.articles.find((a) => a.lang === lang) ?? story.articles[0];
      const script = formatStorySpeechScript({
        sourceLabel: lead.sourceName,
        headline: lead.title,
        body: extractStoryBody(story, lang, false),
        lang,
        position: { index: i, total: topStories.length },
      });
      const res = await synthesizeSpeechAudio({
        text: script,
        lang,
        voice,
        geminiBudgetMs: Math.min(9000, remaining),
        persistToRedis: true,
      });
      if (res.ok) {
        if (res.cache === 'miss') warmed += 1;
        else cacheHits += 1;
      } else {
        failed += 1;
      }
    }
    if (timedOut) break;
  }

  return NextResponse.json(
    {
      ok: failed === 0 || warmed + cacheHits > 0,
      providerConfigured: true,
      stories: topStories.length,
      langs,
      voice,
      warmed,
      cacheHits,
      failed,
      timedOut,
      elapsedMs: Date.now() - startedAt,
    },
    { headers: NO_STORE },
  );
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return handlePrewarm(req);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return handlePrewarm(req);
}
