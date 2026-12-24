import { SOURCES, type Article, type Lang, type NewsSource, type SourceStatus } from './sources';

const TIMEOUT_MS = 6000;
const PER_SOURCE = 20;
const SNIPPET_MAX = 180;
const TITLE_MAX = 140;
const OFFICIAL_BONUS = 20;

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match: string, e: string) => {
    if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? match;
    const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

function stripTags(s: string): string {
  return s
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|blockquote|li)>/gi, '\n')
    .replace(/<\/?[a-z!][^>]*>/gi, '');
}

/** HTML or CDATA to plain text. Line breaks are kept. */
function toText(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Second pass handles feeds that entity-encode their HTML.
  return stripTags(decodeEntities(stripTags(unwrapped)))
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\s]*/g, '\n')
    .trim();
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

function truncate(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length <= max ? s : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

function detectLang(text: string, fallback: Lang): Lang {
  const ethiopic = text.match(/[\u1200-\u139F]/g)?.length ?? 0;
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  if (ethiopic + latin === 0) return fallback;
  return ethiopic > latin * 0.5 ? 'am' : 'en';
}

function build(source: NewsSource, title: string, snippet: string, url: string, date: string): Article | null {
  const time = Date.parse(date);
  if (!title || !/^https?:\/\//i.test(url) || Number.isNaN(time)) return null;
  return {
    id: `${source.id}:${url}`,
    sourceId: source.id,
    sourceName: source.name,
    isOfficial: source.isOfficial,
    lang: detectLang(`${title} ${snippet}`, source.lang),
    title,
    snippet: truncate(snippet, SNIPPET_MAX),
    url,
    publishedAt: new Date(time).toISOString(),
    score: 0,
  };
}

export function parseRss(xml: string, source: NewsSource): Article[] {
  // Drop full article bodies before reading anything.
  const clean = xml.replace(/<content:encoded>[\s\S]*?<\/content:encoded>/gi, '');
  const items = clean.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const tag = (item: string, name: string): string =>
    item.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '';

  return items.slice(0, PER_SOURCE).flatMap((item) => {
    const snippet = oneLine(toText(tag(item, 'description')))
      .replace(/The post .* appeared first on .*$/i, '')
      .replace(/\[(…|\.\.\.)\]/g, '…')
      .trim();
    const article = build(source, oneLine(toText(tag(item, 'title'))), snippet, oneLine(toText(tag(item, 'link'))), oneLine(tag(item, 'pubDate')));
    return article ? [article] : [];
  });
}

/** Inner HTML of the post's own text block (not a quoted reply), allowing nested divs. */
function messageText(block: string): string {
  const open = /<div class="tgme_widget_message_text[^"]*js-message_text[^"]*"[^>]*>/.exec(block);
  if (!open) return '';
  const start = open.index + open[0].length;
  const divs = /<div\b|<\/div>/g;
  divs.lastIndex = start;
  let depth = 1;
  for (let m = divs.exec(block); m; m = divs.exec(block)) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) return block.slice(start, m.index);
  }
  return '';
}

export function parseTelegram(html: string, source: NewsSource): Article[] {
  const posts = html.split(/(?=data-post=")/).slice(1);
  const articles = posts.flatMap((block) => {
    const post = block.match(/^data-post="([\w]+\/\d+)"/)?.[1];
    const date = block.match(/class="tgme_widget_message_date"[^>]*>\s*<time[^>]*datetime="([^"]+)"/)?.[1];
    // Forwarded posts are often ads or another publisher's content.
    if (!post || !date || block.includes('tgme_widget_message_forwarded_from')) return [];
    const lines = toText(messageText(block))
      .split('\n')
      .filter((line) => !/^(@\w+\s*)+(\(.*\))?$/.test(line));
    // Skip lines that are only hashtags or emoji when choosing the headline.
    const head = lines.findIndex((line) => /[\p{L}\p{N}]/u.test(line.replace(/#\S+/g, '')));
    if (head === -1) return [];
    const first = lines[head];
    const rest = oneLine(lines.slice(head + 1).join(' '));
    const title = truncate(first, TITLE_MAX);
    const snippet = title === first ? rest : `…${Array.from(first).slice(TITLE_MAX - 1).join('')} ${rest}`.trim();
    const article = build(source, title, snippet, `https://t.me/${post}`, date);
    return article ? [article] : [];
  });
  return articles.slice(-PER_SOURCE); // the preview lists oldest first
}

export function rank(articles: Article[], now: number = Date.now()): Article[] {
  return articles
    .map((a) => {
      const ageHours = Math.max(0, now - Date.parse(a.publishedAt)) / 3_600_000;
      const recency = 100 * Math.exp(-ageHours / 12);
      // The bonus fades with age so an old official post cannot stay on top.
      const bonus = a.isOfficial && ageHours < 48 ? OFFICIAL_BONUS : 0;
      return { ...a, score: Math.round((recency + bonus) * 100) / 100 };
    })
    .sort((a, b) => b.score - a.score || b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id));
}

async function fetchSource(source: NewsSource): Promise<Article[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { 'User-Agent': 'ZenaBrief/0.1 (news headline aggregator)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text(); // still covered by the timeout
    const articles = source.type === 'rss' ? parseRss(body, source) : parseTelegram(body, source);
    if (articles.length === 0) throw new Error('No items found');
    return articles;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Timed out');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAll(): Promise<{ articles: Article[]; sourceStatuses: SourceStatus[] }> {
  const results = await Promise.allSettled(SOURCES.map(fetchSource));
  const articles = new Map<string, Article>();
  const sourceStatuses = results.map((result, i): SourceStatus => {
    const { id, name } = SOURCES[i];
    if (result.status === 'rejected') {
      const error = result.reason instanceof Error ? result.reason.message : 'Unknown error';
      return { id, name, ok: false, count: 0, error };
    }
    for (const a of result.value) articles.set(a.id, a);
    return { id, name, ok: true, count: result.value.length };
  });
  return { articles: rank([...articles.values()]), sourceStatuses };
}
