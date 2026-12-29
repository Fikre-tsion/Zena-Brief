import { getOfficialClass, getPublisherGroup } from './source-catalog';
import { normalizeUrl } from './fetcher';
import { cleanExcerptTail, smartTruncate } from './format';
import type { RetrievalResult } from './ml/retrieval';
import type { Article, AskCitation, AskResponse, Lang } from './sources';

export const MAX_CONTEXT_ARTICLES = 85;
export const MAX_CITATIONS = 5;
export const MAX_ANSWER_LEN = 1100;

/**
 * Ethiopian financial, macro, and regulatory allowlist (case-insensitive boundary checks).
 * Queries matching these terms bypass premature local abstention so Ask AI searches
 * live feeds + verified regulatory reference docs. Off-topic queries (e.g. NBA/recipes)
 * remain refused locally in ~3 ms.
 */
export const ETHIOPIA_FIN_ALLOWLIST: readonly string[] = [
  'nbe', 'national bank', 'fx', 'forex', 'foreign exchange', 'birr', 'etb', 'usd',
  'exchange rate', 'ecma', 'capital market', 'esx', 'securities exchange', 'stock',
  'directive', 'fxd', 'sbb', 'repatriation', 'letter of credit', 'lc', 'cbe', 'dbe',
  'bank', 'banks', 'banking', 'capital', 'inflation', 'tax', 'customs', 'tariff',
  'export', 'exporter', 'exporters', 'import', 'importer', 'importers', 'chapa',
];

export function matchesEthiopiaFinAllowlist(question: string): boolean {
  const lower = question.toLowerCase();
  for (const term of ETHIOPIA_FIN_ALLOWLIST) {
    if (term.includes(' ')) {
      if (lower.includes(term)) return true;
      continue;
    }
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'iu');
    if (re.test(lower)) return true;
  }
  return false;
}

export const NOT_COVERED: Record<Lang, string> = {
  en: 'Not covered in recent collected stories.',
  am: 'በቅርብ ጊዜ በተሰበሰቡ ዜናዎች ውስጥ አልተሸፈነም።',
};

const STOPWORDS = new Set([
  // English (expanded to block false positives on unrelated questions)
  'in', 'to', 'on', 'is', 'it', 'at', 'us', 'do', 'of', 'by', 'as', 'or', 'an', 'we',
  'he', 'so', 'no', 'if', 'go', 'be', 'me', 'my', 'up', 'am', 'pm',
  'the', 'and', 'who', 'won', 'nba', 'are', 'was', 'for', 'how', 'why', 'did', 'has',
  'have', 'any', 'can', 'not', 'but', 'all', 'you', 'our', 'out', 'his', 'her', 'its',
  'had', 'get', 'got', 'new', 'now', 'old', 'see', 'way', 'may', 'too', 'use', 'yet',
  'were', 'been', 'will', 'would', 'could', 'should', 'what', 'when', 'where', 'which',
  'that', 'this', 'these', 'those', 'with', 'from', 'into', 'about', 'after', 'before',
  'over', 'under', 'more', 'most', 'some', 'such', 'than', 'then', 'them', 'they',
  'their', 'there', 'very', 'just', 'also', 'only', 'said', 'says', 'tell', 'does',
  'news', 'story', 'stories', 'recent', 'latest', 'today', 'yesterday', 'happen',
  'happened', 'ethiopia', 'ethiopian', 'give', 'explain', 'update', 'updates',
  // Amharic common function words
  'ምን', 'ማን', 'መቼ', 'የት', 'ለምን', 'እንዴት', 'ነው', 'ናቸው', 'ነበር', 'ነበሩ', 'አለ',
  'አሉ', 'የለም', 'ላይ', 'ውስጥ', 'ጋር', 'ስለ', 'እና', 'ወይም', 'ግን', 'ያለ', 'ይህ', 'ያ',
  'እነዚህ', 'ሁሉ', 'በቅርብ', 'ዛሬ', 'ትናንት', 'ዜና', 'ዜናዎች', 'ኢትዮጵያ', 'የኢትዮጵያ',
  'ንገረኝ', 'አስረዳኝ', 'ሆነ', 'ሆኗል', 'ተባለ',
]);

const STRONG_ACRONYMS = new Set([
  'nbe', 'esx', 'ecma', 'imf', 'gerd', 'etb', 'cbe', 'igad', 'telebirr', 'safaricom',
]);

