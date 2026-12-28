import { isAllowedImageUrl } from './image-policy';
import type { Story } from './sources';

export type DigestSlot = 'morning' | 'afternoon' | 'evening';
export type DigestImageMode = 'all' | 'official';

export interface DigestEdition {
  slot: DigestSlot;
  title: string;
  enTitle: string;
  time: string;
  defaultCount: number;
}

export interface DigestMediaItem {
  storyId: string;
  sourceId: string;
  sourceName: string;
  url: string;
  isOfficial: boolean;
}

export const TELEGRAM_CAPTION_LIMIT = 1020;
export const TELEGRAM_MESSAGE_LIMIT = 4090;
export const TELEGRAM_MAX_ALBUM_PHOTOS = 10;
export const DIGEST_MIN_STORIES = 1;
export const DIGEST_MAX_STORIES = 10;

const OFFICIAL_IMAGE_SOURCE_IDS = new Set(['nbe', 'ecma', 'esx', 'ena']);

export const DIGEST_EDITIONS: Readonly<Record<DigestSlot, DigestEdition>> = {
  morning: {
    slot: 'morning',
    title: 'Morning Briefing • የጠዋት ዜና',
    enTitle: 'Morning Briefing',
    time: '7:30 AM EAT',
    defaultCount: 5,
  },
  afternoon: {
    slot: 'afternoon',
    title: 'Afternoon Briefing • የከሰዓት ዜና',
    enTitle: 'Afternoon Briefing',
    time: '1:30 PM EAT',
    defaultCount: 5,
  },
  evening: {
    slot: 'evening',
    title: 'Evening Briefing • የምሽት ዜና',
    enTitle: 'Evening Briefing',
    time: '7:00 PM EAT',
    defaultCount: 7,
  },
};

