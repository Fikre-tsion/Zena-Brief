import type { NewsSource, Story } from './sources';

export const SOURCE_EDITIONS = ['daily', 'markets', 'horn-sitrep'] as const;
export type SourceEdition = (typeof SOURCE_EDITIONS)[number];

export const SOURCE_PRIORITIES = ['core', 'strategic', 'specialized'] as const;
export type SourcePriority = (typeof SOURCE_PRIORITIES)[number];

export const OFFICIAL_CLASSES = ['primary_regulator', 'multilateral', 'wire_or_media'] as const;
export type OfficialClass = (typeof OFFICIAL_CLASSES)[number];

export const LICENSE_STATUSES = ['open_cc_by', 'public_record', 'headline_link_only'] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

export interface SourceCatalogEntry {
  id: string;
  name: string;
  publisherGroup: string;
  editions: readonly SourceEdition[];
  priority: SourcePriority;
  officialClass: OfficialClass;
  licenseStatus: LicenseStatus;
  region: readonly string[];
  languages: readonly string[];
  channel: 'rss' | 'telegram' | 'api';
  maxItems?: number;
  enabled: boolean;
}

/**
 * Canonical metadata catalog for all 38 public news/regulatory feeds in `SOURCES`
 * plus the 4 structured multilateral API sources in `global-intel.ts`.
 *
 * Trust, license, and publisher-group rules live here as a single source of truth:
 * - `publisherGroup`: collapses sibling feeds/languages from the same newsroom so
 *   cross-postings never inflate corroboration (`outletCount`).
 * - `officialClass`: only `primary_regulator` (+20/+8) and `multilateral` (+10/+4)
 *   receive freshness trust bonuses; `wire_or_media` always receives 0 even if marked official.
 * - `licenseStatus`: fail-closed to `headline_link_only` for unknown IDs; full body text
 *   is stored ONLY for `open_cc_by` and `public_record`.
 */