const ETHIOPIC_RE = /[\u1200-\u139F]/;
const YEAR_RE = /^(19|20)\d{2}$/;

const CROSS_SCRIPT_ALIASES: Array<readonly string[]> = [
  ['bank', 'banking', 'bankers', 'loan', 'credit', 'ባንክ', 'ብድር', 'ወለድ'],
  ['nbe', 'national bank', 'ብሔራዊ ባንክ', 'መመሪያ', 'directive', 'directives'],
  ['fx', 'forex', 'birr', 'currency', 'exchange rate', 'auction', 'ምንዛሬ', 'ብር', 'ውጭ ምንዛሬ'],
  ['esx', 'ecma', 'stock', 'exchange', 'capital market', 'bond', 'eurobond', 'ቦንድ', 'አክሲዮን'],
  ['inflation', 'price', 'fuel', 'ነዳጅ', 'ዋጋ', 'ግሽበት'],
  ['telebirr', 'chapa', 'fintech', 'telecom', 'safaricom', 'ethio telecom', 'ቴሌብር', 'ቴሌኮም'],
  ['startup', 'business', 'investment', 'investor', 'trade', 'ንግድ', 'ኢንቨስትመንት', 'ቴክኖሎጂ'],
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function truncateUnicode(text: string, max: number): string {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  const chars = Array.from(cleaned);
  if (chars.length <= max) return cleaned;
  // Preserve multi-line bullet lists by dropping trailing overflow lines before falling back to word-safe trim.
  const lines = cleaned.split('\n');
  if (lines.length > 1) {
    const kept: string[] = [];
    let len = 0;
    for (const line of lines) {
      const next = len + Array.from(line).length + (kept.length > 0 ? 1 : 0);
      if (kept.length > 0 && next > max) break;
      kept.push(line);
      len = next;
    }
    if (kept.length > 0 && len <= max) return kept.join('\n');
  }
  return smartTruncate(cleaned, max);
}

export function stripRawUrls(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/[^\S\n]+([.,;:!?])/g, '$1')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function toCitation(article: Article): AskCitation | null {
  const url = normalizeUrl(article.url);
  if (!url) return null;
  return {
    id: article.id,
    title: article.title,
    sourceName: article.sourceName,
    url,
    publishedAt: article.publishedAt,
    lang: article.lang,
    isOfficial: article.isOfficial,
    ...(article.badge ? { badge: article.badge } : {}),
  };
}

export function extractSearchTerms(question: string): string[] {
  const tokens = question
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter(Boolean);

  const unique = new Set<string>();
  for (const token of tokens) {
    if (STOPWORDS.has(token)) continue;
    const isEthiopic = ETHIOPIC_RE.test(token);
    const charLen = Array.from(token).length;
    if (isEthiopic && charLen < 3) continue;
    if (!isEthiopic && charLen < 2) continue;
    unique.add(token);
  }
  return [...unique];
}

export function expandQueryTerms(question: string): string[] {
  const base = extractSearchTerms(question);
  const lowerQ = question.toLowerCase();
  const expanded = new Set(base);
  for (const group of CROSS_SCRIPT_ALIASES) {
    if (group.some((alias) => lowerQ.includes(alias))) {
      for (const alias of group) expanded.add(alias);
    }
  }
  return [...expanded];
}

export function buildCorpus(
  latestArticles: Article[],
  historyArticles: Article[],
  question: string,
): Article[] {
  const byId = new Map<string, Article>();
  for (const a of [...latestArticles, ...historyArticles]) {
    const cleanUrl = normalizeUrl(a.url);
    if (!cleanUrl || !a.id || !a.title) continue;
    byId.set(a.id, cleanUrl === a.url ? a : { ...a, url: cleanUrl });
  }
  const all = [...byId.values()].sort(
    (a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id),
  );
  if (all.length <= MAX_CONTEXT_ARTICLES) return all;

  const queryTerms = expandQueryTerms(question);
  const scored = all.map((article, idx) => {
    const hay = `${article.title} ${article.snippet} ${article.sourceName} ${(article.entities ?? []).join(' ')} ${(article.badge ?? '')}`.toLowerCase();
    let relevance = 0;
    for (const term of queryTerms) {
      if (hay.includes(term)) relevance += 15;
    }
    const officialBoost = getOfficialClass(article.sourceId) === 'primary_regulator' ? 6 : 0;
    const recencyBoost = Math.max(0, 8 - idx * 0.12);
    return { article, score: relevance + officialBoost + recencyBoost };
  });

  return scored
    .sort((a, b) => b.score - a.score || b.article.publishedAt.localeCompare(a.article.publishedAt))
    .slice(0, MAX_CONTEXT_ARTICLES)
    .map((x) => x.article)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id));
}

