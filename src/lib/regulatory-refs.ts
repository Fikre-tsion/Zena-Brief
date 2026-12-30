import type { Article, Regulator } from './sources';

export type RegulatoryStatus = 'active' | 'amended' | 'repealed' | 'proposed_draft';
export type VerificationStatus = 'nbe_snippet_verified' | 'secondary_verified' | 'full_pdf_pending';

export interface RegulatoryRecord {
  id: string;
  code: string;
  regulator: Regulator;
  title: string;
  status: RegulatoryStatus;
  effectiveDate: string;
  publicationDate: string;
  article: string;
  verificationStatus: VerificationStatus;
  verificationNote: string;
  supersedes?: string;
  amendedBy?: readonly string[];
  amends?: string;
  summary: string;
  url: string;
  entities: readonly string[];
  score: number;
}

export const ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B = 5;
export const PROPOSED_BANK_CAPITAL_FLOOR_B = 15;

/**
 * Structured Ethiopian regulatory registry distinguishing active directives,
 * amended base frameworks, repealed rules, and proposed drafts.
 * Every record exposes source, article/legal basis, publication/effective date,
 * and verification status. Exact sub-article checks not yet read from full signed
 * PDFs are explicitly marked pending.
 */
export const REGULATORY_RECORDS: readonly RegulatoryRecord[] = [
  {
    id: 'ref-nbe-fxd-05-2026',
    code: 'FXD/05/2026',
    regulator: 'NBE',
    title: 'NBE Directive FXD/05/2026 — Trade Finance Decentralization & LC Fee Rationalization',
    status: 'active',
    effectiveDate: '2026-05-25',
    publicationDate: '2026-05-25',
    article: 'Amends FXD/01/2024 & FXD/04/2026 [sub-article text pending full PDF check]',
    verificationStatus: 'nbe_snippet_verified',
    verificationNote: 'Cross-checked against NBE announcement snippets and Legal500/Afriwise summaries (Dec 2026).',
    amends: 'FXD/01/2024',
    summary:
      'Active latest amendment (issued May 25, 2026): transfers Letters of Credit (LC) on acceptance and Cash Against Documents (CAD) on acceptance approvals for qualifying FX/retention account holders from NBE to commercial banks; permits CAD shipment initiation without prior approval (verified at settlement); mandates annualized, pro-rata LC fees aligned to transaction tenor.',
    url: 'https://nbe.gov.et/directives/',
    entities: [
      'NBE', 'FXD/05/2026', 'FXD/04/2026', 'FXD/01/2024', 'LC', 'letter of credit',
      'CAD', 'acceptance', 'trade finance', 'fees', 'importer', 'exporter', 'fx', 'forex', 'directive',
    ],
    score: 97,
  },
  {
    id: 'ref-nbe-fxd-04-2026',
    code: 'FXD/04/2026',
    regulator: 'NBE',
    title: 'NBE Directive FXD/04/2026 — Forward FX Hedging, Service Exporter Retention & Remittances',
    status: 'active',
    effectiveDate: '2026-02-12',
    publicationDate: '2026-02-12',
    article: 'Issued under Proc. 1359/2025 Art. 6(2), 6(17) & Art. 39 [sub-articles pending full PDF check]',
    verificationStatus: 'secondary_verified',
    verificationNote: 'Cross-checked against NBE header snippet, Legal500 & Ethiopian legal briefs; read together with FXD/05/2026.',
    amends: 'FXD/01/2024',
    amendedBy: ['FXD/05/2026'],
    summary:
      'Active amendment (effective Feb 12, 2026; further amended by FXD/05/2026 on trade finance): grants service exporters 100% indefinite FX retention, authorizes commercial banks to offer forward FX hedging contracts, and delegates profit/dividend remittance and external-loan approvals to commercial banks.',
    url: 'https://nbe.gov.et/directives/',
    entities: [
      'NBE', 'FXD/04/2026', 'FXD/01/2024', 'FXD/05/2026', 'FX', 'forex', 'foreign exchange',
      'export', 'exporter', 'importer', 'retention', 'forward hedging', 'remittance',
      'dividend', 'USD', 'birr', 'ETB', 'directive',
    ],
    score: 96,
  },
  {
    id: 'ref-nbe-fxd-01-2024',
    code: 'FXD/01/2024',
    regulator: 'NBE',
    title: 'NBE Directive FXD/01/2024 — Foundational Foreign Exchange Directive (Amended)',
    status: 'amended',
    effectiveDate: '2024-07-29',
    publicationDate: '2024-07-29',
    article: 'Base FX framework — always read with FXD/03/2025, FXD/04/2026 & FXD/05/2026',
    verificationStatus: 'secondary_verified',
    verificationNote: 'Base directive status verified via NBE amendment lineage; exact clause diffs pending full PDF review.',
    amendedBy: ['FXD/03/2025', 'FXD/04/2026', 'FXD/05/2026'],
    summary:
      'Foundational market-based foreign exchange framework introduced in 2024. Do NOT apply FXD/01/2024 alone — key retention, forward hedging, remittance, LC, and CAD rules were amended by FXD/04/2026 (Feb 2026) and FXD/05/2026 (May 2026).',
    url: 'https://nbe.gov.et/directives/',
    entities: [
      'NBE', 'FXD/01/2024', 'FXD/03/2025', 'FXD/04/2026', 'FXD/05/2026',
      'fx', 'forex', 'foreign exchange', 'directive', 'amended',
    ],
    score: 91,
  },
  {
    id: 'ref-nbe-sbb-96-2025',
    code: 'SBB/96/2025',
    regulator: 'NBE',
    title: 'NBE Directive SBB/96/2025 — Bank Foreign Exchange Exposure Limits',
    status: 'active',
    effectiveDate: '2025-11-10',
    publicationDate: '2025-11-10',
    article: 'Art. 5(5.1) (±18% Tier-1 net open cap); Art. 8 & Art. 12 (penalties & reporting fines)',
    verificationStatus: 'nbe_snippet_verified',
    verificationNote: 'Article 5.1, 8, and 12 verified against NBE directive PDF search snippets & stockmarket.et; full PDF line review pending.',
    supersedes: 'SBB/27/2001',
    summary:
      'Active directive (effective Nov 10, 2025; repeals SBB/27/2001): caps a bank’s consolidated daily net open FX position at ±18% of Tier 1 (going-concern) capital using the shorthand method. Breaches must be squared by close of the next business day; uncorrected excess triggers a 10% annualized interest penalty. Reporting fines: 10,000 ETB/day late daily report, 50,000 ETB misreporting/manipulation.',
    url: 'https://nbe.gov.et/directives/',
    entities: [
      'NBE', 'SBB/96/2025', 'SBB/27/2001', 'FX', 'forex', 'exposure', '18%', 'Tier 1',
      'bank', 'banks', 'open position', 'penalty', '10%', '10,000', '50,000', 'directive',
    ],
    score: 95,
  },
  {
    id: 'ref-nbe-sbb-27-2001',
    code: 'SBB/27/2001',
    regulator: 'NBE',
    title: 'NBE Directive SBB/27/2001 — Prior Bank FX Open Position Limit (REPEALED)',
    status: 'repealed',
    effectiveDate: '2001-01-01',
    publicationDate: '2001-01-01',
    article: 'Repealed in full by SBB/96/2025 on November 10, 2025',
    verificationStatus: 'secondary_verified',
    verificationNote: 'Repeal status confirmed against NBE SBB/96/2025 references.',
    amendedBy: ['SBB/96/2025'],
    summary:
      'REPEALED — no longer in force. Replaced on November 10, 2025 by Directive No. SBB/96/2025 (±18% Tier 1 capital consolidated net open FX exposure limit).',
    url: 'https://nbe.gov.et/directives/',
    entities: ['NBE', 'SBB/27/2001', 'SBB/96/2025', 'repealed', 'old', 'exposure', 'FX'],
    score: 88,
  },
  {
    id: 'ref-nbe-sbb-95-2025',
    code: 'SBB/95/2025',
    regulator: 'NBE',
    title: 'NBE Directive SBB/95/2025 — Risk-Based Capital Adequacy Requirements (Basel II/III)',
    status: 'active',
    effectiveDate: '2026-01-01',
    publicationDate: '2025-11-01',
    article: 'Basel II/III risk-weighted capital framework [exact sub-articles pending full PDF check]',
    verificationStatus: 'secondary_verified',
    verificationNote: 'Framework confirmed active via NBE & HKTDC/Addis Standard coverage; distinct from the separate proposed 15B ETB paid-up floor draft.',
    summary:
      'Active risk-based capital directive aligning Ethiopian banks with Basel II/III (credit, market & operational risk). Summary disclosures cite 7% CET1, 9% Tier 1, and 11% Total Capital to RWA (pending full PDF clause check). Note: this is separate from the proposed 15B ETB minimum paid-up capital draft.',
    url: 'https://nbe.gov.et/directives/',
    entities: [
      'NBE', 'SBB/95/2025', 'capital', 'capital adequacy', 'CET1', 'Tier 1', 'RWA', 'Basel',
      'bank', 'banks', 'directive',
    ],
    score: 94,
  },
  {
    id: 'ref-nbe-cap-15b-draft',
    code: 'NBE-CAP-15B-DRAFT',
    regulator: 'NBE',
    title: 'PROPOSED DRAFT — 15 Billion ETB Minimum Paid-Up Capital Roadmap (Not Yet Effective Universally)',
    status: 'proposed_draft',
    effectiveDate: 'Proposed (not enacted universally)',
    publicationDate: '2026-10-01',
    article: 'Draft minimum paid-up capital directive [final enactment & effective date unconfirmed]',
    verificationStatus: 'secondary_verified',
    verificationNote: 'Reported as a draft proposal (Ethiopian Business Review / Capital Ethiopia); current universal active floor remains 5 billion ETB.',
    summary:
      'PROPOSED DRAFT — NOT currently an effective universal requirement for existing banks. Current baseline paid-up floor remains 5B ETB. The draft proposes raising the floor to 15B ETB upfront for new/foreign entrants and phased milestones for existing banks (7.5B/2029, 10B/2030, 12.5B/2031, 15B by June 30, 2032) if enacted.',
    url: 'https://nbe.gov.et/directives/',
    entities: [
      'NBE', '15B', '15 billion', '5 billion', 'paid-up capital', 'minimum capital',
      'draft', 'proposed', '2032', 'merger', 'bank', 'banks',
    ],
    score: 93,
  },
  {
    id: 'ref-ecma-esx-overview',
    code: 'ECMA/ESX',
    regulator: 'ECMA',
    title: 'ECMA & ESX — Ethiopian Capital Market Authority & Securities Exchange',
    status: 'active',
    effectiveDate: '2025-01-01',
    publicationDate: '2025-01-01',
    article: 'Capital Market Proclamation framework [specific licensing rules vary by instrument]',
    verificationStatus: 'secondary_verified',
    verificationNote: 'Overview verified against ECMA official portal (ecma.gov.et).',
    summary:
      'ECMA licenses, supervises, and regulates Ethiopia’s capital markets, brokers, investment advisors, and public issuers. ESX is Ethiopia’s regulated securities exchange for corporate equities, treasury bills, and government bonds.',
    url: 'https://ecma.gov.et/',
    entities: [
      'ECMA', 'ESX', 'capital market', 'securities exchange', 'stock exchange',
      'stock', 'bond', 'equity', 'broker', 'IPO', 'listing', 'investor',
    ],
    score: 90,
  },
];

