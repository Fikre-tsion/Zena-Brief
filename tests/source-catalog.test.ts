import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyTasteProfile, explainStoryReason, rankAdaptiveFeed } from '../src/lib/adaptive-ranker';
import { extractStoryBody } from '../src/lib/tts';
import { basicGroups, toStories } from '../src/lib/cluster';
import { computeOfficialBonus, isPrivateIpAddress, parseRss, parseTelegram } from '../src/lib/fetcher';
import { matchesWatchlist } from '../src/lib/decision-brief';
import {
  canStoreFullText,
  filterSourcesByEdition,
  filterStoriesByEdition,
  getLicenseStatus,
  getOfficialClass,
  getPublisherGroup,
  getSourceCatalogEntry,
  getSourceMaxItems,
  SOURCE_CATALOG,
} from '../src/lib/source-catalog';
import { CORE_SOURCES, SOURCES, type Article, type Story } from '../src/lib/sources';

const NOW = Date.parse('2026-12-28T12:00:00.000Z');

function makeArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: overrides.id ?? 'a1',
    sourceId: overrides.sourceId ?? 'shega',
    sourceName: overrides.sourceName ?? 'Shega',
    isOfficial: overrides.isOfficial ?? false,
    ...(overrides.badge ? { badge: overrides.badge } : {}),
    ...(overrides.regulator ? { regulator: overrides.regulator } : {}),
    lang: overrides.lang ?? 'en',
    title: overrides.title ?? 'Sample headline on Ethiopia economic policy',
    snippet: overrides.snippet ?? 'Compact preview text capped to editorial length.',
    ...(overrides.fullText !== undefined ? { fullText: overrides.fullText } : {}),
    url: overrides.url ?? 'https://shega.co/post/sample-item',
    publishedAt: overrides.publishedAt ?? '2026-12-28T10:00:00.000Z',
    score: overrides.score ?? 50,
  };
}

