'use client';

import { useMemo, useState } from 'react';
import {
  extractRealFigure,
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryOutletCount,
  getTopicLabel,
  getTopicTone,
  splitHeadlineHighlight,
} from '@/lib/figma-helpers';
import { relativeTime } from '@/lib/format';
import type { FeedResponse, Lang, Story } from '@/lib/sources';
import { filterStories, type LangFilter, type TopicFilter } from '@/lib/story-helpers';
import { triggerHaptic } from '@/lib/telegram';
import { OutletMark } from './OutletMark';

interface HeadlinesViewProps {
  ui: Lang;
  feed: FeedResponse | null;
  topicFilter: TopicFilter;
  langFilter: LangFilter;
  savedIds: ReadonlySet<string>;
  onChangeTopic: (next: TopicFilter) => void;
  onChangeLangFilter: (next: LangFilter) => void;
  onOpenSearch: () => void;
  onOpenStory: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
  onOpenShare: (story: Story) => void;
}

const SECTIONS: ReadonlyArray<{ id: TopicFilter; en: string; am: string }> = [
  { id: 'all', en: 'Latest', am: 'የቅርብ' },
  { id: 'markets', en: 'Markets & FX', am: 'ገበያ እና ምንዛሬ' },
  { id: 'business', en: 'Business', am: 'ቢዝነስ' },
  { id: 'politics', en: 'Politics', am: 'ፖለቲካ' },
  { id: 'society', en: 'Society', am: 'ማህበረሰብ' },
  { id: 'official', en: 'NBE Directives', am: 'ይፋዊ መመሪያ' },
];

