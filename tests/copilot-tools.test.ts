import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calcFx,
  extractLiveFxTool,
  getBankCapitalTool,
  parseCalcQuery,
} from '../src/lib/copilot-tools';
import type { MarketsApiResponse } from '../src/lib/markets-data';
import {
  ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B,
  getRegulatoryRecordByCode,
  PROPOSED_BANK_CAPITAL_FLOOR_B,
  REGULATORY_RECORDS,
  resolveRelevantRegulatoryRecords,
} from '../src/lib/regulatory-refs';

function makeMarketsFixture(asOf: string, omitCbe = false): MarketsApiResponse {
  const spreads = [
    ...(omitCbe
      ? []
      : [{
          id: 'cbe' as const,
          bank: 'CBE',
          logo: '/banks/cbe.png',
          buy: 161.0,
          sell: 164.22,
          spreadPct: 2.0,
          asOf,
          sourceUrl: 'https://combanketh.et/en/exchange-rate/',
        }]),
    {
      id: 'dashen' as const,
      bank: 'Dashen Bank',
      logo: '/banks/dashen.png',
      buy: 161.63,
      sell: 164.86,
      spreadPct: 2.0,
      asOf,
      sourceUrl: 'https://dashenbanksc.com/daily-exchange-rates/',
    },
    {
      id: 'zemen' as const,
      bank: 'Zemen Bank',
      logo: '/banks/zemen.png',
      buy: 162.42,
      sell: 165.67,
      spreadPct: 2.0,
      asOf,
      sourceUrl: 'https://www.zemenbank.com/exchange-rates',
    },
  ];
  return {
    ok: true,
    updatedAt: `${asOf}T10:00:00.000Z`,
    asOf,
    sourcesOnline: omitCbe ? ['Dashen Bank', 'Zemen Bank'] : ['CBE Official API', 'Dashen Bank', 'Zemen Bank'],
    pairs: {
      'USD/ETB': {
        code: 'USD/ETB',
        label: 'US Dollar',
        series: [{ date: '2026-12-27', value: 162.0 }, { date: asOf, value: 163.2 }],
        seriesSource: 'Frankfurter Central Bank Ref',
        spreads,
        spot: 163.2,
        asOf,
      },
      'EUR/ETB': { code: 'EUR/ETB', label: 'Euro', series: [], seriesSource: 'Unavailable', spreads: [], spot: null, asOf },
      'GBP/ETB': { code: 'GBP/ETB', label: 'British Pound', series: [], seriesSource: 'Unavailable', spreads: [], spot: null, asOf },
    },
  };
}

describe('Regulatory version integrity & conflict resolution (regulatory-refs.ts)', () => {
  it('exposes source, article, effective date, status, and verification on every record', () => {
    assert.ok(REGULATORY_RECORDS.length >= 7);
    for (const r of REGULATORY_RECORDS) {
      assert.ok(r.code && r.url.startsWith('https://'));
      assert.ok(r.effectiveDate && r.publicationDate && r.article && r.verificationStatus);
      assert.ok(['active', 'amended', 'repealed', 'proposed_draft'].includes(r.status));
    }

    const sbb96 = getRegulatoryRecordByCode('SBB/96/2025');
    assert.equal(sbb96?.status, 'active');
    assert.equal(sbb96?.effectiveDate, '2025-11-10');
    assert.match(sbb96?.article ?? '', /Art\. 5\(5\.1\)/);

    const sbb27 = getRegulatoryRecordByCode('SBB/27/2001');
    assert.equal(sbb27?.status, 'repealed');

    const fxd05 = getRegulatoryRecordByCode('FXD/05/2026');
    assert.equal(fxd05?.status, 'active');
    assert.equal(fxd05?.effectiveDate, '2026-05-25');

    const draft15 = getRegulatoryRecordByCode('NBE-CAP-15B-DRAFT');
    assert.equal(draft15?.status, 'proposed_draft');
  });

  it('surfaces regulatory version conflicts for SBB/27/2001, FXD/04/2026, and 15B ETB draft', () => {
    const oldSbb = resolveRelevantRegulatoryRecords('What is the limit under SBB/27/2001?');
    assert.ok(oldSbb.records.some((r) => r.code === 'SBB/96/2025'));
    assert.ok(oldSbb.conflicts.some((c) => /REPEALED/i.test(c)));

    const fxd04 = resolveRelevantRegulatoryRecords('Rules in FXD/04/2026 for exporters');
    assert.ok(fxd04.records.some((r) => r.code === 'FXD/05/2026'));
    assert.ok(fxd04.conflicts.some((c) => /FXD\/05\/2026/i.test(c)));

    const cap15 = resolveRelevantRegulatoryRecords('Is 15 billion ETB minimum bank capital mandatory now?');
    assert.ok(cap15.records.some((r) => r.code === 'NBE-CAP-15B-DRAFT' && r.status === 'proposed_draft'));
    assert.ok(cap15.conflicts.some((c) => /PROPOSED DRAFT/i.test(c) && /5B ETB/i.test(c)));

    // Regression: "4.5B" in SBB/96 exposure calc must NOT match 5B/15B capital draft!
    const sbbCalc = resolveRelevantRegulatoryRecords('SBB/96 20B tier 1 4.5B');
    assert.ok(sbbCalc.records.some((r) => r.code === 'SBB/96/2025'));
    assert.ok(!sbbCalc.records.some((r) => r.code === 'NBE-CAP-15B-DRAFT'));
  });
});

