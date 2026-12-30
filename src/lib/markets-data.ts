import type { UserRole } from './trial';

export type FxPairCode = 'USD/ETB' | 'EUR/ETB' | 'GBP/ETB';
export type FxRange = '7D' | '30D';

export const FX_PAIR_LIST: readonly FxPairCode[] = ['USD/ETB', 'EUR/ETB', 'GBP/ETB'];

export interface FxSeriesPoint {
  date: string; // YYYY-MM-DD
  value: number; // mid or reference rate
  buy?: number;
  sell?: number;
}

export interface BankSpreadRow {
  id: 'cbe' | 'dashen' | 'zemen' | 'boa';
  bank: string;
  logo: string;
  buy: number;
  sell: number;
  spreadPct: number;
  asOf: string;
  sourceUrl: string;
}

export interface LiveFxPair {
  code: FxPairCode;
  label: string;
  series: FxSeriesPoint[];
  seriesSource: string;
  spreads: BankSpreadRow[];
  spot: number | null;
  asOf: string;
}

export interface MarketsApiResponse {
  ok: true;
  updatedAt: string;
  asOf: string;
  sourcesOnline: string[];
  pairs: Record<FxPairCode, LiveFxPair>;
}

export interface ComplianceDirective {
  code: string;
  issuedLabel: string;
  titleEn: string;
  titleAm: string;
  limitEn: string;
  limitAm: string;
  riskEn: string;
  riskAm: string;
  severity: 'critical' | 'high';
  roles: readonly Exclude<UserRole, 'all'>[];
  askByRole: {
    all: { en: string; am: string };
    exporter: { en: string; am: string };
    bank: { en: string; am: string };
    investor: { en: string; am: string };
  };
}

/**
 * Verified public NBE regulatory directives (checked against NBE & legal analyses).
 * Zero fabricated penalties or placeholders.
 */