const STATUS_BADGE: Record<RegulatoryStatus, string> = {
  active: 'ACTIVE',
  amended: 'AMENDED',
  repealed: 'REPEALED',
  proposed_draft: 'DRAFT',
};

/** Backwards-compatible Article view searched alongside live news inside Ask AI RAG. */
export const REGULATORY_REFERENCE_DOCS: readonly Article[] = REGULATORY_RECORDS.map((r) => ({
  id: r.id,
  sourceId: r.regulator === 'ECMA' ? 'ecma' : 'nbe',
  sourceName: `${r.code} · ${r.regulator} (${STATUS_BADGE[r.status]})`,
  isOfficial: true,
  badge: `${r.regulator} · ${STATUS_BADGE[r.status]}`,
  regulator: r.regulator,
  lang: 'en',
  title: r.title,
  snippet: `[${STATUS_BADGE[r.status]} | ${r.effectiveDate} | ${r.article}] ${r.summary}`.slice(0, 480),
  url: r.url,
  publishedAt: /^\d{4}-\d{2}-\d{2}$/.test(r.effectiveDate)
    ? `${r.effectiveDate}T00:00:00.000Z`
    : '2026-12-01T00:00:00.000Z',
  score: r.score,
  entities: [...r.entities],
}));

export function getRegulatoryRecordByCode(code: string): RegulatoryRecord | undefined {
  const norm = code.trim().toUpperCase();
  return REGULATORY_RECORDS.find((r) => r.code.toUpperCase() === norm);
}