export interface RawAskOutput {
  covered: boolean;
  answer: string;
  citedIds: number[];
}

export function validateAskOutput(raw: unknown): RawAskOutput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.covered !== 'boolean') return null;
  const answer = typeof obj.answer === 'string' ? obj.answer.trim() : '';
  const citedIds = Array.isArray(obj.citedIds)
    ? obj.citedIds.filter((id): id is number => typeof id === 'number' && Number.isInteger(id))
    : [];
  return { covered: obj.covered, answer, citedIds };
}

export function finalizeGroundedAnswer(
  output: RawAskOutput,
  corpus: Article[],
  lang: Lang,
): { covered: boolean; answer: string; citations: AskCitation[] } {
  if (!output.covered) {
    return { covered: false, answer: NOT_COVERED[lang], citations: [] };
  }

  const indexToFinalPos = new Map<number, number>();
  const rawPosToFinalPos = new Map<number, number | null>();
  const citations: AskCitation[] = [];

  output.citedIds.forEach((articleIdx, arrIdx) => {
    const rawPos = arrIdx + 1;
    if (articleIdx < 0 || articleIdx >= corpus.length) {
      rawPosToFinalPos.set(rawPos, null);
      return;
    }
    const existingPos = indexToFinalPos.get(articleIdx);
    if (existingPos !== undefined) {
      rawPosToFinalPos.set(rawPos, existingPos);
      return;
    }
    if (citations.length >= MAX_CITATIONS) {
      rawPosToFinalPos.set(rawPos, null);
      return;
    }
    const citation = toCitation(corpus[articleIdx]);
    if (!citation) {
      rawPosToFinalPos.set(rawPos, null);
      return;
    }
    citations.push(citation);
    const finalPos = citations.length;
    indexToFinalPos.set(articleIdx, finalPos);
    rawPosToFinalPos.set(rawPos, finalPos);
  });

  if (citations.length === 0) {
    return { covered: false, answer: NOT_COVERED[lang], citations: [] };
  }

  // Expand single or comma-separated bracket tags (e.g. [2], [2, 7]) to valid remapped chips.
  const remapped = output.answer
    .replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_match, group: string) => {
      const seenLocal = new Set<number>();
      const chips: string[] = [];
      for (const part of group.split(',')) {
        const rawPos = Number.parseInt(part.trim(), 10);
        const mapped = rawPosToFinalPos.get(rawPos);
        if (mapped && !seenLocal.has(mapped)) {
          seenLocal.add(mapped);
          chips.push(`[${mapped}]`);
        }
      }
      return chips.join(' ');
    })
    .replace(/,\s*\./g, '.')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s*,+/g, ',')
    .replace(/(\[\d+\])\s+([.,;:!?])/g, '$2 $1');

  let cleaned = truncateUnicode(stripRawUrls(remapped), MAX_ANSWER_LEN);
  if (!cleaned) {
    return { covered: false, answer: NOT_COVERED[lang], citations: [] };
  }
  if (!/\[\d+\]/.test(cleaned)) {
    const tags = citations.map((_, i) => `[${i + 1}]`).join(' ');
    cleaned = truncateUnicode(`${cleaned} ${tags}`, MAX_ANSWER_LEN);
  }

  return { covered: true, answer: cleaned, citations };
}

function stripInternalMeta(raw: string): string {
  return raw
    .replace(/^\s*\[(?:ACTIVE|DRAFT|PROPOSED|AMENDED|REPEALED)\b(?:[^[\]]|\[[^[\]]*\])*\]\s*/iu, '')
    .replace(/\s*\[exact\s+sub-articles[^\]]*\]/giu, '')
    .replace(/\s*\(pending\s+full\s+PDF[^)]*\)/giu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSentence(raw: string, lang: Lang): string {
  const cleaned = cleanExcerptTail(stripInternalMeta(raw))
    .replace(/^\s*(?:breaking|urgent|update|news|alert|ሰበር(?:\s*ዜና)?)\s*[:\-|•·]*\s*/iu, '')
    .replace(/\s+/g, ' ')
    .replace(/^[•\-–—:\s]+/, '')
    .replace(/[;,\s]+$/, '')
    .trim();
  if (!cleaned) return '';
  if (/[.!?።…]$/.test(cleaned)) return cleaned;
  return lang === 'am' && ETHIOPIC_RE.test(cleaned) ? `${cleaned}።` : `${cleaned}.`;
}

