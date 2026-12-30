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

const CONSTRUCTIVE_EN_RE =
  /\b(launch(?:es|ed)?|inaugurat(?:es|ed)|open(?:s|ed)?|milestone|expansion|expands|invest(?:s|ed|ment)|grant|funding|raises?\s+\$|approves?\s+\$|solar|hydro|renewable|milestone|export(?:s)?\s+(?:rise|grow|surpass|reach)|graduates?|scholarships?|digital\s+payment|fiber|5g|commission(?:ed|s)?|breakthrough|award(?:ed|s)?|new\s+factory|new\s+hub|data\s+center)\b/i;

const CONSTRUCTIVE_AM_RE =
  /(ተመረቀ|ተከፈተ|ጀመረ|ማስፋፊያ|ኢንቨስትመንት|ድጋፍ|ስምምነት|እድገት|ስኬት|ሽልማት|ፋብሪካ|ታዳሽ|ሃይል|ሶላር)/;

const CRISIS_EXCLUSION_EN_RE =
  /\b(kill(?:s|ed|ing)?|death(?:s)?|dead|war|attack(?:s|ed)?|airstrike|bomb|crash(?:es|ed)?|flood(?:s|ing)?|drought|famine|penalty|penalties|fine(?:s|d)?|blacklist|fraud|scam|arrest(?:s|ed)?|detain(?:s|ed)?|conflict|clashes?|crisis|default(?:s|ed)?|bankrupt|shortage|devalu(?:e|ation)|suspend(?:s|ed)?|shutdown|outage)\b/i;

const CRISIS_EXCLUSION_AM_RE =
  /(ተገደለ|ሞት|ጦርነት|ጥቃት|ግጭት|አደጋ|ጎርፍ|ድርቅ|ረሃብ|ቅጣት|እስር|ኪሳራ|ቀውስ|እጥረት|ማጭበርበር|እግድ)/;

const TOPIC_CUE_LABELS: Readonly<Record<string, string>> = {
  markets: 'Markets & policy',
  business: 'Business & trade',
  tech: 'Tech & AI',
  policy: 'Policy & governance',
  diplomacy: 'Diplomacy',
  humanitarian: 'Humanitarian',
  sports: 'Sports',
  health: 'Health',
};

/**
 * Honestly selects 1 constructive / progress signal from stories NOT already in Top N.
 * Returns null if no remaining story qualifies (never forces a negative story as positive).
 */
export function pickConstructiveSignal(
  allStories: readonly Story[],
  alreadyPicked: readonly Story[],
): Story | null {
  const pickedIds = new Set(alreadyPicked.map((s) => s.id));
  for (const story of allStories) {
    if (pickedIds.has(story.id) || story.articles.length === 0) continue;
    const lead = story.articles[0];
    const combined = `${lead.title} ${lead.snippet ?? ''} ${story.summary?.en ?? ''} ${story.summary?.am ?? ''}`;
    if (CRISIS_EXCLUSION_EN_RE.test(combined) || CRISIS_EXCLUSION_AM_RE.test(combined)) continue;
    if (CONSTRUCTIVE_EN_RE.test(combined) || CONSTRUCTIVE_AM_RE.test(combined)) {
      return story;
    }
  }
  return null;
}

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

function buildFactualContextCue(story: Story): string {
  const outlets = new Set(story.articles.map((a) => a.sourceId)).size;
  const parts: string[] = [];
  if (story.regulators?.length) {
    parts.push(`Official · ${story.regulators.join('/')}`);
  } else if (story.topic && TOPIC_CUE_LABELS[story.topic]) {
    parts.push(TOPIC_CUE_LABELS[story.topic]);
  }
  if (outlets >= 2) {
    parts.push(`${outlets} outlets`);
  }
  return parts.join(' · ');
}

