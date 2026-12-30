export interface SeriesPoint {
  label: string;
  value: number;
}

export interface ScenarioPoint {
  label: string;
  base: number;
  low1: number;
  high1: number;
  low2: number;
  high2: number;
}

export interface LineScenarioSummary {
  min: number;
  max: number;
  mean: number;
  first: number;
  last: number;
  delta: number;
  deltaPct: number;
  rangePct: number;
  dailyVolPct: number;
  domainMin: number;
  domainMax: number;
  zoomedRange: boolean;
  horizonSteps: number;
  scenarioPoints: ScenarioPoint[];
  hasScenario: boolean;
  headline: string;
  subtitle: string;
}

export interface SpreadBankRow {
  bank: string;
  buy: number;
  sell: number;
  spreadPct: number;
}

export interface SpreadOpportunitySummary {
  rows: Array<SpreadBankRow & { gapEtb: number; isBestBuy: boolean; isBestSell: boolean; isTightest: boolean }>;
  bestBuy: SpreadBankRow;
  worstBuy: SpreadBankRow;
  bestSell: SpreadBankRow;
  worstSell: SpreadBankRow;
  tightest: SpreadBankRow;
  widest: SpreadBankRow;
  sellGainPer1k: number;
  buySavePer1k: number;
  minRate: number;
  maxRate: number;
  headline: string;
  subtitle: string;
}

export interface CapitalGapRow {
  label: string;
  value: number;
  note?: string;
  gapToTarget: number;
  gapToActive: number;
  meetsActive: boolean;
  meetsTarget: boolean;
  yearsAt10: number | null;
  yearsAt20: number | null;
  yearsAt30: number | null;
}

export interface CapitalGapSummary {
  rows: CapitalGapRow[];
  totalB: number;
  clearedTargetCount: number;
  clearedActiveCount: number;
  medianShortfallB: number;
  maxVal: number;
  headline: string;
  subtitle: string;
}

export function formatSignedPct(val: number, digits = 2): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}%`;
}

export function formatSignedEtb(val: number, digits = 1): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}`;
}

