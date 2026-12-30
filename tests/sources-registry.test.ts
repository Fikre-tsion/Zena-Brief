import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_CIRCUIT_BASE_COOLDOWN_MS,
  DEFAULT_CIRCUIT_MAX_COOLDOWN_MS,
  fetchAll,
  parseRss,
  parseTelegram,
  recordSourceOutcome,
  shouldSkipSource,
  type SourceCircuitState,
} from '../src/lib/fetcher';
import { isAllowedImageUrl } from '../src/lib/image-policy';
import {
  CORE_SOURCES,
  selectSourcesForTier,
  SOURCE_TIERS,
  SOURCE_VERTICALS,
  SOURCES,
  type NewsSource,
} from '../src/lib/sources';

const ORIGINAL_CORE_IDS = [
  'shega',
  'addis-standard',
  'addis-standard-am',
  'reporter',
  'capital',
  'addis-fortune',
  'tikvah',
  'ena',
  'fana',
  'ebc',
  'nbe',
  'ecma',
  'esx',
] as const;

const EXPECTED_POLL_BY_TIER: Readonly<Record<(typeof SOURCE_TIERS)[number], number>> = {
  core: 10,
  extended: 20,
  vertical: 30,
};

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.startsWith('[')) {
    return true;
  }
  return false;
}

