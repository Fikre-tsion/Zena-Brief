import { NextRequest, NextResponse } from 'next/server';
import { hasGeminiKey } from '@/lib/gemini';
import type { Lang } from '@/lib/sources';
import { checkRateLimit } from '@/lib/store';
import { cleanTextForSpeech } from '@/lib/tts';
import { ensureWavBytes } from '@/lib/wav';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

// Benchmarked live against Zena Brief's Gemini key (pure Amharic & English):
// - gemini-3.8-flash-lite-tts: ~3.8-4.3s, returns playable 24kHz audio/wav directly
// - gemini-3.1-flash-tts-preview: ~4.7s, returns 24kHz audio/l16 PCM (wrapped to WAV)
// - gemini-2.5-flash-preview-tts: ~4.5s, returns 24kHz audio/L16 PCM (wrapped to WAV)
const TTS_MODEL_CHAIN = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
] as const;

const VOICE_MAP = {
  female: 'Kore',
  male: 'Orus',
} as const;

const AZURE_VOICE_MAP: Record<Lang, Record<'female' | 'male', string>> = {
  am: {
    female: 'am-ET-MekdesNeural',
    male: 'am-ET-AmehaNeural',
  },
  en: {
    female: 'en-US-AvaNeural',
    male: 'en-US-AndrewNeural',
  },
};

const MAX_TEXT_CHARS = 900;
const RATE_LIMIT_MAX = 24;
const RATE_LIMIT_WINDOW_S = 60;
const MAX_CACHE_ENTRIES = 64;

interface CachedAudio {
  bytes: Uint8Array;
  contentType: string;
  provider: string;
}

const audioCache = new Map<string, CachedAudio>();

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

function hashKey(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function writeCache(key: string, entry: CachedAudio): void {
  if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const first = audioCache.keys().next().value;
    if (first) audioCache.delete(first);
  }
  audioCache.set(key, entry);
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeWithAzure(
  text: string,
  lang: Lang,
  voice: 'female' | 'male',
): Promise<CachedAudio | null> {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  if (!key || !region || !/^[a-z0-9-]+$/i.test(region)) return null;

  const xmlLang = lang === 'am' ? 'am-ET' : 'en-US';
  const voiceName = AZURE_VOICE_MAP[lang][voice];
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}"><voice name="${voiceName}">${escapeXml(text)}</voice></speak>`;

  try {
    const res = await fetch(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'ZenaBrief/1.0',
        },
        body: ssml,
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 512) return null;
    return {
      bytes: new Uint8Array(arr),
      contentType: 'audio/mpeg',
      provider: `azure:${voiceName}`,
    };
  } catch {
    return null;
  }
}

async function synthesizeWithGemini(
  text: string,
  voice: 'female' | 'male',
): Promise<CachedAudio | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const voiceName = VOICE_MAP[voice];
  const deadline = Date.now() + 18000;

  for (const model of TTS_MODEL_CHAIN) {
    const remaining = deadline - Date.now();
    if (remaining < 2500) break;

    try {
      const res = await fetch(`${GEMINI_BASE_URL}/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(Math.min(11500, remaining)),
      });

      if (!res.ok) continue;

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
          };
        }>;
      };

      const audioPart = data.candidates?.[0]?.content?.parts?.find(
        (p) => typeof p.inlineData?.data === 'string' && p.inlineData.data.length > 0,
      );
      if (!audioPart?.inlineData?.data) continue;

      const raw = Buffer.from(audioPart.inlineData.data, 'base64');
      if (raw.byteLength < 512) continue;

      const wavBytes = ensureWavBytes(new Uint8Array(raw), audioPart.inlineData.mimeType);
      return {
        bytes: wavBytes,
        contentType: 'audio/wav',
        provider: `${model}:${voiceName}`,
      };
    } catch {
      // Try next TTS model in chain.
    }
  }

  return null;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const rawText = (body as Record<string, unknown>).text;
  const rawLang = (body as Record<string, unknown>).lang;
  const rawVoice = (body as Record<string, unknown>).voice;

  if (typeof rawText !== 'string') {
    return NextResponse.json({ error: 'Missing text' }, { status: 400 });
  }

  const cleaned = cleanTextForSpeech(rawText).slice(0, MAX_TEXT_CHARS).trim();
  if (!cleaned) {
    return NextResponse.json({ error: 'Empty text' }, { status: 400 });
  }

  const lang: Lang = rawLang === 'am' ? 'am' : 'en';
  const voice: 'female' | 'male' = rawVoice === 'male' ? 'male' : 'female';

  const key = hashKey(`${lang}:${voice}:${cleaned}`);
  const cached = audioCache.get(key);
  if (cached) {
    return new NextResponse(Buffer.from(cached.bytes), {
      status: 200,
      headers: {
        'Content-Type': cached.contentType,
        'Content-Length': String(cached.bytes.byteLength),
        'X-TTS-Provider': cached.provider,
        'X-TTS-Cache': 'hit',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }

  const hasAzure = Boolean(process.env.AZURE_SPEECH_KEY?.trim() && process.env.AZURE_SPEECH_REGION?.trim());
  if (!hasAzure && !hasGeminiKey()) {
    return NextResponse.json(
      { error: 'No server TTS provider configured; fall back to device voice.' },
      { status: 503 },
    );
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`tts:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_S);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many audio requests. Try again shortly.' },
      { status: 429 },
    );
  }

  // Prefer native Azure Ethiopian neural voice if configured; otherwise Gemini Neural TTS (live & active).
  const synthesized =
    (hasAzure ? await synthesizeWithAzure(cleaned, lang, voice) : null) ??
    (await synthesizeWithGemini(cleaned, voice));

  if (!synthesized) {
    return NextResponse.json(
      { error: 'Studio voice temporarily unavailable; use device voice fallback.' },
      { status: 502 },
    );
  }

  writeCache(key, synthesized);

  return new NextResponse(Buffer.from(synthesized.bytes), {
    status: 200,
    headers: {
      'Content-Type': synthesized.contentType,
      'Content-Length': String(synthesized.bytes.byteLength),
      'X-TTS-Provider': synthesized.provider,
      'X-TTS-Cache': 'miss',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
    },
  });
}
