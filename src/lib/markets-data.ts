export type FxPairCode = 'USD/ETB' | 'EUR/ETB' | 'GBP/ETB';
export type FxRange = '7D' | '30D';

export interface BankSpreadRow {
  bank: string;
  buy: number;
  sell: number;
}

export interface FxPairData {
  code: FxPairCode;
  label: string;
  series7d: readonly number[];
  series30d: readonly number[];
  spreads: readonly BankSpreadRow[];
}

/**
 * Indicative demo FX series anchored around public NBE/bank reference levels.
 * Always labeled "Indicative / Demo Feed" in UI (Honesty Rule #5).
 */
export const FX_PAIRS: Record<FxPairCode, FxPairData> = {
  'USD/ETB': {
    code: 'USD/ETB',
    label: 'US Dollar',
    series7d: [158.85, 159.1, 159.42, 159.28, 159.65, 160.12, 160.78],
    series30d: [
      154.2, 154.9, 155.3, 155.8, 156.1, 156.5, 156.9, 157.2,
      157.6, 158.1, 158.4, 158.85, 159.42, 160.12, 160.78,
    ],
    spreads: [
      { bank: 'NBE Indicative', buy: 159.55, sell: 160.78 },
      { bank: 'CBE', buy: 157.4, sell: 161.2 },
      { bank: 'Awash', buy: 158.1, sell: 161.95 },
    ],
  },
  'EUR/ETB': {
    code: 'EUR/ETB',
    label: 'Euro',
    series7d: [171.2, 171.65, 171.4, 172.05, 172.3, 172.6, 173.1],
    series30d: [
      166.8, 167.3, 167.9, 168.4, 168.8, 169.1, 169.5, 170.0,
      170.4, 170.9, 171.2, 171.65, 172.05, 172.6, 173.1,
    ],
    spreads: [
      { bank: 'NBE Indicative', buy: 171.9, sell: 173.1 },
      { bank: 'CBE', buy: 169.5, sell: 173.8 },
      { bank: 'Awash', buy: 170.2, sell: 174.4 },
    ],
  },
  'GBP/ETB': {
    code: 'GBP/ETB',
    label: 'British Pound',
    series7d: [199.4, 199.9, 200.2, 200.05, 200.7, 201.15, 201.6],
    series30d: [
      193.9, 194.6, 195.1, 195.8, 196.2, 196.9, 197.4, 198.0,
      198.5, 199.0, 199.4, 199.9, 200.2, 201.15, 201.6,
    ],
    spreads: [
      { bank: 'NBE Indicative', buy: 200.2, sell: 201.6 },
      { bank: 'CBE', buy: 197.8, sell: 202.4 },
      { bank: 'Awash', buy: 198.6, sell: 203.1 },
    ],
  },
};

export const FX_PAIR_LIST: readonly FxPairCode[] = ['USD/ETB', 'EUR/ETB', 'GBP/ETB'];

export interface ComplianceDirective {
  code: string;
  titleEn: string;
  titleAm: string;
  limitEn: string;
  limitAm: string;
  riskEn: string;
  riskAm: string;
  severity: 'critical' | 'high';
  askEn: string;
  askAm: string;
}

export const COMPLIANCE_DIRECTIVES: readonly ComplianceDirective[] = [
  {
    code: 'FXD/04/2026',
    titleEn: 'Export & FX Cash',
    titleAm: 'የኤክስፖርትና ውጭ ምንዛሬ',
    limitEn: '30-day cash window & 100% repatriation',
    limitAm: 'የ30 ቀን የገንዘብ ጊዜና 100% መመለስ',
    riskEn: 'Delinquent blacklist & permit freeze',
    riskAm: 'ጥቁር መዝገብና የፈቃድ እገዳ',
    severity: 'critical',
    askEn: 'Explain NBE directive FXD/04/2026 export FX cash window, repatriation rules, and penalties.',
    askAm: 'ስለ NBE መመሪያ FXD/04/2026 የ30 ቀን ገደብና ቅጣት አብራራ።',
  },
  {
    code: 'SBB/96/2025',
    titleEn: 'Bank FX Exposure',
    titleAm: 'የባንኮች FX ተጋላጭነት',
    limitEn: '18% Tier 1 capital net open limit',
    limitAm: 'የTier 1 ካፒታል 18% ገደብ',
    riskEn: '10% annualized daily penalty',
    riskAm: 'በዓመት 10% ዕለታዊ ቅጣት',
    severity: 'high',
    askEn: 'What does NBE directive SBB/96/2025 require for bank FX open position limits and penalties?',
    askAm: 'ስለ NBE መመሪያ SBB/96/2025 የ18% FX ገደብና ቅጣት ምን ይላል?',
  },
  {
    code: 'SBB/95/2025',
    titleEn: 'Capital Adequacy',
    titleAm: 'የካፒታል በቂነት',
    limitEn: 'Path to 15B ETB paid-up capital',
    limitAm: 'ወደ 15 ቢሊዮን ብር ካፒታል ጉዞ',
    riskEn: '10,000 ETB/day fine & merger powers',
    riskAm: 'በቀን 10,000 ብር ቅጣትና የውህደት ስልጣን',
    severity: 'high',
    askEn: 'Summarize the latest Ethiopian banking news on the 15 billion birr minimum paid-up capital directive.',
    askAm: 'ስለ 15 ቢሊዮን ብር ዝቅተኛ የተከፈለ ካፒታል መመሪያ የቅርብ ጊዜ ዜና ምንድን ነው?',
  },
];

export const BANK_CAPITAL_TARGET_B = 15;

export interface BankCapitalBar {
  name: string;
  capitalB: number;
  note?: string;
}

/**
 * Sample illustrative paid-up capital benchmarks vs proposed 15B ETB threshold.
 * Explicitly labeled "Indicative / Sample Figures" in the UI (Honesty Rule #5).
 */
export const BANK_CAPITAL_BARS: readonly BankCapitalBar[] = [
  { name: 'CBE', capitalB: 40.0 },
  { name: 'Awash', capitalB: 16.2 },
  { name: 'Dashen', capitalB: 12.1 },
  { name: 'Abyssinia', capitalB: 11.4 },
  { name: 'Wegagen', capitalB: 6.4 },
  { name: 'Hibret', capitalB: 5.8 },
  { name: 'Zemen', capitalB: 5.2 },
];

export interface SparklineGeometry {
  linePath: string;
  areaPath: string;
  min: number;
  max: number;
  lastX: number;
  lastY: number;
  changePct: number;
}

export function buildSparklineGeometry(
  values: readonly number[],
  width = 300,
  height = 96,
  pad = 8,
): SparklineGeometry {
  if (values.length === 0) {
    return {
      linePath: '',
      areaPath: '',
      min: 0,
      max: 0,
      lastX: pad,
      lastY: height - pad,
      changePct: 0,
    };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.01, max - min);
  const plotW = Math.max(1, width - pad * 2);
  const plotH = Math.max(1, height - pad * 2);

  const pts = values.map((v, i) => {
    const x = values.length === 1 ? pad + plotW / 2 : pad + (i / (values.length - 1)) * plotW;
    const y = pad + plotH - ((v - min) / span) * plotH;
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const baseY = height - pad;
  const areaPath = `${linePath} L${last.x} ${baseY} L${first.x} ${baseY} Z`;

  const changePct = values[0] > 0 ? Math.round(((values[values.length - 1] - values[0]) / values[0]) * 1000) / 10 : 0;

  return {
    linePath,
    areaPath,
    min,
    max,
    lastX: last.x,
    lastY: last.y,
    changePct,
  };
}
