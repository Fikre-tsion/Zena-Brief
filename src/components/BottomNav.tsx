'use client';

import { getCopy } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconBookmark,
  IconCompass,
  IconMessageSquare,
  IconNewspaper,
} from './Icons';

export type AppTab = 'home' | 'discover' | 'ask' | 'saved';

interface BottomNavProps {
  ui: Lang;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomNav({ ui, activeTab, onSelectTab }: BottomNavProps) {
  const t = getCopy(ui);

  const select = (tab: AppTab) => {
    if (tab === activeTab) return;
    triggerHaptic('select');
    onSelectTab(tab);
  };

  return (
    <nav className="zb-bottom-nav" aria-label="Primary navigation">
      <button
        type="button"
        className={`zb-nav-btn zb-press${activeTab === 'home' ? ' is-active' : ''}`}
        aria-current={activeTab === 'home' ? 'page' : undefined}
        onClick={() => select('home')}
      >
        <IconNewspaper size={20} filled={activeTab === 'home'} />
        <span lang={ui}>{t.nav.home}</span>
      </button>

      <button
        type="button"
        className={`zb-nav-btn zb-press${activeTab === 'discover' ? ' is-active' : ''}`}
        aria-current={activeTab === 'discover' ? 'page' : undefined}
        onClick={() => select('discover')}
      >
        <IconCompass size={20} filled={activeTab === 'discover'} />
        <span lang={ui}>{t.nav.discover}</span>
      </button>

      <button
        type="button"
        className={`zb-nav-btn zb-press${activeTab === 'ask' ? ' is-active' : ''}`}
        aria-current={activeTab === 'ask' ? 'page' : undefined}
        onClick={() => select('ask')}
      >
        <IconMessageSquare size={20} filled={activeTab === 'ask'} />
        <span lang={ui}>{t.nav.ask}</span>
      </button>

      <button
        type="button"
        className={`zb-nav-btn zb-press${activeTab === 'saved' ? ' is-active' : ''}`}
        aria-current={activeTab === 'saved' ? 'page' : undefined}
        onClick={() => select('saved')}
      >
        <IconBookmark size={20} filled={activeTab === 'saved'} />
        <span lang={ui}>{t.nav.saved}</span>
      </button>
    </nav>
  );
}