export const SOURCE_CATALOG: readonly SourceCatalogEntry[] = [
  // --- Core (13) ---
  {
    id: 'shega',
    name: 'Shega',
    publisherGroup: 'shega',
    editions: ['daily', 'markets'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'addis-standard',
    name: 'Addis Standard',
    publisherGroup: 'addis_standard',
    editions: ['daily', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['en'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'addis-standard-am',
    name: 'Addis Standard (አማ)',
    publisherGroup: 'addis_standard',
    editions: ['daily', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['am'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'reporter',
    name: 'The Reporter Ethiopia',
    publisherGroup: 'the_reporter',
    editions: ['daily', 'markets', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['en'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'capital',
    name: 'Capital Ethiopia',
    publisherGroup: 'capital_ethiopia',
    editions: ['daily', 'markets'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'addis-fortune',
    name: 'Addis Fortune',
    publisherGroup: 'addis_fortune',
    editions: ['daily', 'markets'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'tikvah',
    name: 'Tikvah Ethiopia',
    publisherGroup: 'tikvah',
    editions: ['daily', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['am'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'ena',
    name: 'Ethiopian News Agency',
    publisherGroup: 'ena',
    editions: ['daily', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'public_record',
    region: ['ET', 'HORN'],
    languages: ['am'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'fana',
    name: 'Fana Media Corp',
    publisherGroup: 'fana_media',
    editions: ['daily', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['am'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'ebc',
    name: 'EBC News',
    publisherGroup: 'ebc',
    editions: ['daily', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['am'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'nbe',
    name: 'National Bank of Ethiopia',
    publisherGroup: 'nbe',
    editions: ['daily', 'markets', 'horn-sitrep'],
    priority: 'core',
    officialClass: 'primary_regulator',
    licenseStatus: 'public_record',
    region: ['ET'],
    languages: ['en', 'am'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'ecma',
    name: 'Capital Market Authority',
    publisherGroup: 'ecma',
    editions: ['daily', 'markets'],
    priority: 'core',
    officialClass: 'primary_regulator',
    licenseStatus: 'public_record',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'esx',
    name: 'Ethiopian Securities Exchange',
    publisherGroup: 'esx',
    editions: ['daily', 'markets'],
    priority: 'core',
    officialClass: 'primary_regulator',
    licenseStatus: 'public_record',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },

  // --- Extended (8): Ethiopian & pan-African business / news ---
  {
    id: 'birrmetrics',
    name: 'BirrMetrics',
    publisherGroup: 'birrmetrics',
    editions: ['daily', 'markets'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'new-business-ethiopia',
    name: 'New Business Ethiopia',
    publisherGroup: 'new_business_ethiopia',
    editions: ['daily', 'markets'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'borkena-am',
    name: 'Borkena (አማ)',
    publisherGroup: 'borkena',
    editions: ['daily', 'horn-sitrep'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['am'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'wazema',
    name: 'Wazema Radio',
    publisherGroup: 'wazema',
    editions: ['daily', 'horn-sitrep'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['am'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'fana-en',
    name: 'Fana English',
    publisherGroup: 'fana_media',
    editions: ['daily', 'horn-sitrep'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET', 'HORN'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'africanews',
    name: 'Africanews',
    publisherGroup: 'africanews',
    editions: ['daily', 'horn-sitrep'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA', 'HORN'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'further-africa',
    name: 'Further Africa',
    publisherGroup: 'further_africa',
    editions: ['markets'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'how-we-made-it',
    name: 'How We Made It In Africa',
    publisherGroup: 'how_we_made_it',
    editions: ['markets'],
    priority: 'strategic',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },

  // --- Vertical: Tech, AI, Startups & Dev (13) ---
  {
    id: 'techcabal',
    name: 'TechCabal',
    publisherGroup: 'techcabal',
    editions: ['daily', 'markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'disrupt-africa',
    name: 'Disrupt Africa',
    publisherGroup: 'disrupt_africa',
    editions: ['markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'weetracker',
    name: 'WeeTracker',
    publisherGroup: 'weetracker',
    editions: ['markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'tech-in-africa',
    name: 'Tech In Africa',
    publisherGroup: 'tech_in_africa',
    editions: ['markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'condia',
    name: 'Condia',
    publisherGroup: 'condia',
    editions: ['markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['AFRICA'],
    languages: ['en'],
    channel: 'rss',
    maxItems: 30,
    enabled: true,
  },
  {
    id: 'gdg-addis',
    name: 'GDG Addis',
    publisherGroup: 'gdg_addis',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['en'],
    channel: 'telegram',
    enabled: true,
  },
  {
    id: 'rest-of-world',
    name: 'Rest of World',
    publisherGroup: 'rest_of_world',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'techcrunch-ai',
    name: 'TechCrunch AI',
    publisherGroup: 'techcrunch',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'techcrunch-startups',
    name: 'TechCrunch Startups',
    publisherGroup: 'techcrunch',
    editions: ['markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    enabled: true,
  },
  {
    id: 'openai-news',
    name: 'OpenAI News',
    publisherGroup: 'openai',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    maxItems: 30,
    enabled: true,
  },
  {
    id: 'deepmind-blog',
    name: 'Google DeepMind Blog',
    publisherGroup: 'deepmind',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    maxItems: 30,
    enabled: true,
  },
  {
    id: 'huggingface-blog',
    name: 'Hugging Face Blog',
    publisherGroup: 'huggingface',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    maxItems: 30,
    enabled: false,
  },
  {
    id: 'ars-technica',
    name: 'Ars Technica',
    publisherGroup: 'ars_technica',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['GLOBAL'],
    languages: ['en'],
    channel: 'rss',
    enabled: false,
  },

  // --- Vertical: Public Services, Health & Sports (4, opt-in) ---
  {
    id: 'ethio-telecom',
    name: 'Ethio Telecom',
    publisherGroup: 'ethio_telecom',
    editions: ['daily', 'markets'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['am'],
    channel: 'telegram',
    enabled: false,
  },
  {
    id: 'ephi',
    name: 'Ethiopian Public Health Institute',
    publisherGroup: 'ephi',
    editions: ['daily', 'horn-sitrep'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'public_record',
    region: ['ET'],
    languages: ['am'],
    channel: 'telegram',
    enabled: false,
  },
  {
    id: 'sphmmc',
    name: "St. Paul's Hospital (SPHMMC)",
    publisherGroup: 'sphmmc',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'public_record',
    region: ['ET'],
    languages: ['en'],
    channel: 'telegram',
    enabled: false,
  },
  {
    id: 'tikvah-sport',
    name: 'Tikvah Sport',
    publisherGroup: 'tikvah',
    editions: ['daily'],
    priority: 'specialized',
    officialClass: 'wire_or_media',
    licenseStatus: 'headline_link_only',
    region: ['ET'],
    languages: ['am'],
    channel: 'telegram',
    enabled: false,
  },

  // --- Structured multilateral API sources (global-intel.ts) ---
  {
    id: 'worldbank',
    name: 'World Bank',
    publisherGroup: 'worldbank',
    editions: ['markets', 'horn-sitrep'],
    priority: 'strategic',
    officialClass: 'multilateral',
    licenseStatus: 'open_cc_by',
    region: ['ET', 'HORN', 'GLOBAL'],
    languages: ['en'],
    channel: 'api',
    enabled: true,
  },
  {
    id: 'imf',
    name: 'IMF',
    publisherGroup: 'imf',
    editions: ['markets'],
    priority: 'strategic',
    officialClass: 'multilateral',
    licenseStatus: 'open_cc_by',
    region: ['ET', 'GLOBAL'],
    languages: ['en'],
    channel: 'api',
    enabled: true,
  },
  {
    id: 'fewsnet',
    name: 'FEWS NET',
    publisherGroup: 'fewsnet',
    editions: ['markets', 'horn-sitrep'],
    priority: 'strategic',
    officialClass: 'multilateral',
    licenseStatus: 'open_cc_by',
    region: ['ET', 'HORN'],
    languages: ['en'],
    channel: 'api',
    enabled: true,
  },
  {
    id: 'reliefweb',
    name: 'ReliefWeb',
    publisherGroup: 'reliefweb',
    editions: ['horn-sitrep'],
    priority: 'strategic',
    officialClass: 'multilateral',
    licenseStatus: 'open_cc_by',
    region: ['ET', 'HORN'],
    languages: ['en'],
    channel: 'api',
    enabled: false,
  },
];

export const SOURCE_CATALOG_BY_ID: ReadonlyMap<string, SourceCatalogEntry> = new Map(
  SOURCE_CATALOG.map((entry) => [entry.id.toLowerCase(), entry]),
);

function normalizeKey(sourceId: string): string {
  return sourceId.trim().toLowerCase();
}

export function getSourceCatalogEntry(sourceId: string): SourceCatalogEntry | undefined {
  if (!sourceId) return undefined;
  return SOURCE_CATALOG_BY_ID.get(normalizeKey(sourceId));
}

export function getPublisherGroup(sourceId: string): string {
  const key = normalizeKey(sourceId);
  if (!key) return '';
  return SOURCE_CATALOG_BY_ID.get(key)?.publisherGroup ?? key;
}

export function getOfficialClass(sourceId: string): OfficialClass {
  if (!sourceId) return 'wire_or_media';
  return SOURCE_CATALOG_BY_ID.get(normalizeKey(sourceId))?.officialClass ?? 'wire_or_media';
}

export function getLicenseStatus(sourceId: string): LicenseStatus {
  if (!sourceId) return 'headline_link_only';
  return SOURCE_CATALOG_BY_ID.get(normalizeKey(sourceId))?.licenseStatus ?? 'headline_link_only';
}

/** Fail-closed: returns true ONLY for `open_cc_by` and `public_record`. */
export function canStoreFullText(sourceId: string): boolean {
  const status = getLicenseStatus(sourceId);
  return status === 'open_cc_by' || status === 'public_record';
}

export function getSourceMaxItems(sourceId: string, fallback: number): number {
  const maxItems = sourceId ? SOURCE_CATALOG_BY_ID.get(normalizeKey(sourceId))?.maxItems : undefined;
  if (typeof maxItems === 'number' && Number.isFinite(maxItems) && maxItems > 0) {
    return Math.floor(maxItems);
  }
  return fallback;
}

export function filterSourcesByEdition(
  sources: readonly NewsSource[],
  edition: SourceEdition,
): NewsSource[] {
  return sources.filter((source) => {
    const editions = source.editions ?? getSourceCatalogEntry(source.id)?.editions;
    return editions ? editions.includes(edition) : false;
  });
}

export function filterStoriesByEdition(
  stories: readonly Story[],
  edition: SourceEdition,
): Story[] {
  return stories.filter((story) =>
    story.articles.some((article) => {
      const entry = getSourceCatalogEntry(article.sourceId);
      return entry ? entry.editions.includes(edition) : false;
    }),
  );
}