/**
 * Resolves regulatory lineage and version conflicts for any user query.
 * Always surfaces newer amendments (e.g. FXD/05/2026), repealed rules (SBB/27/2001),
 * and proposed drafts (15B ETB) distinctly from active rules.
 */
export function resolveRelevantRegulatoryRecords(question: string): {
  records: RegulatoryRecord[];
  conflicts: string[];
} {
  const lower = question.toLowerCase();
  const matched = new Map<string, RegulatoryRecord>();
  const conflicts: string[] = [];

  const add = (code: string) => {
    const rec = getRegulatoryRecordByCode(code);
    if (rec) matched.set(rec.code, rec);
  };

  if (/\bsbb\/?27\/?2001\b/i.test(lower)) {
    add('SBB/27/2001');
    add('SBB/96/2025');
    conflicts.push('SBB/27/2001 is REPEALED — replaced by SBB/96/2025 effective 2025-11-10.');
  }
  if (/\bsbb\/?96(?:\/?2025)?\b|exposure|open position|18%|tier\s*1.*fx/i.test(lower)) {
    add('SBB/96/2025');
  }
  if (/\bfxd\/?01\/?2024\b/i.test(lower)) {
    add('FXD/01/2024');
    add('FXD/04/2026');
    add('FXD/05/2026');
    conflicts.push('FXD/01/2024 is AMENDED — read together with FXD/04/2026 (2026-02-12) and FXD/05/2026 (2026-05-25).');
  }
  if (/\bfxd\/?04\/?2026\b|forward\s*fx|hedg|retention|remittance/i.test(lower)) {
    add('FXD/04/2026');
    add('FXD/05/2026');
    conflicts.push('FXD/04/2026 was further amended on trade-finance/LC rules by FXD/05/2026 (2026-05-25).');
  }
  if (/\bfxd\/?05\/?2026\b|\blc\b|letter of credit|\bcad\b|acceptance|trade finance/i.test(lower)) {
    add('FXD/05/2026');
    add('FXD/04/2026');
  }
  if (/\bsbb\/?95\/?2025\b|basel|cet1|rwa|capital adequacy/i.test(lower)) {
    add('SBB/95/2025');
  }
  if (/(?<![\d.])(?:15|5)\s*(?:b|billion)\b.*(?:capital|etb|birr|floor|bank)|minimum.*capital|paid[- ]?up.*capital|\b2032\b/i.test(lower)) {
    add('NBE-CAP-15B-DRAFT');
    add('SBB/95/2025');
    conflicts.push('The 15B ETB paid-up floor is a PROPOSED DRAFT, not an effective universal requirement (current baseline floor: 5B ETB).');
  }
  if (/\becma\b|\besx\b|capital market|securities exchange|stock exchange/i.test(lower)) {
    add('ECMA/ESX');
  }

  // Generic NBE/FX directive query fallback: always return the latest active FX amendments.
  if (matched.size === 0 && /\b(nbe|directive|directives|fx|forex|foreign exchange|መመሪያ|ብሔራዊ ባንክ)\b/i.test(lower)) {
    add('FXD/05/2026');
    add('FXD/04/2026');
    add('SBB/96/2025');
  }

  return { records: [...matched.values()], conflicts: [...new Set(conflicts)] };
}
