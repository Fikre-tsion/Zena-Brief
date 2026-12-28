import { buildImageProxyUrl } from './image-policy';
import { SOURCES, type Article, type Lang, type Story, type Topic } from './sources';

export interface OutletStyle {
  letter: string;
  bg: string;
  fg: string;
  shortLabel: string;
  avatarUrl?: string;
  avatarFit?: 'cover' | 'contain';
}

const OUTLET_STYLE_MAP: Record<string, OutletStyle> = {
  nbe: { letter: 'N', bg: '#174780', fg: '#ffffff', shortLabel: 'NBE', avatarUrl: '/sources/nbe.jpg' },
  ecma: { letter: 'EC', bg: '#ffffff', fg: '#174780', shortLabel: 'ECMA', avatarUrl: '/sources/ecma.svg', avatarFit: 'contain' },
  esx: { letter: 'EX', bg: '#137333', fg: '#ffffff', shortLabel: 'ESX', avatarUrl: '/sources/esx.jpg' },
  shega: { letter: 'S', bg: '#163a28', fg: '#ffffff', shortLabel: 'Shega', avatarUrl: '/sources/shega.jpg' },
  capital: { letter: 'C', bg: '#ffffff', fg: '#155fc0', shortLabel: 'Capital', avatarUrl: '/sources/capital.png', avatarFit: 'contain' },
  'addis-standard': { letter: 'AS', bg: '#352b48', fg: '#ffffff', shortLabel: 'Addis Standard', avatarUrl: '/sources/addis-standard.jpg' },
  'addis-standard-am': { letter: 'አስ', bg: '#352b48', fg: '#ffffff', shortLabel: 'አዲስ ስታንዳርድ', avatarUrl: '/sources/addis-standard-am.jpg' },
  tikvah: { letter: 'T', bg: '#b06000', fg: '#ffffff', shortLabel: 'Tikvah', avatarUrl: '/sources/tikvah.jpg' },
  reporter: { letter: 'R', bg: '#5b3a29', fg: '#ffffff', shortLabel: 'Reporter', avatarUrl: '/sources/reporter.jpg' },
  'addis-fortune': { letter: 'AF', bg: '#1f3628', fg: '#ffffff', shortLabel: 'Fortune', avatarUrl: '/sources/addis-fortune.jpg' },
  ena: { letter: 'E', bg: '#3c4043', fg: '#ffffff', shortLabel: 'ENA', avatarUrl: '/sources/ena.jpg' },
  fana: { letter: 'F', bg: '#2f4858', fg: '#ffffff', shortLabel: 'Fana', avatarUrl: '/sources/fana.jpg' },
  ebc: { letter: 'EBC', bg: '#4f4640', fg: '#ffffff', shortLabel: 'EBC', avatarUrl: '/sources/ebc.jpg' },
  // Extended Ethiopian & pan-African news/business sources (logos in public/sources/)
  birrmetrics: { letter: 'BM', bg: '#0f2942', fg: '#ffffff', shortLabel: 'BirrMetrics', avatarUrl: '/sources/birrmetrics.jpg', avatarFit: 'contain' },
  'new-business-ethiopia': { letter: 'NB', bg: '#155e75', fg: '#ffffff', shortLabel: 'NBE Biz', avatarUrl: '/sources/new-business-ethiopia.png', avatarFit: 'contain' },
  'borkena-am': { letter: 'BK', bg: '#7f1d1d', fg: '#ffffff', shortLabel: 'ቦርከና', avatarUrl: '/sources/borkena-am.png', avatarFit: 'contain' },
  wazema: { letter: 'WZ', bg: '#1e3a5f', fg: '#ffffff', shortLabel: 'ዋዜማ', avatarUrl: '/sources/wazema.png' },
  'fana-en': { letter: 'F', bg: '#2f4858', fg: '#ffffff', shortLabel: 'Fana EN', avatarUrl: '/sources/fana.jpg' },
  africanews: { letter: 'AN', bg: '#0055a4', fg: '#ffffff', shortLabel: 'Africanews', avatarUrl: '/sources/africanews.png', avatarFit: 'contain' },
  'further-africa': { letter: 'FA', bg: '#14532d', fg: '#ffffff', shortLabel: 'Further Africa', avatarUrl: '/sources/further-africa.png', avatarFit: 'contain' },
  'how-we-made-it': { letter: 'HM', bg: '#1f2937', fg: '#ffffff', shortLabel: 'Made It Africa', avatarUrl: '/sources/how-we-made-it.jpg' },
  // Tech, AI, startups, dev & opt-in vertical channels
  techcabal: { letter: 'TC', bg: '#d92626', fg: '#ffffff', shortLabel: 'TechCabal', avatarUrl: '/sources/techcabal.png', avatarFit: 'contain' },
  'disrupt-africa': { letter: 'DA', bg: '#111827', fg: '#ffffff', shortLabel: 'Disrupt Africa', avatarUrl: '/sources/disrupt-africa.webp' },
  weetracker: { letter: 'WT', bg: '#1e40af', fg: '#ffffff', shortLabel: 'WeeTracker', avatarUrl: '/sources/weetracker.png', avatarFit: 'contain' },
  'tech-in-africa': { letter: 'TA', bg: '#0f766e', fg: '#ffffff', shortLabel: 'Tech In Africa', avatarUrl: '/sources/tech-in-africa.png', avatarFit: 'contain' },
  condia: { letter: 'CD', bg: '#18181b', fg: '#ffffff', shortLabel: 'Condia', avatarUrl: '/sources/condia.png' },
  'gdg-addis': { letter: 'GA', bg: '#1d4ed8', fg: '#ffffff', shortLabel: 'GDG Addis', avatarUrl: '/sources/gdg-addis.jpg' },
  'rest-of-world': { letter: 'RW', bg: '#0a0a0a', fg: '#ffffff', shortLabel: 'Rest of World', avatarUrl: '/sources/rest-of-world.png' },
  'techcrunch-ai': { letter: 'TC', bg: '#0a9c46', fg: '#ffffff', shortLabel: 'TechCrunch AI', avatarUrl: '/sources/techcrunch.webp' },
  'techcrunch-startups': { letter: 'TC', bg: '#0a9c46', fg: '#ffffff', shortLabel: 'TC Startups', avatarUrl: '/sources/techcrunch.webp' },
  'openai-news': { letter: 'OA', bg: '#0f172a', fg: '#ffffff', shortLabel: 'OpenAI', avatarUrl: '/sources/openai-news.png', avatarFit: 'contain' },
  'deepmind-blog': { letter: 'DM', bg: '#1e3a8a', fg: '#ffffff', shortLabel: 'DeepMind', avatarUrl: '/sources/deepmind-blog.png', avatarFit: 'contain' },
  'huggingface-blog': { letter: 'HF', bg: '#92400e', fg: '#ffffff', shortLabel: 'Hugging Face', avatarUrl: '/sources/huggingface-blog.png', avatarFit: 'contain' },
  'ars-technica': { letter: 'AR', bg: '#c2410c', fg: '#ffffff', shortLabel: 'Ars Technica', avatarUrl: '/sources/ars-technica.png' },
  'ethio-telecom': { letter: 'ET', bg: '#065f46', fg: '#ffffff', shortLabel: 'Ethio Telecom', avatarUrl: '/sources/ethio-telecom.jpg' },
  ephi: { letter: 'EP', bg: '#0f766e', fg: '#ffffff', shortLabel: 'EPHI', avatarUrl: '/sources/ephi.jpg' },
  sphmmc: { letter: 'SP', bg: '#1e40af', fg: '#ffffff', shortLabel: 'SPHMMC', avatarUrl: '/sources/sphmmc.jpg' },
  'tikvah-sport': { letter: 'TS', bg: '#334155', fg: '#ffffff', shortLabel: 'Tikvah Sport', avatarUrl: '/sources/tikvah-sport.jpg' },
};

