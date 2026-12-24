'use client';

import { useMemo } from 'react';
import { formatDualDate, relativeTime } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconClock, IconRefresh } from './Icons';

interface MastheadProps {
  ui: Lang;
  firstName: string | null;
  fetchedAt?: string;
  stale?: boolean;
  refreshFailed?: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

export function Masthead({
  ui,
  firstName,
  fetchedAt,
  stale,
  refreshFailed,
  refreshing,
  onRefresh,
}: MastheadProps) {
  const t = getCopy(ui);
  const dates = useMemo(() => formatDualDate(ui), [ui]);

  const greeting = firstName
    ? ui === 'am'
      ? `ሰላም፣ ${firstName}`
      : `Hello, ${firstName}`
    : ui === 'am'
      ? 'የዛሬው የዜና ማጠቃለያ'
      : 'Today’s Briefing';

  const updatedLabel = fetchedAt
    ? ui === 'am'
      ? `የተዘመነው ${relativeTime(fetchedAt, 'am')}`
      : `Updated ${relativeTime(fetchedAt, 'en')}`
    : ui === 'am'
      ? 'ምንጮችን በማገናኘት ላይ'
      : 'Connecting desks…';

  const handleRefresh = () => {
    triggerHaptic('light');
    onRefresh();
  };

  return (
    <section className="zb-masthead" aria-label={t.brand.tagline}>
      <div className="zb-masthead-top">
        <div className="zb-calendar-block">
          <div className="zb-date-line" suppressHydrationWarning>
            <span className="zb-date-main" lang={ui}>
              {dates.main}
            </span>
            <span className="zb-date-sep" aria-hidden="true">
              •
            </span>
            <span lang={ui === 'am' ? 'en' : 'am'}>{dates.other}</span>
          </div>

          <h1 className="zb-greeting" lang={ui}>
            {greeting}
          </h1>

          <div className="zb-greeting-row">
            <p className="zb-tagline" lang={ui}>
              {t.brand.tagline}
            </p>
            <span className="zb-updated-meta" suppressHydrationWarning>
              <IconClock size={12} />
              <span>{updatedLabel}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          className="zb-refresh-icon-btn"
          onClick={handleRefresh}
          disabled={refreshing}
          aria-label={refreshing ? t.header.refreshing : t.header.refresh}
          title={t.header.refresh}
        >
          <IconRefresh size={18} className={refreshing ? 'zb-spin' : undefined} />
        </button>
      </div>

      {(stale || refreshFailed) && (
        <div className="zb-amber-banner" role="status">
          <div className="zb-amber-banner-body">
            <IconClock size={15} style={{ marginTop: 1, flexShrink: 0 }} />
            <span lang={ui}>
              {refreshFailed
                ? ui === 'am'
                  ? 'ማደስ አልተቻለም — የመጨረሻው የተቀመጠ እትም እየታየ ነው።'
                  : 'Refresh failed — showing the last cached snapshot.'
                : t.masthead.staleNotice}
            </span>
          </div>
          <button type="button" className="zb-banner-retry" onClick={handleRefresh} disabled={refreshing}>
            {t.empty.retry}
          </button>
        </div>
      )}
    </section>
  );
}
