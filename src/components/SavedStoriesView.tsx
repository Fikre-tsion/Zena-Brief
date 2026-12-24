'use client';

import { useMemo, useState } from 'react';
import { getCopy } from '@/lib/i18n';
import type { Lang, Story } from '@/lib/sources';
import { EmptyState } from './EmptyState';
import { IconSearch, IconX } from './Icons';
import { StoryCard } from './StoryCard';

interface SavedStoriesViewProps {
  ui: Lang;
  savedStories: readonly Story[];
  savedSet: ReadonlySet<string>;
  selectedStoryId: string | null;
  onSelectStory: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
  onBrowseHome: () => void;
}

export function SavedStoriesView({
  ui,
  savedStories,
  savedSet,
  selectedStoryId,
  onSelectStory,
  onToggleSave,
  onBrowseHome,
}: SavedStoriesViewProps) {
  const t = getCopy(ui);
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return savedStories;
    return savedStories.filter((story) => {
      const hay = [
        story.topic ?? '',
        story.summary?.en ?? '',
        story.summary?.am ?? '',
        ...story.articles.flatMap((a) => [a.title, a.sourceName]),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [filter, savedStories]);

  return (
    <div>
      <section className="zb-briefing-head" style={{ borderBottom: '1px solid var(--zb-outline)', flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <h1 className="zb-briefing-title" lang={ui}>
              {t.saved.title}
            </h1>
            <p className="zb-briefing-meta" lang={ui}>
              {t.saved.subtitle}
            </p>
          </div>
          <span className="zb-story-time">{t.saved.countLabel(savedStories.length)}</span>
        </div>

        {savedStories.length > 0 && (
          <div className="zb-search-wrap">
            <span className="zb-search-left">
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              inputMode="search"
              className="zb-input"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t.saved.searchPlaceholder}
              aria-label={t.saved.searchPlaceholder}
            />
            {filter && (
              <button
                type="button"
                className="zb-search-clear"
                aria-label={t.header.clearSearch}
                onClick={() => setFilter('')}
              >
                <IconX size={16} />
              </button>
            )}
          </div>
        )}
      </section>

      {savedStories.length === 0 ? (
        <EmptyState kind="saved" ui={ui} onBrowseAll={onBrowseHome} />
      ) : filtered.length === 0 ? (
        <EmptyState
          kind="search"
          ui={ui}
          query={filter}
          onResetFilters={() => setFilter('')}
        />
      ) : (
        <div className="zb-feed-surface">
          {filtered.map((story) => (
            <StoryCard
              key={story.id}
              story={story}
              ui={ui}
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
