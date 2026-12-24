'use client';

import { useMemo } from 'react';
import { formatDualDate, relativeTime } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import type { FeedResponse, Lang, Regulator, Story, Topic } from '@/lib/sources';
import type { LangFilter, TopicFilter } from '@/lib/story-helpers';
import { triggerHaptic } from '@/lib/telegram';
import { EmptyState } from './EmptyState';
import { IconClock, IconRefresh, IconShieldCheck } from './Icons';
import { SkeletonFeed } from './SkeletonFeed';
import { StoryCard } from './StoryCard';

export type HomeEdition = 'top5' | 'all' | 'forYou';

interface HomeFeedViewProps {
  ui: Lang;
  feed: FeedResponse | null;
  stories: readonly Story[];
  loading: boolean;
  refreshing: boolean;
  hardError: boolean;
  refreshFailed: boolean;
  edition: HomeEdition;
  onChangeEdition: (next: HomeEdition) => void;
  topicFilter: TopicFilter;
  onChangeTopic: (next: TopicFilter) => void;
  langFilter: LangFilter;
  onChangeLangFilter: (next: LangFilter) => void;
  followedTopics: readonly Topic[];
  followedRegulators: readonly Regulator[];
  savedSet: ReadonlySet<string>;
  selectedStoryId: string | null;
  onSelectStory: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
  onRefresh: () => void;
  onRetry: () => void;
  onResetFilters: () => void;
  onOpenDiscover: () => void;
}

const UNDERLINE_TOPICS: ReadonlyArray<{ id: TopicFilter; official?: boolean }> = [
  { id: 'all' },
  { id: 'official', official: true },
  { id: 'markets' },
  { id: 'business' },
  { id: 'politics' },
  { id: 'society' },
];

export function HomeFeedView({
  ui,
  feed,
  stories,
  loading,
  refreshing,
  hardError,
  refreshFailed,
  edition,
  onChangeEdition,
  topicFilter,
  onChangeTopic,
  langFilter,
  onChangeLangFilter,
  followedTopics,
  followedRegulators,
  savedSet,
  selectedStoryId,
  onSelectStory,
  onToggleSave,
  onRefresh,
  onRetry,
  onResetFilters,
  onOpenDiscover,
}: HomeFeedViewProps) {
  const t = getCopy(ui);
  const dates = useMemo(() => formatDualDate(ui), [ui]);
  const hasFollowed = followedTopics.length > 0 || followedRegulators.length > 0;

  return (
    <div>
      {/* Calm Stitch "Your briefing" Header */}
      <section className="zb-briefing-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="zb-briefing-title" lang={ui}>
            {t.masthead.briefingTitle}
          </h1>
          <p className="zb-briefing-meta" suppressHydrationWarning>
            <span>{dates.main}</span>
            <span aria-hidden="true">·</span>
            <span lang={ui === 'am' ? 'en' : 'am'}>{dates.other}</span>
            {feed?.fetchedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>{t.masthead.updatedAt(relativeTime(feed.fetchedAt, ui))}</span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          className="zb-icon-action zb-press"
          disabled={refreshing}
          aria-label={refreshing ? t.header.refreshing : t.header.refresh}
          onClick={() => {
            triggerHaptic('light');
            onRefresh();
          }}
        >
          <IconRefresh size={17} className={refreshing ? 'zb-spin' : undefined} />
        </button>
      </section>

      {/* Edition & Script Filter Row */}
      <div className="zb-feed-subcontrols">
        <div className="zb-seg" role="tablist" aria-label="Briefing edition">
          <button
            type="button"
            role="tab"
            aria-selected={edition === 'top5'}
            className={`zb-seg-btn${edition === 'top5' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              onChangeEdition('top5');
            }}
          >
            {t.masthead.editionTop5}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={edition === 'all'}
            className={`zb-seg-btn${edition === 'all' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              onChangeEdition('all');
            }}
          >
            {t.masthead.editionAll}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={edition === 'forYou'}
            className={`zb-seg-btn${edition === 'forYou' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              onChangeEdition('forYou');
            }}
          >
            {t.masthead.editionForYou}
          </button>
        </div>

        <div className="zb-seg" role="group" aria-label={t.filters.langAria}>
          {(['all', 'en', 'am'] as const).map((lf) => (
            <button
              key={lf}
              type="button"
              aria-pressed={langFilter === lf}
              lang={lf === 'am' ? 'am' : ui}
              className={`zb-seg-btn${langFilter === lf ? ' is-active' : ''}${lf === 'am' ? ' zb-ethiopic' : ''}`}
              style={{ padding: '0 8px' }}
              onClick={() => {
                triggerHaptic('select');
                onChangeLangFilter(lf);
              }}
            >
              {lf === 'all' ? t.filters.langs.all : t.filters.langs[lf]}
            </button>
          ))}
        </div>
      </div>

      {/* Google News Underline Topic Tabs */}
      <div className="zb-underline-tabs" role="group" aria-label={t.filters.topicAria}>
        {UNDERLINE_TOPICS.map((item) => {
          const active = topicFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              className={`zb-underline-tab${active ? ' is-active' : ''}${item.official ? ' is-official' : ''}`}
              onClick={() => {
                triggerHaptic('select');
                onChangeTopic(item.id);
              }}
              lang={ui}
            >
              {item.official && <IconShieldCheck size={13} />}
              <span>{t.filters.topics[item.id]}</span>
            </button>
          );
        })}
      </div>

      {(feed?.stale || refreshFailed) && (
        <div style={{ padding: '12px 16px 0', backgroundColor: 'var(--zb-surface-container)' }}>
          <div className="zb-notice is-warning" role="status">
            <div className="zb-notice-lead">
              <IconClock size={15} style={{ marginTop: 2, flexShrink: 0 }} />
              <span lang={ui}>
                {refreshFailed ? t.masthead.refreshFailedNotice : t.masthead.staleNotice}
              </span>
            </div>
            <button type="button" className="zb-notice-action" onClick={onRefresh} disabled={refreshing}>
              {t.empty.retry}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <SkeletonFeed />
      ) : hardError ? (
        <EmptyState kind="error" ui={ui} onRetry={onRetry} />
      ) : edition === 'forYou' && !hasFollowed ? (
        <EmptyState kind="forYou" ui={ui} onOpenDiscover={onOpenDiscover} />
      ) : stories.length === 0 ? (
        <EmptyState kind="filter" ui={ui} onResetFilters={onResetFilters} />
      ) : (
        <div className="zb-feed-surface">
          {stories.map((story, idx) => (
            <StoryCard
              key={story.id}
              story={story}
              ui={ui}
              isLead={idx === 0}
              selected={story.id === selectedStoryId}
              saved={savedSet.has(story.id)}
              onSelect={onSelectStory}
              onToggleSave={onToggleSave}
            />
          ))}
        </div>
      )}
    </div>
  );
}
