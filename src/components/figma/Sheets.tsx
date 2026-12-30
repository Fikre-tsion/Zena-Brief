'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryImageUrl,
  getStoryOutletCount,
  getTopicTone,
} from '@/lib/figma-helpers';
import { relativeTime } from '@/lib/format';
import type { FeedResponse, Lang, Story } from '@/lib/sources';
import { filterStories } from '@/lib/story-helpers';
import { getTelegramInitData, openExternal, shareStory, triggerHaptic } from '@/lib/telegram';
import { CURATED_TOPICS } from '@/lib/topics';
import {
  IconArrowRight,
  IconBookmark,
  IconCheck,
  IconCheckCircle,
  IconChevronRight,
} from './ModernIcons';
import { OutletMark } from './OutletMark';
import { StoryImage } from './StoryImage';

function useEscClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);
}

function SheetHeader({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="zf-sheet-head">
      <h2 className="zf-sheet-title">{title}</h2>
      <button type="button" className="zf-tap-44" aria-label="Close" onClick={onClose}>
        <span className="zf-close-circle" style={{ color: 'var(--ink)', fontSize: 18, fontWeight: 600 }}>
          ×
        </span>
      </button>
    </div>
  );
}

/* 1. Search Stories Sheet */
export function SearchSheet({
  open,
  ui,
  feed,
  onClose,
  onSelectStory,
}: {
  open: boolean;
  ui: Lang;
  feed: FeedResponse | null;
  onClose: () => void;
  onSelectStory: (story: Story) => void;
}) {
  const [query, setQuery] = useState('');
  const [shortcut, setShortcut] = useState<'all' | 'markets' | 'official' | 'business'>('all');
  useEscClose(open, onClose);

  const results = useMemo(() => {
    if (!feed) return [];
    const topicArg = shortcut === 'all' ? 'all' : shortcut;
    return filterStories(feed.stories, 'all', topicArg, query, 'all', []).slice(0, 12);
  }, [feed, query, shortcut]);

  if (!open) return null;

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="Search stories">
        <SheetHeader title={ui === 'am' ? 'ዜና ፈልግ' : 'Search stories'} onClose={onClose} />
        <p style={{ margin: 0, fontSize: 13, color: 'var(--mute)' }}>
          {ui === 'am'
            ? 'ባለፉት 7 ቀናት የተሰበሰቡ ዜናዎችን ያስሱ።'
            : 'Explore stories collected over the last 7 days.'}
        </p>

        <input
          type="search"
          className="zf-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={ui === 'am' ? 'NBE፣ ምንዛሪ፣ ቴሌኮም ይፈልጉ…' : 'Search headlines, NBE, forex…'}
          autoFocus
        />

        <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2 }}>
          {(
            [
              { id: 'all', en: 'All', am: 'ሁሉም' },
              { id: 'markets', en: 'Markets', am: 'ገበያ' },
              { id: 'official', en: 'NBE / Official', am: 'ይፋዊ' },
              { id: 'business', en: 'Business', am: 'ቢዝነስ' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              className={`zf-shortcut-pill${shortcut === s.id ? ' is-active' : ''}`}
              onClick={() => {
                triggerHaptic('select');
                setShortcut(s.id);
              }}
            >
              {ui === 'am' ? s.am : s.en}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {results.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--mute)', padding: '16px 0' }}>
              {ui === 'am' ? 'ተዛማጅ ዜና አልተገኘም።' : 'No matching stories found.'}
            </p>
          ) : (
            results.map((story) => {
              const art = story.articles[0];
              const hl = getStoryHeadline(story, ui);
              const tone = getTopicTone(story.topic, story.articles.some((a) => a.isOfficial));
              return (
                <button
                  key={story.id}
                  type="button"
                  className="zf-related-row"
                  onClick={() => {
                    triggerHaptic('light');
                    onClose();
                    onSelectStory(story);
                  }}
                >
                  <span
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: tone.bg,
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-newsreader), Georgia, serif',
                      fontSize: 18,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    <StoryImage
                      src={getStoryImageUrl(story)}
                      alt=""
                      fallback={<span>{getOutletStyle(art.sourceId).letter}</span>}
                    />
                  </span>
                  <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--mute)' }}>
                      {getDisplaySourceName(art, ui)} · {relativeTime(art.publishedAt, ui)}
                    </span>
                    <span
                      style={{
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        fontSize: 14,
                        fontWeight: 600,
                        lineHeight: '19px',
                        color: 'var(--ink)',
                      }}
                    >
                      {hl.text}
                    </span>
                  </span>
                  <IconChevronRight size={17} style={{ color: 'var(--mute)', flexShrink: 0 }} />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* 2. Source Health Sheet */
export function SourceHealthSheet({
  open,
  ui,
  feed,
  refreshing,
  onRefresh,
  onClose,
}: {
  open: boolean;
  ui: Lang;
  feed: FeedResponse | null;
  refreshing: boolean;
  onRefresh: () => void;
  onClose: () => void;
}) {
  useEscClose(open, onClose);
  if (!open) return null;

  const statuses = feed?.sourceStatuses ?? [];
  const live = feed?.health.live ?? 0;
  const total = feed?.health.total ?? statuses.length;

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="Source health">
        <SheetHeader title={ui === 'am' ? 'የምንጮች ሁኔታ' : 'Source health'} onClose={onClose} />
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>
          {ui === 'am'
            ? `ከ${total} ምንጮች ${live} በቀጥታ ምላሽ እየሰጡ ነው`
            : `${live} of ${total} sources reporting`}
          {feed?.persistence === 'upstash' ? ' · Redis' : feed ? ' · Memory' : ''}
        </p>

        <button
          type="button"
          className="zf-dark-btn"
          style={{ marginTop: 2, marginBottom: 4, flexShrink: 0 }}
          disabled={refreshing}
          onClick={onRefresh}
        >
          {refreshing
            ? ui === 'am'
              ? 'በማደስ ላይ…'
              : 'Refreshing feeds…'
            : ui === 'am'
              ? 'ምንጮችን አድስ'
              : 'Refresh live feeds'}
        </button>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {statuses.map((s) => (
            <div
              key={s.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 0',
                borderBottom: '1px solid var(--line)',
              }}
            >
              <OutletMark sourceId={s.id} sourceName={s.name} size={30} />
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--body)' }}>
                  {s.name}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                  {s.count} items{s.latencyMs ? ` · ${Math.round(s.latencyMs)} ms` : ''}
                  {s.usedFallback ? ' · fallback' : ''}
                </div>
              </div>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  backgroundColor: s.ok ? 'var(--green)' : 'var(--gold)',
                }}
              />
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: s.ok ? 'var(--green)' : 'var(--gold)',
                }}
              >
                {s.ok ? (ui === 'am' ? 'ቀጥታ' : 'Live') : ui === 'am' ? 'ቆሟል' : 'Offline'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* 3. Your Daily Five Sheet */
export function DailyFiveSheet({
  open,
  ui,
  feed,
  readIds,
  onClose,
  onSelectStory,
  onOpenGuide,
}: {
  open: boolean;
  ui: Lang;
  feed: FeedResponse | null;
  readIds: ReadonlySet<string>;
  onClose: () => void;
  onSelectStory: (story: Story) => void;
  onOpenGuide: () => void;
}) {
  useEscClose(open, onClose);
  if (!open) return null;

  const topFive = feed?.stories.slice(0, 5) ?? [];

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="Your daily five">
        <SheetHeader title={ui === 'am' ? 'የዕለቱ አምስት ዜናዎች' : 'Your daily five'} onClose={onClose} />

        {/* Live funnel */}
        <div
          style={{
            backgroundColor: 'var(--card)',
            borderRadius: 15,
            padding: '13px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div className="zf-mono" style={{ fontSize: 23, fontWeight: 700, color: 'var(--ink)' }}>
              {feed?.articles.length ?? 0}
            </div>
            <div style={{ fontSize: 12, color: 'var(--body)' }}>
              {ui === 'am' ? 'ዘገባዎች' : 'Reports'}
            </div>
          </div>
          <IconArrowRight size={16} style={{ color: 'var(--mute)', flexShrink: 0 }} />
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div className="zf-mono" style={{ fontSize: 23, fontWeight: 700, color: 'var(--ink)' }}>
              {feed?.stories.length ?? 0}
            </div>
            <div style={{ fontSize: 12, color: 'var(--body)' }}>
              {ui === 'am' ? 'ዜናዎች' : 'Stories'}
            </div>
          </div>
          <IconArrowRight size={16} style={{ color: 'var(--mute)', flexShrink: 0 }} />
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div className="zf-mono" style={{ fontSize: 23, fontWeight: 700, color: 'var(--link)' }}>
              {topFive.length}
            </div>
            <div style={{ fontSize: 12, color: 'var(--body)' }}>
              {ui === 'am' ? 'የተመረጡ' : 'Top picks'}
            </div>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: 'var(--body)' }}>
          {ui === 'am'
            ? 'ተመሳሳይ ዘገባዎችን እናሰባስባለን። ዜናዎቹን በምንጮች ብዛት፣ በይፋዊ መረጃና በወቅታዊነት እንደረድራለን።'
            : 'We group reports on the same event, then rank stories by source count, official reporting and recency.'}
        </p>

        <div>
          {topFive.map((s, idx) => {
            const hl = getStoryHeadline(s, ui);
            const isRead = readIds.has(s.id);
            const tone = getTopicTone(s.topic, s.articles.some((a) => a.isOfficial));
            return (
              <button
                key={s.id}
                type="button"
                className="zf-related-row"
                style={{ padding: '10px 0' }}
                onClick={() => {
                  triggerHaptic('light');
                  onClose();
                  onSelectStory(s);
                }}
              >
                <span
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 10,
                    overflow: 'hidden',
                    background: tone.bg,
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: 'var(--font-newsreader), Georgia, serif',
                    fontWeight: 700,
                    fontSize: 16,
                    flexShrink: 0,
                  }}
                >
                  <StoryImage
                    src={getStoryImageUrl(s)}
                    alt=""
                    fallback={<span>{getOutletStyle(s.articles[0].sourceId).letter}</span>}
                  />
                </span>
                <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="zf-mono" style={{ fontSize: 11, fontWeight: 700, color: 'var(--link)' }}>
                      0{idx + 1}
                    </span>
                    {isRead && (
                      <IconCheck size={13} style={{ color: 'var(--green-ink)' }} />
                    )}
                  </span>
                  <span
                    className={hl.lang === 'am' ? 'zf-headline-am' : 'zf-serif'}
                    style={{
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      fontSize: hl.lang === 'am' ? 14 : 16.5,
                      fontWeight: 600,
                      lineHeight: '20px',
                      color: 'var(--ink)',
                    }}
                  >
                    {hl.text}
                  </span>
                </span>
                <img
                  src="/figma/chevron-right-ink.svg"
                  alt=""
                  width={18}
                  height={18}
                  className="zf-icon-adapt"
                  style={{ display: 'block', flexShrink: 0 }}
                />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="zf-btn-reset"
          style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}
          onClick={() => {
            onClose();
            onOpenGuide();
          }}
        >
          <span style={{ flex: '1 1 auto', textAlign: 'left', fontSize: 14, fontWeight: 600, color: 'var(--link)' }}>
            {ui === 'am' ? 'ዜና ብሪፍን እንዴት እንጠቀም?' : 'How to use Zena Brief'}
          </span>
          <IconArrowRight size={16} style={{ color: 'var(--link)' }} />
        </button>
      </div>
    </div>
  );
}

/* 4. How Zena Works Guide Sheet */
export function HowZenaWorksSheet({
  open,
  ui,
  onClose,
}: {
  open: boolean;
  ui: Lang;
  onClose: () => void;
}) {
  useEscClose(open, onClose);
  if (!open) return null;

  const tips =
    ui === 'am'
      ? [
          { n: '01', t: 'የዕለቱ አምስት ዜናዎች', b: 'ዜና ለመምረጥ የሂደት መስመሮቹን ይንኩ። ያነበቡት ዜና ምልክት ይደረግበታል።' },
          { n: '02', t: 'ቋንቋ ይምረጡ', b: 'በመነሻ ገጹ ላይ EN ወይም አማ ይምረጡ። ማጠቃለያዎቹ በሁለቱም ቋንቋዎች ይቀርባሉ።' },
          { n: '03', t: 'ዘገባዎችን ያነጻጽሩ', b: 'ልዩ ልዩ ዕይታዎችንና የዜናውን ምንጮች ለማየት ሙሉ ዘገባን ይክፈቱ።' },
          { n: '04', t: 'ስለ ሳምንቱ ዜናዎች ይጠይቁ', b: 'መልሶቹ የሚመሠረቱት ባለፉት ሰባት ቀናት ዘገባዎች ላይ ነው። መረጃ ከሌለ ያንኑ ይገልጻል።' },
          { n: '05', t: 'ዜና ያስቀምጡ', b: 'ዜናውን ለማስቀመጥ የእልባት ምልክቱን ይንኩ። የሚከተሏቸውን ጉዳዮችና የዜና ምንጮች ይምረጡ።' },
        ]
      : [
          { n: '01', t: 'Read today’s five', b: 'Tap the progress bars to choose a story. A check marks each one you’ve opened.' },
          { n: '02', t: 'Switch languages', b: 'Use EN or አማ on For You to change the headline language. The briefs keep both versions together.' },
          { n: '03', t: 'Compare the reports', b: 'Open Full Coverage to compare perspectives and check the publishers behind a story.' },
          { n: '04', t: 'Ask about the past week', b: 'Ask News uses seven days of reporting. If there’s no evidence, it says so.' },
          { n: '05', t: 'Save and follow', b: 'Tap a bookmark to keep a story in Following. Choose the outlets and topics you want there, too.' },
        ];

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="How Zena works">
        <SheetHeader title={ui === 'am' ? 'ዜና ብሪፍ እንዴት ይሠራል?' : 'How Zena works'} onClose={onClose} />
        <div>
          {tips.map((tip, idx) => (
            <div
              key={tip.n}
              style={{
                display: 'flex',
                gap: 13,
                padding: '10px 0',
                borderBottom: idx < tips.length - 1 ? '1px solid var(--line)' : 'none',
              }}
            >
              <span className="zf-mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--link)' }}>
                {tip.n}
              </span>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>
                  {tip.t}
                </div>
                <p style={{ margin: 0, fontSize: 14, lineHeight: '20px', color: 'var(--body)' }}>
                  {tip.b}
                </p>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="zf-dark-btn" style={{ marginTop: 8 }} onClick={onClose}>
          {ui === 'am' ? 'ገባኝ' : 'Got it'}
        </button>
      </div>
    </div>
  );
}

/* 5. Share to Telegram Preview Sheet */
export function SharePreviewSheet({
  story,
  ui,
  onClose,
}: {
  story: Story | null;
  ui: Lang;
  onClose: () => void;
}) {
  const [msgLang, setMsgLang] = useState<Lang>(ui);
  useEscClose(story !== null, onClose);

  useEffect(() => {
    setMsgLang(ui);
  }, [story?.id, ui]);

  if (!story) return null;

  const hl = getStoryHeadline(story, msgLang);
  const count = getStoryOutletCount(story);
  const tone = getTopicTone(story.topic, story.articles.some((a) => a.isOfficial));

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="Share to Telegram">
        <SheetHeader title={ui === 'am' ? 'በቴሌግራም አጋራ' : 'Share to Telegram'} onClose={onClose} />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {(['en', 'am'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setMsgLang(lang)}
              style={{
                minHeight: 44,
                borderRadius: 12,
                border: `1px solid ${msgLang === lang ? 'var(--signal)' : 'var(--line)'}`,
                backgroundColor: msgLang === lang ? 'var(--wash)' : 'var(--card)',
                color: msgLang === lang ? 'var(--link)' : 'var(--ink)',
                fontWeight: 600,
                fontSize: 13.5,
                cursor: 'pointer',
              }}
            >
              {lang === 'en' ? 'English' : 'አማርኛ'}
            </button>
          ))}
        </div>

        <div
          style={{
            borderRadius: 16,
            overflow: 'hidden',
            border: '1px solid var(--line)',
            backgroundColor: 'var(--card)',
          }}
        >
          <div
            style={{
              height: getStoryImageUrl(story) ? 152 : 96,
              background: tone.bg,
              position: 'relative',
              overflow: 'hidden',
              padding: 14,
              display: 'flex',
              alignItems: 'flex-end',
            }}
          >
            <StoryImage
              src={getStoryImageUrl(story)}
              alt=""
              style={{ position: 'absolute', inset: 0 }}
              fallback={null}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, rgba(23,23,20,0.05) 0%, rgba(23,23,20,0.72) 100%)',
              }}
            />
            <span
              style={{
                position: 'relative',
                zIndex: 1,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 0.7,
                color: 'rgba(255,255,255,0.9)',
              }}
            >
              {story.articles[0].sourceName.toUpperCase()}
            </span>
          </div>
          <div style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <img
                src="/figma/zena-z-logo.png"
                alt=""
                width={22}
                height={22}
                style={{ display: 'block', flexShrink: 0, objectFit: 'contain' }}
              />
              <span style={{ flex: '1 1 auto', fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                Zena Brief
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--green)' }}>
                {count} {count === 1 ? 'source' : 'sources'}
              </span>
            </div>
            <p
              className={hl.lang === 'am' ? 'zf-headline-am' : 'zf-serif'}
              style={{ margin: 0, fontSize: hl.lang === 'am' ? 15.5 : 19, fontWeight: 600, lineHeight: '23px', color: 'var(--ink)' }}
            >
              {hl.text}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="zf-primary-btn"
          onClick={() => {
            triggerHaptic('success');
            shareStory(story.articles[0], msgLang === 'am' ? story.summary?.am : story.summary?.en);
            onClose();
          }}
        >
          {ui === 'am' ? 'በቴሌግራም ላክ' : 'Share via Telegram'}
        </button>
      </div>
    </div>
  );
}

/* 7. Reader Feedback Selection Sheet (with curated topic requests + appreciation view) */
export function FeedbackSheet({
  open,
  ui,
  onClose,
  onSubmit,
}: {
  open: boolean;
  ui: Lang;
  onClose: () => void;
  onSubmit: (category: string, note: string) => void;
}) {
  const [category, setCategory] = useState<'helpful' | 'translation' | 'missing' | 'bug'>('helpful');
  const [pickedTopics, setPickedTopics] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [deliveryState, setDeliveryState] = useState<'telegram' | 'stored' | 'local' | null>(null);
  const [submitted, setSubmitted] = useState(false);
  useEscClose(open, () => {
    setSubmitted(false);
    setDeliveryState(null);
    onClose();
  });
  if (!open) return null;

  const toggleTopic = (id: string) => {
    setPickedTopics((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id]));
  };

  const closeClean = () => {
    setSubmitted(false);
    setDeliveryState(null);
    setSending(false);
    setNote('');
    setPickedTopics([]);
    onClose();
  };

  const options =
    ui === 'am'
      ? [
          { id: 'helpful' as const, label: 'ጠቃሚ ማጠቃለያ' },
          { id: 'translation' as const, label: 'የትርጉም ጥራት' },
          { id: 'missing' as const, label: 'የጎደለ ርዕስ/ምንጭ' },
          { id: 'bug' as const, label: 'የUI ወይም ቴክኒክ ችግር' },
        ]
      : [
          { id: 'helpful' as const, label: 'Great briefing' },
          { id: 'translation' as const, label: 'Translation quality' },
          { id: 'missing' as const, label: 'Request topics' },
          { id: 'bug' as const, label: 'UI or bug report' },
        ];

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && closeClean()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="Send feedback">
        <SheetHeader title={ui === 'am' ? 'አስተያየትዎን ይላኩ' : 'Send feedback'} onClose={closeClean} />

        {submitted ? (
          <div style={{ padding: '18px 4px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
            <span
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                backgroundColor: 'var(--mint)',
                color: 'var(--green-ink)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IconCheckCircle size={24} />
            </span>
            <h3 className="zf-serif" style={{ margin: 0, fontSize: 23, fontWeight: 700, color: 'var(--ink)' }}>
              {ui === 'am'
                ? 'ደርሶናል — ስለ አስተያየትዎ ከልብ እናመሰግናለን።'
                : 'Got it — appreciate you speaking up.'}
            </h3>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: '20px', color: 'var(--body)', maxWidth: 320 }}>
              {deliveryState === 'telegram'
                ? ui === 'am'
                  ? 'አስተያየትዎ በቀጥታ ለ@ZenaBriefBot ቡድን በቴሌግራም ተልኳል።'
                  : 'Sent directly to the Zena Brief team on Telegram.'
                : deliveryState === 'stored'
                  ? ui === 'am'
                    ? 'አስተያየትዎ ለዜና ብሪፍ ቡድን ተመዝግቧል። (የቴሌግራም መላኪያ አሁን ገና አልተገናኘም።)'
                    : 'Saved to the Zena Brief server inbox. Telegram bot forwarding activates once TELEGRAM_FEEDBACK_CHAT_ID is set.'
                  : ui === 'am'
                    ? 'በመሣሪያዎ ላይ ተቀምጧል። በቀጥታ በቦቱ ውስጥ መልዕክት መላክ ይችላሉ።'
                    : 'Saved locally (could not reach server right now). You can also comment directly in @ZenaBriefBot.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', marginTop: 8 }}>
              <button
                type="button"
                className="zf-primary-btn"
                onClick={() => openExternal('https://t.me/ZenaBriefBot')}
              >
                {ui === 'am' ? 'በ@ZenaBriefBot ይጻፉ →' : 'Comment in @ZenaBriefBot →'}
              </button>
              <button type="button" className="zf-cp-mini-btn" style={{ minHeight: 40 }} onClick={closeClean}>
                {ui === 'am' ? 'ተመለስ' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--mute)', lineHeight: '20px' }}>
              {ui === 'am'
                ? 'ዜና ብሪፍን እንድናሻሽል ምድብ ይምረጡ። አስተያየትዎ ለቡድናችን ይላካል።'
                : 'Choose a category below. Sent straight to the Zena Brief team.'}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`zf-feedback-chip${category === opt.id ? ' is-selected' : ''}`}
                  aria-pressed={category === opt.id}
                  onClick={() => {
                    triggerHaptic('select');
                    setCategory(opt.id);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {category === 'missing' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 2 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mute)', letterSpacing: '0.5px' }}>
                  {ui === 'am' ? 'የሚፈልጓቸውን ርዕሶች ይምረጡ' : 'PICK TOPICS TO PRIORITIZE'}
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {CURATED_TOPICS.map((t) => {
                    const active = pickedTopics.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={active}
                        className={`zf-feedback-chip${active ? ' is-selected' : ''}`}
                        style={{ minHeight: 30, fontSize: 11.5, padding: '0 10px' }}
                        onClick={() => {
                          triggerHaptic('select');
                          toggleTopic(t.id);
                        }}
                      >
                        {ui === 'am' ? t.am : t.en}
                        {!t.live && !active ? ' · Soon' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <textarea
              rows={3}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={ui === 'am' ? 'ተጨማሪ ማስታወሻ (አማራጭ)…' : 'Optional note (e.g. a headline, topic, or source)…'}
              className="zf-search-input"
              style={{ height: 'auto', minHeight: 86, padding: '12px 14px', resize: 'vertical', fontFamily: 'inherit' }}
            />

            <button
              type="button"
              className="zf-primary-btn"
              disabled={sending}
              onClick={async () => {
                if (sending) return;
                setSending(true);
                const cleanNote = note.trim();
                const topicsSuffix = pickedTopics.length > 0 ? ` [topics: ${pickedTopics.join(', ')}]` : '';
                onSubmit(category, `${cleanNote}${topicsSuffix}`.trim());
                let state: 'telegram' | 'stored' | 'local' = 'local';
                try {
                  const res = await fetch('/api/feedback', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      category,
                      note: cleanNote,
                      topics: pickedTopics,
                      lang: ui,
                      initData: getTelegramInitData(),
                    }),
                  });
                  if (res.ok) {
                    const data = (await res.json()) as { delivered?: 'telegram' | 'stored' };
                    state = data.delivered === 'telegram' ? 'telegram' : 'stored';
                  }
                } catch {
                  state = 'local';
                } finally {
                  setSending(false);
                  setDeliveryState(state);
                  setSubmitted(true);
                  triggerHaptic('success');
                }
              }}
            >
              {sending
                ? ui === 'am' ? 'በመላክ ላይ…' : 'Sending…'
                : ui === 'am' ? 'አስተያየት ላክ' : 'Submit feedback'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* 6. Saved Stories Library Sheet */
export function SavedStoriesSheet({
  open,
  ui,
  stories,
  onClose,
  onSelectStory,
  onRemove,
}: {
  open: boolean;
  ui: Lang;
  stories: readonly Story[];
  onClose: () => void;
  onSelectStory: (story: Story) => void;
  onRemove: (storyId: string) => void;
}) {
  useEscClose(open, onClose);
  if (!open) return null;

  return (
    <div className="zf-sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="zf-sheet" role="dialog" aria-modal="true" aria-label="Saved stories">
        <SheetHeader
          title={ui === 'am' ? `የተቀመጡ (${stories.length})` : `Saved Stories (${stories.length})`}
          onClose={onClose}
        />

        {stories.length === 0 ? (
          <p style={{ margin: '12px 0', fontSize: 14, color: 'var(--mute)' }}>
            {ui === 'am'
              ? 'ዜና ለማስቀመጥ የእልባት ምልክቱን ይንኩ።'
              : 'Tap the bookmark icon on any story to save it here.'}
          </p>
        ) : (
          <div>
            {stories.map((s) => {
              const art = s.articles[0];
              const hl = getStoryHeadline(s, ui);
              return (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 0',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  <button
                    type="button"
                    className="zf-btn-reset"
                    style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}
                    onClick={() => {
                      onClose();
                      onSelectStory(s);
                    }}
                  >
                    <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                      {getDisplaySourceName(art, ui)} · {relativeTime(art.publishedAt, ui)}
                    </span>
                    <span
                      className={hl.lang === 'am' ? 'zf-headline-am' : 'zf-serif'}
                      style={{ fontSize: hl.lang === 'am' ? 14 : 16.5, fontWeight: 600, color: 'var(--ink)' }}
                    >
                      {hl.text}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="zf-tap-44"
                    aria-label="Remove saved story"
                    style={{ color: 'var(--signal)' }}
                    onClick={() => onRemove(s.id)}
                  >
                    <IconBookmark size={19} filled />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
