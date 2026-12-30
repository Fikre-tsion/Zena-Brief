'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BANK_CAPITAL_BARS,
  BANK_CAPITAL_TARGET_B,
  buildProChartGeometry,
  COMPLIANCE_DIRECTIVES,
  FX_PAIR_LIST,
  prioritizeDirectivesForRole,
  type BankCapitalBar,
  type FxPairCode,
  type FxRange,
  type MarketsApiResponse,
} from '@/lib/markets-data';
import type { Lang } from '@/lib/sources';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import {
  computeTrialAccess,
  OPEN_BETA_FREE_TRIALS,
  readTrialStart,
  readUserRole,
  USER_ROLES,
  writeTrialStart,
  writeUserRole,
  type UserRole,
} from '@/lib/trial';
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

const CHART_W = 332;
const CHART_H = 178;
const MARKETS_CACHE_KEY = 'zb:markets:last:v1';

function readCachedMarkets(): MarketsApiResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MARKETS_CACHE_KEY);
    if (!raw || raw.length > 100_000) return null;
    const parsed = JSON.parse(raw) as MarketsApiResponse;
    if (parsed?.ok && parsed.pairs && parsed.pairs['USD/ETB']) return parsed;
    return null;
  } catch {
    return null;
  }
}

function writeCachedMarkets(data: MarketsApiResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MARKETS_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Non-fatal in restricted WebViews.
  }
}

