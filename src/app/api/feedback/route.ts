import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  formatFeedbackTelegramMessage,
  sanitizeFeedbackInput,
  type FeedbackSender,
} from '@/lib/feedback';
import { appendFeedbackEntry, checkRateLimit } from '@/lib/store';
import { verifyTelegramInitData } from '@/lib/telegram-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_S = 600;
const NO_STORE = { 'Cache-Control': 'no-store' };

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`feedback:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_S);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many feedback submissions. Please try again shortly.' },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(rl.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400, headers: NO_STORE });
  }

  const parsed = sanitizeFeedbackInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400, headers: NO_STORE });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const targetChatId =
    process.env.TELEGRAM_FEEDBACK_CHAT_ID?.trim() ||
    process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() ||
    '';
  const rawThreadId = process.env.TELEGRAM_FEEDBACK_THREAD_ID?.trim() || '';
  const threadId = /^\d+$/.test(rawThreadId) ? Number.parseInt(rawThreadId, 10) : undefined;

  // Verify Telegram WebApp initData HMAC when provided so usernames/IDs cannot be spoofed.
  const rawInitData =
    body && typeof body === 'object' && typeof (body as { initData?: unknown }).initData === 'string'
      ? (body as { initData: string }).initData
      : '';
  let sender: FeedbackSender = { verified: false };
  if (rawInitData && botToken) {
    const check = verifyTelegramInitData(rawInitData, botToken);
    if (check.ok && check.user) {
      sender = {
        verified: true,
        id: check.user.id,
        firstName: check.user.first_name,
        username: check.user.username,
      };
    }
  }

  const id = `fb-${randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();

  // Always persist first so no user feedback is ever lost if Telegram delivery fails or is unset.
  await appendFeedbackEntry({
    id,
    category: parsed.data.category,
    note: parsed.data.note,
    topics: parsed.data.topics,
    lang: parsed.data.lang,
    verified: sender.verified,
    ...(sender.verified && sender.id != null ? { telegramUserId: sender.id } : {}),
    ...(sender.verified && sender.username ? { telegramUsername: sender.username } : {}),
    createdAt,
  });

  if (botToken && targetChatId) {
    const text = formatFeedbackTelegramMessage({
      id,
      feedback: parsed.data,
      sender,
      createdAtIso: createdAt,
    });
    const tgPayload: Record<string, unknown> = {
      chat_id: targetChatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(threadId !== undefined ? { message_thread_id: threadId } : {}),
    };

    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tgPayload),
        signal: AbortSignal.timeout(7000),
      });
      if (tgRes.ok) {
        return NextResponse.json({ ok: true, id, delivered: 'telegram' }, { headers: NO_STORE });
      }
      console.warn(`Feedback Telegram forward failed: HTTP ${tgRes.status}`);
    } catch (err) {
      console.warn('Feedback Telegram forward error:', err instanceof Error ? err.message : 'Unknown');
    }
  }

  return NextResponse.json({ ok: true, id, delivered: 'stored' }, { headers: NO_STORE });
}