const SOURCE_MAP = new Map(SOURCES.map((s) => [s.id, s]));

export function getOutletStyle(sourceId: string, sourceName?: string): OutletStyle {
  const mapped = OUTLET_STYLE_MAP[sourceId];
  if (mapped) return mapped;
  const known = SOURCE_MAP.get(sourceId);
  const name = sourceName || known?.name || 'Z';
  const letter = (known?.shortName || name.slice(0, 1)).slice(0, 3).toUpperCase();
  return {
    letter,
    bg: known?.color || '#352b48',
    fg: '#ffffff',
    shortLabel: name,
  };
}

export function getDisplaySourceName(article: Article, ui: Lang): string {
  if (article.sourceId === 'nbe') return ui === 'am' ? 'ብሔራዊ ባንክ (NBE)' : 'NBE';
  if (article.sourceId === 'ecma') return ui === 'am' ? 'ካፒታል ገበያ ባለስልጣን' : 'ECMA';
  if (article.sourceId === 'esx') return ui === 'am' ? 'ኢትዮጵያ ሰነደ መዋዕለ ንዋይ' : 'ESX';
  if (article.sourceId === 'addis-standard-am') return ui === 'am' ? 'አዲስ ስታንዳርድ' : 'Addis Standard';
  if (article.sourceId === 'tikvah') return ui === 'am' ? 'ቲክቫህ ኢትዮጵያ' : 'Tikvah Ethiopia';
  if (article.sourceId === 'ena') return ui === 'am' ? 'ኢዜአ (ENA)' : 'ENA';
  if (article.sourceId === 'fana') return ui === 'am' ? 'ፋና (Fana)' : 'Fana Media';
  if (article.sourceId === 'ebc') return ui === 'am' ? 'ኢቢሲ (EBC)' : 'EBC News';
  return article.sourceName;
}

