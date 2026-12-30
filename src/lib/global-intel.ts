export type IntelSourceStatus = 'ok' | 'error' | 'awaiting_appname';

export interface GlobalDocItem {
  id: string;
  source: 'World Bank';
  title: string;
  docType: string;
  publishedAt: string;
  url: string;
}

export interface GlobalProjectItem {
  id: string;
  source: 'World Bank';
  title: string;
  status: string;
  amountUsd: number | null;
  amountLabel: string | null;
  approvedAt: string;
  url: string;
  summary: string | null;
}

export interface MacroSeriesPoint {
  year: number;
  value: number;
  isForecast?: boolean;
}

export interface MacroIndicator {
  id: string;
  source: 'World Bank' | 'IMF';
  label: string;
  unit: '%';
  latestYear: number;
  latestValue: number;
  points: MacroSeriesPoint[];
  updatedAt: string | null;
  url: string;
}

export interface FewsPriceItem {
  source: 'FEWS NET';
  market: string;
  admin1: string;
  product: string;
  priceType: string;
  unit: string;
  currency: string;
  value: number;
  usdValue: number | null;
  pctChangeYoY: number | null;
  periodDate: string;
  isStaple: boolean;
  url: string;
}

export interface ReliefWebReport {
  id: string;
  source: 'ReliefWeb';
  title: string;
  publishedAt: string;
  primarySource: string | null;
  url: string;
}

export interface GlobalIntelSourceHealth {
  key: 'worldBankDocs' | 'worldBankProjects' | 'worldBankMacro' | 'imfMacro' | 'fewsNet' | 'reliefWeb';
  label: string;
  status: IntelSourceStatus;
  count: number;
  attribution: string;
  note?: string;
}

export interface GlobalIntelSnapshot {
  fetchedAt: string;
  country: 'ETH';
  docs: GlobalDocItem[];
  projects: GlobalProjectItem[];
  macro: MacroIndicator[];
  foodPrices: FewsPriceItem[];
  reliefWeb: ReliefWebReport[];
  sources: GlobalIntelSourceHealth[];
  attribution: string[];
}

export const GLOBAL_INTEL_TTL_MS = 6 * 60 * 60 * 1000;
const INTEL_TIMEOUT_MS = 7000;

const ALLOWED_INTEL_HOSTS = new Set([
  'documents.worldbank.org',
  'projects.worldbank.org',
  'www.worldbank.org',
  'data.worldbank.org',
  'www.imf.org',
  'fews.net',
  'fdw.fews.net',
  'reliefweb.int',
]);

function collapseWhitespace(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

export function safeIntelUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    // World Bank WDS returns http://documents.worldbank.org/... links that resolve over HTTPS.
    if (parsed.protocol === 'http:' && host === 'documents.worldbank.org') {
      parsed.protocol = 'https:';
    }
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_INTEL_HOSTS.has(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

function parseUsdAmount(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[,$\s]/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function formatUsdCompact(amount: number | null): string | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `$${Math.round(amount / 1_000_000)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${Math.round(amount)}`;
}

export function parseWorldBankDocs(payload: unknown, limit = 6): GlobalDocItem[] {
  if (!payload || typeof payload !== 'object') return [];
  const docsObj = (payload as Record<string, unknown>).documents;
  if (!docsObj || typeof docsObj !== 'object') return [];

  const items: GlobalDocItem[] = [];
  for (const [key, value] of Object.entries(docsObj as Record<string, unknown>)) {
    if (key === 'facets' || !value || typeof value !== 'object') continue;
    const row = value as Record<string, unknown>;
    const id = collapseWhitespace(row.id) || key;
    const docnaObj = row.docna as Record<string, { docna?: unknown }> | undefined;
    const title =
      collapseWhitespace(row.display_title) ||
      collapseWhitespace(docnaObj?.['0']?.docna);
    const url = safeIntelUrl(row.url) ?? safeIntelUrl(row.pdfurl);
    const publishedAt = parseIsoDate(row.docdt) ?? parseIsoDate(row.last_modified_date);
    if (!title || !url || !publishedAt) continue;
    items.push({
      id,
      source: 'World Bank',
      title: title.slice(0, 180),
      docType: collapseWhitespace(row.docty) || 'Document',
      publishedAt,
      url,
    });
  }

  return items
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, Math.max(1, limit));
}

export function parseWorldBankProjects(payload: unknown, limit = 6): GlobalProjectItem[] {
  if (!payload || typeof payload !== 'object') return [];
  const projectsObj = (payload as Record<string, unknown>).projects;
  if (!projectsObj || typeof projectsObj !== 'object') return [];

  const items: GlobalProjectItem[] = [];
  for (const [key, value] of Object.entries(projectsObj as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const row = value as Record<string, unknown>;
    const id = collapseWhitespace(row.id) || key;
    const title = collapseWhitespace(row.project_name);
    const url =
      safeIntelUrl(row.url) ??
      safeIntelUrl(`https://projects.worldbank.org/en/projects-operations/project-detail/${encodeURIComponent(id)}`);
    const approvedAt = parseIsoDate(row.boardapprovaldate);
    if (!title || !url || !approvedAt) continue;
    const amountUsd = parseUsdAmount(row.totalamt);
    const abstractObj = row.project_abstract as Record<string, unknown> | undefined;
    const rawSummary = collapseWhitespace(abstractObj?.['cdata!']);
    items.push({
      id,
      source: 'World Bank',
      title: title.slice(0, 180),
      status: collapseWhitespace(row.status) || 'Unknown',
      amountUsd,
      amountLabel: formatUsdCompact(amountUsd),
      approvedAt,
      url,
      summary: rawSummary ? rawSummary.slice(0, 220) : null,
    });
  }

  return items
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt))
    .slice(0, Math.max(1, limit));
}

