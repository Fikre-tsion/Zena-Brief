'use client';

import { useMemo, useState } from 'react';
import {
  extractLiveFxRate,
  extractRealFigure,
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryImageUrl,
  getStoryOutletCount,
  getTopicLabel,
  getTopicTone,
} from '@/lib/figma-helpers';
import { relativeTime } from '@/lib/format';
import type { FeedResponse, Lang, Regulator, Story } from '@/lib/sources';
import { filterStories, type LangFilter, type TopicFilter } from '@/lib/story-helpers';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconBookmark,
  IconCheck,
  IconChevronDown,
  IconLayers,
  IconSearch,
  IconShare,
} from './ModernIcons';
import { OutletMark } from './OutletMark';
import { StoryImage } from './StoryImage';
import { UpgradePill } from './UpgradePill';

interface HeadlinesViewProps {
  ui: Lang;
  feed: FeedResponse | null;
  topicFilter: TopicFilter;
  langFilter: LangFilter;
  savedIds: ReadonlySet<string>;
  translating?: boolean;
  resolveHeadline?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  onChangeUi?: (next: Lang) => void;
  onChangeTopic: (next: TopicFilter) => void;
  onChangeLangFilter: (next: LangFilter) => void;
  onOpenSearch: () => void;
  onOpenStory: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
  onOpenShare: (story: Story) => void;
  proPreview?: boolean;
  onOpenPlans?: () => void;
}

const SECTIONS: ReadonlyArray<{ id: TopicFilter; en: string; am: string }> = [
  { id: 'all', en: 'Latest', am: 'የቅርብ' },
  { id: 'markets', en: 'Markets & FX', am: 'ገበያ እና ምንዛሬ' },
  { id: 'business', en: 'Business', am: 'ቢዝነስ' },
  { id: 'politics', en: 'Politics', am: 'ፖለቲካ' },
  { id: 'society', en: 'Society', am: 'ማህበረሰብ' },
  { id: 'official', en: 'NBE Directives', am: 'ይፋዊ መመሪያ' },
];

const REGULATOR_CHIPS: ReadonlyArray<{ id: Regulator; sourceId: string; en: string; am: string }> = [
  { id: 'NBE', sourceId: 'nbe', en: 'NBE', am: 'NBE' },
  { id: 'ECMA', sourceId: 'ecma', en: 'ECMA', am: 'ECMA' },
  { id: 'ESX', sourceId: 'esx', en: 'ESX', am: 'ESX' },
];

function storyMatchesRegulator(story: Story, reg: Regulator): boolean {
  if (story.regulators?.includes(reg)) return true;
  const lower = reg.toLowerCase();
  return story.articles.some((a) => a.regulator === reg || a.sourceId === lower);
}

