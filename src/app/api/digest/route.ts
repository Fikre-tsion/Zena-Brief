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

function getEditionInfo(slotParam: string | null): { title: string; time: string } {
  const slot = (slotParam ?? '').toLowerCase();
  if (slot === 'morning') return { title: 'Morning Briefing • የጠዋት ዜና', time: '7:30 AM EAT' };
  if (slot === 'afternoon') return { title: 'Afternoon Briefing • የከሰዓት ዜና', time: '1:00 PM EAT' };
  if (slot === 'evening') return { title: 'Evening Briefing • የምሽት ዜና', time: '7:30 PM EAT' };

  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = Number.parseInt(hourStr, 10) || 7;

  if (hour < 11) return { title: 'Morning Briefing • የጠዋት ዜና', time: '7:30 AM EAT' };
  if (hour < 17) return { title: 'Afternoon Briefing • የከሰዓት ዜና', time: '1:00 PM EAT' };
  return { title: 'Evening Briefing • የምሽት ዜና', time: '7:30 PM EAT' };
}

function formatDigestCaption(
  stories: Story[],
  dateLabel: string,
  edition: { title: string; time: string },
): string {
  const lines: string[] = [
    `🇪🇹 <b>Zena Brief — ${escapeHtml(edition.title)}</b>`,
    `<i>${escapeHtml(dateLabel)} · ${escapeHtml(edition.time)}</i>`,
    '',
  ];

  stories.slice(0, 3).forEach((story, idx) => {
    const lead = story.articles[0];
    if (!lead) return;
    const title = cleanHeadline(lead.title) || lead.title;
    const sources = [...new Set(story.articles.map((a) => a.sourceName))].slice(0, 3).join(', ');
    const badge = story.regulators?.length ? ` [${story.regulators.join('/')}]` : '';
    const summaryEn = story.summary?.en ? `\n${escapeHtml(story.summary.en)}` : '';

    lines.push(
      `<b>${idx + 1}. ${escapeHtml(title)}</b>${escapeHtml(badge)}${summaryEn}\n` +
        `📰 <a href="${lead.url}">${escapeHtml(sources)}</a>`,
      '',
    );
  });

  lines.push(`👇 <i>Read full Amharic & English stories, ask grounded AI questions, or listen aloud:</i>`);
  const full = lines.join('\n').trim();
  return full.length <= 1020 ? full : `${full.slice(0, 1016)}...`;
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

  // Always refresh feeds before scheduled broadcasts so Afternoon & Evening have the latest stories
  await runIngest(null);
  const snapshot = await getLatest();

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

  const edition = getEditionInfo(req.nextUrl.searchParams.get('slot'));
  const caption = formatDigestCaption(topStories, dateLabel, edition);
  const brandBanner = ['https://zena-brief', '.vercel.app/zena-banner.jpg'].join('');
  const miniAppUrl = ['https://t.me', '/ZenaBriefBot/app'].join('');
  const botBase = ['https://api.telegram', '.org/bot', token].join('');

  if (req.nextUrl.searchParams.get('dryRun') === '1') {
    return NextResponse.json({ ok: true, dryRun: true, edition, chatId, caption });
  }

  const photoRes = await fetch(`${botBase}/sendPhoto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      photo: brandBanner,
      caption,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [[{ text: '📲 Open Full Briefing & Ask AI →', url: miniAppUrl }]],
      },
    }),
  });

  const photoJson = await photoRes.json();
  if (!photoRes.ok || !photoJson.ok) {
    return NextResponse.json({ ok: false, telegramError: photoJson }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    edition: edition.title,
    sentTo: chatId,
    messageId: photoJson.result?.message_id,
    storiesSent: topStories.length,
  });
}

export async function GET(req: NextRequest) {
  return handleDigest(req);
}

export async function POST(req: NextRequest) {
  return handleDigest(req);
}