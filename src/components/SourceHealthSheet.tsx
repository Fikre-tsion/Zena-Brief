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
      ? 'Upstash Redis'
      : ui === 'am'
        ? 'In-memory (ጊዜያዊ)'
        : 'In-memory';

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
            <h2 id="zb-health-title" className="zb-sheet-title" lang={ui}>
              {t.sourceHealth.title}
            </h2>
            <p className="zb-sheet-subtitle" lang={ui}>
              {total > 0 ? t.sourceHealth.subtitle(live, total) : t.common.loading}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-btn"
            aria-label={t.sourceHealth.close}
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="zb-sheet-body">
          {feed && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span className="zb-provenance-pill is-ai" lang={ui}>
                {groupingLabel(feed.grouping, feed.groupingModel, feed.groupingCachedAt, ui)}
              </span>
              <span className="zb-provenance-pill">{persistenceLabel}</span>
              <span className="zb-provenance-pill zb-tabular">
                <IconClock size={12} />
                {formatClock(feed.fetchedAt)} EAT
              </span>
            </div>
          )}

          {!feed || feed.sourceStatuses.length === 0 ? (
            <p className="zb-empty-body" style={{ padding: '16px 0' }} lang={ui}>
              {t.sourceHealth.empty}
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 7 }}>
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
                  <li key={status.id} className="zb-source-row">
                    <div className="zb-source-left">
                      <span
                        className={`zb-avatar${status.isOfficial ? ' is-official' : ''}`}
                        style={{
                          width: 28,
                          height: 28,
                          fontSize: 10,
                          backgroundColor: getOutletColor(status.id),
                        }}
                        aria-hidden="true"
                      >
                        {getOutletInitials(status.id, status.name)}
                      </span>

                      <div style={{ minWidth: 0 }}>
                        <div className="zb-source-name">
                          {status.name}
                        </div>
                        <div className="zb-source-sub">
                          {status.isOfficial && (
                            <span className="zb-badge zb-badge-official">
                              <IconShieldCheck size={10} />
                              {status.badge || t.sourceHealth.officialTag}
                            </span>
                          )}
                          {status.ok ? (
                            <span>{t.sourceHealth.itemsCount(status.count)}</span>
                          ) : (
                            <span style={{ color: 'var(--zb-danger)' }}>
                              {status.error || t.sourceHealth.statusOffline}
                            </span>
                          )}
                          {typeof status.latencyMs === 'number' && status.latencyMs > 0 && (
                            <span>· {t.sourceHealth.latencyMs(status.latencyMs)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className={`zb-status-pill ${stateClass}`} lang={ui}>
                      {stateLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="zb-sheet-footer">
          <button
            type="button"
            className="zb-btn-primary"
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
          <button type="button" className="zb-btn-secondary" onClick={onClose}>
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
}
