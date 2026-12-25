'use client';

import type { CSSProperties } from 'react';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconBarChart, IconBookmarks, IconHome, IconNewspaper, IconSparkle } from './ModernIcons';

export type FigmaTab = 'for-you' | 'headlines' | 'markets' | 'ask' | 'following';

interface BottomDockProps {
  ui: Lang;
  activeTab: FigmaTab;
  onSelect: (tab: FigmaTab) => void;
}

const ITEMS: ReadonlyArray<{
  id: FigmaTab;
  en: string;
  am: string;
  index: number;
}> = [
  { id: 'for-you', en: 'For You', am: 'ለእርስዎ', index: 0 },
  { id: 'headlines', en: 'News', am: 'ዜና', index: 1 },
  { id: 'markets', en: 'Markets', am: 'ገበያ', index: 2 },
  { id: 'ask', en: 'Ask AI', am: 'ይጠይቁ', index: 3 },
  { id: 'following', en: 'More', am: 'ሌሎች', index: 4 },
];

function renderIcon(id: FigmaTab, filled: boolean, size: number) {
  switch (id) {
    case 'for-you':
      return <IconHome size={size} filled={filled} />;
    case 'headlines':
      return <IconNewspaper size={size} filled={filled} />;
    case 'markets':
      return <IconBarChart size={size} />;
    case 'ask':
      return <IconSparkle size={size} filled={filled} />;
    case 'following':
      return <IconBookmarks size={size} filled={filled} />;
  }
}

/**
 * Petite GPU-composited liquid-notch floating bottom taskbar modeled closely on the
 * white cradle-notch reference: small 40px orb, tight icons snug above labels,
 * zero layout thrashing (both notch and orb ride identical translate3d layers).
 */
export function BottomDock({ ui, activeTab, onSelect }: BottomDockProps) {
  const activeItem = ITEMS.find((it) => it.id === activeTab) ?? ITEMS[0];

  return (
    <nav className="zf-dock-wrap" aria-label={ui === 'am' ? 'ዋና ማውጫ' : 'Primary navigation'}>
      <div
        className="zf-liquid-dock"
        style={{ '--tab-index': activeItem.index } as CSSProperties}
      >
        {/* Clipped curved white/dark ribbon with snug concave scoop valley */}
        <div className="zf-notch-clip" aria-hidden="true">
          <div className="zf-glide-track">
            <div className="zf-notch-carrier">
              <svg
                className="zf-notch-svg"
                width="920"
                height="58"
                viewBox="0 0 920 58"
                fill="none"
              >
                <path
                  d="M 0 0 L 420 0 C 432 0, 438 30, 460 30 C 482 30, 488 0, 500 0 L 920 0 L 920 58 L 0 58 Z"
                  className="zf-notch-fill"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Petite 40px elevated circular orb locked to the same GPU glide layer */}
        <div className="zf-glide-track zf-orb-layer" aria-hidden="true">
          <div className="zf-orb-carrier">
            <div className="zf-dock-orb">
              <span key={activeTab} className="zf-dock-orb-icon">
                {renderIcon(activeTab, true, 16)}
              </span>
            </div>
          </div>
        </div>

        {/* Compact interactive tabs with tight icon-to-label attachment */}
        <div className="zf-dock-row">
          {ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`zf-liquid-tab${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  triggerHaptic('select');
                  onSelect(item.id);
                }}
              >
                <span className="zf-liquid-tab-icon" aria-hidden="true">
                  {renderIcon(item.id, false, 15.5)}
                </span>
                <span className="zf-liquid-tab-label" lang={ui}>
                  {ui === 'am' ? item.am : item.en}
                </span>
              </button>
            );
          })}
        </div>

        {/* Subtle gesture indicator bar */}
        <span className="zf-dock-indicator" aria-hidden="true" />
      </div>
    </nav>
  );
}