describe('Canonical Source Catalog (source-catalog.ts)', () => {
  it('covers all 38 SOURCES plus 4 global-intel API entries with exact IDs and zero duplicates', () => {
    assert.equal(CORE_SOURCES.length, 13);
    assert.equal(SOURCES.length, 38);
    assert.equal(SOURCE_CATALOG.length, 42);

    const ids = new Set<string>();
    for (const entry of SOURCE_CATALOG) {
      assert.ok(!ids.has(entry.id), `Duplicate catalog id: ${entry.id}`);
      ids.add(entry.id);
      assert.ok(entry.publisherGroup.trim().length > 0, `${entry.id} missing publisherGroup`);
      assert.ok(entry.editions.length >= 1, `${entry.id} must map to at least 1 edition`);
      assert.ok(entry.region.length >= 1, `${entry.id} must declare region`);
      assert.ok(entry.languages.length >= 1, `${entry.id} must declare languages`);
    }

    for (const source of SOURCES) {
      const entry = getSourceCatalogEntry(source.id);
      assert.ok(entry, `Missing catalog entry for ${source.id}`);
      assert.equal(entry.channel, source.type, `${source.id} channel must match source.type`);
      assert.equal(entry.enabled, source.defaultEnabled, `${source.id} enabled must match defaultEnabled`);
      assert.equal(source.publisherGroup, entry.publisherGroup);
      assert.equal(source.officialClass, entry.officialClass);
      assert.equal(source.licenseStatus, entry.licenseStatus);
      assert.deepEqual(source.editions, entry.editions);
    }

    for (const apiId of ['worldbank', 'imf', 'fewsnet'] as const) {
      const entry = getSourceCatalogEntry(apiId);
      assert.ok(entry, `Missing API source ${apiId}`);
      assert.equal(entry.channel, 'api');
      assert.equal(entry.officialClass, 'multilateral');
      assert.equal(entry.licenseStatus, 'open_cc_by');
      assert.equal(entry.enabled, true);
    }

    const reliefweb = getSourceCatalogEntry('reliefweb');
    assert.ok(reliefweb);
    assert.equal(reliefweb.channel, 'api');
    assert.equal(reliefweb.officialClass, 'multilateral');
    assert.equal(reliefweb.licenseStatus, 'open_cc_by');
    assert.equal(reliefweb.enabled, false, 'reliefweb must stay disabled until RELIEFWEB_APPNAME is set');
  });

  it('applies the 3 verified RSS redirect URL fixes', () => {
    const byId = new Map(SOURCES.map((s) => [s.id, s]));
    assert.equal(byId.get('how-we-made-it')?.url, 'https://www.howwemadeitinafrica.com/feed');
    assert.equal(byId.get('fana-en')?.url, 'https://www.fanamc.com/english/feed/');
    assert.equal(byId.get('condia')?.url, 'https://thecondia.com/feed/');
  });

  it('merges sibling publisherGroup pairings and keeps all other publishers unique', () => {
    assert.equal(getPublisherGroup('fana'), 'fana_media');
    assert.equal(getPublisherGroup('fana-en'), 'fana_media');
    assert.equal(getPublisherGroup('addis-standard'), 'addis_standard');
    assert.equal(getPublisherGroup('addis-standard-am'), 'addis_standard');
    assert.equal(getPublisherGroup('techcrunch-ai'), 'techcrunch');
    assert.equal(getPublisherGroup('techcrunch-startups'), 'techcrunch');
    assert.equal(getPublisherGroup('tikvah'), 'tikvah');
    assert.equal(getPublisherGroup('tikvah-sport'), 'tikvah');

    const seenGroups = new Map<string, string[]>();
    for (const entry of SOURCE_CATALOG) {
      const list = seenGroups.get(entry.publisherGroup) ?? [];
      list.push(entry.id);
      seenGroups.set(entry.publisherGroup, list);
    }
    const multiIdGroups = [...seenGroups.entries()]
      .filter(([, ids]) => ids.length > 1)
      .sort(([a], [b]) => a.localeCompare(b));
    assert.deepEqual(multiIdGroups, [
      ['addis_standard', ['addis-standard', 'addis-standard-am']],
      ['fana_media', ['fana', 'fana-en']],
      ['techcrunch', ['techcrunch-ai', 'techcrunch-startups']],
      ['tikvah', ['tikvah', 'tikvah-sport']],
    ]);
  });

  it('deduplicates outletCount by publisherGroup in cluster.ts and adaptive-ranker.ts', () => {
    const fanaAm = makeArticle({
      id: 'fana-am-1',
      sourceId: 'fana',
      sourceName: 'Fana Media Corp',
      lang: 'am',
      title: 'ፋና ዜና፡ የኢትዮጵያ የንግድ ስምምነት ተፈረመ',
      snippet: 'ስምምነቱ በአዲስ አበባ ተፈርሟል።',
      url: 'https://t.me/fanatelevision/100',
    });
    const fanaEn = makeArticle({
      id: 'fana-en-1',
      sourceId: 'fana-en',
      sourceName: 'Fana English',
      lang: 'en',
      title: 'Ethiopia signs regional trade agreement in Addis Ababa',
      snippet: 'Officials signed the accord today in Addis Ababa.',
      url: 'https://www.fanamc.com/english/trade-agreement',
    });

    const fanaStories = toStories([{ articles: [fanaAm, fanaEn] }], NOW);
    assert.equal(fanaStories.length, 1);
    assert.equal(fanaStories[0].scoreBreakdown.outletCount, 1);
    assert.equal(fanaStories[0].scoreBreakdown.sourceBonus, 3);
    assert.equal(fanaStories[0].confidence, 'single');

    const asEn = makeArticle({
      id: 'as-en-1',
      sourceId: 'addis-standard',
      sourceName: 'Addis Standard',
      lang: 'en',
      title: 'Parliament opens special budget session',
      snippet: 'Lawmakers convened to review allocations.',
      url: 'https://t.me/AddisstandardEng/200',
    });
    const asAm = makeArticle({
      id: 'as-am-1',
      sourceId: 'addis-standard-am',
      sourceName: 'Addis Standard (አማ)',
      lang: 'am',
      title: 'ፓርላማ ልዩ የበጀት ስብሰባ አካሄደ',
      snippet: 'የሕዝብ ተወካዮች ምክር ቤት ዝርዝር ተወያይቷል።',
      url: 'https://t.me/AddisstandardAmh/201',
    });
    const asStories = toStories([{ articles: [asEn, asAm] }], NOW);
    assert.equal(asStories.length, 1);
    assert.equal(asStories[0].scoreBreakdown.outletCount, 1);
    assert.equal(asStories[0].scoreBreakdown.sourceBonus, 3);
    assert.equal(asStories[0].confidence, 'single');

    const crossOutlet = toStories([{ articles: [fanaEn, asEn] }], NOW);
    assert.equal(crossOutlet.length, 1);
    assert.equal(crossOutlet[0].scoreBreakdown.outletCount, 2);
    assert.equal(crossOutlet[0].scoreBreakdown.sourceBonus, 6);
    assert.equal(crossOutlet[0].confidence, 'medium');

    // adaptive-ranker.ts must also avoid inflating consensus when given sibling feeds with stale outletCount: 2
    const inflatedStory: Story = {
      ...fanaStories[0],
      scoreBreakdown: {
        ...fanaStories[0].scoreBreakdown,
        outletCount: 2,
      },
    };
    const ranked = rankAdaptiveFeed([inflatedStory], createEmptyTasteProfile(NOW), { nowMs: NOW });
    assert.equal(ranked.stories.length, 1);
    assert.ok(
      !ranked.stories[0].reasons.codes.some((c) => c.startsWith('consensus:')),
      'sibling fana + fana-en feeds must not trigger multi-outlet consensus badge',
    );
  });

  it('gates official trust bonus strictly by officialClass (primary_regulator +20/+8, multilateral +10/+4, wire_or_media 0)', () => {
    const t24h = new Date(NOW - 24 * 3_600_000).toISOString();
    const t4d = new Date(NOW - 96 * 3_600_000).toISOString();
    const t9d = new Date(NOW - 216 * 3_600_000).toISOString();

    assert.equal(getOfficialClass('nbe'), 'primary_regulator');
    assert.equal(getOfficialClass('ecma'), 'primary_regulator');
    assert.equal(getOfficialClass('esx'), 'primary_regulator');
    assert.equal(getOfficialClass('ethio-telecom'), 'wire_or_media');
    assert.equal(getOfficialClass('ephi'), 'wire_or_media');
    assert.equal(getOfficialClass('sphmmc'), 'wire_or_media');
    assert.equal(getOfficialClass('ena'), 'wire_or_media');
    assert.equal(getOfficialClass('ebc'), 'wire_or_media');
    assert.equal(getOfficialClass('unknown-outlet'), 'wire_or_media');

    assert.equal(computeOfficialBonus({ sourceId: 'nbe', isOfficial: true, publishedAt: t24h }, NOW), 20);
    assert.equal(computeOfficialBonus({ sourceId: 'nbe', isOfficial: true, publishedAt: t4d }, NOW), 8);
    assert.equal(computeOfficialBonus({ sourceId: 'nbe', isOfficial: true, publishedAt: t9d }, NOW), 0);
    assert.equal(computeOfficialBonus({ sourceId: 'ecma', isOfficial: true, publishedAt: t24h }, NOW), 20);
    assert.equal(computeOfficialBonus({ sourceId: 'esx', isOfficial: true, publishedAt: t4d }, NOW), 8);

    assert.equal(computeOfficialBonus({ sourceId: 'worldbank', isOfficial: true, publishedAt: t24h }, NOW), 10);
    assert.equal(computeOfficialBonus({ sourceId: 'imf', isOfficial: true, publishedAt: t4d }, NOW), 4);
    assert.equal(computeOfficialBonus({ sourceId: 'fewsnet', isOfficial: true, publishedAt: t9d }, NOW), 0);

    // State telecom & media marked isOfficial: true must NEVER get regulator bonus.
    assert.equal(computeOfficialBonus({ sourceId: 'ethio-telecom', isOfficial: true, publishedAt: t24h }, NOW), 0);
    assert.equal(computeOfficialBonus({ sourceId: 'ephi', isOfficial: true, publishedAt: t24h }, NOW), 0);
    assert.equal(computeOfficialBonus({ sourceId: 'ena', isOfficial: true, publishedAt: t24h }, NOW), 0);
    assert.equal(computeOfficialBonus({ sourceId: 'unknown-promo', isOfficial: true, publishedAt: t24h }, NOW), 0);

    // Legacy synthetic unit tests omitting sourceId fall back to isOfficial.
    assert.equal(computeOfficialBonus({ isOfficial: true, publishedAt: t24h }, NOW), 20);
    assert.equal(computeOfficialBonus({ isOfficial: true, publishedAt: t4d }, NOW), 8);
    assert.equal(computeOfficialBonus({ isOfficial: false, publishedAt: t24h }, NOW), 0);
  });

  it('enforces licenseStatus fullText gating across parseRss, parseTelegram, and cluster.ts with fail-closed defaults', () => {
    assert.equal(getLicenseStatus('nbe'), 'public_record');
    assert.equal(getLicenseStatus('ecma'), 'public_record');
    assert.equal(getLicenseStatus('esx'), 'public_record');
    assert.equal(getLicenseStatus('ephi'), 'public_record');
    assert.equal(getLicenseStatus('sphmmc'), 'public_record');
    assert.equal(getLicenseStatus('ena'), 'public_record');
    assert.equal(getLicenseStatus('worldbank'), 'open_cc_by');
    assert.equal(getLicenseStatus('shega'), 'headline_link_only');
    assert.equal(getLicenseStatus('unknown-source'), 'headline_link_only');

    assert.equal(canStoreFullText('nbe'), true);
    assert.equal(canStoreFullText('ecma'), true);
    assert.equal(canStoreFullText('worldbank'), true);
    assert.equal(canStoreFullText('shega'), false);
    assert.equal(canStoreFullText('ethio-telecom'), false);
    assert.equal(canStoreFullText('unknown-source'), false);

    const longDesc = 'Long detailed notice body. '.repeat(20).trim();
    const rssXml = `
      <rss><channel><item>
        <title>Test notice headline for license gating</title>
        <link>https://example.org/notice/1</link>
        <pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate>
        <description>${longDesc}</description>
      </item></channel></rss>
    `;
    const shegaSource = SOURCES.find((s) => s.id === 'shega')!;
    const ecmaSource = SOURCES.find((s) => s.id === 'ecma')!;
    assert.equal(parseRss(rssXml, shegaSource)[0].fullText, undefined, 'headline_link_only RSS must omit fullText');
    assert.ok(parseRss(rssXml, ecmaSource)[0].fullText, 'public_record RSS must retain fullText');

    const tgBody = 'Headline line for telegram notice\n' + 'Additional public paragraph text. '.repeat(15).trim();
    const tgHtml = `
      <div class="tgme_widget_message" data-post="chan/42">
        <div class="tgme_widget_message_text js-message_text">${tgBody}</div>
        <span class="tgme_widget_message_date"><time datetime="2026-12-28T10:00:00+00:00"></time></span>
      </div>
    `;
    const asSource = SOURCES.find((s) => s.id === 'addis-standard')!;
    const telecomSource = SOURCES.find((s) => s.id === 'ethio-telecom')!;
    const nbeSource = SOURCES.find((s) => s.id === 'nbe')!;
    assert.equal(parseTelegram(tgHtml, asSource)[0].fullText, undefined, 'headline_link_only TG must omit fullText');
    assert.equal(parseTelegram(tgHtml, telecomSource)[0].fullText, undefined, 'ethio-telecom TG must omit fullText');
    assert.ok(parseTelegram(tgHtml, nbeSource)[0].fullText, 'public_record TG must retain fullText');

    // Defense-in-depth in cluster.ts even if upstream injected fullText
    const clustered = basicGroups(
      [
        makeArticle({
          id: 'inj-shega',
          sourceId: 'shega',
          fullText: longDesc,
          url: 'https://shega.co/post/injected',
        }),
        makeArticle({
          id: 'inj-unknown',
          sourceId: 'mystery-blog',
          fullText: longDesc,
          url: 'https://mystery.example.com/post/1',
        }),
        makeArticle({
          id: 'inj-nbe',
          sourceId: 'nbe',
          sourceName: 'National Bank of Ethiopia',
          isOfficial: true,
          fullText: longDesc,
          url: 'https://t.me/nbethiopia/999',
        }),
      ],
      NOW,
    );
    const byId = new Map(clustered.map((s) => [s.id, s.articles[0]]));
    assert.equal(byId.get('inj-shega')?.fullText, undefined);
    assert.equal(byId.get('inj-unknown')?.fullText, undefined);
    assert.equal(byId.get('inj-nbe')?.fullText, longDesc);
  });

  it('caps parsed RSS items at maxItems=30 for high-volume feeds like openai-news', () => {
    for (const id of ['openai-news', 'deepmind-blog', 'huggingface-blog', 'condia'] as const) {
      assert.equal(getSourceCatalogEntry(id)?.maxItems, 30);
      assert.equal(getSourceMaxItems(id, 20), 30);
      assert.equal(SOURCES.find((s) => s.id === id)?.maxItems, 30);
    }

    const buildXml = (count: number) =>
      `<rss><channel>${Array.from({ length: count }, (_, i) => `
        <item>
          <title>Synthetic feed item number ${i + 1}</title>
          <link>https://openai.com/news/item-${i + 1}</link>
          <pubDate>Mon, 28 Dec 2026 10:${String(i % 60).padStart(2, '0')}:00 GMT</pubDate>
          <description>Short summary ${i + 1}.</description>
        </item>`).join('')}</channel></rss>`;

    const openaiSource = SOURCES.find((s) => s.id === 'openai-news')!;
    const parsed45 = parseRss(buildXml(45), openaiSource);
    assert.ok(parsed45.length > 0 && parsed45.length <= 30, `Expected <= 30 items, got ${parsed45.length}`);
    assert.equal(parsed45.length, 30);

    const parsed1500 = parseRss(buildXml(1500), openaiSource);
    assert.equal(parsed1500.length, 30);

    const shegaSource = SOURCES.find((s) => s.id === 'shega')!;
    const parsedShega = parseRss(buildXml(35), shegaSource);
    assert.equal(parsedShega.length, 20);
  });

  it('filters sources and stories cleanly by edition (daily, markets, horn-sitrep)', () => {
    const dailySources = filterSourcesByEdition(SOURCES, 'daily');
    const marketsSources = filterSourcesByEdition(SOURCES, 'markets');
    const hornSources = filterSourcesByEdition(SOURCES, 'horn-sitrep');

    assert.ok(dailySources.some((s) => s.id === 'tikvah-sport'));
    assert.ok(!marketsSources.some((s) => s.id === 'tikvah-sport'));
    assert.ok(!hornSources.some((s) => s.id === 'tikvah-sport'));

    assert.ok(marketsSources.some((s) => s.id === 'nbe'));
    assert.ok(marketsSources.some((s) => s.id === 'birrmetrics'));
    assert.ok(marketsSources.some((s) => s.id === 'condia'));
    assert.ok(!marketsSources.some((s) => s.id === 'africanews'));

    assert.ok(hornSources.some((s) => s.id === 'africanews'));
    assert.ok(hornSources.some((s) => s.id === 'wazema'));
    assert.ok(!hornSources.some((s) => s.id === 'openai-news'));

    const stories = basicGroups(
      [
        makeArticle({
          id: 'st-sport',
          sourceId: 'tikvah-sport',
          title: 'Ethiopian Premier League derby ends in dramatic draw',
          url: 'https://t.me/tikvahethsport/1',
        }),
        makeArticle({
          id: 'st-mkt',
          sourceId: 'birrmetrics',
          title: 'Commercial banks adjust treasury bill bidding ahead of quarter close',
          url: 'https://birrmetrics.com/post-1',
        }),
        makeArticle({
          id: 'st-horn',
          sourceId: 'africanews',
          title: 'IGAD delegates convene regional corridor talks in Djibouti',
          url: 'https://www.africanews.com/post-1',
        }),
        makeArticle({
          id: 'st-unknown',
          sourceId: 'unregistered',
          title: 'Unregistered blog publishes unrelated weekend book review',
          url: 'https://unknown.example/post-1',
        }),
      ],
      NOW,
    );

    assert.deepEqual(
      filterStoriesByEdition(stories, 'markets').map((s) => s.id),
      ['st-mkt'],
    );
    assert.deepEqual(
      filterStoriesByEdition(stories, 'horn-sitrep').map((s) => s.id),
      ['st-horn'],
    );
    assert.deepEqual(
      filterStoriesByEdition(stories, 'daily')
        .map((s) => s.id)
        .sort(),
      ['st-horn', 'st-mkt', 'st-sport'],
    );
  });

  it('blocks headline_link_only fullText in TTS extraction and stops utility promos from spoofing regulator labels', () => {
    const promoOnlyFull: Story = {
      id: 'promo-1',
      topic: 'business',
      articles: [
        makeArticle({
          id: 'promo-a1',
          sourceId: 'ethio-telecom',
          sourceName: 'Ethio Telecom',
          isOfficial: true,
          title: 'Telebirr remittance promo mentions NBE rules',
          snippet: '',
          fullText: 'Unlicensed promotional body text that must never leak to TTS.',
          url: 'https://t.me/ethio_telecom/99',
        }),
      ],
      score: 10,
      scoreBreakdown: { outletCount: 1, sourceBonus: 3, officialBonus: 0, recencyScore: 7, total: 10 },
      confidence: 'single',
      regulators: ['NBE'],
      summarySource: 'none',
    };

    assert.equal(extractStoryBody(promoOnlyFull, 'en', false), '');
    assert.equal(extractStoryBody(promoOnlyFull, 'en', true), '');

    const reason = explainStoryReason(promoOnlyFull, createEmptyTasteProfile(NOW), { nowMs: NOW });
    assert.ok(
      !reason.en.toLowerCase().includes('nbe directive'),
      `ethio-telecom promo must not claim NBE directive label, got: ${reason.en}`,
    );
    assert.ok(
      !reason.codes.some((c) => c.startsWith('official:')),
      `ethio-telecom promo must not emit official regulator reason code, got: ${reason.codes.join(',')}`,
    );

    // Watchlist consumer must also reject non-regulator isOfficial sources.
    const telecomOnly: Story = {
      ...promoOnlyFull,
      regulators: undefined,
      articles: [
        { ...promoOnlyFull.articles[0], title: 'Telebirr holiday SMS bundle promo' },
      ],
    };
    assert.equal(matchesWatchlist(telecomOnly, 'fx-policy'), false);
    const nbeStory: Story = {
      ...telecomOnly,
      articles: [{ ...telecomOnly.articles[0], sourceId: 'nbe', sourceName: 'National Bank of Ethiopia', title: 'Notice' }],
    };
    assert.equal(matchesWatchlist(nbeStory, 'fx-policy'), true);
  });

  it('rejects private, loopback, link-local, CGNAT, and mapped-IPv6 addresses in DNS SSRF guard', () => {
    for (const blocked of [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      '::',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
    ]) {
      assert.equal(isPrivateIpAddress(blocked), true, `Expected ${blocked} to be blocked`);
    }
    for (const allowed of ['8.8.8.8', '104.21.1.1', '1.1.1.1', '2606:4700:4700::1111']) {
      assert.equal(isPrivateIpAddress(allowed), false, `Expected ${allowed} to be allowed`);
    }
  });
});
