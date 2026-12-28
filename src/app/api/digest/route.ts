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

function getEditionInfo(slotParam: string | null): { slot: string; title: string; enTitle: string; time: string } {
  const slot = (slotParam ?? '').toLowerCase();
  if (slot === 'morning') {
    return { slot: 'morning', title: 'Morning Briefing • የጠዋት ዜና', enTitle: 'Morning Briefing', time: '7:30 AM EAT' };
  }
  if (slot === 'afternoon') {
    return { slot: 'afternoon', title: 'Afternoon Briefing • የከሰዓት ዜና', enTitle: 'Afternoon Briefing', time: '1:00 PM EAT' };
  }
  if (slot === 'evening') {
    return { slot: 'evening', title: 'Evening Briefing • የምሽት ዜና', enTitle: 'Evening Briefing', time: '7:30 PM EAT' };
  }

  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = Number.parseInt(hourStr, 10) || 7;

  if (hour < 11) {
    return { slot: 'morning', title: 'Morning Briefing • የጠዋት ዜና', enTitle: 'Morning Briefing', time: '7:30 AM EAT' };
  }
  if (hour < 17) {
    return { slot: 'afternoon', title: 'Afternoon Briefing • የከሰዓት ዜና', enTitle: 'Afternoon Briefing', time: '1:00 PM EAT' };
  }
  return { slot: 'evening', title: 'Evening Briefing • የምሽት ዜና', enTitle: 'Evening Briefing', time: '7:30 PM EAT' };
}

function getOfficialPublicImage(stories: Story[]): string | undefined {
  // Only re-host images from official public institutions (NBE, ECMA, ESX, ENA)
  const officialIds = new Set(['nbe', 'ecma', 'esx', 'ena']);
  for (const story of stories) {
    for (const art of story.articles) {
      if (!officialIds.has(art.sourceId) || !art.imageUrl) continue;
      if (art.imageUrl.startsWith('https://')) return art.imageUrl;
    }
  }
  return undefined;
}

async function fetchImageBlob(url: string): Promise<{ blob: Blob; filename: string } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ZenaBriefBot/1.0)',
        Accept: 'image/png,image/jpeg,image/webp,image/*',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1024 || buf.byteLength > 8 * 1024 * 1024) return null;
    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
    return { blob: new Blob([buf], { type: contentType }), filename: `card.${ext}` };
  } catch {
    return null;
  }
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

  // Pick a Latin/English headline for clean Edge font rendering on the dynamic OG card
  const leadStory = topStories[0];
  const cardHeadline =
    leadStory.summary?.en ||
    leadStory.articles.find((a) => a.lang === 'en')?.title ||
    cleanHeadline(leadStory.articles[0].title);
  const cardSource = leadStory.articles[0].sourceName;

  const baseAppUrl = ['https://zena-brief', '.vercel.app'].join('');
  const ogParams = new URLSearchParams({
    slot: edition.slot,
    edition: `${edition.enTitle} · ${edition.time}`,
    date: dateLabel,
    headline: cardHeadline,
    source: cardSource,
  });
  const dynamicCardUrl = `${baseAppUrl}/api/og/digest?${ogParams.toString()}`;
  const officialPhotoUrl = getOfficialPublicImage(topStories);
  const chosenImageUrl = officialPhotoUrl ?? dynamicCardUrl;

  const miniAppUrl = ['https://t.me', '/ZenaBriefBot/app'].join('');
  const botBase = ['https://api.telegram', '.org/bot', token].join('');

  if (req.nextUrl.searchParams.get('dryRun') === '1') {
    return NextResponse.json({ ok: true, dryRun: true, edition, chosenImageUrl, caption });
  }

  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  form.append(
    'reply_markup',
    JSON.stringify({
      inline_keyboard: [[{ text: '📲 Open Full Briefing & Ask AI →', url: miniAppUrl }]],
    }),
  );

  const blobData = await fetchImageBlob(chosenImageUrl);
  if (blobData) {
    form.append('photo', blobData.blob, blobData.filename);
  } else {
    form.append('photo', `${baseAppUrl}/zena-banner.jpg`);
  }

  const photoRes = await fetch(`${botBase}/sendPhoto`, {
    method: 'POST',
    body: form,
  });

  const photoJson = await photoRes.json();
  if (!photoRes.ok || !photoJson.ok) {
    return NextResponse.json({ ok: false, telegramError: photoJson }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    edition: edition.title,
    imageSource: officialPhotoUrl ? 'official_public_press' : 'dynamic_headline_card',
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