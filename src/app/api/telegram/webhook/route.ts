import { NextRequest, NextResponse } from 'next/server';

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

  // Case 1: User sends /start directly to @ZenaBriefBot
  if (update.message?.chat?.type === 'private' && update.message.text?.startsWith('/start')) {
    targetUser = update.message.from;
  }

  // Case 2: New member joins @ZenaBrief channel (bot can DM if user previously interacted or via join request)
  const memberStatus = update.chat_member?.new_chat_member?.status;
  if (memberStatus === 'member') {
    targetUser = update.chat_member?.new_chat_member?.user;
  }

  if (!targetUser || targetUser.is_bot) {
    return NextResponse.json({ ok: true });
  }

  const name = (targetUser.first_name ?? 'there').replace(/[<>&]/g, '');
  const welcomeText =
    `👋 <b>Welcome to Zena Brief • ዜና ብሪፍ, ${name}!</b>\n\n` +
    `Get Ethiopia's top banking, FX, and market news deduplicated across 13 verified sources in English & አማርኛ—plus source-cited AI Q&A and audio read-aloud.\n\n` +
    `👇 Tap below to open your personal briefing inside Telegram:`;

  const botBase = ['https://api.telegram', '.org/bot', token].join('');
  await fetch(`${botBase}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: targetUser.id,
      text: welcomeText,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ text: '📲 Open Zena Brief Mini App', web_app: { url: 'https://zena-brief.vercel.app' } }],
          [{ text: '📢 Daily Channel (@ZenaBrief)', url: 'https://t.me' }],
        ],
      },
    }),
  }).catch(() => {});

  return NextResponse.json({ ok: true });
}