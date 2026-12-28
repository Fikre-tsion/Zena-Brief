import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  buildDigestSlotKey,
  cleanHeadline,
  formatAlbumCaptionHtml,
  formatDigestMessageHtml,
  pickConstructiveSignal,
  pickStoryMedia,
  resolveDigestCount,
  resolveDigestEdition,
  resolveImageMode,
  selectDigestStories,
  type DigestMediaItem,
} from '@/lib/digest';
import { isAllowedImageUrl } from '@/lib/image-policy';
import { runIngest } from '@/lib/ingest';
import { SOURCES } from '@/lib/sources';
import { claimDigestSlot, FRESH_TTL_MS, getLatest } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIN_IMAGE_BYTES = 1024;
const MAX_IMAGE_REDIRECTS = 2;
const ALLOWED_RASTER_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function getConfiguredSecrets(): string[] {
  const candidates = [process.env.CRON_SECRET?.trim(), process.env.INGEST_SECRET?.trim()];
  return [...new Set(candidates.filter((s): s is string => Boolean(s && s.length > 0)))];
}

function isAuthorizedBearer(authHeader: string | null, secrets: string[]): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = createHash('sha256').update(authHeader.slice(7).trim(), 'utf8').digest();
  let matched = false;
  for (const secret of secrets) {
    const expected = createHash('sha256').update(secret, 'utf8').digest();
    if (timingSafeEqual(provided, expected)) matched = true;
  }
  return matched;
}