function snippetAddsValue(title: string, snippet: string): boolean {
  const s = snippet.trim();
  if (s.length < 24) return false;
  const tNorm = title.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').trim();
  const sNorm = s.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').trim();
  if (!sNorm || sNorm === tNorm || tNorm.includes(sNorm) || sNorm.startsWith(tNorm)) {
    const remainder = sNorm.replace(tNorm, '').trim();
    return remainder.length >= 24;
  }
  const tWords = new Set(tNorm.split(/\s+/).filter((w) => w.length >= 3));
  const sWords = sNorm.split(/\s+/).filter((w) => w.length >= 3);
  if (sWords.length === 0) return false;
  let novel = 0;
  for (const w of sWords) {
    if (!tWords.has(w)) novel += 1;
  }
  return novel >= 4;
}

export interface BroadBriefIntent {
  windowHours: number;
  labelEn: string;
  labelAm: string;
}

const OFF_TOPIC_RE =
  /\b(nba|nfl|nhl|mlb|ufc|nba finals|premier league|champions league|la liga|serie a|arsenal|chelsea|liverpool|barcelona|real madrid|messi|ronaldo|recipe|pasta|pizza|cake|cook|cooking|baking|calories|taylor swift|drake|beyonce|movie|netflix|anime|lyrics|horoscope|zodiac|astrology|minecraft|fortnite|weather in paris|weather in london|weather in tokyo)\b/iu;

const BROAD_EN_ACTION_RE =
  /\b(what happened|what['’]s happening|what is happening|whats new|what['’]s new|top stories|biggest news|biggest stories|latest news|main news|key updates|top news|headlines|brief me|summarize|summary|catch me up|roundup|recap|highlights|update me|tell me the news|any news)\b/iu;

const BROAD_EN_SCOPE_RE =
  /\b(today|yesterday|this week|past week|last week|last\s*7\s*days?|past\s*7\s*days?|7\s*days?|week|ethiopia|ethiopian|addis|addis ababa|horn|recent|morning|evening|news|stories|updates|headlines)\b/iu;

const BROAD_AM_ACTION_RE =
  /(ምን\s*ተፈጠረ|ምን\s*ተሰማ|ምን\s*አዲስ|ዋና\s*ዋና|አጠቃልል|ማጠቃለያ|ዜናዎች|ዜና)/u;

const BROAD_AM_SCOPE_RE =
  /(ዛሬ|ትናንት|በዚህ\s*ሳምንት|የሳምንቱ|7\s*ቀን|7\s*ቀናት|ሰባት\s*ቀን|ያለፉት|በኢትዮጵያ|ኢትዮጵያ|አዲስ\s*አበባ|አዲስ)/u;

/**
 * Detects genuine bilingual newsroom roundup / 7-day digest questions
 * (e.g. "What happened in Ethiopia today?", "Top stories from the last 7 days",
 * "የሳምንቱ ዋና ዋና ዜናዎች") that fail token-overlap retrieval because nearly every
 * word is a stopword/time word. Never fires on sports/recipes/entertainment queries.
 */
export function detectBroadBriefIntent(question: string): BroadBriefIntent | null {
  const q = question.replace(/\s+/g, ' ').trim();
  if (!q || OFF_TOPIC_RE.test(q)) return null;

  const isEnBroad = BROAD_EN_ACTION_RE.test(q) && BROAD_EN_SCOPE_RE.test(q);
  const isAmBroad = BROAD_AM_ACTION_RE.test(q) && BROAD_AM_SCOPE_RE.test(q);
  if (!isEnBroad && !isAmBroad) return null;

  // Keep topic-specific queries on normal semantic/BM25F retrieval when they ask about a narrow entity.
  const hasNarrowEntity =
    /\b(dashen|cbe|awash|zemen|boa|telebirr|safaricom|airlines|tigray|amhara|oromia|fxd|sbb|ecma|esx|nbe|cuba|nigeria|iran|ukraine|gaza|china|inflation|startup|startups|tech|ai)\b/iu.test(q) ||
    /(ዳሸን|ንግድ\s*ባንክ|አዋሽ|ቴሌብር|ሳፋሪኮም|ኢትዮጵያ\s*አየር|ትግራይ|አማራ|ኦሮሚያ|ብሔራዊ\s*ባንክ|ግሽበት|ቴክኖሎጂ)/u.test(q);
  if (hasNarrowEntity) return null;

  if (/\b(today|morning|tonight|latest)\b/iu.test(q) || /ዛሬ/u.test(q)) {
    return { windowHours: 36, labelEn: 'today', labelAm: 'የዛሬ' };
  }
  if (/\b(yesterday)\b/iu.test(q) || /ትናንት/u.test(q)) {
    return { windowHours: 60, labelEn: 'the last 48 hours', labelAm: 'ያለፉት 48 ሰዓታት' };
  }
  if (/\b(7\s*days?|past week|this week|last week|week)\b/iu.test(q) || /(7\s*ቀን|7\s*ቀናት|ሰባት\s*ቀን|ሳምንት|የሳምንቱ|ያለፉት)/u.test(q)) {
    return { windowHours: 168, labelEn: 'the last 7 days', labelAm: 'ያለፉት 7 ቀናት' };
  }
  return { windowHours: 168, labelEn: 'the last 7 days', labelAm: 'ያለፉት 7 ቀናት' };
}

