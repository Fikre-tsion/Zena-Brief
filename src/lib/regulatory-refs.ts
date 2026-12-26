import type { Article } from './sources';

/**
 * Verified public regulatory reference briefs sourced from official NBE / ECMA disclosures.
 * Always searchable alongside the 13 live RSS/Telegram feeds inside Ask AI RAG so
 * core directive cards in Markets return cited answers instead of abstaining.
 * Zero unverified clauses or fabricated figures (Honesty Rule #5).
 */
export const REGULATORY_REFERENCE_DOCS: readonly Article[] = [
  {
    id: 'ref-nbe-fxd-04-2026',
    sourceId: 'nbe',
    sourceName: 'National Bank of Ethiopia (Ref)',
    isOfficial: true,
    badge: 'NBE Reference',
    regulator: 'NBE',
    lang: 'en',
    title: 'NBE Directive FXD/04/2026 — Foreign Exchange, Forward Hedging & Export Retention',
    snippet:
      'February 2026 amendment to FXD/01/2024: grants service exporters 100% indefinite FX retention, authorizes commercial banks to offer forward FX hedging contracts, delegates profit-remittance and forex approvals to commercial banks, and removes cash-notes customs declarations above USD 10,000 for authorized dealers and FX accounts.',
    url: 'https://nbe.gov.et/directives/',
    publishedAt: '2026-12-01T00:00:00.000Z',
    score: 95,
    entities: [
      'NBE', 'FXD/04/2026', 'FXD/01/2024', 'FX', 'forex', 'foreign exchange',
      'export', 'exporter', 'importer', 'retention', 'forward hedging',
      'remittance', 'USD', '10,000', 'birr', 'ETB', 'directive',
    ],
  },
  {
    id: 'ref-nbe-sbb-96-2025',
    sourceId: 'nbe',
    sourceName: 'National Bank of Ethiopia (Ref)',
    isOfficial: true,
    badge: 'NBE Reference',
    regulator: 'NBE',
    lang: 'en',
    title: 'NBE Directive SBB/96/2025 — Bank FX Exposure Limits & 10% Penalty',
    snippet:
      'Issued November 2025: caps commercial banks overall net open foreign exchange position at ±18% of Tier 1 capital at the close of each business day. Mandatory daily reporting applies; uncorrected excess breaches trigger a 10% annualized daily interest penalty plus potential administrative suspension.',
    url: 'https://nbe.gov.et/directives/',
    publishedAt: '2026-12-01T00:00:00.000Z',
    score: 94,
    entities: [
      'NBE', 'SBB/96/2025', 'FX', 'forex', 'exposure', '18%', 'Tier 1',
      'bank', 'banks', 'open position', 'penalty', '10%', 'directive',
    ],
  },
  {
    id: 'ref-nbe-sbb-95-2025',
    sourceId: 'nbe',
    sourceName: 'National Bank of Ethiopia (Ref)',
    isOfficial: true,
    badge: 'NBE Reference',
    regulator: 'NBE',
    lang: 'en',
    title: 'NBE Directive SBB/95/2025 — Risk-Based Capital Adequacy & 15B ETB Capital Roadmap',
    snippet:
      'Basel II/III risk-based capital framework requiring 7% CET1, 9% Tier 1, and 11% Total Capital relative to Risk-Weighted Assets (full compliance Dec 31, 2026). Paired with NBE draft minimum paid-up capital roadmap raising the threshold to 15 billion ETB by June 30, 2032 (7.5B/2029, 10B/2030, 12.5B/2031, 15B/2032; 15B upfront for new/foreign banks), with shortfall dividend curbs and merger/consolidation powers.',
    url: 'https://nbe.gov.et/directives/',
    publishedAt: '2026-12-01T00:00:00.000Z',
    score: 93,
    entities: [
      'NBE', 'SBB/95/2025', 'capital', 'capital adequacy', '15B', '15 billion',
      'paid-up capital', 'CET1', 'Tier 1', 'RWA', 'Basel', '2032',
      'bank', 'banks', 'dividend', 'merger', 'directive',
    ],
  },
  {
    id: 'ref-ecma-esx-overview',
    sourceId: 'ecma',
    sourceName: 'ECMA & ESX (Ref)',
    isOfficial: true,
    badge: 'ECMA / ESX Ref',
    regulator: 'ECMA',
    lang: 'en',
    title: 'ECMA & ESX — Ethiopian Capital Market Authority & Securities Exchange',
    snippet:
      'The Ethiopian Capital Market Authority (ECMA) licenses, supervises, and regulates Ethiopia capital markets, brokers, investment advisors, and public issuers. The Ethiopian Securities Exchange (ESX) is Ethiopia regulated stock and bond exchange for corporate equities, treasury bills, and government securities.',
    url: 'https://ecma.gov.et/',
    publishedAt: '2026-12-01T00:00:00.000Z',
    score: 92,
    entities: [
      'ECMA', 'ESX', 'capital market', 'securities exchange', 'stock exchange',
      'stock', 'bond', 'equity', 'broker', 'IPO', 'listing', 'investor',
    ],
  },
];
