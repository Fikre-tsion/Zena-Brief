import {
  getSourceCatalogEntry,
  type LicenseStatus,
  type OfficialClass,
  type SourceEdition,
  type SourcePriority,
} from './source-catalog';

export type Lang = 'en' | 'am';

export const REGULATORS = ['NBE', 'ECMA', 'ESX'] as const;
export type Regulator = (typeof REGULATORS)[number];

export const TOPICS = ['markets', 'business', 'politics', 'society', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

export const SOURCE_TIERS = ['core', 'extended', 'vertical'] as const;
export type SourceTier = (typeof SOURCE_TIERS)[number];

export const SOURCE_VERTICALS = [
  'general',
  'business',
  'regulators',
  'tech',
  'sports',
  'health',
  'horn',
  'public_services',
  'jobs',
  'lifestyle',
] as const;
export type SourceVertical = (typeof SOURCE_VERTICALS)[number];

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
  tier?: SourceTier; // defaults to 'core'
  vertical?: SourceVertical;
  pollMinutes?: number; // 10 core, 20 extended, 30 vertical
  defaultEnabled?: boolean; // true for core; true or false for niche verticals
  publisherGroup?: string;
  editions?: readonly SourceEdition[];
  priority?: SourcePriority;
  officialClass?: OfficialClass;
  licenseStatus?: LicenseStatus;
  maxItems?: number;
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
  modeUsed?: 'brief' | 'simple' | 'analogy' | 'diagram' | 'quant';
  slash?: '/fx' | '/compare' | '/calc' | '/diagram' | '/directive' | '/simple' | '/analogy';
  visuals?: unknown[];
  trace?: {
    toolsRun: string[];
    sourcesCount: number;
    calcUsed: boolean;
    guardrailMs: number;
    totalMs: number;
    abstainedLocally: boolean;
    zeroLlm: boolean;
    regulatoryConflicts?: string[];
    staleData?: boolean;
    missingBanks?: string[];
  };
  disclaimer?: string;
  droppedVisuals?: number;
  regulatoryRefs?: Array<{
    code: string;
    status: 'active' | 'amended' | 'repealed' | 'proposed_draft';
    effectiveDate: string;
    article: string;
    verificationStatus: string;
    url: string;
  }>;
}

/**
 * 38 verified public, login-free news, regulatory, business, tech & AI sources:
 * - 13 core Ethiopian news & regulatory feeds (audited 2026-12-24, untouched IDs/URLs)
 * - 8 extended Ethiopian & pan-African news/business feeds (live-probed 2026-12-28)
 * - 17 vertical feeds (13 tech/AI/startups/dev + 4 public_services/health/sports, live-probed 2026-12-28)
 * Zero private groups, zero login walls, zero full-article scraping. See specs/SOURCE_PROBE_REPORT.md.
 */
