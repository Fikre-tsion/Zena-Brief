'use client';

import { useMemo, useState } from 'react';
import {
  extractLiveFxRate,
  extractRealFigure,
  formatDualBriefingHeader,
  formatShortDate,
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryLeadSnippet,
  getStoryOutletCount,
  getTopicLabel,
  getTopicTone,
  splitHeadlineHighlight,
} from '@/lib/figma-helpers';
import { relativeTime } from '@/lib/format';
import type { FeedResponse, Lang, Story } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { OutletMark, OutletStack } from './OutletMark';

interface ForYouViewProps {
  ui: Lang;
  feed: FeedResponse | null;
  loading: boolean;
  hardError: boolean;
  savedIds: ReadonlySet<string>;
  readIds: ReadonlySet<string>;
  onChangeUi: (next: Lang) => void;
  onOpenSearch: () => void;
  onOpenHealth: () => void;
  onOpenDailyFive: () => void;
  onOpenStory: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
  onOpenShare: (story: Story) => void;
  onGoHeadlines: (filterOfficial?: boolean) => void;
  onRetry: () => void;
}

export function ForYouView({
  ui,
  feed,
  loading,
  hardError,
  savedIds,
  readIds,
  onChangeUi,
  onOpenSearch,
  onOpenHealth,
  onOpenDailyFive,
  onOpenStory,
  onToggleSave,
  onOpenShare,
  onGoHeadlines,
  onRetry,
}: ForYouViewProps) {
  const [moreExpanded, setMoreExpanded] = useState(false);

  const stories = feed?.stories ?? [];
  const topFive = useMemo(() => stories.slice(0, 5), [stories]);
  const lead = topFive[0] ?? null;
  const rest = topFive.slice(1);
  const readCount = topFive.filter((s) => readIds.has(s.id)).length;
  const liveFx = useMemo(() => extractLiveFxRate(stories), [stories]);
  const officialCount = useMemo(
    () =>
      stories.filter(
        (s) => s.articles.some((a) => a.isOfficial) || (s.regulators?.length ?? 0) > 0,
      ).length,
    [stories],
  );
  const directiveStory = useMemo(
    () =>
      stories.find(
        (s) =>
          s.id !== lead?.id &&
          (s.articles.some((a) => a.isOfficial) || (s.regulators?.length ?? 0) > 0),
      ) ?? null,
    [lead?.id, stories],
  );

  const dualDate = useMemo(() => formatDualBriefingHeader(ui), [ui]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* App bar */}
      <header className="zf-appbar">
        <img
          src="/figma/solar-disc.svg"
          alt="Zena Brief"
          width={32}
          height={32}
          style={{ display: 'block', flexShrink: 0 }}
        />
        <h1 className="zf-appbar-title" lang={ui}>
          {ui === 'am' ? 'ዜና ብሪፍ' : 'Zena Brief'}
        </h1>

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
            style={{ fontFamily: 'var(--font-ethiopic), sans-serif', fontSize: 13.5 }}
          >
            አማ
          </button>
        </div>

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

      {/* Pulse / Live Health Strip — strictly real live data, zero fake FX/OMO rates */}
      <div className="zf-pulse-bar">
        {liveFx ? (
          <button
            type="button"
            className="zf-pulse-item"
            onClick={() => {
              triggerHaptic('light');
              onOpenStory(liveFx.story);
            }}
          >
            <img src="/figma/pulse.svg" alt="" width={18} height={18} style={{ display: 'block' }} />
            <span className="zf-pulse-key">USD/ETB</span>
            <span className="zf-pulse-val">{liveFx.rate}</span>
          </button>
        ) : (
          <button
            type="button"
            className="zf-pulse-item"
            onClick={() => {
              triggerHaptic('light');
              onGoHeadlines(true);
            }}
          >
            <img src="/figma/pulse.svg" alt="" width={18} height={18} style={{ display: 'block' }} />
            <span className="zf-pulse-key">{ui === 'am' ? 'ይፋዊ' : 'OFFICIAL'}</span>
            <span className="zf-pulse-val">{officialCount}</span>
          </button>
        )}

        <span className="zf-pulse-sep" aria-hidden="true" />

        <button
          type="button"
          className="zf-pulse-item"
          onClick={() => {
            triggerHaptic('light');
            onOpenDailyFive();
          }}
        >
          <span className="zf-pulse-key">{ui === 'am' ? 'ታሪኮች' : 'STORIES'}</span>
          <span className="zf-pulse-val">
            {feed ? `${feed.articles.length}→${feed.stories.length}` : '—'}
          </span>
        </button>

        <span className="zf-pulse-sep" aria-hidden="true" />

        <button
          type="button"
          className="zf-health-chip"
          aria-label={ui === 'am' ? 'የምንጮች ሁኔታ' : 'Source health'}
          onClick={() => {
            triggerHaptic('light');
            onOpenHealth();
          }}
        >
          <span className="zf-live-halo" aria-hidden="true">
            <span className="zf-live-dot" />
          </span>
          <span className="zf-health-text">
            {feed ? `${feed.health.live}/${feed.health.total}` : '—/—'}
          </span>
          <img
            src="/figma/chevron-right-green.svg"
            alt=""
            width={12}
            height={12}
            style={{ display: 'block' }}
          />
        </button>
      </div>

      {/* Briefing Date & 5-Segment Progress */}
      <div className="zf-briefing-header">
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          <h2 className="zf-briefing-title" lang={ui}>
            {ui === 'am' ? 'የዛሬ ዜና' : 'Your Briefing'}
          </h2>
          <div className="zf-dual-date">
            <span suppressHydrationWarning>{dualDate.greg}</span>
            <span aria-hidden="true">·</span>
            <span className="zf-dual-date-eth" suppressHydrationWarning>
              {dualDate.eth}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="zf-progress-btn"
          onClick={() => {
            triggerHaptic('light');
            onOpenDailyFive();
          }}
          aria-label={ui === 'am' ? 'የዕለቱ አምስት ዜናዎች' : 'Open your daily five'}
        >
          <span className="zf-progress-bars" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((idx) => {
              const s = topFive[idx];
              const isRead = s ? readIds.has(s.id) : false;
              return <span key={idx} className={`zf-progress-seg${isRead ? ' is-read' : ''}`} />;
            })}
          </span>
          <span className="zf-progress-label" lang={ui}>
            {ui === 'am' ? `ዋና 5 · ${readCount}/5` : `Top 5 · ${readCount}/5 read`}
            <img
              src="/figma/chevron-down-sm.svg"
              alt=""
              width={14}
              height={14}
              className="zf-icon-adapt"
              style={{ display: 'block' }}
            />
          </span>
        </button>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="zf-section-px" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="zf-skeleton-card" style={{ height: 290, borderRadius: 22 }} />
          <div className="zf-skeleton-card" style={{ height: 84 }} />
          <div className="zf-skeleton-card" style={{ height: 112 }} />
          <div className="zf-skeleton-card" style={{ height: 112 }} />
        </div>
      )}

      {/* Error State */}
      {!loading && hardError && (
        <div className="zf-edition-end" style={{ marginTop: 12 }}>
          <h3 className="zf-edition-end-title" lang={ui}>
            {ui === 'am' ? 'ዜናውን ማግኘት አልተቻለም' : 'Could not reach the news desk'}
          </h3>
          <p className="zf-edition-end-body" lang={ui}>
            {ui === 'am'
              ? 'ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።'
              : 'Check your connection and retry to pull the latest Ethiopian feeds.'}
          </p>
          <button
            type="button"
            className="zf-primary-btn"
            style={{ marginTop: 8 }}
            onClick={onRetry}
          >
            {ui === 'am' ? 'እንደገና ሞክር' : 'Retry'}
          </button>
        </div>
      )}

      {/* 01 · The Lead Card */}
      {!loading && !hardError && lead && (() => {
        const leadArt = lead.articles[0];
        const headline = getStoryHeadline(lead, ui);
        const parts = headline.lang === 'en' ? splitHeadlineHighlight(headline.text) : null;
        const outletCount = getStoryOutletCount(lead);
        const isOfficial = lead.articles.some((a) => a.isOfficial);
        const tone = getTopicTone(lead.topic, isOfficial);
        const isSaved = savedIds.has(lead.id);
        const summaryEn = lead.summary?.en || (leadArt?.lang === 'en' ? leadArt.snippet : '');
        const summaryAm = lead.summary?.am || (leadArt?.lang === 'am' ? leadArt.snippet : '');
        const extraReports = lead.articles.slice(1);

        return (
          <>
            <div className="zf-section-px">
              <article className="zf-lead-card">
                <div className="zf-lead-backdrop" style={{ background: tone.bg }} aria-hidden="true">
                  <div className="zf-lead-glow" style={{ backgroundColor: tone.accent }} />
                  <div className="zf-lead-pattern" />
                  <div className="zf-lead-fade" />
                </div>

                <div className="zf-lead-content">
                  <button
                    type="button"
                    className="zf-btn-reset"
                    style={{ textAlign: 'left', width: '100%' }}
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenStory(lead);
                    }}
                  >
                    <span className="zf-desk-pill">
                      <span className="zf-desk-dot" />
                      <span>{getTopicLabel(lead.topic, ui)}</span>
                    </span>

                    <div className="zf-lead-pub-row">
                      <OutletMark
                        sourceId={leadArt.sourceId}
                        sourceName={leadArt.sourceName}
                        size={21}
                      />
                      <span style={{ fontSize: 12, fontWeight: 600, color: '#ffffff' }}>
                        {getDisplaySourceName(leadArt, ui)}
                      </span>
                      {isOfficial && (
                        <span className="zf-official-pill">
                          {ui === 'am' ? 'ይፋዊ' : 'Official'}
                        </span>
                      )}
                      <span style={{ color: '#d3d3cd', fontSize: 12 }}>·</span>
                      <span style={{ color: '#d3d3cd', fontSize: 12 }} suppressHydrationWarning>
                        {relativeTime(leadArt.publishedAt, ui)}
                      </span>
                    </div>

                    <h3
                      className={`zf-lead-headline${headline.lang === 'am' ? ' zf-headline-am' : ''}`}
                      lang={headline.lang}
                    >
                      {parts && parts.highlight ? (
                        <>
                          {parts.before}
                          <em>{parts.highlight}</em>
                          {parts.after}
                        </>
                      ) : (
                        headline.text
                      )}
                    </h3>
                  </button>

                  <div className="zf-lead-rule" aria-hidden="true" />

                  <div className="zf-lead-actions">
                    <button
                      type="button"
                      className="zf-lead-coverage-btn"
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenStory(lead);
                      }}
                    >
                      <OutletStack articles={lead.articles} size={25} borderColor="#171714" />
                      <span lang={ui}>
                        {ui === 'am'
                          ? `ሙሉ ዘገባ · ${outletCount}`
                          : `Full Coverage · ${outletCount}`}
                      </span>
                      <img
                        src="/figma/arrow-right-signal.svg"
                        alt=""
                        width={17}
                        height={17}
                        style={{ display: 'block', flexShrink: 0 }}
                      />
                    </button>

                    <button
                      type="button"
                      className="zf-tap-44"
                      aria-label={isSaved ? 'Remove bookmark' : 'Bookmark story'}
                      aria-pressed={isSaved}
                      onClick={() => {
                        triggerHaptic('medium');
                        onToggleSave(lead.id);
                      }}
                    >
                      <img
                        src={
                          isSaved
                            ? '/figma/bookmark-saved-dark.svg'
                            : '/figma/bookmark-unsaved.svg'
                        }
                        alt=""
                        width={22}
                        height={22}
                        style={{
                          display: 'block',
                          filter: isSaved ? 'none' : 'brightness(0) invert(1)',
                        }}
                      />
                    </button>

                    <button
                      type="button"
                      className="zf-tap-44"
                      aria-label="Share on Telegram"
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenShare(lead);
                      }}
                    >
                      <img
                        src="/figma/telegram-light.svg"
                        alt=""
                        width={22}
                        height={22}
                        style={{ display: 'block' }}
                      />
                    </button>
                  </div>
                </div>
              </article>
            </div>

            {/* Bilingual AI Brief context block under lead */}
            <div className="zf-ai-brief">
              <div className="zf-ai-brief-head">
                <img
                  src="/figma/sparkle-link.svg"
                  alt=""
                  width={18}
                  height={18}
                  style={{ display: 'block' }}
                />
                <span className="zf-ai-brief-title" lang={ui}>
                  {ui === 'am' ? 'አጭር ማጠቃለያ' : 'AI Brief'}
                </span>
                {extraReports.length > 0 && (
                  <button
                    type="button"
                    className="zf-ai-expand-btn"
                    aria-expanded={moreExpanded}
                    onClick={() => {
                      triggerHaptic('select');
                      setMoreExpanded((v) => !v);
                    }}
                  >
                    <span>
                      {moreExpanded
                        ? ui === 'am'
                          ? 'ደብቅ'
                          : 'Hide reports'
                        : ui === 'am'
                          ? `${extraReports.length} ተጨማሪ ዘገባ`
                          : `${extraReports.length} more ${extraReports.length === 1 ? 'report' : 'reports'}`}
                    </span>
                    <img
                      src="/figma/chevron-down-link.svg"
                      alt=""
                      width={16}
                      height={16}
                      style={{
                        display: 'block',
                        transform: moreExpanded ? 'rotate(180deg)' : 'none',
                        transition: 'transform 0.16s ease',
                      }}
                    />
                  </button>
                )}
              </div>

              {ui === 'am' ? (
                <>
                  {summaryAm && (
                    <p className="zf-ai-text-am" lang="am" style={{ marginBottom: 4 }}>
                      {summaryAm}
                    </p>
                  )}
                  {summaryEn && (
                    <p className="zf-ai-text-en" lang="en" style={{ fontSize: 13.5, opacity: 0.85 }}>
                      {summaryEn}
                    </p>
                  )}
                </>
              ) : (
                <>
                  {summaryEn && (
                    <p className="zf-ai-text-en" lang="en">
                      {summaryEn}
                    </p>
                  )}
                  {summaryAm && (
                    <p className="zf-ai-text-am" lang="am">
                      {summaryAm}
                    </p>
                  )}
                </>
              )}

              {moreExpanded && extraReports.length > 0 && (
                <div className="zf-related-list">
                  {extraReports.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="zf-related-row"
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenStory(lead);
                      }}
                    >
                      <OutletMark sourceId={a.sourceId} sourceName={a.sourceName} size={20} />
                      <span
                        style={{
                          flex: '1 1 auto',
                          minWidth: 0,
                          fontSize: 13.5,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {getDisplaySourceName(a, ui)}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--mute)' }}>
                        {formatShortDate(a.publishedAt, ui)}
                      </span>
                      <img
                        src="/figma/chevron-right-mute.svg"
                        alt=""
                        width={15}
                        height={15}
                        className="zf-icon-adapt"
                        style={{ display: 'block' }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Official / Regulatory Directive Strip */}
            {directiveStory ? (
              <button
                type="button"
                className="zf-directive-card"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(directiveStory);
                }}
              >
                <span className="zf-directive-tile" aria-hidden="true">
                  {directiveStory.regulators?.[0] || 'NBE'}
                </span>
                <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                  <p className="zf-directive-title" lang={getStoryHeadline(directiveStory, ui).lang}>
                    {getStoryHeadline(directiveStory, ui).text}
                  </p>
                  <p className="zf-directive-sub">
                    {directiveStory.articles[0]?.badge ||
                      (ui === 'am' ? 'ይፋዊ መግለጫ' : 'Official regulator notice')}{' '}
                    · {relativeTime(directiveStory.articles[0]?.publishedAt || '', ui)}
                  </p>
                </span>
                <img
                  src="/figma/chevron-right-gold.svg"
                  alt=""
                  width={18}
                  height={18}
                  style={{ display: 'block', flexShrink: 0 }}
                />
              </button>
            ) : officialCount > 0 ? (
              <button
                type="button"
                className="zf-directive-card"
                onClick={() => {
                  triggerHaptic('light');
                  onGoHeadlines(true);
                }}
              >
                <span className="zf-directive-tile" aria-hidden="true">
                  REG
                </span>
                <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                  <p className="zf-directive-title" lang={ui}>
                    {ui === 'am' ? 'ይፋዊ የNBE / ECMA / ESX ዘገባዎች' : 'Official NBE · ECMA · ESX Watch'}
                  </p>
                  <p className="zf-directive-sub">
                    {ui === 'am'
                      ? `${officialCount} ይፋዊ ዘገባዎች በዋና ዜና`
                      : `${officialCount} official updates in Headlines`}
                  </p>
                </span>
                <img
                  src="/figma/chevron-right-gold.svg"
                  alt=""
                  width={18}
                  height={18}
                  style={{ display: 'block', flexShrink: 0 }}
                />
              </button>
            ) : null}

            {/* Stories 02 — 05 */}
            {rest.length > 0 && (
              <>
                <div className="zf-next-head">
                  <h3 className="zf-next-title" lang={ui}>
                    {ui === 'am' ? 'ቀጣይ ዋና ዜናዎች' : 'Next in your brief'}
                  </h3>
                  <span className="zf-next-range">02 — 0{rest.length + 1}</span>
                </div>

                {rest.map((story, idx) => {
                  const rankNum = `0${idx + 2}`;
                  const art = story.articles[0];
                  const hl = getStoryHeadline(story, ui);
                  const outletCount = getStoryOutletCount(story);
                  const fig = extractRealFigure(story);
                  const isSavedRow = savedIds.has(story.id);
                  const isFeature = idx === 1; // Story 03 warm peach feature card matching Figma!
                  const toneRow = getTopicTone(
                    story.topic,
                    story.articles.some((a) => a.isOfficial),
                  );
                  const st = getOutletStyle(art.sourceId, art.sourceName);
                  const partsRow = hl.lang === 'en' ? splitHeadlineHighlight(hl.text) : null;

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
                                <span className="zf-story-rank">{rankNum}</span>
                                <OutletMark
                                  sourceId={art.sourceId}
                                  sourceName={art.sourceName}
                                  size={21}
                                />
                                <span className="zf-story-src">
                                  {getDisplaySourceName(art, ui)}
                                </span>
                                <span className="zf-story-time" suppressHydrationWarning>
                                  · {relativeTime(art.publishedAt, ui)}
                                </span>
                              </div>
                              <h4
                                className={`zf-feature-title${hl.lang === 'am' ? ' zf-headline-am' : ''}`}
                                lang={hl.lang}
                              >
                                {partsRow && partsRow.highlight ? (
                                  <>
                                    {partsRow.before}
                                    <em>{partsRow.highlight}</em>
                                    {partsRow.after}
                                  </>
                                ) : (
                                  hl.text
                                )}
                              </h4>
                            </div>

                            <div
                              className="zf-feature-panel"
                              style={{ background: toneRow.bg }}
                              aria-hidden="true"
                            >
                              <span className="zf-story-tile-tag">
                                {getTopicLabel(story.topic, ui)}
                              </span>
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
                              aria-label={isSavedRow ? 'Remove bookmark' : 'Bookmark story'}
                              aria-pressed={isSavedRow}
                              onClick={() => {
                                triggerHaptic('medium');
                                onToggleSave(story.id);
                              }}
                            >
                              <img
                                src={
                                  isSavedRow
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
                              <span className="zf-story-rank">{rankNum}</span>
                              <OutletMark
                                sourceId={art.sourceId}
                                sourceName={art.sourceName}
                                size={21}
                              />
                              <span className="zf-story-src">
                                {getDisplaySourceName(art, ui)}
                              </span>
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
                            style={{ background: toneRow.bg }}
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
                            aria-label={isSavedRow ? 'Remove bookmark' : 'Bookmark story'}
                            aria-pressed={isSavedRow}
                            onClick={() => {
                              triggerHaptic('medium');
                              onToggleSave(story.id);
                            }}
                          >
                            <img
                              src={
                                isSavedRow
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
              </>
            )}

            {/* End of Edition Footer */}
            <div className="zf-edition-end">
              <div className="zf-edition-end-head">
                <img
                  src="/figma/solar-disc-sm.svg"
                  alt=""
                  width={24}
                  height={24}
                  style={{ display: 'block' }}
                />
                <h4 className="zf-edition-end-title" lang={ui}>
                  {readCount >= topFive.length && topFive.length > 0
                    ? ui === 'am'
                      ? 'ሁሉንም አንብበዋል።'
                      : 'You’re caught up.'
                    : ui === 'am'
                      ? 'የዛሬው አምስት ይህ ነው።'
                      : 'That’s today’s five.'}
                </h4>
              </div>
              <p className="zf-edition-end-body" lang={ui}>
                {ui === 'am'
                  ? 'የቀሩትን የዕለቱ ዘገባዎች በዋና ዜና ይመልከቱ።'
                  : 'See the rest of the day’s reporting in Headlines.'}
              </p>
              <button
                type="button"
                className="zf-inline-cta"
                onClick={() => {
                  triggerHaptic('light');
                  onGoHeadlines(false);
                }}
              >
                <span>{ui === 'am' ? 'ሁሉንም ዋና ዜናዎች እይ' : 'See all headlines'}</span>
                <img
                  src="/figma/arrow-right-link.svg"
                  alt=""
                  width={18}
                  height={18}
                  style={{ display: 'block' }}
                />
              </button>
            </div>
          </>
        );
      })()}

      {/* Silence lint warning for unused helper if not expanded */}
      {false && lead && getStoryLeadSnippet(lead, ui)}
    </div>
  );
}