async function fetchSafeImageBlob(url: string): Promise<{ blob: Blob; filename: string } | null> {
  let currentUrl = url;
  try {
    for (let hop = 0; hop <= MAX_IMAGE_REDIRECTS; hop += 1) {
      const safe = isAllowedImageUrl(currentUrl);
      if (!safe) return null;

      const res = await fetch(safe, {
        redirect: 'manual',
        headers: {
          'User-Agent': 'ZenaBriefBot/1.0 (+https://zena-brief.vercel.app)',
          Accept: 'image/jpeg,image/png,image/webp,image/gif',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return null;
        currentUrl = new URL(loc, safe).toString();
        continue;
      }

      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_RASTER_TYPES.has(contentType)) return null;

      const declaredLen = Number.parseInt(res.headers.get('content-length') ?? '', 10);
      if (Number.isFinite(declaredLen) && declaredLen > MAX_IMAGE_BYTES) return null;

      const buf = await res.arrayBuffer();
      if (buf.byteLength < MIN_IMAGE_BYTES || buf.byteLength > MAX_IMAGE_BYTES) return null;
      const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
      return { blob: new Blob([buf], { type: contentType }), filename: `story.${ext}` };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchOwnOgCard(url: string): Promise<{ blob: Blob; filename: string } | null> {
  try {
    const parsed = new URL(url);
    if (parsed.origin !== 'https://zena-brief.vercel.app' || parsed.pathname !== '/api/og/digest') {
      return null;
    }
    const res = await fetch(parsed.toString(), {
      redirect: 'error',
      headers: { Accept: 'image/png' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_RASTER_TYPES.has(contentType)) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < MIN_IMAGE_BYTES || buf.byteLength > MAX_IMAGE_BYTES) return null;
    return { blob: new Blob([buf], { type: contentType }), filename: 'digest-card.png' };
  } catch {
    return null;
  }
}

async function downloadMediaBatch(
  mediaItems: readonly DigestMediaItem[],
): Promise<Array<{ item: DigestMediaItem; blob: Blob; filename: string }>> {
  const results = await Promise.all(
    mediaItems.map(async (item) => {
      const file = await fetchSafeImageBlob(item.url);
      if (!file) return null;
      return { item, ...file };
    }),
  );
  return results.filter(
    (entry): entry is { item: DigestMediaItem; blob: Blob; filename: string } => entry !== null,
  );
}

async function sendTextBrief(
  botBase: string,
  chatId: string,
  text: string,
  miniAppUrl: string,
): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const res = await fetch(`${botBase}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[{ text: '📲 Open Full Briefing & Ask AI →', url: miniAppUrl }]],
      },
    }),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok && json.ok === true, json };
}

async function sendSinglePhoto(
  botBase: string,
  chatId: string,
  photo: { blob: Blob; filename: string } | string,
  caption: string,
  includeButton: boolean,
  miniAppUrl: string,
): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const form = new FormData();
  form.append('chat_id', chatId);
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  if (includeButton) {
    form.append(
      'reply_markup',
      JSON.stringify({
        inline_keyboard: [[{ text: '📲 Open Full Briefing & Ask AI →', url: miniAppUrl }]],
      }),
    );
  }
  if (typeof photo === 'string') {
    form.append('photo', photo);
  } else {
    form.append('photo', photo.blob, photo.filename);
  }
  const res = await fetch(`${botBase}/sendPhoto`, { method: 'POST', body: form });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok && json.ok === true, json };
}

async function handleDigest(req: NextRequest): Promise<NextResponse> {
  const secrets = getConfiguredSecrets();
  const hasSecret = secrets.length > 0;
  if (!hasSecret && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { ok: false, error: 'Digest secret is not configured.' },
      { status: 503, headers: NO_STORE },
    );
  }
  if (hasSecret && !isAuthorizedBearer(req.headers.get('authorization'), secrets)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  }

  const dryRun = req.nextUrl.searchParams.get('dryRun') === '1';
  const force = hasSecret && req.nextUrl.searchParams.get('force') === '1';
  const now = new Date();
  const edition = resolveDigestEdition(req.nextUrl.searchParams.get('slot'), now);
  const count = resolveDigestCount(req.nextUrl.searchParams.get('count'), edition);
  const imageMode = resolveImageMode(req.nextUrl.searchParams.get('images'));
  const slotKey = buildDigestSlotKey(edition.slot, now);

  const existing = await getLatest();
  const ageMs = existing ? Date.now() - Date.parse(existing.fetchedAt) : Number.POSITIVE_INFINITY;
  let snapshot = existing;
  if (!existing || existing.stories.length === 0 || Number.isNaN(ageMs) || ageMs > FRESH_TTL_MS || force) {
    snapshot = await runIngest(existing);
  }

  const allStories = snapshot?.stories ?? [];
  const topStories = selectDigestStories(allStories, count);
  if (topStories.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'No stories available to broadcast.' },
      { status: 503, headers: NO_STORE },
    );
  }
  const constructiveSignal = pickConstructiveSignal(allStories, topStories);

  if (!dryRun && !force) {
    const claimed = await claimDigestSlot(slotKey);
    if (!claimed) {
      return NextResponse.json(
        { ok: true, skipped: true, reason: 'already_sent', slotKey },
        { headers: NO_STORE },
      );
    }
  }

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(now);

  const mediaCandidates = pickStoryMedia(topStories, imageMode, 10);
  const leadStory = topStories[0];
  const cardHeadline =
    leadStory.summary?.en ||
    leadStory.articles.find((a) => a.lang === 'en')?.title ||
    cleanHeadline(leadStory.articles[0].title);
  const cardSource = leadStory.articles[0].sourceName;

  const baseAppUrl = 'https://zena-brief.vercel.app';
  const ogParams = new URLSearchParams({
    slot: edition.slot,
    edition: `${edition.enTitle} · ${edition.time}`,
    date: dateLabel,
    headline: cardHeadline,
    source: cardSource,
    sourcesCount: String(
      snapshot?.sourceStatuses.filter((s) => s.ok).length || SOURCES.length,
    ),
  });
  const dynamicCardUrl = `${baseAppUrl}/api/og/digest?${ogParams.toString()}`;
  const fullMessage = formatDigestMessageHtml(
    topStories,
    dateLabel,
    edition,
    mediaCandidates.length,
    constructiveSignal,
  );
  const albumCaption = formatAlbumCaptionHtml(edition, dateLabel, topStories.length, mediaCandidates);

  if (dryRun) {
    return NextResponse.json(
      {
        ok: true,
        dryRun: true,
        slotKey,
        edition,
        count: topStories.length,
        constructiveSignalId: constructiveSignal?.id ?? null,
        imageMode,
        mediaCount: mediaCandidates.length,
        mediaUrls: mediaCandidates.map((m) => ({ source: m.sourceName, url: m.url })),
        fallbackCardUrl: dynamicCardUrl,
        albumCaption,
        fullMessage,
      },
      { headers: NO_STORE },
    );
  }

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHANNEL_ID?.trim();
  if (!token || !chatId) {
    return NextResponse.json(
      { ok: false, error: 'Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID' },
      { status: 500, headers: NO_STORE },
    );
  }

  const botBase = `https://api.telegram.org/bot${token}`;
  const miniAppUrl = 'https://t.me/ZenaBriefBot/app';

  const downloaded = await downloadMediaBatch(mediaCandidates);
  let mediaModeUsed: 'album' | 'single_post_photo' | 'dynamic_og_card' | 'text_only' = 'text_only';
  let albumMessageIds: number[] = [];

  if (downloaded.length >= 2) {
    const form = new FormData();
    form.append('chat_id', chatId);
    const caption = formatAlbumCaptionHtml(
      edition,
      dateLabel,
      topStories.length,
      downloaded.map((d) => d.item),
    );
    const mediaSpec = downloaded.map((entry, idx) => {
      const key = `photo_${idx}`;
      form.append(key, entry.blob, entry.filename);
      return {
        type: 'photo',
        media: `attach://${key}`,
        ...(idx === 0 ? { caption, parse_mode: 'HTML' } : {}),
      };
    });
    form.append('media', JSON.stringify(mediaSpec));

    const albumRes = await fetch(`${botBase}/sendMediaGroup`, { method: 'POST', body: form });
    const albumJson = (await albumRes.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: Array<{ message_id?: number }>;
    };
    if (albumRes.ok && albumJson.ok === true) {
      mediaModeUsed = 'album';
      albumMessageIds = (albumJson.result ?? [])
        .map((m) => m.message_id)
        .filter((id): id is number => typeof id === 'number');
    }
  }

  // Fallback or single-image path: send 1 verified post photo OR our branded dynamic OG card.
  if (mediaModeUsed === 'text_only') {
    const singleCaption = formatAlbumCaptionHtml(
      edition,
      dateLabel,
      topStories.length,
      downloaded.length === 1 ? [downloaded[0].item] : [],
    );
    if (downloaded.length === 1) {
      const res = await sendSinglePhoto(
        botBase,
        chatId,
        { blob: downloaded[0].blob, filename: downloaded[0].filename },
        singleCaption,
        false,
        miniAppUrl,
      );
      if (res.ok) {
        mediaModeUsed = 'single_post_photo';
        const id = (res.json.result as { message_id?: number } | undefined)?.message_id;
        if (typeof id === 'number') albumMessageIds = [id];
      }
    } else {
      const ogBlob = await fetchOwnOgCard(dynamicCardUrl);
      const res = await sendSinglePhoto(
        botBase,
        chatId,
        ogBlob ?? `${baseAppUrl}/zena-banner.jpg`,
        singleCaption,
        false,
        miniAppUrl,
      );
      if (res.ok) {
        mediaModeUsed = 'dynamic_og_card';
        const id = (res.json.result as { message_id?: number } | undefined)?.message_id;
        if (typeof id === 'number') albumMessageIds = [id];
      }
    }
  }

  const textRes = await sendTextBrief(
    botBase,
    chatId,
    formatDigestMessageHtml(topStories, dateLabel, edition, downloaded.length, constructiveSignal),
    miniAppUrl,
  );

  if (!textRes.ok) {
    return NextResponse.json(
      { ok: false, telegramError: textRes.json, mediaModeUsed, albumMessageIds },
      { status: 502, headers: NO_STORE },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      slotKey,
      edition: edition.title,
      storiesSent: topStories.length,
      photosSent: downloaded.length,
      mediaModeUsed,
      albumMessageIds,
      messageId: (textRes.json.result as { message_id?: number } | undefined)?.message_id,
    },
    { headers: NO_STORE },
  );
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  return handleDigest(req);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return handleDigest(req);
}
