import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  fetchGlobalIntel,
  formatUsdCompact,
  parseFewsNetPrices,
  parseImfSeries,
  parseReliefWebReports,
  parseWorldBankDocs,
  parseWorldBankIndicator,
  parseWorldBankProjects,
  safeIntelUrl,
} from '../src/lib/global-intel';

describe('Global Ethiopia intelligence parsers & safety (global-intel.ts)', () => {
  it('enforces strict HTTPS allowlist and upgrades http documents.worldbank.org links only', () => {
    assert.equal(
      safeIntelUrl('http://documents.worldbank.org/curated/en/123/doc.pdf'),
      'https://documents.worldbank.org/curated/en/123/doc.pdf',
    );
    assert.equal(
      safeIntelUrl('https://projects.worldbank.org/en/projects-operations/project-detail/P178808'),
      'https://projects.worldbank.org/en/projects-operations/project-detail/P178808',
    );
    assert.equal(safeIntelUrl('http://evil.example/file.pdf'), null);
    assert.equal(safeIntelUrl('javascript:alert(1)'), null);
    assert.equal(safeIntelUrl('https://user:pass@documents.worldbank.org/a.pdf'), null);
  });

  it('parses World Bank documents, projects, and macro indicator payloads accurately', () => {
    const docs = parseWorldBankDocs({
      documents: {
        facets: {},
        D34466166: {
          id: '34466166',
          last_modified_date: '2025-03-12T00:00:00Z',
          docdt: '2025-03-12T00:00:00Z',
          docty: 'Procurement Plan',
          display_title: 'Ethiopia -\n  Governance Modernization Project - Procurement Plan',
          url: 'http://documents.worldbank.org/curated/en/099/P178808.pdf',
        },
        BAD: {
          id: '999',
          docdt: '2025-03-13T00:00:00Z',
          display_title: 'Untrusted doc',
          url: 'https://evil.example/phish.pdf',
        },
      },
    });
    assert.equal(docs.length, 1);
    assert.equal(docs[0].url, 'https://documents.worldbank.org/curated/en/099/P178808.pdf');
    assert.equal(docs[0].title, 'Ethiopia - Governance Modernization Project - Procurement Plan');

    const projects = parseWorldBankProjects({
      projects: {
        P178808: {
          id: 'P178808',
          project_name: 'Governance Modernization Project',
          totalamt: '70,000,000',
          boardapprovaldate: '2024-09-10T00:00:00Z',
          url: 'https://projects.worldbank.org/en/projects-operations/project-detail/P178808',
          status: 'Active',
          project_abstract: { 'cdata!': 'Improve public financial management capacity.' },
        },
      },
    });
    assert.equal(projects.length, 1);
    assert.equal(projects[0].amountUsd, 70_000_000);
    assert.equal(projects[0].amountLabel, '$70M');
    assert.equal(formatUsdCompact(1_250_000_000), '$1.25B');

    const cpi = parseWorldBankIndicator(
      [
        { lastupdated: '2026-12-16' },
        [
          { date: '2025', value: 13.2296 },
          { date: '2024', value: 21.0377 },
          { date: '2023', value: null },
        ],
      ],
      'FP.CPI.TOTL.ZG',
      'CPI Inflation (World Bank)',
    );
    assert.ok(cpi);
    assert.equal(cpi.latestYear, 2025);
    assert.equal(cpi.latestValue, 13.2);
    assert.equal(cpi.updatedAt, '2026-12-16');
    assert.equal(cpi.points.length, 2);
  });

  it('parses IMF DataMapper ETH series and marks forecast years cleanly', () => {
    const imf = parseImfSeries(
      {
        values: {
          PCPIPCH: {
            SDN: { '2025': 100 },
            ETH: { '1990': 5.2, '2024': 26.6, '2025': 16, '2026': 11.7, '2027': 12.3 },
          },
        },
      },
      'PCPIPCH',
      'CPI Inflation Forecast (IMF WEO)',
      [2024, 2025, 2026, 2027],
      2026,
    );
    assert.ok(imf);
    assert.equal(imf.points.length, 4);
    assert.equal(imf.latestYear, 2026);
    assert.equal(imf.latestValue, 11.7);
    assert.equal(imf.points[1].isForecast, undefined);
    assert.equal(imf.points[2].isForecast, true);
  });

  it('parses FEWS NET public rows, deduplicates by market+product, and ranks recent staples first', () => {
    const rows = parseFewsNetPrices({
      results: [
        {
          data_usage_policy: 'Public',
          market: 'Addis Ababa, Merkato',
          admin_1: 'Addis Ababa',
          product: 'Beans (Haricot)',
          price_type: 'Retail',
          unit: 'kg',
          currency: 'ETB',
          value: 178.8,
          common_currency_price: 1.1508,
          pct_change_from_one_year_ago: 47.76,
          period_date: '2026-01-31',
          is_staple_food: false,
        },
        {
          data_usage_policy: 'Public',
          market: 'Addis Ababa, Merkato',
          admin_1: 'Addis Ababa',
          product: 'Teff (Mixed)',
          price_type: 'Retail',
          unit: 'kg',
          currency: 'ETB',
          value: 120.4,
          common_currency_price: 0.77,
          pct_change_from_one_year_ago: 18.2,
          period_date: '2026-01-31',
          is_staple_food: true,
        },
        {
          data_usage_policy: 'Restricted',
          market: 'Secret Market',
          product: 'Oil',
          value: 99,
          period_date: '2026-02-01',
        },
      ],
    });
    assert.equal(rows.length, 2, 'drops restricted rows');
    assert.equal(rows[0].product, 'Teff (Mixed)', 'staple food sorts ahead of non-staple on same date');
    assert.equal(rows[1].usdValue, 1.15);
    assert.equal(rows[1].pctChangeYoY, 47.8);
  });

  it('parses ReliefWeb v2 items safely and gates live calls cleanly without appname', async () => {
    const parsed = parseReliefWebReports({
      data: [
        {
          id: '412345',
          fields: {
            title: 'Ethiopia Humanitarian Situation Report',
            url: 'https://reliefweb.int/report/ethiopia/test',
            date: { created: '2026-12-20T10:00:00+00:00' },
            source: [{ shortname: 'OCHA' }],
          },
        },
      ],
    });
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].primarySource, 'OCHA');

    const prevAppName = process.env.RELIEFWEB_APPNAME;
    delete process.env.RELIEFWEB_APPNAME;
    const origFetch = globalThis.fetch;
    const calledUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calledUrls.push(String(input));
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    try {
      const snap = await fetchGlobalIntel({ appName: '' });
      const rw = snap.sources.find((s) => s.key === 'reliefWeb');
      assert.equal(rw?.status, 'awaiting_appname');
      assert.ok(!calledUrls.some((u) => u.includes('reliefweb.int')), 'must NOT call ReliefWeb without approved appname');
    } finally {
      globalThis.fetch = origFetch;
      if (prevAppName !== undefined) process.env.RELIEFWEB_APPNAME = prevAppName;
    }
  });
});
