import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deleteChatThread,
  deriveThreadTitle,
  groupThreadsByRecency,
  MAX_STORED_THREADS,
  MAX_TURNS_PER_THREAD,
  sanitizeThreads,
  togglePinChatThread,
  upsertChatThread,
  type StoredChatThread,
} from '../src/lib/chat-history';
import { validateCopilotVisuals } from '../src/lib/copilot-schema';
import { enrichVisualFormats } from '../src/lib/copilot-visual-formats';
import type { AskResponse } from '../src/lib/sources';

const NOW = Date.parse('2026-12-29T10:00:00.000Z');

describe('Local ChatGPT-style history store (chat-history.ts)', () => {
  it('derives clean titles without slash prefixes and enforces length cap', () => {
    assert.equal(deriveThreadTitle('/directive FXD/04/2026'), 'FXD/04/2026');
    const longTitle = deriveThreadTitle('A very long Ethiopian macroeconomic question about reserves and FX auctions in December');
    assert.ok(Array.from(longTitle).length <= 44);
    assert.ok(longTitle.endsWith('…'));
  });

  it('drops orphaned pending turns, deduplicates IDs, and caps thread/turn counts', () => {
    const manyTurns = Array.from({ length: MAX_TURNS_PER_THREAD + 8 }, (_, i) => ({
      id: `t-${i}`,
      question: `Question ${i}`,
      modeRequested: 'brief',
      response: { answer: `Answer ${i}`, covered: true, citations: [], mode: 'fallback' },
      createdAt: NOW - (40 - i) * 1000,
    }));
    const raw = [
      { id: 'bad-pending', title: 'Orphan', turns: [{ id: 'p1', question: 'Stuck', modeRequested: 'brief', createdAt: NOW }] },
      { id: 'dup', title: 'First', turns: manyTurns, createdAt: NOW, updatedAt: NOW },
      { id: 'dup', title: 'Duplicate', turns: manyTurns.slice(0, 1), createdAt: NOW, updatedAt: NOW },
      ...Array.from({ length: MAX_STORED_THREADS + 6 }, (_, idx) => ({
        id: `thr-${idx}`,
        title: `Thread ${idx}`,
        createdAt: NOW - idx * 60_000,
        updatedAt: NOW - idx * 60_000,
        turns: [{ id: `q-${idx}`, question: `Q ${idx}`, modeRequested: 'brief', error: 'err', createdAt: NOW - idx * 60_000 }],
      })),
    ];

    const cleaned = sanitizeThreads(raw);
    assert.equal(cleaned.length, MAX_STORED_THREADS);
    assert.ok(!cleaned.some((t) => t.id === 'bad-pending'));
    assert.equal(cleaned.filter((t) => t.id === 'dup').length, 1);
    assert.equal(cleaned.find((t) => t.id === 'dup')!.turns.length, MAX_TURNS_PER_THREAD);
  });

  it('upserts, deletes, and groups threads into Today / Yesterday / Earlier', () => {
    const mk = (id: string, updatedAt: number): StoredChatThread => ({
      id,
      title: id,
      createdAt: updatedAt,
      updatedAt,
      turns: [{ id: 't1', question: id, modeRequested: 'brief', error: 'done', createdAt: updatedAt }],
    });
    const list = upsertChatThread([mk('old', NOW - 3 * 86_400_000)], mk('yest', NOW - 86_400_000));
    const withToday = upsertChatThread(list, mk('now', NOW - 1000));
    const grouped = groupThreadsByRecency(withToday, NOW);
    assert.deepEqual(grouped.today.map((t) => t.id), ['now']);
    assert.deepEqual(grouped.yesterday.map((t) => t.id), ['yest']);
    assert.deepEqual(grouped.earlier.map((t) => t.id), ['old']);
    assert.deepEqual(deleteChatThread(withToday, 'yest').map((t) => t.id), ['now', 'old']);
    const pinned = togglePinChatThread(withToday, 'old');
    assert.equal(pinned.find((t) => t.id === 'old')?.pinned, true);
    assert.equal(togglePinChatThread(pinned, 'old').find((t) => t.id === 'old')?.pinned, undefined);
  });
});

