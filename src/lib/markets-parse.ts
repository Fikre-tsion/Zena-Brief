import type { BankSpreadRow, FxPairCode, FxSeriesPoint } from './markets-data';

const TARGET_CODES: ReadonlyArray<FxPairCode> = ['USD/ETB', 'EUR/ETB', 'GBP/ETB'];

const CODE_TO_PAIR: Record<string, FxPairCode> = {
  USD: 'USD/ETB',
  EUR: 'EUR/ETB',
  GBP: 'GBP/ETB',
};

export interface ParsedCbeDay {
  date: string;
  rates: Partial<Record<FxPairCode, { buy: number; sell: number; mid: number }>>;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function isSaneRate(code: FxPairCode, val: number): boolean {
  if (!Number.isFinite(val) || val <= 0) return false;
  if (code === 'USD/ETB') return val > 50 && val < 500;
  if (code === 'EUR/ETB') return val > 50 && val < 600;
  return val > 60 && val < 700;
}

/** Parses official Commercial Bank of Ethiopia Strapi JSON exchange-rate rows. */
export function parseCbeHistory(payload: unknown): ParsedCbeDay[] {
  if (!Array.isArray(payload)) return [];
  const days: ParsedCbeDay[] = [];

  for (const row of payload) {
    if (!row || typeof row !== 'object') continue;
    const rec = row as { Date?: unknown; ExchangeRate?: unknown };
    const date = typeof rec.Date === 'string' ? rec.Date.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(rec.ExchangeRate)) continue;

    const rates: ParsedCbeDay['rates'] = {};
    for (const item of rec.ExchangeRate) {
      if (!item || typeof item !== 'object') continue;
      const e = item as {
        cashBuying?: unknown;
        cashSelling?: unknown;
        transactionalBuying?: unknown;
        transactionalSelling?: unknown;
        currency?: { CurrencyCode?: unknown };
      };
      const rawCode = typeof e.currency?.CurrencyCode === 'string' ? e.currency.CurrencyCode.toUpperCase() : '';
      const pair = CODE_TO_PAIR[rawCode];
      if (!pair) continue;

      const rawBuy = Number(e.cashBuying) > 0 ? Number(e.cashBuying) : Number(e.transactionalBuying);
      const rawSell = Number(e.cashSelling) > 0 ? Number(e.cashSelling) : Number(e.transactionalSelling);
      if (!isSaneRate(pair, rawBuy) || !isSaneRate(pair, rawSell) || rawSell < rawBuy) continue;

      rates[pair] = {
        buy: round4(rawBuy),
        sell: round4(rawSell),
        mid: round4((rawBuy + rawSell) / 2),
      };
    }

    if (Object.keys(rates).length > 0) {
      days.push({ date, rates });
    }
  }

