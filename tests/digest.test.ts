import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDigestSlotKey,
  formatAlbumCaptionHtml,
  formatDigestMessageHtml,
  pickConstructiveSignal,
  pickStoryMedia,
  resolveDigestCount,
  resolveDigestEdition,
  resolveImageMode,
  safeTelegramHref,
  selectDigestStories,
  TELEGRAM_CAPTION_LIMIT,
  TELEGRAM_MESSAGE_LIMIT,
} from '../src/lib/digest';
import type { Story } from '../src/lib/sources';

function makeStory(id: string, sourceId: string, opts: {
  sourceName?: string;
  imageUrl?: string;
  title?: string;
  summaryEn?: string;
  url?: string;
  isOfficial?: boolean;
  regulators?: Story['regulators'];
} = {}): Story {
  return {
    id,
    topic: 'markets',
    score: 80,
    confidence: 'high',
    ...(opts.regulators ? { regulators: opts.regulators } : {}),
    scoreBreakdown: { outletCount: 1, sourceBonus: 0, officialBonus: 0, recencyScore: 10, total: 80 },
    ...(opts.summaryEn ? { summary: { en: opts.summaryEn } } : {}),
    articles: [
      {
        id: `a-${id}`,
        sourceId,
        sourceName: opts.sourceName ?? sourceId,
        isOfficial: opts.isOfficial ?? false,
        lang: 'en',
        title: opts.title ?? `Headline ${id} for Ethiopian markets and banking briefing`,
        snippet: 'Compact snippet for testing.',
        url: opts.url ?? `https://shega.co/post/${id}`,
        ...(opts.imageUrl ? { imageUrl: opts.imageUrl } : {}),
        publishedAt: '2026-12-28T05:00:00.000Z',
        score: 80,
      },
    ],
  };
}

