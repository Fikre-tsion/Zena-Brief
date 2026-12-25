'use client';

import type { FeedResponse, Lang, Story } from '@/lib/sources';
import { BOT_APP_URL, triggerHaptic } from '@/lib/telegram';
import { IconArrowRight, IconLayers, IconShield, IconSparkle } from './ModernIcons';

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
 * 00a · Welcome screen — uses our bespoke Zena Brief brand banner image
 * (public/figma/welcome-banner.jpg) and upgraded marketing-forward bilingual motto.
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

  return (
    <div className="zf-welcome-wrap zf-view-enter">
      {/* Top Brand + Bilingual Toggle */}
      <header style={{ display: 'flex', alignItems: 'center', gap: 9, paddingTop: 4 }}>
        <img
          src="/figma/solar-disc-v2.svg"
          alt="Zena Brief"
          width={29}
          height={29}
          style={{ display: 'block', flexShrink: 0 }}
        />
        <span
          style={{
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: '-0.85px',
            color: 'var(--ink)',
            lineHeight: 1,
          }}
        >
          Zena Brief
        </span>
        <span
          className="zf-ethiopic"
          style={{
            fontSize: 13.5,
            color: 'var(--mute)',
            whiteSpace: 'nowrap',
            marginRight: 'auto',
          }}
        >
          ዜና ብሪፍ
        </span>

        <div className="zf-lang-pill" role="group" aria-label="Language">
          <button
            type="button"
            className={`zf-lang-seg${ui === 'en' ? ' is-active' : ''}`}
            aria-pressed={ui === 'en'}
            onClick={() => {
              triggerHaptic('select');
              onChangeUi('en');
            }}
          >
            EN
          </button>
          <button
            type="button"
            className={`zf-lang-seg${ui === 'am' ? ' is-active' : ''}`}
            aria-pressed={ui === 'am'}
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

      {/* Upgraded Editorial Marketing Motto */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
        {ui === 'am' ? (
          <h1
            className="zf-welcome-headline zf-ethiopic"
            lang="am"
            style={{ fontSize: 31, lineHeight: '45px' }}
          >
            ከሁሉም ምንጮች።
            <br />
            አንድ የተረጋገጠ ዜና።
            <br />
            <em>ያለ ጫጫታ።</em>
          </h1>
        ) : (
          <h1 className="zf-welcome-headline" lang="en" style={{ fontSize: 40, lineHeight: '42px' }}>
            Every outlet.
            <br />
            One verified story.
            <br />
            <em>Zero noise.</em>
          </h1>
        )}
        <p
          style={{
            margin: 0,
            fontSize: 15,
            lineHeight: ui === 'am' ? '24px' : '22px',
            color: 'var(--body)',
            maxWidth: 332,
          }}
          lang={ui}
        >
          {ui === 'am'
            ? 'የኢትዮጵያ ንግድ፣ ገበያ እና የብሔራዊ ባንክ መግለጫዎች — በአማርኛ እና በእንግሊዝኛ ተጣርተው።'
            : 'Ethiopia’s business, market, and NBE briefings — cross-checked in English and Amharic.'}
        </p>
      </div>

      {/* Bespoke Brand Banner Card (NOT a random live news photo!) */}
      <div style={{ position: 'relative' }}>
        <div className="zf-welcome-card" style={{ position: 'relative', zIndex: 2 }}>
          <div style={{ position: 'relative', aspectRatio: '16 / 9.2', overflow: 'hidden', backgroundColor: '#181715' }}>
            <img
              src="/figma/welcome-banner.jpg"
              alt="Zena Brief — Addis Ababa editorial signal horizon"
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center center',
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(24,23,21,0.08) 0%, rgba(24,23,21,0.18) 55%, rgba(24,23,21,0.78) 100%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                left: 14,
                bottom: 12,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 10px',
                borderRadius: 99,
                backgroundColor: 'rgba(23, 23, 20, 0.82)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#f8f7f4',
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: '0.7px',
              }}
            >
              <span className="zf-desk-dot" aria-hidden="true" />
              <span>
                {ui === 'am'
                  ? `${sourceCount} ይፋዊና የዜና ምንጮች · ቀጥታ`
                  : `${sourceCount} ETHIOPIAN SOURCES · LIVE`}
              </span>
            </span>
          </div>

          {/* Crisp 3-pillar value bar inside the brand card */}
          <div
            style={{
              padding: '13px 14px',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 8,
            }}
          >
            {[
              {
                icon: <IconLayers size={14} style={{ color: 'var(--link)' }} />,
                en: 'Clustered',
                am: 'የተጣመረ',
              },
              {
                icon: <IconSparkle size={14} style={{ color: 'var(--link)' }} />,
                en: 'EN ↔ አማ',
                am: 'አማ ↔ EN',
              },
              {
                icon: <IconShield size={14} style={{ color: 'var(--green-ink)' }} />,
                en: 'Grounded AI',
                am: 'በምንጭ AI',
              },
            ].map((item) => (
              <div
                key={item.en}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'var(--ink)',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.icon}
                <span>{ui === 'am' ? item.am : item.en}</span>
              </div>
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          style={{
            margin: '-6px 18px 0',
            height: 12,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
            backgroundColor: 'var(--soft)',
            position: 'relative',
            zIndex: 1,
          }}
        />
      </div>

      {/* Bottom Actions */}
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
        <button
          type="button"
          className="zf-cta-pill"
          onClick={() => {
            triggerHaptic('medium');
            onGetStarted();
          }}
        >
          <span>{ui === 'am' ? 'ይጀምሩ' : 'Get Started'}</span>
          <IconArrowRight size={17} />
        </button>

        {showTelegramLink && (
          <a
            href={BOT_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              minHeight: 40,
              padding: '0 16px',
              borderRadius: 99,
              border: '1px solid var(--stroke)',
              backgroundColor: 'var(--card)',
              color: 'var(--ink)',
              fontSize: 13.5,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            <span>
              {ui === 'am' ? 'በቴሌግራም ይክፈቱ · @ZenaBriefBot' : 'Open in Telegram · @ZenaBriefBot'}
            </span>
          </a>
        )}

        {!mandatory && (
          <button
            type="button"
            className="zf-btn-reset"
            style={{
              minHeight: 40,
              fontSize: 14.5,
              fontWeight: 600,
              color: 'var(--ink)',
              textAlign: 'center',
            }}
            onClick={() => {
              triggerHaptic('light');
              onSkip();
            }}
          >
            {ui === 'am' ? 'ወደ መተግበሪያው ተመለስ' : 'Back to app'}
          </button>
        )}
      </div>
    </div>
  );
}
