import { NextResponse } from 'next/server';
import {
  FX_PAIR_LIST,
  type FxPairCode,
  type LiveFxPair,
  type MarketsApiResponse,
} from '@/lib/markets-data';
import {
  buildBankSpreadRows,
  buildSeriesFromCbe,
  parseBoaRatesHtml,
  parseCbeHistory,
  parseDashenRatesHtml,
  parseFrankfurterV2,
  parseZemenRatesHtml,
} from '@/lib/markets-parse';

export const dynamic = 'force-dynamic';

const CACHE_TTL_MS = 15 * 60_000;
let cachedPayload: { data: MarketsApiResponse; fetchedAt: number } | null = null;

const PAIR_LABELS: Record<FxPairCode, string> = {
  'USD/ETB': 'US Dollar',
  'EUR/ETB': 'Euro',
  'GBP/ETB': 'British Pound',
};

const FETCH_HEADERS = {
  Accept: 'application/json,text/html;q=0.9,*/*;q=0.8',
  'User-Agent': 'Mozilla/5.0 (compatible; ZenaBriefBot/1.0; +https://zena-brief.vercel.app)',
};

async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchText(url: string, timeoutMs = 8000): Promise<string> {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export async function GET() {
  const now = Date.now();
  if (cachedPayload && now - cachedPayload.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json(cachedPayload.data, {
      headers: {
        'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
      },
    });
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const startIso = isoDaysAgo(35);

  const [cbeRes, cbeLatestRes, dashenRes, zemenRes, boaRes, ffRes] = await Promise.allSettled([
    fetchJson('https://combanketh.et/cbeapi/daily-exchange-rates?_limit=30&_sort=Date:DESC', 8500),
    fetchJson('https://combanketh.et/cbeapi/daily-exchange-rates?_limit=1&_sort=Date:DESC', 6000),
    fetchText('https://dashenbanksc.com/daily-exchange-rates/', 7500),
    fetchText('https://www.zemenbank.com/exchange-rates', 7500),
    fetchText('https://www.bankofabyssinia.com/exchange-rate-2/', 7500),
    fetchJson(
      `https://api.frankfurter.dev/v2/rates?base=USD&quotes=ETB,EUR,GBP&from=${startIso}&to=${todayIso}`,
      7500,
    ),
  ]);

  const cbeDays = cbeRes.status === 'fulfilled' ? parseCbeHistory(cbeRes.value) : [];
  const cbeLatestParsed = cbeLatestRes.status === 'fulfilled' ? parseCbeHistory(cbeLatestRes.value) : [];
  const latestCbeDay =
    cbeDays.length > 0
      ? cbeDays[cbeDays.length - 1]
      : cbeLatestParsed.length > 0
        ? cbeLatestParsed[cbeLatestParsed.length - 1]
        : null;
  const dashenRates = dashenRes.status === 'fulfilled' ? parseDashenRatesHtml(dashenRes.value) : {};
  const zemenRates = zemenRes.status === 'fulfilled' ? parseZemenRatesHtml(zemenRes.value) : {};
  const boaParsed = boaRes.status === 'fulfilled' ? parseBoaRatesHtml(boaRes.value) : { date: null, rates: {} };
  const ffSeries = ffRes.status === 'fulfilled' ? parseFrankfurterV2(ffRes.value) : null;

  const sourcesOnline: string[] = [];
  if (latestCbeDay) sourcesOnline.push('CBE Official API');
  if (Object.keys(dashenRates).length > 0) sourcesOnline.push('Dashen Bank');
  if (Object.keys(zemenRates).length > 0) sourcesOnline.push('Zemen Bank');
  if (Object.keys(boaParsed.rates).length > 0) sourcesOnline.push('Bank of Abyssinia');
  if (ffSeries && ffSeries['USD/ETB'].length > 0) sourcesOnline.push('Frankfurter Central Bank Ref');

  const pairs = {} as Record<FxPairCode, LiveFxPair>;
  let hasAnyData = false;

  for (const code of FX_PAIR_LIST) {
    const cbeSeries = buildSeriesFromCbe(cbeDays, code);
    const refSeries = ffSeries?.[code] ?? [];
    const chosenSeries = cbeSeries.length >= 2 ? cbeSeries : refSeries;
    const seriesSource =
      cbeSeries.length >= 2
        ? 'CBE Official API'
        : refSeries.length > 0
          ? 'Frankfurter Central Bank Ref'
          : 'Unavailable';

    const cbeLatest = latestCbeDay?.rates[code];
    const dashenLatest = dashenRates[code];
    const zemenLatest = zemenRates[code];
    const boaLatest = boaParsed.rates[code];

    const spreads = buildBankSpreadRows(code, {
      ...(cbeLatest && latestCbeDay
        ? { cbe: { date: latestCbeDay.date, buy: cbeLatest.buy, sell: cbeLatest.sell } }
        : {}),
      ...(dashenLatest ? { dashen: dashenLatest } : {}),
      ...(zemenLatest ? { zemen: zemenLatest } : {}),
      ...(boaLatest ? { boa: { date: boaParsed.date, buy: boaLatest.buy, sell: boaLatest.sell } } : {}),
      fallbackDate: latestCbeDay?.date ?? boaParsed.date ?? todayIso,
    });

    const latestFromSeries = chosenSeries.length > 0 ? chosenSeries[chosenSeries.length - 1] : null;
    const spot = cbeLatest?.mid ?? spreads[0]?.buy ?? latestFromSeries?.value ?? null;
    const asOf = latestCbeDay?.date ?? boaParsed.date ?? latestFromSeries?.date ?? todayIso;

    if (chosenSeries.length > 0 || spreads.length > 0) hasAnyData = true;

    pairs[code] = {
      code,
      label: PAIR_LABELS[code],
      series: chosenSeries,
      seriesSource,
      spreads,
      spot,
      asOf,
    };
  }

  if (!hasAnyData) {
    if (cachedPayload) {
      return NextResponse.json(cachedPayload.data, {
        headers: { 'Cache-Control': 'public, s-maxage=120' },
      });
    }
    return NextResponse.json(
      { ok: false, error: 'Live public FX feeds are temporarily unavailable.' },
      { status: 503 },
    );
  }

  const payload: MarketsApiResponse = {
    ok: true,
    updatedAt: new Date().toISOString(),
    asOf: latestCbeDay?.date ?? boaParsed.date ?? pairs['USD/ETB'].asOf,
    sourcesOnline,
    pairs,
  };

  cachedPayload = { data: payload, fetchedAt: now };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
    },
  });
}
