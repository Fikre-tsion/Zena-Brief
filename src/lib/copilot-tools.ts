import {
  BANK_CAPITAL_BARS,
  type BankSpreadRow,
  type FxPairCode,
  type MarketsApiResponse,
} from './markets-data';
import { isMarketsAsOfStale } from './markets-service';
import {
  ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B,
  PROPOSED_BANK_CAPITAL_FLOOR_B,
  REGULATORY_RECORDS,
  type RegulatoryRecord,
} from './regulatory-refs';

export const EXPECTED_BANKS = ['CBE', 'Dashen Bank', 'Zemen Bank', 'Bank of Abyssinia'] as const;
export const SBB96_LIMIT_PCT = 18;
export const SBB96_PENALTY_ANNUAL_PCT = 10;
export const SBB96_LATE_REPORT_FINE_ETB = 10_000;
export const SBB96_MISREPORT_FINE_ETB = 50_000;

export interface FxToolSnapshot {
  pair: FxPairCode;
  spot: number | null;
  asOf: string | null;
  stale: boolean;
  seriesSource: string;
  series: Array<{ label: string; value: number }>;
  spreads: BankSpreadRow[];
  missingBanks: string[];
}

export type CalcFxInput =
  | {
      kind: 'convert';
      amount: number;
      from: 'USD' | 'EUR' | 'GBP' | 'ETB';
      to: 'USD' | 'EUR' | 'GBP' | 'ETB';
      buyRate: number;
      sellRate: number;
      bank: string;
    }
  | {
      kind: 'sbb96_exposure';
      tier1CapitalEtb: number;
      netOpenFxEtb: number;
    }
  | {
      kind: 'spread_compare';
      pair: FxPairCode;
      spreads: BankSpreadRow[];
    };

