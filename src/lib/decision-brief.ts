import { getOfficialClass } from './source-catalog';
import type { AskCitation, Lang, Story } from './sources';

export type WatchlistFilter = 'all' | 'nbe-banking' | 'ecma-esx' | 'fx-policy';

export interface WatchlistOption {
  id: WatchlistFilter;
  en: string;
  am: string;
  askEn: string;
  askAm: string;
}

export const WATCHLIST_OPTIONS: ReadonlyArray<WatchlistOption> = [
  {
    id: 'all',
    en: 'All',
    am: 'ሁሉም',
    askEn: 'Summarize today’s top Ethiopian business and policy stories.',
    askAm: 'የዛሬ ዋና የኢትዮጵያ ንግድና ፖሊሲ ዜናዎችን አጠቃልል።',
  },
  {
    id: 'nbe-banking',
    en: 'NBE & Banking',
    am: 'NBEና ባንክ',
    askEn: 'What happened with NBE and Ethiopian banking this week?',
    askAm: 'በዚህ ሳምንት ስለ ብሔራዊ ባንክና ባንኮች ምን ተዘገበ?',
  },
  {
    id: 'ecma-esx',
    en: 'ECMA & ESX',
    am: 'ECMAና ESX',
    askEn: 'Any ECMA, ESX, or Ethiopian capital market updates this week?',
    askAm: 'ስለ ECMA፣ ESX እና የካፒታል ገበያ አዲስ መረጃ አለ?',
  },
  {
    id: 'fx-policy',
    en: 'FX & Policy',
    am: 'ምንዛሬና ፖሊሲ',
    askEn: 'What are the latest FX, tax, and directive updates in Ethiopia?',
    askAm: 'ስለ ውጭ ምንዛሬ፣ ታክስ እና መመሪያዎች የቅርብ ጊዜ ዜና ምንድን ነው?',
  },
];

const NBE_BANKING_EN =
  /\b(?:nbe|national bank|central bank|cbe|dbe|commercial bank|development bank|bank|banks|banking|bankers|paid-up capital|minimum capital|capital adequacy|liquidity|credit|loan|loans|interbank|interest rate|deposit|monetary)\b/i;
const NBE_BANKING_AM = /(?:ብሔራዊ ባንክ|ብሄራዊ ባንክ|ንግድ ባንክ|ልማት ባንክ|ባንክ|ባንኮች|ብድር|ወለድ|ገንዘብ ፖሊሲ)/;

const ECMA_ESX_EN =
  /\b(?:ecma|esx|capital market|securities exchange|securities|stock|stocks|share|shares|equity|equities|bond|bonds|eurobond|t-bill|t-bills|treasury bill|ipo|listing|dividend|brokerage|exchange)\b/i;
const ECMA_ESX_AM = /(?:ካፒታል ገበያ|ሰነደ መዋዕለ ንዋይ|አክሲዮን|ቦንድ|ቦርሳ|ኤክስቼንጅ)/;

const FX_POLICY_EN =
  /\b(?:fx|forex|foreign exchange|foreign currency|exchange rate|currency|birr|etb|devaluation|remittance|auction|tax|taxes|customs|excise|vat|directive|directives|proclamation|regulation|regulatory|tariff|surrender|retention|imf|inflation)\b/i;
const FX_POLICY_AM =
  /(?:የውጭ ምንዛሬ|ውጭ ምንዛሬ|ምንዛሬ|የምንዛሬ ተመን|ብር|ዶላር|ግሽበት|ታክስ|ግብር|ጉምሩክ|መመሪያ|አዋጅ|ደንብ|ኤክሳይዝ)/;

function storySearchHaystack(story: Story): string {
  const parts: string[] = [];
  if (story.regulators?.length) parts.push(...story.regulators);
  if (story.summary?.en) parts.push(story.summary.en);
  if (story.summary?.am) parts.push(story.summary.am);
  for (const a of story.articles) {
    parts.push(a.title, a.snippet, a.sourceName, a.sourceId);
    if (a.badge) parts.push(a.badge);
    if (a.regulator) parts.push(a.regulator);
    if (a.entities?.length) parts.push(...a.entities);
  }
  return parts.join(' ');
}

export function matchesWatchlist(story: Story, filter: WatchlistFilter): boolean {
  if (filter === 'all') return true;
  const hay = storySearchHaystack(story);

  if (filter === 'nbe-banking') {
    if (story.regulators?.includes('NBE')) return true;
    if (story.articles.some((a) => a.sourceId === 'nbe' || a.regulator === 'NBE')) return true;
    return NBE_BANKING_EN.test(hay) || NBE_BANKING_AM.test(hay);
  }

  if (filter === 'ecma-esx') {
    if (story.regulators?.includes('ECMA') || story.regulators?.includes('ESX')) return true;
    if (
      story.articles.some(
        (a) =>
          a.sourceId === 'ecma' ||
          a.sourceId === 'esx' ||
          a.regulator === 'ECMA' ||
          a.regulator === 'ESX',
      )
    ) {
      return true;
    }
    return ECMA_ESX_EN.test(hay) || ECMA_ESX_AM.test(hay);
  }

  // fx-policy
  if (story.regulators?.length) return true;
  if (story.articles.some((a) => getOfficialClass(a.sourceId) === 'primary_regulator')) return true;
  return FX_POLICY_EN.test(hay) || FX_POLICY_AM.test(hay);
}

