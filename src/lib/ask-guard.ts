import { getOfficialClass } from './source-catalog';
import { normalizeUrl } from './fetcher';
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
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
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
    .replace(/,\s*,+/g, ',');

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

  const citations = scored
    .slice(0, 3)
    .map((s) => toCitation(s.article))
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

  const parts = citations.map((c, idx) => `${c.sourceName}: ${c.title} [${idx + 1}]`);
  const lead =
    lang === 'am'
      ? 'ተዛማጅ ርዕሶች በቅርብ ጊዜ ከተሰበሰቡ ዜናዎች፡ '
      : 'Related coverage in recent collected stories: ';
  const answer = truncateUnicode(stripRawUrls(`${lead}${parts.join('; ')}.`), MAX_ANSWER_LEN);

  return {
    answer,
    covered: true,
    citations,
    mode: 'fallback',
    corpusCount: corpus.length,
  };
}

/** Formats a grounded fallback answer straight from the MMR-diversified hybrid retrieval result. */
export function fallbackFromRetrieval(retrieval: RetrievalResult, lang: Lang): AskResponse {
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

  const citations = retrieval.articles
    .slice(0, 3)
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

  const parts = citations.map((c, idx) => `${c.sourceName}: ${c.title} [${idx + 1}]`);
  const lead =
    lang === 'am'
      ? 'ተዛማጅ ርዕሶች በቅርብ ጊዜ ከተሰበሰቡ ዜናዎች፡ '
      : 'Related coverage in recent collected stories: ';
  const answer = truncateUnicode(stripRawUrls(`${lead}${parts.join('; ')}.`), MAX_ANSWER_LEN);

  return {
    answer,
    covered: true,
    citations,
    mode: 'fallback',
    corpusCount: retrieval.candidatesScored,
    retrieval: retrieval.meta,
  };
}