  // Sort chronologically oldest -> newest and dedupe by date (keep latest entry).
  const byDate = new Map<string, ParsedCbeDay>();
  for (const d of days) byDate.set(d.date, d);
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function buildSeriesFromCbe(
  days: readonly ParsedCbeDay[],
  pair: FxPairCode,
): FxSeriesPoint[] {
  const out: FxSeriesPoint[] = [];
  for (const d of days) {
    const r = d.rates[pair];
    if (!r) continue;
    out.push({
      date: d.date,
      value: r.mid,
      buy: r.buy,
      sell: r.sell,
    });
  }
  return out;
}

/** Parses Dashen Bank's public daily exchange rate HTML table. */
export function parseDashenRatesHtml(
  html: string,
): Partial<Record<FxPairCode, { buy: number; sell: number }>> {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ');
  const specs: Array<{ pair: FxPairCode; re: RegExp }> = [
    { pair: 'USD/ETB', re: /US\s+Dollar\s+(\d{2,3}\.\d{2,4})\s+(\d{2,3}\.\d{2,4})/i },
    { pair: 'EUR/ETB', re: /Euro\s+(\d{2,3}\.\d{2,4})\s+(\d{2,3}\.\d{2,4})/i },
    { pair: 'GBP/ETB', re: /(?:Pound\s+Sterling|British\s+Pound)\s+(\d{2,3}\.\d{2,4})\s+(\d{2,3}\.\d{2,4})/i },
  ];
  const out: Partial<Record<FxPairCode, { buy: number; sell: number }>> = {};
  for (const { pair, re } of specs) {
    const m = text.match(re);
    if (!m) continue;
    const buy = Number(m[1]);
    const sell = Number(m[2]);
    if (isSaneRate(pair, buy) && isSaneRate(pair, sell) && sell >= buy) {
      out[pair] = { buy: round4(buy), sell: round4(sell) };
    }
  }
  return out;
}

/** Parses Bank of Abyssinia's public Cash Rates HTML section (first matching Cash Rates table). */
export function parseBoaRatesHtml(
  html: string,
): { date: string | null; rates: Partial<Record<FxPairCode, { buy: number; sell: number }>> } {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ');
  const cashIdx = text.search(/Cash\s+Rates/i);
  const scope = cashIdx >= 0 ? text.slice(Math.max(0, cashIdx - 60), cashIdx + 650) : text;

  let date: string | null = null;
  const dm = scope.match(
    /(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})/i,
  );
  if (dm) {
    const parsed = Date.parse(`${dm[1]} ${dm[2]}, ${dm[3]} UTC`);
    if (Number.isFinite(parsed)) {
      date = new Date(parsed).toISOString().slice(0, 10);
    }
  }

  const rates: Partial<Record<FxPairCode, { buy: number; sell: number }>> = {};
  for (const [iso, pair] of Object.entries(CODE_TO_PAIR)) {
    const m = scope.match(new RegExp(`\\b${iso}\\s+(\\d{2,3}\\.\\d{2,4})\\s+(\\d{2,3}\\.\\d{2,4})`, 'i'));
    if (!m) continue;
    const buy = Number(m[1]);
    const sell = Number(m[2]);
    if (isSaneRate(pair, buy) && isSaneRate(pair, sell) && sell >= buy) {
      rates[pair] = { buy: round4(buy), sell: round4(sell) };
    }
  }

  return { date, rates };
}

