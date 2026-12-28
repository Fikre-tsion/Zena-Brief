import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDeterministicVisuals,
  COPILOT_DISCLAIMERS,
  parseCopilotCommand,
  sanitizeCopilotText,
  sanitizeHistory,
  validateCopilotVisuals,
} from '../src/lib/copilot-schema';
import { formatDecisionBriefCopy } from '../src/lib/decision-brief';
import { resolveRelevantRegulatoryRecords } from '../src/lib/regulatory-refs';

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
});
