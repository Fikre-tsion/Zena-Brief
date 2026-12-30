import { lookup } from 'node:dns/promises';
import { isAllowedImageUrl } from './image-policy';
import {
  canStoreFullText,
  getSourceCatalogEntry,
  getSourceMaxItems,
} from './source-catalog';
import {
  CORE_SOURCES,
  selectSourcesForTier,
  SOURCES,
  type Article,
  type Lang,
  type NewsSource,
  type Regulator,
  type SelectSourcesOptions,
  type SourceStatus,
  type SourceTier,
} from './sources';

export { CORE_SOURCES, selectSourcesForTier };

const PRIMARY_TIMEOUT_MS = 8500;
const FALLBACK_TIMEOUT_MS = 5500;
const FETCH_CONCURRENCY = 10;
const PER_SOURCE = 20;
const SNIPPET_MAX = 180;
const FULLTEXT_MAX = 4500;
const TITLE_MAX = 112;
const HEADLINE_MIN_SPLIT = 38;

const OFFICIAL_BONUS_48H = 20;
const OFFICIAL_BONUS_7D = 8;
const MULTILATERAL_BONUS_48H = 10;
const MULTILATERAL_BONUS_7D = 4;

export const DEFAULT_CIRCUIT_FAILURE_THRESHOLD = 3;
export const DEFAULT_CIRCUIT_BASE_COOLDOWN_MS = 5 * 60_000;
export const DEFAULT_CIRCUIT_MAX_COOLDOWN_MS = 60 * 60_000;

export interface SourceCircuitState {
  consecutiveFailures: number;
  openUntil: number; // epoch ms; 0 when closed
  lastFailureAt?: number;
  lastError?: string;
}

export interface CircuitBreakerConfig {
  failureThreshold?: number;
  baseCooldownMs?: number;
  maxCooldownMs?: number;
}

export interface FetchAllOptions {
  sources?: readonly NewsSource[];
  tier?: SourceTier;
  selectOptions?: SelectSourcesOptions;
  useCircuitBreaker?: boolean;
  circuitBreakers?: Map<string, SourceCircuitState>;
  circuitConfig?: CircuitBreakerConfig;
  concurrency?: number;
  now?: number;
}
const USER_AGENT = 'ZenaBrief/1.0 (Ethiopian bilingual news aggregator)';

const RSS_HEADERS: HeadersInit = {
  'User-Agent': USER_AGENT,
  Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
};

const TELEGRAM_HEADERS: HeadersInit = {
  'User-Agent': USER_AGENT,
};

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  sect: '§',
  para: '¶',
  larr: '←',
  rarr: '→',
  uarr: '↑',
  darr: '↓',
  lrm: '',
  rlm: '',
  zwnj: '',
  zwj: '',
  shy: '',
};

const TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'yclid',
  'igshid',
  'twclid',
  'wbraid',
  'gbraid',
  '_hsenc',
  '_hsmi',
  'mkt_tok',
  'oly_enc_id',
  'oly_anon_id',
  'rb_clickid',
  's_kwcid',
  'vero_id',
  'zanpid',
  'ref_src',
  'ref_url',
  'guccounter',
  'guce_referrer',
  'guce_referrer_sig',
  'fb_action_ids',
  'fb_action_types',
  'fb_source',
  'spm',
]);

const TENDER_FILTER_SOURCES = new Set(['capital', 'esx', 'ecma']);
const TENDER_NOISE_RE = /\b(invitation to bid|procurement of|terms of reference|request for proposal|rfp|tor)\b/i;

