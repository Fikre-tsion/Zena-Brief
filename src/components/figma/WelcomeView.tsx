'use client';

import { selectSourcesForTier, SOURCES, type FeedResponse, type Lang, type Story } from '@/lib/sources';
import { BOT_APP_URL, triggerHaptic } from '@/lib/telegram';
import { IconArrowRight } from './ModernIcons';

interface WelcomeViewProps {
  ui: Lang;
  feed: FeedResponse | null;
  loading: boolean;
  mandatory?: boolean;
  showTelegramLink?: boolean;
  resolveHeadline?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  onChangeUi: (next: Lang) => void;
  onGetStarted: () => void;
  onSkip: () => void;
  onPreviewStory: (story: Story) => void;
}

/**
 * 00a · Welcome screen — Keynote-grade flagship hierarchy:
 * Minimal EN/አማ pill → Levitating gradient-sparkle "Z" logo & wordmark →
 * Centered bilingual "Beyond the headline. / ከርዕሱ ባሻገር።" motto →
 * Luminous Addis Ababa skyline 16:9 card → Spectrum-harmonized CTA stack.
 * Zero color-mix() for Android 9–11 Telegram WebView compatibility.
 */
export function WelcomeView({
  ui,
  feed,
  mandatory = false,
  showTelegramLink = false,
  onChangeUi,
  onGetStarted,
  onSkip,
}: WelcomeViewProps) {
  const sourceCount =
    feed?.health.total ?? selectSourcesForTier(SOURCES, 'vertical', { includeDisabled: false }).length;
  const isAm = ui === 'am';

  return (
    <div className="zf-welcome-wrap zf-welcome-stage zf-view-enter">
      {/* Ambient aurora wash harmonized to the flagship "Z" palette */}
      <div className="zf-welcome-aurora" aria-hidden="true">
        <span className="zf-welcome-orb is-gold" />
        <span className="zf-welcome-orb is-coral" />
        <span className="zf-welcome-orb is-magenta" />
        <span className="zf-welcome-orb is-indigo" />
      </div>

      {/* Minimal Top Chrome — frosted bilingual switch */}
      <header className="zf-welcome-topbar">
        <div className="zf-lang-pill zf-welcome-lang" role="group" aria-label="Language">
          <button
            type="button"
            className={`zf-lang-seg${!isAm ? ' is-active' : ''}`}
            aria-pressed={!isAm}
            onClick={() => {
              triggerHaptic('select');
              onChangeUi('en');
            }}
          >
            EN
          </button>
          <button
            type="button"
            className={`zf-lang-seg${isAm ? ' is-active' : ''}`}
            aria-pressed={isAm}
            onClick={() => {
              triggerHaptic('select');
              onChangeUi('am');
            }}
            style={{ fontFamily: 'var(--font-ethiopic), sans-serif', fontSize: 13 }}
          >
            አማ
          </button>
        </div>
      </header>

      {/* Vertically balanced flagship showcase: Logo → Motto → Skyline Card */}
      <div className="zf-welcome-center">
        {/* #1 · Hero Flagship Logo */}
        <div className="zf-welcome-identity">
          <div className="zf-welcome-logo-stage" aria-hidden="true">
            <span className="zf-welcome-logo-aura" />

            {/* Crisp GPU-rotated concentric orbital halo (SVG avoids Android WebView mask bugs) */}
            <svg
              className="zf-welcome-logo-halo"
              viewBox="0 0 120 120"
              fill="none"
            >
              <defs>
                <linearGradient id="zf-z-halo-grad" x1="12" y1="108" x2="108" y2="12" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffb347" stopOpacity="0.72" />
                  <stop offset="34%" stopColor="#f15b35" stopOpacity="0.62" />
                  <stop offset="68%" stopColor="#d93870" stopOpacity="0.68" />
                  <stop offset="100%" stopColor="#4b6ee8" stopOpacity="0.76" />
                </linearGradient>
                <linearGradient id="zf-z-halo-inner" x1="104" y1="20" x2="16" y2="100" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#4b6ee8" stopOpacity="0.28" />
                  <stop offset="50%" stopColor="#d93870" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#ffb347" stopOpacity="0.28" />
                </linearGradient>
              </defs>
              <circle
                cx="60"
                cy="60"
                r="47"
                stroke="url(#zf-z-halo-inner)"
                strokeWidth="0.9"
              />
              <circle
                cx="60"
                cy="60"
                r="55"
                stroke="url(#zf-z-halo-grad)"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeDasharray="104 242"
              />
            </svg>

            {/* Levitating "Z" emblem with locked-on central sparkle glint */}
            <div className="zf-welcome-logo-float">
              <img
                src="/figma/zena-z-logo.png"
                alt=""
                width={74}
                height={74}
                className="zf-welcome-logo-img"
              />
              <svg
                className="zf-welcome-logo-glint"
                viewBox="0 0 24 24"
                fill="none"
              >
                <path
                  d="M12 1.8L13.95 10.05L22.2 12L13.95 13.95L12 22.2L10.05 13.95L1.8 12L10.05 10.05L12 1.8Z"
                  fill="currentColor"
                />
              </svg>
            </div>
          </div>

          <div className="zf-welcome-wordmark">
            {isAm ? (
              <>
                <span className="zf-welcome-brand-name zf-ethiopic" lang="am">ዜና ብሪፍ</span>
                <span className="zf-welcome-brand-dot" aria-hidden="true">·</span>
                <span className="zf-welcome-brand-pair" lang="en">Zena Brief</span>
              </>
            ) : (
              <>
                <span className="zf-welcome-brand-name" lang="en">Zena Brief</span>
                <span className="zf-welcome-brand-dot" aria-hidden="true">·</span>
                <span className="zf-welcome-brand-pair zf-ethiopic" lang="am">ዜና ብሪፍ</span>
              </>
            )}
          </div>
        </div>

        {/* #2 · Centered Bilingual Platform Motto */}
        <div className="zf-welcome-hero">
          {isAm ? (
            <div className="zf-welcome-titles">
              <h1 className="zf-welcome-headline zf-welcome-headline--am zf-ethiopic" lang="am">
                ከርዕሱ <em className="zf-welcome-grad">ባሻገር።</em>
              </h1>
              <p className="zf-welcome-motto-pair" lang="en">
                <span className="zf-welcome-slash" aria-hidden="true">/</span>
                <span>Beyond the headline.</span>
              </p>
            </div>
          ) : (
            <div className="zf-welcome-titles">
              <h1 className="zf-welcome-headline zf-welcome-headline--en" lang="en">
                Beyond the
                <br />
                <em className="zf-welcome-grad">headline.</em>
              </h1>
              <p className="zf-welcome-motto-pair zf-ethiopic" lang="am">
                <span className="zf-welcome-slash" aria-hidden="true">/</span>
                <span>ከርዕሱ ባሻገር።</span>
              </p>
            </div>
          )}

          <p className="zf-welcome-sub" lang={ui}>
            {isAm
              ? `የኢትዮጵያ ንግድ፣ ገበያ እና የብሔራዊ ባንክ መግለጫዎች — ከ${sourceCount} ምንጮች ተጣርተው።`
              : `Ethiopia’s business, market & NBE briefings — cross-checked across ${sourceCount} sources.`}
          </p>
        </div>

        {/* #3 · Pure Cinema Addis Ababa Skyline Card with "Z"-Harmonized Iridescent Rim */}
        <div className="zf-welcome-showcase">
          <div className="zf-welcome-card-glow" aria-hidden="true" />
          <div className="zf-welcome-frame">
            <div className="zf-welcome-card zf-welcome-card--luxe">
              <div className="zf-welcome-media-wrap">
                <img
                  src="/figma/welcome-skyline.jpg"
                  alt="Addis Ababa skyline illuminated with warm editorial signal waves"
                  className="zf-welcome-skyline-img"
                />
                <div className="zf-welcome-vignette" aria-hidden="true" />
                <span className="zf-welcome-live-pill">
                  <span className="zf-desk-dot zf-desk-dot--glow" aria-hidden="true" />
                  <span>
                    {isAm
                      ? `${sourceCount} የተረጋገጡ ምንጮች · ቀጥታ`
                      : `${sourceCount} VERIFIED SOURCES · LIVE`}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* #4 · Tactile Action Stack */}
      <div className="zf-welcome-actions">
        <div className="zf-welcome-cta-wrap">
          <span className="zf-welcome-cta-glow" aria-hidden="true" />
          <button
            type="button"
            className="zf-cta-pill zf-welcome-cta"
            onClick={() => {
              triggerHaptic('medium');
              onGetStarted();
            }}
          >
            <span className="zf-welcome-cta-sheen" aria-hidden="true" />
            <span className="zf-welcome-cta-label">
              {isAm ? 'ይጀምሩ' : 'Get Started'}
            </span>
            <IconArrowRight size={17} className="zf-welcome-cta-arrow" />
          </button>
        </div>

        {showTelegramLink && (
          <a
            href={BOT_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="zf-welcome-tg-link"
          >
            <span>
              {isAm ? 'በቴሌግራም ይክፈቱ · @ZenaBriefBot' : 'Open in Telegram · @ZenaBriefBot'}
            </span>
          </a>
        )}

        {!mandatory && (
          <button
            type="button"
            className="zf-btn-reset zf-welcome-skip"
            onClick={() => {
              triggerHaptic('light');
              onSkip();
            }}
          >
            {isAm ? 'ወደ መተግበሪያው ተመለስ' : 'Back to app'}
          </button>
        )}
      </div>
    </div>
  );
}
