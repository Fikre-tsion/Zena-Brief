'use client';

import type { FeedResponse, Lang, Story } from '@/lib/sources';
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
 * 00a · Welcome screen — bespoke Addis Ababa skyline artwork
 * (public/figma/welcome-skyline.jpg), bilingual "Beyond the headline. / ከርዕሱ ባሻገር።"
 * motto, and Gemini-inspired iridescent aurora & border glow.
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
  const sourceCount = feed?.health.total ?? 13;
  const isAm = ui === 'am';

  return (
    <div className="zf-welcome-wrap zf-welcome-stage zf-view-enter">
      {/* Ambient Gemini-style aurora wash behind the Welcome canvas */}
      <div className="zf-welcome-aurora" aria-hidden="true">
        <span className="zf-welcome-orb is-sapphire" />
        <span className="zf-welcome-orb is-violet" />
        <span className="zf-welcome-orb is-amber" />
        <span className="zf-welcome-orb is-coral" />
      </div>

      {/* Top Brand + Bilingual Toggle */}
      <header className="zf-welcome-topbar">
        <span className="zf-welcome-brand-mark" aria-hidden="true">
          <img
            src="/figma/zena-logo-mark.png"
            alt=""
            width={30}
            height={30}
            style={{ display: 'block', flexShrink: 0 }}
          />
        </span>
        <span className="zf-welcome-brand-name">Zena Brief</span>
        <span className="zf-ethiopic zf-welcome-brand-am">ዜና ብሪፍ</span>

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

      {/* Flagship Bilingual Motto: Beyond the headline. / ከርዕሱ ባሻገር። */}
      <div className="zf-welcome-hero">
        {isAm ? (
          <div className="zf-welcome-titles">
            <h1 className="zf-welcome-headline zf-welcome-headline--am zf-ethiopic" lang="am">
              ከርዕሱ{' '}
              <em className="zf-welcome-grad">ባሻገር።</em>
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
            : `Ethiopia’s business, market, and NBE briefings — cross-checked across ${sourceCount} sources.`}
        </p>
      </div>

      {/* Pure Cinema Addis Ababa Skyline Card with Gemini-Style Iridescent Rim */}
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
                    ? `${sourceCount} ይፋዊና የዜና ምንጮች · ቀጥታ`
                    : `${sourceCount} ETHIOPIAN SOURCES · LIVE`}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Actions */}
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