// Unicode lookahead instead of \b so Ethiopic word boundaries (e.g. ማስታወቂያ:) match properly.
const AD_PREFIX_RE = /^(?:#?\s*(?:advertisement|sponsored|advertorial)|#?\s*ማስታወቂያ)(?![\p{L}\p{N}])/iu;
const SEPARATOR_LINE_RE = /^[*=\-_.~─━═—–•·]{4,}$/;
const HANDLE_ONLY_RE = /^(@\w+[\s,|•·]*)+(\(.*\))?$/;
const BARE_URL_LINE_RE = /^[^\p{L}\p{N}]*(?:https?:\/\/|www\.)\S+$/iu;

const REGULATOR_PATTERNS: readonly { regulator: Regulator; pattern: RegExp }[] = [
  {
    regulator: 'NBE',
    pattern: /\b(?:nbe|national bank of ethiopia|central bank)\b|ብ[ሔሄ]ራዊ\s*ባንክ/i,
  },
  {
    regulator: 'ECMA',
    pattern: /\b(?:ecma|capital market authority|ethiopian capital market authority)\b|ካፒታል\s*ገበያ\s*ባለስልጣን|ካፒታል\s*ማርኬት/i,
  },
  {
    regulator: 'ESX',
    pattern: /\b(?:esx|ethiopian securities exchange|securities exchange)\b|ሰነደ\s*ሙ[ዓአ]ለ\s*ንዋይ/i,
  },
];

const ENTITY_PATTERNS: readonly { label: string; pattern: RegExp; regulator?: Regulator }[] = [
  { label: 'NBE', pattern: REGULATOR_PATTERNS[0].pattern, regulator: 'NBE' },
  { label: 'ECMA', pattern: REGULATOR_PATTERNS[1].pattern, regulator: 'ECMA' },
  { label: 'ESX', pattern: REGULATOR_PATTERNS[2].pattern, regulator: 'ESX' },
  {
    label: 'FX',
    pattern:
      /\b(?:fx|forex|foreign exchange|exchange rate|birr|etb|devaluation|parallel market|hard currency|fx auction|foreign currency|us dollar)\b|የውጭ\s*ምንዛሬ|ምንዛሬ|ዶላር|ብር\s*ዋጋ/i,
  },
  {
    label: 'Banking',
    pattern:
      /\b(?:bank|banks|banking|cbe|commercial bank|awash bank|dashen|abyssinia|wegagen|hibret|nib bank|zemen|coopbank|cooperative bank|interest rate|loan|loans|deposit|deposits|lending|treasury bill|t-bill|microfinance|fintech)\b|ባንክ|ባንኮች|ብድር|ተቀማጭ|ወለድ\s*ምጣኔ/i,
  },
  { label: 'Telebirr', pattern: /\btelebirr\b|ቴሌብር/i },
  { label: 'Ethio Telecom', pattern: /\bethio\s*telecom\b|ኢትዮ\s*ቴሌኮም/i },
  { label: 'Safaricom', pattern: /\bsafaricom\b|\bm-?pesa\b|ሳፋሪኮም|ኤም-?ፔሳ/i },
  {
    label: 'IMF',
    pattern: /\b(?:imf|international monetary fund)\b|አይኤምኤፍ|[ዓአ]ለም\s*አቀፍ\s*የገንዘብ\s*ድርጅት/i,
  },
  {
    label: 'Eurobond',
    pattern: /\b(?:eurobond|eurobonds|sovereign bond|debt restructuring|defaulted bond)\b|ዩሮ\s*ቦንድ/i,
  },
  {
    label: 'Inflation',
    pattern: /\b(?:inflation|cpi|consumer price index|cost of living|deflation)\b|የዋጋ\s*ንረት|ዋጋ\s*ንረት|ግሽበት/i,
  },
];

interface HttpCacheEntry {
  etag?: string;
  lastModified?: string;
  articles: Article[];
}

const globalFetcher = globalThis as typeof globalThis & {
  zenaHttpCache?: Map<string, HttpCacheEntry>;
  zenaCircuitBreakers?: Map<string, SourceCircuitState>;
};
const httpCache = (globalFetcher.zenaHttpCache ??= new Map<string, HttpCacheEntry>());
const defaultCircuitBreakers = (globalFetcher.zenaCircuitBreakers ??= new Map<string, SourceCircuitState>());

/**
 * Pure circuit-breaker state transition for a single source fetch outcome.
 * Success resets failure history; consecutive failures at/above threshold open
 * the circuit with exponential cooldown capped at `maxCooldownMs`.
 */
export function recordSourceOutcome(
  prev: SourceCircuitState | undefined,
  ok: boolean,
  now: number = Date.now(),
  error?: string,
  config: CircuitBreakerConfig = {},
): SourceCircuitState {
  if (ok) {
    return { consecutiveFailures: 0, openUntil: 0 };
  }
  const threshold = Math.max(1, config.failureThreshold ?? DEFAULT_CIRCUIT_FAILURE_THRESHOLD);
  const baseMs = Math.max(1, config.baseCooldownMs ?? DEFAULT_CIRCUIT_BASE_COOLDOWN_MS);
  const maxMs = Math.max(baseMs, config.maxCooldownMs ?? DEFAULT_CIRCUIT_MAX_COOLDOWN_MS);
  const consecutiveFailures = (prev?.consecutiveFailures ?? 0) + 1;

  if (consecutiveFailures < threshold) {
    return {
      consecutiveFailures,
      openUntil: 0,
      lastFailureAt: now,
      ...(error ? { lastError: error } : {}),
    };
  }

  const exponent = Math.min(consecutiveFailures - threshold, 10);
  const cooldownMs = Math.min(maxMs, baseMs * 2 ** exponent);
  return {
    consecutiveFailures,
    openUntil: now + cooldownMs,
    lastFailureAt: now,
    ...(error ? { lastError: error } : {}),
  };
}

/**
 * Returns true while a source circuit is open and inside its cooldown window.
 * Returns false once `now >= state.openUntil` to allow a half-open probe.
 */
export function shouldSkipSource(
  state: SourceCircuitState | undefined,
  now: number = Date.now(),
): boolean {
  if (!state || state.openUntil <= 0) return false;
  return now < state.openUntil;
}

function unwrapCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match: string, entity: string) => {
    if (entity[0] !== '#') {
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    }
    const isHex = entity[1].toLowerCase() === 'x';
    const code = parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
    if (
      !Number.isFinite(code) ||
      code < 0 ||
      code > 0x10ffff ||
      (code >= 0xd800 && code <= 0xdfff)
    ) {
      return match;
    }
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return '';
    return String.fromCodePoint(code);
  });
}

function stripTags(s: string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|blockquote|li|tr|h[1-6])>/gi, '\n')
    .replace(/<\/?[a-z!][^>]*>/gi, '');
}