export type CalcFxResult =
  | {
      ok: true;
      kind: 'convert';
      amountIn: number;
      from: string;
      to: string;
      buyUsed: number;
      sellUsed: number;
      midRate: number;
      buyValue: number;
      sellValue: number;
      midValue: number;
      spreadPct: number;
      bank: string;
      numbers: number[];
    }
  | {
      ok: true;
      kind: 'sbb96_exposure';
      tier1CapitalEtb: number;
      netOpenFxEtb: number;
      exposurePct: number;
      maxAllowedEtb: number;
      excessEtb: number;
      breached: boolean;
      dailyPenaltyEtb: number;
      annualizedPenaltyEtb: number;
      rectificationRule: string;
      numbers: number[];
    }
  | {
      ok: true;
      kind: 'spread_compare';
      pair: FxPairCode;
      bestBuy: BankSpreadRow | null;
      bestSell: BankSpreadRow | null;
      rows: BankSpreadRow[];
      numbers: number[];
    }
  | {
      ok: false;
      error: string;
    };

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function isPositiveFinite(n: number): boolean {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

export function extractLiveFxTool(
  markets: MarketsApiResponse | null,
  pair: FxPairCode = 'USD/ETB',
  nowMs = Date.now(),
): FxToolSnapshot {
  if (!markets) {
    return {
      pair,
      spot: null,
      asOf: null,
      stale: true,
      seriesSource: 'Unavailable',
      series: [],
      spreads: [],
      missingBanks: [...EXPECTED_BANKS],
    };
  }

  const pairData = markets.pairs[pair];
  const presentBanks = new Set(pairData.spreads.map((s) => s.bank));
  const missingBanks = EXPECTED_BANKS.filter((name) => !presentBanks.has(name));
  const stale = isMarketsAsOfStale(pairData.asOf, nowMs);
  const series = pairData.series.slice(-14).map((p) => ({
    label: p.date.slice(5), // MM-DD
    value: round2(p.value),
  }));

  return {
    pair,
    spot: pairData.spot !== null && Number.isFinite(pairData.spot) ? round2(pairData.spot) : null,
    asOf: pairData.asOf,
    stale,
    seriesSource: pairData.seriesSource,
    series,
    spreads: pairData.spreads,
    missingBanks,
  };
}

/**
 * Pure TypeScript FX, bank spread, and SBB/96/2025 regulatory math engine.
 * Zero LLM arithmetic; rejects 0, negative, NaN, Infinity, and inverted rates cleanly.
 */
export function calcFx(input: CalcFxInput): CalcFxResult {
  if (input.kind === 'convert') {
    const { amount, from, to, buyRate, sellRate, bank } = input;
    if (!isPositiveFinite(amount)) {
      return { ok: false, error: 'Amount must be a positive finite number.' };
    }
    if (!isPositiveFinite(buyRate) || !isPositiveFinite(sellRate) || sellRate < buyRate) {
      return { ok: false, error: 'Invalid bank buy/sell rates.' };
    }
    if (from === to) {
      return { ok: false, error: 'Source and target currencies must differ.' };
    }
    if (from !== 'ETB' && to !== 'ETB') {
      return { ok: false, error: 'Conversions must include ETB as source or target.' };
    }

    const midRate = round4((buyRate + sellRate) / 2);
    const spreadPct = round2(((sellRate - buyRate) / buyRate) * 100);
    // Converting FX -> ETB uses bank buying rate; ETB -> FX uses bank selling rate.
    const buyValue = from === 'ETB' ? round2(amount / sellRate) : round2(amount * buyRate);
    const sellValue = from === 'ETB' ? round2(amount / buyRate) : round2(amount * sellRate);
    const midValue = from === 'ETB' ? round2(amount / midRate) : round2(amount * midRate);

    if (![buyValue, sellValue, midValue, spreadPct].every(Number.isFinite)) {
      return { ok: false, error: 'Calculation overflow or invalid numeric result.' };
    }

    return {
      ok: true,
      kind: 'convert',
      amountIn: round2(amount),
      from,
      to,
      buyUsed: round4(buyRate),
      sellUsed: round4(sellRate),
      midRate: round4(midRate),
      buyValue,
      sellValue,
      midValue,
      spreadPct,
      bank,
      numbers: [round2(amount), round4(buyRate), round4(sellRate), round4(midRate), buyValue, sellValue, midValue, spreadPct],
    };
  }

  if (input.kind === 'sbb96_exposure') {
    const { tier1CapitalEtb, netOpenFxEtb } = input;
    if (!isPositiveFinite(tier1CapitalEtb)) {
      return { ok: false, error: 'Tier 1 capital must be greater than zero.' };
    }
    if (typeof netOpenFxEtb !== 'number' || !Number.isFinite(netOpenFxEtb)) {
      return { ok: false, error: 'Net open FX position must be a finite number.' };
    }

    const absOpen = Math.abs(netOpenFxEtb);
    const exposurePct = round2((absOpen / tier1CapitalEtb) * 100);
    const maxAllowedEtb = round2(tier1CapitalEtb * (SBB96_LIMIT_PCT / 100));
    const excessEtb = round2(Math.max(0, absOpen - maxAllowedEtb));
    const breached = excessEtb > 0;
    const annualizedPenaltyEtb = breached ? round2(excessEtb * (SBB96_PENALTY_ANNUAL_PCT / 100)) : 0;
    const dailyPenaltyEtb = breached ? round2(annualizedPenaltyEtb / 365) : 0;

    return {
      ok: true,
      kind: 'sbb96_exposure',
      tier1CapitalEtb: round2(tier1CapitalEtb),
      netOpenFxEtb: round2(netOpenFxEtb),
      exposurePct,
      maxAllowedEtb,
      excessEtb,
      breached,
      dailyPenaltyEtb,
      annualizedPenaltyEtb,
      rectificationRule:
        'SBB/96/2025 Art. 5(5.1) & Art. 8/12: square excess by close of next business day; 10% annualized penalty on uncorrected excess.',
      numbers: [
        round2(tier1CapitalEtb),
        round2(netOpenFxEtb),
        exposurePct,
        SBB96_LIMIT_PCT,
        maxAllowedEtb,
        excessEtb,
        dailyPenaltyEtb,
        annualizedPenaltyEtb,
        SBB96_PENALTY_ANNUAL_PCT,
        SBB96_LATE_REPORT_FINE_ETB,
        SBB96_MISREPORT_FINE_ETB,
      ],
    };
  }

  // spread_compare
  const validRows = input.spreads.filter(
    (r) => isPositiveFinite(r.buy) && isPositiveFinite(r.sell) && r.sell >= r.buy,
  );
  if (validRows.length === 0) {
    return { ok: false, error: `No valid bank quotes currently available for ${input.pair}.` };
  }
  const bestBuy = [...validRows].sort((a, b) => b.buy - a.buy)[0] ?? null; // highest ETB paid when selling FX
  const bestSell = [...validRows].sort((a, b) => a.sell - b.sell)[0] ?? null; // lowest ETB charged when buying FX
  const numbers: number[] = [];
  for (const r of validRows) {
    numbers.push(round2(r.buy), round2(r.sell), round2(r.spreadPct));
  }
  return {
    ok: true,
    kind: 'spread_compare',
    pair: input.pair,
    bestBuy,
    bestSell,
    rows: validRows,
    numbers,
  };
}

export interface BankCapitalToolResult {
  banks: typeof BANK_CAPITAL_BARS;
  activeUniversalFloorB: number;
  proposedFloorB: number;
  proposalStatus: 'proposed_draft';
  note: string;
  numbers: number[];
}

export function getBankCapitalTool(includeCbe = true): BankCapitalToolResult {
  const banks = includeCbe ? BANK_CAPITAL_BARS : BANK_CAPITAL_BARS.filter((b) => b.id !== 'cbe');
  const numbers = [
    ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B,
    PROPOSED_BANK_CAPITAL_FLOOR_B,
    ...banks.map((b) => b.capitalB),
  ];
  return {
    banks,
    activeUniversalFloorB: ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B,
    proposedFloorB: PROPOSED_BANK_CAPITAL_FLOOR_B,
    proposalStatus: 'proposed_draft',
    note:
      'Active universal paid-up capital floor remains 5B ETB. The 15B ETB figure is a PROPOSED DRAFT (not yet effective universally); existing banks follow SBB/95/2025 risk-based adequacy ratios.',
    numbers,
  };
}

/**
 * Parses common FX conversion or SBB/96/2025 exposure inputs from natural text or `/calc`.
 * Returns null if no numeric calculation was explicitly requested.
 */
export function parseCalcQuery(raw: string):
  | { kind: 'convert'; amount: number; currency: 'USD' | 'EUR' | 'GBP'; toEtb: boolean }
  | { kind: 'sbb96_exposure'; tier1B: number; openFxB: number }
  | null {
  const text = raw.replace(/,/g, '').trim();
  const sbbMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:b|bn|billion)?\s*(?:tier\s*1|cap(?:ital)?)\D+(\d+(?:\.\d+)?)\s*(?:b|bn|billion)?/i);
  if (/sbb\/?96|exposure|penalt/i.test(text) && sbbMatch) {
    const tier1B = Number.parseFloat(sbbMatch[1]);
    const openFxB = Number.parseFloat(sbbMatch[2]);
    if (Number.isFinite(tier1B) && Number.isFinite(openFxB)) {
      return { kind: 'sbb96_exposure', tier1B, openFxB };
    }
  }

  const fxMatch = text.match(/(\d+(?:\.\d+)?)\s*(usd|eur|gbp|etb|birr)\b/i);
  if (fxMatch) {
    const amount = Number.parseFloat(fxMatch[1]);
    const unit = fxMatch[2].toUpperCase();
    if (!Number.isFinite(amount)) return null;
    if (unit === 'ETB' || unit === 'BIRR') {
      const target = /\beur\b/i.test(text) ? 'EUR' : /\bgbp\b/i.test(text) ? 'GBP' : 'USD';
      return { kind: 'convert', amount, currency: target, toEtb: false };
    }
    return { kind: 'convert', amount, currency: unit as 'USD' | 'EUR' | 'GBP', toEtb: true };
  }

  return null;
}

