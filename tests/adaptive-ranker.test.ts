import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applySignal,
  CLOUD_TOTAL_SAFE_BYTES,
  createEmptyTasteProfile,
  decayTasteProfile,
  DEFAULT_PAUSE_DURATION_MS,
  enforceProfileBudget,
  explainStoryReason,
  FACET_MAX_WEIGHT,
  FACET_MIN_WEIGHT,
  getUtf8ByteLength,
  loadTasteProfile,
  LONG_HALF_LIFE_MS,
  normalizeTasteProfile,
  rankAdaptiveFeed,
  recordLocalSignal,
  resetLocalTasteProfile,
  resetTasteProfile,
  saveTasteProfile,
  serializeTasteForCloud,
  setSourceControl,
  SHORT_HALF_LIFE_MS,
  SIGNAL_WEIGHTS,
  TASTE_MAX_BYTES,
  TASTE_STORAGE_KEY,
  type FeedSignalType,
  type TasteProfile,
} from '../src/lib/adaptive-ranker';
import type { Article, Lang, Regulator, Story, Topic } from '../src/lib/sources';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NOW = Date.parse('2026-12-28T12:00:00.000Z');

function makeArticle(overrides: Partial<Article> = {}): Article {
  const sourceId = overrides.sourceId ?? 'shega';
  return {
    id: overrides.id ?? `art-${Math.random().toString(36).slice(2, 8)}`,
    sourceId,
    sourceName: overrides.sourceName ?? sourceId,
    isOfficial: overrides.isOfficial ?? false,
    ...(overrides.badge ? { badge: overrides.badge } : {}),
    ...(overrides.regulator ? { regulator: overrides.regulator } : {}),
    lang: overrides.lang ?? 'en',
    title: overrides.title ?? 'Ethiopia market update headline',
    snippet: overrides.snippet ?? 'Concise public briefing snippet for testing.',
    url: overrides.url ?? `https://example.com/${sourceId}/post`,
    publishedAt: overrides.publishedAt ?? new Date(NOW - 2 * HOUR_MS).toISOString(),
    score: overrides.score ?? 50,
    ...(overrides.entities ? { entities: overrides.entities } : {}),
  };
}

function makeStory(
  id: string,
  opts: {
    sourceId?: string;
    sourceName?: string;
    topic?: Topic | null;
    score?: number;
    ageHours?: number;
    outletCount?: number;
    isOfficial?: boolean;
    regulator?: Regulator;
    regulators?: Regulator[];
    lang?: Lang;
    entities?: string[];
    title?: string;
  } = {},
): Story {
  const ageHours = opts.ageHours ?? 2;
  const sourceId = opts.sourceId ?? 'shega';
  const sourceName = opts.sourceName ?? sourceId;
  const publishedAt = new Date(NOW - ageHours * HOUR_MS).toISOString();
  const outletCount = opts.outletCount ?? 1;

  const articles: Article[] = [
    makeArticle({
      id: `${id}-a0`,
      sourceId,
      sourceName,
      isOfficial: opts.isOfficial ?? Boolean(opts.regulator),
      regulator: opts.regulator,
      lang: opts.lang ?? 'en',
      title: opts.title ?? `Headline ${id}`,
      publishedAt,
      score: opts.score ?? 10,
      entities: opts.entities,
    }),
  ];

  for (let i = 1; i < outletCount; i += 1) {
    articles.push(
      makeArticle({
        id: `${id}-a${i}`,
        sourceId: `corroborator-${i}`,
        sourceName: `Corroborator ${i}`,
        publishedAt,
        lang: opts.lang ?? 'en',
        title: opts.title ?? `Headline ${id}`,
      }),
    );
  }

  const score = opts.score ?? 10;
  return {
    id,
    topic: opts.topic === undefined ? 'business' : opts.topic,
    articles,
    score,
    scoreBreakdown: {
      outletCount,
      sourceBonus: outletCount * 3,
      officialBonus: opts.isOfficial ? 5 : 0,
      recencyScore: Math.max(0, 10 - ageHours * 0.25),
      total: score,
    },
    confidence: outletCount >= 3 ? 'high' : outletCount >= 2 || opts.isOfficial ? 'medium' : 'single',
    ...(opts.regulators ? { regulators: opts.regulators } : opts.regulator ? { regulators: [opts.regulator] } : {}),
  };
}