export function getWatchlistOption(filter: WatchlistFilter): WatchlistOption {
  return WATCHLIST_OPTIONS.find((o) => o.id === filter) ?? WATCHLIST_OPTIONS[0];
}

export interface ParsedDecisionBrief {
  keyTakeaway: string | null;
  whoIsAffected: string | null;
  plain: string;
}

const KEY_TAKEAWAY_RE = /(?:^|\n)\s*(?:\*{1,2})?(?:Key Takeaway|ዋና ነጥብ)(?:\*{1,2})?\s*[:：\u1361]\s*/i;
const WHO_AFFECTED_RE = /(?:^|\n)\s*(?:\*{1,2})?(?:Who Is Affected|የሚነካቸው|ተጎጂዎች\/ተጠቃሚዎች)(?:\*{1,2})?\s*[:：\u1361]\s*/i;

/**
 * Splits a structured Ask AI Decision Brief into Key Takeaway + Who Is Affected.
 * Falls back cleanly to `plain` when the model or guardrail returns plain prose.
 */
export function parseDecisionBrief(answer: string): ParsedDecisionBrief {
  const clean = (answer || '').trim();
  if (!clean) return { keyTakeaway: null, whoIsAffected: null, plain: '' };

  const ktMatch = KEY_TAKEAWAY_RE.exec(clean);
  const waMatch = WHO_AFFECTED_RE.exec(clean);

  if (!ktMatch && !waMatch) {
    return { keyTakeaway: null, whoIsAffected: null, plain: clean };
  }

  let keyTakeaway: string | null = null;
  let whoIsAffected: string | null = null;

  if (ktMatch && waMatch) {
    if (ktMatch.index < waMatch.index) {
      keyTakeaway = clean.slice(ktMatch.index + ktMatch[0].length, waMatch.index).trim();
      whoIsAffected = clean.slice(waMatch.index + waMatch[0].length).replace(/^\s*[-•*]\s*/, '').trim();
    } else {
      whoIsAffected = clean.slice(waMatch.index + waMatch[0].length, ktMatch.index).replace(/^\s*[-•*]\s*/, '').trim();
      keyTakeaway = clean.slice(ktMatch.index + ktMatch[0].length).trim();
    }
  } else if (ktMatch) {
    keyTakeaway = clean.slice(ktMatch.index + ktMatch[0].length).trim();
  } else if (waMatch) {
    whoIsAffected = clean.slice(waMatch.index + waMatch[0].length).replace(/^\s*[-•*]\s*/, '').trim();
  }

  return {
    keyTakeaway: keyTakeaway || null,
    whoIsAffected: whoIsAffected || null,
    plain: clean,
  };
}

/**
 * Formats an executive Decision Brief for clipboard sharing (WhatsApp / Telegram / Slack)
 * with numbered source titles, verified URLs, and `@ZenaBriefBot` attribution.
 */
export function formatDecisionBriefCopy(
  question: string,
  answer: string,
  citations: ReadonlyArray<Pick<AskCitation, 'sourceName' | 'title' | 'url'>>,
  ui: Lang = 'en',
  disclaimer?: string,
): string {
  const cleanQ = question.trim();
  const parsed = parseDecisionBrief(answer);
  const lines: string[] = [];

  if (cleanQ) {
    lines.push(ui === 'am' ? `ጥያቄ፡ ${cleanQ}` : `Q: ${cleanQ}`);
    lines.push('');
  }

  if (parsed.keyTakeaway || parsed.whoIsAffected) {
    if (parsed.keyTakeaway) {
      lines.push(ui === 'am' ? `ዋና ነጥብ፡ ${parsed.keyTakeaway}` : `Key Takeaway: ${parsed.keyTakeaway}`);
    }
    if (parsed.whoIsAffected) {
      lines.push(ui === 'am' ? `የሚነካቸው፡ ${parsed.whoIsAffected}` : `Who Is Affected: ${parsed.whoIsAffected}`);
    }
  } else if (parsed.plain) {
    lines.push(parsed.plain);
  }

  if (citations.length > 0) {
    lines.push('');
    lines.push(ui === 'am' ? 'ምንጮች፡' : 'Sources:');
    citations.forEach((c, i) => {
      lines.push(`[${i + 1}] ${c.title} (${c.sourceName})`);
      lines.push(`    ${c.url}`);
    });
  }

  if (disclaimer && disclaimer.trim()) {
    lines.push('');
    lines.push(disclaimer.trim());
  }

  lines.push('');
  lines.push('— Verified brief via @ZenaBriefBot');
  return lines.join('\n');
}
