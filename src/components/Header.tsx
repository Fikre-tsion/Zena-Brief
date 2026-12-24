'use client';

import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconUser } from './Icons';

interface HeaderProps {
  ui: Lang;
  refreshing: boolean;
  settingsOpen: boolean;
  onChangeUi: (next: Lang) => void;
  onOpenSettings: () => void;
  onBrandClick: () => void;
}

export function Header({
  ui,
  refreshing,
  settingsOpen,
  onChangeUi,
  onOpenSettings,
  onBrandClick,
}: HeaderProps) {
  const t = getCopy(ui);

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
          className="zb-brand-btn zb-press"
          onClick={() => {
            triggerHaptic('light');
            onBrandClick();
          }}
        >
          <span className="zb-monogram zb-ethiopic" aria-hidden="true">
            ዜ
          </span>
          <span className="zb-brand-text">
            <span className="zb-wordmark" lang={ui}>
              {t.brand.name}
            </span>
            <span className="zb-header-tagline" lang={ui}>
              {t.brand.tagline}
            </span>
          </span>
        </button>

        <div className="zb-header-actions">
          <div className="zb-lang-tabs" role="tablist" aria-label={t.profile.languageTitle}>
            <button
              type="button"
              role="tab"
              aria-selected={ui === 'en'}
              className={`zb-lang-tab zb-press${ui === 'en' ? ' is-active' : ''}`}
              onClick={() => handleLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ui === 'am'}
              lang="am"
              className={`zb-lang-tab zb-ethiopic zb-press${ui === 'am' ? ' is-active' : ''}`}
              onClick={() => handleLang('am')}
            >
              አማርኛ
            </button>
          </div>

          <button
            type="button"
            className={`zb-avatar-btn zb-press${settingsOpen ? ' is-active' : ''}`}
            aria-label={t.header.profileAria}
            aria-pressed={settingsOpen}
            onClick={() => {
              triggerHaptic('light');
              onOpenSettings();
            }}
          >
            <IconUser size={18} />
          </button>
        </div>
      </div>

      <div
        className={`zb-refresh-bar${refreshing ? ' is-active' : ''}`}
        role={refreshing ? 'progressbar' : undefined}
        aria-label={refreshing ? t.header.refreshing : undefined}
      >
        <div className="zb-refresh-bar-fill" />
      </div>
    </header>
  );
}
