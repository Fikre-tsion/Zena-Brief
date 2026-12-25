export type Lang = 'en' | 'am';

export const REGULATORS = ['NBE', 'ECMA', 'ESX'] as const;
export type Regulator = (typeof REGULATORS)[number];

export const TOPICS = ['markets', 'business', 'politics', 'society', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

export interface NewsSource {
  id: string;
  name: string;
  shortName: string;
  color: string; // muted editorial monogram accent
  type: 'rss' | 'telegram';
  url: string;
  fallbackType?: 'rss' | 'telegram';
  fallbackUrl?: string;
  lang: Lang; // default; each item is also checked for Ethiopic script
  isOfficial: boolean;
  badge?: string;
  regulator?: Regulator;
}

export interface Article {
  id: string;
  sourceId: string;
  sourceName: string;
  isOfficial: boolean;
  badge?: string;
  regulator?: Regulator;
  lang: Lang;
  title: string;
  snippet: string; // strictly capped at <=180 characters for compact previews & AI context
  fullText?: string; // complete clean public post/RSS description (capped safely at 2400 chars)
  url: string;
  imageUrl?: string; // verified publisher thumbnail URL (allowlisted HTTPS only)
  publishedAt: string; // ISO 8601
  score: number;
  entities?: string[];
}

export interface ScoreBreakdown {
  outletCount: number;
  sourceBonus: number;
  officialBonus: number;
  recencyScore: number;
  total: number;
}

export type StoryConfidence = 'high' | 'medium' | 'single';

/** One event, reported by one or more outlets. articles[0] is the lead. */
export interface Story {
  id: string;
  topic: Topic | null;
  articles: Article[];
  score: number;
  scoreBreakdown: ScoreBreakdown;
  confidence: StoryConfidence;
  regulators?: Regulator[];
  summary?: {
    en?: string;
    am?: string;
  };
  summarySource?: 'gemini' | 'carried' | 'none';
}

export interface SourceStatus {
  id: string;
  name: string;
  ok: boolean;
  count: number;
  latencyMs?: number;
  usedFallback?: boolean;
  isOfficial?: boolean;
  badge?: string;
  error?: string;
}

export interface FeedSnapshot {
  fetchedAt: string;
  articles: Article[];
  stories: Story[];
  grouping: 'gemini' | 'basic';
  groupingModel?: string;
  groupingCachedAt?: string;
  sourceStatuses: SourceStatus[];
}

export interface FeedResponse extends FeedSnapshot {
  health: { live: number; total: number };
  persistence: 'upstash' | 'memory';
  stale?: boolean;
}

export interface AskCitation {
  id: string;
  title: string;
  sourceName: string;
  url: string;
  publishedAt: string;
  lang: Lang;
  isOfficial: boolean;
  badge?: string;
}

export interface AskRetrievalMeta {
  engine: 'zena-ir-v1';
  modelVersion: string;
  topScore: number;
  confidence: number;
  diversityRatio: number;
  corpusTrainedAt: string | null;
  abstainedLocally: boolean;
  queryMs: number;
  candidatesScored: number;
  contextSelected: number;
  learningFeatures?: number[];
}

export interface AskResponse {
  answer: string;
  covered: boolean;
  citations: AskCitation[];
  mode: 'gemini' | 'fallback';
  modelUsed?: string;
  corpusCount?: number;
  retrieval?: AskRetrievalMeta;
}

/**
 * 13 verified public, login-free Ethiopian news & regulatory sources (audited 2026-12-24).
 * Zero private groups, zero login walls, zero full-article scraping.
 */
export const SOURCES: readonly NewsSource[] = [
  {
    id: 'shega',
    name: 'Shega',
    shortName: 'SH',
    color: '#0b6b53',
    type: 'rss',
    url: 'https://shega.co/rss',
    fallbackType: 'telegram',
    fallbackUrl: 'https://t.me/s/shegahq',
    lang: 'en',
    isOfficial: false,
  },
  {
    id: 'addis-standard',
    name: 'Addis Standard',
    shortName: 'AS',
    color: '#1e3a5f',
    type: 'telegram',
    url: 'https://t.me/s/AddisstandardEng',
    lang: 'en',
    isOfficial: false,
  },
  {
    id: 'addis-standard-am',
    name: 'Addis Standard (አማ)',
    shortName: 'አስ',
    color: '#254a76',
    type: 'telegram',
    url: 'https://t.me/s/AddisstandardAmh',
    lang: 'am',
    isOfficial: false,
  },
  {
    id: 'reporter',
    name: 'The Reporter Ethiopia',
    shortName: 'RE',
    color: '#5b3a29',
    type: 'telegram',
    url: 'https://t.me/s/thereporterethiopia',
    lang: 'en',
    isOfficial: false,
  },
  {
    id: 'capital',
    name: 'Capital Ethiopia',
    shortName: 'CP',
    color: '#2f4858',
    type: 'rss',
    url: 'https://capitalethiopia.com/feed/',
    lang: 'en',
    isOfficial: false,
  },
  {
    id: 'addis-fortune',
    name: 'Addis Fortune',
    shortName: 'AF',
    color: '#3f4f3a',
    type: 'rss',
    url: 'https://addisfortune.news/feed',
    fallbackType: 'telegram',
    fallbackUrl: 'https://t.me/s/addisfortune',
    lang: 'en',
    isOfficial: false,
  },
  {
    id: 'tikvah',
    name: 'Tikvah Ethiopia',
    shortName: 'TK',
    color: '#374151',
    type: 'telegram',
    url: 'https://t.me/s/tikvahethiopia',
    lang: 'am',
    isOfficial: false,
  },
  {
    id: 'ena',
    name: 'Ethiopian News Agency',
    shortName: 'EN',
    color: '#4b5563',
    type: 'telegram',
    url: 'https://t.me/s/EthiopianNewsA',
    lang: 'am',
    isOfficial: false,
  },
  {
    id: 'fana',
    name: 'Fana Media Corp',
    shortName: 'FN',
    color: '#3f5163',
    type: 'telegram',
    url: 'https://t.me/s/fanatelevision',
    lang: 'am',
    isOfficial: false,
  },
  {
    id: 'ebc',
    name: 'EBC News',
    shortName: 'EB',
    color: '#4f4640',
    type: 'telegram',
    url: 'https://t.me/s/EBCNEWSNOW',
    lang: 'am',
    isOfficial: false,
  },
  {
    id: 'nbe',
    name: 'National Bank of Ethiopia',
    shortName: 'NB',
    color: '#8a4f00',
    type: 'telegram',
    url: 'https://t.me/s/nbethiopia',
    lang: 'en',
    isOfficial: true,
    badge: 'NBE Official',
    regulator: 'NBE',
  },
  {
    id: 'ecma',
    name: 'Capital Market Authority',
    shortName: 'CM',
    color: '#8a4f00',
    type: 'rss',
    url: 'https://ecma.gov.et/feed/',
    lang: 'en',
    isOfficial: true,
    badge: 'ECMA Official',
    regulator: 'ECMA',
  },
  {
    id: 'esx',
    name: 'Ethiopian Securities Exchange',
    shortName: 'EX',
    color: '#8a4f00',
    type: 'rss',
    url: 'https://esx.et/feed/',
    lang: 'en',
    isOfficial: true,
    badge: 'ESX Official',
    regulator: 'ESX',
  },
];