export function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlAttr(text: string): string {
  return escapeHtml(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function safeTelegramHref(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function cleanHeadline(raw: string): string {
  return String(raw ?? '')
    .replace(/^(?:#[\p{L}\p{N}_]+[\s:፦|•·-]*)+/gu, '')
    .replace(/#([\p{L}\p{N}_]+)/gu, '$1')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getEatHour(now: Date = new Date()): number {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    hour: 'numeric',
    hour12: false,
  }).format(now);
  const parsed = Number.parseInt(hourStr, 10);
  return Number.isFinite(parsed) ? parsed % 24 : 7;
}

export function getEatDateKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '0000';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function resolveDigestEdition(
  slotParam: string | null | undefined,
  now: Date = new Date(),
): DigestEdition {
  const normalized = (slotParam ?? '').trim().toLowerCase();
  if (normalized === 'morning' || normalized === 'afternoon' || normalized === 'evening') {
    return DIGEST_EDITIONS[normalized];
  }
  const hour = getEatHour(now);
  if (hour < 11) return DIGEST_EDITIONS.morning;
  if (hour < 17) return DIGEST_EDITIONS.afternoon;
  return DIGEST_EDITIONS.evening;
}

export function resolveDigestCount(
  countParam: string | null | undefined,
  edition: DigestEdition,
): number {
  if (!countParam) return edition.defaultCount;
  const parsed = Number.parseInt(countParam.trim(), 10);
  if (!Number.isFinite(parsed)) return edition.defaultCount;
  return Math.max(DIGEST_MIN_STORIES, Math.min(DIGEST_MAX_STORIES, parsed));
}

export function resolveImageMode(modeParam: string | null | undefined): DigestImageMode {
  return (modeParam ?? '').trim().toLowerCase() === 'official' ? 'official' : 'all';
}

export function buildDigestSlotKey(slot: DigestSlot, now: Date = new Date()): string {
  return `${getEatDateKey(now)}:${slot}`;
}

/**
 * Selects up to `count` top stories while avoiding back-to-back repeats from the
 * same lead outlet when other stories exist (mirrors feed diversity pacing).
 */
export function selectDigestStories(stories: readonly Story[], count: number): Story[] {
  const limit = Math.max(DIGEST_MIN_STORIES, Math.min(DIGEST_MAX_STORIES, Math.floor(count)));
  const pool = stories.filter((s) => s.articles.length > 0);
  const picked: Story[] = [];

  while (picked.length < limit && pool.length > 0) {
    const prevSource = picked[picked.length - 1]?.articles[0]?.sourceId;
    let pickIdx = 0;
    if (prevSource) {
      const altIdx = pool.findIndex((s) => s.articles[0]?.sourceId !== prevSource);
      if (altIdx >= 0) pickIdx = altIdx;
    }
    picked.push(pool.splice(pickIdx, 1)[0]);
  }
  return picked;
}

/**
 * Picks verified, deduplicated HTTPS post thumbnails for Telegram sendMediaGroup / sendPhoto.
 * Strictly checks `isAllowedImageUrl()` so SSRF, trackers, and non-443 ports are blocked.
 */
export function pickStoryMedia(
  stories: readonly Story[],
  mode: DigestImageMode = 'all',
  maxPhotos: number = TELEGRAM_MAX_ALBUM_PHOTOS,
): DigestMediaItem[] {
  const cap = Math.max(0, Math.min(TELEGRAM_MAX_ALBUM_PHOTOS, Math.floor(maxPhotos)));
  const seenUrls = new Set<string>();
  const items: DigestMediaItem[] = [];

  for (const story of stories) {
    if (items.length >= cap) break;
    let chosen: DigestMediaItem | null = null;

    for (const art of story.articles) {
      if (mode === 'official' && !OFFICIAL_IMAGE_SOURCE_IDS.has(art.sourceId)) continue;
      const safe = isAllowedImageUrl(art.imageUrl);
      if (!safe || seenUrls.has(safe)) continue;
      chosen = {
        storyId: story.id,
        sourceId: art.sourceId,
        sourceName: art.sourceName,
        url: safe,
        isOfficial: Boolean(art.isOfficial || OFFICIAL_IMAGE_SOURCE_IDS.has(art.sourceId)),
      };
      break;
    }

    if (chosen) {
      seenUrls.add(chosen.url);
      items.push(chosen);
    }
  }

  return items;
}

export function formatAlbumCaptionHtml(
  edition: DigestEdition,
  dateLabel: string,
  storyCount: number,
  mediaItems: readonly DigestMediaItem[],
): string {
  const credits = [...new Set(mediaItems.map((m) => m.sourceName))].slice(0, 6).join(' · ');
  const lines = [
    `🇪🇹 <b>Zena Brief — ${escapeHtml(edition.title)}</b>`,
    `<i>${escapeHtml(dateLabel)} · ${escapeHtml(edition.time)} · Top ${storyCount}</i>`,
  ];
  if (credits) {
    lines.push('', `📷 Photos: ${escapeHtml(credits)}`);
  }
  lines.push(`👇 Full Top ${storyCount} summary & links right below.`);
  const text = lines.join('\n').trim();
  return text.length <= TELEGRAM_CAPTION_LIMIT ? text : `${text.slice(0, TELEGRAM_CAPTION_LIMIT - 3)}...`;
}

function formatEntry(story: Story, idx: number, includeSummary: boolean, maxSummaryLen: number): string {
  const lead = story.articles[0];
  if (!lead) return '';
  const title = cleanHeadline(lead.title) || lead.title;
  const clippedTitle = title.length > 130 ? `${title.slice(0, 127).trimEnd()}…` : title;
  const sources = [...new Set(story.articles.map((a) => a.sourceName))].slice(0, 3).join(', ');
  const badge = story.regulators?.length ? ` [${story.regulators.join('/')}]` : '';

  let summaryLine = '';
  if (includeSummary && story.summary?.en) {
    const cleanSum = story.summary.en.replace(/\s+/g, ' ').trim();
    const clippedSum =
      cleanSum.length > maxSummaryLen ? `${cleanSum.slice(0, maxSummaryLen - 1).trimEnd()}…` : cleanSum;
    summaryLine = `\n${escapeHtml(clippedSum)}`;
  }

  const href = safeTelegramHref(lead.url);
  const sourceLine = href
    ? `📰 <a href="${escapeHtmlAttr(href)}">${escapeHtml(sources)}</a>`
    : `📰 ${escapeHtml(sources)}`;

  return `<b>${idx + 1}. ${escapeHtml(clippedTitle)}</b>${escapeHtml(badge)}${summaryLine}\n${sourceLine}`;
}

/**
 * Formats all 1..10 stories safely within Telegram's 4,096-character sendMessage limit.
 * Automatically compacts or omits summaries when needed so later stories are never chopped off.
 */
export function formatDigestMessageHtml(
  stories: readonly Story[],
  dateLabel: string,
  edition: DigestEdition,
  photoCount = 0,
): string {
  const header = [
    `🇪🇹 <b>Zena Brief — ${escapeHtml(edition.title)}</b>`,
    `<i>${escapeHtml(dateLabel)} · ${escapeHtml(edition.time)} · Top ${stories.length}${photoCount > 0 ? ` · ${photoCount} photo${photoCount === 1 ? '' : 's'}` : ''}</i>`,
    '',
  ].join('\n');
  const footer =
    `\n\n👇 <i>Open the Mini App for full EN/አማ briefings, grounded Ask AI, and audio read-aloud:</i>`;

  const attempts: Array<{ includeSummary: boolean; maxSummaryLen: number }> = [
    { includeSummary: true, maxSummaryLen: 165 },
    { includeSummary: true, maxSummaryLen: 100 },
    { includeSummary: false, maxSummaryLen: 0 },
  ];

  for (const attempt of attempts) {
    const body = stories
      .map((s, i) => formatEntry(s, i, attempt.includeSummary, attempt.maxSummaryLen))
      .filter(Boolean)
      .join('\n\n');
    const candidate = `${header}${body}${footer}`;
    if (candidate.length <= TELEGRAM_MESSAGE_LIMIT) {
      return candidate;
    }
  }

  // Last-resort hard cap (only reached if titles alone are extraordinarily verbose).
  const compactBody = stories
    .map((s, i) => formatEntry(s, i, false, 0))
    .filter(Boolean)
    .join('\n\n');
  const full = `${header}${compactBody}${footer}`;
  return full.length <= TELEGRAM_MESSAGE_LIMIT
    ? full
    : `${full.slice(0, TELEGRAM_MESSAGE_LIMIT - 3)}...`;
}
