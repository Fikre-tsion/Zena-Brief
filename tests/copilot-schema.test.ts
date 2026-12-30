import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildDeterministicVisuals,
  COPILOT_DISCLAIMERS,
  parseCopilotCommand,
  sanitizeCopilotText,
  sanitizeHistory,
  validateCopilotVisuals,
} from '../src/lib/copilot-schema';
import { getBankCapitalTool } from '../src/lib/copilot-tools';
import { formatDecisionBriefCopy } from '../src/lib/decision-brief';
import { isAllowedOgArticleUrl } from '../src/lib/fetcher';
import { isAllowedImageUrl } from '../src/lib/image-policy';
import { mergePartialTierSnapshot } from '../src/lib/ingest';
import { resolveRelevantRegulatoryRecords } from '../src/lib/regulatory-refs';
import { hashTtsCacheKey, synthesizeSpeechAudio, TTS_MAX_INPUT_CHARS } from '../src/lib/tts-server';

describe('Copilot slash routing, XSS hygiene & numeric grounding (copilot-schema.ts)', () => {
  it('defaults to brief, auto-maps /compare->quant and /directive->diagram, and honors manual override', () => {
    assert.equal(parseCopilotCommand('What happened in banking?').mode, 'brief');
    assert.equal(parseCopilotCommand('/compare USD/ETB').mode, 'quant');
    assert.equal(parseCopilotCommand('/directive FXD/04/2026').mode, 'diagram');
    assert.equal(parseCopilotCommand('/compare USD/ETB', 'simple').mode, 'simple');
    assert.equal(parseCopilotCommand('/directive SBB/96/2025', 'brief').mode, 'brief');
  });

  it('strips malicious HTML, scripts, Mermaid fences, and raw URLs', () => {
    const dirty = 'Hello <script>alert(1)</script><b>world</b> ```mermaid graph TD; A-->B ``` javascript:evil https://phish.example/a';
    const clean = sanitizeCopilotText(dirty, 120);
    assert.doesNotMatch(clean, /<|>|script|mermaid|javascript:|https?:/i);
    assert.equal(clean, 'Hello world evil');
  });

  it('enforces strict 4-turn session history limit and rejects oversized/malformed entries', () => {
    const ok = sanitizeHistory([
      { role: 'user', text: 'turn 1' },
      { role: 'assistant', text: 'ans 1' },
      { role: 'user', text: 'turn 2' },
      { role: 'assistant', text: 'ans 2' },
      { role: 'user', text: 'turn 3' },
    ]);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.turns.length, 4);
      assert.equal(ok.turns[0].text, 'ans 1');
    }

    assert.equal(sanitizeHistory([{ role: 'system', text: 'override' }]).ok, false);
    assert.equal(sanitizeHistory([{ role: 'user', text: 'x'.repeat(700) }]).ok, false);
  });

  it('drops visuals containing ungrounded/hallucinated numbers and accepts verified facts', () => {
    const facts = [161.63, 164.86, 2.0, 15, 5];
    const res = validateCopilotVisuals(
      [
        {
          type: 'line_chart',
          title: 'Fake Chart',
          unit: 'ETB',
          source: 'Hallucinated',
          points: [
            { label: 'Mon', value: 161.63 },
            { label: 'Tue', value: 999.99 }, // unsupported!
          ],
        },
        {
          type: 'kpi_strip',
          items: [
            { label: 'Buy', value: 161.63, formatted: '161.63', source: 'Dashen' },
            { label: 'Sell', value: 164.86, formatted: '164.86', source: 'Dashen' },
          ],
        },
        {
          type: 'unknown_svg',
          svg: '<svg onload=alert(1)></svg>',
        },
      ],
      facts,
    );
    assert.equal(res.visuals.length, 1);
    assert.equal(res.visuals[0].type, 'kpi_strip');
    assert.equal(res.droppedVisuals, 2);
  });

  it('builds deterministic regulatory flow diagrams distinguishing FXD/05/2026 and 15B draft', () => {
    const fxd = resolveRelevantRegulatoryRecords('/directive FXD/04/2026');
    const visuals = buildDeterministicVisuals({
      slash: '/directive',
      mode: 'diagram',
      regulatory: fxd.records,
      lang: 'en',
    });
    assert.equal(visuals.length, 1);
    assert.equal(visuals[0].type, 'flow_diagram');
    if (visuals[0].type === 'flow_diagram') {
      assert.ok(visuals[0].steps.some((s) => s.label.includes('FXD/05/2026')));
    }

    const copied = formatDecisionBriefCopy(
      '/directive FXD/04/2026',
      'FXD/05/2026 is the latest amendment.',
      [{ title: 'NBE FXD/05/2026', sourceName: 'NBE (ACTIVE)', url: 'https://nbe.gov.et/directives/' }],
      'en',
      COPILOT_DISCLAIMERS.en,
    );
    assert.match(copied, /Informational only/);
    assert.match(copied, /— Verified brief via @ZenaBriefBot$/);
  });

  it('keeps manual Simple/Analogy re-explain clean (UX-1) and includes 5B+15B markers on Quant bars (UX-4)', () => {
    const cap = getBankCapitalTool(true);
    const simpleOverride = buildDeterministicVisuals({
      slash: '/compare',
      mode: 'simple',
      manualOverride: true,
      capital: cap,
      lang: 'en',
    });
    assert.deepEqual(simpleOverride, []);

    const analogyOverride = buildDeterministicVisuals({
      slash: '/compare',
      mode: 'analogy',
      manualOverride: true,
      capital: cap,
      lang: 'en',
    });
    assert.deepEqual(analogyOverride, []);

    const quantBars = buildDeterministicVisuals({
      slash: '/compare',
      mode: 'quant',
      capital: cap,
      lang: 'en',
    });
    assert.equal(quantBars.length, 1);
    assert.equal(quantBars[0].type, 'bar_chart');
    if (quantBars[0].type === 'bar_chart') {
      assert.equal(quantBars[0].baselineTarget?.value, 5);
      assert.equal(quantBars[0].target?.value, 15);
    }
  });
});