describe('Telegram 3x daily digest helpers (digest.ts)', () => {
  it('maps Morning (7:30), Afternoon (1:30), and Evening (7:00) EAT editions and counts accurately', () => {
    // 04:30 UTC = 07:30 EAT, 10:30 UTC = 13:30 EAT, 16:00 UTC = 19:00 EAT
    const m = resolveDigestEdition(null, new Date('2026-12-28T04:30:00Z'));
    assert.equal(m.slot, 'morning');
    assert.equal(m.time, '7:30 AM EAT');
    assert.equal(m.defaultCount, 5);

    const a = resolveDigestEdition(null, new Date('2026-12-28T10:30:00Z'));
    assert.equal(a.slot, 'afternoon');
    assert.equal(a.time, '1:30 PM EAT');
    assert.equal(a.defaultCount, 5);

    const e = resolveDigestEdition(null, new Date('2026-12-28T16:00:00Z'));
    assert.equal(e.slot, 'evening');
    assert.equal(e.time, '7:00 PM EAT');
    assert.equal(e.defaultCount, 7);

    assert.equal(resolveDigestCount('10', m), 10);
    assert.equal(resolveDigestCount('99', m), 10);
    assert.equal(resolveDigestCount('0', m), 1);
    assert.equal(resolveDigestCount('invalid', e), 7);
    assert.equal(buildDigestSlotKey('evening', new Date('2026-12-28T16:00:00Z')), '2026-12-28:evening');
  });

  it('avoids consecutive same-source stories and caps album media to allowlisted deduplicated HTTPS URLs', () => {
    const stories: Story[] = [
      makeStory('1', 'shega', { imageUrl: 'https://shega.co/img/1.jpg' }),
      makeStory('2', 'shega', { imageUrl: 'https://shega.co/img/1.jpg' }), // dup image URL
      makeStory('3', 'nbe', { sourceName: 'NBE', isOfficial: true, imageUrl: 'https://cdn4.telesco.pe/file/nbe.jpg' }),
      makeStory('4', 'bad', { imageUrl: 'https://127.0.0.1/evil.jpg' }), // blocked SSRF host
      makeStory('5', 'capital', { imageUrl: 'https://capitalethiopia.com/img/cap.png' }),
    ];

    const picked = selectDigestStories(stories, 5);
    assert.equal(picked.length, 5);
    assert.notEqual(picked[0].articles[0].sourceId, picked[1].articles[0].sourceId);

    const allMedia = pickStoryMedia(picked, resolveImageMode('all'));
    assert.equal(allMedia.length, 3, 'blocks SSRF host and deduplicates identical image URL');

    const officialOnly = pickStoryMedia(picked, resolveImageMode('official'));
    assert.equal(officialOnly.length, 1);
    assert.equal(officialOnly[0].sourceId, 'nbe');
  });

  it('formats 10 verbose stories strictly inside Telegram 4,096-char message & 1,024-char caption limits and escapes HTML/URLs', () => {
    const edition = resolveDigestEdition('evening');
    const stories = Array.from({ length: 10 }, (_, i) =>
      makeStory(`s-${i}`, i % 2 === 0 ? 'shega' : 'reporter', {
        sourceName: i % 2 === 0 ? 'Shega <Tech>' : 'The Reporter',
        title: `Story ${i + 1}: "${'Ethiopia FX update '.repeat(4)}"`,
        summaryEn: 'Detailed regulatory and banking coverage for Ethiopian businesses and investors. '.repeat(4),
        url: i === 0 ? 'javascript:alert(1)' : `https://shega.co/post/${i}?a=1&b=2`,
        regulators: i === 0 ? ['NBE'] : undefined,
      }),
    );

    assert.equal(safeTelegramHref('javascript:alert(1)'), null);
    assert.equal(safeTelegramHref('https://shega.co/post/1?a=1&b=2'), 'https://shega.co/post/1?a=1&b=2');

    const msg = formatDigestMessageHtml(stories, 'Mon, Dec 28, 2026', edition, 6);
    assert.ok(msg.length <= TELEGRAM_MESSAGE_LIMIT, `message too long: ${msg.length}`);
    assert.match(msg, /10\. /);
    assert.doesNotMatch(msg, /javascript:/i);
    assert.match(msg, /Shega &lt;Tech&gt;/);
    assert.match(msg, /\[NBE\]/);
    assert.match(msg, /https:\/\/shega\.co\/post\/1\?a=1&amp;b=2/);
    assert.match(msg, /correction/i);
    assert.match(msg, /@ZenaBriefBot/);

    const media = pickStoryMedia(
      stories.map((s, i) => ({
        ...s,
        articles: [{ ...s.articles[0], imageUrl: `https://shega.co/img/${i}.jpg` }],
      })),
    );
    const caption = formatAlbumCaptionHtml(edition, 'Mon, Dec 28, 2026', 10, media);
    assert.ok(caption.length <= TELEGRAM_CAPTION_LIMIT, `caption too long: ${caption.length}`);
    assert.match(caption, /Photos: Shega &lt;Tech&gt;/);
  });

  it('picks a genuine constructive progress signal excluding already-picked and crisis stories', () => {
    const picked = [
      makeStory('top-1', 'shega', {
        title: 'Startup launches solar microgrid expansion',
        summaryEn: 'Adds off-grid power for 12 rural health clinics in Oromia.',
      }),
    ];
    const crisis = makeStory('bad-1', 'reporter', {
      title: 'Solar plant launch delayed amid flood crisis and penalties',
    });
    const good = makeStory('good-1', 'capital', {
      sourceName: 'Capital Ethiopia',
      title: 'Ethiopia inaugurates new industrial solar hub for textile exporters',
      summaryEn: 'The facility reduces grid outages for local manufacturers.',
    });

    const chosen = pickConstructiveSignal([...picked, crisis, good], picked);
    assert.equal(chosen?.id, 'good-1');

    assert.equal(pickConstructiveSignal([...picked, crisis], picked), null);

    const edition = resolveDigestEdition('morning');
    const html = formatDigestMessageHtml(picked, 'Mon, Dec 28, 2026', edition, 1, chosen);
    assert.match(html, /Progress Signal:/);
    assert.match(html, /Why it matters:/);
    assert.match(html, /Sources linked/);
    assert.ok(html.length <= TELEGRAM_MESSAGE_LIMIT);
  });
});