export function parseWorldBankIndicator(
  payload: unknown,
  id: string,
  label: string,
  limit = 5,
): MacroIndicator | null {
  if (!Array.isArray(payload) || payload.length < 2) return null;
  const meta = payload[0] && typeof payload[0] === 'object' ? (payload[0] as Record<string, unknown>) : null;
  const rows = payload[1];
  if (!Array.isArray(rows)) return null;

  const points: MacroSeriesPoint[] = [];
  for (const rawRow of rows) {
    if (!rawRow || typeof rawRow !== 'object') continue;
    const row = rawRow as Record<string, unknown>;
    const year = Number.parseInt(String(row.date ?? ''), 10);
    const value = typeof row.value === 'number' ? row.value : Number.NaN;
    if (!Number.isFinite(year) || !Number.isFinite(value)) continue;
    points.push({ year, value: Number(value.toFixed(1)) });
  }
  if (points.length === 0) return null;

  points.sort((a, b) => a.year - b.year);
  const sliced = points.slice(-Math.max(1, limit));
  const latest = sliced[sliced.length - 1];
  const updatedAt = typeof meta?.lastupdated === 'string' && meta.lastupdated.trim() ? meta.lastupdated.trim() : null;

  return {
    id,
    source: 'World Bank',
    label,
    unit: '%',
    latestYear: latest.year,
    latestValue: latest.value,
    points: sliced,
    updatedAt,
    url: `https://data.worldbank.org/indicator/${encodeURIComponent(id)}?locations=ET`,
  };
}

export function parseImfSeries(
  payload: unknown,
  indicatorCode: string,
  label: string,
  years: readonly number[] = [2024, 2025, 2026, 2027],
  currentYear = 2026,
): MacroIndicator | null {
  if (!payload || typeof payload !== 'object') return null;
  const valuesObj = (payload as Record<string, unknown>).values;
  if (!valuesObj || typeof valuesObj !== 'object') return null;
  const codeObj = (valuesObj as Record<string, unknown>)[indicatorCode];
  if (!codeObj || typeof codeObj !== 'object') return null;
  const ethSeries = (codeObj as Record<string, unknown>).ETH;
  if (!ethSeries || typeof ethSeries !== 'object') return null;

  const yearSet = new Set(years);
  const points: MacroSeriesPoint[] = [];
  for (const [yearKey, rawVal] of Object.entries(ethSeries as Record<string, unknown>)) {
    const year = Number.parseInt(yearKey, 10);
    if (!yearSet.has(year)) continue;
    const val = typeof rawVal === 'number' ? rawVal : Number.NaN;
    if (!Number.isFinite(val)) continue;
    points.push({
      year,
      value: Number(val.toFixed(1)),
      ...(year >= currentYear ? { isForecast: true } : {}),
    });
  }
  if (points.length === 0) return null;

  points.sort((a, b) => a.year - b.year);
  const current = points.find((p) => p.year === currentYear) ?? points[points.length - 1];
  return {
    id: `IMF:${indicatorCode}`,
    source: 'IMF',
    label,
    unit: '%',
    latestYear: current.year,
    latestValue: current.value,
    points,
    updatedAt: null,
    url: `https://www.imf.org/external/datamapper/${encodeURIComponent(indicatorCode)}@WEO/ETH`,
  };
}