function formatAsOfShort(iso: string): string {
  const m = iso.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m[1]) - 1] ?? m[1]} ${Number(m[2])}`;
}

/**
 * Markets & Compliance — International-grade Decision Intelligence hub.
 * - 100% live public FX feeds (CBE Official API, Dashen Bank, Bank of Abyssinia, Frankfurter Ref).
 * - Official bank logos hosted locally in /public/banks/.
 * - Interactive crosshair scrubbing on FX chart & tap-to-inspect Capital bars.
 * - 5-Day Free Pro Trial (localStorage: zena_pro_trial_start) + Chapa v2 checkout.
 * - Role-based Business Impact Lens (localStorage: zena_user_role).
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
  const [range, setRange] = useState<FxRange>('30D');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [includeCbe, setIncludeCbe] = useState(false);
  const [selectedBank, setSelectedBank] = useState<BankCapitalBar | null>(null);

  const [trialStart, setTrialStart] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>('all');
  const [markets, setMarkets] = useState<MarketsApiResponse | null>(null);
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [marketsError, setMarketsError] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setTrialStart(readTrialStart());
    setRole(readUserRole());
  }, []);

  const fetchLiveMarkets = useCallback(async (allowRetry = true) => {
    setLoadingMarkets(true);
    setMarketsError(null);
    const attempt = async (): Promise<MarketsApiResponse> => {
      const res = await fetch('/api/markets', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as
        | (MarketsApiResponse & { error?: string })
        | { ok?: false; error?: string }
        | null;
      if (!res.ok || !data || !data.ok) {
        throw new Error((data && 'error' in data && data.error) || 'Live FX feeds unavailable.');
      }
      return data as MarketsApiResponse;
    };

    try {
      const payload = await attempt();
      setMarkets(payload);
      writeCachedMarkets(payload);
    } catch {
      if (allowRetry) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        try {
          const retried = await attempt();
          setMarkets(retried);
          writeCachedMarkets(retried);
          return;
        } catch {
          // Fall through to cached fallback / clean error copy.
        }
      }
      const cached = readCachedMarkets();
      if (cached) {
        setMarkets(cached);
        setMarketsError(null);
      } else {
        setMarketsError(
          isAm
            ? 'የቀጥታ FX ምንጭ ለጊዜው አይገኝም። ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።'
            : 'Live FX feed is temporarily unreachable. Please retry in a moment.',
        );
      }
    } finally {
      setLoadingMarkets(false);
    }
  }, [isAm]);

  useEffect(() => {
    const cached = readCachedMarkets();
    if (cached) setMarkets(cached);
    void fetchLiveMarkets(true);
  }, [fetchLiveMarkets]);

  const access = useMemo(
    () => computeTrialAccess(proPreview, trialStart),
    [proPreview, trialStart],
  );
  const { hasStartedTrial, isTrialActive, isTrialExpired, trialDaysLeft } = access;
  const hasProAccess = OPEN_BETA_FREE_TRIALS || access.hasProAccess;
  const canAskDirective = proPreview || OPEN_BETA_FREE_TRIALS;

  const startFreeTrial = useCallback(() => {
    triggerHaptic('success');
    const nowIso = new Date().toISOString();
    writeTrialStart(nowIso);
    setTrialStart(nowIso);
  }, []);

  const handleSelectRole = useCallback((next: UserRole) => {
    triggerHaptic('select');
    writeUserRole(next);
    setRole(next);
  }, []);

  const activePair = markets?.pairs[pairCode] ?? null;
  const fullSeries = activePair?.series ?? [];
  const series = useMemo(() => {
    if (fullSeries.length === 0) return [];
    return range === '7D' ? fullSeries.slice(-7) : fullSeries;
  }, [fullSeries, range]);

  const geom = useMemo(() => buildProChartGeometry(series, CHART_W, CHART_H), [series]);
  const scrubbedPoint = activeIdx !== null && geom.points[activeIdx] ? geom.points[activeIdx] : null;
  const latestPoint = geom.points.length > 0 ? geom.points[geom.points.length - 1] : null;
  const displayValue = scrubbedPoint?.value ?? activePair?.spot ?? latestPoint?.value ?? null;
  const displayDate = scrubbedPoint?.date ?? activePair?.asOf ?? markets?.asOf ?? null;

  const avgSpreadPct = useMemo(() => {
    const spreads = activePair?.spreads ?? [];
    if (spreads.length === 0) return null;
    const avg = spreads.reduce((acc, s) => acc + s.spreadPct, 0) / spreads.length;
    return Math.round(avg * 100) / 100;
  }, [activePair]);

  const bestBuy = useMemo(() => {
    const spreads = activePair?.spreads ?? [];
    return spreads.length > 0 ? Math.max(...spreads.map((s) => s.buy)) : null;
  }, [activePair]);

  const bestSell = useMemo(() => {
    const spreads = activePair?.spreads ?? [];
    return spreads.length > 0 ? Math.min(...spreads.map((s) => s.sell)) : null;
  }, [activePair]);

  const handlePointerScrub = useCallback(
    (clientX: number) => {
      if (!hasProAccess || !svgRef.current || geom.points.length === 0) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * CHART_W;
      let nearest = 0;
      let minDist = Infinity;
      for (let i = 0; i < geom.points.length; i++) {
        const d = Math.abs(geom.points[i].x - svgX);
        if (d < minDist) {
          minDist = d;
          nearest = i;
        }
      }
      if (nearest !== activeIdx) setActiveIdx(nearest);
    },
    [activeIdx, geom.points, hasProAccess],
  );

  const orderedDirectives = useMemo(() => prioritizeDirectivesForRole(COMPLIANCE_DIRECTIVES, role), [role]);
  const unlockedDirective = orderedDirectives[0];
  const lockedDirectives = orderedDirectives.slice(1);

  const visibleBanks = useMemo(
    () => (includeCbe ? BANK_CAPITAL_BARS : BANK_CAPITAL_BARS.filter((b) => b.ownership === 'private')),
    [includeCbe],
  );
  const scaleMax = includeCbe ? 165 : 44;
  const gridMarks = includeCbe ? [0, 50, 100, 150] : [0, 15, 30, 44];
  const targetPct = Math.min(100, Math.round((BANK_CAPITAL_TARGET_B / scaleMax) * 1000) / 10);
  const capitalAppliesToRole = role === 'investor' || role === 'bank';

  const renderGateOverlay = () => {
    if (hasProAccess) return null;
    return (
      <div className="zf-mk-gate-overlay">
        <div className="zf-mk-gate-stack">
          {!hasStartedTrial ? (
            <>
              <button type="button" className="zf-mk-unlock-btn" onClick={startFreeTrial}>
                <IconSparkle size={14} />
                <span lang={ui}>
                  {isAm ? 'የ5 ቀን ነጻ ሙከራ ጀምር' : 'Start 5-Day Free Trial'}
                </span>
              </button>
              <button
                type="button"
                className="zf-mk-gate-sub"
                onClick={() => {
                  triggerHaptic('light');
                  onUnlockPro();
                }}
              >
                {isAm
                  ? 'ወይም በ199 ብር/ወር በChapa ይመዝገቡ'
                  : 'or Subscribe Now · 199 ETB/mo via Chapa'}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="zf-mk-unlock-btn is-expired"
              onClick={() => {
                triggerHaptic('medium');
                onUnlockPro();
              }}
            >
              <IconSparkle size={14} />
              <span lang={ui}>
                {isAm
                  ? 'ሙከራው አብቅቷል · ፕሮ ክፈት (199 ብር/ወር)'
                  : 'Trial Ended · Unlock Pro (199 ETB/mo)'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderDirectiveCard = (
    dir: (typeof orderedDirectives)[number],
    interactive: boolean,
  ) => {
    const prompt = dir.askByRole[role] ?? dir.askByRole.all;
    return (
      <article
        key={dir.code}
        className={`zf-mk-dir-card${dir.severity === 'critical' ? ' is-critical' : ''}${
          dir.appliesToRole ? ' is-role-match' : ''
        }`}
      >
        <div className="zf-mk-dir-top">
          <div className="zf-mk-dir-codes">
            <span className="zf-mk-dir-code">{dir.code}</span>
            <span className="zf-mk-dir-issued">{dir.issuedLabel}</span>
          </div>
          <div className="zf-mk-dir-badges">
            {dir.appliesToRole && (
              <span className="zf-mk-applies-badge">
                {isAm ? 'ለእርስዎ' : 'APPLIES TO YOU'}
              </span>
            )}
            <span className={`zf-mk-dir-sev${dir.severity === 'critical' ? ' is-critical' : ''}`}>
              {dir.severity === 'critical' ? (isAm ? 'ወሳኝ' : 'Key rule') : isAm ? 'ቅጣት' : 'Penalty'}
            </span>
          </div>
        </div>
        <h3 className="zf-mk-dir-title" lang={ui}>
          {isAm ? dir.titleAm : dir.titleEn}
        </h3>
        <p className="zf-mk-dir-meta" lang={ui}>
          <strong>{isAm ? 'መስፈርት፡ ' : 'Rule: '}</strong>
          {isAm ? dir.limitAm : dir.limitEn}
        </p>
        <p className="zf-mk-dir-risk" lang={ui}>
          <strong>{isAm ? 'ተጽዕኖ፡ ' : 'Impact: '}</strong>
          <em>{isAm ? dir.riskAm : dir.riskEn}</em>
        </p>
        <button
          type="button"
          className={`zf-mk-ask-btn${!canAskDirective ? ' is-pro-only' : ''}`}
          tabIndex={interactive ? 0 : -1}
          onClick={() => {
            triggerHaptic('light');
            if (!canAskDirective) {
              onUnlockPro();
              return;
            }
            onAskCompliance(isAm ? prompt.am : prompt.en);
          }}
        >
          {canAskDirective ? (
            <span>{isAm ? 'AI ይጠይቁ →' : 'Ask AI →'}</span>
          ) : (
            <>
              <IconSparkle size={12} />
              <span>{isAm ? 'AI ይጠይቁ · ፕሮ' : 'Ask AI · Pro'}</span>
            </>
          )}
        </button>
      </article>
    );
  };

  const capitalSection = (
    <section
      key="capital-section"
      className={`zf-mk-section zf-mk-cap-card${capitalAppliesToRole ? ' is-role-match' : ''}`}
      aria-label={isAm ? 'የባንኮች ካፒታል ከ15 ቢሊዮን ጋር' : 'Bank Capital vs. 15B ETB Target'}
    >
      <div className="zf-mk-sec-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="zf-mk-sec-title">
            <IconBarChart size={15} style={{ color: 'var(--link)' }} />
            <span>{isAm ? 'የባንኮች ካፒታል vs 15B ብር' : 'Bank Capital vs. 15B ETB'}</span>
          </span>
          {capitalAppliesToRole && (
            <span className="zf-mk-applies-badge">
              {isAm ? 'ለእርስዎ' : 'APPLIES TO YOU'}
            </span>
          )}
        </div>
        <span className="zf-mk-sample-pill">
          {isAm ? 'FY24/25–25/26 ሪፖርት' : 'FY24/25–25/26 Filings'}
        </span>
      </div>

      <div className="zf-mk-cap-toolbar">
        <div className="zf-mk-scale-tabs" role="tablist" aria-label="Bank scope">
          <button
            type="button"
            role="tab"
            aria-selected={!includeCbe}
            className={`zf-mk-scale-btn${!includeCbe ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setIncludeCbe(false);
              setSelectedBank(null);
            }}
          >
            {isAm ? 'የግል ባንኮች' : 'Private Banks'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={includeCbe}
            className={`zf-mk-scale-btn${includeCbe ? ' is-active' : ''}`}
            onClick={() => {
              triggerHaptic('select');
              setIncludeCbe(true);
              setSelectedBank(null);
            }}
          >
            {isAm ? 'CBE ጨምሮ' : 'Incl. CBE'}
          </button>
        </div>
        <span className="zf-mk-cap-hint">{isAm ? 'ለዝርዝር ይንኩ' : 'Tap bar for filing'}</span>
      </div>

      <div className="zf-mk-gate-box">
        <div className={!hasProAccess ? 'zf-mk-blurred' : undefined} aria-hidden={!hasProAccess}>
          <div className="zf-mk-bars-wrap">
            {/* Subtle vertical gridlines */}
            {gridMarks.map((tick) => {
              const pct = Math.min(100, Math.round((tick / scaleMax) * 1000) / 10);
              return (
                <div
                  key={tick}
                  className="zf-mk-grid-line"
                  style={{ left: `calc(104px + (100% - 156px) * ${pct / 100})` }}
                  aria-hidden="true"
                >
                  <span className="zf-mk-grid-label">{tick === 0 ? '0' : `${tick}B`}</span>
                </div>
              );
            })}

            {/* Dashed 15B ETB proposed target line */}
            <div
              className="zf-mk-target-line"
              style={{ left: `calc(104px + (100% - 156px) * ${targetPct / 100})` }}
              aria-hidden="true"
            >
              <span className="zf-mk-target-label">15B Target</span>
            </div>

            {visibleBanks.map((bank) => {
              const pct = Math.min(100, Math.round((bank.capitalB / scaleMax) * 1000) / 10);
              const meets = bank.capitalB >= BANK_CAPITAL_TARGET_B;
              const gap = Math.round((bank.capitalB - BANK_CAPITAL_TARGET_B) * 10) / 10;
              const isSelected = selectedBank?.id === bank.id;

              return (
                <button
                  key={bank.id}
                  type="button"
                  tabIndex={hasProAccess ? 0 : -1}
                  className={`zf-mk-bar-row${isSelected ? ' is-selected' : ''}`}
                  onClick={() => {
                    triggerHaptic('select');
                    setSelectedBank((prev) => (prev?.id === bank.id ? null : bank));
                  }}
                >
                  <span className="zf-mk-bar-id">
                    <span className="zf-bank-logo-badge">
                      <img src={bank.logo} alt={bank.fullName} width={20} height={20} loading="lazy" />
                    </span>
                    <span className="zf-mk-bar-name">{bank.name}</span>
                  </span>

                  <span className="zf-mk-bar-track">
                    <span
                      className={`zf-mk-bar-fill${meets ? ' is-pass' : ''}`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </span>

                  <span className={`zf-mk-bar-val${meets ? ' is-pass' : ''}`}>
                    {bank.capitalB.toFixed(1)}B
                    <small className={meets ? 'is-pass' : 'is-gap'}>
                      {gap >= 0 ? `+${gap.toFixed(1)}` : gap.toFixed(1)}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>

          {selectedBank && (
            <div className="zf-mk-bank-detail" role="status">
              <span className="zf-bank-logo-badge is-lg">
                <img src={selectedBank.logo} alt={selectedBank.fullName} width={24} height={24} />
              </span>
              <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                <div className="zf-mk-detail-name">
                  {selectedBank.fullName}{' '}
                  <span className="zf-mk-detail-fy">{selectedBank.fiscalYear}</span>
                </div>
                <div className="zf-mk-detail-src">{selectedBank.sourceNote}</div>
              </div>
              <strong className="zf-mk-detail-num">{selectedBank.capitalB.toFixed(1)}B ETB</strong>
            </div>
          )}

          <p className="zf-mk-footnote" lang={ui}>
            {isAm
              ? 'ይፋዊ የሂሳብ ሪፖርቶች ከNBE 15B ብር ረቂቅ ዝቅተኛ ካፒታል (2032) ግብ ጋር ሲነጻጸሩ።'
              : 'Reported paid-up capital vs. NBE’s proposed 15B ETB phased threshold (2032).'}
          </p>
        </div>

        {renderGateOverlay()}
      </div>
    </section>
  );

  const complianceSection = (
    <section
      key="compliance-section"
      className="zf-mk-section"
      aria-label={isAm ? 'የNBE መመሪያና ቅጣት ራዳር' : 'NBE Compliance & Penalty Radar'}
    >
      <div className="zf-mk-sec-head">
        <span className="zf-mk-sec-title">
          <IconShield size={15} style={{ color: 'var(--gold)' }} />
          <span>{isAm ? 'የNBE መመሪያና ቅጣት ራዳር' : 'NBE Compliance & Penalty Radar'}</span>
        </span>
        <span className="zf-mk-sec-note">{isAm ? 'ከNBE PDF ያረጋግጡ' : 'Verify via nbe.gov.et'}</span>
      </div>

      {/* Top prioritized card unlocked for Free preview */}
      {renderDirectiveCard(unlockedDirective, true)}

      {/* Remaining cards gated behind 5-Day Trial / Pro */}
      <div className="zf-mk-gate-box">
        <div
          className={`zf-mk-dir-stack${!hasProAccess ? ' zf-mk-blurred' : ''}`}
          aria-hidden={!hasProAccess}
        >
          {lockedDirectives.map((dir) => renderDirectiveCard(dir, hasProAccess))}
        </div>
        {renderGateOverlay()}
      </div>
    </section>
  );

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
        {!OPEN_BETA_FREE_TRIALS && !proPreview && isTrialActive && (
          <button
            type="button"
            className="zf-mk-trial-pill"
            onClick={() => {
              triggerHaptic('light');
              onUnlockPro();
            }}
          >
            <IconSparkle size={12} />
            <span lang={ui}>
              {isAm
                ? `ፕሮ ሙከራ · ${trialDaysLeft} ቀን ቀረ · አሻሽል`
                : `Pro Trial · ${trialDaysLeft} ${trialDaysLeft === 1 ? 'day' : 'days'} left · Upgrade`}
            </span>
          </button>
        )}

        <p className="zf-mk-sub" lang={ui}>
          {isAm
            ? 'ከይፋዊ የባንክ ገጾች የተወሰደ ቀጥታ መረጃና የNBE መመሪያ ፍጥነት።'
            : 'Live official bank FX rates, audited filings & NBE regulatory speed.'}
        </p>

        {/* Role-Based "Business Impact Lens" */}
        <div className="zf-mk-role-rail" role="tablist" aria-label={isAm ? 'የሥራ ሚና' : 'Business Impact Lens'}>
          {USER_ROLES.map((item) => {
            const active = role === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`zf-mk-role-pill${active ? ' is-active' : ''}`}
                onClick={() => handleSelectRole(item.id)}
              >
                {isAm ? item.labelAm : item.labelEn}
              </button>
            );
          })}
        </div>

        {/* MODULE 1: Live Interactive FX Pulse Card */}
        <section className="zf-mk-fx-card" aria-label={isAm ? 'ቀጥታ የውጭ ምንዛሬ ምት' : 'Live FX Pulse'}>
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
                      setActiveIdx(null);
                    }}
                  >
                    {code}
                  </button>
                );
              })}
            </div>

            {markets && (
              <span className="zf-mk-live-badge">
                <i className="zf-mk-live-dot" aria-hidden="true" />
                <span>LIVE · {formatAsOfShort(markets.asOf)}</span>
              </span>
            )}
          </div>

          {loadingMarkets && !markets ? (
            <div className="zf-mk-loading" role="status">
              <div className="zf-mk-skel-lg" />
              <div className="zf-mk-skel-chart" />
            </div>
          ) : marketsError && !markets ? (
            <div className="zf-mk-error" role="alert">
              <p>{marketsError}</p>
              <button type="button" className="zf-mk-retry-btn" onClick={() => void fetchLiveMarkets()}>
                {isAm ? 'እንደገና ሞክር' : 'Retry live feed'}
              </button>
            </div>
          ) : activePair ? (
            <>
              <div className="zf-mk-rate-row">
                <div>
                  <div className="zf-mk-rate-label">
                    {activePair.label} · {scrubbedPoint ? formatAsOfShort(scrubbedPoint.date) : activePair.seriesSource}
                    {displayDate && !scrubbedPoint ? ` · ${formatAsOfShort(displayDate)}` : ''}
                  </div>
                  <div className="zf-mk-rate-val">
                    {displayValue !== null ? displayValue.toFixed(2) : '—'} <small>ETB</small>
                  </div>
                </div>
                <span className={`zf-mk-delta${geom.changePct < 0 ? ' is-down' : ''}`}>
                  {geom.changePct >= 0 ? '+' : ''}
                  {geom.changePct.toFixed(2)}% · {range}
                </span>
              </div>

              <div className="zf-mk-gate-box">
                <div className={!hasProAccess ? 'zf-mk-blurred' : undefined} aria-hidden={!hasProAccess}>
                  {/* Interactive Scrub Controls & Hint */}
                  <div className="zf-mk-range-row">
                    <span className="zf-mk-chart-hint">
                      {scrubbedPoint && scrubbedPoint.buy !== undefined && scrubbedPoint.sell !== undefined
                        ? `Buy ${scrubbedPoint.buy.toFixed(2)} · Sell ${scrubbedPoint.sell.toFixed(2)}`
                        : isAm
                          ? 'ለቀን ዋጋ ገበታውን ይንኩ'
                          : 'Drag chart to inspect daily rate'}
                    </span>
                    <div className="zf-mk-range-toggle" role="group" aria-label="Time range">
                      {(['7D', '30D'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          className={`zf-mk-range-btn${range === r ? ' is-active' : ''}`}
                          tabIndex={hasProAccess ? 0 : -1}
                          onClick={() => {
                            triggerHaptic('select');
                            setRange(r);
                            setActiveIdx(null);
                          }}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive Pro Smooth-Spline SVG Chart */}
                  {geom.points.length >= 2 ? (
                    <svg
                      ref={svgRef}
                      className="zf-mk-svg"
                      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                      role="img"
                      aria-label={`${pairCode} ${range} historical FX chart from ${activePair.seriesSource}`}
                      onPointerDown={(e) => handlePointerScrub(e.clientX)}
                      onPointerMove={(e) => {
                        if (e.buttons > 0 || e.pointerType === 'mouse') {
                          handlePointerScrub(e.clientX);
                        }
                      }}
                      onPointerLeave={() => setActiveIdx(null)}
                      onPointerUp={() => setActiveIdx(null)}
                    >
                      <defs>
                        <linearGradient id="zbFxFillPro" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={geom.changePct >= 0 ? '#10b981' : '#f15b35'} stopOpacity="0.34" />
                          <stop offset="100%" stopColor={geom.changePct >= 0 ? '#10b981' : '#f15b35'} stopOpacity="0.01" />
                        </linearGradient>
                        <linearGradient id="zbFxLinePro" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#ffb347" />
                          <stop offset="55%" stopColor="#f15b35" />
                          <stop offset="100%" stopColor={geom.changePct >= 0 ? '#34d399' : '#ff6c9a'} />
                        </linearGradient>
                      </defs>

                      {/* Horizontal dashed gridlines & Y-axis ticks */}
                      {geom.yTicks.map((t) => (
                        <g key={`y-${t.pos}`}>
                          <line
                            x1={geom.plotLeft}
                            x2={geom.plotRight}
                            y1={t.pos}
                            y2={t.pos}
                            stroke="rgba(255,255,255,0.08)"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={geom.plotLeft - 7}
                            y={t.pos + 3.5}
                            textAnchor="end"
                            fontSize="9.5"
                            fill="#8d8980"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {t.label}
                          </text>
                        </g>
                      ))}

                      {/* X-axis date labels */}
                      {geom.xTicks.map((t, i) => (
                        <text
                          key={`x-${i}`}
                          x={t.pos}
                          y={CHART_H - 6}
                          textAnchor={i === 0 ? 'start' : i === geom.xTicks.length - 1 ? 'end' : 'middle'}
                          fontSize="9.5"
                          fill="#8d8980"
                        >
                          {t.label}
                        </text>
                      ))}

                      <path d={geom.areaPath} fill="url(#zbFxFillPro)" />
                      <path
                        d={geom.linePath}
                        fill="none"
                        stroke="url(#zbFxLinePro)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {/* Crosshair / active point */}
                      {(() => {
                        const pt = scrubbedPoint ?? latestPoint;
                        if (!pt) return null;
                        return (
                          <g>
                            {scrubbedPoint && (
                              <line
                                x1={pt.x}
                                x2={pt.x}
                                y1={geom.plotTop}
                                y2={geom.plotBottom}
                                stroke="rgba(255,255,255,0.34)"
                                strokeDasharray="3 3"
                              />
                            )}
                            <circle cx={pt.x} cy={pt.y} r="8" fill="#f15b35" opacity="0.28" />
                            <circle cx={pt.x} cy={pt.y} r="4" fill="#ffb347" stroke="#131316" strokeWidth="1.5" />
                          </g>
                        );
                      })()}
                    </svg>
                  ) : (
                    <div className="zf-mk-chart-empty">Historical series unavailable right now.</div>
                  )}

                  {/* Compact Period Stat Strip */}
                  <div className="zf-mk-stats-strip">
                    <div>
                      <span>{range} High</span>
                      <strong>{geom.high.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span>{range} Low</span>
                      <strong>{geom.low.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span>Avg Spread</span>
                      <strong>{avgSpreadPct !== null ? `${avgSpreadPct.toFixed(2)}%` : '—'}</strong>
                    </div>
                  </div>

                  {/* Live Official Bank Spread Table with Authentic Logos */}
                  {activePair.spreads.length > 0 && (
                    <>
                      <div className="zf-mk-spread-head">
                        <span>{isAm ? 'ባንክ' : 'Official Bank'}</span>
                        <span>{isAm ? 'ግዢ' : 'Cash Buy'}</span>
                        <span>{isAm ? 'ሽያጭ' : 'Cash Sell'}</span>
                      </div>
                      <div className="zf-mk-spread-list">
                        {activePair.spreads.map((row) => (
                          <button
                            key={row.id}
                            type="button"
                            className="zf-mk-spread-row"
                            tabIndex={hasProAccess ? 0 : -1}
                            onClick={() => openExternal(row.sourceUrl)}
                          >
                            <span className="zf-mk-bank-id">
                              <span className="zf-bank-logo-badge">
                                <img src={row.logo} alt={row.bank} width={20} height={20} loading="lazy" />
                              </span>
                              <span className="zf-mk-bank-text">
                                <span className="zf-mk-bank-name">{row.bank}</span>
                                <small className="zf-mk-bank-meta">
                                  Spread {row.spreadPct.toFixed(2)}%
                                </small>
                              </span>
                            </span>
                            <span className={`zf-mk-num${bestBuy === row.buy ? ' is-best' : ''}`}>
                              {row.buy.toFixed(2)}
                            </span>
                            <span className={`zf-mk-num is-sell${bestSell === row.sell ? ' is-best' : ''}`}>
                              {row.sell.toFixed(2)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {renderGateOverlay()}
              </div>
            </>
          ) : null}
        </section>

        {/* Prioritize Capital Chart above Compliance when Investor lens is active */}
        {role === 'investor' ? (
          <>
            {capitalSection}
            {complianceSection}
          </>
        ) : (
          <>
            {complianceSection}
            {capitalSection}
          </>
        )}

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
