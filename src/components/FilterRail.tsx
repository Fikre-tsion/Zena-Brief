'use client';

import { useEffect, useRef } from 'react';
import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import type { FeedMode, LangFilter, TopicFilter } from '@/lib/story-helpers';
import { triggerHaptic } from '@/lib/telegram';
import { IconSearch, IconShieldCheck, IconX } from './Icons';

interface FilterRailProps {
  ui: Lang;
  mode: FeedMode;
  onChangeMode: (next: FeedMode) => void;
  totalCount: number;
  savedCount: number;
  topicFilter: TopicFilter;
  onChangeTopic: (next: TopicFilter) => void;
  langFilter: LangFilter;
  onChangeLangFilter: (next: LangFilter) => void;
  searchOpen: boolean;
  onToggleSearch: (open: boolean) => void;
  query: string;
  onChangeQuery: (next: string) => void;
}

const TOPIC_OPTIONS: ReadonlyArray<{ id: TopicFilter; official?: boolean }> = [
  { id: 'all' },
  { id: 'official', official: true },
  { id: 'markets' },
  { id: 'business' },
  { id: 'politics' },
  { id: 'society' },
];

export function FilterRail({
  ui,
  mode,
  onChangeMode,
  totalCount,
  savedCount,
  topicFilter,
  onChangeTopic,
  langFilter,
  onChangeLangFilter,
  searchOpen,
  onToggleSearch,
  query,
  onChangeQuery,
}: FilterRailProps) {
  const t = getCopy(ui);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      inputRef.current?.focus();
    }
  }, [searchOpen]);

  const selectMode = (next: FeedMode) => {
    if (next === mode) return;
    triggerHaptic('select');
    onChangeMode(next);
  };

  const selectTopic = (next: TopicFilter) => {
    if (next === topicFilter) return;
    triggerHaptic('select');
    onChangeTopic(next);
  };

  const selectLangFilter = (next: LangFilter) => {
    if (next === langFilter) return;
    triggerHaptic('select');
    onChangeLangFilter(next);
  };

  return (
    <div className="zb-controls">
      <div className="zb-mode-row">
        <div className="zb-segmented" role="tablist" aria-label="Edition view">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'top5'}
            className={`zb-seg-btn${mode === 'top5' ? ' is-active' : ''}`}
            onClick={() => selectMode('top5')}
          >
            {t.nav.top5}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'all'}
            className={`zb-seg-btn${mode === 'all' ? ' is-active' : ''}`}
            onClick={() => selectMode('all')}
          >
            {t.nav.all}
            {totalCount > 0 ? ` (${totalCount})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'saved'}
            className={`zb-seg-btn${mode === 'saved' ? ' is-active' : ''}`}
            onClick={() => selectMode('saved')}
          >
            {t.nav.saved}
            {savedCount > 0 ? ` (${savedCount})` : ''}
          </button>
        </div>

        <button
          type="button"
          className={`zb-search-toggle${searchOpen || query ? ' is-active' : ''}`}
          aria-pressed={searchOpen}
          aria-label={t.header.searchToggle}
          onClick={() => {
            triggerHaptic('light');
            if (searchOpen && !query) {
              onToggleSearch(false);
            } else {
              onToggleSearch(!searchOpen);
            }
          }}
        >
          {searchOpen ? <IconX size={18} /> : <IconSearch size={18} />}
        </button>
      </div>

      {searchOpen && (
        <div className="zb-search-bar">
          <span className="zb-search-icon-left">
            <IconSearch size={16} />
          </span>
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            className="zb-input"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onChangeQuery('');
                onToggleSearch(false);
              }
            }}
            placeholder={t.header.searchPlaceholder}
            aria-label={t.header.searchToggle}
            enterKeyHint="search"
          />
          {query && (
            <button
              type="button"
              className="zb-search-clear"
              aria-label={t.header.clearSearch}
              onClick={() => {
                triggerHaptic('light');
                onChangeQuery('');
                inputRef.current?.focus();
              }}
            >
              <IconX size={16} />
            </button>
          )}
        </div>
      )}

      <div className="zb-rail-scroll" role="group" aria-label={t.filters.topicAria}>
        {TOPIC_OPTIONS.map((opt) => {
          const active = topicFilter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              className={`zb-chip${active ? ' is-active' : ''}${opt.official ? ' is-official' : ''}`}
              onClick={() => selectTopic(opt.id)}
              lang={ui}
            >
              {opt.official && <IconShieldCheck size={13} />}
              <span>{t.filters.topics[opt.id]}</span>
            </button>
          );
        })}

        <span className="zb-rail-divider" aria-hidden="true" />

        <div className="zb-script-toggle" role="group" aria-label={t.filters.langAria}>
          {(['all', 'en', 'am'] as const).map((lf) => (
            <button
              key={lf}
              type="button"
              aria-pressed={langFilter === lf}
              className={`zb-script-btn${langFilter === lf ? ' is-active' : ''}${lf === 'am' ? ' zb-ethiopic' : ''}`}
              onClick={() => selectLangFilter(lf)}
              lang={lf === 'am' ? 'am' : ui}
            >
              {t.filters.langs[lf]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