export function detectFxPair(raw: string): FxPairCode {
  if (/\beur\b|euro/i.test(raw)) return 'EUR/ETB';
  if (/\bgbp\b|pound/i.test(raw)) return 'GBP/ETB';
  return 'USD/ETB';
}

export function collectFactNumbers(args: {
  fx?: FxToolSnapshot | null;
  calc?: CalcFxResult | null;
  capital?: BankCapitalToolResult | null;
  regulatory?: readonly RegulatoryRecord[];
}): number[] {
  const nums: number[] = [
    SBB96_LIMIT_PCT,
    SBB96_PENALTY_ANNUAL_PCT,
    ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B,
    PROPOSED_BANK_CAPITAL_FLOOR_B,
    100, // 100% service exporter retention in FXD/04/2026
    7, 9, 11, // SBB/95/2025 summary CET1/Tier1/Total ratios
  ];
  if (args.fx) {
    if (args.fx.spot !== null) nums.push(args.fx.spot);
    for (const pt of args.fx.series) nums.push(pt.value);
    for (const sp of args.fx.spreads) nums.push(sp.buy, sp.sell, sp.spreadPct);
  }
  if (args.calc?.ok) {
    nums.push(...args.calc.numbers);
  }
  if (args.capital) {
    nums.push(...args.capital.numbers);
  }
  if (args.regulatory?.length) {
    for (const r of args.regulatory) {
      for (const m of r.summary.matchAll(/\d+(?:\.\d+)?/g)) {
        const val = Number.parseFloat(m[0]);
        if (Number.isFinite(val)) nums.push(val);
      }
    }
  }
  return nums.filter(Number.isFinite);
}

export function buildFxdAmendmentChecklist(): Array<{ label: string; detail: string; tone: 'neutral' | 'ok' | 'warn' }> {
  const fxd01 = REGULATORY_RECORDS.find((r) => r.code === 'FXD/01/2024');
  const fxd04 = REGULATORY_RECORDS.find((r) => r.code === 'FXD/04/2026');
  const fxd05 = REGULATORY_RECORDS.find((r) => r.code === 'FXD/05/2026');
  return [
    {
      label: `${fxd01?.code ?? 'FXD/01/2024'} (Amended)`,
      detail: '2024 base FX framework — read with amendments.',
      tone: 'neutral',
    },
    {
      label: `${fxd04?.code ?? 'FXD/04/2026'} (Active · Feb 2026)`,
      detail: '100% service exporter retention, forward FX, bank-delegated remittances.',
      tone: 'ok',
    },
    {
      label: `${fxd05?.code ?? 'FXD/05/2026'} (Latest · May 2026)`,
      detail: 'Bank-approved LC/CAD on acceptance & pro-rata LC fees.',
      tone: 'ok',
    },
  ];
}