describe('Deterministic FX tools, stale/missing data & math safety (copilot-tools.ts)', () => {
  it('flags stale (>24h) FX rates and lists missing banks honestly', () => {
    const nowMs = Date.parse('2026-12-29T00:00:00Z');
    const fresh = extractLiveFxTool(makeMarketsFixture('2026-12-28', true), 'USD/ETB', nowMs);
    assert.equal(fresh.stale, false);
    assert.deepEqual(fresh.missingBanks, ['CBE', 'Bank of Abyssinia']);

    const stale = extractLiveFxTool(makeMarketsFixture('2026-12-20', false), 'USD/ETB', nowMs);
    assert.equal(stale.stale, true);
    assert.deepEqual(stale.missingBanks, ['Bank of Abyssinia']);

    const empty = extractLiveFxTool(null, 'USD/ETB', nowMs);
    assert.equal(empty.stale, true);
    assert.equal(empty.missingBanks.length, 4);
  });

  it('computes accurate conversions and SBB/96/2025 penalty math while rejecting NaN/zero/inverted rates', () => {
    const conv = calcFx({
      kind: 'convert',
      amount: 1000,
      from: 'USD',
      to: 'ETB',
      buyRate: 161.63,
      sellRate: 164.86,
      bank: 'Dashen Bank',
    });
    assert.equal(conv.ok, true);
    if (conv.ok && conv.kind === 'convert') {
      assert.equal(conv.buyValue, 161630);
      assert.equal(conv.sellValue, 164860);
      assert.equal(conv.midValue, 163245); // mid = 163.245 exact
    }

    const rev = calcFx({
      kind: 'convert',
      amount: 16486,
      from: 'ETB',
      to: 'USD',
      buyRate: 161.63,
      sellRate: 164.86,
      bank: 'Dashen Bank',
    });
    assert.equal(rev.ok, true);
    if (rev.ok && rev.kind === 'convert') {
      assert.equal(rev.buyValue, 100);
    }

    // 20B Tier 1 -> max 3.6B; 4.5B open FX -> 0.9B excess -> 90M/yr -> 246,575.34/day
    const breach = calcFx({
      kind: 'sbb96_exposure',
      tier1CapitalEtb: 20_000_000_000,
      netOpenFxEtb: 4_500_000_000,
    });
    assert.equal(breach.ok, true);
    if (breach.ok && breach.kind === 'sbb96_exposure') {
      assert.equal(breach.breached, true);
      assert.equal(breach.exposurePct, 22.5);
      assert.equal(breach.maxAllowedEtb, 3_600_000_000);
      assert.equal(breach.excessEtb, 900_000_000);
      assert.equal(breach.annualizedPenaltyEtb, 90_000_000);
      assert.equal(breach.dailyPenaltyEtb, 246575.34);
    }

    // Invalid math guards
    assert.equal(calcFx({ kind: 'convert', amount: 0, from: 'USD', to: 'ETB', buyRate: 160, sellRate: 164, bank: 'X' }).ok, false);
    assert.equal(calcFx({ kind: 'convert', amount: Number.NaN, from: 'USD', to: 'ETB', buyRate: 160, sellRate: 164, bank: 'X' }).ok, false);
    assert.equal(calcFx({ kind: 'convert', amount: 100, from: 'USD', to: 'ETB', buyRate: 165, sellRate: 160, bank: 'X' }).ok, false);
    assert.equal(calcFx({ kind: 'sbb96_exposure', tier1CapitalEtb: 0, netOpenFxEtb: 100 }).ok, false);
    assert.equal(calcFx({ kind: 'sbb96_exposure', tier1CapitalEtb: 100, netOpenFxEtb: Number.POSITIVE_INFINITY }).ok, false);

    assert.deepEqual(parseCalcQuery('/calc 1000 USD'), { kind: 'convert', amount: 1000, currency: 'USD', toEtb: true });
    assert.deepEqual(parseCalcQuery('/calc 1.5B USD'), { kind: 'convert', amount: 1_500_000_000, currency: 'USD', toEtb: true });
    assert.deepEqual(parseCalcQuery('/calc SBB/96 20B tier 1 4.5B'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    // C-1 regressions: M vs B scaling, raw ETB, directive code 96 not parsed as Tier 1!
    assert.deepEqual(parseCalcQuery('SBB/96 20B tier 1 500M open'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 500_000_000,
    });
    assert.deepEqual(parseCalcQuery('SBB/96 20,000,000,000 tier 1 4,500,000,000'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    assert.deepEqual(parseCalcQuery('SBB/96 tier 1 20B open 4.5B'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    assert.deepEqual(parseCalcQuery('SBB/96 20000M tier 1 4500M'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    // H-1 regressions: negative conversions rejected, signed SBB/96 short preserved, FX->FX rejected!
    assert.equal(parseCalcQuery('/calc -100 USD')?.kind, 'invalid');
    assert.equal(parseCalcQuery('/calc 1000 USD to EUR')?.kind, 'invalid');
    assert.equal(parseCalcQuery('/calc 1000 EUR to USD')?.kind, 'invalid');
    assert.deepEqual(parseCalcQuery('SBB/96 20B tier 1 -4.5B open'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: -4_500_000_000,
    });
    // Residual edge cases verified by fresh independent audit:
    assert.deepEqual(parseCalcQuery('/calc SBB/96 500M open 20B tier 1'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 500_000_000,
    });
    assert.deepEqual(parseCalcQuery('/calc SBB/96 4.5B open FX 20B tier 1'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    assert.deepEqual(parseCalcQuery('/calc SBB/96 net open FX 4.5B tier 1 20B'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    assert.deepEqual(parseCalcQuery('/calc SBB/96 20b tier-1 4.5b open'), {
      kind: 'sbb96_exposure',
      tier1Etb: 20_000_000_000,
      openFxEtb: 4_500_000_000,
    });
    assert.equal(parseCalcQuery('/calc 1e9 USD')?.kind, 'invalid');
    assert.equal(parseCalcQuery('/calc 1000 USD -> EUR')?.kind, 'invalid');
    assert.equal(parseCalcQuery('/calc 1000 USD → EUR')?.kind, 'invalid');
    assert.equal(parseCalcQuery('/calc 1000 USD to 500 EUR')?.kind, 'invalid');
    assert.equal(parseCalcQuery('/calc 1000 USD EUR')?.kind, 'invalid');

    const cap = getBankCapitalTool(true);
    assert.equal(cap.activeUniversalFloorB, ACTIVE_UNIVERSAL_BANK_CAPITAL_FLOOR_B);
    assert.equal(cap.proposedFloorB, PROPOSED_BANK_CAPITAL_FLOOR_B);
    assert.equal(cap.proposalStatus, 'proposed_draft');
  });
});
