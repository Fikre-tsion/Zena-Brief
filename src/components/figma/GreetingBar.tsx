'use client';

import type { Lang } from '@/lib/sources';
import { IconHeadphones } from './ModernIcons';

interface GreetingBarProps {
  ui: Lang;
  greeting: string;
  firstName: string | null;
  ethDate?: string;
  proPreview: boolean;
  onListenTopFive?: () => void;
  audioPlaying?: boolean;
}

/**
 * Dedicated full-width greeting section directly above the story rings.
 * Always displays a name slot: the real Telegram `first_name` when present,
 * or the honest generic role label ("Reader" / "አንባቢ") outside Telegram.
 * Pairs seamlessly with a compact 1-tap "Listen 5" audio briefing pill
 * for blind, low-vision, and walking users without adding vertical height.
 */
export function GreetingBar({
  ui,
  greeting,
  firstName,
  ethDate,
  proPreview,
  onListenTopFive,
  audioPlaying = false,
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
      <div className="zf-greeting-main-row">
        <h2 className="zf-greeting-title" lang={ui}>
          {displayName}
          <span className={dotClass} aria-hidden="true">
            .
          </span>
        </h2>

        {onListenTopFive && (
          <button
            type="button"
            className={`zf-listen-chip${audioPlaying ? ' is-live' : ''}`}
            onClick={onListenTopFive}
            aria-pressed={audioPlaying}
            aria-label={
              audioPlaying
                ? ui === 'am'
                  ? 'የድምፅ ማጠቃለያ እየተጫወተ ነው — ማጫወቻውን ክፈት'
                  : 'Audio briefing playing — open Walking Mode'
                : ui === 'am'
                  ? 'የዕለቱን አምስት ዜናዎች በድምፅ ያዳምጡ'
                  : 'Listen to Top 5 daily briefing hands-free'
            }
          >
            {audioPlaying ? (
              <span className="zf-wave is-live is-compact" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              <IconHeadphones size={13.5} />
            )}
            <span lang={ui}>
              {audioPlaying
                ? ui === 'am'
                  ? 'በመጫወት ላይ'
                  : 'Playing'
                : ui === 'am'
                  ? 'ያዳምጡ'
                  : 'Listen 5'}
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