const RAW_SOURCES: readonly NewsSource[] = [
  // --- Core (13) ---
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
    tier: 'core',
    vertical: 'tech',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'business',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'business',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'general',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'regulators',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'regulators',
    pollMinutes: 10,
    defaultEnabled: true,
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
    tier: 'core',
    vertical: 'regulators',
    pollMinutes: 10,
    defaultEnabled: true,
  },

  // --- Extended (8): Ethiopian & pan-African business / news ---
  {
    id: 'birrmetrics',
    name: 'BirrMetrics',
    shortName: 'BM',
    color: '#2c5242',
    type: 'rss',
    url: 'https://birrmetrics.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'extended',
    vertical: 'business',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'new-business-ethiopia',
    name: 'New Business Ethiopia',
    shortName: 'NE',
    color: '#34495e',
    type: 'rss',
    url: 'https://newbusinessethiopia.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'extended',
    vertical: 'business',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'borkena-am',
    name: 'Borkena (አማ)',
    shortName: 'BK',
    color: '#4a3f35',
    type: 'rss',
    url: 'https://amharic.borkena.com/feed/',
    lang: 'am',
    isOfficial: false,
    tier: 'extended',
    vertical: 'general',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'wazema',
    name: 'Wazema Radio',
    shortName: 'WZ',
    color: '#5a3d42',
    type: 'rss',
    url: 'https://wazemaradio.com/feed/',
    lang: 'am',
    isOfficial: false,
    tier: 'extended',
    vertical: 'general',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'fana-en',
    name: 'Fana English',
    shortName: 'FE',
    color: '#46586b',
    type: 'rss',
    url: 'https://www.fanamc.com/english/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'extended',
    vertical: 'general',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'africanews',
    name: 'Africanews',
    shortName: 'AN',
    color: '#1b4965',
    type: 'rss',
    url: 'https://www.africanews.com/feed/rss',
    lang: 'en',
    isOfficial: false,
    tier: 'extended',
    vertical: 'horn',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'further-africa',
    name: 'Further Africa',
    shortName: 'FA',
    color: '#3e5c56',
    type: 'rss',
    url: 'https://furtherafrica.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'extended',
    vertical: 'business',
    pollMinutes: 20,
    defaultEnabled: true,
  },
  {
    id: 'how-we-made-it',
    name: 'How We Made It In Africa',
    shortName: 'HM',
    color: '#4a5568',
    type: 'rss',
    url: 'https://www.howwemadeitinafrica.com/feed',
    lang: 'en',
    isOfficial: false,
    tier: 'extended',
    vertical: 'business',
    pollMinutes: 20,
    defaultEnabled: true,
  },

  // --- Vertical: Tech, AI, Startups & Dev (13) ---
  {
    id: 'techcabal',
    name: 'TechCabal',
    shortName: 'TC',
    color: '#7c2d12',
    type: 'rss',
    url: 'https://techcabal.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'disrupt-africa',
    name: 'Disrupt Africa',
    shortName: 'DA',
    color: '#1d4e89',
    type: 'rss',
    url: 'https://disruptafrica.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'weetracker',
    name: 'WeeTracker',
    shortName: 'WT',
    color: '#0f766e',
    type: 'rss',
    url: 'https://weetracker.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'tech-in-africa',
    name: 'Tech In Africa',
    shortName: 'TA',
    color: '#365314',
    type: 'rss',
    url: 'https://www.techinafrica.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'condia',
    name: 'Condia',
    shortName: 'CD',
    color: '#4338ca',
    type: 'rss',
    url: 'https://thecondia.com/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
    maxItems: 30,
  },
  {
    id: 'gdg-addis',
    name: 'GDG Addis',
    shortName: 'GD',
    color: '#1d4ed8',
    type: 'telegram',
    url: 'https://t.me/s/gdgaddis',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'rest-of-world',
    name: 'Rest of World',
    shortName: 'RW',
    color: '#334155',
    type: 'rss',
    url: 'https://restofworld.org/feed/latest/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'techcrunch-ai',
    name: 'TechCrunch AI',
    shortName: 'AI',
    color: '#166534',
    type: 'rss',
    url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'techcrunch-startups',
    name: 'TechCrunch Startups',
    shortName: 'TS',
    color: '#15803d',
    type: 'rss',
    url: 'https://techcrunch.com/category/startups/feed/',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
  },
  {
    id: 'openai-news',
    name: 'OpenAI News',
    shortName: 'OA',
    color: '#1f2937',
    type: 'rss',
    url: 'https://openai.com/news/rss.xml',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
    maxItems: 30,
  },
  {
    id: 'deepmind-blog',
    name: 'Google DeepMind Blog',
    shortName: 'DM',
    color: '#1e40af',
    type: 'rss',
    url: 'https://deepmind.google/blog/rss.xml',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: true,
    maxItems: 30,
  },
  {
    id: 'huggingface-blog',
    name: 'Hugging Face Blog',
    shortName: 'HF',
    color: '#854d0e',
    type: 'rss',
    url: 'https://huggingface.co/blog/feed.xml',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: false,
    maxItems: 30,
  },
  {
    id: 'ars-technica',
    name: 'Ars Technica',
    shortName: 'AT',
    color: '#9a3412',
    type: 'rss',
    url: 'https://feeds.arstechnica.com/arstechnica/technology-lab',
    lang: 'en',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'tech',
    pollMinutes: 30,
    defaultEnabled: false,
  },

  // --- Vertical: Public Services, Health & Sports (4, opt-in) ---
  {
    id: 'ethio-telecom',
    name: 'Ethio Telecom',
    shortName: 'ET',
    color: '#4d7c0f',
    type: 'telegram',
    url: 'https://t.me/s/ethio_telecom',
    lang: 'am',
    isOfficial: true,
    badge: 'Ethio Telecom',
    tier: 'vertical',
    vertical: 'public_services',
    pollMinutes: 30,
    defaultEnabled: false,
  },
  {
    id: 'ephi',
    name: 'Ethiopian Public Health Institute',
    shortName: 'EP',
    color: '#0e7490',
    type: 'telegram',
    url: 'https://t.me/s/EthPHI',
    lang: 'am',
    isOfficial: true,
    badge: 'EPHI Official',
    tier: 'vertical',
    vertical: 'health',
    pollMinutes: 30,
    defaultEnabled: false,
  },
  {
    id: 'sphmmc',
    name: "St. Paul's Hospital (SPHMMC)",
    shortName: 'SP',
    color: '#155e75',
    type: 'telegram',
    url: 'https://t.me/s/SPMMC',
    lang: 'en',
    isOfficial: true,
    badge: 'SPHMMC',
    tier: 'vertical',
    vertical: 'health',
    pollMinutes: 30,
    defaultEnabled: false,
  },
  {
    id: 'tikvah-sport',
    name: 'Tikvah Sport',
    shortName: 'ST',
    color: '#475569',
    type: 'telegram',
    url: 'https://t.me/s/tikvahethsport',
    lang: 'am',
    isOfficial: false,
    tier: 'vertical',
    vertical: 'sports',
    pollMinutes: 30,
    defaultEnabled: false,
  },
];

