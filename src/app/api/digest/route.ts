import { NextRequest, NextResponse } from 'next/server';
import { runIngest } from '@/lib/ingest';
import type { Story } from '@/lib/sources';
import { getLatest } from '@/lib/store';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cleanHeadline(raw: string): string {
  return raw
    .replace(/^(?:#[\p{L}\p{N}_]+[\s:፦|•·-]*)+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAuthorized(req: NextRequest): boolean {
  const secrets = [process.env.CRON_SECRET, process.env.INGEST_SECRET].filter(
    (s): s is string => Boolean(s && s.trim()),
  );
  if (secrets.length === 0) return true;

  const auth = req.headers.get('authorization') ?? '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const querySecret = req.nextUrl.searchParams.get('secret') ?? '';
  return secrets.includes(bearer) || secrets.includes(querySecret);
}

function formatMorningDigest(stories: Story[], compact = false): string {
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const lines: string[] = [
    `🇪🇹 <b>Zena Brief • ዜና ብሪፍ — Morning Briefing</b>`,
    `<i>${escapeHtml(dateLabel)} · 7:30 AM EAT</i>`,
    '',
  ];

  stories.slice(0, 3).forEach((story, idx) => {
    const lead = story.articles[0];
    if (!lead) return;
    const title = cleanHeadline(lead.title) || lead.title;
    const sources = [...new Set(story.articles.map((a) => a.sourceName))].slice(0, 3).join(', ');
    const badge = story.regulators?.length ? ` [${story.regulators.join('/')}]` : '';
    const summaryEn = !compact && story.summary?.en ? `\n${escapeHtml(story.summary.en)}` : '';
    const summaryAm = !compact && story.summary?.am ? `\n<i>${escapeHtml(story.summary.am)}</i>` : '';

    lines.push(
      `<b>${idx + 1}. ${escapeHtml(title)}</b>${escapeHtml(badge)}${summaryEn}${summaryAm}\n` +
        `📰 <a href="${lead.url}">${escapeHtml(sources)}</a>`,
      '',
    );
  });

  lines.push(`👇 <i>Read full stories, ask grounded AI questions, or listen in Amharic:</i>`);
  return lines.join('\n').trim();
}

async function handleDigest(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHANNEL_ID?.trim();
  if (!token || !chatId) {
    return NextResponse.json(
      { ok: false, error: 'Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID' },
      { status: 500 },
    );
  }

  let snapshot = await getLatest();
  if (!snapshot || snapshot.stories.length < 3 || req.nextUrl.searchParams.get('refresh') === '1') {
    await runIngest(null);
    snapshot = await getLatest();
  }

  const topStories = (snapshot?.stories ?? []).slice(0, 3);
  if (topStories.length === 0) {
    return NextResponse.json({ ok: false, error: 'No stories available to broadcast' }, { status: 503 });
  }

  const fullText = formatMorningDigest(topStories, false);
  const compactCaption = formatMorningDigest(topStories, true);
  const leadPhoto =
    topStories.find((s) => s.articles[0]?.imageUrl)?.articles[0]?.imageUrl ??
    'https://' + 'zena-brief.vercel.app/zena-banner.jpg';

  const miniAppUrl = 'https://' + 't.me/ZenaBriefBot/app';
  const replyMarkup = {
    inline_keyboard: [[{ text: '📲 Open Full Briefing & Ask AI →', url: miniAppUrl }]],
  };

  if (req.nextUrl.searchParams.get('dryRun') === '1') {
    return NextResponse.json({ ok: true, dryRun: true, chatId, leadPhoto, preview: fullText });
  }

  const botBase = ['https://api.telegram', '.org/bot', token].join('');

  // Try sending as a photo card if caption fits Telegram's 1024-char limit
  if (compactCaption.length <= 1000) {
    const photoRes = await fetch(`${botBase}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        photo: leadPhoto,
        caption: compactCaption,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }),
    });
    const photoJson = await photoRes.json();
    if (photoRes.ok && photoJson.ok) {
      return NextResponse.json({
        ok: true,
        mode: 'photo',
        sentTo: chatId,
        messageId: photoJson.result?.message_id,
        storiesSent: topStories.length,
      });
    }
  }

  // Fallback to full rich HTML text message
  const msgRes = await fetch(`${botBase}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: fullText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: replyMarkup,
    }),
  });

  const msgJson = await msgRes.json();
  if (!msgRes.ok || !msgJson.ok) {
    return NextResponse.json({ ok: false, telegramError: msgJson }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    mode: 'text',
    sentTo: chatId,
    messageId: msgJson.result?.message_id,
    storiesSent: topStories.length,
  });
}

export async function GET(req: NextRequest) {
  return handleDigest(req);
}

export async function POST(req: NextRequest) {
  return handleDigest(req);
}