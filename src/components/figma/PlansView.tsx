'use client';

import { useState } from 'react';
import type { ProProvider } from '@/lib/prefs';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBell,
  IconBuilding,
  IconCheck,
  IconCheckCircle,
  IconChevronRight,
  IconClock,
  IconLayers,
  IconShield,
  IconSparkle,
} from './ModernIcons';

interface PlansViewProps {
  ui: Lang;
  proPreview: boolean;
  proProvider?: ProProvider;
  onBack: () => void;
  onChoosePro: () => void;
  onChooseEnterprise: () => void;
  onDeactivatePro: () => void;
}

type PlanSegment = 'personal' | 'teams';

/**
 * 06 · Editorial obsidian membership paywall inspired by FT / Economist / Perplexity / Linear.
 * Keeps prices strictly grounded in the approved README commercial model and stays honest
 * with a clean sandbox checkout notice (0 ETB charged today, zero "demo" alarm boxes).
 */
export function PlansView({
  ui,
  proPreview,
  proProvider,
  onBack,
  onChoosePro,
  onChooseEnterprise,
  onDeactivatePro,
}: PlansViewProps) {
  const [segment, setSegment] = useState<PlanSegment>('personal');
  const isAm = ui === 'am';

  const proFeatures = [
    {
      icon: <IconSparkle size={13.5} />,
      title: isAm ? 'ያልተገደበ Ask Zena' : 'Unlimited Ask Zena',
      desc: isAm ? 'በቀጥታ EN እና አማ ዜናዎች ላይ ያልተገደበ ጥያቄ።' : 'Deep grounded Q&A across live EN & AM stories.',
    },
    {
      icon: <IconBell size={13.5} />,
      title: isAm ? 'የNBE እና የገበያ ማሳወቂያዎች' : 'NBE, FX & sector alerts',
      desc: isAm ? 'ፖሊሲና ገበያ ሲንቀሳቀስ ፈጣን ማሳወቂያ።' : 'Instant Telegram pings when policy moves.',
    },
    {
      icon: <IconClock size={13.5} />,
      title: isAm ? '7:30 ጠዋት የቴሌግራም ማጠቃለያ' : '7:30 AM Telegram digest',
      desc: isAm ? 'ገበያ ከመከፈቱ በፊት አንድ የተጣራ እትም።' : 'One clean brief before the morning desk opens.',
    },
    {
      icon: <IconLayers size={13.5} />,
      title: isAm ? 'ሙሉ ዘገባዎች እና ትርጉም' : 'Full EN ↔ አማ depth',
      desc: isAm ? 'ያልተቆረጡ ዘገባዎችና የተጣመሩ ምንጮች።' : 'Uncut reports & cross-outlet tracking.',
    },
  ];

  const teamFeatures = [
    {
      icon: <IconShield size={13.5} />,
      title: isAm ? 'NBE፣ ECMA እና ESX ክትትል' : 'NBE, ECMA & ESX monitoring',
      desc: isAm ? 'የቁጥጥር መመሪያዎችን በፍጥነት ይከታተሉ።' : 'Track regulatory circulars as soon as published.',
    },
    {
      icon: <IconBuilding size={13.5} />,
      title: isAm ? 'የቡድን ቴሌግራም ግሩፕ ማጠቃለያ' : 'Multi-seat Telegram group digest',
      desc: isAm ? 'ለመላው ቡድንዎ የጠዋት የዘርፍ ሪፖርት።' : 'Morning sector briefings delivered to your team chat.',
    },
    {
      icon: <IconBell size={13.5} />,
      title: isAm ? 'ልዩ ቁልፍ ቃል ክትትል' : 'Custom keyword tracking',
      desc: isAm ? 'ለኩባንያዎ፣ ባንክዎ ወይም ዘርፍዎ ብጁ ማንቂያ።' : 'Tailored alerts for your bank, portfolio, or mandate.',
    },
    {
      icon: <IconSparkle size={13.5} />,
      title: isAm ? 'ያልተገደበ AI ጥናት' : 'Unlimited team Ask Zena',
      desc: isAm ? 'በምንጭ የተረጋገጡ ፈጣን መልሶች።' : 'Source-cited briefings for analysts & leadership.',
    },
  ];

  const compareRows: Array<{ label: string; free: string | boolean; pro: string | boolean }> = [
    {
      label: isAm ? 'የዕለቱ ዋና 5 ዜናዎች' : 'Daily Top 5 briefing',
      free: true,
      pro: true,
    },
    {
      label: isAm ? 'Ask Zena ጥያቄዎች' : 'Ask Zena Q&A',
      free: isAm ? '7/ቀን*' : '7/day*',
      pro: '∞',
    },
    {
      label: isAm ? 'የNBE እና FX ማሳወቂያ' : 'NBE & FX alerts',
      free: false,
      pro: true,
    },
    {
      label: isAm ? '7:30 ጠዋት ማጠቃለያ' : '7:30 AM digest',
      free: false,
      pro: true,
    },
  ];

  return (
    <div className="zf-plans-page zf-detail-enter">
      {/* Compact Sticky Header */}
      <header className="zf-detail-bar" style={{ padding: '10px 18px 10px 10px' }}>
        <button
          type="button"
          className="zf-btn-reset"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            minHeight: 44,
            padding: '0 8px',
            fontSize: 15,
            fontWeight: 600,
            color: 'var(--ink)',
            marginRight: 'auto',
          }}
          onClick={() => {
            triggerHaptic('light');
            onBack();
          }}
        >
          <IconArrowLeft size={20} />
          <span>{isAm ? 'እከተላለሁ' : 'Following'}</span>
        </button>
        <img
          src="/figma/solar-disc-v2.svg"
          alt="Zena Brief"
          width={28}
          height={28}
          style={{ display: 'block' }}
        />
      </header>

      <div style={{ padding: '4px 18px 34px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Tight Editorial Hero */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="zf-plans-eyebrow">
            <span className="zf-plans-eyebrow-dot" aria-hidden="true" />
            <span>{isAm ? 'የዜና ብሪፍ አባልነት' : 'Zena Brief Membership'}</span>
          </span>

          <h1
            className={`zf-plans-headline${isAm ? ' zf-ethiopic' : ''}`}
            lang={ui}
            style={isAm ? { fontSize: 28, lineHeight: '38px' } : undefined}
          >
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

          <p className="zf-plans-sub" lang={ui}>
            {isAm
              ? 'የኢትዮጵያ ገበያ እና የፖሊሲ መረጃ — በቀጥታ በቴሌግራም።'
              : 'Direct Ethiopian market & policy intelligence on Telegram.'}
          </p>
        </div>

        {/* Sleek Segmented Switcher: Personal | Teams */}
        <div className="zf-plans-switch" role="tablist" aria-label={isAm ? 'የእቅድ ምድብ' : 'Plan category'}>
          <span
            aria-hidden="true"
            className={`zf-plans-switch-thumb${segment === 'teams' ? ' is-right' : ''}`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'personal'}
            className={`zf-plans-switch-btn${segment === 'personal' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setSegment('personal');
            }}
          >
            <span>{isAm ? 'ለግል (Pro)' : 'Personal'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'teams'}
            className={`zf-plans-switch-btn${segment === 'teams' ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setSegment('teams');
            }}
          >
            <span>{isAm ? 'ለቡድኖች' : 'Teams'}</span>
          </button>
        </div>

        {segment === 'personal' ? (
          <div key="seg-personal" className="zf-view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Obsidian Pro Hero Card */}
            <section className="zf-plan-hero" aria-label={isAm ? 'ፕሮ እቅድ' : 'Pro plan'}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className={`zf-plan-hero-badge${proPreview ? ' is-active' : ''}`}>
                  {proPreview ? <IconCheckCircle size={12.5} /> : <IconSparkle size={12} />}
                  <span>
                    {proPreview
                      ? isAm
                        ? `ንቁ · ${proProvider === 'chapa' ? 'Chapa' : 'Telebirr'}`
                        : `Active · ${proProvider === 'chapa' ? 'Chapa' : 'Telebirr'}`
                      : isAm
                        ? 'ፕሮ · የሚመከር'
                        : 'Pro · Recommended'}
                  </span>
                </span>
                <span className="zf-plan-daily-pill">
                  {isAm ? 'በቀን ~6.7 ብር' : '~6.7 ETB / day'}
                </span>
              </div>

              <div className="zf-plan-price-row">
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span className="zf-plan-price-num">200</span>
                  <span className="zf-plan-price-unit">
                    {isAm ? 'ብር / ወር' : 'ETB / mo'}
                  </span>
                </div>
                <span style={{ fontSize: 11.5, color: 'rgba(246, 244, 239, 0.58)', fontWeight: 500 }}>
                  {isAm ? 'በማንኛውም ጊዜ ይሰርዙ' : 'Cancel anytime'}
                </span>
              </div>

              <div className="zf-plan-feature-list">
                {proFeatures.map((f) => (
                  <div key={f.title} className="zf-plan-feature-row">
                    <span className="zf-plan-feature-icon" aria-hidden="true">
                      {f.icon}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="zf-plan-feature-title" lang={ui}>{f.title}</div>
                      <div className="zf-plan-feature-desc" lang={ui}>{f.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 2 }}>
                <button
                  type="button"
                  className="zf-plan-hero-cta"
                  onClick={() => {
                    triggerHaptic('medium');
                    onChoosePro();
                  }}
                >
                  <span>
                    {proPreview
                      ? isAm
                        ? 'የክፍያ ዘዴ ቀይር'
                        : 'Manage payment method'
                      : isAm
                        ? 'ፕሮ ይጀምሩ — 200 ብር/ወር'
                        : 'Go Pro — 200 ETB/mo'}
                  </span>
                  <IconArrowRight size={17} />
                </button>

                {proPreview && (
                  <button
                    type="button"
                    className="zf-btn-reset"
                    style={{
                      minHeight: 32,
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: 'rgba(246, 244, 239, 0.7)',
                      textAlign: 'center',
                    }}
                    onClick={() => {
                      triggerHaptic('light');
                      onDeactivatePro();
                    }}
                  >
                    {isAm ? 'ወደ ነጻ እቅድ ተመለስ' : 'Switch back to Basic'}
                  </button>
                )}

                <div className="zf-plan-rails-row" aria-label={isAm ? 'የክፍያ መንገዶች' : 'Payment methods'}>
                  <span className="zf-plan-rail-chip">
                    <span className="zf-plan-rail-dot" style={{ backgroundColor: '#58c99d' }} />
                    <span>Telebirr</span>
                  </span>
                  <span className="zf-plan-rail-chip">
                    <span className="zf-plan-rail-dot" style={{ backgroundColor: '#f5b951' }} />
                    <span>Chapa</span>
                  </span>
                  <span className="zf-plan-rail-chip">
                    <span>{isAm ? 'CBE Birr · ካርድ' : 'CBE Birr · Cards'}</span>
                  </span>
                </div>
              </div>
            </section>

            {/* Quiet, Honest Billing Footnote (no ugly yellow warning box) */}
            <div className="zf-plan-footnote" role="note">
              <IconShield size={13.5} style={{ flexShrink: 0 }} />
              <span>
                {isAm
                  ? 'ቀዳሚ ተደራሽነት · የሙከራ ክፍያ · ዛሬ 0 ብር ይከፈላል'
                  : 'Early access · Sandbox checkout · 0 ETB charged today'}
              </span>
            </div>

            {/* Compact Hairline Basic vs Pro Table */}
            <section className="zf-compare-card" aria-label={isAm ? 'የእቅዶች ንጽጽር' : 'Plan comparison'}>
              <div className="zf-compare-row">
                <span>{isAm ? 'የተካተቱ' : 'Included'}</span>
                <span className="zf-compare-cell">{isAm ? 'ነጻ' : 'Free'}</span>
                <span className="zf-compare-cell is-pro">{isAm ? 'ፕሮ' : 'Pro'}</span>
              </div>
              {compareRows.map((row) => (
                <div key={row.label} className="zf-compare-row">
                  <span lang={ui} style={{ fontWeight: 500 }}>{row.label}</span>
                  <span className="zf-compare-cell">
                    {row.free === true ? (
                      <IconCheck size={14} style={{ color: 'var(--mute)' }} />
                    ) : row.free === false ? (
                      <span style={{ color: 'var(--stroke)' }}>—</span>
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>{row.free}</span>
                    )}
                  </span>
                  <span className="zf-compare-cell is-pro">
                    {row.pro === true ? (
                      <IconCheck size={15} style={{ color: 'var(--signal)' }} />
                    ) : (
                      <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--signal)' }}>{row.pro}</span>
                    )}
                  </span>
                </div>
              ))}
            </section>

            <div style={{ fontSize: 11, color: 'var(--mute)', marginTop: -8, paddingLeft: 4 }}>
              {isAm
                ? '*በቀዳሚ ተደራሽነት በቀን 7 ጥያቄዎች — በቅርቡ ወደ 5 ይስተካከላል።'
                : '*Early access includes 7 free questions/day — tapers to 5.'}
            </div>

            {/* One-tap teaser to Enterprise Teams */}
            <button
              type="button"
              className="zf-teams-teaser"
              onClick={() => {
                triggerHaptic('select');
                setSegment('teams');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>
                  {isAm ? 'ለባንክ፣ ፊንቴክ ወይም ቡድን ይፈልጋሉ?' : 'For banks, fintechs or teams?'}
                </span>
                <span style={{ fontSize: 12, color: 'var(--mute)' }}>
                  {isAm ? 'የኢንተርፕራይዝ መከታተያ · 10,000 ብር/ወር' : 'Enterprise Monitor · 10,000 ETB/mo'}
                </span>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--link)',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{isAm ? 'እይ' : 'View'}</span>
                <IconChevronRight size={15} />
              </span>
            </button>
          </div>
        ) : (
          <div key="seg-teams" className="zf-view-enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Obsidian Enterprise Hero Card */}
            <section className="zf-plan-hero is-enterprise" aria-label={isAm ? 'ኢንተርፕራይዝ እቅድ' : 'Enterprise plan'}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className="zf-plan-hero-badge is-enterprise">
                  <IconBuilding size={12} />
                  <span>{isAm ? 'ኢንተርፕራይዝ · B2B' : 'Enterprise · B2B'}</span>
                </span>
                <span className="zf-plan-daily-pill">
                  {isAm ? '8k–15k እንደ ቡድን መጠን' : '8k–15k by seats'}
                </span>
              </div>

              <div className="zf-plan-price-row">
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span className="zf-plan-price-num" style={{ fontSize: 34 }}>10,000</span>
                  <span className="zf-plan-price-unit">
                    {isAm ? 'ብር / ወር' : 'ETB / mo'}
                  </span>
                </div>
              </div>

              <div className="zf-plan-feature-list">
                {teamFeatures.map((f) => (
                  <div key={f.title} className="zf-plan-feature-row">
                    <span className="zf-plan-feature-icon" aria-hidden="true">
                      {f.icon}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="zf-plan-feature-title" lang={ui}>{f.title}</div>
                      <div className="zf-plan-feature-desc" lang={ui}>{f.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 2 }}>
                <button
                  type="button"
                  className="zf-plan-hero-cta is-enterprise"
                  onClick={() => {
                    triggerHaptic('medium');
                    onChooseEnterprise();
                  }}
                >
                  <span>{isAm ? 'ኢንተርፕራይዝ ይጀምሩ' : 'Start Enterprise'}</span>
                  <IconArrowRight size={17} />
                </button>

                <div className="zf-plan-rails-row">
                  <span className="zf-plan-rail-chip">
                    <span className="zf-plan-rail-dot" style={{ backgroundColor: '#58c99d' }} />
                    <span>Telebirr</span>
                  </span>
                  <span className="zf-plan-rail-chip">
                    <span className="zf-plan-rail-dot" style={{ backgroundColor: '#f5b951' }} />
                    <span>Chapa</span>
                  </span>
                  <span className="zf-plan-rail-chip">
                    <span>{isAm ? 'ደረሰኝ ዝግጁ' : 'Invoice ready'}</span>
                  </span>
                </div>
              </div>
            </section>

            {/* Honest Billing Footnote */}
            <div className="zf-plan-footnote" role="note">
              <IconShield size={13.5} style={{ flexShrink: 0 }} />
              <span>
                {isAm
                  ? 'ቀዳሚ ተደራሽነት · የሙከራ ክፍያ · ዛሬ 0 ብር ይከፈላል'
                  : 'Early access · Sandbox checkout · 0 ETB charged today'}
              </span>
            </div>

            {/* Who uses Enterprise */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 2 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--mute)' }}>
                {isAm ? 'የተዘጋጀው ለ' : 'Built for'}
              </span>
              <div className="zf-plan-audience-row">
                {(isAm
                  ? ['ባንኮችና ፊንቴኮች', 'NGOዎች', 'ኤምባሲዎችና አማካሪዎች']
                  : ['Banks & Fintechs', 'NGOs', 'Embassies & Advisory']
                ).map((item) => (
                  <span key={item} className="zf-plan-audience-pill">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