export const SOURCES: readonly NewsSource[] = RAW_SOURCES.map((source) => {
  const entry = getSourceCatalogEntry(source.id);
  if (!entry) return source;
  return {
    ...source,
    publisherGroup: source.publisherGroup ?? entry.publisherGroup,
    editions: source.editions ?? entry.editions,
    priority: source.priority ?? entry.priority,
    officialClass: source.officialClass ?? entry.officialClass,
    licenseStatus: source.licenseStatus ?? entry.licenseStatus,
    ...(source.maxItems !== undefined
      ? { maxItems: source.maxItems }
      : entry.maxItems !== undefined
        ? { maxItems: entry.maxItems }
        : {}),
  };
});

export const CORE_SOURCES: readonly NewsSource[] = SOURCES.filter(
  (source) => (source.tier ?? 'core') === 'core',
);

const TIER_RANK: Readonly<Record<SourceTier, number>> = {
  core: 0,
  extended: 1,
  vertical: 2,
};

export interface SelectSourcesOptions {
  /** Include non-core sources whose `defaultEnabled === false`. Defaults to false. */
  includeDisabled?: boolean;
  /** Optional vertical allowlist applied after tier filtering. */
  verticals?: readonly SourceVertical[];
  /** Explicit source IDs to include even when disabled by default or above `tier`. */
  enabledIds?: ReadonlySet<string> | readonly string[];
}

/**
 * Selects sources up to and including `tier` (core ⊂ extended ⊂ vertical).
 * Core sources are always included unless excluded by `verticals`.
 */
export function selectSourcesForTier(
  sources: readonly NewsSource[],
  tier: SourceTier,
  options: SelectSourcesOptions = {},
): NewsSource[] {
  const maxRank = TIER_RANK[tier];
  const verticalSet = options.verticals ? new Set(options.verticals) : null;
  const enabledIdSet = options.enabledIds
    ? options.enabledIds instanceof Set
      ? options.enabledIds
      : new Set(options.enabledIds)
    : null;

  return sources.filter((source) => {
    const sourceTier: SourceTier = source.tier ?? 'core';
    if (verticalSet && (!source.vertical || !verticalSet.has(source.vertical))) {
      return false;
    }
    if (enabledIdSet?.has(source.id)) return true;
    if (TIER_RANK[sourceTier] > maxRank) return false;
    if (sourceTier !== 'core' && source.defaultEnabled === false && !options.includeDisabled) {
      return false;
    }
    return true;
  });
}
