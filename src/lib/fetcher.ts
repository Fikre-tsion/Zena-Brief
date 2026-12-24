import {
  SOURCES,
  type Article,
  type Lang,
  type NewsSource,
  type Regulator,
  type SourceStatus,
} from './sources';

const PRIMARY_TIMEOUT_MS = 6000;
const FALLBACK_TIMEOUT_MS = 5000;
const PER_SOURCE = 20;
const SNIPPET_MAX = 180;
const TITLE_MAX = 140;

const OFFICIAL_BONUS_48H = 20;
const OFFICIAL_BONUS_7D = 10;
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
};
const httpCache = (globalFetcher.zenaHttpCache ??= new Map<string, HttpCacheEntry>());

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
): Article | null {
  const url = normalizeUrl(rawUrl);
  const time = Date.parse(rawDate);
  const title = truncate(oneLine(scrubPii(rawTitle)), TITLE_MAX);
  if (!title || !url || Number.isNaN(time)) return null;

  const snippet = truncate(oneLine(scrubPii(rawSnippet)), SNIPPET_MAX);
  const combined = `${title} ${snippet}`.trim();
  const entities = extractEntities(combined, source);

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
    url,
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

export function parseRss(xml: string, source: NewsSource): Article[] {
  // Strictly drop full article bodies before parsing any items.
  const clean = xml
    .replace(/<content:encoded\b[^>]*>[\s\S]*?<\/content:encoded>/gi, '')
    .replace(/<content:encoded\b[^>]*\/>/gi, '');

  const rssItems = clean.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const isAtom = rssItems.length === 0;
  const blocks = isAtom ? clean.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [] : rssItems;

  const seen = new Set<string>();
  const articles: Article[] = [];

  for (const block of blocks) {
    if (articles.length >= PER_SOURCE) break;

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

    const article = buildArticle(source, title, rawSnippet, rawUrl, rawDate);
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

    const first = lines[head];
    const rest = oneLine(lines.slice(head + 1).filter(hasHeadlineContent).join(' ')).replace(
      /\s*\b(?:link|read more):\s*$/i,
      '',
    );
    const title = truncate(first, TITLE_MAX);
    const snippet =
      title === first
        ? rest
        : `…${Array.from(first).slice(TITLE_MAX - 1).join('').trimStart()} ${rest}`.trim();

    const article = buildArticle(source, title, snippet, `https://t.me/${post}`, date);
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
  article: Pick<Article, 'isOfficial' | 'publishedAt'>,
  now: number = Date.now(),
): number {
  if (!article.isOfficial) return 0;
  const time = Date.parse(article.publishedAt);
  if (Number.isNaN(time)) return 0;
  const ageHours = Math.max(0, now - time) / 3_600_000;
  if (ageHours < 48) return OFFICIAL_BONUS_48H;
  if (ageHours < 168) return OFFICIAL_BONUS_7D;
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
    // Omit cache: 'no-store' so Node fetch does not inject Cache-Control/Pragma: no-cache headers.
    const res = await fetch(url, {
      signal: controller.signal,
      headers,
    });

    if (res.status === 304) {
      if (cached && cached.articles.length > 0) {
        return cached.articles.map((article) => ({ ...article }));
      }
      throw new Error('Unexpected 304');
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const body = await res.text(); // Still bounded by the AbortController timeout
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

export async function fetchAll(): Promise<{ articles: Article[]; sourceStatuses: SourceStatus[] }> {
  const outcomes = await Promise.all(SOURCES.map(fetchSource));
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
        byCanonicalUrl.set(key, article);
      } else if (
        article.isOfficial === existing.isOfficial &&
        article.snippet.length > existing.snippet.length
      ) {
        byCanonicalUrl.set(key, article);
      }
    }
  }

  return { articles: rank([...byCanonicalUrl.values()]), sourceStatuses };
}