export const COMPLIANCE_DIRECTIVES: readonly ComplianceDirective[] = [
  {
    code: 'FXD/04/2026',
    issuedLabel: 'Feb 2026 · +05/2026',
    titleEn: 'Forward FX, Retention & Trade Finance',
    titleAm: 'የFX መከላከያ፣ ማቆያና LC መመሪያ',
    limitEn: '100% service exporter FX retention & forward FX (FXD/05/2026 May 2026 adds bank LC/CAD approval & pro-rata fees)',
    limitAm: 'ለአገልግሎት ላኪዎች 100% FX ማቆያና የወደፊት ውል (FXD/05/2026 የLC/CAD ባንክ ማጽደቅ ጨምሯል)',
    riskEn: 'Read FXD/04/2026 with latest FXD/05/2026 amendment; verify bank-delegated terms',
    riskAm: 'FXD/04/2026ን ከአዲሱ FXD/05/2026 ማሻሻያ ጋር ያንብቡ',
    severity: 'critical',
    roles: ['exporter', 'bank'],
    askByRole: {
      all: {
        en: 'What changed under NBE Directive FXD/04/2026 for forward FX contracts, exporter retention, and remittances?',
        am: 'በNBE መመሪያ FXD/04/2026 ላይ ስለ FX ማቆያና ወደፊት ውል ምን ተቀየረ?',
      },
      exporter: {
        en: 'As an Ethiopian exporter or importer, what are my exact FX retention rights, forward hedging options, and remittance rules under NBE Directive FXD/04/2026?',
        am: 'እንደ ኢትዮጵያዊ ላኪ/አስመጪ በNBE መመሪያ FXD/04/2026 ስር የእኔ የFX ማቆያ መብትና ግዴታዎች ምንድን ናቸው?',
      },
      bank: {
        en: 'As a commercial bank, what approval powers and forward FX contract obligations does NBE Directive FXD/04/2026 delegate to us?',
        am: 'እንደ ንግድ ባንክ በFXD/04/2026 የተሰጡን የማጽደቅ ስልጣኖችና ግዴታዎች ምንድን ናቸው?',
      },
      investor: {
        en: 'As an investor, how does NBE Directive FXD/04/2026 affect profit remittances and FX hedging for Ethiopian portfolio companies?',
        am: 'እንደ ባለሀብት FXD/04/2026 የትርፍ መመለስና የምንዛሬ ስጋትን እንዴት ይነካል?',
      },
    },
  },
  {
    code: 'SBB/96/2025',
    issuedLabel: 'Eff. Nov 10, 2025',
    titleEn: 'Bank FX Exposure Limits',
    titleAm: 'የባንኮች FX ተጋላጭነት ገደብ',
    limitEn: 'Art. 5(5.1): ±18% Tier 1 capital net open FX limit at daily close (replaces repealed SBB/27/2001)',
    limitAm: 'አንቀጽ 5(5.1)፡ የTier 1 ካፒታል ±18% FX ገደብ (SBB/27/2001 ተሽሯል)',
    riskEn: 'Art. 8/12: 10% annualized penalty on excess; 10k ETB/day late report, 50k misreporting',
    riskAm: 'አንቀጽ 8/12፡ 10% ዓመታዊ ቅጣት፣ 10,000 ብር/ቀን መዘግየት፣ 50,000 ብር የተሳሳተ ሪፖርት',
    severity: 'high',
    roles: ['bank'],
    askByRole: {
      all: {
        en: 'What does NBE Directive SBB/96/2025 require for bank FX open position limits and penalties?',
        am: 'ስለ NBE መመሪያ SBB/96/2025 የ±18% FX ገደብና ቅጣት ምን ይላል?',
      },
      exporter: {
        en: 'As an exporter or importer, how could NBE Directive SBB/96/2025 bank FX position caps affect my LC or FX allocation speed?',
        am: 'እንደ ላኪ/አስመጪ SBB/96/2025 የFX ምደባ ፍጥነቴን እንዴት ሊነካ ይችላል?',
      },
      bank: {
        en: 'As a bank or fintech treasury desk, what daily reporting rules, ±18% Tier 1 cap, and breach penalties apply under NBE Directive SBB/96/2025?',
        am: 'እንደ ባንክ የSBB/96/2025 ዕለታዊ ሪፖርት፣ ±18% ገደብና የ10% ቅጣት ምን ይላል?',
      },
      investor: {
        en: 'As an investor, how does SBB/96/2025 protect or constrain bank earnings volatility from FX swings?',
        am: 'እንደ ባለሀብት SBB/96/2025 የባንኮችን ትርፍና የምንዛሬ ስጋት እንዴት ይነካል?',
      },
    },
  },
  {
    code: 'SBB/95/2025',
    issuedLabel: 'Active · Draft 15B separate',
    titleEn: 'Risk-Based Capital Adequacy',
    titleAm: 'በስጋት ላይ የተመሰረተ ካፒታል',
    limitEn: 'Active Basel II/III RWA framework (7% CET1, 9% Tier 1, 11% Total). Separate 15B ETB paid-up floor is a PROPOSED DRAFT (active floor: 5B ETB)',
    limitAm: 'ንቁ የBasel II/III ማዕቀፍ። የ15B ብር ዝቅተኛ ካፒታል ረቂቅ ነው (ንቁ ወለል: 5B ብር)',
    riskEn: 'Do not treat proposed 15B ETB (2029–2032) draft as an effective universal requirement',
    riskAm: 'የ15B ብር ረቂቅ ገና ዓለም አቀፍ ግዴታ አልሆነም',
    severity: 'high',
    roles: ['bank', 'investor'],
    askByRole: {
      all: {
        en: 'Summarize Ethiopian banking news on SBB/95/2025 risk-based capital adequacy and the proposed 15 billion birr minimum paid-up capital roadmap.',
        am: 'ስለ SBB/95/2025 እና የ15 ቢሊዮን ብር ዝቅተኛ ካፒታል መመሪያ የቅርብ ጊዜ ዜና ምንድን ነው?',
      },
      exporter: {
        en: 'As an exporter or importer, how do SBB/95/2025 capital requirements affect which Ethiopian banks can support larger trade finance lines?',
        am: 'እንደ ላኪ/አስመጪ የSBB/95/2025 ካፒታል ደንብ የባንኮችን የንግድ ፋይናንስ አቅም እንዴት ይነካል?',
      },
      bank: {
        en: 'As a bank or fintech, what CET1/Tier 1 ratios under SBB/95/2025 and 2029–2032 paid-up capital milestones must we prepare for?',
        am: 'እንደ ባንክ የSBB/95/2025 CET1/Tier 1 መስፈርቶችና የ2029–2032 የ15B ብር ጉዞ ምንድን ናቸው?',
      },
      investor: {
        en: 'As an investor, which Ethiopian banks are already above the proposed 15B ETB threshold vs. facing dilution or merger pressure under NBE capital reforms?',
        am: 'እንደ ባለሀብት ከ15 ቢሊዮን ብር ግብ በላይ ያሉና የውህደት ግፊት ያለባቸው ባንኮች እነማን ናቸው?',
      },
    },
  },
];

