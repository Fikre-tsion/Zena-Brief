'use client';

import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowRight,
  IconBookmark,
  IconCompass,
  IconSearch,
  IconWifiOff,
} from './Icons';

export type EmptyKind = 'search' | 'filter' | 'forYou' | 'saved' | 'error';

interface EmptyStateProps {
  kind: EmptyKind;
  ui: Lang;
  query?: string;
  onRetry?: () => void;
  onResetFilters?: () => void;
  onAskQuery?: (q: string) => void;
  onOpenDiscover?: () => void;
  onBrowseAll?: () => void;
}

export function EmptyState({
  kind,
  ui,
  query = '',
  onRetry,
  onResetFilters,
  onAskQuery,
  onOpenDiscover,
  onBrowseAll,
}: EmptyStateProps) {
  const t = getCopy(ui);

  const icon =
    kind === 'error' ? (
      <IconWifiOff size={22} />
    ) : kind === 'saved' ? (
      <IconBookmark size={22} />
    ) : kind === 'forYou' ? (
      <IconCompass size={22} />
    ) : (
      <IconSearch size={22} />
    );

  const title =
    kind === 'error'
      ? t.empty.errorTitle
      : kind === 'saved'
        ? t.saved.emptyTitle
        : kind === 'forYou'
          ? t.empty.forYouTitle
          : kind === 'search'
            ? t.empty.searchTitle
            : t.empty.filterTitle;

  const body =
    kind === 'error'
      ? t.empty.errorBody
      : kind === 'saved'
        ? t.saved.emptyBody
        : kind === 'forYou'
          ? t.empty.forYouBody
          : kind === 'search'
            ? t.empty.searchBody(query)
            : t.empty.filterBody;

  return (
    <div className="zb-empty" role={kind === 'error' ? 'alert' : 'status'}>
      <span className="zb-empty-icon">{icon}</span>
      <h2 className="zb-section-title" lang={ui}>
        {title}
      </h2>
      <p className="zb-section-sub" style={{ maxWidth: 320, lineHeight: 1.5 }} lang={ui}>
        {body}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 }}>
        {kind === 'error' && onRetry && (
          <button
            type="button"
            className="zb-btn-primary zb-press"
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
            className="zb-btn-primary zb-press"
            onClick={() => {
              triggerHaptic('light');
              onAskQuery(query.trim());
            }}
          >
            <span lang={ui}>{t.empty.askAbout(query.trim())}</span>
            <IconArrowRight size={15} />
          </button>
        )}

        {(kind === 'search' || kind === 'filter') && onResetFilters && (
          <button
            type="button"
            className="zb-btn-secondary zb-press"
            onClick={() => {
              triggerHaptic('light');
              onResetFilters();
            }}
          >
            {t.empty.resetFilters}
          </button>
        )}

        {kind === 'forYou' && onOpenDiscover && (
          <button
            type="button"
            className="zb-btn-primary zb-press"
            onClick={() => {
              triggerHaptic('light');
              onOpenDiscover();
            }}
          >
            {t.empty.forYouCta}
          </button>
        )}

        {kind === 'saved' && onBrowseAll && (
          <button
            type="button"
            className="zb-btn-primary zb-press"
            onClick={() => {
              triggerHaptic('light');
              onBrowseAll();
            }}
          >
            {t.saved.browseHome}
          </button>
        )}
      </div>
    </div>
  );
}
