export type Lang = 'en' | 'am';

export interface NewsSource {
  id: string;
  name: string;
  type: 'rss' | 'telegram';
  url: string;
  lang: Lang; // default; each item is also checked for Ethiopic script
  isOfficial: boolean;
}

export interface Article {
  id: string;
  sourceId: string;
  sourceName: string;
  isOfficial: boolean;
  lang: Lang;
  title: string;
  snippet: string; // at most 180 characters, never the full body
  url: string;
  publishedAt: string; // ISO 8601
  score: number;
}

export const TOPICS = ['markets', 'business', 'politics', 'society', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

/** One event, reported by one or more outlets. articles[0] is the lead. */
export interface Story {
  id: string;
  topic: Topic | null; // null when Gemini did not run
  articles: Article[];
  score: number;
}

export interface SourceStatus {
  id: string;
  name: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface FeedSnapshot {
  fetchedAt: string;
  articles: Article[];
  stories: Story[];
  grouping: 'gemini' | 'basic';
  sourceStatuses: SourceStatus[];
}

export interface FeedResponse extends FeedSnapshot {
  health: { live: number; total: number };
  persistence: 'upstash' | 'memory';
}

export const SOURCES: readonly NewsSource[] = [
  { id: 'shega', name: 'Shega', type: 'rss', url: 'https://shega.co/feed/', lang: 'en', isOfficial: false },
  { id: 'addis-standard', name: 'Addis Standard', type: 'rss', url: 'https://addisstandard.com/feed/', lang: 'en', isOfficial: false },
  { id: 'reporter', name: 'The Reporter Ethiopia', type: 'rss', url: 'https://www.thereporterethiopia.com/feed/', lang: 'en', isOfficial: false },
  { id: 'capital', name: 'Capital Ethiopia', type: 'rss', url: 'https://www.capitalethiopia.com/feed/', lang: 'en', isOfficial: false },
  { id: 'tikvah', name: 'Tikvah Ethiopia', type: 'telegram', url: 'https://t.me/s/tikvahethiopia', lang: 'am', isOfficial: false },
  // Linked from ena.et. (t.me/ethiopianewsagency is a different, small channel.)
  { id: 'ena', name: 'Ethiopian News Agency', type: 'telegram', url: 'https://t.me/s/EthiopianNewsA', lang: 'am', isOfficial: false },
  // Linked from nbe.gov.et. (t.me/NationalBankofEthiopia holds junk test posts.)
  { id: 'nbe', name: 'National Bank of Ethiopia', type: 'telegram', url: 'https://t.me/s/nbethiopia', lang: 'en', isOfficial: true },
];