const ROLE_PRIORITY: Record<Exclude<UserRole, 'all'>, readonly string[]> = {
  exporter: ['FXD/04/2026'],
  bank: ['SBB/96/2025', 'SBB/95/2025'],
  investor: ['SBB/95/2025'],
};

export function prioritizeDirectivesForRole(
  directives: readonly ComplianceDirective[],
  role: UserRole,
): Array<ComplianceDirective & { appliesToRole: boolean }> {
  if (role === 'all') {
    return directives.map((d) => ({ ...d, appliesToRole: false }));
  }
  const priorityList = ROLE_PRIORITY[role];
  const mapped = directives.map((d) => ({
    ...d,
    appliesToRole: priorityList.includes(d.code),
  }));
  return [...mapped].sort((a, b) => {
    const ai = priorityList.indexOf(a.code);
    const bi = priorityList.indexOf(b.code);
    const ar = ai === -1 ? 99 : ai;
    const br = bi === -1 ? 99 : bi;
    return ar - br;
  });
}

export const BANK_CAPITAL_TARGET_B = 15;

export interface BankCapitalBar {
  id: 'cbe' | 'awash' | 'boa' | 'dashen' | 'zemen' | 'wegagen' | 'hibret';
  name: string;
  fullName: string;
  logo: string;
  capitalB: number;
  fiscalYear: string;
  ownership: 'state' | 'private';
  sourceNote: string;
}

/**
 * Publicly reported paid-up capital (in billion ETB) from official annual reports
 * and audited disclosures (FY 2024/25 – 2025/26). Zero fabricated demo numbers.
 */
export const BANK_CAPITAL_BARS: readonly BankCapitalBar[] = [
  {
    id: 'cbe',
    name: 'CBE',
    fullName: 'Commercial Bank of Ethiopia',
    logo: '/banks/cbe.png',
    capitalB: 154.2,
    fiscalYear: 'FY24/25',
    ownership: 'state',
    sourceNote: 'Audited report via Shega / BirrMetrics',
  },
  {
    id: 'awash',
    name: 'Awash',
    fullName: 'Awash Bank S.C.',
    logo: '/banks/awash.png',
    capitalB: 38.5,
    fiscalYear: 'FY25/26',
    ownership: 'private',
    sourceNote: 'awashbank.com annual report (ETB 38.49B)',
  },
  {
    id: 'boa',
    name: 'Abyssinia',
    fullName: 'Bank of Abyssinia S.C.',
    logo: '/banks/boa.png',
    capitalB: 17.5,
    fiscalYear: 'FY25/26',
    ownership: 'private',
    sourceNote: 'FY25/26 disclosure (ETB 17.48B)',
  },
  {
    id: 'dashen',
    name: 'Dashen',
    fullName: 'Dashen Bank S.C.',
    logo: '/banks/dashen.png',
    capitalB: 17.4,
    fiscalYear: 'FY25/26',
    ownership: 'private',
    sourceNote: 'dashenbanksc.com statement (ETB 17.36B)',
  },
  {
    id: 'zemen',
    name: 'Zemen',
    fullName: 'Zemen Bank S.C.',
    logo: '/banks/zemen.png',
    capitalB: 14.3,
    fiscalYear: 'FY25/26',
    ownership: 'private',
    sourceNote: 'zemenbank.com report (ETB 14.29B)',
  },
  {
    id: 'wegagen',
    name: 'Wegagen',
    fullName: 'Wegagen Bank S.C.',
    logo: '/banks/wegagen.png',
    capitalB: 10.1,
    fiscalYear: 'FY25/26',
    ownership: 'private',
    sourceNote: 'ESX / annual filing (ETB 10.09B)',
  },
  {
    id: 'hibret',
    name: 'Hibret',
    fullName: 'Hibret Bank S.C.',
    logo: '/banks/hibret.png',
    capitalB: 8.1,
    fiscalYear: 'FY24/25',
    ownership: 'private',
    sourceNote: 'Audited paid-up (FY25/26 total cap: 16.95B)',
  },
];