function formatEntry(
  story: Story,
  idx: number,
  includeSummary: boolean,
  maxSummaryLen: number,
  includeCue = true,
): string {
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
    summaryLine = `\n<b>Why it matters:</b> ${escapeHtml(clippedSum)}`;
  }

  const cue = includeCue ? buildFactualContextCue(story) : '';
  const href = safeTelegramHref(lead.url);
  const sourceLabel = cue ? `${escapeHtml(sources)} · <i>${escapeHtml(cue)}</i>` : escapeHtml(sources);
  const sourceLine = href
    ? `📰 <a href="${escapeHtmlAttr(href)}">${escapeHtml(sources)}</a>${cue ? ` · <i>${escapeHtml(cue)}</i>` : ''}`
    : `📰 ${sourceLabel}`;

  return `<b>${idx + 1}. ${escapeHtml(clippedTitle)}</b>${escapeHtml(badge)}${summaryLine}\n${sourceLine}`;
}

function formatConstructiveBlock(story: Story | null | undefined, includeSummary: boolean): string {
  if (!story || story.articles.length === 0) return '';
  const lead = story.articles[0];
  const title = cleanHeadline(lead.title) || lead.title;
  const clippedTitle = title.length > 120 ? `${title.slice(0, 117).trimEnd()}…` : title;
  const source = lead.sourceName;
  const href = safeTelegramHref(lead.url);
  const summary =
    includeSummary && story.summary?.en
      ? `\n${escapeHtml(story.summary.en.replace(/\s+/g, ' ').trim().slice(0, 120))}`
      : '';
  const linkLine = href
    ? `🔗 <a href="${escapeHtmlAttr(href)}">${escapeHtml(source)}</a>`
    : `🔗 ${escapeHtml(source)}`;
  return `\n\n<b>🌱 Progress Signal:</b> ${escapeHtml(clippedTitle)}${summary}\n${linkLine}`;
}

/**
 * Formats 1..10 stories in Smart Brevity layout + optional Progress Signal +
 * Verification Stamp strictly within Telegram's 4,096-character sendMessage limit.
 */
export function formatDigestMessageHtml(
  stories: readonly Story[],
  dateLabel: string,
  edition: DigestEdition,
  photoCount = 0,
  constructiveSignal: Story | null = null,
): string {
  const header = [
    `🇪🇹 <b>Zena Brief — ${escapeHtml(edition.title)}</b>`,
    `<i>${escapeHtml(dateLabel)} · ${escapeHtml(edition.time)} · Top ${stories.length}${photoCount > 0 ? ` · ${photoCount} photo${photoCount === 1 ? '' : 's'}` : ''}</i>`,
    '',
  ].join('\n');
  const footer =
    `\n\n✅ <i>Sources linked · Cross-checked · Spot an error? Forward with "correction" to @ZenaBriefBot</i>\n👇 <i>Open the Mini App for full EN/አማ briefings, grounded Ask AI &amp; audio.</i>`;

  const attempts: Array<{ includeSummary: boolean; maxSummaryLen: number; includeCue: boolean; includeSignal: boolean }> = [
    { includeSummary: true, maxSummaryLen: 150, includeCue: true, includeSignal: true },
    { includeSummary: true, maxSummaryLen: 95, includeCue: true, includeSignal: true },
    { includeSummary: true, maxSummaryLen: 80, includeCue: false, includeSignal: false },
    { includeSummary: false, maxSummaryLen: 0, includeCue: false, includeSignal: true },
    { includeSummary: false, maxSummaryLen: 0, includeCue: false, includeSignal: false },
  ];

  for (const attempt of attempts) {
    const body = stories
      .map((s, i) => formatEntry(s, i, attempt.includeSummary, attempt.maxSummaryLen, attempt.includeCue))
      .filter(Boolean)
      .join('\n\n');
    const signalBlock = attempt.includeSignal
      ? formatConstructiveBlock(constructiveSignal, attempt.includeSummary)
      : '';
    const candidate = `${header}${body}${signalBlock}${footer}`;
    if (candidate.length <= TELEGRAM_MESSAGE_LIMIT) {
      return candidate;
    }
  }

  // Last-resort hard cap (only reached if titles alone are extraordinarily verbose).
  const compactBody = stories
    .map((s, i) => formatEntry(s, i, false, 0, false))
    .filter(Boolean)
    .join('\n\n');
  const full = `${header}${compactBody}${footer}`;
  return full.length <= TELEGRAM_MESSAGE_LIMIT
    ? full
    : `${full.slice(0, TELEGRAM_MESSAGE_LIMIT - 3)}...`;
}
