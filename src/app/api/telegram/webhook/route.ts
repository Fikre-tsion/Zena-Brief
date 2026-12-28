import { NextRequest, NextResponse } from 'next/server';
import { SOURCES } from '@/lib/sources';

interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
}

interface TgUpdate {
  message?: {
    chat?: { id: number; type?: string };
    from?: TgUser;
    text?: string;
  };
  chat_member?: {
    new_chat_member?: {
      status?: string;
      user?: TgUser;
    };
  };
}

export async function POST(req: NextRequest) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  let update: TgUpdate;
  try {
    update = (await req.json()) as TgUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  let targetUser: TgUser | undefined;

  if (update.message?.chat?.type === 'private' && update.message.text?.startsWith('/start')) {
    targetUser = update.message.from;
  }

  const memberStatus = update.chat_member?.new_chat_member?.status;
  if (memberStatus === 'member') {
    targetUser = update.chat_member?.new_chat_member?.user;
  }

  if (!targetUser || targetUser.is_bot) {
    return NextResponse.json({ ok: true });
  }

  const botBase = ['https://api.telegram', '.org/bot', token].join('');
  const miniAppUrl = ['https://zena-brief', '.vercel.app'].join('');
  const channelUrl = ['https://t.me', '/ZenaBrief'].join('');

  // 1. Send a friendly waving mascot sticker (Duolingo-style greeting)
  await fetch(`${botBase}/sendSticker`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: targetUser.id,
      sticker: 'CAACAgIAAxkBAAIBY2Z1a0t9AAGz8k5AAQAB',
    }),
  }).catch(() => {});

  // 2. Send the personalized welcome card with working full links
  const name = (targetUser.first_name ?? 'there').replace(/[<>&]/g, '');
  const activeCount = SOURCES.filter((s) => (s.tier ?? 'core') === 'core' || s.defaultEnabled !== false).length;
  const welcomeText =
    `👋 <b>Welcome to Zena Brief • ዜና ብሪፍ, ${name}!</b>\n\n` +
    `Your daily Ethiopian banking, FX, and market briefing—deduplicated across ${activeCount} active verified sources (${SOURCES.length} catalog) in English & አማርኛ, with source-cited AI Q&A and audio read-aloud.\n\n` +
    `👇 Tap below to open your personal briefing or join our daily channel:`;

  await fetch(`${botBase}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: targetUser.id,
      text: welcomeText,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ text: '📲 Open Zena Brief Mini App', web_app: { url: miniAppUrl } }],
          [{ text: '📢 Daily Channel (@ZenaBrief)', url: channelUrl }],
        ],
      },
    }),
  }).catch(() => {});

  return NextResponse.json({ ok: true });
}