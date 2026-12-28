'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { IconX } from '@/components/Icons';
import type { ProProvider } from '@/lib/prefs';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowRight,
  IconBarChart,
  IconBell,
  IconBuilding,
  IconCheck,
  IconGlobe,
  IconLayers,
  IconNewspaper,
  IconSearch,
  IconShield,
  IconSparkle,
} from './ModernIcons';
import { HeroPlanArt, type PlanTier } from './PlanArt';

interface PlansViewProps {
  ui: Lang;
  proPreview: boolean;
  proProvider?: ProProvider;
  onBack: () => void;
  onChoosePro: () => void;
  onChooseEnterprise: () => void;
  onDeactivatePro: () => void;
}

const TIER_ORDER: PlanTier[] = ['free', 'pro', 'enterprise'];

interface FeatureItem {
  icon: ReactNode;
  title: { en: string; am: string };
  desc: { en: string; am: string };
}

interface TierConfig {
  id: PlanTier;
  tabLabel: { en: string; am: string };
  badge: { en: string; am: string };
  cardTitle: { en: string; am: string };
  price: { en: string; am: string };
  tagline: { en: string; am: string };
  features: FeatureItem[];
}

const TIERS: Record<PlanTier, TierConfig> = {
  free: {
    id: 'free',
    tabLabel: { en: 'Free', am: 'ነጻ' },
    badge: { en: 'FREE', am: 'ነጻ' },
    cardTitle: { en: 'Zena Free', am: 'ዜና ነጻ' },
    price: { en: '0 ETB / month', am: '0 ብር / ወር' },
    tagline: { en: 'Stay informed.', am: 'መረጃ ያግኙ።' },
    features: [
      {
        icon: <IconNewspaper size={15} />,
        title: { en: 'Daily Top 5 Briefing', am: 'የዕለቱ 5 ዋና ዜናዎች' },
        desc: {
          en: 'Stay updated with five important stories.',
          am: 'በየቀኑ በአምስት ዋና ዜናዎች ወቅታዊ ይሁኑ።',
        },
      },
      {
        icon: <IconSparkle size={15} />,
        title: { en: 'Ask Zena', am: 'Ask Zena' },
        desc: {
          en: 'Up to 3 AI-powered decision briefs per day.',
          am: 'በቀን እስከ 3 የAI ማጠቃለያዎች።',
        },
      },
      {
        icon: <IconGlobe size={15} />,
        title: { en: 'English & አማርኛ', am: 'English እና አማርኛ' },
        desc: {
          en: 'Discover news in both languages.',
          am: 'ዜናዎችን በሁለቱም ቋንቋዎች ያግኙ።',
        },
      },
      {
        icon: <IconLayers size={15} />,
        title: { en: 'Markets & FX Preview', am: 'የገበያና FX ቅድመ-ዕይታ' },
        desc: {
          en: 'Headline FX rate & FXD/04/2026 + FXD/05/2026 compliance preview.',
          am: 'ዋናው የምንዛሬ ተመን እና የFXD/04/2026 + FXD/05/2026 መመሪያ ቅድመ-ዕይታ።',
        },
      },
    ],
  },
  pro: {
    id: 'pro',
    tabLabel: { en: 'Pro', am: 'ፕሮ' },
    badge: { en: 'PRO · RECOMMENDED', am: 'ፕሮ · የሚመከር' },
    cardTitle: { en: 'Zena Pro', am: 'ዜና ፕሮ' },
    price: { en: '199 ETB / mo', am: '199 ብር / ወር' },
    tagline: {
      en: 'Decision speed. Zero expensive blind spots.',
      am: 'ፈጣን ውሳኔ። ያለ ውድ ስህተት።',
    },
    features: [
      {
        icon: <IconBarChart size={15} />,
        title: { en: 'Live FX Pulse & Bank Spreads', am: 'ቀጥታ FX ምትና የባንክ ልዩነቶች' },
        desc: {
          en: 'Public CBE, Dashen, Zemen & BoA quotes with 30D trend chart.',
          am: 'ከCBE፣ Dashen፣ Zemen እና BoA ይፋዊ ተመኖች ከ30 ቀን ገበታ ጋር።',
        },
      },
      {
        icon: <IconShield size={15} />,
        title: { en: 'Compliance & Penalty Radar', am: 'የNBE መመሪያና ቅጣት ራዳር' },
        desc: {
          en: 'FXD/04/2026 + FXD/05/2026, SBB/96/2025, SBB/95/2025 & 15B ETB (draft) chart.',
          am: 'FXD/04/2026 + FXD/05/2026፣ SBB/96/2025፣ SBB/95/2025 እና የ15B ብር (ረቂቅ) ገበታ።',
        },
      },
      {
        icon: <IconSparkle size={15} />,
        title: { en: '150/mo Ask Zena AI Turns', am: '150/ወር Ask Zena AI ትንታኔ' },
        desc: {
          en: 'Source-cited briefs + deterministic FX/calc tools with ~3 ms guardrail.',
          am: 'በምንጭ የተረጋገጡ 150 የAI ማጠቃለያዎች እና ቀጥተኛ የFX/ስሌት መሣሪያዎች።',
        },
      },
      {
        icon: <IconBell size={15} />,
        title: { en: 'Alerts & Walking Mode Audio', am: 'ማንቂያና የእግር ጉዞ ድምፅ' },
        desc: {
          en: 'Instant NBE/ECMA/ESX alerts & full EN/AM neural briefings.',
          am: 'ፈጣን NBE/ECMA/ESX ማሳወቂያ እና ሙሉ EN/አማ ድምፅ ማጠቃለያ።',
        },
      },
    ],
  },
  enterprise: {
    id: 'enterprise',
    tabLabel: { en: 'Enterprise', am: 'ድርጅት' },
    badge: { en: 'ENTERPRISE · B2B', am: 'ድርጅት · B2B' },
    cardTitle: { en: 'Team Intelligence', am: 'የቡድን ኢንተለጀንስ' },
    price: { en: '9,999 ETB / month', am: '9,999 ብር / ወር' },
    tagline: {
      en: 'B2B team intelligence for banks, law firms & organizations (starts at 9,999 ETB/mo).',
      am: 'ለባንኮች፣ የሕግ ቢሮዎችና ድርጅቶች (መነሻ 9,999 ብር/ወር)።',
    },
    features: [
      {
        icon: <IconBuilding size={15} />,
        title: { en: 'Bulk Seats & Executive Group', am: 'የቡድን መቀመጫና ቴሌግራም' },
        desc: {
          en: 'Push daily decision briefs directly into your executive Telegram group.',
          am: 'ዕለታዊ የውሳኔ ማጠቃለያዎችን በቀጥታ ወደ ቡድንዎ ቴሌግራም ግሩፕ ያድርሱ።',
        },
      },
      {
        icon: <IconSearch size={15} />,
        title: { en: 'Custom Regulatory Watchlists', am: 'ብጁ የመመሪያ ክትትል' },
        desc: {
          en: 'Track NBE circulars, FX directives, customs/tax & ESX listing rules.',
          am: 'የNBE መመሪያዎች፣ የFX ሕጎች፣ ጉምሩክ/ታክስ እና የESX ደንቦችን ይከታተሉ።',
        },
      },
      {
        icon: <IconGlobe size={15} />,
        title: { en: 'Issuer Updates (B2B2C)', am: 'የአቅራቢ መግለጫዎች (B2B2C)' },
        desc: {
          en: 'Verified, white-labeled market briefings distributed to your clients.',
          am: 'ለደንበኞችዎ የተረጋገጡ የገበያ ማጠቃለያዎችን በራስዎ ብራንድ ያሰራጩ።',
        },
      },
      {
        icon: <IconSparkle size={15} />,
        title: { en: 'Enterprise Ask Zena', am: 'ድርጅታዊ Ask Zena' },
        desc: {
          en: 'Zero-hallucination ~3 ms guardrail with 100% client-ready citations.',
          am: 'በ~3 ms ጥበቃና 100% ለደንበኛ ዝግጁ የሆኑ የምንጭ ማገናኛዎች።',
        },
      },
    ],
  },
};

