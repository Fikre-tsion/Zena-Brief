'use client';

import { getCopy } from '@/lib/i18n';
import type { ProProvider } from '@/lib/prefs';
import { REGULATORS, type Lang, type Regulator } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconCheck,
  IconCheckCircle,
  IconCrown,
  IconShieldCheck,
} from './Icons';

interface ProPreviewViewProps {
  ui: Lang;
  proPreview: boolean;
  proProvider?: ProProvider;
  followedRegulators: readonly Regulator[];
  onToggleRegulator: (reg: Regulator) => void;
  onOpenCheckout: (provider: ProProvider) => void;
  onDeactivate: () => void;
}

export function ProPreviewView({
  ui,
  proPreview,
  proProvider,
  followedRegulators,
  onToggleRegulator,
  onOpenCheckout,
  onDeactivate,
}: ProPreviewViewProps) {
  const t = getCopy(ui);
  const followedSet = new Set(followedRegulators);
  const providerLabel =
    proProvider === 'chapa'
      ? t.pro.providerChapa
      : t.pro.providerTelebirr;

  return (
    <section className="zb-view" aria-label={t.pro.title}>
      <div className="zb-view-header">
        <div>
          <h1 className="zb-view-title" lang={ui}>
            {t.pro.title}
          </h1>
          <p className="zb-view-subtitle" lang={ui}>
            {t.pro.subtitle}
          </p>
        </div>
        <span className="zb-provenance-pill is-ai" lang={ui}>
          <IconCrown size={12} />
          {t.pro.badge}
        </span>
      </div>

      {/* Honest Hackathon MVP Simulation banner — zero fake payment claims */}
      <div className="zb-amber-banner" role="note" style={{ marginTop: 0 }}>
        <div className="zb-amber-banner-body">
          <IconShieldCheck size={16} style={{ marginTop: 1, flexShrink: 0 }} />
          <span lang={ui}>
            {ui === 'am'
              ? 'የሃካቶን MVP ማሳያ — 0 ብር አይከፈልም። እውነተኛ ክፍያ ወይም OTP አይካሄድም።'
              : 'Hackathon MVP Simulation — 0 ETB charged. Prices below are planned preview tiers.'}
          </span>
        </div>
      </div>

      {proPreview && (
        <div
          className="zb-tier-card"
          style={{
            borderColor: 'var(--zb-brand-border)',
            backgroundColor: 'var(--zb-brand-soft)',
          }}
          role="status"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--zb-brand)' }}>
              <IconCheckCircle size={18} />
              <strong style={{ fontSize: 13.5 }} lang={ui}>
                {t.pro.activeStatus(providerLabel)}
              </strong>
            </div>
            <button
              type="button"
              className="zb-btn-secondary"
              style={{ minHeight: 36, fontSize: 12, padding: '0 10px' }}
              onClick={() => {
                triggerHaptic('light');
                onDeactivate();
              }}
            >
              {ui === 'am' ? 'ወደ ነጻ ተመለስ' : 'Switch to Free'}
            </button>
          </div>
        </div>
      )}

      {/* Tier 1: Free */}
      <article className="zb-tier-card">
        <div className="zb-tier-header">
          <div>
            <h2 className="zb-tier-name" lang={ui}>
              {ui === 'am' ? 'ነጻ (Free)' : 'Free'}
            </h2>
            <p className="zb-tier-price">
              0 ETB <small>/ {ui === 'am' ? 'ወር' : 'mo'}</small>
            </p>
          </div>
          {!proPreview && (
            <span className="zb-provenance-pill" lang={ui}>
              {ui === 'am' ? 'የአሁኑ እቅድ' : 'Current'}
            </span>
          )}
        </div>

        <ul className="zb-tier-features" lang={ui}>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? '32 ንቁ የኢትዮጵያና ቴክ ምንጮች በቀጥታ (38 በዝርዝር)'
                : '32 active verified feeds live (38 catalog total)'}
            </span>
          </li>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'ዋና 5 ደረጃ እና ግልጽ የደረጃ ስሌት (Proof drawer)'
                : 'Top 5 brief with transparent ranking proof drawer'}
            </span>
          </li>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am' ? 'በቀን 3 ነጻ የዜና ጥያቄዎች' : '3 grounded Ask News questions / day'}
            </span>
          </li>
        </ul>
      </article>

      {/* Tier 2: Pro Briefing (Featured) */}
      <article className="zb-tier-card is-featured">
        <div className="zb-tier-header">
          <div>
            <h2 className="zb-tier-name" lang={ui}>
              {ui === 'am' ? 'ፕሮ ማጠቃለያ (Pro Briefing)' : 'Pro Briefing'}
            </h2>
            <p className="zb-tier-price">
              199 ETB <small>/ {ui === 'am' ? 'ወር · የታቀደ' : 'mo · planned'}</small>
            </p>
          </div>
          <span className="zb-provenance-pill is-ai" lang={ui}>
            <IconCrown size={11} />
            {ui === 'am' ? 'ተመራጭ' : 'Featured'}
          </span>
        </div>

        <ul className="zb-tier-features" lang={ui}>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'በወር 150 የAI ዜና ጥያቄዎች (በእንግሊዝኛ እና አማርኛ)'
                : '150 grounded Ask News narrative turns/mo (EN & AM)'}
            </span>
          </li>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'የNBE፣ ECMA እና ESX ቅድሚያ ማሳወቂያዎች'
                : 'Priority NBE, ECMA & ESX regulator highlights'}
            </span>
          </li>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'በበርካታ ምንጮች የተረጋገጠ የገበያ እይታ'
                : 'Cross-outlet verification & morning digest sync'}
            </span>
          </li>
        </ul>

        {!proPreview ? (
          <div className="zb-tier-ctas">
            <button
              type="button"
              className="zb-btn-primary"
              style={{ fontSize: 12, padding: '0 8px' }}
              onClick={() => {
                triggerHaptic('light');
                onOpenCheckout('telebirr');
              }}
            >
              <span lang={ui}>
                {ui === 'am' ? 'Telebirr ሙከራ' : 'Preview Telebirr flow'}
              </span>
            </button>
            <button
              type="button"
              className="zb-btn-secondary"
              style={{ fontSize: 12, padding: '0 8px' }}
              onClick={() => {
                triggerHaptic('light');
                onOpenCheckout('chapa');
              }}
            >
              <span lang={ui}>
                {ui === 'am' ? 'Chapa ሙከራ' : 'Preview Chapa flow'}
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="zb-btn-secondary"
            onClick={() => {
              triggerHaptic('light');
              onDeactivate();
            }}
          >
            {ui === 'am' ? 'ወደ ነጻ እቅድ ተመለስ' : 'Switch back to Free'}
          </button>
        )}
      </article>

      {/* Tier 3: Enterprise Monitor */}
      <article className="zb-tier-card">
        <div className="zb-tier-header">
          <div>
            <h2 className="zb-tier-name" lang={ui}>
              {ui === 'am' ? 'ኢንተርፕራይዝ ክትትል' : 'Enterprise Monitor'}
            </h2>
            <p className="zb-tier-price" style={{ fontSize: 18 }}>
              9,999 ETB <small>/ {ui === 'am' ? 'ወር · መነሻ' : 'mo · starting'}</small>
            </p>
          </div>
          <span className="zb-provenance-pill" lang={ui}>
            {ui === 'am' ? 'ለቡድኖች' : 'Teams'}
          </span>
        </div>

        <ul className="zb-tier-features" lang={ui}>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'ብጁ የተቆጣጣሪ እና የዘርፍ መከታተያ'
                : 'Custom regulatory & sector watchlists for compliance'}
            </span>
          </li>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'ለበርካታ ተጠቃሚዎች የቡድን ቴሌግራም ማጠቃለያ'
                : 'Multi-seat Telegram digest & archive export'}
            </span>
          </li>
          <li>
            <IconCheck size={15} className="zb-tier-check" />
            <span>
              {ui === 'am'
                ? 'API እና የታሪክ ዘገባ መዳረሻ'
                : 'Structured API & historical coverage access'}
            </span>
          </li>
        </ul>

        <p
          style={{
            margin: '2px 0 0',
            fontSize: 12,
            color: 'var(--zb-muted)',
            fontStyle: 'italic',
          }}
          lang={ui}
        >
          {ui === 'am'
            ? 'በMVP ማሳያ ውስጥ ክፍያ አልተከፈተም — ለባንኮች እና ሪሰርች ቡድኖች የታቀደ።'
            : 'Roadmap tier for banks, brokers & research desks — inquiries open post-MVP.'}
        </p>
      </article>

      {/* Interactive regulator watch preferences (persisted to CloudStorage / localStorage) */}
      <article className="zb-tier-card">
        <div>
          <h2 className="zb-tier-name" lang={ui}>
            {t.pro.followTitle}
          </h2>
          <p className="zb-view-subtitle" lang={ui}>
            {t.pro.followDesc}
          </p>
        </div>

        <div className="zb-regulator-grid" role="group" aria-label={t.pro.followTitle}>
          {REGULATORS.map((reg) => {
            const active = followedSet.has(reg);
            return (
              <button
                key={reg}
                type="button"
                className="zb-reg-toggle"
                aria-pressed={active}
                onClick={() => {
                  triggerHaptic('select');
                  onToggleRegulator(reg);
                }}
              >
                <IconShieldCheck size={15} />
                <span>{reg}</span>
                {active && <IconCheck size={14} />}
              </button>
            );
          })}
        </div>
      </article>
    </section>
  );
}