/**
 * Selects up to `limit` diverse real newsroom stories within `windowHours`
 * (excluding static regulatory reference stubs), balanced by publisherGroup.
 */
export function selectTopRecentStories(
  articles: readonly Article[],
  windowHours: number = 168,
  limit: number = MAX_CONTEXT_ARTICLES,
  nowMs: number = Date.now(),
): Article[] {
  const cutoff = nowMs - Math.max(1, windowHours) * 3_600_000;
  const fresh = articles.filter((a) => {
    if (!normalizeUrl(a.url)) return false;
    if (a.id.startsWith('reg-ref:') || a.sourceId.startsWith('reg-')) return false;
    const ts = Date.parse(a.publishedAt);
    return Number.isFinite(ts) && ts >= cutoff;
  });

  const pool = fresh.length >= 3 ? fresh : articles.filter((a) => Boolean(normalizeUrl(a.url)) && !a.id.startsWith('reg-ref:'));
  const scored = [...pool].sort((a, b) => {
    const aReg = getOfficialClass(a.sourceId) === 'primary_regulator' ? 18 : 0;
    const bReg = getOfficialClass(b.sourceId) === 'primary_regulator' ? 18 : 0;
    const aScore = (a.score ?? 0) + aReg;
    const bScore = (b.score ?? 0) + bReg;
    return bScore - aScore || b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id);
  });

  const picked: Article[] = [];
  const pickedIds = new Set<string>();
  const perPublisher = new Map<string, number>();

  // Pass 1: maximize unique publisher diversity first.
  for (const a of scored) {
    if (picked.length >= limit) break;
    const grp = getPublisherGroup(a.sourceId);
    if ((perPublisher.get(grp) ?? 0) >= 1) continue;
    picked.push(a);
    pickedIds.add(a.id);
    perPublisher.set(grp, 1);
  }
  // Pass 2: fill remaining budget cleanly (max 3 per publisher).
  for (const a of scored) {
    if (picked.length >= limit) break;
    if (pickedIds.has(a.id)) continue;
    const grp = getPublisherGroup(a.sourceId);
    const cnt = perPublisher.get(grp) ?? 0;
    if (cnt >= 3) continue;
    picked.push(a);
    pickedIds.add(a.id);
    perPublisher.set(grp, cnt + 1);
  }
  return picked;
}

function formatJournalistFallback(
  articles: readonly Article[],
  lang: Lang,
  windowLabel?: string,
): string {
  const selected = articles.slice(0, 3);
  const perBulletDetailBudget = selected.length >= 3 ? 190 : 260;
  const entries = selected.map((article, idx) => {
    const title = normalizeSentence(smartTruncate(stripInternalMeta(article.title), 120), lang);
    const cleanedRaw = stripInternalMeta(article.snippet || '');
    const boundedDetail = smartTruncate(cleanExcerptTail(cleanedRaw), perBulletDetailBudget);
    const detail = snippetAddsValue(article.title, boundedDetail)
      ? normalizeSentence(boundedDetail, lang)
      : '';
    const line = detail ? `${title} ${detail}` : title;
    return `${line} [${idx + 1}]`;
  });

  if (entries.length === 1) {
    return truncateUnicode(stripRawUrls(entries[0]), MAX_ANSWER_LEN);
  }

  const lead = windowLabel
    ? lang === 'am'
      ? `${windowLabel} ዋና ዋና ዜናዎች፡`
      : `Here are the top stories from ${windowLabel}:`
    : lang === 'am'
      ? 'ከቅርብ ጊዜ ዘገባዎች ዋና ዋና ነጥቦች፡'
      : 'Here are the key updates from your latest feed:';
  const bullets = entries.map((e) => `• ${e}`).join('\n');
  return truncateUnicode(stripRawUrls(`${lead}\n${bullets}`), MAX_ANSWER_LEN);
}

