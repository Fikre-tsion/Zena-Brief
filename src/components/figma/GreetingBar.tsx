'use client';

import type { Lang } from '@/lib/sources';

interface GreetingBarProps {
  ui: Lang;
  greeting: string;
  firstName: string | null;
  ethDate?: string;
  proPreview: boolean;
}

/**
 * Dedicated full-width greeting section directly above the story rings.
 * Always displays a name slot: the real Telegram `first_name` when present,
 * or the honest generic role label ("Reader" / "አንባቢ") outside Telegram.
 * Never drops or truncates the name.
 */
export function GreetingBar({
  ui,
  greeting,
  firstName,
  ethDate,
  proPreview,
}: GreetingBarProps) {
  const displayName = firstName?.trim() || (ui === 'am' ? 'አንባቢ' : 'Reader');
  const dotClass = proPreview ? 'zf-pro-dot' : 'zf-page-dot';

  return (
    <section
      className={`zf-greeting-section${proPreview ? ' is-pro' : ''}`}
      aria-label={ui === 'am' ? 'ሰላምታ' : 'Personal greeting'}
    >
      <div className="zf-greeting-top-row">
        <p className="zf-greeting-eyebrow" lang={ui} suppressHydrationWarning>
          {ui === 'am' ? `${greeting}፣` : `${greeting},`}
        </p>
        {ethDate && (
          <span className="zf-greeting-eth-date" lang="am" suppressHydrationWarning>
            {ethDate}
          </span>
        )}
      </div>
      <h2 className="zf-greeting-title" lang={ui}>
        {displayName}
        <span className={dotClass} aria-hidden="true">
          .
        </span>
      </h2>
    </section>
  );
}
