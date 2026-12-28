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

function resolveStoryImage(story: Story): string | undefined {
  for (const art of story.articles) {
    if (!art.imageUrl) continue;
    if (art.imageUrl.startsWith('/')) {
      return ['https://zena-brief', '.vercel.app', art.imageUrl].join('');
    }
    if (art.imageUrl.startsWith('https://')) {
      return art.imageUrl;
    }
  }
  return undefined;
}

async function fetchImageBlob(url: string): Promise<{ blob: Blob; filename: string } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ZenaBriefBot/1.0)',
        Accept: 'image/jpeg,image/png,image/webp,image/*',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1024 || buf.byteLength > 8 * 1024 * 1024) return null;
    const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
    return {
      blob: new Blob([buf], { type: contentType }),
      filename: `news.${ext}`,
    };
  } catch {
    return null;
  }
}

function formatAlbumCaption(stories: Story[], dateLabel: string): string {
  const lines: string[] = [
    `🇪🇹 <b>Zena Brief • ዜና ብሪፍ — Morning Briefing</b>`,
    `<i>${escapeHtml(dateLabel)} · 7:30 AM EAT</i>`,
    '',
  ];

  stories.forEach((story, idx) => {
    const lead = story.articles[0];
    if (!lead) return;
    const title = cleanHeadline(lead.title) || lead.title;
    const sources = [...new Set(story.articles.map((a) => a.sourceName))].slice(0, 2).join(', ');
    const badge = story.regulators?.length ? ` [${story.regulators.join('/')}]` : '';
    const summaryEn = story.summary?.en ? `\n${escapeHtml(story.summary.en)}` : '';

    lines.push(
      `<b>${idx + 1}. ${escapeHtml(title)}</b>${escapeHtml(badge)}${summaryEn}\n` +
        `📰 <a href="${lead.url}">${escapeHtml(sources)}</a>`,
      '',
    );
  });

  lines.push(`📲 Open full Amharic & English audio briefing: @ZenaBriefBot`);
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

  let snapshot = await getLatest();
  if (!snapshot || snapshot.stories.length < 3 || req.nextUrl.searchParams.get('refresh') === '1') {
    await runIngest(null);
    snapshot = await getLatest();
  }

  const allStories = snapshot?.stories ?? [];
  if (allStories.length === 0) {
    return NextResponse.json({ ok: false, error: 'No stories available to broadcast' }, { status: 503 });
  }

  // Prioritize stories that actually have real news photos for the collage
  const withPhotos = allStories.filter((s) => Boolean(resolveStoryImage(s)));
  const withoutPhotos = allStories.filter((s) => !resolveStoryImage(s));
  const selected = [...withPhotos, ...withoutPhotos].slice(0, 3);

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const caption = formatAlbumCaption(selected, dateLabel);
  const botBase = ['https://api.telegram', '.org/bot', token].join('');
  const fallbackBanner = ['https://zena-brief', '.vercel.app/zena-banner.jpg'].join('');

  if (req.nextUrl.searchParams.get('dryRun') === '1') {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      chatId,
      selectedImages: selected.map((s) => resolveStoryImage(s) ?? 'none'),
      caption,
    });
  }

  // Download real story images as binary blobs so Telegram accepts 100% of them
  const form = new FormData();
  form.append('chat_id', chatId);

  const mediaItems: Array<{
    type: 'photo';
    media: string;
    caption?: string;
    parse_mode?: 'HTML';
  }> = [];

  for (let i = 0; i < selected.length; i++) {
    const imgUrl = resolveStoryImage(selected[i]);
    if (!imgUrl) continue;
    const downloaded = await fetchImageBlob(imgUrl);
    if (!downloaded) continue;

    const attachKey = `photo_${i}`;
    form.append(attachKey, downloaded.blob, downloaded.filename);
    mediaItems.push({
      type: 'photo',
      media: `attach://${attachKey}`,
      ...(mediaItems.length === 0 ? { caption, parse_mode: 'HTML' } : {}),
    });
  }

  // If 2+ real news photos downloaded, send as one unified collage post (like Tikvah)
  if (mediaItems.length >= 2) {
    form.append('media', JSON.stringify(mediaItems));
    const groupRes = await fetch(`${botBase}/sendMediaGroup`, {
      method: 'POST',
      body: form,
    });
    const groupJson = await groupRes.json();
    if (groupRes.ok && groupJson.ok) {
      return NextResponse.json({
        ok: true,
        mode: 'media_group_collage',
        realPhotosAttached: mediaItems.length,
        sentTo: chatId,
        storiesSent: selected.length,
      });
    }
  }

  // Single photo fallback (1 real news photo or fallback banner)
  const singleForm = new FormData();
  singleForm.append('chat_id', chatId);
  singleForm.append('caption', caption);
  singleForm.append('parse_mode', 'HTML');
  singleForm.append(
    'reply_markup',
    JSON.stringify({
      inline_keyboard: [
        [{ text: '📲 Open Full Briefing & Ask AI →', url: ['https://t.me', '/ZenaBriefBot/app'].join('') }],
      ],
    }),
  );

  const firstRealUrl = selected.map(resolveStoryImage).find(Boolean);
  const downloadedSingle = firstRealUrl ? await fetchImageBlob(firstRealUrl) : null;
  if (downloadedSingle) {
    singleForm.append('photo', downloadedSingle.blob, downloadedSingle.filename);
  } else {
    singleForm.append('photo', fallbackBanner);
  }

  const photoRes = await fetch(`${botBase}/sendPhoto`, {
    method: 'POST',
    body: singleForm,
  });
  const photoJson = await photoRes.json();

  return NextResponse.json({
    ok: Boolean(photoRes.ok && photoJson.ok),
    mode: downloadedSingle ? 'single_real_photo' : 'fallback_banner',
    sentTo: chatId,
    messageId: photoJson.result?.message_id,
    storiesSent: selected.length,
  });
}

export async function GET(req: NextRequest) {
  return handleDigest(req);
}

export async function POST(req: NextRequest) {
  return handleDigest(req);
}