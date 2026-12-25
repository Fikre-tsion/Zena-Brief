'use client';

import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowRight,
  IconBookmark,
  IconSearch,
  IconSparkles,
  IconWifiOff,
} from './Icons';

export type EmptyKind = 'search' | 'filter' | 'saved' | 'error';

interface EmptyStateProps {
  kind: EmptyKind;
  ui: Lang;
  query?: string;
  onRetry?: () => void;
  onResetFilters?: () => void;
  onAskQuery?: (q: string) => void;
  onBrowseTop5?: () => void;
}

export function EmptyState({
  kind,
  ui,
  query = '',
  onRetry,
  onResetFilters,
  onAskQuery,
  onBrowseTop5,
}: EmptyStateProps) {
  const t = getCopy(ui);

  const icon =
    kind === 'error' ? (
      <IconWifiOff size={20} />
    ) : kind === 'saved' ? (
      <IconBookmark size={20} />
    ) : (
      <IconSearch size={20} />
    );

  const title =
    kind === 'error'
      ? t.empty.errorTitle
      : kind === 'saved'
        ? t.empty.savedTitle
        : kind === 'search'
          ? t.empty.searchTitle
          : t.empty.filterTitle;

  const body =
    kind === 'error'
      ? t.empty.errorBody
      : kind === 'saved'
        ? t.empty.savedBody
        : kind === 'search'
          ? t.empty.searchBody(query)
          : t.empty.filterBody;

  return (
    <div className="zb-empty" role={kind === 'error' ? 'alert' : 'status'}>
      <span className="zb-empty-icon">{icon}</span>
      <h2 className="zb-empty-title" lang={ui}>
        {title}
      </h2>
      <p className="zb-empty-body" lang={ui}>
        {body}
      </p>

      <div className="zb-empty-actions">
        {kind === 'error' && onRetry && (
          <button
            type="button"
            className="zb-btn-primary"
            onClick={() => {
              triggerHaptic('light');
              onRetry();
            }}
          >
            {t.empty.retry}
          </button>
        )}

        {kind === 'search' && query.trim() && onAskQuery && (
          <button
            type="button"
            className="zb-btn-primary"
            onClick={() => {
              triggerHaptic('light');
              onAskQuery(query.trim());
            }}
          >
            <IconSparkles size={15} />
            <span lang={ui}>{t.empty.askAbout(query.trim())}</span>
            <IconArrowRight size={15} />
          </button>
        )}

        {(kind === 'search' || kind === 'filter') && onResetFilters && (
          <button
            type="button"
            className="zb-btn-secondary"
            onClick={() => {
              triggerHaptic('light');
              onResetFilters();
            }}
          >
            {t.empty.resetFilters}
          </button>
        )}

        {kind === 'saved' && onBrowseTop5 && (
          <button
            type="button"
            className="zb-btn-primary"
            onClick={() => {
              triggerHaptic('light');
              onBrowseTop5();
            }}
          >
            {t.empty.browseTop5}
          </button>
        )}
      </div>
    </div>
  );
}