/** Smooth Catmull-Rom -> cubic Bezier SVG path so trends look FT/Bloomberg-smooth without overshooting flat lines. */
export function buildSmoothPath(coords: ReadonlyArray<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  if (coords.length === 2) {
    return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)} L ${coords[1].x.toFixed(2)} ${coords[1].y.toFixed(2)}`;
  }

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Pure deterministic analytics & IMF-style volatility sensitivity fan for observed FX series.
 * NEVER fabricates a forecast: scenario cones derive strictly from observed log-return drift
 * and sample standard deviation (σ) across the input points.
 */
export function computeLineScenario(
  points: readonly SeriesPoint[],
  unit: string,
  title: string,
): LineScenarioSummary {
  const safePts = points.filter((p) => Number.isFinite(p.value) && p.value > 0);
  if (safePts.length === 0) {
    return {
      min: 0,
      max: 0,
      mean: 0,
      first: 0,
      last: 0,
      delta: 0,
      deltaPct: 0,
      rangePct: 0,
      dailyVolPct: 0,
      domainMin: 0,
      domainMax: 1,
      zoomedRange: false,
      horizonSteps: 0,
      scenarioPoints: [],
      hasScenario: false,
      headline: title,
      subtitle: unit,
    };
  }

  const vals = safePts.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const mean = vals.reduce((acc, v) => acc + v, 0) / vals.length;
  const first = safePts[0].value;
  const last = safePts[safePts.length - 1].value;
  const delta = last - first;
  const deltaPct = first > 0 ? (delta / first) * 100 : 0;
  const rangePct = mean > 0 ? ((max - min) / mean) * 100 : 0;

  // Anti-Lie-Factor Y-domain: when a series moves < 2%, pad gently so noise doesn't look like a cliff.
  const zoomedRange = rangePct < 2.0;
  let domainMin = min - Math.max(0.05, (max - min) * 0.2);
  let domainMax = max + Math.max(0.05, (max - min) * 0.2);
  if (zoomedRange && mean > 0) {
    const minHalfSpan = mean * 0.01; // >= 2% total window
    const actualHalfSpan = Math.max((max - min) * 0.65, minHalfSpan);
    domainMin = Math.max(0, mean - actualHalfSpan);
    domainMax = mean + actualHalfSpan;
  }

  // Observed daily log returns -> drift (μ) & sample std dev (σ).
  const returns: number[] = [];
  for (let i = 1; i < safePts.length; i++) {
    returns.push(Math.log(safePts[i].value / safePts[i - 1].value));
  }

  const hasScenario = returns.length >= 3;
  const horizonSteps = hasScenario ? 5 : 0;
  let dailyVolPct = 0;
  const scenarioPoints: ScenarioPoint[] = [];

  if (hasScenario) {
    const meanRet = returns.reduce((acc, r) => acc + r, 0) / returns.length;
    // Cap drift gently so a 1-day blip doesn't extrapolate explosively in illustrative bands.
    const clampedDrift = Math.max(-0.008, Math.min(0.008, meanRet));
    const variance =
      returns.reduce((acc, r) => acc + (r - meanRet) ** 2, 0) / Math.max(1, returns.length - 1);
    const rawSigma = Math.sqrt(variance);
    // Floor sigma at 0.25% so completely flat windows still show a meaningful sensitivity band.
    const sigma = Math.max(0.0025, Math.min(0.03, rawSigma));
    dailyVolPct = sigma * 100;

    for (let step = 1; step <= horizonSteps; step++) {
      const sqrtT = Math.sqrt(step);
      const base = last * Math.exp(clampedDrift * step);
      const low1 = Math.max(0.01, base * Math.exp(-sigma * sqrtT));
      const high1 = base * Math.exp(sigma * sqrtT);
      const low2 = Math.max(0.01, base * Math.exp(-1.65 * sigma * sqrtT));
      const high2 = base * Math.exp(1.65 * sigma * sqrtT);
      scenarioPoints.push({
        label: `+${step}d`,
        base: Number(base.toFixed(2)),
        low1: Number(low1.toFixed(2)),
        high1: Number(high1.toFixed(2)),
        low2: Number(low2.toFixed(2)),
        high2: Number(high2.toFixed(2)),
      });
    }
  }

  const absPct = Math.abs(deltaPct);
  const direction =
    absPct < 0.2
      ? 'held steady'
      : deltaPct > 0
        ? `rose ${deltaPct.toFixed(2)}%`
        : `eased ${absPct.toFixed(2)}%`;
  const pairLabel = title.replace(/\s*\(Stale\)|\s*Trend$/gi, '').trim() || 'Rate';
  const headline =
    zoomedRange
      ? `${pairLabel} ${direction} in a tight ${rangePct.toFixed(2)}% band`
      : `${pairLabel} ${direction} (${min.toFixed(2)}–${max.toFixed(2)} ${unit})`;
  const subtitle = `${safePts[0].label} to ${safePts[safePts.length - 1].label} · ${unit}${zoomedRange ? ' · Zoomed scale' : ''}`;

  return {
    min,
    max,
    mean,
    first,
    last,
    delta,
    deltaPct,
    rangePct,
    dailyVolPct,
    domainMin,
    domainMax,
    zoomedRange,
    horizonSteps,
    scenarioPoints,
    hasScenario,
    headline,
    subtitle,
  };
}

/**
 * McKinsey-style spread analysis identifying exact ETB savings per 1,000 units
 * ("What to improve") across live commercial bank buy/sell quotes.
 */
export function computeSpreadOpportunities(
  rawRows: ReadonlyArray<Record<string, string | number>>,
  title: string,
): SpreadOpportunitySummary | null {
  const parsed: SpreadBankRow[] = [];
  for (const r of rawRows) {
    const bank = typeof r.bank === 'string' ? r.bank.trim() : '';
    const buy = typeof r.buy === 'number' ? r.buy : Number.NaN;
    const sell = typeof r.sell === 'number' ? r.sell : Number.NaN;
    const spreadPct =
      typeof r.spread === 'number' && Number.isFinite(r.spread)
        ? r.spread
        : buy > 0
          ? ((sell - buy) / buy) * 100
          : 0;
    if (bank && Number.isFinite(buy) && Number.isFinite(sell) && buy > 0 && sell >= buy) {
      parsed.push({ bank, buy, sell, spreadPct });
    }
  }
  if (parsed.length < 1) return null;

  const sortedBySpread = [...parsed].sort((a, b) => a.spreadPct - b.spreadPct);
  const tightest = sortedBySpread[0];
  const widest = sortedBySpread[sortedBySpread.length - 1];
  const bestBuy = [...parsed].sort((a, b) => b.buy - a.buy)[0];
  const worstBuy = [...parsed].sort((a, b) => a.buy - b.buy)[0];
  const bestSell = [...parsed].sort((a, b) => a.sell - b.sell)[0];
  const worstSell = [...parsed].sort((a, b) => b.sell - a.sell)[0];

  const sellGainPer1k = Math.max(0, Math.round((bestBuy.buy - worstBuy.buy) * 1000));
  const buySavePer1k = Math.max(0, Math.round((worstSell.sell - bestSell.sell) * 1000));
  const topSaving = Math.max(sellGainPer1k, buySavePer1k);

  const minRate = Math.min(...parsed.map((r) => r.buy));
  const maxRate = Math.max(...parsed.map((r) => r.sell));

  const rows = sortedBySpread.map((r) => ({
    ...r,
    gapEtb: Number((r.sell - r.buy).toFixed(2)),
    isBestBuy: r.bank === bestBuy.bank,
    isBestSell: r.bank === bestSell.bank,
    isTightest: r.bank === tightest.bank,
  }));

  const pairMatch = title.match(/\b(USD|EUR|GBP)\/ETB\b/i);
  const baseCur = pairMatch ? pairMatch[1].toUpperCase() : 'FX';
  const headline =
    parsed.length >= 2 && topSaving > 0
      ? `Save up to ${topSaving.toLocaleString('en-US')} ETB per 1,000 ${baseCur}`
      : `${tightest.bank} quotes ${tightest.spreadPct.toFixed(2)}% buy–sell spread`;
  const subtitle =
    parsed.length >= 2
      ? `${parsed.length} live banks · Buy ${worstBuy.buy.toFixed(2)}–${bestBuy.buy.toFixed(2)} · Sell ${bestSell.sell.toFixed(2)}–${worstSell.sell.toFixed(2)}`
      : `Buy ${tightest.buy.toFixed(2)} · Sell ${tightest.sell.toFixed(2)} ETB`;

  return {
    rows,
    bestBuy,
    worstBuy,
    bestSell,
    worstSell,
    tightest,
    widest,
    sellGainPer1k,
    buySavePer1k,
    minRate,
    maxRate,
    headline,
    subtitle,
  };
}

function yearsToReach(current: number, target: number, annualGrowthRate: number): number | null {
  if (current >= target) return 0;
  if (current <= 0 || annualGrowthRate <= 0) return null;
  const yrs = Math.log(target / current) / Math.log(1 + annualGrowthRate);
  if (!Number.isFinite(yrs)) return null;
  return Number(yrs.toFixed(1));
}

/**
 * Stephen Few bullet-graph + gap-to-target analysis showing exact capital shortfalls
 * and illustrative compound retention years to reach the proposed 15B ETB draft floor.
 */
export function computeCapitalGapAnalysis(
  bars: ReadonlyArray<{ label: string; value: number; note?: string }>,
  unit: string,
  activeFloor = 5,
  targetFloor = 15,
): CapitalGapSummary {
  const sorted = [...bars].sort((a, b) => b.value - a.value);
  const rows: CapitalGapRow[] = sorted.map((b) => ({
    ...b,
    gapToTarget: Number((b.value - targetFloor).toFixed(1)),
    gapToActive: Number((b.value - activeFloor).toFixed(1)),
    meetsActive: b.value >= activeFloor,
    meetsTarget: b.value >= targetFloor,
    yearsAt10: yearsToReach(b.value, targetFloor, 0.1),
    yearsAt20: yearsToReach(b.value, targetFloor, 0.2),
    yearsAt30: yearsToReach(b.value, targetFloor, 0.3),
  }));

  const totalB = Number(rows.reduce((sum, r) => sum + r.value, 0).toFixed(1));
  const clearedTargetCount = rows.filter((r) => r.meetsTarget).length;
  const clearedActiveCount = rows.filter((r) => r.meetsActive).length;
  const shortfalls = rows.filter((r) => r.gapToTarget < 0).map((r) => r.gapToTarget).sort((a, b) => a - b);
  const medianShortfallB =
    shortfalls.length === 0
      ? 0
      : shortfalls[Math.floor(shortfalls.length / 2)];
  const maxVal = Math.max(targetFloor * 1.12, ...rows.map((r) => r.value), 1);

  const headline =
    clearedTargetCount === rows.length
      ? `All ${rows.length} banks clear the ${targetFloor}B draft threshold`
      : shortfalls.length > 0
        ? `${clearedTargetCount} of ${rows.length} banks clear ${targetFloor}B draft (${medianShortfallB.toFixed(1)}B median gap)`
        : `${clearedTargetCount} of ${rows.length} banks clear ${targetFloor}B ${unit}`;

  const subtitle = `Paid-up capital (${unit}) · Solid line: ${activeFloor}B active floor · Dashed: ${targetFloor}B draft`;

  return {
    rows,
    totalB,
    clearedTargetCount,
    clearedActiveCount,
    medianShortfallB,
    maxVal,
    headline,
    subtitle,
  };
}
