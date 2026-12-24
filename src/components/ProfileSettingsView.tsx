'use client';

import { getCopy } from '@/lib/i18n';
import type { ProProvider, ThemePreference } from '@/lib/prefs';
import {
  REGULATORS,
  TOPICS,
  type FeedResponse,
  type Lang,
  type Regulator,
  type Topic,
} from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowLeft,
  IconCheck,
  IconCheckCircle,
  IconChevronRight,
  IconShieldCheck,
} from './Icons';

interface ProfileSettingsViewProps {
  ui: Lang;
  firstName: string | null;
  username: string | null;
  isTelegram: boolean;
  theme: ThemePreference;
  followedTopics: readonly Topic[];
  followedRegulators: readonly Regulator[];
  proPreview: boolean;
  proProvider?: ProProvider;
  feed: FeedResponse | null;
  onBack: () => void;
  onChangeUi: (next: Lang) => void;
  onChangeTheme: (next: ThemePreference) => void;
  onToggleTopic: (topic: Topic) => void;
  onToggleRegulator: (reg: Regulator) => void;
  onOpenHealth: () => void;
  onOpenCheckout: (provider: ProProvider) => void;
  onDeactivatePro: () => void;
}

const PREF_TOPICS: readonly Topic[] = TOPICS.filter((topic) => topic !== 'other');