export function HeadlinesView({
  ui,
  feed,
  topicFilter,
  langFilter,
  savedIds,
  translating = false,
  resolveHeadline,
  onChangeUi,
  onChangeTopic,
  onChangeLangFilter,
  onOpenSearch,
  onOpenStory,
  onToggleSave,
  onOpenShare,
  proPreview = false,
  onOpenPlans,
}: HeadlinesViewProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [regulatorFilter, setRegulatorFilter] = useState<Regulator | null>(null);

  const allStories = useMemo(() => feed?.stories ?? [], [feed]);

  const regulatorCounts = useMemo(
    () =>
      REGULATOR_CHIPS.map((chip) => ({
        ...chip,
        count: allStories.filter((s) => storyMatchesRegulator(s, chip.id)).length,
      })),
    [allStories],
  );

  const liveFx = useMemo(() => extractLiveFxRate(allStories), [allStories]);
  const hasAnyRegStories = regulatorCounts.some((c) => c.count > 0);

  const stories = useMemo(() => {
    if (!feed) return [];
    const base = filterStories(feed.stories, langFilter, topicFilter, '', 'all', savedIds);
    return regulatorFilter ? base.filter((s) => storyMatchesRegulator(s, regulatorFilter)) : base;
  }, [feed, langFilter, regulatorFilter, savedIds, topicFilter]);

  const currentLangLabel =
    langFilter === 'en'
      ? 'English'
      : langFilter === 'am'
        ? 'አማርኛ'
        : ui === 'am'
          ? 'ሁሉም ቋንቋ'
          : 'All languages';

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Editorial App Bar */}
      <header className="zf-appbar zf-appbar--dense" style={{ minHeight: 64 }}>
        <h1 className="zf-page-title-serif" lang={ui}>
          {ui === 'am' ? 'ዋና ዜና' : 'Headlines'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>
        {onOpenPlans && (
          <UpgradePill
            ui={ui}
            proPreview={proPreview}
            variant="compact"
            onClick={onOpenPlans}
          />
        )}
        {onChangeUi && (
          <div className="zf-lang-pill" role="group" aria-label="Language">
            <button
              type="button"
              className={`zf-lang-seg${ui === 'en' ? ' is-active' : ''}`}
              aria-pressed={ui === 'en'}
              onClick={() => {
                triggerHaptic('select');
                onChangeUi('en');
              }}
            >
              EN
            </button>
            <button
              type="button"
              className={`zf-lang-seg${ui === 'am' ? ' is-active' : ''}`}
              aria-pressed={ui === 'am'}
              onClick={() => {
                triggerHaptic('select');
                onChangeUi('am');
              }}
              style={{ fontFamily: 'var(--font-ethiopic), sans-serif', fontSize: 13 }}
            >
              አማ
            </button>
          </div>
        )}
        <button
          type="button"
          className="zf-tap-44"
          aria-label={ui === 'am' ? 'ዜና ይፈልጉ' : 'Search stories'}
          onClick={() => {
            triggerHaptic('light');
            onOpenSearch();
          }}
        >
          <IconSearch size={19} />
        </button>
      </header>

      {/* Scrollable Underline Section Tabs */}
      <div className="zf-section-tabs-wrap">
        <div className="zf-section-tabs" role="tablist" aria-label="Sections">
          {SECTIONS.map((sec) => {
            const active = topicFilter === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`zf-section-tab${active ? ' is-active' : ''}`}
                onClick={() => {
                  triggerHaptic('select');
                  setRegulatorFilter(null);
                  onChangeTopic(sec.id);
                }}
              >
                {ui === 'am' ? sec.am : sec.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Official Watch Rail (NBE / ECMA / ESX + live cited FX only when reported) */}
      {(hasAnyRegStories || liveFx) && (
        <div
          className="zf-reg-strip"
          role="group"
          aria-label={ui === 'am' ? 'ይፋዊ ተቆጣጣሪ ክትትል' : 'Official regulator watch'}
        >
          {regulatorCounts
            .filter((chip) => chip.count > 0 || regulatorFilter === chip.id)
            .map((chip) => {
              const active = regulatorFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  className={`zf-reg-pill${active ? ' is-active' : ''}`}
                  onClick={() => {
                    triggerHaptic('select');
                    const next = active ? null : chip.id;
                    setRegulatorFilter(next);
                    if (next && topicFilter !== 'all' && topicFilter !== 'official') {
                      onChangeTopic('all');
                    }
                  }}
                >
                  <OutletMark sourceId={chip.sourceId} sourceName={chip.en} size={15} />
                  <span>{ui === 'am' ? chip.am : chip.en}</span>
                  <span className="zf-reg-count">{chip.count}</span>
                </button>
              );
            })}
          {liveFx && (
            <button
              type="button"
              className="zf-reg-pill is-fx"
              title={liveFx.story.articles[0]?.title}
              onClick={() => {
                triggerHaptic('light');
                onOpenStory(liveFx.story);
              }}
            >
              <span>FX</span>
              <span className="zf-reg-count">{liveFx.rate}</span>
            </button>
          )}
        </div>
      )}

      {/* Dedup Summary + Language Dropdown */}
      <div className="zf-dedup-bar" style={{ position: 'relative' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mute)' }}>
          <IconLayers size={13} />
          <span style={{ fontSize: 12, fontWeight: 500 }}>
            {feed
              ? ui === 'am'
                ? `${feed.articles.length} ዘገባዎች · ${stories.length} ዜናዎች`
                : `${feed.articles.length} reports · ${stories.length} stories`
              : '—'}
          </span>
          {translating && (
            <span className="zf-translate-status">
              {ui === 'am' ? 'በመተርጎም ላይ…' : 'Translating…'}
            </span>
          )}
        </div>

        <button
          type="button"
          className="zf-btn-reset"
          aria-expanded={langMenuOpen}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            minHeight: 40,
            fontSize: 12.5,
            fontWeight: 600,
            color: 'var(--ink)',
          }}
          onClick={() => {
            triggerHaptic('select');
            setLangMenuOpen((v) => !v);
          }}
        >
          <span>{currentLangLabel}</span>
          <IconChevronDown size={14} />
        </button>

        {langMenuOpen && (
          <div
            role="menu"
            style={{
              position: 'absolute',
              right: 18,
              top: 44,
              zIndex: 25,
              backgroundColor: 'var(--card)',
              border: '1px solid var(--line)',
              borderRadius: 14,
              padding: 6,
              minWidth: 162,
              boxShadow: '0 12px 28px rgba(23, 20, 15, 0.14)',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            {(
              [
                { id: 'all', label: ui === 'am' ? 'ሁሉም ቋንቋ' : 'All languages' },
                { id: 'en', label: 'English' },
                { id: 'am', label: 'አማርኛ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={langFilter === opt.id}
                onClick={() => {
                  triggerHaptic('select');
                  onChangeLangFilter(opt.id);
                  setLangMenuOpen(false);
                }}
                style={{
                  minHeight: 40,
                  borderRadius: 10,
                  border: 'none',
                  backgroundColor: langFilter === opt.id ? 'var(--wash)' : 'transparent',
                  color: langFilter === opt.id ? 'var(--link)' : 'var(--ink)',
                  fontWeight: langFilter === opt.id ? 700 : 500,
                  fontSize: 13.5,
                  textAlign: 'left',
                  padding: '0 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>{opt.label}</span>
                {langFilter === opt.id && <IconCheck size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Empty Filter State */}
      {stories.length === 0 && (
        <div className="zf-edition-end" style={{ marginTop: 18 }}>
          <h3 className="zf-serif" style={{ margin: 0, fontSize: 21, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
            {ui === 'am' ? 'በዚህ ማጣሪያ ዜና የለም' : 'No stories match these filters'}
          </h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--body)' }} lang={ui}>
            {ui === 'am'
              ? 'ሌላ ርዕስ ይምረጡ ወይም ማጣሪያውን ያጽዱ።'
              : 'Try another section or switch back to all languages.'}
          </p>
          <button
            type="button"
            className="zf-dark-btn"
            style={{ marginTop: 8 }}
            onClick={() => {
              setRegulatorFilter(null);
              onChangeTopic('all');
              onChangeLangFilter('all');
            }}
          >
            {ui === 'am' ? 'ማጣሪያ አጽዳ' : 'Reset filters'}
          </button>
        </div>
      )}

      {/* Clean Unified Editorial Rows (Figma v2) */}
      {stories.map((story, idx) => {
        const art = story.articles[0];
        const hl = resolveHeadline
          ? resolveHeadline(story)
          : { ...getStoryHeadline(story, ui), translated: false };
        const outletCount = getStoryOutletCount(story);
        const fig = extractRealFigure(story);
        const isSaved = savedIds.has(story.id);
        const tone = getTopicTone(story.topic, story.articles.some((a) => a.isOfficial));
        const st = getOutletStyle(art.sourceId, art.sourceName);
        const rowImg = getStoryImageUrl(story);

        return (
          <article
            key={story.id}
            className="zf-row-v2 zf-stagger"
            style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
          >
            <div className="zf-row-v2-inner">
              <button
                type="button"
                className="zf-row-v2-top"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(story);
                }}
              >
                <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={20} />
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                      {getDisplaySourceName(art, ui)}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--mute)' }} suppressHydrationWarning>
                      · {relativeTime(art.publishedAt, ui)}
                    </span>
                    {hl.translated && (
                      <span className="zf-translated-pill">
                        {ui === 'am' ? 'ተተርጉሟል' : 'Translated'}
                      </span>
                    )}
                  </div>

                  <h4
                    className={`zf-row-v2-title${hl.lang === 'am' ? ' zf-headline-am' : ''}`}
                    lang={hl.lang}
                    style={hl.lang === 'am' ? { fontSize: 16.5 } : undefined}
                  >
                    {hl.text}
                  </h4>
                </div>

                <div className="zf-row-thumb" style={{ background: tone.bg }} aria-hidden="true">
                  <StoryImage
                    src={rowImg}
                    alt=""
                    style={{ objectPosition: 'center 25%' }}
                    fallback={
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          color: '#ffffff',
                        }}
                      >
                        <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.6px', opacity: 0.78 }}>
                          {story.regulators?.[0] || getTopicLabel(story.topic, 'en').slice(0, 8)}
                        </span>
                        <span className="zf-serif" style={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}>
                          {st.letter}
                        </span>
                      </div>
                    }
                  />
                </div>
              </button>

              <div className="zf-row-v2-actions">
                <button
                  type="button"
                  className="zf-meta-chip"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenStory(story);
                  }}
                >
                  <IconLayers size={13} />
                  <span>
                    {ui === 'am'
                      ? `${outletCount} ${outletCount === 1 ? 'ምንጭ' : 'ምንጮች'}`
                      : `${outletCount} ${outletCount === 1 ? 'source' : 'sources'}`}
                  </span>
                </button>

                {fig && (
                  <>
                    <span className="zf-meta-sep" aria-hidden="true" />
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--link)' }}>
                      {fig.value} {fig.label}
                    </span>
                  </>
                )}

                {story.regulators?.[0] && !fig && (
                  <>
                    <span className="zf-meta-sep" aria-hidden="true" />
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--green-ink)' }}>
                      {story.regulators[0]}
                    </span>
                  </>
                )}

                <span style={{ flex: '1 1 auto' }} />

                <button
                  type="button"
                  className={`zf-tap-44${isSaved ? ' zf-pop' : ''}`}
                  key={`hl-bm-${story.id}-${isSaved}`}
                  aria-label={isSaved ? 'Remove bookmark' : 'Bookmark story'}
                  aria-pressed={isSaved}
                  style={{ color: isSaved ? 'var(--signal)' : 'var(--ink)' }}
                  onClick={() => {
                    triggerHaptic('medium');
                    onToggleSave(story.id);
                  }}
                >
                  <IconBookmark size={17} filled={isSaved} />
                </button>

                <button
                  type="button"
                  className="zf-tap-44"
                  aria-label="Share on Telegram"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenShare(story);
                  }}
                >
                  <IconShare size={16} />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
