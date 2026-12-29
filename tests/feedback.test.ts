import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  escapeTelegramHtml,
  FEEDBACK_MAX_NOTE_LEN,
  formatFeedbackTelegramMessage,
  sanitizeFeedbackInput,
} from '../src/lib/feedback';

describe('Reader feedback forwarding helpers (feedback.ts)', () => {
  it('validates allowed categories, caps notes/topics, and strips control chars', () => {
    assert.equal(sanitizeFeedbackInput({ category: 'evil' }).ok, false);
    const parsed = sanitizeFeedbackInput({
      category: 'bug',
      note: 'Broken chart\u0007 ' + 'x'.repeat(FEEDBACK_MAX_NOTE_LEN + 40),
      topics: ['FX', 'fx', 'banking!', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
      lang: 'am',
    });
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.data.category, 'bug');
      assert.equal(parsed.data.lang, 'am');
      assert.ok(Array.from(parsed.data.note).length <= FEEDBACK_MAX_NOTE_LEN);
      assert.ok(!parsed.data.note.includes('\u0007'));
      assert.ok(parsed.data.topics.length <= 10);
      assert.ok(parsed.data.topics.includes('fx'));
      assert.ok(parsed.data.topics.includes('banking'));
    }
  });

  it('escapes HTML safely and formats verified vs anonymous Telegram comment cards', () => {
    assert.equal(escapeTelegramHtml('<script>&"x"'), '&lt;script&gt;&amp;&quot;x&quot;');

    const anon = formatFeedbackTelegramMessage({
      id: 'fb-1234',
      feedback: { category: 'translation', note: '<b>Inject</b> test', topics: ['fx'], lang: 'en' },
      sender: { verified: false },
      createdAtIso: '2026-12-29T00:00:00.000Z',
    });
    assert.ok(anon.includes('Anonymous reader'));
    assert.ok(anon.includes('&lt;b&gt;Inject&lt;/b&gt;'));
    assert.ok(!anon.includes('<b>Inject</b>'));

    const verified = formatFeedbackTelegramMessage({
      id: 'fb-5678',
      feedback: { category: 'helpful', note: 'Great morning brief', topics: [], lang: 'en' },
      sender: { verified: true, id: 123456, firstName: 'Fikire', username: 'fikire_ts' },
      createdAtIso: '2026-12-29T00:00:00.000Z',
    });
    assert.ok(verified.includes('Fikire (@fikire_ts)'));
    assert.ok(verified.includes('123456'));
  });
});
