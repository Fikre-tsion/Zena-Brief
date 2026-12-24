'use client';

import { useEffect } from 'react';
import { formatClock, getOutletColor, getOutletInitials } from '@/lib/format';
import { getCopy, groupingLabel } from '@/lib/i18n';
import type { FeedResponse, Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconClock, IconRefresh, IconShieldCheck, IconX } from './Icons';

interface SourceHealthSheetProps {
  open: boolean;
  ui: Lang;
  feed: FeedResponse | null;
  refreshing: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

export function SourceHealthSheet({
  open,
  ui,
  feed,
  refreshing,
  onRefresh,
  onClose,
}: SourceHealthSheetProps) {
  const t = getCopy(ui);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const live = feed?.health.live ?? 0;
  const total = feed?.health.total ?? 0;
  const persistenceLabel =
    feed?.persistence === 'upstash'
      ? t.sourceHealth.storageUpstash
      : t.sourceHealth.storageMemory;

  return (
    <div
      className="zb-sheet-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zb-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zb-health-title"
      >
        <div className="zb-sheet-grabber" aria-hidden="true" />

        <div className="zb-sheet-header">
          <div>
            <h2 id="zb-health-title" className="zb-section-title" lang={ui}>
              {t.sourceHealth.title}
            </h2>
            <p className="zb-section-sub" lang={ui}>
              {total > 0 ? t.sourceHealth.subtitle(live, total) : t.common.loading}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-action"
            aria-label={t.sourceHealth.close}
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="zb-sheet-body">
          {feed && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span className="zb-badge zb-badge-topic" lang={ui}>
                {groupingLabel(feed.grouping, feed.groupingModel, feed.groupingCachedAt, ui)}
              </span>
              <span className="zb-badge zb-badge-neutral">{persistenceLabel}</span>
              <span className="zb-badge zb-badge-neutral zb-mono">
                <IconClock size={12} />
                {formatClock(feed.fetchedAt)} EAT
              </span>
            </div>
          )}

          {!feed || feed.sourceStatuses.length === 0 ? (
            <p className="zb-section-sub" style={{ padding: '16px 0' }} lang={ui}>
              {t.sourceHealth.empty}
            </p>
          ) : (
            <div className="zb-panel-list">
              {feed.sourceStatuses.map((status) => {
                const stateClass = !status.ok
                  ? 'is-offline'
                  : status.usedFallback
                    ? 'is-fallback'
                    : 'is-live';
                const stateLabel = !status.ok
                  ? t.sourceHealth.statusOffline
                  : status.usedFallback
                    ? t.sourceHealth.statusFallback
                    : t.sourceHealth.statusLive;

                return (
                  <div
                    key={status.id}
                    className="zb-panel-row"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className={`zb-outlet-mono is-md${status.isOfficial ? ' is-official' : ''}`}
                        style={{ backgroundColor: getOutletColor(status.id) }}
                        aria-hidden="true"
                      >
                        {getOutletInitials(status.id, status.name)}
                      </span>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--zb-on-surface)' }}>
                            {status.name}
                          </span>
                          {status.isOfficial && (
                            <span className="zb-badge zb-badge-official">
                              <IconShieldCheck size={10} />
                              {t.sourceHealth.officialTag}
                            </span>
                          )}
                        </div>
                        <div className="zb-story-time">
                          {status.ok ? (
                            t.sourceHealth.itemsCount(status.count)
                          ) : (
                            <span style={{ color: 'var(--zb-danger-solid)' }}>
                              {status.error || t.sourceHealth.statusOffline}
                            </span>
                          )}
                          {typeof status.latencyMs === 'number' && status.latencyMs > 0
                            ? ` · ${t.sourceHealth.latencyMs(status.latencyMs)}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <span className={`zb-pill-status ${stateClass}`} lang={ui}>
                      {stateLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="zb-sheet-footer">
          <button
            type="button"
            className="zb-btn-primary zb-press"
            style={{ flex: '1 1 auto' }}
            disabled={refreshing}
            onClick={() => {
              triggerHaptic('light');
              onRefresh();
            }}
          >
            <IconRefresh size={16} className={refreshing ? 'zb-spin' : undefined} />
            <span lang={ui}>{refreshing ? t.header.refreshing : t.header.refresh}</span>
          </button>
          <button type="button" className="zb-btn-secondary zb-press" onClick={onClose}>
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
}
