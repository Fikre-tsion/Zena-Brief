'use client';

import { useState } from 'react';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';

interface ProfileBadgeButtonProps {
  ui: Lang;
  firstName: string | null;
  photoUrl: string | null;
  proPreview: boolean;
  onClick: () => void;
}

/**
 * Telegram profile avatar button with a clean `FREE` badge or a glowing
 * Gemini-Pro-inspired multi-spectrum iridescent ring and `PRO` pill.
 * Zero color-mix() for Android 9–11 Telegram WebView compatibility.
 */
export function ProfileBadgeButton({
  ui,
  firstName,
  photoUrl,
  proPreview,
  onClick,
}: ProfileBadgeButtonProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = Boolean(photoUrl && failedSrc !== photoUrl);
  const initial = firstName?.trim() ? firstName.trim().slice(0, 1).toUpperCase() : null;
  const isAm = ui === 'am';

  const tierLabel = proPreview ? (isAm ? 'ፕሮ' : 'PRO') : isAm ? 'ነጻ' : 'FREE';
  const ariaLabel = proPreview
    ? isAm
      ? `${firstName ? `${firstName} — ` : ''}ፕሮ መለያ፡ እቅድ ያስተዳድሩ`
      : `${firstName ? `${firstName} — ` : ''}Pro account, manage plan`
    : isAm
      ? `${firstName ? `${firstName} — ` : ''}ነጻ መለያ፡ ወደ ፕሮ ያድጉ`
      : `${firstName ? `${firstName} — ` : ''}Free account, upgrade to Pro`;

  return (
    <button
      type="button"
      className={`zf-profile-btn${proPreview ? ' is-pro' : ''}`}
      onClick={() => {
        triggerHaptic('select');
        onClick();
      }}
      aria-label={ariaLabel}
    >
      <span className="zf-avatar-stage" aria-hidden="true">
        {proPreview && <span className="zf-avatar-halo" />}
        <span className="zf-avatar-inner-ring">
          <span className="zf-avatar-circle">
            {showPhoto ? (
              <img
                src={photoUrl!}
                alt=""
                width={34}
                height={34}
                referrerPolicy="no-referrer"
                decoding="async"
                className="zf-avatar-img"
                onError={() => setFailedSrc(photoUrl)}
              />
            ) : initial ? (
              <span className="zf-avatar-initial" lang={ui}>
                {initial}
              </span>
            ) : (
              <svg
                width={17}
                height={17}
                viewBox="0 0 24 24"
                fill="none"
                className="zf-avatar-glyph"
                aria-hidden="true"
              >
                <circle cx={12} cy={8.5} r={3.6} stroke="currentColor" strokeWidth={1.9} />
                <path
                  d="M5.4 19.2c1.1-3.1 3.7-4.8 6.6-4.8s5.5 1.7 6.6 4.8"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  strokeLinecap="round"
                />
              </svg>
            )}
          </span>
        </span>
      </span>

      <span className={`zf-avatar-badge${proPreview ? ' is-pro' : ' is-free'}`} lang={ui}>
        {proPreview && <span className="zf-avatar-badge-sheen" aria-hidden="true" />}
        <span className="zf-avatar-badge-text">{tierLabel}</span>
      </span>
    </button>
  );
}