const COMPARE_ROWS: Array<{
  label: { en: string; am: string };
  free: boolean | { en: string; am: string };
  pro: boolean | { en: string; am: string };
}> = [
  { label: { en: 'Daily Top 5 & EN/AM', am: 'ዋና 5 እና EN/አማ' }, free: true, pro: true },
  {
    label: { en: 'Ask Zena AI briefs', am: 'Ask Zena AI ማጠቃለያ' },
    free: { en: '3/day', am: '3/ቀን' },
    pro: { en: '150/mo', am: '150/ወር' },
  },
  {
    label: { en: 'NBE Compliance Radar', am: 'የNBE መመሪያ ራዳር' },
    free: { en: '1 card', am: '1 ካርድ' },
    pro: { en: 'Full', am: 'ሙሉ' },
  },
  { label: { en: 'FX Pulse & 15B (draft) chart', am: 'FX ምትና 15B (ረቂቅ) ገበታ' }, free: false, pro: true },
  { label: { en: 'NBE/ECMA/ESX alerts & audio', am: 'ማንቂያና የእግር ጉዞ ድምፅ' }, free: false, pro: true },
  { label: { en: 'Multiple perspectives', am: 'ብዙ አመለካከቶች' }, free: true, pro: true },
];

/**
 * 06 · Zena Brief Membership rising sheet with animated 3-tier switcher
 * (Free | Pro | Enterprise), frosted hero prism, clean editorial feature list,
 * Free vs Pro comparison table, and pinned obsidian CTA pill.
 * Zero color-mix() for Android 9–11 Telegram WebView safety.
 */
