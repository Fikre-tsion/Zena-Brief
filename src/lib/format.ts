import { SOURCES, type Lang } from './sources';

export const ADDIS_TZ = 'Africa/Addis_Ababa';

const SOURCE_MAP = new Map(SOURCES.map((source) => [source.id, source]));

const ETHIOPIC_RE = /[\u1200-\u139F]/g;
const LATIN_RE = /[A-Za-z]/g;

const ETHIOPIC_MONTHS_AM = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜን',
] as const;

const ETHIOPIC_MONTHS_EN = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miazia',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagumen',
] as const;

const ETHIOPIAN_EPOCH_JDN = 1723856;

function getAddisYMD(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ADDIS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = Number.parseInt(parts.find((p) => p.type === 'year')?.value ?? '', 10);
  const month = Number.parseInt(parts.find((p) => p.type === 'month')?.value ?? '', 10);
  const day = Number.parseInt(parts.find((p) => p.type === 'day')?.value ?? '', 10);

  if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
    return { year, month, day };
  }

  // Fallback offset UTC+3 (Ethiopia has no DST).
  const shifted = new Date(date.getTime() + 3 * 3_600_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** YYYY-MM-DD in Africa/Addis_Ababa time. */
export function todayKey(now: Date = new Date()): string {
  const { year, month, day } = getAddisYMD(now);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Pure-math Gregorian -> Ethiopian calendar conversion using Addis Ababa date. */
export function gregorianToEthiopian(date: Date): { year: number; month: number; day: number } {
  const { year: gYear, month: gMonth, day: gDay } = getAddisYMD(date);
  const a = Math.floor((14 - gMonth) / 12);
  const y = gYear + 4800 - a;
  const m = gMonth + 12 * a - 3;
  const jdn =
    gDay +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const r = (jdn - ETHIOPIAN_EPOCH_JDN) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - ETHIOPIAN_EPOCH_JDN) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;

  return { year, month, day };
}

function formatEthiopicFallback(date: Date, ui: Lang): string {
  const eth = gregorianToEthiopian(date);
  const monthName =
    ui === 'am'
      ? (ETHIOPIC_MONTHS_AM[eth.month - 1] ?? ETHIOPIC_MONTHS_AM[0])
      : (ETHIOPIC_MONTHS_EN[eth.month - 1] ?? ETHIOPIC_MONTHS_EN[0]);
  return ui === 'am'
    ? `${monthName} ${eth.day}፣ ${eth.year}`
    : `${monthName} ${eth.day}, ${eth.year} EC`;
}

function formatGregorian(date: Date, ui: Lang): string {
  try {
    return new Intl.DateTimeFormat(ui === 'am' ? 'am-ET' : 'en-US', {
      timeZone: ADDIS_TZ,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return todayKey(date);
  }
}

export function formatDualDate(ui: Lang, now: Date = new Date()): { main: string; other: string } {
  const gregorian = formatGregorian(now, ui);
  const gregYear = String(getAddisYMD(now).year);

  let ethiopic = '';
  try {
    const locale = ui === 'am' ? 'am-ET-u-ca-ethiopic' : 'en-US-u-ca-ethiopic';
    const candidate = new Intl.DateTimeFormat(locale, {
      timeZone: ADDIS_TZ,
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
      .format(now)
      .replace(/\s*(?:ERA\d+|AM)\b/gi, '')
      .trim();

    // Guard older Android WebViews that silently ignore -u-ca-ethiopic and emit the Gregorian year.
    if (candidate && !candidate.includes(gregYear)) {
      ethiopic = ui === 'am' ? candidate : `${candidate} EC`;
    }
  } catch {
    ethiopic = '';
  }

  if (!ethiopic) {
    ethiopic = formatEthiopicFallback(now, ui);
  }

  return ui === 'am'
    ? { main: ethiopic, other: gregorian }
    : { main: gregorian, other: ethiopic };
}

export function relativeTime(iso: string, lang: Lang): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';

  const diffSeconds = Math.floor((Date.now() - ts) / 1000);
  if (diffSeconds < 60) {
    return lang === 'am' ? 'አሁን' : 'just now';
  }

  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) {
    return lang === 'am' ? `ከ${mins} ደቂቃ በፊት` : `${mins}m ago`;
  }

  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return lang === 'am' ? `ከ${hours} ሰዓት በፊት` : `${hours}h ago`;
  }

  const days = Math.floor(hours / 24);
  if (days < 14) {
    return lang === 'am' ? `ከ${days} ቀን በፊት` : `${days}d ago`;
  }

  try {
    return new Intl.DateTimeFormat(lang === 'am' ? 'am-ET' : 'en-US', {
      timeZone: ADDIS_TZ,
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return todayKey(new Date(ts));
  }
}

export function formatClock(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '--:--';

  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: ADDIS_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(ts));
  } catch {
    const shifted = new Date(ts + 3 * 3_600_000);
    return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`;
  }
}

export function detectScriptLang(text: string): Lang {
  if (!text) return 'en';
  const ethiopicCount = text.match(ETHIOPIC_RE)?.length ?? 0;
  if (ethiopicCount === 0) return 'en';
  const latinCount = text.match(LATIN_RE)?.length ?? 0;
  return ethiopicCount * 2 >= latinCount ? 'am' : 'en';
}

export function getOutletInitials(sourceId: string, sourceName: string): string {
  const known = SOURCE_MAP.get(sourceId);
  if (known?.shortName) return known.shortName;

  const words = sourceName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = Array.from(words[0])[0] ?? '';
    const second = Array.from(words[1])[0] ?? '';
    return `${first}${second}`.toUpperCase();
  }
  if (words.length === 1) {
    return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
  }
  return 'ZN';
}

export function getOutletColor(sourceId: string): string {
  return SOURCE_MAP.get(sourceId)?.color ?? '#374151';
}

const DANGLING_END_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'yet',
  'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'as', 'from',
  'into', 'onto', 'upon', 'over', 'under', 'after', 'before', 'about',
  'between', 'through', 'during', 'while', 'when', 'where', 'that',
  'which', 'who', 'whom', 'whose', 'is', 'are', 'was', 'were', 'be',
  'been', 'being', 'has', 'have', 'had', 'will', 'would', 'shall',
  'should', 'can', 'could', 'may', 'might', 'its', 'their', 'our',
  'his', 'her', 'this', 'these', 'those',
  'እና', 'ወደ', 'ከ', 'በ', 'ለ', 'የ', 'ጋር', 'ስለ', 'ላይ', 'ውስጥ', 'እስከ',
]);

function lastCompleteSentenceEnd(text: string, minRatio: number): number {
  const sentRe = /(?:።|[!?]+|\.(?=\s|$))/gu;
  let lastEnd = -1;
  const minPos = Math.floor(text.length * minRatio);
  for (const m of text.matchAll(sentRe)) {
    const idx = m.index ?? 0;
    const end = idx + m[0].length;
    if (m[0] === '.') {
      const before = text.slice(Math.max(0, idx - 6), idx).trim();
      if (/(?:Dr|Mr|Mrs|Ms|Prof|No|Sr|Jr|St|U\.S|U\.K|e\.g|i\.e|\d)$/i.test(before)) continue;
    }
    if (end >= minPos) lastEnd = end;
  }
  return lastEnd;
}

function stripDanglingTailWords(text: string): string {
  const tokens = text.replace(/[\s,;:\-—–]+$/g, '').trim().split(/\s+/);
  while (tokens.length > 3) {
    const last = tokens[tokens.length - 1];
    const normalized = last.replace(/^["'“«(]+|["'”»),;:—–]+$/g, '').toLowerCase();
    if (!normalized || DANGLING_END_WORDS.has(normalized)) {
      tokens.pop();
      continue;
    }
    break;
  }
  return tokens.join(' ').replace(/[\s,;:\-—–]+$/g, '').trim();
}

/**
 * Truncates text safely within `max` Unicode code points:
 * 1. Prefers ending on a complete sentence (`.`, `!`, `?`, `።`) with no ellipsis.
 * 2. Otherwise breaks on a word boundary (never mid-word) and strips dangling
 *    connector words (`to`, `and`, `of`, `እና`, etc.) before appending `…`.
 */
export function smartTruncate(raw: string, max: number): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned || max <= 0) return '';
  const chars = Array.from(cleaned);
  if (chars.length <= max) return cleaned;

  const budget = Math.max(1, max - 1);
  const windowStr = chars.slice(0, budget).join('');

  // Prefer the last complete sentence boundary if it keeps >= 45% of the budget.
  const sentEnd = lastCompleteSentenceEnd(windowStr, 0.45);
  if (sentEnd > 0) {
    return windowStr.slice(0, sentEnd).trim();
  }

  // Otherwise cut at the last whitespace boundary inside `max` (never mid-word!).
  const charAtMax = chars[budget] ?? '';
  let cutStr = windowStr;
  if (charAtMax && !/\s/.test(charAtMax)) {
    const lastSpace = windowStr.search(/\s+\S*$/);
    if (lastSpace > Math.floor(windowStr.length * 0.35)) {
      cutStr = windowStr.slice(0, lastSpace);
    }
  }
  const trimmed = stripDanglingTailWords(cutStr);
  if (!trimmed) {
    return `${windowStr.trimEnd()}…`;
  }
  if (/[.!?።]$/.test(trimmed)) return trimmed;
  return `${trimmed}…`;
}

/**
 * Repairs already-truncated upstream snippets ending in `…`/`...`
 * (e.g. `"while converting it into a hospital…"` or `"and efforts to…"`).
 * Drops cut mid-word fragments / dangling connectors without fabricating facts.
 */
export function cleanExcerptTail(raw: string): string {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  if (!/(?:…|\.{3})\s*$/.test(trimmed)) return trimmed;

  const body = trimmed.replace(/(?:…|\.{3})\s*$/, '');
  const sentEnd = lastCompleteSentenceEnd(body, 0.45);
  if (sentEnd > 0) {
    return body.slice(0, sentEnd).trim();
  }

  // If ellipsis immediately follows a word character (no space before `…`),
  // that final token was likely sliced mid-word — drop it when enough context remains.
  const endsMidWord = /[\p{L}\p{N}]$/u.test(body);
  let safe = body.trimEnd();
  if (endsMidWord) {
    const lastSpace = safe.lastIndexOf(' ');
    if (lastSpace >= 40) {
      safe = safe.slice(0, lastSpace);
    }
  }
  const cleaned = stripDanglingTailWords(safe);
  if (!cleaned) return trimmed;
  return /[.!?።]$/.test(cleaned) ? cleaned : `${cleaned}…`;
}