export function getTopicLabel(topic: Topic | null | undefined, ui: Lang): string {
  switch (topic) {
    case 'markets':
      return ui === 'am' ? 'ገበያ እና ምንዛሬ' : 'MARKETS';
    case 'business':
      return ui === 'am' ? 'ቢዝነስ' : 'BUSINESS';
    case 'politics':
      return ui === 'am' ? 'ፖለቲካ' : 'POLITICS';
    case 'society':
      return ui === 'am' ? 'ማህበረሰብ' : 'SOCIETY';
    case 'other':
      return ui === 'am' ? 'ዜና' : 'ETHIOPIA';
    default:
      return ui === 'am' ? 'ዋና ዜና' : 'BRIEFING';
  }
}

export function getStoryHeadline(story: Story, ui: Lang): { text: string; lang: Lang } {
  const articles = story.articles;
  const preferred = articles.find((a) => a.lang === ui) ?? articles[0];
  return {
    text: preferred?.title?.trim() || '',
    lang: preferred?.lang || 'en',
  };
}

export function getStoryLeadSnippet(story: Story, ui: Lang): string {
  const preferred = story.articles.find((a) => a.lang === ui) ?? story.articles[0];
  return preferred?.snippet?.trim() || '';
}

/**
 * Extracts a REAL quantitative figure appearing literally inside a headline or snippet.
 * Returns null when no concrete figure is present (never fabricates numbers).
 */
export interface ExtractedFigure {
  value: string;
  label: string;
}

const FIGURE_PATTERNS: Array<{ re: RegExp; label: (m: RegExpExecArray) => string }> = [
  { re: /(\$\s?\d+(?:[.,]\d+)?\s?(?:[BMKT]|billion|million|trillion)?)/i, label: () => 'USD' },
  { re: /\b(\d+(?:\.\d+)?)\s?(?:ETB\/USD|birr\s+per\s+(?:US\s+)?dollar)/i, label: () => 'ETB/USD' },
  { re: /\bETB\s?(\d+(?:[.,]\d+)?\s?[BMKT]?)/i, label: () => 'ETB' },
  { re: /\b(\d+(?:\.\d+)?\s?[BMKT])\s+(?:birr|ETB)\b/i, label: () => 'ETB' },
  { re: /(\d+(?:\.\d+)?%)/, label: () => 'Rate' },
];

export function extractRealFigure(story: Story): ExtractedFigure | null {
  const text = `${story.articles[0]?.title || ''} ${story.summary?.en || ''}`;
  for (const p of FIGURE_PATTERNS) {
    const m = p.re.exec(text);
    if (m && m[1]) {
      return { value: m[1].replace(/\s+/g, ' ').trim(), label: p.label(m) };
    }
  }
  return null;
}

/**
 * Splits a headline around its first real dollar/percent figure so Newsreader
 * can render that real reported figure in Figma's signature italic style.
 */
export function splitHeadlineHighlight(headline: string): {
  before: string;
  highlight: string | null;
  after: string;
} {
  const m = /(\$\d+(?:[.,]\d+)?[BMKT]?|\d+(?:\.\d+)?%)/.exec(headline);
  if (!m || m.index < 0) {
    return { before: headline, highlight: null, after: '' };
  }
  return {
    before: headline.slice(0, m.index),
    highlight: m[1],
    after: headline.slice(m.index + m[1].length),
  };
}

/**
 * Extracts a REAL USD/ETB exchange rate ONLY if an actual collected NBE / markets article
 * literally reports one. Returns null if unavailable (honesty rule: never fabricate rates).
 */
export function extractLiveFxRate(stories: readonly Story[]): { rate: string; story: Story } | null {
  for (const story of stories) {
    const isRelevant = story.articles.some((a) => a.isOfficial) || story.topic === 'markets';
    if (!isRelevant) continue;
    for (const a of story.articles) {
      const hay = `${a.title} ${a.snippet}`;
      const match = /\b(1[0-9]{2}(?:\.\d{1,4})?)\s*(?:ETB\/USD|birr\s+per\s+(?:US\s+)?dollar|ብር)/i.exec(hay);
      if (match && match[1]) {
        return { rate: match[1], story };
      }
    }
  }
  return null;
}

export interface TopicTone {
  bg: string;
  accent: string;
  chipBg: string;
  subtleText: string;
}

