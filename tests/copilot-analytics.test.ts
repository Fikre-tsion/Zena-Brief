import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSmoothPath,
  computeCapitalGapAnalysis,
  computeLineScenario,
  computeSpreadOpportunities,
} from '../src/lib/copilot-analytics';

describe('Deterministic chart analytics & scenario engine (copilot-analytics.ts)', () => {
  it('pads Y-domain for <2% FX moves (anti-Lie-Factor) and computes finite volatility scenario bands', () => {
    const summary = computeLineScenario(
      [
        { label: '12-15', value: 162.1 },
        { label: '12-18', value: 162.42 },
        { label: '12-21', value: 161.95 },
        { label: '12-24', value: 161.6 },
        { label: '12-28', value: 161.67 },
      ],
      'ETB',
      'USD/ETB Trend',
    );
    assert.equal(summary.zoomedRange, true);
    assert.ok(summary.domainMax - summary.domainMin >= summary.mean * 0.019);
    assert.equal(summary.hasScenario, true);
    assert.equal(summary.scenarioPoints.length, 5);
    for (const pt of summary.scenarioPoints) {
      assert.ok(pt.low2 <= pt.low1 && pt.low1 <= pt.base && pt.base <= pt.high1 && pt.high1 <= pt.high2);
    }
    assert.match(summary.headline, /USD\/ETB/);
    assert.match(buildSmoothPath([{ x: 0, y: 10 }, { x: 20, y: 15 }, { x: 40, y: 12 }]), /^M .* C .* C /);
  });

  it('computes exact ETB savings per 1,000 units across bank buy/sell quotes', () => {
    const opp = computeSpreadOpportunities(
      [
        { bank: 'Dashen Bank', buy: 161.63, sell: 164.86, spread: 2.0 },
        { bank: 'Zemen Bank', buy: 162.1, sell: 164.1, spread: 1.23 },
      ],
      'USD/ETB Bank Spreads',
    );
    assert.ok(opp);
    assert.equal(opp.bestBuy.bank, 'Zemen Bank');
    assert.equal(opp.bestSell.bank, 'Zemen Bank');
    assert.equal(opp.sellGainPer1k, 470);
    assert.equal(opp.buySavePer1k, 760);
    assert.match(opp.headline, /760 ETB per 1,000 USD/);
  });

  it('sorts capital gap rows and computes years-to-15B retention sensitivity honestly', () => {
    const gap = computeCapitalGapAnalysis(
      [
        { label: 'CBE', value: 154.2, note: 'FY25' },
        { label: 'Zemen', value: 14.3, note: 'FY25' },
        { label: 'Dashen', value: 17.5, note: 'FY25' },
      ],
      'B ETB',
      5,
      15,
    );
    assert.equal(gap.rows[0].label, 'CBE');
    assert.equal(gap.clearedTargetCount, 2);
    const zemen = gap.rows.find((r) => r.label === 'Zemen');
    assert.ok(zemen);
    assert.equal(zemen.gapToTarget, -0.7);
    assert.ok(zemen.yearsAt10 !== null && zemen.yearsAt30 !== null && zemen.yearsAt30 < zemen.yearsAt10);
  });
});