export function parseFewsNetPrices(payload: unknown, limit = 8): FewsPriceItem[] {
  if (!payload || typeof payload !== 'object') return [];
  const results = (payload as Record<string, unknown>).results;
  if (!Array.isArray(results)) return [];

  const deduped = new Map<string, FewsPriceItem>();
  for (const raw of results) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    if (String(row.data_usage_policy ?? 'Public').toLowerCase() !== 'public') continue;
    const market = collapseWhitespace(row.market);
    const product = collapseWhitespace(row.product);
    const periodDate = collapseWhitespace(row.period_date);
    const value = typeof row.value === 'number' ? row.value : Number.NaN;
    if (!market || !product || !/^\d{4}-\d{2}-\d{2}$/.test(periodDate) || !Number.isFinite(value) || value <= 0) {
      continue;
    }

    const usdRaw = row.common_currency_price;
    const usdValue = typeof usdRaw === 'number' && Number.isFinite(usdRaw) && usdRaw > 0
      ? Number(usdRaw.toFixed(2))
      : null;
    const yoyRaw = row.pct_change_from_one_year_ago;
    const pctChangeYoY = typeof yoyRaw === 'number' && Number.isFinite(yoyRaw)
      ? Number(yoyRaw.toFixed(1))
      : null;

    const item: FewsPriceItem = {
      source: 'FEWS NET',
      market,
      admin1: collapseWhitespace(row.admin_1) || 'Ethiopia',
      product,
      priceType: collapseWhitespace(row.price_type) || 'Retail',
      unit: collapseWhitespace(row.unit) || 'kg',
      currency: collapseWhitespace(row.currency) || 'ETB',
      value: Number(value.toFixed(1)),
      usdValue,
      pctChangeYoY,
      periodDate,
      isStaple: row.is_staple_food === true,
      url: 'https://fdw.fews.net/api/marketpricefacts/?country_code=ET',
    };

    const key = `${item.market.toLowerCase()}|${item.product.toLowerCase()}`;
    const existing = deduped.get(key);
    if (!existing || item.periodDate > existing.periodDate) {
      deduped.set(key, item);
    }
  }

  return [...deduped.values()]
    .sort((a, b) => {
      // Latest period first, then staple foods, then Addis Ababa markets.
      const dateCmp = b.periodDate.localeCompare(a.periodDate);
      if (dateCmp !== 0) return dateCmp;
      if (a.isStaple !== b.isStaple) return a.isStaple ? -1 : 1;
      const aAddis = a.admin1.toLowerCase().includes('addis') ? 1 : 0;
      const bAddis = b.admin1.toLowerCase().includes('addis') ? 1 : 0;
      return bAddis - aAddis || a.product.localeCompare(b.product);
    })
    .slice(0, Math.max(1, limit));
}

export function parseReliefWebReports(payload: unknown, limit = 6): ReliefWebReport[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as Record<string, unknown>).data;
  if (!Array.isArray(data)) return [];

  const items: ReliefWebReport[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const fields = row.fields && typeof row.fields === 'object' ? (row.fields as Record<string, unknown>) : null;
    if (!fields) continue;
    const id = collapseWhitespace(row.id != null ? String(row.id) : '');
    const title = collapseWhitespace(fields.title);
    const url = safeIntelUrl(fields.url);
    const dateObj = fields.date && typeof fields.date === 'object' ? (fields.date as Record<string, unknown>) : null;
    const publishedAt = parseIsoDate(dateObj?.created) ?? parseIsoDate(dateObj?.original);
    if (!id || !title || !url || !publishedAt) continue;
    const sourcesArr = Array.isArray(fields.source) ? fields.source : [];
    const firstSource = sourcesArr[0] && typeof sourcesArr[0] === 'object'
      ? collapseWhitespace((sourcesArr[0] as Record<string, unknown>).shortname ?? (sourcesArr[0] as Record<string, unknown>).name)
      : null;

    items.push({
      id,
      source: 'ReliefWeb',
      title: title.slice(0, 180),
      publishedAt,
      primarySource: firstSource || null,
      url,
    });
  }

  return items
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, Math.max(1, limit));
}