export function HeadlinesView({
  ui,
  feed,
  topicFilter,
  langFilter,
  savedIds,
  onChangeTopic,
  onChangeLangFilter,
  onOpenSearch,
  onOpenStory,
  onToggleSave,
  onOpenShare,
}: HeadlinesViewProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const stories = useMemo(
    () =>
      feed ? filterStories(feed.stories, langFilter, topicFilter, '', 'all', savedIds) : [],
    [feed, langFilter, savedIds, topicFilter],
  );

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
      {/* App Bar */}
      <header className="zf-appbar" style={{ minHeight: 71 }}>
        <h1 className="zf-page-title" lang={ui}>
          {ui === 'am' ? 'ዋና ዜና' : 'Headlines'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>
        <button
          type="button"
          className="zf-tap-44"
          aria-label={ui === 'am' ? 'ዜና ይፈልጉ' : 'Search stories'}
          onClick={() => {
            triggerHaptic('light');
            onOpenSearch();
          }}
        >
          <img
            src="/figma/search.svg"
            alt=""
            width={24}
            height={24}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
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
                  onChangeTopic(sec.id);
                }}
              >
                {ui === 'am' ? sec.am : sec.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Deduplication Count + Language Filter */}
      <div className="zf-dedup-bar" style={{ position: 'relative' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <img
            src="/figma/layers-mute.svg"
            alt=""
            width={16}
            height={16}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--mute)' }}>
            {feed
              ? ui === 'am'
                ? `${feed.articles.length} ዘገባዎች → ${stories.length} ዜናዎች`
                : `${feed.articles.length} reports → ${stories.length} stories`
              : '—'}
          </span>
        </div>

        <button
          type="button"
          className="zf-lang-filter-btn"
          aria-expanded={langMenuOpen}
          onClick={() => {
            triggerHaptic('select');
            setLangMenuOpen((v) => !v);
          }}
        >
          <img
            src="/figma/language.svg"
            alt=""
            width={17}
            height={17}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
          <span>{currentLangLabel}</span>
          <img
            src="/figma/chevron-down-sm.svg"
            alt=""
            width={15}
            height={15}
            className="zf-icon-adapt"
            style={{ display: 'block' }}
          />
        </button>

        {langMenuOpen && (
          <div
            role="menu"
            style={{
              position: 'absolute',
              right: 18,
              top: 46,
              zIndex: 25,
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--line)',
              borderRadius: 14,
              padding: 6,
              minWidth: 160,
              boxShadow: 'var(--dock-shadow)',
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
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Empty Filter State */}
      {stories.length === 0 && (
        <div className="zf-edition-end" style={{ marginTop: 18 }}>
          <h3 className="zf-edition-end-title" lang={ui}>
            {ui === 'am' ? 'በዚህ ማጣሪያ ዜና የለም' : 'No stories match these filters'}
          </h3>
          <p className="zf-edition-end-body" lang={ui}>
            {ui === 'am'
              ? 'ሌላ ርዕስ ይምረጡ ወይም ማጣሪያውን ያጽዱ።'
              : 'Try another section or switch back to all languages.'}
          </p>
          <button
            type="button"
            className="zf-dark-btn"
            style={{ marginTop: 8 }}
            onClick={() => {
              onChangeTopic('all');
              onChangeLangFilter('all');
            }}
          >
            {ui === 'am' ? 'ማጣሪያ አጽዳ' : 'Reset filters'}
          </button>
        </div>
      )}

      {/* Stories Feed — every 3rd card styled as Figma peach feature */}
      {stories.map((story, idx) => {
        const art = story.articles[0];
        const hl = getStoryHeadline(story, ui);
        const outletCount = getStoryOutletCount(story);
        const fig = extractRealFigure(story);
        const isSaved = savedIds.has(story.id);
        const isFeature = idx === 2 || (idx > 2 && (idx - 2) % 6 === 0);
        const tone = getTopicTone(story.topic, story.articles.some((a) => a.isOfficial));
        const st = getOutletStyle(art.sourceId, art.sourceName);
        const parts = hl.lang === 'en' ? splitHeadlineHighlight(hl.text) : null;

        if (isFeature) {
          return (
            <div key={story.id} className="zf-feature-wrap">
              <article className="zf-feature-card">
                <button
                  type="button"
                  className="zf-feature-top"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenStory(story);
                  }}
                >
                  <div className="zf-feature-left">
                    <div className="zf-story-meta" style={{ marginBottom: 0 }}>
                      <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={21} />
                      <span className="zf-story-src">{getDisplaySourceName(art, ui)}</span>
                      <span className="zf-story-time" suppressHydrationWarning>
                        · {relativeTime(art.publishedAt, ui)}
                      </span>
                    </div>
                    <h4
                      className={`zf-feature-title${hl.lang === 'am' ? ' zf-headline-am' : ''}`}
                      lang={hl.lang}
                    >
                      {parts && parts.highlight ? (
                        <>
                          {parts.before}
                          <em>{parts.highlight}</em>
                          {parts.after}
                        </>
                      ) : (
                        hl.text
                      )}
                    </h4>
                  </div>

                  <div
                    className="zf-feature-panel"
                    style={{ background: tone.bg }}
                    aria-hidden="true"
                  >
                    <span className="zf-story-tile-tag">{getTopicLabel(story.topic, ui)}</span>
                    <span className="zf-story-tile-letter" style={{ fontSize: 32 }}>
                      {st.letter}
                    </span>
                  </div>
                </button>

                <div className="zf-feature-actions">
                  <div className="zf-story-info">
                    <button
                      type="button"
                      className="zf-story-sources-btn is-peach"
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenStory(story);
                      }}
                    >
                      <img
                        src="/figma/layers-link.svg"
                        alt=""
                        width={16}
                        height={16}
                        style={{ display: 'block' }}
                      />
                      <span>
                        {ui === 'am'
                          ? `${outletCount} ምንጮች`
                          : `${outletCount} ${outletCount === 1 ? 'source' : 'sources'}`}
                      </span>
                    </button>
                    {fig && (
                      <>
                        <span className="zf-pulse-sep" aria-hidden="true" />
                        <span className="zf-fig-badge">
                          <span className="zf-fig-val" style={{ color: 'var(--ink)' }}>
                            {fig.value}
                          </span>
                          <span className="zf-fig-lbl">{fig.label}</span>
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className="zf-tap-44"
                    aria-label={isSaved ? 'Remove bookmark' : 'Bookmark story'}
                    aria-pressed={isSaved}
                    onClick={() => {
                      triggerHaptic('medium');
                      onToggleSave(story.id);
                    }}
                  >
                    <img
                      src={
                        isSaved
                          ? '/figma/bookmark-saved-light.svg'
                          : '/figma/bookmark-unsaved.svg'
                      }
                      alt=""
                      width={22}
                      height={22}
                      className="zf-icon-adapt"
                      style={{ display: 'block' }}
                    />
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
                    <img
                      src="/figma/telegram-dark.svg"
                      alt=""
                      width={22}
                      height={22}
                      className="zf-icon-adapt"
                      style={{ display: 'block' }}
                    />
                  </button>
                </div>
              </article>
            </div>
          );
        }

        return (
          <article key={story.id} className="zf-story-row">
            <div className="zf-story-row-inner">
              <button
                type="button"
                className="zf-story-top"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(story);
                }}
              >
                <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                  <div className="zf-story-meta">
                    <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={21} />
                    <span className="zf-story-src">{getDisplaySourceName(art, ui)}</span>
                    <span className="zf-story-time" suppressHydrationWarning>
                      · {relativeTime(art.publishedAt, ui)}
                    </span>
                  </div>
                  <h4
                    className={`zf-story-title${hl.lang === 'am' ? ' zf-headline-am' : ''}`}
                    lang={hl.lang}
                  >
                    {hl.text}
                  </h4>
                </div>

                <div
                  className="zf-story-tile"
                  style={{ background: tone.bg }}
                  aria-hidden="true"
                >
                  <span className="zf-story-tile-tag">
                    {story.regulators?.[0] || getTopicLabel(story.topic, 'en').slice(0, 8)}
                  </span>
                  <span className="zf-story-tile-letter">{st.letter}</span>
                </div>
              </button>

              <div className="zf-story-actions">
                <div className="zf-story-info">
                  <button
                    type="button"
                    className="zf-story-sources-btn"
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenStory(story);
                    }}
                  >
                    <img
                      src="/figma/layers-green.svg"
                      alt=""
                      width={16}
                      height={16}
                      style={{ display: 'block' }}
                    />
                    <span>
                      {ui === 'am'
                        ? `${outletCount} ምንጮች`
                        : `${outletCount} ${outletCount === 1 ? 'source' : 'sources'}`}
                    </span>
                  </button>
                  {fig && (
                    <>
                      <span className="zf-pulse-sep" aria-hidden="true" />
                      <span className="zf-fig-badge">
                        <span className="zf-fig-val">{fig.value}</span>
                        <span className="zf-fig-lbl">{fig.label}</span>
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  className="zf-tap-44"
                  aria-label={isSaved ? 'Remove bookmark' : 'Bookmark story'}
                  aria-pressed={isSaved}
                  onClick={() => {
                    triggerHaptic('medium');
                    onToggleSave(story.id);
                  }}
                >
                  <img
                    src={
                      isSaved
                        ? '/figma/bookmark-saved-light.svg'
                        : '/figma/bookmark-unsaved.svg'
                    }
                    alt=""
                    width={22}
                    height={22}
                    className="zf-icon-adapt"
                    style={{ display: 'block' }}
                  />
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
                  <img
                    src="/figma/telegram-dark.svg"
                    alt=""
                    width={22}
                    height={22}
                    className="zf-icon-adapt"
                    style={{ display: 'block' }}
                  />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