function getInitials(name: string | null): string {
  if (!name?.trim()) return 'TR';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${Array.from(parts[0])[0] ?? ''}${Array.from(parts[1])[0] ?? ''}`.toUpperCase();
  }
  return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
}

export function ProfileSettingsView({
  ui,
  firstName,
  username,
  isTelegram,
  theme,
  followedTopics,
  followedRegulators,
  proPreview,
  proProvider,
  feed,
  onBack,
  onChangeUi,
  onChangeTheme,
  onToggleTopic,
  onToggleRegulator,
  onOpenHealth,
  onOpenCheckout,
  onDeactivatePro,
}: ProfileSettingsViewProps) {
  const t = getCopy(ui);
  const topicSet = new Set(followedTopics);
  const regSet = new Set(followedRegulators);
  const liveCount = feed?.health.live ?? 0;
  const totalCount = feed?.health.total ?? 13;
  const providerLabel =
    proProvider === 'chapa' ? t.checkout.providerChapa : t.checkout.providerTelebirr;

  return (
    <div style={{ backgroundColor: 'var(--zb-surface)', minHeight: '100dvh' }}>
      <div className="zb-detail-header">
        <button
          type="button"
          className="zb-detail-back zb-press"
          onClick={() => {
            triggerHaptic('light');
            onBack();
          }}
        >
          <IconArrowLeft size={19} />
          <span lang={ui}>{t.profile.title}</span>
        </button>
      </div>

      <div className="zb-narrow-page">
        <div className="zb-page">
          {/* Zero-login Telegram Reader Identity */}
          <section className="zb-profile-hero">
            <span className="zb-profile-avatar" aria-hidden="true">
              {getInitials(firstName)}
            </span>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--zb-on-surface)' }}>
                {firstName || t.profile.readerFallback}
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--zb-on-surface-variant)' }} lang={ui}>
                {isTelegram ? t.profile.connectedTg(username ?? undefined) : t.profile.browserGuest}
              </p>
            </div>
          </section>

          {/* Language & Appearance Preferences */}
          <section className="zb-panel-list">
            <div
              className="zb-panel-row"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
            >
              <div>
                <h2 className="zb-section-title" style={{ fontSize: 14.5 }} lang={ui}>
                  {t.profile.languageTitle}
                </h2>
                <p className="zb-section-sub" lang={ui}>
                  {t.profile.languageDesc}
                </p>
              </div>
              <div className="zb-lang-tabs" role="tablist" aria-label={t.profile.languageTitle}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ui === 'en'}
                  className={`zb-lang-tab zb-press${ui === 'en' ? ' is-active' : ''}`}
                  onClick={() => {
                    triggerHaptic('select');
                    onChangeUi('en');
                  }}
                >
                  EN
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={ui === 'am'}
                  lang="am"
                  className={`zb-lang-tab zb-ethiopic zb-press${ui === 'am' ? ' is-active' : ''}`}
                  onClick={() => {
                    triggerHaptic('select');
                    onChangeUi('am');
                  }}
                >
                  አማርኛ
                </button>
              </div>
            </div>

            <div
              className="zb-panel-row"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
            >
              <div>
                <h2 className="zb-section-title" style={{ fontSize: 14.5 }} lang={ui}>
                  {t.profile.appearanceTitle}
                </h2>
                <p className="zb-section-sub" lang={ui}>
                  {t.profile.appearanceDesc}
                </p>
              </div>
              <div className="zb-seg" role="radiogroup" aria-label={t.profile.appearanceTitle}>
                {(
                  [
                    { id: 'system', label: t.profile.themeSystem },
                    { id: 'light', label: t.profile.themeLight },
                    { id: 'dark', label: t.profile.themeDark },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={theme === opt.id}
                    className={`zb-seg-btn${theme === opt.id ? ' is-active' : ''}`}
                    onClick={() => {
                      triggerHaptic('select');
                      onChangeTheme(opt.id);
                    }}
                    lang={ui}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Followed Topics & Regulators */}
          <section className="zb-panel-card">
            <div>
              <h2 className="zb-section-title" style={{ fontSize: 14.5 }} lang={ui}>
                {t.profile.followedTopicsTitle}
              </h2>
              <p className="zb-section-sub" lang={ui}>
                {t.profile.followedTopicsDesc}
              </p>
            </div>
            <div className="zb-pref-chips">
              {PREF_TOPICS.map((topic) => {
                const active = topicSet.has(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    className="zb-pref-chip zb-press"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('select');
                      onToggleTopic(topic);
                    }}
                    lang={ui}
                  >
                    {active && <IconCheck size={13} />}
                    <span>{t.filters.topics[topic]}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ paddingTop: 10, borderTop: '1px solid var(--zb-outline)' }}>
              <h2 className="zb-section-title" style={{ fontSize: 14.5 }} lang={ui}>
                {t.profile.followedRegulatorsTitle}
              </h2>
              <p className="zb-section-sub" style={{ marginBottom: 8 }} lang={ui}>
                {t.profile.followedRegulatorsDesc}
              </p>
              <div className="zb-pref-chips">
                {REGULATORS.map((reg) => {
                  const active = regSet.has(reg);
                  return (
                    <button
                      key={reg}
                      type="button"
                      className="zb-pref-chip is-official zb-press"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('select');
                        onToggleRegulator(reg);
                      }}
                    >
                      <IconShieldCheck size={13} />
                      <span>{reg}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Source Health Diagnostics */}
          <section className="zb-panel-list">
            <button
              type="button"
              className="zb-panel-row"
              style={{
                width: '100%',
                border: 0,
                background: 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                textAlign: 'left',
                cursor: 'pointer',
              }}
              onClick={() => {
                triggerHaptic('light');
                onOpenHealth();
              }}
            >
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--zb-on-surface)' }} lang={ui}>
                  {t.profile.sourceHealthTitle}
                </div>
                <div className="zb-story-time">
                  {t.sourceHealth.subtitle(liveCount, totalCount)}
                </div>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--zb-primary)' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }} lang={ui}>
                  {t.profile.sourceHealthAction}
                </span>
                <IconChevronRight size={16} />
              </div>
            </button>
          </section>

          {/* Subscription Tiers (Honest Simulation) */}
          <section className="zb-section">
            <div>
              <h2 className="zb-section-title" lang={ui}>
                {t.profile.plansTitle}
              </h2>
              <p className="zb-section-sub" lang={ui}>
                {t.profile.plansSubtitle}
              </p>
            </div>

            <div className="zb-notice is-warning" role="note">
              <div className="zb-notice-lead">
                <IconShieldCheck size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                <span lang={ui}>{t.profile.simulationBanner}</span>
              </div>
            </div>

            {proPreview && (
              <div
                className="zb-notice"
                style={{ alignItems: 'center' }}
                role="status"
              >
                <div className="zb-notice-lead" style={{ alignItems: 'center' }}>
                  <IconCheckCircle size={17} />
                  <strong lang={ui}>{t.profile.activeStatus(providerLabel)}</strong>
                </div>
                <button
                  type="button"
                  className="zb-notice-action"
                  onClick={() => {
                    triggerHaptic('light');
                    onDeactivatePro();
                  }}
                >
                  {t.profile.switchFree}
                </button>
              </div>
            )}

            <article className="zb-tier-card">
              <div className="zb-section-head">
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.profile.tierFree}</h3>
                  <p className="zb-tier-price">
                    0 ETB <small>/ {ui === 'am' ? 'ወር' : 'mo'}</small>
                  </p>
                </div>
                {!proPreview && <span className="zb-badge zb-badge-neutral">{t.profile.currentPlan}</span>}
              </div>
              <p className="zb-section-sub" lang={ui}>
                {ui === 'am'
                  ? '13 ምንጮች · ዋና 5 እና ሙሉ ሽፋን · በቀን 3 የAsk Zena ጥያቄዎች'
                  : '13 public sources · Full Coverage comparison · 3 Ask Zena queries / day'}
              </p>
            </article>

            <article className="zb-tier-card is-featured">
              <div className="zb-section-head">
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.profile.tierPro}</h3>
                  <p className="zb-tier-price">
                    200 ETB <small>/ {ui === 'am' ? 'ወር · የታቀደ' : 'mo · planned'}</small>
                  </p>
                </div>
                <span className="zb-badge zb-badge-topic">{t.profile.featured}</span>
              </div>
              <p className="zb-section-sub" lang={ui}>
                {ui === 'am'
                  ? 'ያልተገደበ Ask Zena · የNBE/ECMA/ESX ቅድሚያ ማሳወቂያ · የመሳሪያ ማመሳሰል'
                  : 'Unlimited Ask Zena · NBE/ECMA/ESX regulator highlights · Cross-device sync'}
              </p>
              {!proPreview && (
                <div className="zb-tier-ctas">
                  <button
                    type="button"
                    className="zb-btn-primary zb-press"
                    style={{ fontSize: 13, padding: '0 10px' }}
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenCheckout('telebirr');
                    }}
                  >
                    {t.profile.previewTelebirr}
                  </button>
                  <button
                    type="button"
                    className="zb-btn-secondary zb-press"
                    style={{ fontSize: 13, padding: '0 10px' }}
                    onClick={() => {
                      triggerHaptic('light');
                      onOpenCheckout('chapa');
                    }}
                  >
                    {t.profile.previewChapa}
                  </button>
                </div>
              )}
            </article>

            <article className="zb-tier-card">
              <div className="zb-section-head">
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.profile.tierEnterprise}</h3>
                  <p className="zb-tier-price" style={{ fontSize: 17 }}>
                    8,000–15,000 ETB <small>/ {ui === 'am' ? 'ወር · የታቀደ' : 'mo · planned'}</small>
                  </p>
                </div>
                <span className="zb-badge zb-badge-neutral">{t.profile.teams}</span>
              </div>
              <p className="zb-section-sub" lang={ui}>
                {t.profile.enterpriseNote}
              </p>
            </article>
          </section>

          {/* About & Privacy */}
          <section className="zb-panel-list">
            <div className="zb-panel-row" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong style={{ fontSize: 14, color: 'var(--zb-on-surface)' }} lang={ui}>
                {t.profile.aboutTitle}
              </strong>
              <p className="zb-section-sub" style={{ lineHeight: 1.5 }} lang={ui}>
                {t.profile.aboutBody}
              </p>
            </div>
            <div className="zb-panel-row" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong style={{ fontSize: 14, color: 'var(--zb-on-surface)' }} lang={ui}>
                {t.profile.privacyTitle}
              </strong>
              <p className="zb-section-sub" style={{ lineHeight: 1.5 }} lang={ui}>
                {t.profile.privacyBody}
              </p>
            </div>
          </section>

          <p
            style={{
              margin: 0,
              textAlign: 'center',
              fontSize: 11.5,
              lineHeight: 1.5,
              color: 'var(--zb-on-surface-variant)',
            }}
            lang={ui}
          >
            {t.profile.transparencyFooter}
          </p>
        </div>
      </div>
    </div>
  );
}