async function fetchJson(url: string, timeoutMs = INTEL_TIMEOUT_MS): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'ZenaBrief/1.0 (+https://zena-brief.vercel.app)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function isGlobalIntelSnapshot(value: unknown): value is GlobalIntelSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.fetchedAt === 'string' &&
    obj.country === 'ETH' &&
    Array.isArray(obj.docs) &&
    Array.isArray(obj.projects) &&
    Array.isArray(obj.macro) &&
    Array.isArray(obj.foodPrices) &&
    Array.isArray(obj.reliefWeb) &&
    Array.isArray(obj.sources)
  );
}

/**
 * Fetches verified, public Ethiopia intelligence from World Bank, IMF DataMapper,
 * FEWS NET FDW, and optional ReliefWeb v2 (strictly gated on an approved appname).
 */
export async function fetchGlobalIntel(opts: { appName?: string; now?: Date } = {}): Promise<GlobalIntelSnapshot> {
  const now = opts.now ?? new Date();
  const currentYear = now.getUTCFullYear();
  const fewsStartDate = `${currentYear - 1}-06-01`;
  const appName = (opts.appName ?? process.env.RELIEFWEB_APPNAME ?? '').trim();

  const wbDocsUrl =
    'https://search.worldbank.org/api/v2/wds?format=json&count_exact=Ethiopia&rows=6&os=0&sort=docdt&order=desc&fl=id,docna,docty,docdt,last_modified_date,url,pdfurl,display_title';
  const wbProjectsUrl =
    'https://search.worldbank.org/api/v2/projects?format=json&countrycode=ET&rows=6&os=0&fl=id,project_name,boardapprovaldate,totalamt,url,status,project_abstract';
  const wbCpiUrl =
    'https://api.worldbank.org/v2/country/ETH/indicator/FP.CPI.TOTL.ZG?format=json&per_page=5&mrv=5';
  const wbGdpUrl =
    'https://api.worldbank.org/v2/country/ETH/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=5&mrv=5';
  const imfCpiUrl =
    `https://www.imf.org/external/datamapper/api/v1/PCPIPCH/ETH?periods=${currentYear - 2},${currentYear - 1},${currentYear},${currentYear + 1}`;
  const imfGdpUrl =
    `https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/ETH?periods=${currentYear - 2},${currentYear - 1},${currentYear},${currentYear + 1}`;
  const fewsUrl =
    `https://fdw.fews.net/api/marketpricefacts/?country_code=ET&start_date=${fewsStartDate}&format=json&page_size=25`;

  const reliefPromise: Promise<{ status: IntelSourceStatus; items: ReliefWebReport[]; note?: string }> = appName
    ? fetchJson(
        `https://api.reliefweb.int/v2/reports?appname=${encodeURIComponent(appName)}&query[value]=Ethiopia&query[operator]=AND&filter[field]=country.iso3&filter[value]=ETH&limit=6&sort[]=date:desc&fields[include][]=title&fields[include][]=url&fields[include][]=date&fields[include][]=source`,
        INTEL_TIMEOUT_MS,
      )
        .then((payload) => ({ status: 'ok' as const, items: parseReliefWebReports(payload, 6) }))
        .catch((err: unknown) => ({
          status: 'error' as const,
          items: [],
          note: err instanceof Error ? err.message : 'ReliefWeb request failed',
        }))
    : Promise.resolve({
        status: 'awaiting_appname' as const,
        items: [],
        note: 'Set RELIEFWEB_APPNAME after approval at apidoc.reliefweb.int',
      });

  const [wbDocsRes, wbProjRes, wbCpiRes, wbGdpRes, imfCpiRes, imfGdpRes, fewsRes, reliefRes] =
    await Promise.allSettled([
      fetchJson(wbDocsUrl),
      fetchJson(wbProjectsUrl),
      fetchJson(wbCpiUrl),
      fetchJson(wbGdpUrl),
      fetchJson(imfCpiUrl),
      fetchJson(imfGdpUrl),
      fetchJson(fewsUrl, 8000),
      reliefPromise,
    ]);

  const docs = wbDocsRes.status === 'fulfilled' ? parseWorldBankDocs(wbDocsRes.value, 6) : [];
  const projects = wbProjRes.status === 'fulfilled' ? parseWorldBankProjects(wbProjRes.value, 6) : [];

  const macro: MacroIndicator[] = [];
  if (wbCpiRes.status === 'fulfilled') {
    const parsed = parseWorldBankIndicator(wbCpiRes.value, 'FP.CPI.TOTL.ZG', 'CPI Inflation (World Bank)', 5);
    if (parsed) macro.push(parsed);
  }
  if (wbGdpRes.status === 'fulfilled') {
    const parsed = parseWorldBankIndicator(wbGdpRes.value, 'NY.GDP.MKTP.KD.ZG', 'Real GDP Growth (World Bank)', 5);
    if (parsed) macro.push(parsed);
  }
  const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];
  if (imfCpiRes.status === 'fulfilled') {
    const parsed = parseImfSeries(imfCpiRes.value, 'PCPIPCH', 'CPI Inflation Forecast (IMF WEO)', years, currentYear);
    if (parsed) macro.push(parsed);
  }
  if (imfGdpRes.status === 'fulfilled') {
    const parsed = parseImfSeries(imfGdpRes.value, 'NGDP_RPCH', 'Real GDP Growth Forecast (IMF WEO)', years, currentYear);
    if (parsed) macro.push(parsed);
  }

  const foodPrices = fewsRes.status === 'fulfilled' ? parseFewsNetPrices(fewsRes.value, 8) : [];
  const reliefOutcome =
    reliefRes.status === 'fulfilled'
      ? reliefRes.value
      : { status: 'error' as const, items: [] as ReliefWebReport[], note: 'ReliefWeb error' };

  const wbMacroCount = macro.filter((m) => m.source === 'World Bank').length;
  const imfMacroCount = macro.filter((m) => m.source === 'IMF').length;

  const sources: GlobalIntelSourceHealth[] = [
    {
      key: 'worldBankDocs',
      label: 'World Bank Documents',
      status: wbDocsRes.status === 'fulfilled' ? 'ok' : 'error',
      count: docs.length,
      attribution: 'World Bank Open Documents (WDS)',
      ...(wbDocsRes.status === 'rejected' ? { note: wbDocsRes.reason instanceof Error ? wbDocsRes.reason.message : 'Failed' } : {}),
    },
    {
      key: 'worldBankProjects',
      label: 'World Bank Projects',
      status: wbProjRes.status === 'fulfilled' ? 'ok' : 'error',
      count: projects.length,
      attribution: 'World Bank Projects API',
      ...(wbProjRes.status === 'rejected' ? { note: wbProjRes.reason instanceof Error ? wbProjRes.reason.message : 'Failed' } : {}),
    },
    {
      key: 'worldBankMacro',
      label: 'World Bank Macro Indicators',
      status: wbMacroCount > 0 ? 'ok' : 'error',
      count: wbMacroCount,
      attribution: 'World Bank Development Indicators (CC BY 4.0)',
    },
    {
      key: 'imfMacro',
      label: 'IMF DataMapper WEO',
      status: imfMacroCount > 0 ? 'ok' : 'error',
      count: imfMacroCount,
      attribution: 'IMF World Economic Outlook DataMapper',
    },
    {
      key: 'fewsNet',
      label: 'FEWS NET Market Prices',
      status: fewsRes.status === 'fulfilled' ? 'ok' : 'error',
      count: foodPrices.length,
      attribution: 'FEWS NET Data Warehouse (Public)',
      ...(fewsRes.status === 'rejected' ? { note: fewsRes.reason instanceof Error ? fewsRes.reason.message : 'Failed' } : {}),
    },
    {
      key: 'reliefWeb',
      label: 'ReliefWeb Humanitarian API v2',
      status: reliefOutcome.status,
      count: reliefOutcome.items.length,
      attribution: 'UN OCHA ReliefWeb API v2',
      ...(reliefOutcome.note ? { note: reliefOutcome.note } : {}),
    },
  ];

  return {
    fetchedAt: now.toISOString(),
    country: 'ETH',
    docs,
    projects,
    macro,
    foodPrices,
    reliefWeb: reliefOutcome.items,
    sources,
    attribution: [
      'World Bank Open Data & Projects',
      'IMF DataMapper (WEO)',
      'FEWS NET Public Market Prices',
      ...(reliefOutcome.status === 'ok' ? ['UN OCHA ReliefWeb'] : []),
    ],
  };
}