function stripInvisible(s: string): string {
  return s.replace(/[\u200B\u200C\u200E\u200F\u2060\uFEFF\u00AD\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

/** HTML or CDATA to NFKC-normalized plain text while preserving line breaks. */
function toText(raw: string): string {
  const unwrapped = unwrapCdata(raw);
  const decoded = decodeEntities(stripTags(unwrapped)).normalize('NFKC');
  // Second pass handles feeds that entity-encode HTML tags (e.g. &lt;p&gt;...&lt;/p&gt;).
  return stripInvisible(stripTags(decoded))
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n[\s]*/g, '\n')
    .trim();
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

function truncate(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length <= max ? s : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

/**
 * Strips noisy Telegram channel prefixes (e.g. "ETSA", "Breaking:", leading emojis)
 * and splits the opening paragraph into a crisp 1-sentence headline + full uncut body.
 */
function stripLeadingPostTag(text: string): string {
  return text
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s•·|—–:]+/u, '')
    .replace(
      /^(?:#?\s*(?:VIDEO[_\s-]*NEWS|PHOTO[_\s-]*NEWS|NEWS[_\s-]*ALERT|AS[_\s-]*ALERT|LIVE[_\s-]*UPDATE|ETSA|BREAKING|URGENT|UPDATE|ALERT|NEWS|ሰበር(?:\s*ዜና)?|አዲስ\s*መረጃ)\s*[:\-|•·]*\s*)+/iu,
      '',
    )
    .trim();
}

function splitHeadlineAndBody(rawLines: string[]): { title: string; snippet: string; fullText: string } {
  const meaningful = rawLines
    .filter(hasHeadlineContent)
    .map((line) => line.replace(/\s*\b(?:link|read more):\s*$/i, '').trim())
    .filter(Boolean);

  if (meaningful.length === 0) return { title: '', snippet: '', fullText: '' };

  const fullRaw = truncate(meaningful.join('\n\n'), FULLTEXT_MAX);
  const firstCleaned = stripLeadingPostTag(meaningful[0]) || meaningful[0];
  const mergedSingle = oneLine([firstCleaned, ...meaningful.slice(1)].join(' '));

  // If the first line is already a crisp headline and there are more lines, keep line 1 as headline.
  const firstChars = Array.from(firstCleaned);
  if (meaningful.length >= 2 && firstChars.length <= TITLE_MAX) {
    const restText = oneLine(meaningful.slice(1).join(' '));
    return {
      title: firstCleaned,
      snippet: truncate(restText || firstCleaned, SNIPPET_MAX),
      fullText: fullRaw,
    };
  }

  // Otherwise split on the first natural sentence boundary (Amharic ።, !, ?, or English ". ")
  // while skipping common abbreviations (ዶ/ር, ጠ/ሚ, Dr., Mr., U.S., decimals).
  const candidateText = firstCleaned.length > TITLE_MAX ? firstCleaned : mergedSingle;
  const sentRe = /(?:።|[!?]+|\.(?=\s+[\p{Lu}"'«“]|$))/gu;
  let splitIdx = -1;

  for (const m of candidateText.matchAll(sentRe)) {
    const end = (m.index ?? 0) + m[0].length;
    const prefix = candidateText.slice(Math.max(0, (m.index ?? 0) - 5), m.index ?? 0);
    if (m[0] === '.' && /(?:Dr|Mr|Mrs|Ms|Prof|No|Sr|Jr|St|U\.S|e\.g|i\.e)$/i.test(prefix.trim())) continue;
    const len = Array.from(candidateText.slice(0, end)).length;
    if (len >= 22 && len <= TITLE_MAX + 12) {
      splitIdx = end;
      break;
    }
    if (len > TITLE_MAX + 12) break;
  }

  if (splitIdx > 0) {
    const titlePart = candidateText.slice(0, splitIdx).trim();
    const tailPart = candidateText.slice(splitIdx).trim();
    const extraLines = meaningful.length >= 2 ? meaningful.slice(1).join(' ') : '';
    const snippetSource = oneLine(`${tailPart} ${extraLines}`.trim()) || titlePart;
    return {
      title: truncate(titlePart, TITLE_MAX),
      snippet: truncate(snippetSource, SNIPPET_MAX),
      fullText: fullRaw,
    };
  }

  // Long run-on sentence: break softly at clause punctuation (፣ ; , —) near TITLE_MAX.
  const chars = Array.from(candidateText);
  if (chars.length > TITLE_MAX) {
    const windowStr = chars.slice(0, TITLE_MAX).join('');
    let cutAt = -1;
    for (const sep of ['፣', '፤', '—', '–', ',', ':']) {
      const idx = windowStr.lastIndexOf(sep);
      if (idx >= HEADLINE_MIN_SPLIT && idx > cutAt) cutAt = idx + sep.length;
    }
    if (cutAt < HEADLINE_MIN_SPLIT) {
      const spaceIdx = windowStr.lastIndexOf(' ');
      cutAt = spaceIdx >= HEADLINE_MIN_SPLIT ? spaceIdx : TITLE_MAX;
    }
    const titlePart = windowStr.slice(0, cutAt).replace(/[፣,;:—–\s]+$/, '').trim();
    const tailPart = candidateText.slice(cutAt).trim();
    const extraLines = meaningful.length >= 2 ? meaningful.slice(1).join(' ') : '';
    const snippetSource = oneLine(`${tailPart} ${extraLines}`.trim()) || candidateText;
    return {
      title: titlePart,
      snippet: truncate(snippetSource, SNIPPET_MAX),
      fullText: fullRaw,
    };
  }

  return {
    title: firstCleaned,
    snippet: truncate(oneLine(meaningful.slice(1).join(' ')) || firstCleaned, SNIPPET_MAX),
    fullText: fullRaw,
  };
}

/** Strips personal emails, Ethiopian phone numbers, hotline footers, and tip-line promos (Rule #4). */
export function scrubPii(text: string): string {
  if (!text) return '';
  const cleaned = text
    // Reporter Ethiopia tip-line footer
    .replace(/(?:^|\n)\s*got a tip\?[^\n]*/gi, '')
    .replace(/\s*(?:[|•·—–-]\s*)?got a tip\?[^\n]*/gi, '')
    // Email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '')
    // Phone/hotline numbers preceded by phone emoji or explicit contact label
    .replace(
      /(?:[☎📞📱✆]\uFE0F?\s*|\b(?:tel|telephone|phone|call|hotline|mobile|mob)\s*[:#\-]?\s*)(?:\+?251[\s\-().]*(?:0[\s\-().]*)?\d(?:[\s\-().]*\d){7,9}|0[\s\-().]*[1-9](?:[\s\-().]*\d){7,9}|\d{3,4})\b/giu,
      '',
    )
    .replace(/ስልክ\s*[:\-]?\s*(?:\+?251|0)?[\s\-().]*\d(?:[\s\-().]*\d){2,9}(?!\d)/g, '')
    // Ethiopian mobile numbers (+251/251/0 followed by 9 or 7 + 8 digits)
    .replace(/(?<!\w)(?:\+?251[\s\-().]*(?:0[\s\-().]*)?|0[\s\-().]*)[79](?:[\s\-().]*\d){8}(?!\d)/g, '')
    // Ethiopian landlines with explicit +251 country code or Addis 011 prefix
    .replace(/(?<!\w)\+251[\s\-().]*(?:0[\s\-().]*)?[1-5](?:[\s\-().]*\d){8}(?!\d)/g, '')
    .replace(/(?<!\w)0[\s\-().]*11(?:[\s\-().]*\d){7}(?!\d)/g, '')
    // Clean dangling contact icons or explicit colon labels left behind after stripping
    .replace(/[☎📞📱✆📧✉]\uFE0F?\s*(?=$|\n|[|,;/])/gu, '')
    .replace(/\b(?:tel|telephone|phone|hotline|mobile|mob|e-mail|email|contact)\s*[:#\-]\s*(?=$|\n|[|,;/])/gi, '')
    .replace(/ስልክ\s*[:\-]\s*(?=$|\n|[|,;/])/g, '');

  return cleaned
    .split('\n')
    .map((line) => line.replace(/[^\S\n]{2,}/g, ' ').trim())
    .filter((line) => line.length > 0 && !/^[|,;/]+$/.test(line))
    .join('\n')
    .trim();
}

export function sanitizeText(raw: string): string {
  return oneLine(scrubPii(toText(raw)));
}

export function detectLang(text: string, fallback: Lang): Lang {
  const ethiopic = text.match(/[\u1200-\u137F\u1380-\u139F]/g)?.length ?? 0;
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  if (ethiopic + latin === 0) return fallback;
  return ethiopic > latin * 0.5 ? 'am' : 'en';
}

export function normalizeUrl(raw: string): string | null {
  const trimmed = decodeEntities(unwrapCdata(raw)).trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAM_EXACT.has(lower)) {
      parsed.searchParams.delete(key);
    }
  }
  parsed.searchParams.sort();

  if (parsed.pathname.length > 1) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  }
  return parsed.toString();
}

function dedupeKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.protocol = 'https:';
    parsed.hostname = parsed.hostname.replace(/^www\./, '');
    parsed.hash = '';
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

export function extractRegulators(text: string, source?: NewsSource): Regulator[] {
  const normalized = text.normalize('NFKC');
  const found = new Set<Regulator>();
  if (source?.regulator) found.add(source.regulator);
  for (const entry of REGULATOR_PATTERNS) {
    if (entry.pattern.test(normalized)) {
      found.add(entry.regulator);
    }
  }
  return [...found];
}

export function extractEntities(text: string, source?: NewsSource): string[] {
  const normalized = text.normalize('NFKC');
  const found = new Set<string>();
  for (const entry of ENTITY_PATTERNS) {
    if ((entry.regulator && source?.regulator === entry.regulator) || entry.pattern.test(normalized)) {
      found.add(entry.label);
    }
  }
  return [...found];
}

function isTenderNoise(source: NewsSource, title: string): boolean {
  return TENDER_FILTER_SOURCES.has(source.id) && TENDER_NOISE_RE.test(title);
}

function buildArticle(
  source: NewsSource,
  rawTitle: string,
  rawSnippet: string,
  rawUrl: string,
  rawDate: string,
  rawImageUrl?: string,
  rawFullText?: string,
): Article | null {
  const url = normalizeUrl(rawUrl);
  const time = Date.parse(rawDate);
  const title = truncate(oneLine(scrubPii(rawTitle)), TITLE_MAX);
  if (!title || !url || Number.isNaN(time)) return null;

  const snippet = truncate(oneLine(scrubPii(rawSnippet)), SNIPPET_MAX);
  const fullClean =
    canStoreFullText(source.id) && rawFullText
      ? truncate(scrubPii(rawFullText).trim(), FULLTEXT_MAX)
      : '';
  const combined = `${title} ${snippet}`.trim();
  const entities = extractEntities(combined, source);
  const imageUrl = rawImageUrl ? isAllowedImageUrl(decodeEntities(unwrapCdata(rawImageUrl))) : null;

  return {
    id: `${source.id}:${url}`,
    sourceId: source.id,
    sourceName: source.name,
    isOfficial: source.isOfficial,
    ...(source.badge ? { badge: source.badge } : {}),
    ...(source.regulator ? { regulator: source.regulator } : {}),
    lang: detectLang(combined, source.lang),
    title,
    snippet,
    ...(fullClean && fullClean.length > snippet.length ? { fullText: fullClean } : {}),
    url,
    ...(imageUrl ? { imageUrl } : {}),
    publishedAt: new Date(time).toISOString(),
    score: 0,
    ...(entities.length > 0 ? { entities } : {}),
  };
}

function extractTag(block: string, name: string): string {
  return block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '';
}

function extractAtomLink(entry: string): string {
  const linkTags = entry.match(/<link\b[^>]*\/?>/gi) ?? [];
  let fallbackHref = '';
  for (const tag of linkTags) {
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? 'alternate';
    if (rel === 'alternate') return href;
    if (!fallbackHref && !['self', 'enclosure', 'replies', 'edit', 'hub'].includes(rel)) {
      fallbackHref = href;
    }
  }
  return fallbackHref || extractTag(entry, 'link');
}

function cleanRssSnippet(raw: string): string {
  return oneLine(
    scrubPii(toText(raw))
      .replace(/[*=~_─━═]{4,}/g, ' ')
      .replace(/https?:\/\/\S+/gi, ' '),
  )
    .replace(/\s*The post\b[\s\S]*?\bappeared first on\b.*$/i, '')
    .replace(/\s*\[(…|\.\.\.)\]\s*/g, '…')
    .replace(/\s*(?:Continue reading|Read more)\s*…?\s*$/i, '')
    .trim();
}

function normalizeRssImageCandidate(raw: string): string {
  const decoded = decodeEntities(raw).trim();
  // Safe publisher-specific HTTP -> HTTPS upgrade for Africanews/Euronews RSS enclosures.
  if (/^http:\/\/images\.euronews\.com\//i.test(decoded)) {
    return `https://${decoded.slice('http://'.length)}`;
  }
  // Unwrap Substack image proxy URLs to the direct public S3 image path.
  const substackInner = decoded.match(
    /^https:\/\/substackcdn\.com\/image\/fetch\/[^/]+\/(https%3A%2F%2Fsubstack-post-media\.s3\.amazonaws\.com%2Fpublic%2Fimages%2F[^\s"'<>]+)/i,
  )?.[1];
  if (substackInner) {
    try {
      return decodeURIComponent(substackInner);
    } catch {
      return decoded;
    }
  }
  return decoded;
}

function extractRssImage(rawBlock: string): string | undefined {
  // 1. <media:thumbnail url="...">
  const mediaThumb = rawBlock.match(/<media:thumbnail\b[^>]*\burl\s*=\s*["']([^"']+)["']/i)?.[1];
  if (mediaThumb) {
    const safe = isAllowedImageUrl(normalizeRssImageCandidate(mediaThumb));
    if (safe) return safe;
  }

  // 2. <media:content url="..." ...> (skip non-image media)
  const mediaContents = rawBlock.match(/<media:content\b[^>]*>/gi) ?? [];
  for (const tag of mediaContents) {
    const type = tag.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const medium = tag.match(/\bmedium\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    if (medium && medium !== 'image') continue;
    if (type && !type.startsWith('image/')) continue;
    const url = tag.match(/\burl\s*=\s*["']([^"']+)["']/i)?.[1];
    if (url) {
      const safe = isAllowedImageUrl(normalizeRssImageCandidate(url));
      if (safe) return safe;
    }
  }

  // 3. <enclosure url="..." type="image/...">
  const enclosures = rawBlock.match(/<enclosure\b[^>]*>/gi) ?? [];
  for (const tag of enclosures) {
    const type = tag.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    if (type && !type.startsWith('image/')) continue;
    const url = tag.match(/\burl\s*=\s*["']([^"']+)["']/i)?.[1];
    if (url) {
      const safe = isAllowedImageUrl(normalizeRssImageCandidate(url));
      if (safe) return safe;
    }
  }

  // 4. First <img src="..."> (checked on raw block including encoded HTML before content:encoded is dropped)
  const decoded = decodeEntities(unwrapCdata(rawBlock));
  const imgs = decoded.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi) ?? [];
  for (const tag of imgs) {
    const widthMatch = tag.match(/\bwidth\s*=\s*["']?(\d+)/i);
    if (widthMatch && Number.parseInt(widthMatch[1], 10) < 80) continue;
    const src = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!src) continue;
    const safe = isAllowedImageUrl(normalizeRssImageCandidate(src));
    if (safe) return safe;
  }

  return undefined;
}

const OG_ARTICLE_HOSTS = new Set([
  'techcrunch.com',
  'www.techcrunch.com',
  'openai.com',
  'weetracker.com',
  'www.weetracker.com',
  'capitalethiopia.com',
  'www.capitalethiopia.com',
  'newbusinessethiopia.com',
  'www.newbusinessethiopia.com',
  'birrmetrics.com',
  'www.birrmetrics.com',
  'wazemaradio.com',
  'www.wazemaradio.com',
  'ecma.gov.et',
  'www.ecma.gov.et',
  'esx.et',
  'www.esx.et',
  'addisfortune.news',
  'www.addisfortune.news',
  'techcabal.com',
  'www.techcabal.com',
]);

export function isAllowedOgArticleUrl(raw: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port !== '' && parsed.port !== '443') return null;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.startsWith('[')) {
    return null;
  }
  if (!OG_ARTICLE_HOSTS.has(host)) return null;
  return parsed;
}

const MAX_OG_REDIRECTS = 2;

async function fetchOgImage(articleUrl: string, timeoutMs = 3500): Promise<string | undefined> {
  let currentUrl = articleUrl;
  let res: Response | null = null;

  try {
    for (let hop = 0; hop <= MAX_OG_REDIRECTS; hop += 1) {
      const parsed = isAllowedOgArticleUrl(currentUrl);
      if (!parsed) return undefined;

      res = await fetch(parsed.toString(), {
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ZenaBrief/1.0)',
          Accept: 'text/html',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === MAX_OG_REDIRECTS) return undefined;
        try {
          currentUrl = new URL(location, parsed).toString();
        } catch {
          return undefined;
        }
        continue;
      }
      break;
    }
    if (!res || !res.ok) return undefined;
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!ct.includes('text/html')) return undefined;

    // Read ONLY up to 64 KB (stopping as soon as </head> arrives) to keep ingest blazing fast.
    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder();
      while (html.length < 65_536) {
        const { done, value } = await reader.read();
        if (done) break;
        html += decoder.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) break;
      }
      void reader.cancel().catch(() => {});
    } else {
      html = (await res.text()).slice(0, 65_536);
    }

    const raw =
      html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1] ||
      html.match(/<meta\b[^>]*name=["']twitter:image(?::src)?["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']twitter:image(?::src)?["']/i)?.[1];
    if (!raw) return undefined;
    return isAllowedImageUrl(normalizeRssImageCandidate(raw)) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Enriches articles missing `imageUrl`:
 * 1. Carries forward known thumbnails from `previousArticles` (zero HTTP).
 * 2. Fetches `<head>` `og:image` for the newest allowlisted RSS articles (capped for speed).
 */
export async function enrichMissingImages(
  articles: Article[],
  previousArticles: readonly Article[] = [],
  options: { maxFetch?: number; concurrency?: number; timeoutMs?: number } = {},
): Promise<Article[]> {
  const prevByUrl = new Map<string, string>();
  for (const p of previousArticles) {
    if (p.imageUrl) prevByUrl.set(dedupeKey(p.url), p.imageUrl);
  }

  const out = articles.map((a) => {
    if (a.imageUrl) return a;
    const known = prevByUrl.get(dedupeKey(a.url));
    return known ? { ...a, imageUrl: known } : a;
  });

  const maxFetch = options.maxFetch ?? 28;
  const concurrency = options.concurrency ?? 7;
  const timeoutMs = options.timeoutMs ?? 3500;

  // Pick newest missing articles spread across distinct publishers first so every feed gets images quickly.
  const missingIndices = out
    .map((a, idx) => ({ idx, a, pubMs: Date.parse(a.publishedAt) || 0 }))
    .filter(({ a }) => {
      if (a.imageUrl) return false;
      try {
        return OG_ARTICLE_HOSTS.has(new URL(a.url).hostname.toLowerCase());
      } catch {
        return false;
      }
    })
    .sort((x, y) => y.pubMs - x.pubMs);

  const prioritized: number[] = [];
  const seenCount = new Map<string, number>();
  // Round-robin pass (up to 4 per source first), then fill remaining budget by recency.
  for (let round = 0; round < 6 && prioritized.length < maxFetch; round += 1) {
    for (const item of missingIndices) {
      if (prioritized.length >= maxFetch) break;
      const c = seenCount.get(item.a.sourceId) ?? 0;
      if (c === round) {
        prioritized.push(item.idx);
        seenCount.set(item.a.sourceId, c + 1);
      }
    }
  }

  let cursor = 0;
  async function worker() {
    while (cursor < prioritized.length) {
      const myIdx = prioritized[cursor];
      cursor += 1;
      const target = out[myIdx];
      const img = await fetchOgImage(target.url, timeoutMs);
      if (img) out[myIdx] = { ...target, imageUrl: img };
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, prioritized.length) }, () => worker()));
  return out;
}

const TELEGRAM_MEDIA_CLASSES = [
  'tgme_widget_message_photo_wrap',
  'tgme_widget_message_video_thumb',
  'tgme_widget_message_roundvideo_thumb',
  'link_preview_image',
  'link_preview_right_image',
] as const;

function extractBgImageForClass(html: string, cls: string): string | undefined {
  const tagRe = new RegExp(`<([a-z0-9]+)\\b[^>]*\\bclass="[^"]*\\b${cls}\\b[^"]*"[^>]*>`, 'gi');
  for (const m of html.matchAll(tagRe)) {
    const tag = m[0];
    const bg = tag.match(/style="[^"]*background-image\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/i)?.[1];
    if (!bg) continue;
    const decoded = decodeEntities(bg).trim();
    const normalized = decoded.startsWith('//') ? `https:${decoded}` : decoded;
    const safe = isAllowedImageUrl(normalized);
    if (safe) return safe;
  }
  return undefined;
}

function extractTelegramImage(block: string): string | undefined {
  // Strip quoted replies and channel userpics so we only pick the post's own attached media.
  const cleaned = block
    .replace(/<a\b[^>]*class="[^"]*\btgme_widget_message_reply\b[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<i\b[^>]*class="[^"]*\btgme_widget_message_user_photo\b[^"]*"[^>]*>[\s\S]*?<\/i>/gi, '');

  for (const cls of TELEGRAM_MEDIA_CLASSES) {
    const found = extractBgImageForClass(cleaned, cls);
    if (found) return found;
  }
  return undefined;
}

export function parseRss(xml: string, source: NewsSource): Article[] {
  // Preserve raw item/entry blocks ONLY long enough to extract thumbnail URLs,
  // while strictly dropping full article text bodies before parsing snippets.
  const rawRssItems = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const isAtom = rawRssItems.length === 0;
  const rawBlocks = isAtom ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [] : rawRssItems;
  const itemLimit =
    typeof source.maxItems === 'number' && Number.isFinite(source.maxItems) && source.maxItems > 0
      ? Math.floor(source.maxItems)
      : getSourceMaxItems(source.id, PER_SOURCE);
  const boundedBlocks = rawBlocks.slice(0, itemLimit * 2);

  const seen = new Set<string>();
  const articles: Article[] = [];

  for (const rawBlock of boundedBlocks) {
    if (articles.length >= itemLimit) break;

    const imageUrl = extractRssImage(rawBlock);
    const block = rawBlock
      .replace(/<content:encoded\b[^>]*>[\s\S]*?<\/content:encoded>/gi, '')
      .replace(/<content:encoded\b[^>]*\/>/gi, '');

    const title = sanitizeText(extractTag(block, 'title'));
    if (!title || isTenderNoise(source, title)) continue;

    let rawSnippet = '';
    let rawUrl = '';
    let rawDate = '';

    if (isAtom) {
      const summary = extractTag(block, 'summary');
      rawSnippet = summary ? cleanRssSnippet(summary) : truncate(cleanRssSnippet(extractTag(block, 'content')), SNIPPET_MAX);
      rawUrl = extractAtomLink(block);
      rawDate = oneLine(toText(extractTag(block, 'published') || extractTag(block, 'updated')));
    } else {
      rawSnippet = cleanRssSnippet(extractTag(block, 'description'));
      rawUrl = toText(extractTag(block, 'link'));
      if (!rawUrl) {
        const guidTag = block.match(/<guid\b([^>]*)>([\s\S]*?)<\/guid>/i);
        if (guidTag && !/\bisPermaLink\s*=\s*["']false["']/i.test(guidTag[1])) {
          rawUrl = toText(guidTag[2]);
        }
      }
      rawDate = oneLine(toText(extractTag(block, 'pubDate') || extractTag(block, 'dc:date')));
    }

    const article = buildArticle(source, title, rawSnippet, rawUrl, rawDate, imageUrl, rawSnippet);
    if (!article) continue;

    const key = dedupeKey(article.url);
    if (seen.has(key)) continue;
    seen.add(key);
    articles.push(article);
  }

  return articles;
}

/** Inner HTML of the post's own text block (not a quoted reply), allowing nested divs. */
function messageText(block: string): string {
  const open = /<div\b[^>]*class="[^"]*\btgme_widget_message_text\b[^"]*\bjs-message_text\b[^"]*"[^>]*>/i.exec(block);
  if (!open) return '';
  const start = open.index + open[0].length;
  const divs = /<div\b|<\/div>/gi;
  divs.lastIndex = start;
  let depth = 1;
  for (let m = divs.exec(block); m; m = divs.exec(block)) {
    depth += m[0].toLowerCase() === '</div>' ? -1 : 1;
    if (depth === 0) return block.slice(start, m.index);
  }
  return '';
}

function isAdPost(lines: string[]): boolean {
  const firstMeaningful = lines.find((line) => /[\p{L}\p{N}]/u.test(line));
  if (!firstMeaningful) return false;
  const stripped = firstMeaningful.replace(/^[^\p{L}\p{N}#]+/u, '');
  return AD_PREFIX_RE.test(stripped);
}

function isNoiseLine(line: string): boolean {
  if (!line) return true;
  if (SEPARATOR_LINE_RE.test(line.replace(/\s+/g, ''))) return true;
  if (HANDLE_ONLY_RE.test(line)) return true;
  if (BARE_URL_LINE_RE.test(line)) return true;
  return false;
}

function hasHeadlineContent(line: string): boolean {
  const stripped = line
    .replace(/#\S+/g, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/@\w+/g, '');
  return /[\p{L}\p{N}]/u.test(stripped);
}

export function parseTelegram(html: string, source: NewsSource): Article[] {
  const posts = html.split(/(?=data-post=")/).slice(1);
  const byUrl = new Map<string, Article>();

  for (const block of posts) {
    const post = block.match(/^data-post="([A-Za-z0-9_]+\/\d+)"/)?.[1];
    const date = block.match(
      /class="[^"]*\btgme_widget_message_date\b[^"]*"[^>]*>[\s\S]{0,200}?<time[^>]*datetime="([^"]+)"/i,
    )?.[1];
    // Skip forwarded posts (frequently ads or another publisher's content).
    if (!post || !date || /class="[^"]*\btgme_widget_message_forwarded_from\b/i.test(block)) {
      continue;
    }

    const rawLines = scrubPii(toText(messageText(block)))
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (rawLines.length === 0 || isAdPost(rawLines)) continue;

    const lines = rawLines.filter((line) => !isNoiseLine(line));
    const head = lines.findIndex(hasHeadlineContent);
    if (head === -1) continue;

    const { title, snippet, fullText } = splitHeadlineAndBody(lines.slice(head));
    if (!title) continue;

    const imageUrl = extractTelegramImage(block);
    const article = buildArticle(source, title, snippet, `https://t.me/${post}`, date, imageUrl, fullText);
    if (!article) continue;

    const key = dedupeKey(article.url);
    if (byUrl.has(key)) byUrl.delete(key);
    byUrl.set(key, article);
  }

  return [...byUrl.values()].slice(-PER_SOURCE); // Telegram preview lists oldest first
}

export function computeRecencyScore(publishedAt: string, now: number = Date.now()): number {
  const time = Date.parse(publishedAt);
  if (Number.isNaN(time)) return 0;
  const ageHours = Math.max(0, now - time) / 3_600_000;
  const score = 100 * Math.exp(-ageHours / 12);
  return Math.max(0, Math.round(score * 100) / 100);
}

export function computeOfficialBonus(
  article: Pick<Article, 'isOfficial' | 'publishedAt'> & { sourceId?: string },
  now: number = Date.now(),
): number {
  const time = Date.parse(article.publishedAt);
  if (Number.isNaN(time)) return 0;
  const ageHours = Math.max(0, now - time) / 3_600_000;
  const in48h = ageHours < 48;
  const in7d = ageHours < 168;

  if (article.sourceId) {
    const entry = getSourceCatalogEntry(article.sourceId);
    if (!entry) return 0;
    if (entry.officialClass === 'primary_regulator') {
      return in48h ? OFFICIAL_BONUS_48H : in7d ? OFFICIAL_BONUS_7D : 0;
    }
    if (entry.officialClass === 'multilateral') {
      return in48h ? MULTILATERAL_BONUS_48H : in7d ? MULTILATERAL_BONUS_7D : 0;
    }
    return 0;
  }

  if (!article.isOfficial) return 0;
  if (in48h) return OFFICIAL_BONUS_48H;
  if (in7d) return OFFICIAL_BONUS_7D;
  return 0;
}

export function rank(articles: Article[], now: number = Date.now()): Article[] {
  return articles
    .map((article) => {
      const score =
        Math.round((computeRecencyScore(article.publishedAt, now) + computeOfficialBonus(article, now)) * 100) / 100;
      return { ...article, score };
    })
    .sort((a, b) => b.score - a.score || b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id));
}

function sanitizeError(error: unknown, aborted: boolean): string {
  if (aborted) return 'Timed out';
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'Timed out';
    if (/^HTTP \d{3}$/.test(error.message)) return error.message;
    if (error.message === 'No items found' || error.message === 'Empty response' || error.message === 'Unexpected 304') {
      return error.message;
    }
    const causeCode = (error as Error & { cause?: { code?: string } }).cause?.code;
    if (causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN') return 'DNS lookup failed';
    if (causeCode === 'ECONNRESET' || causeCode === 'ECONNREFUSED') return 'Connection failed';
    if (causeCode && /CERT|TLS|SSL/i.test(causeCode)) return 'TLS error';
    const cleaned = oneLine(error.message.replace(/https?:\/\/\S+/gi, ''));
    return cleaned ? truncate(cleaned, 60) : 'Network error';
  }
  return 'Unknown error';
}

const MAX_FEED_REDIRECTS = 2;
const MAX_RSS_BYTES = 2 * 1024 * 1024;
const MAX_TG_BYTES = 1_536 * 1024;

const ALLOWED_FEED_HOSTS = new Set<string>(
  SOURCES.flatMap((s) => [s.url, s.fallbackUrl])
    .filter((u): u is string => Boolean(u))
    .flatMap((u) => {
      try {
        return [new URL(u).hostname.toLowerCase().replace(/\.$/, '')];
      } catch {
        return [];
      }
    }),
);

function isAllowedFeedUrl(raw: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port !== '' && parsed.port !== '443') return null;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return null;
  }
  if (!ALLOWED_FEED_HOSTS.has(host)) return null;
  return parsed.toString();
}

/**
 * Rejects loopback, RFC1918 private, link-local (including cloud metadata 169.254.169.254),
 * CGNAT, multicast, reserved, and IPv6 ULA / link-local / mapped-IPv4 private addresses.
 */
export function isPrivateIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 literals (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(tail)) return isPrivateIpAddress(tail);
    const hexParts = tail.split(':');
    if (hexParts.length === 2 && /^[0-9a-f]{1,4}$/.test(hexParts[0]) && /^[0-9a-f]{1,4}$/.test(hexParts[1])) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      const mapped = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateIpAddress(mapped);
    }
    return true;
  }

  // IPv4
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return true;
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return true; // link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast + reserved
    return false;
  }

  // IPv6
  if (ip.includes(':')) {
    if (ip === '::' || ip === '::1') return true;
    if (/^(?:fc|fd)[0-9a-f]{2}:/.test(ip)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/.test(ip)) return true; // link-local fe80::/10
    if (/^ff[0-9a-f]{2}:/.test(ip)) return true; // multicast ff00::/8
    if (/^2001:0?db8:/.test(ip)) return true; // documentation 2001:db8::/32
    return false;
  }

  return true;
}

