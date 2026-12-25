'use client';

import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';

interface UpgradePillProps {
  ui: Lang;
  proPreview: boolean;
  /** Compact mode (`✦ Pro`) for crowded headers; full mode (`✦ Upgrade`) when space permits. */
  variant?: 'compact' | 'full';
  onClick: () => void;
}

/**
 * Persistent Gemini / ChatGPT-inspired Upgrade capsule tailored natively to
 * Zena Brief's obsidian + warm-ember editorial palette. Zero color-mix().
 */
export function UpgradePill({
  ui,
  proPreview,
  variant = 'compact',
  onClick,
}: UpgradePillProps) {
  const isAm = ui === 'am';
  const label = proPreview
    ? isAm
      ? 'ፕሮ'
      : 'Pro'
    : variant === 'full'
      ? isAm
        ? 'ፕሮ ያድጉ'
        : 'Upgrade'
      : isAm
        ? 'ፕሮ'
        : 'Pro';

  return (
    <button
      type="button"
      className={`zf-upgrade-pill${proPreview ? ' is-active' : ''}`}
      onClick={() => {
        triggerHaptic('select');
        onClick();
      }}
      aria-label={
        proPreview
          ? isAm
            ? 'የፕሮ እቅድ ያስተዳድሩ'
            : 'Manage Pro plan'
          : isAm
            ? 'ወደ ፕሮ ያድጉ'
            : 'Upgrade to Pro'
      }
    >
      <span className="zf-upgrade-pill-sheen" aria-hidden="true" />
      <svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="zf-upgrade-pill-star"
      >
        <path
          d="M12 2.4c.38 5.2 4.4 9.22 9.6 9.6-5.2.38-9.22 4.4-9.6 9.6-.38-5.2-4.4-9.22-9.6-9.6 5.2-.38 9.22-4.4 9.6-9.6Z"
          fill="currentColor"
        />
      </svg>
      <span className="zf-upgrade-pill-label" lang={ui}>
        {label}
      </span>
    </button>
  );
}
