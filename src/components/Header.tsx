'use client';

import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';

interface HeaderProps {
  ui: Lang;
  onChangeUi: (next: Lang) => void;
  liveCount: number;
  totalCount: number;
  refreshing: boolean;
  onOpenHealth: () => void;
  onBrandClick: () => void;
}

export function Header({
  ui,
  onChangeUi,
  liveCount,
  totalCount,
  refreshing,
  onOpenHealth,
  onBrandClick,
}: HeaderProps) {
  const t = getCopy(ui);
  const hasCounts = totalCount > 0;
  const dotClass = !hasCounts
    ? 'zb-live-dot'
    : liveCount === 0
      ? 'zb-live-dot is-offline'
      : liveCount < Math.ceil(totalCount * 0.65)
        ? 'zb-live-dot is-degraded'
        : 'zb-live-dot';

  const handleLang = (next: Lang) => {
    if (next === ui) return;
    triggerHaptic('select');
    onChangeUi(next);
  };

  return (
    <header className="zb-header">
      <div className="zb-header-inner">
        <button
          type="button"
          className="zb-brand-btn"
          onClick={() => {
            triggerHaptic('light');
            onBrandClick();
          }}
        >
          <span className="zb-monogram zb-ethiopic" aria-hidden="true">
            ዜ
          </span>
          <span className="zb-wordmark" lang={ui}>
            {t.brand.name}
          </span>
        </button>

        <div className="zb-header-actions">
          <div className="zb-touch-wrap">
            <button
              type="button"
              className="zb-live-pill"
              onClick={() => {
                triggerHaptic('light');
                onOpenHealth();
              }}
              aria-label={t.sourceHealth.title}
            >
              <span className={dotClass} aria-hidden="true" />
              <span className="zb-tabular">
                {hasCounts
                  ? `${liveCount}/${totalCount} ${ui === 'am' ? 'ቀጥታ' : 'Live'}`
                  : ui === 'am'
                    ? 'በመጫን…'
                    : 'Sync'}
              </span>
            </button>
          </div>

          <div className="zb-touch-wrap">
            <div className="zb-lang-toggle" role="group" aria-label="Interface language">
              <button
                type="button"
                className={`zb-lang-btn${ui === 'en' ? ' is-active' : ''}`}
                aria-pressed={ui === 'en'}
                onClick={() => handleLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`zb-lang-btn zb-ethiopic${ui === 'am' ? ' is-active' : ''}`}
                aria-pressed={ui === 'am'}
                onClick={() => handleLang('am')}
                lang="am"
              >
                አማ
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`zb-progress-track${refreshing ? ' is-active' : ''}`}
        role={refreshing ? 'progressbar' : undefined}
        aria-label={refreshing ? t.header.refreshing : undefined}
      >
        {refreshing && <span className="zb-progress-bar" />}
      </div>
    </header>
  );
}