export interface ChartPoint {
  x: number;
  y: number;
  date: string;
  value: number;
  buy?: number;
  sell?: number;
}

export interface ChartTick {
  pos: number;
  label: string;
}

export interface ProChartGeometry {
  linePath: string;
  areaPath: string;
  points: ChartPoint[];
  yTicks: ChartTick[];
  xTicks: ChartTick[];
  min: number;
  max: number;
  high: number;
  low: number;
  open: number;
  close: number;
  changeAbs: number;
  changePct: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
}

function formatShortDate(iso: string): string {
  const m = iso.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m[1]) - 1;
  return `${months[idx] ?? m[1]} ${Number(m[2])}`;
}

/** Smooth Catmull-Rom cubic Bezier path for pro financial charting (no jagged zigzags). */
function buildSmoothPath(pts: ReadonlyArray<{ x: number; y: number }>, minY: number, maxY: number): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0].x} ${pts[0].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.min(maxY, Math.max(minY, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.min(maxY, Math.max(minY, p2.y - (p3.y - p1.y) / 6));
    d += ` C${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function buildProChartGeometry(
  series: readonly FxSeriesPoint[],
  width = 332,
  height = 178,
): ProChartGeometry {
  const plotLeft = 48;
  const plotRight = width - 12;
  const plotTop = 14;
  const plotBottom = height - 24;
  const plotW = Math.max(1, plotRight - plotLeft);
  const plotH = Math.max(1, plotBottom - plotTop);

  if (series.length === 0) {
    return {
      linePath: '',
      areaPath: '',
      points: [],
      yTicks: [],
      xTicks: [],
      min: 0,
      max: 0,
      high: 0,
      low: 0,
      open: 0,
      close: 0,
      changeAbs: 0,
      changePct: 0,
      plotLeft,
      plotRight,
      plotTop,
      plotBottom,
    };
  }

  const values = series.map((s) => s.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const rawSpan = high - low;
  const padVal = rawSpan > 0 ? rawSpan * 0.14 : Math.max(0.5, high * 0.005);
  const min = low - padVal;
  const max = high + padVal;
  const span = Math.max(0.01, max - min);

  const points: ChartPoint[] = series.map((s, i) => {
    const x = series.length === 1 ? plotLeft + plotW / 2 : plotLeft + (i / (series.length - 1)) * plotW;
    const y = plotTop + plotH - ((s.value - min) / span) * plotH;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      date: s.date,
      value: s.value,
      ...(s.buy !== undefined ? { buy: s.buy } : {}),
      ...(s.sell !== undefined ? { sell: s.sell } : {}),
    };
  });

  const linePath = buildSmoothPath(points, plotTop, plotBottom);
  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${linePath} L${last.x} ${plotBottom} L${first.x} ${plotBottom} Z`;

  const yTickCount = 4;
  const yTicks: ChartTick[] = [];
  for (let i = 0; i < yTickCount; i++) {
    const ratio = i / (yTickCount - 1);
    const val = max - ratio * span;
    const pos = Math.round((plotTop + ratio * plotH) * 10) / 10;
    yTicks.push({ pos, label: val.toFixed(1) });
  }

  const xTicks: ChartTick[] = [];
  if (points.length === 1) {
    xTicks.push({ pos: points[0].x, label: formatShortDate(points[0].date) });
  } else {
    const midIdx = Math.floor((points.length - 1) / 2);
    xTicks.push({ pos: points[0].x, label: formatShortDate(points[0].date) });
    if (points.length >= 4) {
      xTicks.push({ pos: points[midIdx].x, label: formatShortDate(points[midIdx].date) });
    }
    xTicks.push({ pos: points[points.length - 1].x, label: formatShortDate(points[points.length - 1].date) });
  }

  const open = values[0];
  const close = values[values.length - 1];
  const changeAbs = Math.round((close - open) * 100) / 100;
  const changePct = open > 0 ? Math.round(((close - open) / open) * 10000) / 100 : 0;

  return {
    linePath,
    areaPath,
    points,
    yTicks,
    xTicks,
    min,
    max,
    high,
    low,
    open,
    close,
    changeAbs,
    changePct,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
  };
}