async function assertPublicHostResolution(urlStr: string): Promise<void> {
  const host = new URL(urlStr).hostname.toLowerCase().replace(/\.$/, '');
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('DNS lookup failed');
  }
  for (const rec of records) {
    if (isPrivateIpAddress(rec.address)) {
      throw new Error('Disallowed feed IP');
    }
  }
}

async function readTextCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) {
    const raw = await res.text();
    return raw.length > maxBytes ? raw.slice(0, maxBytes) : raw;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let total = 0;
  let out = '';
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      const remaining = maxBytes - total;
      if (value.byteLength >= remaining) {
        out += decoder.decode(value.subarray(0, remaining), { stream: false });
        await reader.cancel().catch(() => {});
        return out;
      }
      total += value.byteLength;
      out += decoder.decode(value, { stream: true });
    }
    out += decoder.decode();
    return out;
  } finally {
    reader.releaseLock();
  }
}

async function fetchEndpoint(
  source: NewsSource,
  url: string,
  type: 'rss' | 'telegram',
  timeoutMs: number,
): Promise<Article[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const cached = httpCache.get(url);
  const baseHeaders = type === 'rss' ? RSS_HEADERS : TELEGRAM_HEADERS;
  const headers: Record<string, string> = { ...(baseHeaders as Record<string, string>) };

  if (cached && cached.articles.length > 0) {
    if (cached.etag) headers['If-None-Match'] = cached.etag;
    if (cached.lastModified) headers['If-Modified-Since'] = cached.lastModified;
  }

  try {
    let currentUrl = isAllowedFeedUrl(url);
    if (!currentUrl) throw new Error('Disallowed feed URL');

    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_FEED_REDIRECTS; hop += 1) {
      // Omit cache: 'no-store' so Node fetch does not inject Cache-Control/Pragma: no-cache headers.
      // Validate every redirect hop manually against HTTPS + ALLOWED_FEED_HOSTS + public DNS IPs.
      await assertPublicHostResolution(currentUrl);
      res = await fetch(currentUrl, {
        signal: controller.signal,
        headers,
        redirect: 'manual',
      });
      if (res.status >= 300 && res.status < 400 && res.status !== 304) {
        const loc = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!loc || hop === MAX_FEED_REDIRECTS) throw new Error(`HTTP ${res.status}`);
        let resolved: string;
        try {
          resolved = new URL(loc, currentUrl).toString();
        } catch {
          throw new Error('Disallowed redirect URL');
        }
        const safeNext = isAllowedFeedUrl(resolved);
        if (!safeNext) throw new Error('Disallowed redirect URL');
        currentUrl = safeNext;
        continue;
      }
      break;
    }
    if (!res) throw new Error('Empty response');

    if (res.status === 304) {
      if (cached && cached.articles.length > 0) {
        return cached.articles.map((article) => ({ ...article }));
      }
      throw new Error('Unexpected 304');
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const body = await readTextCapped(res, type === 'rss' ? MAX_RSS_BYTES : MAX_TG_BYTES);
    if (!body.trim()) throw new Error('Empty response');

    const articles = type === 'rss' ? parseRss(body, source) : parseTelegram(body, source);
    if (articles.length === 0) throw new Error('No items found');

    const etag = res.headers.get('etag') ?? undefined;
    const lastModified = res.headers.get('last-modified') ?? undefined;
    if (etag || lastModified) {
      httpCache.set(url, {
        etag,
        lastModified,
        articles: articles.map((article) => ({ ...article })),
      });
    }

    return articles;
  } catch (error) {
    throw new Error(sanitizeError(error, controller.signal.aborted));
  } finally {
    clearTimeout(timer);
  }
}

