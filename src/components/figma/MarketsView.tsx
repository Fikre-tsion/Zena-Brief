'use client';

import { useMemo, useState } from 'react';
import {
  BANK_CAPITAL_BARS,
  BANK_CAPITAL_TARGET_B,
  buildSparklineGeometry,
  COMPLIANCE_DIRECTIVES,
  FX_PAIR_LIST,
  FX_PAIRS,
  type FxPairCode,
  type FxRange,
} from '@/lib/markets-data';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconArrowRight, IconBarChart, IconShield, IconSparkle } from './ModernIcons';
import { UpgradePill } from './UpgradePill';

interface MarketsViewProps {
  ui: Lang;
  proPreview: boolean;
  onChangeUi: (next: Lang) => void;
  onAskCompliance: (question: string) => void;
  onUnlockPro: () => void;
  onOpenPlans: () => void;
}

const CHART_W = 300;
const CHART_H = 104;
const BAR_SCALE_MAX = 42;

/**
 * Markets & Compliance — Decision Intelligence hub.
 * Lightweight inline SVG charts (zero charting libraries), strict Honesty Rule labels
 * on indicative/demo figures, and soft blur Pro Teaser Gate wired to Chapa v2.
 */
export function MarketsView({
  ui,
  proPreview,
  onChangeUi,
  onAskCompliance,
  onUnlockPro,
  onOpenPlans,
}: MarketsViewProps) {
  const isAm = ui === 'am';
  const [pairCode, setPairCode] = useState<FxPairCode>('USD/ETB');
  const [range, setRange] = useState<FxRange>('7D');

  const pair = FX_PAIRS[pairCode];
  const series = range === '7D' ? pair.series7d : pair.series30d;
  const latestRate = series[series.length - 1];
  const geom = useMemo(() => buildSparklineGeometry(series, CHART_W, CHART_H, 10), [series]);

  const unlockedDirective = COMPLIANCE_DIRECTIVES[0];
  const lockedDirectives = COMPLIANCE_DIRECTIVES.slice(1);
  const targetPct = Math.round((BANK_CAPITAL_TARGET_B / BAR_SCALE_MAX) * 1000) / 10;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Editorial Top Bar */}
      <header className="zf-appbar zf-appbar--dense" style={{ minHeight: 64 }}>
        <h1 className="zf-page-title-serif" lang={ui}>
          {isAm ? 'ገበያ' : 'Markets'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>
        <UpgradePill ui={ui} proPreview={proPreview} variant="compact" onClick={onOpenPlans} />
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

      <div className="zf-mk-wrap">
        <p className="zf-mk-sub" lang={ui}>
          {isAm
            ? 'ለባንኮች፣ ኩባንያዎችና ባለሀብቶች የውሳኔና የመመሪያ ፍጥነት መረጃ።'
            : 'Decision intelligence & NBE regulatory speed for Ethiopian teams.'}
        </p>

        {/* MODULE 1: FX Pulse Card (Dark Obsidian Signature Card) */}
        <section className="zf-mk-fx-card" aria-label={isAm ? 'የውጭ ምንዛሬ ምት' : 'FX Pulse'}>
          <div className="zf-mk-fx-top">
            <div className="zf-mk-pair-row" role="tablist" aria-label="Currency pair">
              {FX_PAIR_LIST.map((code) => {
                const active = pairCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`zf-mk-pair-pill${active ? ' is-active' : ''}`}
                    onClick={() => {
                      triggerHaptic('select');
                      setPairCode(code);
                    }}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
            <span className="zf-mk-demo-badge">
              {isAm ? 'ማሳያ' : 'Indicative / Demo Feed'}
            </span>
          </div>

          <div className="zf-mk-rate-row">
            <div>
              <div className="zf-mk-rate-label">{pair.label} · NBE Indicative</div>
              <div className="zf-mk-rate-val">
                {latestRate.toFixed(2)} <small>ETB</small>
              </div>
            </div>
            <span className="zf-mk-delta">
              {geom.changePct >= 0 ? '+' : ''}
              {geom.changePct.toFixed(1)}% · {range}
            </span>
          </div>

          {/* Gated Area on FX Card for Free users (30D Chart + Bank Spreads) */}
          <div className="zf-mk-gate-box">
            <div className={!proPreview ? 'zf-mk-blurred' : undefined} aria-hidden={!proPreview}>
              <div className="zf-mk-range-row">
                <span className="zf-mk-chart-hint">
                  {isAm ? 'አመላካች የዋጋ ዝንባሌ' : 'Indicative trend'}
                </span>
                <div className="zf-mk-range-toggle" role="group" aria-label="Time range">
                  {(['7D', '30D'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`zf-mk-range-btn${range === r ? ' is-active' : ''}`}
                      tabIndex={proPreview ? 0 : -1}
                      onClick={() => {
                        triggerHaptic('select');
                        setRange(r);
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <svg
                className="zf-mk-svg"
                viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                role="img"
                aria-label={`${pairCode} ${range} indicative sparkline`}
              >
                <defs>
                  <linearGradient id="zbFxFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f15b35" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="#ffb347" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id="zbFxLine" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#ffb347" />
                    <stop offset="65%" stopColor="#f15b35" />
                    <stop offset="100%" stopColor="#ff6c9a" />
                  </linearGradient>
                </defs>
                <path d={geom.areaPath} fill="url(#zbFxFill)" />
                <path
                  d={geom.linePath}
                  fill="none"
                  stroke="url(#zbFxLine)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx={geom.lastX} cy={geom.lastY} r="4" fill="#ffb347" />
                <circle cx={geom.lastX} cy={geom.lastY} r="8" fill="#f15b35" opacity="0.28" />
              </svg>

              <div className="zf-mk-spread-head">
                <span>{isAm ? 'ባንክ / ምንጭ' : 'Bank'}</span>
                <span>{isAm ? 'ግዢ' : 'Buying'}</span>
                <span>{isAm ? 'ሽያጭ' : 'Selling'}</span>
              </div>
              <div className="zf-mk-spread-list">
                {pair.spreads.map((row) => (
                  <div key={row.bank} className="zf-mk-spread-row">
                    <span className="zf-mk-bank-name">{row.bank}</span>
                    <span className="zf-mk-num">{row.buy.toFixed(2)}</span>
                    <span className="zf-mk-num is-sell">{row.sell.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>

            {!proPreview && (
              <div className="zf-mk-gate-overlay">
                <button
                  type="button"
                  className="zf-mk-unlock-btn"
                  onClick={() => {
                    triggerHaptic('medium');
                    onUnlockPro();
                  }}
                >
                  <IconSparkle size={14} />
                  <span lang={ui}>
                    {isAm
                      ? 'ፕሮ መረጃ ክፈት · 199 ብር/ወር'
                      : 'Unlock Pro Intelligence · 199 ETB/mo'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* MODULE 2: NBE Compliance & Penalty Radar */}
        <section className="zf-mk-section" aria-label={isAm ? 'የNBE መመሪያና ቅጣት ራዳር' : 'NBE Compliance & Penalty Radar'}>
          <div className="zf-mk-sec-head">
            <span className="zf-mk-sec-title">
              <IconShield size={15} style={{ color: 'var(--gold)' }} />
              <span>{isAm ? 'የNBE መመሪያና ቅጣት ራዳር' : 'NBE Compliance & Penalty Radar'}</span>
            </span>
            <span className="zf-mk-sec-note">{isAm ? 'ሙሉ PDF ያረጋግጡ' : 'Verify PDFs via NBE'}</span>
          </div>

          {/* 1st Directive Card — Unlocked for Free */}
          <article className="zf-mk-dir-card is-critical">
            <div className="zf-mk-dir-top">
              <span className="zf-mk-dir-code">{unlockedDirective.code}</span>
              <span className="zf-mk-dir-sev is-critical">
                {isAm ? 'ወሳኝ' : 'High risk'}
              </span>
            </div>
            <h3 className="zf-mk-dir-title" lang={ui}>
              {isAm ? unlockedDirective.titleAm : unlockedDirective.titleEn}
            </h3>
            <p className="zf-mk-dir-meta" lang={ui}>
              <strong>{isAm ? 'ገደብ፡ ' : 'Limit: '}</strong>
              {isAm ? unlockedDirective.limitAm : unlockedDirective.limitEn}
            </p>
            <p className="zf-mk-dir-risk" lang={ui}>
              <strong>{isAm ? 'ስጋት፡ ' : 'Risk: '}</strong>
              <em>{isAm ? unlockedDirective.riskAm : unlockedDirective.riskEn}</em>
            </p>
            <button
              type="button"
              className="zf-mk-ask-btn"
              onClick={() => {
                triggerHaptic('light');
                onAskCompliance(isAm ? unlockedDirective.askAm : unlockedDirective.askEn);
              }}
            >
              <span>{isAm ? 'AI ይጠይቁ →' : 'Ask AI →'}</span>
            </button>
          </article>

          {/* Remaining 2 Directive Cards — Pro Teaser Gate */}
          <div className="zf-mk-gate-box">
            <div className={`zf-mk-dir-stack${!proPreview ? ' zf-mk-blurred' : ''}`} aria-hidden={!proPreview}>
              {lockedDirectives.map((dir) => (
                <article key={dir.code} className="zf-mk-dir-card">
                  <div className="zf-mk-dir-top">
                    <span className="zf-mk-dir-code">{dir.code}</span>
                    <span className="zf-mk-dir-sev">{isAm ? 'ከፍተኛ' : 'Penalty'}</span>
                  </div>
                  <h3 className="zf-mk-dir-title" lang={ui}>
                    {isAm ? dir.titleAm : dir.titleEn}
                  </h3>
                  <p className="zf-mk-dir-meta" lang={ui}>
                    <strong>{isAm ? 'ገደብ፡ ' : 'Limit: '}</strong>
                    {isAm ? dir.limitAm : dir.limitEn}
                  </p>
                  <p className="zf-mk-dir-risk" lang={ui}>
                    <strong>{isAm ? 'ስጋት፡ ' : 'Risk: '}</strong>
                    <em>{isAm ? dir.riskAm : dir.riskEn}</em>
                  </p>
                  <button
                    type="button"
                    className="zf-mk-ask-btn"
                    tabIndex={proPreview ? 0 : -1}
                    onClick={() => {
                      triggerHaptic('light');
                      onAskCompliance(isAm ? dir.askAm : dir.askEn);
                    }}
                  >
                    <span>{isAm ? 'AI ይጠይቁ →' : 'Ask AI →'}</span>
                  </button>
                </article>
              ))}
            </div>

            {!proPreview && (
              <div className="zf-mk-gate-overlay">
                <button
                  type="button"
                  className="zf-mk-unlock-btn"
                  onClick={() => {
                    triggerHaptic('medium');
                    onUnlockPro();
                  }}
                >
                  <IconSparkle size={14} />
                  <span lang={ui}>
                    {isAm
                      ? 'ፕሮ መረጃ ክፈት · 199 ብር/ወር'
                      : 'Unlock Pro Intelligence · 199 ETB/mo'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* MODULE 3: Bank Capital vs 15B ETB Target (Horizontal Inline SVG Bar Chart) */}
        <section className="zf-mk-section zf-mk-cap-card" aria-label={isAm ? 'የባንኮች ካፒታል ከ15 ቢሊዮን ጋር' : 'Bank Capital vs. 15B ETB Target'}>
          <div className="zf-mk-sec-head">
            <span className="zf-mk-sec-title">
              <IconBarChart size={15} style={{ color: 'var(--link)' }} />
              <span>{isAm ? 'ካፒታል vs 15B ብር' : 'Bank Capital vs. 15B ETB'}</span>
            </span>
            <span className="zf-mk-sample-pill">
              {isAm ? 'ናሙና መረጃ' : 'Indicative · Sample'}
            </span>
          </div>

          <div className="zf-mk-gate-box">
            <div className={!proPreview ? 'zf-mk-blurred' : undefined} aria-hidden={!proPreview}>
              <div className="zf-mk-bars-wrap">
                {/* Vertical dashed 15B ETB threshold line */}
                <div
                  className="zf-mk-target-line"
                  style={{ left: `calc(72px + (100% - 118px) * ${targetPct / 100})` }}
                  aria-hidden="true"
                >
                  <span className="zf-mk-target-label">15B ETB</span>
                </div>

                {BANK_CAPITAL_BARS.map((bank) => {
                  const pct = Math.min(100, Math.round((bank.capitalB / BAR_SCALE_MAX) * 1000) / 10);
                  const meets = bank.capitalB >= BANK_CAPITAL_TARGET_B;
                  return (
                    <div key={bank.name} className="zf-mk-bar-row">
                      <span className="zf-mk-bar-name">{bank.name}</span>
                      <div className="zf-mk-bar-track">
                        <svg
                          viewBox="0 0 100 12"
                          preserveAspectRatio="none"
                          width="100%"
                          height="12"
                          aria-hidden="true"
                        >
                          <rect x="0" y="0" width="100" height="12" rx="6" fill="var(--soft)" />
                          <rect
                            x="0"
                            y="0"
                            width={pct}
                            height="12"
                            rx="6"
                            fill={meets ? '#1e8e5a' : '#f15b35'}
                          />
                        </svg>
                      </div>
                      <span className={`zf-mk-bar-val${meets ? ' is-pass' : ''}`}>
                        {bank.capitalB.toFixed(1)}B
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="zf-mk-footnote" lang={ui}>
                {isAm
                  ? 'ማሳያ አሃዞች — በSBB/95/2025 ከ15 ቢሊዮን ብር ግብ ጋር ንጽጽር።'
                  : 'Illustrative benchmarks plotted against the proposed 15B ETB target.'}
              </p>
            </div>

            {!proPreview && (
              <div className="zf-mk-gate-overlay">
                <button
                  type="button"
                  className="zf-mk-unlock-btn"
                  onClick={() => {
                    triggerHaptic('medium');
                    onUnlockPro();
                  }}
                >
                  <IconSparkle size={14} />
                  <span lang={ui}>
                    {isAm
                      ? 'ፕሮ መረጃ ክፈት · 199 ብር/ወር'
                      : 'Unlock Pro Intelligence · 199 ETB/mo'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Clean B2B Team Speed Footer */}
        <button
          type="button"
          className="zf-mk-b2b-strip"
          onClick={() => {
            triggerHaptic('light');
            onOpenPlans();
          }}
        >
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
              {isAm ? 'ለባንኮችና የሕግ ቢሮዎች · B2B' : 'Decision Intelligence for Teams'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--mute)' }} lang={ui}>
              {isAm
                ? '199 ብር Pro · 9,999 ብር/ወር Enterprise'
                : 'Pro 199 ETB/mo · Enterprise 9,999 ETB/mo'}
            </div>
          </div>
          <IconArrowRight size={16} style={{ color: 'var(--link)', flexShrink: 0 }} />
        </button>
      </div>
    </div>
  );
}
