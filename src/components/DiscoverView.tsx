'use client';

import { useMemo, useState } from 'react';
import {
  detectScriptLang,
  formatClock,
  getOutletColor,
  getOutletInitials,
  relativeTime,
} from '@/lib/format';
import { getCopy, groupingLabel } from '@/lib/i18n';
import {
  REGULATORS,
  SOURCES,
  TOPICS,
  type FeedResponse,
  type Lang,
  type Regulator,
  type Story,
  type Topic,
} from '@/lib/sources';
import { getUniqueSources } from '@/lib/story-helpers';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowRight,
  IconChevronRight,
  IconRefresh,
  IconSearch,
  IconShieldCheck,
  IconX,
} from './Icons';

interface DiscoverViewProps {
  ui: Lang;
  feed: FeedResponse | null;
  refreshing: boolean;
  followedTopics: readonly Topic[];
  followedRegulators: readonly Regulator[];
  onToggleTopic: (topic: Topic) => void;
  onToggleRegulator: (reg: Regulator) => void;
  onOpenTopicInFeed: (topic: Topic | 'official') => void;
  onSelectStory: (story: Story) => void;
  onAskAbout: (query: string) => void;
  onRefresh: () => void;
}

const DISCOVER_TOPICS: readonly Topic[] = TOPICS.filter((topic) => topic !== 'other');