interface SourceFetchOutcome {
  articles: Article[];
  status: SourceStatus;
}

async function fetchSource(source: NewsSource): Promise<SourceFetchOutcome> {
  const startedAt = Date.now();
  try {
    const articles = await fetchEndpoint(source, source.url, source.type, PRIMARY_TIMEOUT_MS);
    return {
      articles,
      status: {
        id: source.id,
        name: source.name,
        ok: true,
        count: articles.length,
        latencyMs: Date.now() - startedAt,
        usedFallback: false,
        isOfficial: source.isOfficial,
        ...(source.badge ? { badge: source.badge } : {}),
      },
    };
  } catch (primaryError) {
    const primaryMsg = primaryError instanceof Error ? primaryError.message : 'Unknown error';
    if (source.fallbackUrl && source.fallbackType) {
      try {
        const articles = await fetchEndpoint(
          source,
          source.fallbackUrl,
          source.fallbackType,
          FALLBACK_TIMEOUT_MS,
        );
        return {
          articles,
          status: {
            id: source.id,
            name: source.name,
            ok: true,
            count: articles.length,
            latencyMs: Date.now() - startedAt,
            usedFallback: true,
            isOfficial: source.isOfficial,
            ...(source.badge ? { badge: source.badge } : {}),
          },
        };
      } catch (fallbackError) {
        const fallbackMsg = fallbackError instanceof Error ? fallbackError.message : 'Unknown error';
        return {
          articles: [],
          status: {
            id: source.id,
            name: source.name,
            ok: false,
            count: 0,
            latencyMs: Date.now() - startedAt,
            usedFallback: true,
            isOfficial: source.isOfficial,
            ...(source.badge ? { badge: source.badge } : {}),
            error: `${primaryMsg}; fallback: ${fallbackMsg}`,
          },
        };
      }
    }

    return {
      articles: [],
      status: {
        id: source.id,
        name: source.name,
        ok: false,
        count: 0,
        latencyMs: Date.now() - startedAt,
        usedFallback: false,
        isOfficial: source.isOfficial,
        ...(source.badge ? { badge: source.badge } : {}),
        error: primaryMsg,
      },
    };
  }
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runLane(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
    }
  }

  await Promise.all(Array.from({ length: limit }, runLane));
  return results;
}