/** Parses Frankfurter v2 central-bank time series (base=USD&quotes=ETB,EUR,GBP). */
export function parseFrankfurterV2(
  payload: unknown,
): Record<FxPairCode, FxSeriesPoint[]> {
  const out: Record<FxPairCode, FxSeriesPoint[]> = {
    'USD/ETB': [],
    'EUR/ETB': [],
    'GBP/ETB': [],
  };
  if (!Array.isArray(payload)) return out;

  const byDate = new Map<string, { ETB?: number; EUR?: number; GBP?: number }>();
  for (const row of payload) {
    if (!row || typeof row !== 'object') continue;
    const rec = row as { date?: unknown; quote?: unknown; rate?: unknown };
    const date = typeof rec.date === 'string' ? rec.date.slice(0, 10) : '';
    const quote = typeof rec.quote === 'string' ? rec.quote.toUpperCase() : '';
    const rate = Number(rec.rate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(rate) || rate <= 0) continue;
    const entry = byDate.get(date) ?? {};
    if (quote === 'ETB' || quote === 'EUR' || quote === 'GBP') entry[quote] = rate;
    byDate.set(date, entry);
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
  for (const date of sortedDates) {
    const e = byDate.get(date)!;
    if (!e.ETB) continue;
    if (isSaneRate('USD/ETB', e.ETB)) {
      out['USD/ETB'].push({ date, value: round4(e.ETB) });
    }
    if (e.EUR && e.EUR > 0) {
      const eurEtb = e.ETB / e.EUR;
      if (isSaneRate('EUR/ETB', eurEtb)) {
        out['EUR/ETB'].push({ date, value: round4(eurEtb) });
      }
    }
    if (e.GBP && e.GBP > 0) {
      const gbpEtb = e.ETB / e.GBP;
      if (isSaneRate('GBP/ETB', gbpEtb)) {
        out['GBP/ETB'].push({ date, value: round4(gbpEtb) });
      }
    }
  }
  return out;
}

/** Parses Zemen Bank's public exchange-rates HTML table (USD, EUR, GBP). */
export function parseZemenRatesHtml(
  html: string,
): Partial<Record<FxPairCode, { buy: number; sell: number }>> {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ');
  const specs: Array<{ pair: FxPairCode; re: RegExp }> = [
    { pair: 'USD/ETB', re: /\bUSD\s+\$?\s*US\s+Dollar\s+(\d{2,3}\.\d{2,4})\s+(\d{2,3}\.\d{2,4})/i },
    { pair: 'EUR/ETB', re: /\bEUR\s+€?\s*Euro\s+(\d{2,3}\.\d{2,4})\s+(\d{2,3}\.\d{2,4})/i },
    { pair: 'GBP/ETB', re: /\bGBP\s+£?\s*(?:Pound\s+Sterling|British\s+Pound)\s+(\d{2,3}\.\d{2,4})\s+(\d{2,3}\.\d{2,4})/i },
  ];
  const out: Partial<Record<FxPairCode, { buy: number; sell: number }>> = {};
  for (const { pair, re } of specs) {
    const m = text.match(re);
    if (!m) continue;
    const buy = Number(m[1]);
    const sell = Number(m[2]);
    if (isSaneRate(pair, buy) && isSaneRate(pair, sell) && sell >= buy) {
      out[pair] = { buy: round4(buy), sell: round4(sell) };
    }
  }
  return out;
}

export function buildBankSpreadRows(
  pair: FxPairCode,
  input: {
    cbe?: { date: string; buy: number; sell: number };
    dashen?: { buy: number; sell: number };
    zemen?: { buy: number; sell: number };
    boa?: { date: string | null; buy: number; sell: number };
    fallbackDate: string;
  },
): BankSpreadRow[] {
  const rows: BankSpreadRow[] = [];
  if (input.cbe) {
    rows.push({
      id: 'cbe',
      bank: 'CBE',
      logo: '/banks/cbe.png',
      buy: input.cbe.buy,
      sell: input.cbe.sell,
      spreadPct: Math.round(((input.cbe.sell - input.cbe.buy) / input.cbe.buy) * 10000) / 100,
      asOf: input.cbe.date,
      sourceUrl: 'https://combanketh.et/en/exchange-rate/',
    });
  }
  if (input.dashen) {
    rows.push({
      id: 'dashen',
      bank: 'Dashen Bank',
      logo: '/banks/dashen.png',
      buy: input.dashen.buy,
      sell: input.dashen.sell,
      spreadPct: Math.round(((input.dashen.sell - input.dashen.buy) / input.dashen.buy) * 10000) / 100,
      asOf: input.fallbackDate,
      sourceUrl: 'https://dashenbanksc.com/daily-exchange-rates/',
    });
  }
  if (input.zemen) {
    rows.push({
      id: 'zemen',
      bank: 'Zemen Bank',
      logo: '/banks/zemen.png',
      buy: input.zemen.buy,
      sell: input.zemen.sell,
      spreadPct: Math.round(((input.zemen.sell - input.zemen.buy) / input.zemen.buy) * 10000) / 100,
      asOf: input.fallbackDate,
      sourceUrl: 'https://www.zemenbank.com/exchange-rates',
    });
  }
  if (input.boa) {
    rows.push({
      id: 'boa',
      bank: 'Bank of Abyssinia',
      logo: '/banks/boa.png',
      buy: input.boa.buy,
      sell: input.boa.sell,
      spreadPct: Math.round(((input.boa.sell - input.boa.buy) / input.boa.buy) * 10000) / 100,
      asOf: input.boa.date ?? input.fallbackDate,
      sourceUrl: 'https://www.bankofabyssinia.com/exchange-rate-2/',
    });
  }
  // Ensure pair type check stays strict & clean.
  void TARGET_CODES.includes(pair);
  return rows;
}