function withMockWindow(
  store: Map<string, string>,
  options: { throwOnSet?: boolean } = {},
  fn: () => void,
): void {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const fakeWindow = {
    localStorage: {
      getItem(key: string): string | null {
        return store.has(key) ? store.get(key)! : null;
      },
      setItem(key: string, value: string): void {
        if (options.throwOnSet) {
          throw new Error('QuotaExceededError');
        }
        store.set(key, value);
      },
      removeItem(key: string): void {
        store.delete(key);
      },
    },
  };
  (globalThis as { window?: unknown }).window = fakeWindow;
  try {
    fn();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

describe('Adaptive Ranker — signal weights & taste profile', () => {
  it('exposes all 12 weighted signals matching the approved RFC weights', () => {
    const expected: Record<FeedSignalType, number> = {
      save: 5,
      share: 4,
      audio_complete: 4,
      follow_topic: 3,
      ask_ai: 3,
      open_source: 3,
      read_complete: 2.5,
      brief_expand: 1.5,
      dwell_8s: 1.0,
      fast_skip: -1.0,
      unfollow_topic: -3.0,
      mute_source: -4.0,
    };
    assert.deepEqual(SIGNAL_WEIGHTS, expected);
    assert.equal(Object.keys(SIGNAL_WEIGHTS).length, 12);
  });

  it('decays shortTerm (48h half-life) strictly faster than longTerm (14d half-life)', () => {
    let profile = createEmptyTasteProfile(NOW);
    profile = applySignal(
      profile,
      {
        type: 'share',
        storyId: 's1',
        sourceId: 'shega',
        topic: 'markets',
        regulators: ['NBE'],
        lang: 'en',
        entities: ['FX'],
        ts: NOW,
      },
      NOW,
    );

    assert.equal(profile.shortTerm.sources.shega, 4);
    assert.equal(profile.longTerm.sources.shega, 4);

    // After 48 hours: shortTerm = 2.0, longTerm = 4 * 0.5^(48/336) ≈ 3.623.
    const after48h = decayTasteProfile(profile, NOW + SHORT_HALF_LIFE_MS);
    assert.equal(after48h.shortTerm.sources.shega, 2);
    const expectedLong48 = Math.round(4 * Math.pow(0.5, 48 / (14 * 24)) * 1000) / 1000;
    assert.equal(after48h.longTerm.sources.shega, expectedLong48);
    assert.ok(after48h.shortTerm.sources.shega < after48h.longTerm.sources.shega);

    // After 14 days: longTerm = 2.0, shortTerm = 4 * 0.5^7 = 0.031.
    const after14d = decayTasteProfile(profile, NOW + LONG_HALF_LIFE_MS);
    assert.equal(after14d.longTerm.sources.shega, 2);
    assert.equal(after14d.shortTerm.sources.shega, 0.031);
    assert.ok(after14d.shortTerm.sources.shega < after14d.longTerm.sources.shega);

    // Backward clock skew must never amplify weights.
    const skewedBack = decayTasteProfile(profile, NOW - 10 * DAY_MS);
    assert.equal(skewedBack.shortTerm.sources.shega, 4);
    assert.equal(skewedBack.longTerm.sources.shega, 4);
  });

  it('orders save/share/audio_complete above dwell_8s and pushes fast_skip/mute_source down', () => {
    const stories: Story[] = [
      makeStory('st-save', { sourceId: 'shega', topic: 'markets', score: 10, ageHours: 3 }),
      makeStory('st-share', { sourceId: 'reporter', topic: 'business', score: 10, ageHours: 3 }),
      makeStory('st-audio', { sourceId: 'capital', topic: 'politics', score: 10, ageHours: 3 }),
      makeStory('st-dwell', { sourceId: 'addis-fortune', topic: 'society', score: 10, ageHours: 3 }),
      makeStory('st-skip', { sourceId: 'ebc', topic: 'other', score: 10, ageHours: 3 }),
      makeStory('st-mute', { sourceId: 'tikvah', topic: 'society', score: 10, ageHours: 3 }),
    ];

    let profile = createEmptyTasteProfile(NOW);
    const seq: Array<{ type: FeedSignalType; sourceId: string; topic: Topic }> = [
      { type: 'save', sourceId: 'shega', topic: 'markets' },
      { type: 'share', sourceId: 'reporter', topic: 'business' },
      { type: 'audio_complete', sourceId: 'capital', topic: 'politics' },
      { type: 'dwell_8s', sourceId: 'addis-fortune', topic: 'society' },
      { type: 'fast_skip', sourceId: 'ebc', topic: 'other' },
      { type: 'mute_source', sourceId: 'tikvah', topic: 'society' },
    ];

    for (const s of seq) {
      profile = applySignal(profile, { ...s, ts: NOW }, NOW);
    }

    const result = rankAdaptiveFeed(stories, profile, { nowMs: NOW });
    const scoreById = new Map(result.stories.map((r) => [r.story.id, r.adaptiveScore]));
    const indexById = new Map(result.stories.map((r, i) => [r.story.id, i]));

    assert.ok(scoreById.get('st-save')! > scoreById.get('st-dwell')!, 'save must outrank dwell_8s');
    assert.ok(scoreById.get('st-share')! > scoreById.get('st-dwell')!, 'share must outrank dwell_8s');
    assert.ok(scoreById.get('st-audio')! > scoreById.get('st-dwell')!, 'audio_complete must outrank dwell_8s');
    assert.ok(scoreById.get('st-dwell')! > scoreById.get('st-skip')!, 'dwell_8s must outrank fast_skip');
    assert.ok(scoreById.get('st-skip')! > scoreById.get('st-mute')!, 'fast_skip must outrank mute_source');
    assert.equal(indexById.get('st-mute'), result.stories.length - 1, 'muted source must land last');
  });

  it('clamps individual facet weights strictly within [-6, +8]', () => {
    let profile = createEmptyTasteProfile(NOW);
    for (let i = 0; i < 10; i += 1) {
      profile = applySignal(profile, { type: 'save', sourceId: 'shega', topic: 'markets', ts: NOW }, NOW);
      profile = applySignal(profile, { type: 'unfollow_topic', topic: 'other', ts: NOW }, NOW);
    }
    assert.equal(profile.shortTerm.sources.shega, FACET_MAX_WEIGHT);
    assert.equal(profile.longTerm.sources.shega, FACET_MAX_WEIGHT);
    assert.equal(profile.shortTerm.topics.other, FACET_MIN_WEIGHT);
    assert.equal(profile.longTerm.topics.other, FACET_MIN_WEIGHT);
  });

  it('enforces strict <= 2,048 UTF-8 byte cap under 200 noisy entities/sources (including Ethiopic text)', () => {
    const noisy = createEmptyTasteProfile(NOW);
    noisy.shortTerm.sources['shega'] = 8;
    noisy.longTerm.sources['shega'] = 8;
    for (let i = 0; i < 200; i += 1) {
      noisy.shortTerm.entities[`entity-noise-${i}-ዜና`] = i === 199 ? 7.5 : 0.1 + (i % 5) * 0.05;
      noisy.longTerm.entities[`entity-noise-${i}-ዜና`] = i === 199 ? 7.5 : 0.1 + (i % 5) * 0.05;
      noisy.shortTerm.sources[`source-noisy-${i}`] = 0.05 + (i % 4) * 0.05;
      noisy.longTerm.sources[`source-noisy-${i}`] = 0.05 + (i % 4) * 0.05;
    }

    const beforeBytes = getUtf8ByteLength(JSON.stringify(noisy));
    assert.ok(beforeBytes > TASTE_MAX_BYTES * 3, `expected noisy profile >> 2048B, got ${beforeBytes}B`);

    const enforced = enforceProfileBudget(noisy);
    const json = JSON.stringify(enforced);
    const afterBytes = getUtf8ByteLength(json);

    assert.ok(afterBytes <= TASTE_MAX_BYTES, `budget exceeded: ${afterBytes}B > ${TASTE_MAX_BYTES}B`);
    assert.equal(enforced.longTerm.sources.shega, 8, 'highest-signal source must survive pruning');
    assert.equal(enforced.longTerm.entities['entity-noise-199-ዜና'], 7.5, 'highest-signal Ethiopic entity must survive');
    assert.equal(enforced.shortTerm.sources['source-noisy-0'], undefined, 'lowest-|weight| entry must be pruned first');

    const cloudPayload = serializeTasteForCloud(enforced);
    assert.ok(cloudPayload !== null);
    assert.ok(getUtf8ByteLength(cloudPayload!) <= TASTE_MAX_BYTES);
    assert.ok(getUtf8ByteLength(cloudPayload!) < CLOUD_TOTAL_SAFE_BYTES);
  });

  it('ignores prototype-pollution keys and handles malformed/empty stories cleanly', () => {
    const raw = JSON.parse(
      '{"v":1,"shortTerm":{"sources":{"__proto__":8,"constructor":8,"shega":99}},"longTerm":{"topics":{"markets":null,"business":-99}},"mutedSources":["__proto__","tikvah"]}',
    );
    const normalized = normalizeTasteProfile(raw, NOW);
    assert.equal(Object.prototype.hasOwnProperty.call(normalized.shortTerm.sources, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(normalized.shortTerm.sources, 'constructor'), false);
    assert.equal(normalized.shortTerm.sources.shega, FACET_MAX_WEIGHT);
    assert.equal(normalized.longTerm.topics.markets, undefined);
    assert.equal(normalized.longTerm.topics.business, FACET_MIN_WEIGHT);
    assert.deepEqual(normalized.mutedSources, ['tikvah']);

    const viaSignal = applySignal(
      createEmptyTasteProfile(NOW),
      { type: 'save', sourceId: '__proto__', topic: 'markets', ts: NOW },
      NOW,
    );
    assert.equal(Object.prototype.hasOwnProperty.call(viaSignal.shortTerm.sources, '__proto__'), false);

    const emptyStory: Story = {
      id: 'malformed-empty',
      topic: null,
      articles: [],
      score: Number.NaN,
      scoreBreakdown: { outletCount: 0, sourceBonus: 0, officialBonus: 0, recencyScore: 0, total: 0 },
      confidence: 'single',
    };
    const res = rankAdaptiveFeed([emptyStory], createEmptyTasteProfile(NOW), { nowMs: NOW });
    assert.equal(res.stories.length, 0);
  });
});

describe('Adaptive Ranker — ranking guardrails & explanations', () => {
  it('handles cold-start (0 signals) smoothly with editorial baseline and non-empty reasons', () => {
    const stories = [
      makeStory('low', { sourceId: 'ebc', topic: 'other', score: 5, ageHours: 14 }),
      makeStory('high', { sourceId: 'shega', topic: 'markets', score: 24, ageHours: 1, outletCount: 3 }),
      makeStory('mid', { sourceId: 'reporter', topic: 'business', score: 15, ageHours: 4, outletCount: 2 }),
      makeStory('fresh', { sourceId: 'capital', topic: 'politics', score: 12, ageHours: 0.5 }),
    ];

    const res = rankAdaptiveFeed(stories, createEmptyTasteProfile(NOW), { nowMs: NOW });
    assert.equal(res.stories.length, 4);
    assert.equal(res.stories[0].story.id, 'high');
    assert.equal(res.warnings.length, 0);
    for (const item of res.stories) {
      assert.ok(Number.isFinite(item.adaptiveScore));
      assert.ok(item.reasons.en.length > 0);
      assert.ok(item.reasons.am.length > 0);
      assert.ok(item.reasons.codes.length > 0);
    }
  });

  it('damps hyper-active channels (>4 posts in 6h) so 12 spam posts do not sweep Top 5', () => {
    const stories: Story[] = [];
    for (let i = 0; i < 12; i += 1) {
      stories.push(
        makeStory(`flood-${i}`, {
          sourceId: 'tikvah',
          sourceName: 'Tikvah Ethiopia',
          topic: 'society',
          score: 12,
          ageHours: 0.5 + i * 0.25,
        }),
      );
    }
    const qualitySources = ['shega', 'reporter', 'capital', 'addis-fortune', 'addis-standard'];
    qualitySources.forEach((src, i) => {
      stories.push(
        makeStory(`quality-${src}`, {
          sourceId: src,
          sourceName: src,
          topic: 'markets',
          score: 12,
          ageHours: 1 + i * 0.2,
        }),
      );
    });

    const profile = createEmptyTasteProfile(NOW);
    const res = rankAdaptiveFeed(stories, profile, { nowMs: NOW });
    const top5Sources = res.stories.slice(0, 5).map((r) => r.story.articles[0].sourceId);
    const tikvahInTop5 = top5Sources.filter((s) => s === 'tikvah').length;

    assert.equal(tikvahInTop5, 0, `expected damped flood channel out of Top 5, got ${top5Sources.join(',')}`);
  });

  it('enforces max 2 consecutive cards from the same source when alternatives exist', () => {
    let profile = createEmptyTasteProfile(NOW);
    for (let i = 0; i < 6; i += 1) {
      profile = applySignal(profile, { type: 'save', sourceId: 'shega', topic: 'business', ts: NOW }, NOW);
    }

    const stories: Story[] = [];
    // Spread across 20h (<= 3 per 6h) so this isolates diversity pacing rather than flood damping.
    for (let i = 0; i < 7; i += 1) {
      stories.push(makeStory(`shega-${i}`, { sourceId: 'shega', topic: 'business', score: 18, ageHours: 1 + i * 3 }));
    }
    stories.push(makeStory('rep-1', { sourceId: 'reporter', topic: 'business', score: 9, ageHours: 12 }));
    stories.push(makeStory('cap-1', { sourceId: 'capital', topic: 'markets', score: 9, ageHours: 14 }));
    stories.push(makeStory('af-1', { sourceId: 'addis-fortune', topic: 'markets', score: 9, ageHours: 16 }));

    const res = rankAdaptiveFeed(stories, profile, { nowMs: NOW });
    assert.equal(res.stories[0].story.articles[0].sourceId, 'shega', 'preferred source should lead');
    let streak = 1;
    for (let i = 1; i < res.stories.length; i += 1) {
      const prev = res.stories[i - 1].story.articles[0].sourceId;
      const curr = res.stories[i].story.articles[0].sourceId;
      streak = prev === curr ? streak + 1 : 1;
      assert.ok(streak <= 2, `found ${streak} consecutive cards from ${curr} at index ${i}`);
    }
  });

  it('pins urgent <24h NBE directive in Top 5 even inside a strong Sports filter bubble', () => {
    let profile = createEmptyTasteProfile(NOW);
    for (let i = 0; i < 8; i += 1) {
      profile = applySignal(
        profile,
        {
          type: 'save',
          sourceId: `sports-src-${i % 3}`,
          topic: 'society',
          entities: ['football', 'premier league'],
          ts: NOW,
        },
        NOW,
      );
    }

    const stories: Story[] = [];
    for (let i = 0; i < 10; i += 1) {
      stories.push(
        makeStory(`sports-${i}`, {
          sourceId: `sports-src-${i % 3}`,
          sourceName: `Sports ${i % 3}`,
          topic: 'society',
          entities: ['football', 'premier league'],
          score: 20,
          ageHours: 0.5 + i * 0.3,
        }),
      );
    }
    stories.push(
      makeStory('nbe-urgent', {
        sourceId: 'nbe',
        sourceName: 'National Bank of Ethiopia',
        topic: 'markets',
        isOfficial: true,
        regulator: 'NBE',
        score: 8,
        ageHours: 3,
        title: 'NBE issues urgent FX retention amendment directive',
      }),
    );

    const res = rankAdaptiveFeed(stories, profile, { nowMs: NOW });
    const top5 = res.stories.slice(0, 5);
    const pinned = top5.find((r) => r.story.id === 'nbe-urgent');
    assert.ok(pinned, 'urgent NBE directive (<24h) must remain pinned inside Top 5');
    assert.equal(pinned!.bucket, 'pinned');
    assert.ok(res.stats.pinned >= 1);
    assert.match(pinned!.reasons.en, /NBE/i);
    assert.match(pinned!.reasons.am, /ብሔራዊ ባንክ/);
  });

  it('pins >=3-outlet consensus (<18h) in Top 5 when no urgent official directive exists', () => {
    let profile = createEmptyTasteProfile(NOW);
    for (let i = 0; i < 6; i += 1) {
      profile = applySignal(profile, { type: 'save', sourceId: 'shega', topic: 'business', ts: NOW }, NOW);
    }
    const stories: Story[] = [
      ...Array.from({ length: 8 }, (_, i) =>
        makeStory(`tech-${i}`, {
          sourceId: i % 2 === 0 ? 'shega' : 'capital',
          topic: 'business',
          score: 18,
          ageHours: 1 + i * 0.2,
        }),
      ),
      makeStory('consensus-event', {
        sourceId: 'reporter',
        topic: 'politics',
        outletCount: 4,
        score: 10,
        ageHours: 5,
      }),
    ];

    const res = rankAdaptiveFeed(stories, profile, { nowMs: NOW });
    const top5 = res.stories.slice(0, 5);
    const consensusPin = top5.find((r) => r.story.id === 'consensus-event');
    assert.ok(consensusPin, 'high-consensus story (>=3 outlets, <18h) must be pinned inside Top 5');
    assert.equal(consensusPin!.bucket, 'pinned');
  });

  it('enforces regulator mute = downgrade + warn (keeps urgent <24h visible, downgrades routine, auto-resumes paused)', () => {
    let profile = createEmptyTasteProfile(NOW);
    profile = setSourceControl(profile, 'nbe', 'mute', NOW);

    const stories = [
      makeStory('nbe-urgent', {
        sourceId: 'nbe',
        sourceName: 'National Bank of Ethiopia',
        topic: 'markets',
        isOfficial: true,
        regulator: 'NBE',
        score: 12,
        ageHours: 4,
      }),
      makeStory('nbe-routine', {
        sourceId: 'nbe',
        sourceName: 'National Bank of Ethiopia',
        topic: 'markets',
        isOfficial: true,
        regulator: 'NBE',
        score: 16,
        ageHours: 36,
      }),
      makeStory('shega-1', { sourceId: 'shega', topic: 'business', score: 12, ageHours: 2 }),
      makeStory('rep-1', { sourceId: 'reporter', topic: 'business', score: 12, ageHours: 2 }),
      makeStory('cap-1', { sourceId: 'capital', topic: 'markets', score: 12, ageHours: 2 }),
      makeStory('af-1', { sourceId: 'addis-fortune', topic: 'markets', score: 12, ageHours: 2 }),
      makeStory('as-1', { sourceId: 'addis-standard', topic: 'politics', score: 12, ageHours: 2 }),
    ];

    const res = rankAdaptiveFeed(stories, profile, { nowMs: NOW });
    assert.equal(res.warnings.length, 1);
    assert.equal(res.warnings[0].sourceId, 'nbe');
    assert.equal(res.warnings[0].regulator, 'NBE');
    assert.ok(res.warnings[0].messageEn.length > 10);
    assert.ok(res.warnings[0].messageAm.length > 10);

    const urgentIdx = res.stories.findIndex((r) => r.story.id === 'nbe-urgent');
    assert.ok(urgentIdx >= 0 && urgentIdx < 5, `urgent muted NBE directive must stay in Top 5, got idx ${urgentIdx}`);
    assert.equal(res.stories[urgentIdx].regulatorDowngraded, true);
    assert.ok(res.stories[urgentIdx].reasons.codes.includes('regulator_muted_urgent:NBE'));

    const routineIdx = res.stories.findIndex((r) => r.story.id === 'nbe-routine');
    assert.equal(routineIdx, res.stories.length - 1, 'routine muted NBE item must be downgraded below unmuted items');
    assert.equal(res.stories[routineIdx].regulatorDowngraded, true);

    // Pause auto-resume check (7 days).
    const paused = setSourceControl(createEmptyTasteProfile(NOW), 'ecma', 'pause', NOW);
    const duringPause = rankAdaptiveFeed(
      [makeStory('ecma-1', { sourceId: 'ecma', isOfficial: true, regulator: 'ECMA', ageHours: 30 })],
      paused,
      { nowMs: NOW + DAY_MS },
    );
    assert.equal(duringPause.warnings.length, 1);
    assert.equal(duringPause.stories[0].regulatorDowngraded, true);

    const afterExpiry = rankAdaptiveFeed(
      [makeStory('ecma-1', { sourceId: 'ecma', isOfficial: true, regulator: 'ECMA', ageHours: 30 })],
      paused,
      { nowMs: NOW + DEFAULT_PAUSE_DURATION_MS + 1000 },
    );
    assert.equal(afterExpiry.warnings.length, 0, 'expired 7-day pause must auto-resume cleanly');
    assert.equal(afterExpiry.stories[0].regulatorDowngraded, undefined);
  });

  it('resetTasteProfile restores neutral cold-start while preserving enabled flag', () => {
    let profile = createEmptyTasteProfile(NOW, false);
    profile = { ...profile, enabled: true };
    profile = applySignal(profile, { type: 'save', storyId: 's1', sourceId: 'shega', topic: 'markets', ts: NOW }, NOW);
    profile = setSourceControl(profile, 'tikvah', 'mute', NOW);

    const reset = resetTasteProfile(NOW + 1000, profile);
    assert.equal(reset.enabled, true);
    assert.equal(reset.signalCount, 0);
    assert.deepEqual(reset.shortTerm.sources, {});
    assert.deepEqual(reset.longTerm.topics, {});
    assert.deepEqual(reset.mutedSources, []);
    assert.deepEqual(reset.recentReadIds, []);

    const disabledProfile = createEmptyTasteProfile(NOW, false);
    const resetDisabled = resetTasteProfile(NOW + 1000, disabledProfile);
    assert.equal(resetDisabled.enabled, false);
  });

  it('explainStoryReason produces crisp non-empty EN & Amharic explanations', () => {
    let profile = createEmptyTasteProfile(NOW);
    profile = applySignal(profile, { type: 'save', sourceId: 'shega', topic: 'markets', ts: NOW }, NOW);
    const story = makeStory('ex-1', {
      sourceId: 'shega',
      sourceName: 'Shega',
      topic: 'markets',
      ageHours: 6,
    });
    const reason = explainStoryReason(story, profile, { nowMs: NOW });
    assert.ok(reason.en.includes('Shega'));
    assert.ok(/[\u1200-\u137F]/.test(reason.am), `expected Amharic script in "${reason.am}"`);
    assert.ok(reason.codes.length >= 1 && reason.codes.length <= 2);
  });

  it('populates read cooldown penalty and hybrid 70/15/10/5 buckets deterministically', () => {
    const stories = Array.from({ length: 24 }, (_, i) =>
      makeStory(`s-${i}`, {
        sourceId: ['shega', 'reporter', 'capital', 'addis-fortune', 'addis-standard', 'fana'][i % 6],
        topic: (['markets', 'business', 'politics', 'society'] as const)[i % 4],
        score: 10 + (i % 7),
        ageHours: 1 + i * 0.8,
        outletCount: i % 5 === 0 ? 3 : 1,
      }),
    );

    let profile = createEmptyTasteProfile(NOW);
    profile = applySignal(profile, { type: 'save', storyId: 's-0', sourceId: 'shega', topic: 'markets', ts: NOW }, NOW);
    profile = applySignal(profile, { type: 'share', storyId: 's-1', sourceId: 'reporter', topic: 'business', ts: NOW }, NOW);
    profile = applySignal(profile, { type: 'audio_complete', storyId: 's-2', sourceId: 'capital', topic: 'politics', ts: NOW }, NOW);

    const run1 = rankAdaptiveFeed(stories, profile, { nowMs: NOW, seed: 42 });
    const run2 = rankAdaptiveFeed(stories, profile, { nowMs: NOW, seed: 42 });

    assert.deepEqual(
      run1.stories.map((r) => [r.story.id, r.adaptiveScore, r.bucket]),
      run2.stories.map((r) => [r.story.id, r.adaptiveScore, r.bucket]),
      'ranking must be 100% deterministic for identical inputs & seed',
    );
    assert.ok(run1.stats.exploit > 0);
    assert.ok(run1.stats.consensus > 0);
    assert.ok(run1.stats.explore > 0);
    assert.ok(run1.stats.serendipity > 0);
    assert.equal(
      run1.stats.exploit + run1.stats.consensus + run1.stats.explore + run1.stats.serendipity + run1.stats.pinned,
      stories.length,
    );

    // Opened story (s-0) gets cooldown penalty compared to an unread twin.
    const unreadTwin = makeStory('s-0-unread', {
      sourceId: 'shega',
      topic: 'markets',
      score: 10,
      ageHours: 1,
      outletCount: 3,
    });
    const pair = rankAdaptiveFeed([stories[0], unreadTwin], profile, { nowMs: NOW, seed: 42 });
    assert.equal(pair.stories[0].story.id, 's-0-unread');
    assert.ok(pair.stories[1].adaptiveScore < pair.stories[0].adaptiveScore);
  });

  it('persists cleanly via localStorage helpers, recovers from corrupt JSON, and survives quota errors', () => {
    // SSR check (no window)
    const ssrProfile = loadTasteProfile();
    assert.equal(ssrProfile.signalCount, 0);
    assert.equal(saveTasteProfile(ssrProfile).v, 1);

    const store = new Map<string, string>();
    withMockWindow(store, {}, () => {
      const updated = recordLocalSignal(
        { type: 'save', storyId: 's-local', sourceId: 'shega', topic: 'markets', ts: NOW },
        TASTE_STORAGE_KEY,
        NOW,
      );
      assert.equal(updated.signalCount, 1);
      assert.ok(store.has(TASTE_STORAGE_KEY));

      const loaded: TasteProfile = loadTasteProfile(TASTE_STORAGE_KEY);
      assert.equal(loaded.shortTerm.sources.shega, 5);
      assert.equal(loaded.recentReadIds[0], 's-local');

      // Corrupt JSON recovery
      store.set(TASTE_STORAGE_KEY, '{not-valid-json');
      const recovered = loadTasteProfile(TASTE_STORAGE_KEY);
      assert.equal(recovered.signalCount, 0);
      assert.equal(recovered.enabled, true);

      // Local reset keeps enabled flag
      recordLocalSignal({ type: 'share', sourceId: 'capital', topic: 'business', ts: NOW }, TASTE_STORAGE_KEY, NOW);
      const afterReset = resetLocalTasteProfile(TASTE_STORAGE_KEY, NOW + 5000);
      assert.equal(afterReset.signalCount, 0);
      assert.equal(loadTasteProfile(TASTE_STORAGE_KEY).signalCount, 0);
    });

    // QuotaExceededError must not throw
    withMockWindow(store, { throwOnSet: true }, () => {
      const p = createEmptyTasteProfile(NOW);
      assert.doesNotThrow(() => saveTasteProfile(p, TASTE_STORAGE_KEY));
    });
  });

  it('benchmarks 200 stories in < 10 ms average', () => {
    const sources = [
      'shega', 'addis-standard', 'addis-standard-am', 'reporter',
      'capital', 'addis-fortune', 'tikvah', 'ena', 'fana', 'ebc',
      'nbe', 'ecma', 'esx',
    ];
    const topics: Topic[] = ['markets', 'business', 'politics', 'society', 'other'];
    const stories = Array.from({ length: 200 }, (_, i) => {
      const sourceId = sources[i % sources.length];
      const isOfficial = sourceId === 'nbe' || sourceId === 'ecma' || sourceId === 'esx';
      return makeStory(`bench-${i}`, {
        sourceId,
        sourceName: sourceId,
        topic: topics[i % topics.length],
        score: 8 + (i % 15),
        ageHours: (i % 72) * 0.5,
        outletCount: i % 8 === 0 ? 3 : i % 4 === 0 ? 2 : 1,
        isOfficial,
        ...(sourceId === 'nbe' ? { regulator: 'NBE' as const } : {}),
        ...(sourceId === 'ecma' ? { regulator: 'ECMA' as const } : {}),
        ...(sourceId === 'esx' ? { regulator: 'ESX' as const } : {}),
        lang: i % 3 === 0 ? 'am' : 'en',
        entities: ['FX', 'Banking', 'Telebirr', 'IPO'].slice(0, (i % 3) + 1),
      });
    });

    let profile = createEmptyTasteProfile(NOW);
    for (let i = 0; i < 12; i += 1) {
      profile = applySignal(
        profile,
        {
          type: i % 2 === 0 ? 'save' : 'share',
          storyId: `seed-${i}`,
          sourceId: sources[i % 6],
          topic: topics[i % 4],
          entities: ['FX', 'Banking'],
          lang: 'en',
          ts: NOW,
        },
        NOW,
      );
    }

    // Warmup
    rankAdaptiveFeed(stories, profile, { nowMs: NOW, seed: 1 });

    const runs = 20;
    const durations: number[] = [];
    let lastCount = 0;
    for (let r = 0; r < runs; r += 1) {
      const res = rankAdaptiveFeed(stories, profile, { nowMs: NOW, seed: r });
      durations.push(res.stats.durationMs);
      lastCount = res.stories.length;
    }

    const avgMs = durations.reduce((sum, d) => sum + d, 0) / runs;
    const maxMs = Math.max(...durations);
    assert.equal(lastCount, 200);
    assert.ok(avgMs < 10, `expected 200-story avg < 10ms, got avg=${avgMs.toFixed(3)}ms max=${maxMs.toFixed(3)}ms`);
    console.log(`[benchmark] 200 stories x ${runs} runs: avg=${avgMs.toFixed(3)}ms, max=${maxMs.toFixed(3)}ms`);
  });

  it('defends against prototype-chain reads, NaN options, extreme pauses, and grouped muted-lead urgent NBE directives', () => {
    const poisonedStory = makeStory('proto-1', {
      sourceId: 'shega',
      topic: 'other',
      entities: ['toString', 'valueOf', 'hasOwnProperty'],
      ageHours: 0.5,
    });
    const prof = applySignal(
      createEmptyTasteProfile(NOW),
      {
        type: 'save',
        sourceId: 'shega',
        topic: 'toString',
        entities: ['valueOf', 'hasOwnProperty'],
        ts: NOW,
      },
      NOW,
    );
    assert.ok(Number.isFinite(prof.shortTerm.topics.tostring ?? 0));
    const extremePaused = setSourceControl(prof, 'tikvah', 'pause', NOW, 1e308);
    assert.ok(extremePaused.pausedSources.tikvah <= NOW + 90 * DAY_MS + 1000);

    // Muted non-official lead grouped with fresh NBE (<24h) must NOT hide the urgent directive.
    const groupedUrgent: Story = {
      ...makeStory('grouped-nbe', { sourceId: 'tikvah', topic: 'markets', ageHours: 0.3 }),
      regulators: ['NBE'],
      articles: [
        makeStory('tikvah-lead', { sourceId: 'tikvah', ageHours: 0.3 }).articles[0],
        makeStory('nbe-child', { sourceId: 'nbe', isOfficial: true, regulator: 'NBE', ageHours: 1 }).articles[0],
      ],
    };
    const fillers = Array.from({ length: 6 }, (_, i) =>
      makeStory(`filler-${i}`, {
        sourceId: i % 2 === 0 ? 'shega' : 'capital',
        score: 80 - i,
        ageHours: (i + 1) * 0.5,
      }),
    );
    const mutedTikvah = setSourceControl(createEmptyTasteProfile(NOW), 'tikvah', 'mute', NOW);
    const res = rankAdaptiveFeed([poisonedStory, ...fillers, groupedUrgent], mutedTikvah, {
      nowMs: NOW,
      maxConsecutiveSameSource: Number.NaN,
      seenTopics: { other: Number.NaN },
    });
    for (const item of res.stories) {
      assert.ok(Number.isFinite(item.adaptiveScore), `non-finite score on ${item.story.id}`);
    }
    const topFiveIds = res.stories.slice(0, 5).map((r) => r.story.id);
    assert.ok(topFiveIds.includes('grouped-nbe'), 'urgent NBE directive grouped under muted lead must stay in Top 5');
  });
});