export function fallbackAnswer(question: string, corpus: Article[], lang: Lang): AskResponse {
  const terms = extractSearchTerms(question);
  if (terms.length === 0 || corpus.length === 0) {
    return {
      answer: NOT_COVERED[lang],
      covered: false,
      citations: [],
      mode: 'fallback',
      corpusCount: corpus.length,
    };
  }

  const matchers = terms.map((term) => {
    const isEthiopic = ETHIOPIC_RE.test(term);
    const isYear = YEAR_RE.test(term);
    const isStrongAcronym = STRONG_ACRONYMS.has(term);
    const regex = isEthiopic
      ? null
      : new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(term)}([^\\p{L}\\p{N}]|$)`, 'iu');
    return { term, isEthiopic, isYear, isStrongAcronym, regex };
  });

  const scored: Array<{ article: Article; hits: number; rankScore: number }> = [];

  for (const article of corpus) {
    const haystack = `${article.title} ${article.snippet}`;
    let hits = 0;
    let nonYearHits = 0;
    let matchedAcronym = false;

    for (const m of matchers) {
      const matched = m.isEthiopic
        ? haystack.includes(m.term)
        : (m.regex as RegExp).test(haystack);
      if (matched) {
        hits += 1;
        if (!m.isYear) nonYearHits += 1;
        if (m.isStrongAcronym) matchedAcronym = true;
      }
    }

    const relevant =
      terms.length >= 2
        ? (hits >= 2 && nonYearHits >= 1) || matchedAcronym
        : hits >= 1 && nonYearHits >= 1;

    if (relevant) {
      scored.push({
        article,
        hits,
        rankScore:
          hits * 2 +
          (matchedAcronym ? 1 : 0) +
          (getOfficialClass(article.sourceId) === 'primary_regulator' ? 0.5 : 0),
      });
    }
  }

  scored.sort(
    (a, b) =>
      b.rankScore - a.rankScore ||
      b.article.publishedAt.localeCompare(a.article.publishedAt) ||
      a.article.id.localeCompare(b.article.id),
  );

  const selectedArticles = scored
    .slice(0, 3)
    .map((s) => s.article)
    .filter((a) => toCitation(a) !== null);
  const citations = selectedArticles
    .map((a) => toCitation(a))
    .filter((c): c is AskCitation => c !== null);

  if (citations.length === 0) {
    return {
      answer: NOT_COVERED[lang],
      covered: false,
      citations: [],
      mode: 'fallback',
      corpusCount: corpus.length,
    };
  }

  const answer = formatJournalistFallback(selectedArticles, lang);

  return {
    answer,
    covered: true,
    citations,
    mode: 'fallback',
    corpusCount: corpus.length,
  };
}

/** Formats a grounded fallback answer straight from the MMR-diversified hybrid retrieval result. */
export function fallbackFromRetrieval(
  retrieval: RetrievalResult,
  lang: Lang,
  windowLabel?: string,
): AskResponse {
  if (retrieval.abstain || retrieval.articles.length === 0) {
    return {
      answer: NOT_COVERED[lang],
      covered: false,
      citations: [],
      mode: 'fallback',
      corpusCount: retrieval.candidatesScored,
      retrieval: retrieval.meta,
    };
  }

  const selectedArticles = retrieval.articles
    .slice(0, 3)
    .filter((a) => toCitation(a) !== null);
  const citations = selectedArticles
    .map((a) => toCitation(a))
    .filter((c): c is AskCitation => c !== null);

  if (citations.length === 0) {
    return {
      answer: NOT_COVERED[lang],
      covered: false,
      citations: [],
      mode: 'fallback',
      corpusCount: retrieval.candidatesScored,
      retrieval: { ...retrieval.meta, abstainedLocally: true },
    };
  }

  const answer = formatJournalistFallback(selectedArticles, lang, windowLabel);

  return {
    answer,
    covered: true,
    citations,
    mode: 'fallback',
    corpusCount: retrieval.candidatesScored,
    retrieval: retrieval.meta,
  };
}