export function DiscoverView({
  ui,
  feed,
  refreshing,
  followedTopics,
  followedRegulators,
  onToggleTopic,
  onToggleRegulator,
  onOpenTopicInFeed,
  onSelectStory,
  onAskAbout,
  onRefresh,
}: DiscoverViewProps) {
  const t = getCopy(ui);
  const [query, setQuery] = useState('');

  const followedTopicSet = useMemo(() => new Set(followedTopics), [followedTopics]);
  const followedRegSet = useMemo(() => new Set(followedRegulators), [followedRegulators]);

  const stories = feed?.stories ?? [];
  const qTokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const topicCounts = useMemo(() => {
    const map = new Map<Topic, number>();
    for (const topic of DISCOVER_TOPICS) map.set(topic, 0);
    for (const s of stories) {
      if (s.topic && map.has(s.topic)) {
        map.set(s.topic, (map.get(s.topic) ?? 0) + 1);
      }
    }
    return map;
  }, [stories]);

  const regulatorCounts = useMemo(() => {
    const map = new Map<Regulator, number>();
    for (const reg of REGULATORS) map.set(reg, 0);
    for (const s of stories) {
      const seen = new Set<Regulator>(s.regulators ?? []);
      for (const a of s.articles) {
        if (a.regulator) seen.add(a.regulator);
      }
      for (const reg of seen) {
        map.set(reg, (map.get(reg) ?? 0) + 1);
      }
    }
    return map;
  }, [stories]);

  const matchedStories = useMemo(() => {
    if (qTokens.length === 0) return [];
    return stories.filter((story) => {
      const hay = [
        story.topic ?? '',
        ...(story.regulators ?? []),
        story.summary?.en ?? '',
        story.summary?.am ?? '',
        ...story.articles.flatMap((a) => [a.title, a.snippet, a.sourceName]),
      ]
        .join(' ')
        .toLowerCase();
      return qTokens.every((tok) => hay.includes(tok));
    });
  }, [qTokens, stories]);

  const multiSourceClusters = useMemo(
    () =>
      stories
        .filter((s) => getUniqueSources(s.articles).length >= 2)
        .slice(0, 4),
    [stories],
  );

  const statusMap = useMemo(
    () => new Map((feed?.sourceStatuses ?? []).map((s) => [s.id, s])),
    [feed?.sourceStatuses],
  );

  const visibleSources = useMemo(() => {
    if (qTokens.length === 0) return SOURCES;
    return SOURCES.filter((src) => {
      const hay = `${src.name} ${src.regulator ?? ''} ${src.lang}`.toLowerCase();
      return qTokens.every((tok) => hay.includes(tok));
    });
  }, [qTokens]);

  const liveCount = feed?.health.live ?? 0;
  const totalCount = feed?.health.total ?? SOURCES.length;

  return (
    <div className="zb-page">
      {/* Header & Search */}
      <section className="zb-section" style={{ gap: 10 }}>
        <div>
          <h1 className="zb-briefing-title" lang={ui}>
            {t.discover.title}
          </h1>
          <p className="zb-briefing-meta" lang={ui}>
            {t.discover.subtitle}
          </p>
        </div>

        <div className="zb-search-wrap">
          <span className="zb-search-left">
            <IconSearch size={17} />
          </span>
          <input
            type="search"
            inputMode="search"
            className="zb-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.discover.searchPlaceholder}
            aria-label={t.discover.searchPlaceholder}
            enterKeyHint="search"
          />
          {query && (
            <button
              type="button"
              className="zb-search-clear"
              aria-label={t.discover.clearSearch}
              onClick={() => setQuery('')}
            >
              <IconX size={16} />
            </button>
          )}
        </div>

        {qTokens.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="zb-story-time">{t.discover.matchesCount(matchedStories.length)}</span>
            <button
              type="button"
              className="zb-notice-action"
              style={{ color: 'var(--zb-primary)', textDecoration: 'none' }}
              onClick={() => onAskAbout(query.trim())}
            >
              {t.empty.askAbout(query.trim())}
            </button>
          </div>
        )}
      </section>

      {/* Search Results Mode */}
      {qTokens.length > 0 && (
        <section className="zb-section">
          {matchedStories.length === 0 ? (
            <div className="zb-panel-card" style={{ alignItems: 'center', textAlign: 'center' }}>
              <p className="zb-section-sub" lang={ui}>
                {t.discover.noMatches(query.trim())}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="zb-btn-primary zb-press"
                  onClick={() => onAskAbout(query.trim())}
                >
                  <span lang={ui}>{t.empty.askAbout(query.trim())}</span>
                  <IconArrowRight size={15} />
                </button>
                <button
                  type="button"
                  className="zb-btn-secondary zb-press"
                  onClick={() => setQuery('')}
                >
                  {t.discover.clearSearch}
                </button>
              </div>
            </div>
          ) : (
            <div className="zb-panel-list">
              {matchedStories.map((story) => {
                const lead = story.articles[0];
                if (!lead) return null;
                return (
                  <button
                    key={story.id}
                    type="button"
                    className="zb-panel-row"
                    style={{
                      width: '100%',
                      border: 0,
                      background: 'transparent',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      triggerHaptic('light');
                      onSelectStory(story);
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="zb-related-meta">
                        {lead.sourceName} · {relativeTime(lead.publishedAt, ui)}
                      </div>
                      <div
                        style={{
                          marginTop: 2,
                          fontSize: 14,
                          fontWeight: 600,
                          color: 'var(--zb-on-surface)',
                          lineHeight: detectScriptLang(lead.title) === 'am' ? 1.6 : 1.38,
                        }}
                        lang={detectScriptLang(lead.title)}
                      >
                        {lead.title}
                      </div>
                    </div>
                    <IconChevronRight size={16} style={{ color: 'var(--zb-on-surface-variant)', flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Topics & Sectors Hub */}
      {qTokens.length === 0 && (
        <>
          <section className="zb-section">
            <div>
              <h2 className="zb-section-title" lang={ui}>
                {t.discover.topicsTitle}
              </h2>
              <p className="zb-section-sub" lang={ui}>
                {t.discover.topicsSubtitle}
              </p>
            </div>

            <div className="zb-topic-grid">
              {DISCOVER_TOPICS.map((topic, idx) => {
                const isFollowing = followedTopicSet.has(topic);
                const count = topicCounts.get(topic) ?? 0;
                const isFeatured = idx === 0;
                return (
                  <div
                    key={topic}
                    className={`zb-topic-card${isFeatured ? ' is-featured' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <button
                        type="button"
                        style={{
                          border: 0,
                          background: 'transparent',
                          padding: 0,
                          textAlign: 'left',
                          cursor: 'pointer',
                          minWidth: 0,
                        }}
                        onClick={() => {
                          triggerHaptic('light');
                          onOpenTopicInFeed(topic);
                        }}
                      >
                        <div
                          style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: isFeatured ? 'var(--zb-on-primary-container)' : 'var(--zb-on-surface)',
                          }}
                          lang={ui}
                        >
                          {t.filters.topics[topic]}
                        </div>
                        <div
                          style={{
                            marginTop: 2,
                            fontSize: 12,
                            lineHeight: 1.4,
                            color: isFeatured ? 'var(--zb-on-primary-container)' : 'var(--zb-on-surface-variant)',
                          }}
                          lang={ui}
                        >
                          {t.filters.topicDescs[topic]}
                        </div>
                      </button>

                      <span
                        className="zb-mono"
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: isFeatured ? 'var(--zb-on-primary-container)' : 'var(--zb-on-surface-variant)',
                          flexShrink: 0,
                        }}
                      >
                        {count}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <button
                        type="button"
                        className="zb-follow-btn zb-press"
                        aria-pressed={isFollowing}
                        onClick={() => {
                          triggerHaptic('select');
                          onToggleTopic(topic);
                        }}
                        lang={ui}
                      >
                        {isFollowing ? t.discover.following : t.discover.follow}
                      </button>

                        <button
                          type="button"
                          style={{
                            border: 0,
                            background: 'transparent',
                            padding: '4px 0',
                            fontSize: 12,
                            fontWeight: 600,
                            color: isFeatured ? 'var(--zb-on-primary-container)' : 'var(--zb-primary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                          onClick={() => {
                            triggerHaptic('light');
                            onOpenTopicInFeed(topic);
                          }}
                        >
                        <span lang={ui}>{t.discover.viewAll}</span>
                        <IconArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Regulators Watchlist (NBE / ECMA / ESX) */}
          <section className="zb-section">
            <div>
              <h2 className="zb-section-title" lang={ui}>
                {t.discover.regulatorsTitle}
              </h2>
              <p className="zb-section-sub" lang={ui}>
                {t.discover.regulatorsSubtitle}
              </p>
            </div>

            <div className="zb-panel-list">
              {REGULATORS.map((reg) => {
                const src = SOURCES.find((s) => s.regulator === reg);
                const count = regulatorCounts.get(reg) ?? 0;
                const isFollowing = followedRegSet.has(reg);
                return (
                  <div
                    key={reg}
                    className="zb-panel-row"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
                  >
                    <button
                      type="button"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        minWidth: 0,
                      }}
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenTopicInFeed('official');
                      }}
                    >
                      <span
                        className="zb-outlet-mono is-md is-official"
                        style={{ backgroundColor: src?.color ?? '#8F4F14' }}
                        aria-hidden="true"
                      >
                        {src?.shortName ?? reg.slice(0, 2)}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--zb-on-surface)' }}>
                            {src?.name ?? reg}
                          </span>
                          <span className="zb-badge zb-badge-official">
                            <IconShieldCheck size={10} />
                            {reg}
                          </span>
                        </div>
                        <span className="zb-story-time">{t.sourceHealth.itemsCount(count)}</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className="zb-follow-btn is-official zb-press"
                      aria-pressed={isFollowing}
                      onClick={() => {
                        triggerHaptic('select');
                        onToggleRegulator(reg);
                      }}
                      lang={ui}
                    >
                      {isFollowing ? t.discover.following : t.discover.follow}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Developing Multi-Source Clusters w/ Bilingual Coverage Ratio */}
          {multiSourceClusters.length > 0 && (
            <section className="zb-section">
              <div>
                <h2 className="zb-section-title" lang={ui}>
                  {t.discover.clustersTitle}
                </h2>
                <p className="zb-section-sub" lang={ui}>
                  {t.discover.clustersSubtitle}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {multiSourceClusters.map((story) => {
                  const lead = story.articles[0];
                  if (!lead) return null;
                  const unique = getUniqueSources(story.articles);
                  const enCount = unique.filter((a) => a.lang === 'en').length;
                  const amCount = unique.filter((a) => a.lang === 'am').length;
                  return (
                    <button
                      key={story.id}
                      type="button"
                      className="zb-panel-card zb-press"
                      style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                      onClick={() => {
                        triggerHaptic('light');
                        onSelectStory(story);
                      }}
                    >
                      <div className="zb-story-top-row" style={{ width: '100%' }}>
                        <span className="zb-badge zb-badge-topic" lang={ui}>
                          {story.topic ? t.filters.topics[story.topic] : t.story.sourcesCount(unique.length)}
                        </span>
                        <span className="zb-story-time">{relativeTime(lead.publishedAt, ui)}</span>
                      </div>

                      <div
                        style={{
                          fontSize: 15,
                          fontWeight: 600,
                          lineHeight: detectScriptLang(lead.title) === 'am' ? 1.62 : 1.4,
                          color: 'var(--zb-on-surface)',
                        }}
                        lang={detectScriptLang(lead.title)}
                      >
                        {lead.title}
                      </div>

                      <div className="zb-coverage-ratio" aria-hidden="true">
                        {enCount > 0 && <div className="zb-ratio-en" style={{ flex: enCount }} />}
                        {amCount > 0 && <div className="zb-ratio-am" style={{ flex: amCount }} />}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 12,
                          color: 'var(--zb-on-surface-variant)',
                        }}
                      >
                        <span>
                          {enCount} EN · {amCount} አማ
                        </span>
                        <span style={{ color: 'var(--zb-primary)', fontWeight: 600 }}>
                          {t.discover.compare} →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Verified Sources Directory (all 13 live outlets + real diagnostics) */}
      <section className="zb-section">
        <div className="zb-section-head">
          <div>
            <h2 className="zb-section-title" lang={ui}>
              {t.discover.sourcesTitle}
            </h2>
            <p className="zb-section-sub" lang={ui}>
              {t.discover.sourcesSubtitle(liveCount, totalCount)}
              {feed?.fetchedAt ? ` · ${formatClock(feed.fetchedAt)} EAT` : ''}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-action zb-press"
            disabled={refreshing}
            aria-label={t.header.refresh}
            onClick={() => {
              triggerHaptic('light');
              onRefresh();
            }}
          >
            <IconRefresh size={16} className={refreshing ? 'zb-spin' : undefined} />
          </button>
        </div>

        {feed && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <span className="zb-badge zb-badge-neutral">
              {groupingLabel(feed.grouping, feed.groupingModel, feed.groupingCachedAt, ui)}
            </span>
            <span className="zb-badge zb-badge-neutral">
              {feed.persistence === 'upstash'
                ? t.sourceHealth.storageUpstash
                : t.sourceHealth.storageMemory}
            </span>
          </div>
        )}

        <div className="zb-panel-list">
          {visibleSources.map((src) => {
            const st = statusMap.get(src.id);
            const stateClass = !st
              ? 'is-fallback'
              : !st.ok
                ? 'is-offline'
                : st.usedFallback
                  ? 'is-fallback'
                  : 'is-live';
            const stateText = !st
              ? t.common.loading
              : !st.ok
                ? t.sourceHealth.statusOffline
                : st.usedFallback
                  ? t.sourceHealth.statusFallback
                  : t.sourceHealth.statusLive;

            return (
              <div
                key={src.id}
                className="zb-panel-row"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    className={`zb-outlet-mono is-md${src.isOfficial ? ' is-official' : ''}`}
                    style={{ backgroundColor: src.color }}
                    aria-hidden="true"
                  >
                    {src.shortName}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          color: 'var(--zb-on-surface)',
                        }}
                      >
                        {src.name}
                      </span>
                      {src.isOfficial && src.regulator && (
                        <span className="zb-badge zb-badge-official">{src.regulator}</span>
                      )}
                    </div>
                    <div className="zb-story-time">
                      {src.lang === 'am' ? 'አማ' : 'EN'}
                      {st?.ok && ` · ${t.sourceHealth.itemsCount(st.count)}`}
                      {st?.latencyMs ? ` · ${t.sourceHealth.latencyMs(st.latencyMs)}` : ''}
                      {st && !st.ok && st.error ? ` · ${st.error}` : ''}
                    </div>
                  </div>
                </div>

                <span className={`zb-pill-status ${stateClass}`} lang={ui}>
                  {stateText}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