export function PlansView({
  ui,
  proPreview,
  proProvider: _proProvider,
  onBack,
  onChoosePro,
  onChooseEnterprise,
  onDeactivatePro,
}: PlansViewProps) {
  void _proProvider;
  const [tier, setTier] = useState<PlanTier>('pro');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const isAm = ui === 'am';

  const activeIndex = TIER_ORDER.indexOf(tier);
  const config = TIERS[tier];

  const selectTier = (next: PlanTier) => {
    if (next === tier) return;
    triggerHaptic('select');
    const nextIndex = TIER_ORDER.indexOf(next);
    setDirection(nextIndex >= activeIndex ? 'forward' : 'back');
    setTier(next);
  };

  const handlePrimaryCta = () => {
    triggerHaptic('medium');
    if (tier === 'free') {
      if (proPreview) onDeactivatePro();
      else onBack();
      return;
    }
    if (tier === 'pro') {
      onChoosePro();
      return;
    }
    onChooseEnterprise();
  };

  const ctaLabel = (() => {
    if (tier === 'free') {
      if (proPreview) return isAm ? 'ወደ ነጻ እቅድ ተመለስ' : 'Switch back to Free';
      return isAm ? 'በነጻ ይቀጥሉ' : 'Continue Free';
    }
    if (tier === 'pro') {
      if (proPreview) return isAm ? 'የፕሮ እቅድ ያስተዳድሩ' : 'Manage Pro Plan';
      return isAm ? 'ወደ ፕሮ ያድጉ — 199 ብር/ወር' : 'Upgrade to Pro — 199 ETB/mo';
    }
    return isAm ? 'የድርጅት መዳረሻ ያግኙ' : 'Get Enterprise Access';
  })();

  const ctaIsMuted = tier === 'free' && !proPreview;

  const renderCell = (val: boolean | { en: string; am: string }, isProCol: boolean) => {
    if (typeof val === 'boolean') {
      if (!val) return <span className="zf-cmp-dash" aria-label={isAm ? 'የለም' : 'Not included'}>—</span>;
      return (
        <span className={`zf-cmp-check${isProCol ? ' is-pro' : ''}`} aria-label={isAm ? 'ተካትቷል' : 'Included'}>
          <IconCheck size={12} />
        </span>
      );
    }
    return (
      <span className={`zf-cmp-text${isProCol ? ' is-pro' : ''}`} lang={ui}>
        {isAm ? val.am : val.en}
      </span>
    );
  };

  return (
    <div
      className="zf-popplan-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isAm ? 'እቅድዎን ይምረጡ' : 'Zena Brief Membership'}
    >
      <div className="zf-popplan-sheet">
        {/* Top bar */}
        <div className="zf-popplan-top">
          <button
            type="button"
            className="zf-popplan-close"
            onClick={() => {
              triggerHaptic('light');
              onBack();
            }}
            aria-label={isAm ? 'ዝጋ' : 'Close plans'}
          >
            <IconX size={16} />
          </button>
          <span className="zf-popplan-grab" aria-hidden="true" />
          <span style={{ width: 34, height: 34, flexShrink: 0 }} aria-hidden="true" />
        </div>

        {/* Scrollable content */}
        <div className="zf-popplan-scroll zf-popplan-scroll--editorial">
          <div className="zf-popplan-head">
            <span className="zf-plans-eyebrow">
              <span className="zf-plans-eyebrow-dot" aria-hidden="true" />
              <span lang={ui}>{isAm ? 'የውሳኔና መመሪያ ኢንተለጀንስ' : 'DECISION INTELLIGENCE'}</span>
            </span>

            <h1 className={`zf-popplan-title${isAm ? ' zf-ethiopic' : ''}`} lang={ui}>
              {isAm ? (
                <>
                  በፍጥነት ይከታተሉ።
                  <br />
                  <em>በጥበብ ይወስኑ።</em>
                </>
              ) : (
                <>
                  Track faster.
                  <br />
                  <em>Decide smarter.</em>
                </>
              )}
            </h1>

            <p className="zf-popplan-lead" lang={ui}>
              {isAm
                ? 'የNBE መመሪያ ፍጥነት፣ የFX ምልክቶችና በምንጭ የተረጋገጠ AI ማጠቃለያ ለኢትዮጵያ ቡድኖች።'
                : 'Regulatory speed, FX signals, and cited AI briefs built to protect business decisions.'}
            </p>
          </div>

          {/* 3-Way Spring-Sliding Segmented Switcher: Free | Pro | Enterprise */}
          <div className="zf-popplan-switch" role="tablist" aria-label={isAm ? 'እቅዶች' : 'Plan tiers'}>
            <span
              aria-hidden="true"
              className="zf-popplan-thumb"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {TIER_ORDER.map((id) => {
              const item = TIERS[id];
              const isSelected = tier === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`zf-popplan-tab${isSelected ? ' is-active' : ''}`}
                  onClick={() => selectTier(id)}
                  lang={ui}
                >
                  {isAm ? item.tabLabel.am : item.tabLabel.en}
                </button>
              );
            })}
          </div>

          {/* Animated Hero Card + Editorial Feature List + Free vs Pro Comparison */}
          <div
            key={`${tier}-${direction}`}
            className={`zf-popplan-stage ${direction === 'forward' ? 'is-from-right' : 'is-from-left'}`}
          >
            <section
              className={`zf-popplan-hero zf-popplan-hero--compact is-${tier}`}
              aria-label={isAm ? config.cardTitle.am : config.cardTitle.en}
            >
              <HeroPlanArt tier={tier} />

              <div className="zf-popplan-hero-copy">
                <span className={`zf-tier-pill is-${tier}`} lang={ui}>
                  {isAm ? config.badge.am : config.badge.en}
                </span>
                <h2 className="zf-popplan-hero-title" lang={ui}>
                  {isAm ? config.cardTitle.am : config.cardTitle.en}
                </h2>
                <p className="zf-popplan-hero-price zf-popplan-hero-price--tight" lang={ui}>
                  {isAm ? config.price.am : config.price.en}
                </p>
                <p className="zf-tier-tagline" lang={ui}>
                  {isAm ? config.tagline.am : config.tagline.en}
                </p>
              </div>
            </section>

            {/* Clean Editorial Feature List */}
            <section className={`zf-tier-list-card is-${tier}`} aria-label={isAm ? 'ጥቅሞች' : 'Included features'}>
              {config.features.map((f, idx) => (
                <div
                  key={f.title.en}
                  className="zf-tier-feat-row"
                  style={{ animationDelay: `${idx * 40}ms` }}
                >
                  <span className={`zf-tier-feat-icon is-${tier}`} aria-hidden="true">
                    {f.icon}
                  </span>
                  <div className="zf-tier-feat-copy">
                    <div className="zf-tier-feat-title" lang={ui}>
                      {isAm ? f.title.am : f.title.en}
                    </div>
                    <div className="zf-tier-feat-desc" lang={ui}>
                      {isAm ? f.desc.am : f.desc.en}
                    </div>
                  </div>
                </div>
              ))}
            </section>

            {/* Free vs Pro Comparison Table (Individuals) or Enterprise Starting Note */}
            {tier !== 'enterprise' ? (
              <>
                <section className="zf-cmp-card" aria-label={isAm ? 'ነጻ እና ፕሮ ንጽጽር' : 'Free vs Pro comparison'}>
                  <div className="zf-cmp-head">
                    <span className="zf-cmp-col-title" lang={ui}>
                      {isAm ? 'የተካተተው' : 'Included'}
                    </span>
                    <span className={`zf-cmp-col-tier${tier === 'free' ? ' is-current' : ''}`} lang={ui}>
                      {isAm ? 'ነጻ' : 'Free'}
                    </span>
                    <span className={`zf-cmp-col-tier${tier === 'pro' ? ' is-current-pro' : ''}`} lang={ui}>
                      {isAm ? 'ፕሮ' : 'Pro'}
                    </span>
                  </div>
                  <div className="zf-cmp-body">
                    {COMPARE_ROWS.map((row) => (
                      <div key={row.label.en} className="zf-cmp-row">
                        <span className="zf-cmp-label" lang={ui}>
                          {isAm ? row.label.am : row.label.en}
                        </span>
                        <span className="zf-cmp-cell">{renderCell(row.free, false)}</span>
                        <span className="zf-cmp-cell">{renderCell(row.pro, true)}</span>
                      </div>
                    ))}
                  </div>
                </section>
                <p className="zf-tier-footnote" lang={ui}>
                  {isAm
                    ? 'ነጻ እቅድ በቀን 3 የAsk Zena ጥያቄዎችን ይሰጣል።'
                    : 'Free includes 3 grounded Ask Zena briefs per day.'}
                </p>
              </>
            ) : (
              <div className="zf-ent-note-card" lang={ui}>
                {isAm
                  ? 'የB2B ቡድን እቅድ መነሻ ዋጋ፡ 9,999 ብር/ወር (ብጁ ዋጋ ለትላልቅ ቡድኖች) · B2B2C የአቅራቢ መግለጫዎችም አሉ።'
                  : 'B2B Team plans start at 9,999 ETB/mo (custom pricing for larger teams) · Issuer Updates (B2B2C) available.'}
              </div>
            )}
          </div>
        </div>

        {/* Pinned Bottom Obsidian CTA Pill */}
        <div className="zf-popplan-footer">
          <button
            type="button"
            className={`zf-popplan-cta is-${tier}${ctaIsMuted ? ' is-current' : ''}`}
            onClick={handlePrimaryCta}
          >
            <span className="zf-popplan-cta-text" key={ctaLabel} lang={ui}>
              {ctaLabel}
            </span>
            {!ctaIsMuted && <IconArrowRight size={17} />}
          </button>

          <p className="zf-popplan-note" lang={ui}>
            {tier === 'pro'
              ? proPreview
                ? isAm
                  ? 'ፕሮ ንቁ ነው · በማንኛውም ጊዜ ይሰርዙ · ዛሬ 0 ብር'
                  : 'Pro active · Cancel anytime · 0 ETB charged today'
                : isAm
                  ? 'በማንኛውም ጊዜ ይሰርዙ · Chapa v2 የሙከራ ክፍያ'
                  : 'Cancel anytime · Chapa v2 test checkout'
              : tier === 'enterprise'
                ? isAm
                  ? 'ለድርጅቶች እና ሙያዊ ቡድኖች · Chapa v2 የሙከራ ክፍያ'
                  : 'Built for organizations and teams · Chapa v2 test checkout'
                : isAm
                  ? 'ምንም ክፍያ አያስፈልግም'
                  : 'No payment required'}
          </p>
        </div>
      </div>
    </div>
  );
}