describe('Expanded declarative visual formats (copilot-visual-formats.ts & copilot-schema.ts)', () => {
  const sampleRes: AskResponse = {
    answer: 'Live comparison complete.',
    covered: true,
    mode: 'fallback',
    citations: [{ id: 'c1', title: 'FXD/05/2026', sourceName: 'FXD/05/2026 · NBE (ACTIVE)', url: 'https://nbe.gov.et/', publishedAt: '2026-05-25T00:00:00.000Z', lang: 'en', isOfficial: true }],
    regulatoryRefs: [
      { code: 'FXD/04/2026', status: 'active', effectiveDate: '2026-02-12', article: 'Art. 4', verificationStatus: 'secondary_verified', url: 'https://nbe.gov.et/' },
      { code: 'FXD/05/2026', status: 'active', effectiveDate: '2026-05-25', article: 'Art. 2', verificationStatus: 'secondary_verified', url: 'https://nbe.gov.et/' },
    ],
    trace: {
      toolsRun: ['get_live_fx'],
      sourcesCount: 2,
      calcUsed: false,
      guardrailMs: 0,
      totalMs: 120,
      abstainedLocally: false,
      zeroLlm: true,
      staleData: true,
      regulatoryConflicts: ['FXD/04/2026 amended by FXD/05/2026'],
    },
    visuals: [
      {
        type: 'bar_chart',
        title: 'Bank Capital',
        unit: 'B ETB',
        source: 'Audited Filings',
        bars: [
          { label: 'CBE', value: 154.2 },
          { label: 'Awash', value: 38.5 },
          { label: 'Abyssinia', value: 17.5 },
        ],
      },
      {
        type: 'table',
        title: 'USD/ETB Spreads',
        source: 'Live Banks',
        columns: [
          { key: 'bank', label: 'Bank', align: 'left' },
          { key: 'buy', label: 'Buy', align: 'right' },
          { key: 'spread', label: 'Spread %', align: 'right' },
        ],
        rows: [
          { bank: 'Dashen', buy: 161.63, spread: 2.0 },
          { bank: 'Zemen', buy: 161.2, spread: 1.8 },
        ],
      },
    ],
  };

  it('projects relevant visuals cleanly and avoids unrelated bank-capital donuts on pure FX queries', () => {
    const fxDonut = enrichVisualFormats({ question: 'USD/ETB', toolId: 'donut', response: sampleRes, lang: 'en' });
    assert.ok(!fxDonut.some((v) => v.type === 'donut_chart'), 'must not inject bank capital share on a pure FX query');

    const capDonut = enrichVisualFormats({ question: 'Bank capital share', toolId: 'donut', response: sampleRes, lang: 'en' });
    assert.equal(capDonut[0].type, 'donut_chart');

    const tl = enrichVisualFormats({ question: 'FXD/04/2026', toolId: 'timeline', response: sampleRes, lang: 'en' });
    assert.equal(tl[0].type, 'timeline');

    const mat = enrichVisualFormats({ question: 'USD/ETB', toolId: 'matrix', response: sampleRes, lang: 'en' });
    assert.equal(mat[0].type, 'comparison_cards');

    const chk = enrichVisualFormats({ question: 'FXD/04/2026', toolId: 'checklist', response: sampleRes, lang: 'en' });
    assert.equal(chk[0].type, 'checklist');

    assert.ok(fxDonut.some((v) => v.type === 'callout'), 'stale/conflict warning must render callout');
  });

  it('validates grounded donut_chart slices, rejects hallucinated numbers, and strips HTML', () => {
    const facts = [154.2, 38.5];
    const ok = validateCopilotVisuals(
      [
        {
          type: 'donut_chart',
          title: '<b>Capital</b>',
          unit: 'B ETB',
          source: 'NBE',
          slices: [
            { label: 'CBE', value: 154.2, color: '#15803d' },
            { label: 'Awash', value: 38.5, color: '#c84b31' },
          ],
        },
        {
          type: 'donut_chart',
          title: 'Fake',
          unit: 'B ETB',
          source: 'Fake',
          slices: [
            { label: 'X', value: 9999, color: '#15803d' },
            { label: 'Y', value: 8888, color: '#c84b31' },
          ],
        },
        {
          type: 'callout',
          tone: 'warn',
          title: '<script>alert(1)</script>Alert',
          body: 'Check https://evil.test notice',
        },
      ],
      facts,
    );

    assert.equal(ok.droppedVisuals, 1);
    assert.equal(ok.visuals.length, 2);
    assert.equal(ok.visuals[0].type, 'donut_chart');
    if (ok.visuals[0].type === 'donut_chart') assert.equal(ok.visuals[0].title, 'Capital');
    if (ok.visuals[1].type === 'callout') {
      assert.equal(ok.visuals[1].title, 'Alert');
      assert.ok(!ok.visuals[1].body.includes('https://'));
    }
  });
});
