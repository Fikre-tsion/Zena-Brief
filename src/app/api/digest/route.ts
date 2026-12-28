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
    .replace(/#([\p{L}\p{N}_]+)/gu, '$1')
    .replace(/_/g, ' ')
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

function formatStoryCaption(story: Story, index: number, total: number, dateLabel: string): string {
  const lead = story.articles[0];
  const title = cleanHeadline(lead.title) || lead.title;
  const sources = [...new Set(story.articles.map((a) => a.sourceName))].slice(0, 3).join(', ');
  const badge = story.regulators?.length ? ` [${story.regulators.join('/')}]` : '';
  const summaryEn = story.summary?.en ? `\n\n${escapeHtml(story.summary.en)}` : '';
  const summaryAm = story.summary?.am ? `\n\n<i>${escapeHtml(story.summary.am)}</i>` : '';

  const header =
    index === 0
      ? `🇪🇹 <b>Zena Brief • ዜና ብሪፍ — Morning Briefing</b>\n<i>${escapeHtml(dateLabel)} · 7:30 AM EAT</i>\n\n`
      : '';

  const rawCaption =
    `${header}<b>${index + 1}/${total}. ${escapeHtml(title)}</b>${escapeHtml(badge)}` +
    `${summaryEn}${summaryAm}\n\n` +
    `📰 <a href="${lead.url}">${escapeHtml(sources)}</a>`;

  return rawCaption.length <= 1020 ? rawCaption : `${rawCaption.slice(0, 1016)}...`;
}

async function sendPhotoWithFallback(
  botBase: string,
  chatId: string,
  primaryPhoto: string | undefined,
  fallbackPhoto: string,
  caption: string,
  replyMarkup?: unknown,
): Promise<{ ok: boolean; photoUsed: string; messageId?: number; error?: unknown }> {
  const candidates = primaryPhoto ? [primaryPhoto, fallbackPhoto] : [fallbackPhoto];

  for (const photoUrl of candidates) {
    const res = await fetch(`${botBase}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        photo: photoUrl,
        caption,
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      return { ok: true, photoUsed: photoUrl, messageId: json.result?.message_id };
    }
  }

  return { ok: false, photoUsed: 'none', error: 'sendPhoto failed for all candidate URLs' };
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

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const fallbackBanner = ['https://zena-brief', '.vercel.app/zena-banner.jpg'].join('');
  const miniAppUrl = ['https://t.me', '/ZenaBriefBot/app'].join('');
  const botBase = ['https://api.telegram', '.org/bot', token].join('');

  if (req.nextUrl.searchParams.get('dryRun') === '1') {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      chatId,
      cards: topStories.map((s, i) => ({
        story: i + 1,
        photo: s.articles[0]?.imageUrl ?? fallbackBanner,
        caption: formatStoryCaption(s, i, topStories.length, dateLabel),
      })),
    });
  }

  const results = [];
  for (let i = 0; i < topStories.length; i++) {
    const story = topStories[i];
    const caption = formatStoryCaption(story, i, topStories.length, dateLabel);
    const isLast = i === topStories.length - 1;
    const replyMarkup = isLast
      ? { inline_keyboard: [[{ text: '📲 Open Full Briefing & Ask AI →', url: miniAppUrl }]] }
      : undefined;

    const sent = await sendPhotoWithFallback(
      botBase,
      chatId,
      story.articles[0]?.imageUrl,
      fallbackBanner,
      caption,
      replyMarkup,
    );
    results.push({ story: i + 1, ...sent });
  }

  return NextResponse.json({
    ok: results.every((r) => r.ok),
    sentTo: chatId,
    photosPerDay: results.length,
    results,
  });
}

export async function GET(req: NextRequest) {
  return handleDigest(req);
}

export async function POST(req: NextRequest) {
  return handleDigest(req);
}