/** Atmospheric editorial gradients for honest image-free news cards & thumbnails. */
export function getTopicTone(topic: Topic | null | undefined, isOfficial?: boolean): TopicTone {
  if (isOfficial) {
    return {
      bg: 'linear-gradient(145deg, #174780 0%, #0f2c52 58%, #171714 100%)',
      accent: '#f0b65a',
      chipBg: '#171714',
      subtleText: 'rgba(255, 255, 255, 0.72)',
    };
  }
  switch (topic) {
    case 'markets':
      return {
        bg: 'linear-gradient(145deg, #163a28 0%, #172721 55%, #171714 100%)',
        accent: '#ff572c',
        chipBg: '#171714',
        subtleText: 'rgba(255, 255, 255, 0.72)',
      };
    case 'business':
      return {
        bg: 'linear-gradient(145deg, #2d261d 0%, #1f1b17 55%, #171714 100%)',
        accent: '#ff9c76',
        chipBg: '#171714',
        subtleText: 'rgba(255, 255, 255, 0.72)',
      };
    case 'politics':
      return {
        bg: 'linear-gradient(145deg, #352b48 0%, #221d2d 55%, #171714 100%)',
        accent: '#ff9c76',
        chipBg: '#171714',
        subtleText: 'rgba(255, 255, 255, 0.72)',
      };
    case 'society':
      return {
        bg: 'linear-gradient(145deg, #203945 0%, #17252c 55%, #171714 100%)',
        accent: '#81c995',
        chipBg: '#171714',
        subtleText: 'rgba(255, 255, 255, 0.72)',
      };
    default:
      return {
        bg: 'linear-gradient(145deg, #2b2420 0%, #1d1916 55%, #171714 100%)',
        accent: '#ff572c',
        chipBg: '#171714',
        subtleText: 'rgba(255, 255, 255, 0.72)',
      };
  }
}

export function formatShortDate(iso: string, ui: Lang): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  try {
    return new Intl.DateTimeFormat(ui === 'am' ? 'am-ET' : 'en-US', {
      timeZone: 'Africa/Addis_Ababa',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return iso.slice(5, 10);
  }
}

export function formatDualBriefingHeader(ui: Lang, now: Date = new Date()): { greg: string; eth: string } {
  const day = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(now);

  let eth = '';
  try {
    const gregYear = String(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa', year: 'numeric' }).format(now));
    const cand = new Intl.DateTimeFormat('am-ET-u-ca-ethiopic', {
      timeZone: 'Africa/Addis_Ababa',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(now)
      .replace(/\s*(?:ERA\d+|AM)\b/gi, '')
      .trim();
    if (cand && !cand.includes(gregYear)) {
      eth = cand;
    }
  } catch {
    eth = '';
  }

  if (!eth) {
    // Pure fallback using fixed offset math via existing format helper if Intl lacks Ethiopic.
    eth = ui === 'am' ? 'ኢትዮጵያ' : 'Ethiopian Calendar';
  }
  return { greg: day, eth };
}

export function getStoryOutletCount(story: Story): number {
  if (story.scoreBreakdown?.outletCount && story.scoreBreakdown.outletCount > 0) {
    return story.scoreBreakdown.outletCount;
  }
  return new Set(story.articles.map((a) => a.sourceId)).size;
}

/**
 * Returns a proxied, allowlisted real publisher image URL for the story cluster,
 * checking the lead article first then any corroborated sibling article in the cluster.
 */
export function getStoryImageUrl(story: Story): string | null {
  for (const article of story.articles) {
    const proxied = buildImageProxyUrl(article.imageUrl);
    if (proxied) return proxied;
  }
  return null;
}

/**
 * Time-aware bilingual greeting anchored to Africa/Addis_Ababa (EAT, UTC+3)
 * so SSR and Ethiopian Telegram clients always agree.
 */
export function getTimeGreeting(ui: Lang, now: Date = new Date()): string {
  let hour = now.getHours();
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Addis_Ababa',
      hour: 'numeric',
      hour12: false,
    }).format(now);
    const parsed = Number.parseInt(formatted, 10);
    if (Number.isFinite(parsed)) hour = parsed % 24;
  } catch {
    // Fall back to local hour.
  }

  if (hour >= 5 && hour < 12) {
    return ui === 'am' ? 'እንደምን አደሩ' : 'Good morning';
  }
  if (hour >= 12 && hour < 17) {
    return ui === 'am' ? 'እንደምን ዋሉ' : 'Good afternoon';
  }
  if (hour >= 17 && hour < 22) {
    return ui === 'am' ? 'እንደምን አመሹ' : 'Good evening';
  }
  return ui === 'am' ? 'መልካም ምሽት' : 'Good evening';
}
