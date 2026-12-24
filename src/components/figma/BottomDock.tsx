'use client';

import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';

export type FigmaTab = 'for-you' | 'headlines' | 'ask' | 'following';

interface BottomDockProps {
  ui: Lang;
  activeTab: FigmaTab;
  onSelect: (tab: FigmaTab) => void;
}

const ITEMS: ReadonlyArray<{
  id: FigmaTab;
  en: string;
  am: string;
  icon: string;
  activeIcon: string;
}> = [
  {
    id: 'for-you',
    en: 'For You',
    am: 'ለእርስዎ',
    icon: '/figma/nav-for-you.svg',
    activeIcon: '/figma/nav-for-you-active.svg',
  },
  {
    id: 'headlines',
    en: 'Headlines',
    am: 'ዋና ዜና',
    icon: '/figma/nav-headlines.svg',
    activeIcon: '/figma/nav-headlines-active.svg',
  },
  {
    id: 'ask',
    en: 'Ask News',
    am: 'ይጠይቁ',
    icon: '/figma/nav-ask.svg',
    activeIcon: '/figma/nav-ask-active.svg',
  },
  {
    id: 'following',
    en: 'Following',
    am: 'እከተላለሁ',
    icon: '/figma/nav-following.svg',
    activeIcon: '/figma/nav-following-active.svg',
  },
];

export function BottomDock({ ui, activeTab, onSelect }: BottomDockProps) {
  return (
    <nav className="zf-dock-wrap" aria-label={ui === 'am' ? 'ዋና ማውጫ' : 'Primary navigation'}>
      <div className="zf-dock">
        {ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`zf-dock-tab${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                triggerHaptic('select');
                onSelect(item.id);
              }}
            >
              <img
                src={active ? item.activeIcon : item.icon}
                alt=""
                width={22}
                height={22}
                style={{ display: 'block', flexShrink: 0 }}
              />
              <span lang={ui}>{ui === 'am' ? item.am : item.en}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
