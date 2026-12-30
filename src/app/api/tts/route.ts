import { NextRequest, NextResponse } from 'next/server';
import type { Lang } from '@/lib/sources';
import { checkRateLimit } from '@/lib/store';
import { isServerTtsConfigured, synthesizeSpeechAudio } from '@/lib/tts-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

const RATE_LIMIT_MAX = 24;
const RATE_LIMIT_WINDOW_S = 60;

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export async function POST(req: NextRequest) {
  if (!isServerTtsConfigured()) {
    return NextResponse.json(
      { error: 'No server TTS provider configured; fall back to device voice.' },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  // Rate-limit BEFORE reading/parsing body or running regexes (H-2).
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`tts:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_S);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many audio requests. Try again shortly.' },
      { status: 429, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400, headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400, headers: { 'Cache-Control': 'private, no-store' } });
  }

  const rawText = (body as Record<string, unknown>).text;
  const rawLang = (body as Record<string, unknown>).lang;
  const rawVoice = (body as Record<string, unknown>).voice;

  if (typeof rawText !== 'string') {
    return NextResponse.json({ error: 'Missing text' }, { status: 400, headers: { 'Cache-Control': 'private, no-store' } });
  }

  const lang: Lang = rawLang === 'am' ? 'am' : 'en';
  const voice: 'female' | 'male' = rawVoice === 'male' ? 'male' : 'female';

  const result = await synthesizeSpeechAudio({
    text: rawText,
    lang,
    voice,
    persistToRedis: false,
  });
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  return new NextResponse(Buffer.from(result.bytes), {
    status: 200,
    headers: {
      'Content-Type': result.contentType,
      'Content-Length': String(result.bytes.byteLength),
      'X-TTS-Cache': result.cache,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
