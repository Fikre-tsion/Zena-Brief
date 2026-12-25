'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { IconX } from '@/components/Icons';
import type { ProProvider } from '@/lib/prefs';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowRight,
  IconBell,
  IconBuilding,
  IconCheck,
  IconClock,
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
          en: 'Up to 5 AI-powered questions per day.*',
          am: 'በቀን እስከ 5 የAI ጥያቄዎች።*',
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
        title: { en: 'Multiple Perspectives', am: 'ብዙ አመለካከቶች' },
        desc: {
          en: 'Explore coverage from different publishers.',
          am: 'ከተለያዩ ምንጮች የተሰበሰቡ ዘገባዎችን ያነጻጽሩ።',
        },
      },
    ],
  },
  pro: {
    id: 'pro',
    tabLabel: { en: 'Pro', am: 'ፕሮ' },
    badge: { en: 'PRO · RECOMMENDED', am: 'ፕሮ · የሚመከር' },
    cardTitle: { en: 'Zena Pro', am: 'ዜና ፕሮ' },
    price: { en: '200 ETB / mo', am: '200 ብር / ወር' },
    tagline: {
      en: 'Understand more. See the bigger picture.',
      am: 'በጥልቀት ይረዱ። ሰፊውን ገጽታ ይመልከቱ።',
    },
    features: [
      {
        icon: <IconSparkle size={15} />,
        title: { en: 'Expanded Ask Zena', am: 'ሰፊ Ask Zena' },
        desc: {
          en: 'Deeper AI-powered answers grounded in news stories.',
          am: 'በዜና ምንጮች የተደገፉ ጥልቅ የAI መልሶች።',
        },
      },
      {
        icon: <IconBell size={15} />,
        title: { en: 'Breaking News Alerts', am: 'የሰበር ዜና ማሳወቂያዎች' },
        desc: {
          en: 'Timely alerts on important Ethiopian developments.',
          am: 'በአስፈላጊ የኢትዮጵያ ክስተቶች ላይ ወቅታዊ ማንቂያ።',
        },
      },
      {
        icon: <IconClock size={15} />,
        title: { en: '7:30 AM Daily Digest', am: '7:30 ጠዋት ዕለታዊ ማጠቃለያ' },
        desc: {
          en: 'Your morning news briefing delivered on Telegram.',
          am: 'የጠዋት ዜና ማጠቃለያዎ በቀጥታ በቴሌግራም።',
        },
      },
      {
        icon: <IconLayers size={15} />,
        title: { en: 'Full Story Coverage', am: 'ሙሉ የዜና ሽፋን' },
        desc: {
          en: 'Deeper English and Amharic coverage with cross-publisher perspectives.',
          am: 'በእንግሊዝኛ እና አማርኛ ጥልቅ ዘገባ ከተለያዩ አመለካከቶች ጋር።',
        },
      },
    ],
  },
  enterprise: {
    id: 'enterprise',
    tabLabel: { en: 'Enterprise', am: 'ድርጅት' },
    badge: { en: 'ENTERPRISE · B2B', am: 'ድርጅት · B2B' },
    cardTitle: { en: 'Enterprise', am: 'ድርጅታዊ እቅድ' },
    price: { en: '10,000 ETB / month', am: '10,000 ብር / ወር' },
    tagline: {
      en: 'Built for organizations and professional teams.',
      am: 'ለድርጅቶች እና ሙያዊ ቡድኖች የተዘጋጀ።',
    },
    features: [
      {
        icon: <IconShield size={15} />,
        title: { en: 'Regulatory Intelligence', am: 'የመመሪያ እና ቁጥጥር መረጃ' },
        desc: {
          en: 'Monitor NBE, ECMA and ESX announcements and regulatory updates.',
          am: 'የNBE፣ ECMA እና ESX መግለጫዎችና መመሪያዎችን ይከታተሉ።',
        },
      },
      {
        icon: <IconBuilding size={15} />,
        title: { en: 'Multi-seat Team Briefings', am: 'የቡድን ቴሌግራም ማጠቃለያ' },
        desc: {
          en: "Deliver daily intelligence briefings directly to your team's Telegram group.",
          am: 'ዕለታዊ ማጠቃለያዎችን በቀጥታ ወደ ቡድንዎ ቴሌግራም ግሩፕ ያድርሱ።',
        },
      },
      {
        icon: <IconSearch size={15} />,
        title: { en: 'Custom Keyword Tracking', am: 'ልዩ ቁልፍ ቃል ክትትል' },
        desc: {
          en: 'Track topics, companies, industries and developments relevant to your organization.',
          am: 'ለድርጅትዎ አስፈላጊ ርዕሶችን፣ ኩባንያዎችንና ኢንዱስትሪዎችን ይከታተሉ።',
        },
      },
      {
        icon: <IconSparkle size={15} />,
        title: { en: 'Enterprise Ask Zena', am: 'ድርጅታዊ Ask Zena' },
        desc: {
          en: 'AI-powered, source-grounded research and briefings for your team.',
          am: 'ለቡድንዎ በምንጭ የተረጋገጠ የAI ጥናትና ማጠቃለያ።',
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
  { label: { en: 'Daily Top 5 briefing', am: 'የዕለቱ 5 ዋና ዜናዎች' }, free: true, pro: true },
  {
    label: { en: 'Ask Zena AI questions', am: 'Ask Zena AI ጥያቄዎች' },
    free: { en: '5/day*', am: '5/ቀን*' },
    pro: { en: 'Expanded', am: 'ሰፊ' },
  },
  { label: { en: 'English & Amharic', am: 'English እና አማርኛ' }, free: true, pro: true },
  { label: { en: 'Multiple perspectives', am: 'ብዙ አመለካከቶች' }, free: true, pro: true },
  { label: { en: 'Breaking news alerts', am: 'የሰበር ዜና ማሳወቂያ' }, free: false, pro: true },
  { label: { en: 'Morning Telegram digest', am: 'የጠዋት ቴሌግራም ማጠቃለያ' }, free: false, pro: true },
  {
    label: { en: 'Deeper story coverage', am: 'ጥልቅ የዜና ሽፋን' },
    free: { en: 'Standard', am: 'መደበኛ' },
    pro: { en: 'Enhanced', am: 'የተሻሻለ' },
  },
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
      return isAm ? 'ወደ ፕሮ ያድጉ — 200 ብር/ወር' : 'Upgrade to Pro — 200 ETB/mo';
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
              <span lang={ui}>{isAm ? 'የዜና ብሪፍ አባልነት' : 'ZENA BRIEF MEMBERSHIP'}</span>
            </span>

            <h1 className={`zf-popplan-title${isAm ? ' zf-ethiopic' : ''}`} lang={ui}>
              {isAm ? (
                <>
                  በፍጥነት ያንብቡ።
                  <br />
                  <em>በጥበብ ይወስኑ።</em>
                </>
              ) : (
                <>
                  Read faster.
                  <br />
                  <em>Decide smarter.</em>
                </>
              )}
            </h1>

            <p className="zf-popplan-lead" lang={ui}>
              {isAm
                ? 'ለኢትዮጵያ ዜናዎች፣ ብዙ አመለካከቶች እና በAI የተደገፈ ግንዛቤ የዕለት ምንጭዎ።'
                : 'Your daily source for Ethiopian news, multiple perspectives, and AI-powered insights.'}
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
                    ? '*በቀደምት ተደራሽነት ጊዜ በቀን 7 ጥያቄዎች ይገኛሉ።'
                    : '*7 AI questions/day are open during early access; steady-state Free is 5/day.'}
                </p>
              </>
            ) : (
              <div className="zf-ent-note-card" lang={ui}>
                {isAm
                  ? 'መነሻ ዋጋ 10,000 ብር/ወር — ለቡድንዎ ብጁ ማጠቃለያ እና ማዋቀር።'
                  : 'Custom team pricing starting at 10,000 ETB/month.'}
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