describe('Tiered public source registry (sources.ts)', () => {
  it('preserves all 13 original core sources first and exports CORE_SOURCES', () => {
    assert.equal(CORE_SOURCES.length, 13);
    assert.deepEqual(
      CORE_SOURCES.map((s) => s.id),
      [...ORIGINAL_CORE_IDS],
    );
    assert.deepEqual(
      SOURCES.slice(0, 13).map((s) => s.id),
      [...ORIGINAL_CORE_IDS],
    );
    for (const s of CORE_SOURCES) {
      assert.equal(s.tier, 'core', `${s.id} must be tier=core`);
      assert.equal(s.pollMinutes, 10, `${s.id} must poll every 10 minutes`);
      assert.equal(s.defaultEnabled, true, `${s.id} must be defaultEnabled=true`);
    }
  });

  it('expands SOURCES to 25-38 verified sources with heavy tech coverage and zero duplicate IDs or URLs', () => {
    assert.ok(SOURCES.length >= 25 && SOURCES.length <= 38, `Expected 25-38 sources, got ${SOURCES.length}`);

    const techCount = SOURCES.filter((s) => s.vertical === 'tech').length;
    assert.ok(techCount >= 10, `Expected >= 10 tech sources, got ${techCount}`);

    const ids = new Set<string>();
    const urls = new Set<string>();

    for (const source of SOURCES) {
      assert.ok(!ids.has(source.id), `Duplicate source id: ${source.id}`);
      ids.add(source.id);

      const canonicalUrl = source.url.trim().replace(/\/+$/, '').toLowerCase();
      assert.ok(!urls.has(canonicalUrl), `Duplicate source url: ${source.url}`);
      urls.add(canonicalUrl);
    }
  });

  it('uses only clean public HTTPS URLs (no http://, credentials, private hosts, or Telegram invite links)', () => {
    for (const source of SOURCES) {
      const endpoints = [
        { url: source.url, type: source.type },
        ...(source.fallbackUrl && source.fallbackType
          ? [{ url: source.fallbackUrl, type: source.fallbackType }]
          : []),
      ];

      for (const ep of endpoints) {
        const parsed = new URL(ep.url);
        assert.equal(parsed.protocol, 'https:', `${source.id} must use HTTPS: ${ep.url}`);
        assert.equal(parsed.username, '', `${source.id} must not embed credentials`);
        assert.equal(parsed.password, '', `${source.id} must not embed credentials`);
        assert.equal(isPrivateOrUnsafeHost(parsed.hostname), false, `${source.id} host unsafe: ${parsed.hostname}`);

        if (ep.type === 'telegram') {
          assert.equal(parsed.hostname, 't.me', `${source.id} Telegram host must be t.me`);
          assert.match(parsed.pathname, /^\/s\/[A-Za-z0-9_]+$/, `${source.id} must use public /s/<channel> preview`);
          assert.doesNotMatch(parsed.pathname, /joinchat|\+/i, `${source.id} must not use private invite path`);
        }
      }
    }
  });

  it('assigns valid tier, vertical, pollMinutes, and defaultEnabled metadata to every source', () => {
    const tierSet = new Set<string>(SOURCE_TIERS);
    const verticalSet = new Set<string>(SOURCE_VERTICALS);

    for (const source of SOURCES) {
      assert.ok(source.tier && tierSet.has(source.tier), `${source.id} invalid tier: ${source.tier}`);
      assert.ok(source.vertical && verticalSet.has(source.vertical), `${source.id} invalid vertical: ${source.vertical}`);
      assert.equal(
        source.pollMinutes,
        EXPECTED_POLL_BY_TIER[source.tier],
        `${source.id} pollMinutes must match tier ${source.tier}`,
      );
      assert.equal(typeof source.defaultEnabled, 'boolean', `${source.id} must declare defaultEnabled boolean`);
      assert.ok(source.shortName.trim().length > 0 && source.shortName.trim().length <= 3, `${source.id} bad shortName`);
      assert.match(source.color, /^#[0-9a-f]{6}$/i, `${source.id} bad hex color`);
    }
  });

  it('selectSourcesForTier enforces tier hierarchy, defaultEnabled opt-in, vertical filter, and enabledIds override', () => {
    const coreOnly = selectSourcesForTier(SOURCES, 'core');
    assert.equal(coreOnly.length, 13);

    const extendedDefault = selectSourcesForTier(SOURCES, 'extended');
    assert.ok(extendedDefault.length > coreOnly.length);
    assert.ok(extendedDefault.every((s) => s.tier === 'core' || s.tier === 'extended'));

    const verticalDefault = selectSourcesForTier(SOURCES, 'vertical');
    assert.ok(verticalDefault.length >= extendedDefault.length);
    assert.ok(
      verticalDefault.every((s) => s.tier === 'core' || s.defaultEnabled !== false),
      'default vertical selection must omit defaultEnabled=false sources',
    );

    const verticalAll = selectSourcesForTier(SOURCES, 'vertical', { includeDisabled: true });
    assert.equal(verticalAll.length, SOURCES.length);

    const techOnly = selectSourcesForTier(SOURCES, 'vertical', {
      includeDisabled: true,
      verticals: ['tech'],
    });
    assert.ok(techOnly.length >= 10);
    assert.ok(techOnly.every((s) => s.vertical === 'tech'));

    const disabledVertical = SOURCES.find((s) => s.tier === 'vertical' && s.defaultEnabled === false);
    assert.ok(disabledVertical, 'Registry should include at least one opt-in niche vertical');
    const explicit = selectSourcesForTier(SOURCES, 'core', { enabledIds: [disabledVertical.id] });
    assert.ok(explicit.some((s) => s.id === disabledVertical.id));
    assert.equal(explicit.length, 14);
  });
});

describe('Circuit-breaker helpers & parser hygiene (fetcher.ts)', () => {
  it('stays closed below threshold, opens at threshold with exponential backoff capped at max, and resets on success', () => {
    const t0 = Date.parse('2026-12-28T18:00:00.000Z');

    assert.equal(shouldSkipSource(undefined, t0), false);

    const s1 = recordSourceOutcome(undefined, false, t0, 'HTTP 503');
    assert.equal(s1.consecutiveFailures, 1);
    assert.equal(shouldSkipSource(s1, t0), false);

    const s2 = recordSourceOutcome(s1, false, t0 + 1000, 'HTTP 503');
    assert.equal(s2.consecutiveFailures, 2);
    assert.equal(shouldSkipSource(s2, t0 + 1000), false);

    // 3rd consecutive failure opens circuit for baseCooldownMs (5m)
    const s3 = recordSourceOutcome(s2, false, t0 + 2000, 'Timed out');
    assert.equal(s3.consecutiveFailures, 3);
    assert.equal(s3.openUntil, t0 + 2000 + DEFAULT_CIRCUIT_BASE_COOLDOWN_MS);
    assert.equal(shouldSkipSource(s3, t0 + 2000 + 1000), true);
    // Half-open probe permitted once cooldown elapses
    assert.equal(shouldSkipSource(s3, s3.openUntil), false);

    // 4th consecutive failure doubles cooldown (10m)
    const s4 = recordSourceOutcome(s3, false, s3.openUntil, 'HTTP 503');
    assert.equal(s4.openUntil, s3.openUntil + DEFAULT_CIRCUIT_BASE_COOLDOWN_MS * 2);

    // Extreme streak caps at maxCooldownMs (60m)
    let state: SourceCircuitState = s4;
    for (let i = 0; i < 12; i += 1) {
      state = recordSourceOutcome(state, false, state.openUntil, 'HTTP 500');
    }
    const lastCooldown = state.openUntil - (state.lastFailureAt ?? 0);
    assert.equal(lastCooldown, DEFAULT_CIRCUIT_MAX_COOLDOWN_MS);

    // Recovery resets state cleanly
    const recovered = recordSourceOutcome(state, true, state.openUntil + 1000);
    assert.deepEqual(recovered, { consecutiveFailures: 0, openUntil: 0 });
    assert.equal(shouldSkipSource(recovered, state.openUntil + 1000), false);
  });

  it('skips open-circuit sources inside fetchAll without calling network fetch', async () => {
    const now = Date.parse('2026-12-28T18:00:00.000Z');
    const dummySource: NewsSource = {
      id: 'offline-test',
      name: 'Offline Test Source',
      shortName: 'OT',
      color: '#1e3a5f',
      type: 'rss',
      url: 'https://invalid.example.test/feed.xml',
      lang: 'en',
      isOfficial: false,
      tier: 'vertical',
      vertical: 'tech',
      pollMinutes: 30,
      defaultEnabled: true,
    };
    const breakers = new Map<string, SourceCircuitState>([
      [
        dummySource.id,
        {
          consecutiveFailures: 3,
          openUntil: now + 60_000,
          lastFailureAt: now - 1000,
          lastError: 'Timed out',
        },
      ],
    ]);

    const res = await fetchAll({
      sources: [dummySource],
      useCircuitBreaker: true,
      circuitBreakers: breakers,
      now,
    });

    assert.equal(res.articles.length, 0);
    assert.equal(res.sourceStatuses.length, 1);
    assert.equal(res.sourceStatuses[0].ok, false);
    assert.equal(res.sourceStatuses[0].latencyMs, 0);
    assert.match(res.sourceStatuses[0].error ?? '', /circuit open/i);
  });

  it('continues to filter ads and scrub PII when parsing newly added Telegram sources', () => {
    const tgSource = SOURCES.find((s) => s.type === 'telegram' && s.tier === 'vertical') ?? SOURCES[1];
    const html = `
      <div class="tgme_widget_message" data-post="gdgaddis/10">
        <div class="tgme_widget_message_text js-message_text">#ማስታወቂያ Buy promo bundle now!</div>
        <span class="tgme_widget_message_date"><time datetime="2026-12-28T10:00:00+00:00"></time></span>
      </div>
      <div class="tgme_widget_message" data-post="gdgaddis/11">
        <div class="tgme_widget_message_text js-message_text">DevFest Addis opens speaker CFP. Call +251 911 555 666 or email dev@example.org for details.</div>
        <span class="tgme_widget_message_date"><time datetime="2026-12-28T11:00:00+00:00"></time></span>
      </div>
    `;
    const parsed = parseTelegram(html, tgSource);
    assert.equal(parsed.length, 1);
    assert.ok(!parsed[0].title.includes('911') && !parsed[0].fullText?.includes('dev@example.org'));
  });

  it('extracts upgraded Euronews HTTPS, unwrapped Substack S3, and scoped publisher CDN images while blocking unrelated paths', () => {
    assert.ok(isAllowedImageUrl('https://i0.wp.com/furtherafrica.com/content-files/uploads/2026/12/a.jpg'));
    assert.equal(isAllowedImageUrl('https://i0.wp.com/evil.example/tracker.png'), null);
    assert.ok(isAllowedImageUrl('https://images.ctfassets.net/kftzwdyauwt9/abc/social.jpg'));
    assert.equal(isAllowedImageUrl('https://images.ctfassets.net/other-space/abc/social.jpg'), null);
    assert.ok(isAllowedImageUrl('https://substack-post-media.s3.amazonaws.com/public/images/demo.jpeg'));
    assert.equal(isAllowedImageUrl('https://substack-post-media.s3.amazonaws.com/private/leak.png'), null);
    assert.equal(isAllowedImageUrl('https://shega.co:8443/a.png'), null);

    const afSource = SOURCES.find((s) => s.id === 'africanews')!;
    const afXml = `
      <rss><channel><item>
        <title>Africanews test story headline</title>
        <link>https://www.africanews.com/2026/12/28/test-story/</link>
        <pubDate>Mon, 28 Dec 2026 12:00:00 GMT</pubDate>
        <description>Short summary text for Africanews test.</description>
        <enclosure url="http://images.euronews.com/articles/stories/10/05/08/41/640x360.jpg" type="image/jpeg" length="12345" />
      </item></channel></rss>
    `;
    const afItems = parseRss(afXml, afSource);
    assert.equal(afItems.length, 1);
    assert.equal(
      afItems[0].imageUrl,
      'https://images.euronews.com/articles/stories/10/05/08/41/640x360.jpg',
    );

    const hwSource = SOURCES.find((s) => s.id === 'how-we-made-it')!;
    const hwXml = `
      <rss><channel><item>
        <title>Substack test story headline</title>
        <link>https://www.howwemadeitinafrica.com/p/test-story</link>
        <pubDate>Mon, 28 Dec 2026 12:00:00 GMT</pubDate>
        <description>Short summary text for How We Made It test.</description>
        <enclosure url="https://substackcdn.com/image/fetch/$s_!6E5c!,f_auto/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F30a3014a.jpeg" type="image/jpeg" length="12345" />
      </item></channel></rss>
    `;
    const hwItems = parseRss(hwXml, hwSource);
    assert.equal(hwItems.length, 1);
    assert.equal(
      hwItems[0].imageUrl,
      'https://substack-post-media.s3.amazonaws.com/public/images/30a3014a.jpeg',
    );
  });
});