export async function fetchAll(
  options: FetchAllOptions = {},
): Promise<{ articles: Article[]; sourceStatuses: SourceStatus[] }> {
  const selectedSources =
    options.sources ??
    (options.tier
      ? selectSourcesForTier(SOURCES, options.tier, options.selectOptions)
      : selectSourcesForTier(SOURCES, 'vertical', { includeDisabled: false, ...options.selectOptions }));
  const useBreaker = options.useCircuitBreaker ?? true;
  const breakers = options.circuitBreakers ?? defaultCircuitBreakers;
  const now = options.now ?? Date.now();
  const concurrency = options.concurrency ?? FETCH_CONCURRENCY;

  const outcomes = await runWithConcurrency(selectedSources, concurrency, async (source) => {
    if (useBreaker && shouldSkipSource(breakers.get(source.id), now)) {
      return {
        articles: [] as Article[],
        status: {
          id: source.id,
          name: source.name,
          ok: false,
          count: 0,
          latencyMs: 0,
          usedFallback: false,
          isOfficial: source.isOfficial,
          ...(source.badge ? { badge: source.badge } : {}),
          error: 'Circuit open (cooldown)',
        } satisfies SourceStatus,
      };
    }

    const outcome = await fetchSource(source);
    if (useBreaker) {
      const outcomeAt = options.now !== undefined ? options.now : Date.now();
      const nextState = recordSourceOutcome(
        breakers.get(source.id),
        outcome.status.ok,
        outcomeAt,
        outcome.status.error,
        options.circuitConfig,
      );
      breakers.set(source.id, nextState);
    }
    return outcome;
  });

  const byCanonicalUrl = new Map<string, Article>();
  const sourceStatuses: SourceStatus[] = [];

  for (const outcome of outcomes) {
    sourceStatuses.push(outcome.status);
    for (const article of outcome.articles) {
      const key = dedupeKey(article.url);
      const existing = byCanonicalUrl.get(key);
      if (!existing) {
        byCanonicalUrl.set(key, article);
      } else if (article.isOfficial && !existing.isOfficial) {
        byCanonicalUrl.set(key, article.imageUrl ? article : { ...article, ...(existing.imageUrl ? { imageUrl: existing.imageUrl } : {}) });
      } else if (
        article.isOfficial === existing.isOfficial &&
        article.snippet.length > existing.snippet.length
      ) {
        byCanonicalUrl.set(key, article.imageUrl ? article : { ...article, ...(existing.imageUrl ? { imageUrl: existing.imageUrl } : {}) });
      } else if (!existing.imageUrl && article.imageUrl) {
        byCanonicalUrl.set(key, { ...existing, imageUrl: article.imageUrl });
      }
    }
  }

  return { articles: rank([...byCanonicalUrl.values()], now), sourceStatuses };
}
