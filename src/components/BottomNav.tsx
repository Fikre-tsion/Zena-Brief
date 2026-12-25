'use client';

import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconCrown, IconNewspaper, IconSparkles } from './Icons';

export type AppTab = 'briefing' | 'ask' | 'pro';

interface BottomNavProps {
  ui: Lang;
  activeTab: AppTab;
  proActive: boolean;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomNav({ ui, activeTab, proActive, onSelectTab }: BottomNavProps) {
  const labels: Record<AppTab, string> =
    ui === 'am'
      ? { briefing: 'ዜናዎች', ask: 'ጠይቅ', pro: 'ፕሮ' }
      : { briefing: 'Briefing', ask: 'Ask News', pro: 'Pro' };

  const handleSelect = (tab: AppTab) => {
    if (tab === activeTab) return;
    triggerHaptic('select');
    onSelectTab(tab);
  };

  return (
    <nav className="zb-bottom-nav" aria-label="Primary navigation">
      <button
        type="button"
        className={`zb-nav-btn${activeTab === 'briefing' ? ' is-active' : ''}`}
        aria-current={activeTab === 'briefing' ? 'page' : undefined}
        onClick={() => handleSelect('briefing')}
      >
        <IconNewspaper size={20} />
        <span lang={ui}>{labels.briefing}</span>
      </button>

      <button
        type="button"
        className={`zb-nav-btn${activeTab === 'ask' ? ' is-active' : ''}`}
        aria-current={activeTab === 'ask' ? 'page' : undefined}
        onClick={() => handleSelect('ask')}
      >
        <IconSparkles size={20} />
        <span lang={ui}>{labels.ask}</span>
      </button>

      <button
        type="button"
        className={`zb-nav-btn${activeTab === 'pro' ? ' is-active' : ''}`}
        aria-current={activeTab === 'pro' ? 'page' : undefined}
        onClick={() => handleSelect('pro')}
      >
        <IconCrown size={20} />
        {proActive && <span className="zb-nav-dot" aria-hidden="true" />}
        <span lang={ui}>{labels.pro}</span>
      </button>
    </nav>
  );
}