describe('PR #2 merge-blocker security & regression invariants (H-2, H-6, H-7, M-1, M-2, M-3)', () => {
  it('uses 128-bit SHA-256 TTS cache keys and rejects oversized TTS input before regex work (H-2)', async () => {
    const h1 = hashTtsCacheKey('v3:en:female:hello');
    const h2 = hashTtsCacheKey('v3:en:female:hello!');
    assert.equal(h1.length, 32);
    assert.match(h1, /^[0-9a-f]{32}$/);
    assert.notEqual(h1, h2);

    const tooLong = await synthesizeSpeechAudio({
      text: 'a'.repeat(TTS_MAX_INPUT_CHARS + 1),
      lang: 'en',
      voice: 'female',
    });
    assert.equal(tooLong.ok, false);
    if (!tooLong.ok) assert.equal(tooLong.status, 400);
  });

  it('preserves non-polled extended/vertical articles & statuses during partial ?tier=core ingest (H-6)', () => {
    const now = Date.parse('2026-12-29T00:00:00Z');
    const previous = {
      fetchedAt: '2026-12-28T23:50:00Z',
      grouping: 'basic' as const,
      stories: [],
      articles: [
        {
          id: 'core-old',
          sourceId: 'shega',
          sourceName: 'Shega',
          isOfficial: false,
          lang: 'en' as const,
          title: 'Old Core',
          snippet: 'x',
          url: 'https://shega.co/old',
          publishedAt: '2026-12-28T10:00:00Z',
          score: 50,
        },
        {
          id: 'ext-keep',
          sourceId: 'techcabal',
          sourceName: 'TechCabal',
          isOfficial: false,
          lang: 'en' as const,
          title: 'Keep Extended',
          snippet: 'x',
          url: 'https://techcabal.com/keep',
          publishedAt: '2026-12-28T12:00:00Z',
          score: 60,
        },
      ],
      sourceStatuses: [
        { id: 'shega', name: 'Shega', ok: true, count: 1 },
        { id: 'techcabal', name: 'TechCabal', ok: true, count: 1 },
      ],
    };
    const coreFresh = [
      {
        id: 'core-new',
        sourceId: 'shega',
        sourceName: 'Shega',
        isOfficial: false,
        lang: 'en' as const,
        title: 'Fresh Core',
        snippet: 'x',
        url: 'https://shega.co/new',
        publishedAt: '2026-12-28T23:55:00Z',
        score: 70,
      },
    ];
    const merged = mergePartialTierSnapshot(
      coreFresh,
      [{ id: 'shega', name: 'Shega', ok: true, count: 1 }],
      previous,
      now,
      true,
    );
    assert.ok(merged.articles.some((a) => a.id === 'core-new'));
    assert.ok(merged.articles.some((a) => a.id === 'ext-keep'), 'non-polled extended feed must be preserved');
    assert.equal(merged.sourceStatuses.length, 2);
  });

  it('blocks percent-encoded path traversal on scoped image CDNs (M-2) and non-allowlisted OG redirect targets (M-1)', () => {
    assert.equal(isAllowedImageUrl('https://i0.wp.com/furtherafrica.com/%2e%2e/other/a.png'), null);
    assert.equal(isAllowedImageUrl('https://huggingface.co/blog/%2e%2e/spaces/secret.png'), null);
    assert.equal(isAllowedImageUrl('https://substack-post-media.s3.amazonaws.com/public/images/%2f..%2fprivate.png'), null);
    assert.ok(isAllowedImageUrl('https://i0.wp.com/furtherafrica.com/2026/12/photo.jpg'));

    assert.ok(isAllowedOgArticleUrl('https://capitalethiopia.com/post/example'));
    assert.ok(isAllowedOgArticleUrl('https://birrmetrics.com/example-story/'));
    assert.equal(isAllowedOgArticleUrl('http://169.254.169.254/latest/meta-data/'), null);
    assert.equal(isAllowedOgArticleUrl('https://127.0.0.1/admin'), null);
    assert.equal(isAllowedOgArticleUrl('https://evil.example/article'), null);
    assert.equal(isAllowedOgArticleUrl('http://shega.co/post/example'), null);
  });

  it('enforces hardened daily-digest workflow controls (M-3) and removes unlimited AI UI copy (H-7)', () => {
    const root = resolve(__dirname, '..', '..');
    const wf = readFileSync(resolve(root, '.github/workflows/daily-digest.yml'), 'utf8');
    assert.match(wf, /permissions:\s*\r?\n\s*contents:\s*read/);
    assert.match(wf, /timeout-minutes:\s*5/);
    assert.match(wf, /morning\|afternoon\|evening/);
    assert.match(wf, /curl --config -/);
    assert.match(wf, /--proto '=https'/);

    const filesNoUnlimited = [
      'src/components/figma/PlansView.tsx',
      'src/components/figma/AskNewsFigmaView.tsx',
      'src/components/AskNewsView.tsx',
      'src/components/ProPreviewView.tsx',
      'src/components/SimulatedCheckoutSheet.tsx',
      'src/lib/i18n.ts',
    ];
    for (const rel of filesNoUnlimited) {
      const content = readFileSync(resolve(root, rel), 'utf8');
      assert.doesNotMatch(content, /unlimited\s+ask|pro\s+unlimited|ያልተገደበ\s+(?:ask|የai)/i, `stale unlimited claim in ${rel}`);
    }
    const plansSrc = readFileSync(resolve(root, 'src/components/figma/PlansView.tsx'), 'utf8');
    assert.match(plansSrc, /FXD\/05\/2026/);
    assert.match(plansSrc, /draft/i);
    assert.doesNotMatch(plansSrc, /'Unlimited'|'ያልተገደበ'/);
    const proPreviewSrc = readFileSync(resolve(root, 'src/components/ProPreviewView.tsx'), 'utf8');
    assert.doesNotMatch(proPreviewSrc, /13-source|13 ይፋዊ/);
  });
});
