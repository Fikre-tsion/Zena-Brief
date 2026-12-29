'use client';

import { useMemo, useRef, useState } from 'react';
import {
  buildSmoothPath,
  computeCapitalGapAnalysis,
  computeLineScenario,
  computeSpreadOpportunities,
  formatSignedEtb,
  formatSignedPct,
} from '@/lib/copilot-analytics';
import type { CopilotVisual } from '@/lib/copilot-schema';

interface CopilotVisualRendererProps {
  visuals: readonly CopilotVisual[];
}

const TONE_COLOR = {
  ok: 'var(--dv-pos)',
  warn: 'var(--dv-warn)',
  risk: 'var(--dv-focal-text)',
  neutral: 'var(--ink)',
} as const;

const TONE_BG = {
  ok: 'var(--mint)',
  warn: 'var(--cream)',
  risk: 'var(--wash)',
  neutral: 'var(--soft)',
} as const;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const span = Math.min(359.85, endAngle - startAngle);
  const start = polarToCartesian(cx, cy, r, startAngle + span);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function shortVisualTabLabel(v: CopilotVisual): string {
  switch (v.type) {
    case 'line_chart':
      return 'Trend';
    case 'bar_chart':
      return 'Capital';
    case 'table':
      return 'Spreads';
    case 'donut_chart':
      return 'Share';
    case 'flow_diagram':
      return 'Rule Flow';
    case 'timeline':
      return 'Timeline';
    case 'comparison_cards':
      return 'Matrix';
    case 'checklist':
      return 'Checklist';
    case 'kpi_strip':
      return 'Metrics';
    case 'callout':
      return 'Note';
  }
}

/* -------------------------------------------------------------------------- */
/* 1. FX Line Chart — Actual (interactive scrub) | IMF Scenario Fan | Data    */
/* -------------------------------------------------------------------------- */
function LineChartCard({
  visual,
  cardId,
}: {
  visual: Extract<CopilotVisual, { type: 'line_chart' }>;
  cardId: string;
}) {
  const [tab, setTab] = useState<'actual' | 'scenarios' | 'data'>('actual');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const summary = useMemo(
    () => computeLineScenario(visual.points, visual.unit, visual.title),
    [visual.points, visual.title, visual.unit],
  );

  // Dimensions with generous right gutter for direct end-labels (IMF / FT grammar)
  const W = 340;
  const H = 196;
  const padL = 44;
  const padR = tab === 'scenarios' ? 76 : 16;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baselineY = padT + plotH;

  // Domain adapts cleanly across Actual vs Scenario fan so curves never clip.
  const { dMin, dMax } = useMemo(() => {
    if (tab === 'scenarios' && summary.scenarioPoints.length > 0) {
      const lows = [summary.min, ...summary.scenarioPoints.map((p) => p.low2)];
      const highs = [summary.max, ...summary.scenarioPoints.map((p) => p.high2)];
      const lo = Math.min(...lows);
      const hi = Math.max(...highs);
      const pad = Math.max(0.1, (hi - lo) * 0.14);
      return { dMin: Math.max(0, lo - pad), dMax: hi + pad };
    }
    return { dMin: summary.domainMin, dMax: summary.domainMax };
  }, [summary, tab]);

  const span = Math.max(0.01, dMax - dMin);
  const yOf = (val: number) => padT + plotH - ((val - dMin) / span) * plotH;

  const totalXCount =
    tab === 'scenarios' && summary.hasScenario
      ? visual.points.length + summary.scenarioPoints.length
      : visual.points.length;

  const xOf = (i: number) => padL + (i / Math.max(1, totalXCount - 1)) * plotW;

  const actualCoords = visual.points.map((p, i) => ({ x: xOf(i), y: yOf(p.value), ...p }));
  const actualPath = buildSmoothPath(actualCoords);
  const areaPath =
    actualCoords.length >= 2
      ? `${actualPath} L ${actualCoords[actualCoords.length - 1].x.toFixed(2)} ${baselineY} L ${actualCoords[0].x.toFixed(2)} ${baselineY} Z`
      : '';

  const yTicks = [dMin, dMin + span * 0.5, dMax].map((v) => ({
    val: v,
    y: yOf(v),
    label: v >= 100 ? v.toFixed(1) : v.toFixed(2),
  }));

  const meanY = yOf(summary.mean);
  const lastActual = actualCoords[actualCoords.length - 1];
  const firstActual = actualCoords[0];
  const activePt = hoverIdx !== null && actualCoords[hoverIdx] ? actualCoords[hoverIdx] : null;
  const activeDeltaPct =
    activePt && firstActual && firstActual.value > 0
      ? ((activePt.value - firstActual.value) / firstActual.value) * 100
      : summary.deltaPct;

  const handleScrub = (clientX: number) => {
    if (tab !== 'actual' || !svgRef.current || actualCoords.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    let minD = Infinity;
    for (let i = 0; i < actualCoords.length; i++) {
      const d = Math.abs(actualCoords[i].x - svgX);
      if (d < minD) {
        minD = d;
        best = i;
      }
    }
    setHoverIdx(best);
  };

  // Scenario polygons & collision-avoided end-labels
  const scen = useMemo(() => {
    if (!summary.hasScenario || !lastActual) return null;
    const baseIdx = actualCoords.length - 1;
    const baseCoords = [
      { x: lastActual.x, y: lastActual.y },
      ...summary.scenarioPoints.map((p, k) => ({ x: xOf(baseIdx + k + 1), y: yOf(p.base) })),
    ];
    const hi1 = [{ x: lastActual.x, y: lastActual.y }, ...summary.scenarioPoints.map((p, k) => ({ x: xOf(baseIdx + k + 1), y: yOf(p.high1) }))];
    const lo1 = [{ x: lastActual.x, y: lastActual.y }, ...summary.scenarioPoints.map((p, k) => ({ x: xOf(baseIdx + k + 1), y: yOf(p.low1) }))];
    const hi2 = [{ x: lastActual.x, y: lastActual.y }, ...summary.scenarioPoints.map((p, k) => ({ x: xOf(baseIdx + k + 1), y: yOf(p.high2) }))];
    const lo2 = [{ x: lastActual.x, y: lastActual.y }, ...summary.scenarioPoints.map((p, k) => ({ x: xOf(baseIdx + k + 1), y: yOf(p.low2) }))];

    const poly = (top: Array<{ x: number; y: number }>, bot: Array<{ x: number; y: number }>) =>
      [...top, ...[...bot].reverse()].map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const endPt = summary.scenarioPoints[summary.scenarioPoints.length - 1];
    const endX = xOf(baseIdx + summary.scenarioPoints.length);
    const pctVsLast = (v: number) => ((v - summary.last) / Math.max(0.01, summary.last)) * 100;

    // Separate right-gutter direct labels vertically >= 14px apart
    const rawLabels = [
      { id: 'stress', text: `High ${formatSignedPct(pctVsLast(endPt.high1), 1)}`, y: yOf(endPt.high1), color: 'var(--dv-focal-text)' },
      { id: 'base', text: `Drift ${formatSignedPct(pctVsLast(endPt.base), 1)}`, y: yOf(endPt.base), color: 'var(--dv-cool)' },
      { id: 'cons', text: `Low ${formatSignedPct(pctVsLast(endPt.low1), 1)}`, y: yOf(endPt.low1), color: 'var(--dv-pos)' },
    ].sort((a, b) => a.y - b.y);
    for (let i = 1; i < rawLabels.length; i++) {
      if (rawLabels[i].y - rawLabels[i - 1].y < 14) {
        rawLabels[i].y = rawLabels[i - 1].y + 14;
      }
    }
    return {
      dividerX: lastActual.x,
      basePath: buildSmoothPath(baseCoords),
      innerPoly: poly(hi1, lo1),
      outerPoly: poly(hi2, lo2),
      endX,
      labels: rawLabels,
      endStepLabel: endPt.label,
    };
  }, [actualCoords.length, lastActual, summary, xOf, yOf]);

  const gradId = `dv-area-${cardId}`;
  const fanOuterGradId = `dv-fan-o-${cardId}`;
  const fanInnerGradId = `dv-fan-i-${cardId}`;
  const glowId = `dv-glow-${cardId}`;

  // Signature vibrant Zena Coral / Emerald polarity matching the user's light & dark reference boards
  const isDown = summary.deltaPct < -0.15;
  const strokeToken = isDown ? 'var(--dv-pos-vivid)' : 'var(--dv-coral-vivid)';
  const softBgToken = isDown ? 'var(--dv-pos-soft)' : 'var(--dv-coral-soft)';
  const textAccentToken = isDown ? 'var(--dv-pos)' : 'var(--dv-focal-text)';

  // Exact peak & trough coordinates for editorial callout markers ("Highest / Lowest")
  const peakIdx = useMemo(() => {
    let best = 0;
    for (let i = 1; i < actualCoords.length; i++) {
      if (actualCoords[i].value > actualCoords[best].value) best = i;
    }
    return best;
  }, [actualCoords]);
  const troughIdx = useMemo(() => {
    let best = 0;
    for (let i = 1; i < actualCoords.length; i++) {
      if (actualCoords[i].value < actualCoords[best].value) best = i;
    }
    return best;
  }, [actualCoords]);
  const peakPt = actualCoords[peakIdx];
  const troughPt = actualCoords[troughIdx];

  return (
    <section className="zf-dv-card" aria-label={summary.headline}>
      <div className="zf-dv-head">
        <div className="zf-dv-titles">
          <h4 className="zf-dv-title">{summary.headline}</h4>
          <p className="zf-dv-sub">{summary.subtitle}</p>
        </div>
        <div className="zf-dv-hero-stat">
          <span className="zf-dv-hero-val">
            {(activePt?.value ?? summary.last).toFixed(2)}
          </span>
          <span
            className="zf-dv-delta-badge"
            style={{ color: textAccentToken, backgroundColor: softBgToken }}
          >
            {activeDeltaPct > 0.01 ? '▲ ' : activeDeltaPct < -0.01 ? '▼ ' : ''}
            {formatSignedPct(activeDeltaPct)}
          </span>
        </div>
      </div>

      {/* Segmented control: Actual | Scenarios | Data */}
      <div className="zf-dv-seg" role="tablist" aria-label="Chart view">
        {([
          { id: 'actual' as const, label: 'Actual' },
          ...(summary.hasScenario ? [{ id: 'scenarios' as const, label: 'Scenarios' }] : []),
          { id: 'data' as const, label: 'Data' },
        ]).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`zf-dv-seg-btn${tab === item.id ? ' is-active' : ''}`}
            onClick={() => {
              setTab(item.id);
              setHoverIdx(null);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'data' ? (
        <div className="zf-dv-table-wrap">
          <table className="zf-dv-table">
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Date</th>
                <th style={{ textAlign: 'right' }}>{visual.unit}</th>
                <th style={{ textAlign: 'right' }}>vs Start</th>
              </tr>
            </thead>
            <tbody>
              {visual.points.map((pt, i) => {
                const dPct = firstActual && firstActual.value > 0 ? ((pt.value - firstActual.value) / firstActual.value) * 100 : 0;
                return (
                  <tr key={`${pt.label}-${i}`}>
                    <td>{pt.label}</td>
                    <td style={{ textAlign: 'right' }}>{pt.value.toFixed(2)}</td>
                    <td style={{ textAlign: 'right', color: Math.abs(dPct) < 0.01 ? 'var(--mute)' : dPct > 0 ? 'var(--dv-focal-text)' : 'var(--dv-pos)' }}>
                      {formatSignedPct(dPct)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="zf-dv-plot-wrap">
          {tab === 'actual' && activePt && (
            <div className="zf-dv-tooltip" role="status">
              <strong>{activePt.label}</strong>
              <span>{activePt.value.toFixed(2)} {visual.unit}</span>
              <span style={{ color: textAccentToken }}>{formatSignedPct(activeDeltaPct)}</span>
            </div>
          )}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            width="100%"
            role="img"
            aria-label={summary.headline}
            className="zf-dv-svg"
            onPointerDown={(e) => handleScrub(e.clientX)}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'mouse') handleScrub(e.clientX);
            }}
            onPointerLeave={() => setHoverIdx(null)}
            onPointerUp={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeToken} stopOpacity="0.34" />
                <stop offset="52%" stopColor={strokeToken} stopOpacity="0.11" />
                <stop offset="100%" stopColor={strokeToken} stopOpacity="0" />
              </linearGradient>
              <linearGradient id={fanOuterGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={strokeToken} stopOpacity="0.06" />
                <stop offset="100%" stopColor={strokeToken} stopOpacity="0.13" />
              </linearGradient>
              <linearGradient id={fanInnerGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={strokeToken} stopOpacity="0.16" />
                <stop offset="100%" stopColor={strokeToken} stopOpacity="0.26" />
              </linearGradient>
              <filter id={glowId} x="-15%" y="-25%" width="130%" height="150%">
                <feDropShadow dx="0" dy="3" stdDeviation="2.6" floodColor={strokeToken} floodOpacity="0.38" />
              </filter>
            </defs>

            {/* Horizontal-only hairline gridlines + Y-axis labels */}
            {yTicks.map((t, ti) => (
              <g key={ti}>
                <line
                  x1={padL}
                  x2={padL + plotW}
                  y1={t.y}
                  y2={t.y}
                  stroke="var(--dv-grid)"
                  strokeWidth={ti === 0 ? 1 : 0.75}
                  strokeDasharray={ti === 0 ? undefined : '3 3'}
                />
                <text x={padL - 7} y={t.y + 4} textAnchor="end" className="zf-dv-axis-txt">
                  {t.label}
                </text>
              </g>
            ))}

            {/* Period mean reference line (Actual view) */}
            {tab === 'actual' && (
              <line
                x1={padL}
                x2={padL + plotW}
                y1={meanY}
                y2={meanY}
                stroke="var(--dv-peer)"
                strokeWidth="0.9"
                strokeDasharray="2 3"
                opacity="0.55"
              />
            )}

            {/* Scenario Fan Bands (luminous horizontal fade) */}
            {tab === 'scenarios' && scen && (
              <g>
                <polygon points={scen.outerPoly} fill={`url(#${fanOuterGradId})`} />
                <polygon points={scen.innerPoly} fill={`url(#${fanInnerGradId})`} />
                <line
                  x1={scen.dividerX}
                  x2={scen.dividerX}
                  y1={padT}
                  y2={baselineY}
                  stroke="var(--dv-peer)"
                  strokeWidth="1"
                  strokeDasharray="4 3"
                />
                <text x={scen.dividerX} y={padT - 5} textAnchor="middle" className="zf-dv-axis-txt">
                  Today
                </text>
                <path
                  d={scen.basePath}
                  fill="none"
                  stroke={strokeToken}
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  strokeLinecap="round"
                />
                {scen.labels.map((lbl) => (
                  <text key={lbl.id} x={scen.endX + 6} y={lbl.y + 3.5} className="zf-dv-end-label" style={{ fill: lbl.color }}>
                    {lbl.text}
                  </text>
                ))}
              </g>
            )}

            {/* Luminous gradient area + glowing smooth spline */}
            {tab === 'actual' && <path d={areaPath} fill={`url(#${gradId})`} />}
            <path
              d={actualPath}
              fill="none"
              stroke={strokeToken}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#${glowId})`}
            />

            {/* Peak & Trough callout annotations ("Highest / Lowest" reference mechanism) */}
            {tab === 'actual' && !activePt && peakPt && troughPt && summary.max > summary.min && (
              <g>
                <circle cx={peakPt.x} cy={peakPt.y} r="3" fill={strokeToken} stroke="var(--card)" strokeWidth="1.5" />
                <text
                  x={peakPt.x}
                  y={Math.max(11, peakPt.y - 8)}
                  textAnchor={peakPt.x < padL + 36 ? 'start' : peakPt.x > padL + plotW - 36 ? 'end' : 'middle'}
                  className="zf-dv-callout-txt"
                >
                  High {peakPt.value.toFixed(2)}
                </text>
                {troughIdx !== peakIdx && (
                  <>
                    <circle cx={troughPt.x} cy={troughPt.y} r="3" fill="var(--ink)" stroke="var(--card)" strokeWidth="1.5" />
                    <text
                      x={troughPt.x}
                      y={Math.min(baselineY - 5, troughPt.y + 14)}
                      textAnchor={troughPt.x < padL + 36 ? 'start' : troughPt.x > padL + plotW - 36 ? 'end' : 'middle'}
                      className="zf-dv-callout-txt is-low"
                    >
                      Low {troughPt.value.toFixed(2)}
                    </text>
                  </>
                )}
              </g>
            )}

            {/* Active / terminal pulsing beacon */}
            {(() => {
              const marker = activePt ?? lastActual;
              if (!marker) return null;
              return (
                <g>
                  {activePt && (
                    <line x1={marker.x} x2={marker.x} y1={padT} y2={baselineY} stroke={strokeToken} strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
                  )}
                  <circle cx={marker.x} cy={marker.y} r="7.5" fill={strokeToken} opacity="0.22" />
                  <circle cx={marker.x} cy={marker.y} r="3.6" fill={strokeToken} stroke="var(--card)" strokeWidth="1.8" />
                </g>
              );
            })()}

            {/* X-axis dates */}
            {firstActual && (
              <text x={padL} y={H - 6} textAnchor="start" className="zf-dv-axis-txt">
                {firstActual.label}
              </text>
            )}
            {lastActual && (
              <text x={lastActual.x} y={H - 6} textAnchor={tab === 'scenarios' ? 'middle' : 'end'} className="zf-dv-axis-txt">
                {lastActual.label}
              </text>
            )}
            {tab === 'scenarios' && scen && (
              <text x={scen.endX} y={H - 6} textAnchor="end" className="zf-dv-axis-txt">
                {scen.endStepLabel}
              </text>
            )}
          </svg>

          {tab === 'scenarios' && (
            <div className="zf-dv-caveat">
              Illustrative 5-step band from observed daily volatility (σ = {summary.dailyVolPct.toFixed(2)}%/day). Not a forecast.
            </div>
          )}
          {tab === 'actual' && (
            <div className="zf-dv-hint">Tap or drag chart to inspect exact daily rate</div>
          )}
        </div>
      )}

      {/* Executive 3-stat summary ledger ("Today / Highest / Average") */}
      <div className="zf-dv-ledger zf-dv-num">
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Latest</span>
          <strong className="zf-dv-ledger-val">{summary.last.toFixed(2)}</strong>
        </div>
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Highest</span>
          <strong className="zf-dv-ledger-val">{summary.max.toFixed(2)}</strong>
        </div>
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Average</span>
          <strong className="zf-dv-ledger-val">{summary.mean.toFixed(2)}</strong>
        </div>
      </div>

      <div className="zf-dv-foot">
        <span>{visual.source}</span>
        <span className="zf-dv-num">σ {summary.dailyVolPct.toFixed(2)}%/day</span>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Bank Spreads Dumbbell / Savings Card (McKinsey "What to Improve")       */
/* -------------------------------------------------------------------------- */
function SpreadDumbbellCard({
  visual,
}: {
  visual: Extract<CopilotVisual, { type: 'table' }>;
}) {
  const [tab, setTab] = useState<'spreads' | 'savings' | 'data'>('spreads');
  const [selectedBank, setSelectedBank] = useState<string | null>(null);

  const opp = useMemo(
    () => computeSpreadOpportunities(visual.rows, visual.title),
    [visual.rows, visual.title],
  );

  if (!opp) {
    return <PlainTableCard visual={visual} />;
  }

  const rateSpan = Math.max(0.5, opp.maxRate - opp.minRate);
  const padMin = opp.minRate - rateSpan * 0.1;
  const padMax = opp.maxRate + rateSpan * 0.1;
  const totalSpan = Math.max(0.5, padMax - padMin);
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - padMin) / totalSpan) * 100));

  return (
    <section className="zf-dv-card" aria-label={opp.headline}>
      <div className="zf-dv-head">
        <div className="zf-dv-titles">
          <h4 className="zf-dv-title">{opp.headline}</h4>
          <p className="zf-dv-sub">{opp.subtitle}</p>
        </div>
      </div>

      <div className="zf-dv-seg" role="tablist" aria-label="Spread view">
        {([
          { id: 'spreads' as const, label: 'Spreads' },
          ...(opp.rows.length >= 2 ? [{ id: 'savings' as const, label: 'Savings' }] : []),
          { id: 'data' as const, label: 'Data' },
        ]).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`zf-dv-seg-btn${tab === item.id ? ' is-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'spreads' && (
        <div className="zf-dv-dumbbell">
          <div className="zf-dv-legend-inline">
            <span><i className="zf-dv-dot-buy" aria-hidden="true" /> Buy (bank pays)</span>
            <span><i className="zf-dv-dot-sell" aria-hidden="true" /> Sell (bank charges)</span>
          </div>
          {opp.rows.map((r) => {
            const left = pct(r.buy);
            const right = pct(r.sell);
            const active = selectedBank === r.bank;
            return (
              <button
                key={r.bank}
                type="button"
                className={`zf-dv-db-row${active ? ' is-selected' : ''}`}
                onClick={() => setSelectedBank((p) => (p === r.bank ? null : r.bank))}
              >
                <span className="zf-dv-db-bank">
                  {r.bank.replace('Bank of Abyssinia', 'Abyssinia').replace(' Bank', '')}
                  {r.isTightest && opp.rows.length >= 2 && <span className="zf-dv-badge-ok">Best</span>}
                </span>
                <span className="zf-dv-db-track" aria-hidden="true">
                  <span className="zf-dv-db-rule" />
                  <span
                    className={`zf-dv-db-span${r.isTightest ? ' is-best' : ''}`}
                    style={{ left: `${left}%`, width: `${Math.max(2, right - left)}%` }}
                  />
                  <span className={`zf-dv-db-dot is-buy${r.isTightest ? ' is-best' : ''}`} style={{ left: `${left}%` }} />
                  <span className={`zf-dv-db-dot is-sell${r.isTightest ? ' is-best' : ''}`} style={{ left: `${right}%` }} />
                </span>
                <span className="zf-dv-db-val zf-dv-num">{r.spreadPct.toFixed(2)}%</span>
                {active && (
                  <span className="zf-dv-db-detail zf-dv-num">
                    Buy {r.buy.toFixed(2)} · Sell {r.sell.toFixed(2)} · Gap {r.gapEtb.toFixed(2)} ETB
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {tab === 'savings' && (
        <div className="zf-dv-imp-grid">
          <div className="zf-dv-imp-card">
            <span className="zf-dv-imp-label">Buying 1,000 FX with ETB</span>
            <strong className="zf-dv-imp-val">−{opp.buySavePer1k.toLocaleString('en-US')} ETB</strong>
            <span className="zf-dv-imp-note">
              {opp.bestSell.bank} ({opp.bestSell.sell.toFixed(2)}) vs {opp.worstSell.bank} ({opp.worstSell.sell.toFixed(2)})
            </span>
          </div>
          <div className="zf-dv-imp-card">
            <span className="zf-dv-imp-label">Selling 1,000 FX for ETB</span>
            <strong className="zf-dv-imp-val">+{opp.sellGainPer1k.toLocaleString('en-US')} ETB</strong>
            <span className="zf-dv-imp-note">
              {opp.bestBuy.bank} ({opp.bestBuy.buy.toFixed(2)}) vs {opp.worstBuy.bank} ({opp.worstBuy.buy.toFixed(2)})
            </span>
          </div>
        </div>
      )}

      {tab === 'data' && <PlainTableBody visual={visual} />}

      <div className="zf-dv-ledger zf-dv-num">
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Best Buy</span>
          <strong className="zf-dv-ledger-val">{opp.bestBuy.buy.toFixed(2)}</strong>
        </div>
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Best Sell</span>
          <strong className="zf-dv-ledger-val">{opp.bestSell.sell.toFixed(2)}</strong>
        </div>
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Save / 1k</span>
          <strong className="zf-dv-ledger-val" style={{ color: 'var(--dv-pos)' }}>
            {Math.max(opp.buySavePer1k, opp.sellGainPer1k).toLocaleString('en-US')}
          </strong>
        </div>
      </div>

      <div className="zf-dv-foot">
        <span>{visual.source}</span>
        <span>Tap row for quotes</span>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Stephen Few Bullet Graph — Bank Capital vs 5B Active & 15B Draft        */
/* -------------------------------------------------------------------------- */
function CapitalBulletCard({
  visual,
}: {
  visual: Extract<CopilotVisual, { type: 'bar_chart' }>;
}) {
  const [tab, setTab] = useState<'gap' | 'pace' | 'data'>('gap');
  const [excludeCbe, setExcludeCbe] = useState(false);
  const activeVal = visual.baselineTarget?.value ?? 5;
  const targetVal = visual.target?.value ?? 15;

  const hasCbe = useMemo(
    () => visual.bars.some((b) => /\bcbe\b/i.test(b.label)) && visual.bars.length > 2,
    [visual.bars],
  );
  const visibleBars = useMemo(
    () => (excludeCbe && hasCbe ? visual.bars.filter((b) => !/\bcbe\b/i.test(b.label)) : visual.bars),
    [excludeCbe, hasCbe, visual.bars],
  );

  const analysis = useMemo(
    () => computeCapitalGapAnalysis(visibleBars, visual.unit, activeVal, targetVal),
    [activeVal, targetVal, visibleBars, visual.unit],
  );

  const maxVal = analysis.maxVal;
  const pct = (v: number) => Math.max(0, Math.min(100, (v / maxVal) * 100));
  const shortfalls = analysis.rows.filter((r) => !r.meetsTarget);

  return (
    <section className="zf-dv-card" aria-label={analysis.headline}>
      <div className="zf-dv-head">
        <div className="zf-dv-titles">
          <h4 className="zf-dv-title">{analysis.headline}</h4>
          <p className="zf-dv-sub">
            {excludeCbe ? 'Private banks zoomed view · ' : ''}
            {analysis.subtitle}
          </p>
        </div>
      </div>

      <div className="zf-dv-toolbar-split">
        <div className="zf-dv-seg" role="tablist" aria-label="Capital view">
          {([
            { id: 'gap' as const, label: 'Gap' },
            ...(shortfalls.length > 0 ? [{ id: 'pace' as const, label: 'Pace' }] : []),
            { id: 'data' as const, label: 'Data' },
          ]).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`zf-dv-seg-btn${tab === item.id ? ' is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {hasCbe && tab === 'gap' && (
          <button
            type="button"
            className={`zf-dv-zoom-pill${excludeCbe ? ' is-active' : ''}`}
            onClick={() => setExcludeCbe((v) => !v)}
          >
            {excludeCbe ? 'Incl. CBE' : 'Private only'}
          </button>
        )}
      </div>

      {tab === 'gap' && (
        <div className="zf-dv-bullets">
          {analysis.rows.map((row) => {
            const barGrad = row.meetsTarget
              ? 'linear-gradient(90deg, #0d9488, #2dd4bf)'
              : row.meetsActive
                ? 'linear-gradient(90deg, #f15b35, #ff9673)'
                : 'linear-gradient(90deg, #b91c1c, #f15b35)';
            return (
              <div key={row.label} className="zf-dv-bul-row">
                <span className="zf-dv-bul-label" title={row.note}>
                  {row.label}
                </span>
                <div className="zf-dv-bul-track" aria-hidden="true">
                  <span className="zf-dv-bul-b1" style={{ width: `${Math.min(100, pct(targetVal * 0.5))}%` }} />
                  <span className="zf-dv-bul-b2" style={{ width: `${Math.min(100, pct(targetVal * 0.85))}%` }} />
                  <span className="zf-dv-bul-b3" style={{ width: `${Math.min(100, pct(targetVal))}%` }} />
                  <span
                    className="zf-dv-bul-measure"
                    style={{ width: `${Math.max(4, pct(row.value))}%`, background: barGrad }}
                  />
                  <span className="zf-dv-bul-mark-active" style={{ left: `${pct(activeVal)}%` }} />
                  <span className="zf-dv-bul-mark-target" style={{ left: `${pct(targetVal)}%` }} />
                </div>
                <span className="zf-dv-bul-val zf-dv-num">
                  <strong>{row.value.toFixed(1)}B</strong>
                  <small style={{ color: row.meetsTarget ? 'var(--dv-pos)' : 'var(--dv-focal-text)' }}>
                    {formatSignedEtb(row.gapToTarget)}
                  </small>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'pace' && (
        <div className="zf-dv-table-wrap">
          <table className="zf-dv-table">
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Bank</th>
                <th style={{ textAlign: 'right' }}>Gap</th>
                <th style={{ textAlign: 'right' }}>+10%/yr</th>
                <th style={{ textAlign: 'right' }}>+20%/yr</th>
                <th style={{ textAlign: 'right' }}>+30%/yr</th>
              </tr>
            </thead>
            <tbody>
              {shortfalls.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td style={{ textAlign: 'right', color: 'var(--dv-focal-text)' }}>{formatSignedEtb(r.gapToTarget)}B</td>
                  <td style={{ textAlign: 'right' }}>{r.yearsAt10 !== null ? `${r.yearsAt10}y` : '—'}</td>
                  <td style={{ textAlign: 'right' }}>{r.yearsAt20 !== null ? `${r.yearsAt20}y` : '—'}</td>
                  <td style={{ textAlign: 'right' }}>{r.yearsAt30 !== null ? `${r.yearsAt30}y` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="zf-dv-caveat" style={{ marginTop: 8 }}>
            Years to reach {targetVal}B at illustrative compound annual capital retention — not a forecast.
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="zf-dv-table-wrap">
          <table className="zf-dv-table">
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Bank</th>
                <th style={{ textAlign: 'right' }}>{visual.unit}</th>
                <th style={{ textAlign: 'right' }}>vs {targetVal}B</th>
                <th style={{ textAlign: 'right' }}>Filing</th>
              </tr>
            </thead>
            <tbody>
              {analysis.rows.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td style={{ textAlign: 'right' }}>{r.value.toFixed(1)}</td>
                  <td style={{ textAlign: 'right', color: r.meetsTarget ? 'var(--dv-pos)' : 'var(--dv-focal-text)' }}>
                    {formatSignedEtb(r.gapToTarget)}
                  </td>
                  <td style={{ textAlign: 'right', color: 'var(--mute)' }}>{r.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="zf-dv-ledger zf-dv-num">
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Cleared {targetVal}B</span>
          <strong className="zf-dv-ledger-val">{analysis.clearedTargetCount} / {analysis.rows.length}</strong>
        </div>
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Median Gap</span>
          <strong className="zf-dv-ledger-val" style={{ color: analysis.medianShortfallB < 0 ? 'var(--dv-focal-text)' : 'var(--dv-pos)' }}>
            {analysis.medianShortfallB < 0 ? `${analysis.medianShortfallB.toFixed(1)}B` : 'Met'}
          </strong>
        </div>
        <div className="zf-dv-ledger-cell">
          <span className="zf-dv-ledger-lbl">Total</span>
          <strong className="zf-dv-ledger-val">{analysis.totalB.toFixed(1)}B</strong>
        </div>
      </div>

      <div className="zf-dv-foot">
        <span>{visual.source}</span>
        <span>Solid {activeVal}B · Dashed {targetVal}B</span>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Share Breakdown — FT Ranked Bars default | Refined Ring                 */
/* -------------------------------------------------------------------------- */
function ShareBreakdownCard({
  visual,
}: {
  visual: Extract<CopilotVisual, { type: 'donut_chart' }>;
}) {
  const total = visual.slices.reduce((s, sl) => s + sl.value, 0) || 1;
  const sorted = [...visual.slices].sort((a, b) => b.value - a.value);
  const hasSmallSlice = sorted.some((sl) => (sl.value / total) * 100 < 8);
  const [view, setView] = useState<'bars' | 'ring'>(hasSmallSlice ? 'bars' : 'ring');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const leader = sorted[0];
  const leaderPct = leader ? (leader.value / total) * 100 : 0;
  const headline = leader
    ? `${leader.label} holds ${leaderPct.toFixed(1)}% of total (${total.toFixed(1)} ${visual.unit})`
    : visual.title;

  let cursor = 0;
  const segments = sorted.map((sl) => {
    const angle = (sl.value / total) * 360;
    const path = describeArcSlice(58, 58, 44, cursor, cursor + angle);
    cursor += angle;
    return { ...sl, path, pct: (sl.value / total) * 100 };
  });

  const activeSeg = activeIdx !== null ? segments[activeIdx] : null;

  return (
    <section className="zf-dv-card" aria-label={headline}>
      <div className="zf-dv-head">
        <div className="zf-dv-titles">
          <h4 className="zf-dv-title">{headline}</h4>
          <p className="zf-dv-sub">{visual.title} · {visual.unit}</p>
        </div>
      </div>

      <div className="zf-dv-seg" role="tablist" aria-label="Share display">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'bars'}
          className={`zf-dv-seg-btn${view === 'bars' ? ' is-active' : ''}`}
          onClick={() => setView('bars')}
        >
          Ranked Bars
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'ring'}
          className={`zf-dv-seg-btn${view === 'ring' ? ' is-active' : ''}`}
          onClick={() => setView('ring')}
        >
          Ring
        </button>
      </div>

      {view === 'bars' ? (
        <div className="zf-dv-share-bars">
          {segments.map((seg, i) => (
            <button
              key={`${seg.label}-${i}`}
              type="button"
              className="zf-dv-share-row"
              style={{ opacity: activeIdx === null || activeIdx === i ? 1 : 0.4 }}
              onClick={() => setActiveIdx((p) => (p === i ? null : i))}
            >
              <span className="zf-dv-share-top">
                <span className="zf-dv-share-name">{seg.label}</span>
                <span className="zf-dv-share-num zf-dv-num">
                  {seg.value.toFixed(1)} {visual.unit} · {seg.pct.toFixed(1)}%
                </span>
              </span>
              <span className="zf-dv-share-track">
                <span
                  className="zf-dv-share-fill"
                  style={{
                    width: `${Math.max(2, seg.pct)}%`,
                    backgroundColor: i === 0 ? 'var(--dv-cool)' : i === 1 ? 'var(--dv-focal)' : 'var(--dv-peer)',
                  }}
                />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="zf-cg-donut-row">
          <svg viewBox="0 0 116 116" width={116} height={116} role="img" aria-label={headline} style={{ flexShrink: 0 }}>
            {segments.map((seg, si) => (
              <path
                key={`${seg.label}-${si}`}
                d={seg.path}
                fill="none"
                stroke={seg.color}
                strokeWidth="12"
                strokeLinecap="butt"
                style={{
                  opacity: activeIdx === null || activeIdx === si ? 1 : 0.28,
                  cursor: 'pointer',
                  transition: 'opacity 0.16s ease',
                }}
                onClick={() => setActiveIdx((p) => (p === si ? null : si))}
              />
            ))}
            <text x="58" y="54" textAnchor="middle" className="zf-dv-ring-num">
              {activeSeg ? activeSeg.value.toFixed(1) : total.toFixed(1)}
            </text>
            <text x="58" y="68" textAnchor="middle" className="zf-dv-axis-txt">
              {activeSeg ? `${activeSeg.pct.toFixed(0)}%` : visual.unit}
            </text>
          </svg>
          <div className="zf-cg-donut-legend">
            {segments.map((seg, si) => (
              <button
                key={`${seg.label}-leg-${si}`}
                type="button"
                className="zf-dv-leg-btn"
                style={{ opacity: activeIdx === null || activeIdx === si ? 1 : 0.4 }}
                onClick={() => setActiveIdx((p) => (p === si ? null : si))}
              >
                <span className="zf-cg-legend-dot" style={{ backgroundColor: seg.color }} aria-hidden="true" />
                <span className="zf-cg-legend-label">{seg.label}</span>
                <span className="zf-cg-legend-pct zf-dv-num">{seg.pct.toFixed(1)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="zf-dv-foot">
        <span>{visual.source}</span>
        <span>Tap item to focus</span>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Hairline Editorial Table                                                */
/* -------------------------------------------------------------------------- */
function PlainTableBody({ visual }: { visual: Extract<CopilotVisual, { type: 'table' }> }) {
  return (
    <div className="zf-dv-table-wrap">
      <table className="zf-dv-table">
        <thead>
          <tr>
            {visual.columns.map((col) => (
              <th key={col.key} style={{ textAlign: col.align }}>{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visual.rows.map((row, ri) => (
            <tr key={ri}>
              {visual.columns.map((col) => {
                const cell = row[col.key];
                let formatted: string | number = cell;
                if (typeof cell === 'number') {
                  if (col.key === 'spread' || /%/.test(col.label)) formatted = `${cell.toFixed(2)}%`;
                  else if (col.key === 'buy' || col.key === 'sell') formatted = cell.toFixed(2);
                  else formatted = cell.toLocaleString('en-US', { maximumFractionDigits: 2 });
                }
                return (
                  <td key={col.key} style={{ textAlign: col.align }}>
                    {formatted}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlainTableCard({ visual }: { visual: Extract<CopilotVisual, { type: 'table' }> }) {
  return (
    <section className="zf-dv-card" aria-label={visual.title}>
      <div className="zf-dv-head">
        <div className="zf-dv-titles">
          <h4 className="zf-dv-title">{visual.title}</h4>
        </div>
      </div>
      <PlainTableBody visual={visual} />
      <div className="zf-dv-foot"><span>{visual.source}</span></div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. FT Editorial Timeline & Directive Flow (shape + luminance status!)      */
/* -------------------------------------------------------------------------- */
function FlowCard({ visual }: { visual: Extract<CopilotVisual, { type: 'flow_diagram' }> }) {
  const [openStep, setOpenStep] = useState<string | null>(visual.steps[visual.steps.length - 1]?.id ?? null);

  return (
    <section className="zf-dv-card" aria-label={visual.title}>
      <div className="zf-dv-head">
        <div className="zf-dv-titles">
          <h4 className="zf-dv-title">{visual.title}</h4>
          <p className="zf-dv-sub">Tap any stage to expand compliance details</p>
        </div>
      </div>

      <div className="zf-dv-spine">
        {visual.steps.map((step, si) => {
          const edgeLabel = visual.edges.find((e) => e.from === step.id)?.label;
          const isOpen = openStep === step.id;
          const statusShape =
            step.tone === 'ok'
              ? 'is-active-node'
              : step.tone === 'warn'
                ? 'is-draft-node'
                : step.tone === 'risk'
                  ? 'is-risk-node'
                  : 'is-amended-node';

          return (
            <div key={step.id} className="zf-dv-spine-row">
              <div className="zf-dv-spine-rail" aria-hidden="true">
                <span className={`zf-dv-node ${statusShape}`} />
                {si < visual.steps.length - 1 && (
                  <span className={`zf-dv-stem${step.tone === 'warn' ? ' is-dashed' : ''}`} />
                )}
              </div>
              <button
                type="button"
                className={`zf-dv-spine-btn${isOpen ? ' is-open' : ''}`}
                aria-expanded={isOpen}
                onClick={() => setOpenStep((p) => (p === step.id ? null : step.id))}
              >
                <div className="zf-dv-spine-top">
                  <span className="zf-dv-spine-title">{step.label}</span>
                  {edgeLabel && <span className="zf-dv-status-pill">{edgeLabel}</span>}
                </div>
                {step.detail && isOpen && <div className="zf-dv-spine-detail">{step.detail}</div>}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Switcher — Max 1 Primary Card Visible (No Scroll Walls!)              */
/* -------------------------------------------------------------------------- */
export function CopilotVisualRenderer({ visuals }: CopilotVisualRendererProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);

  if (!visuals || visuals.length === 0) return null;

  // Render subtle callout notices cleanly inline above the tabbed visual deck.
  const callouts = visuals.filter((v): v is Extract<CopilotVisual, { type: 'callout' }> => v.type === 'callout');
  const mainDeck = visuals.filter((v) => v.type !== 'callout');
  const safeIdx = Math.min(selectedIdx, Math.max(0, mainDeck.length - 1));
  const active = mainDeck[safeIdx];

  const renderVisual = (v: CopilotVisual, idx: number) => {
    if (v.type === 'kpi_strip') {
      return (
        <div key={`kpi-${idx}`} className="zf-cp-kpi-grid">
          {v.items.map((item, i) => (
            <div key={`${item.label}-${i}`} className="zf-cp-kpi-cell">
              <div className="zf-cp-kpi-label">{item.label}</div>
              <div className="zf-cp-kpi-value zf-dv-num" style={{ color: item.tone ? TONE_COLOR[item.tone] : 'var(--ink)' }}>
                {item.formatted}
              </div>
              <div className="zf-cp-kpi-src">{item.source}</div>
            </div>
          ))}
        </div>
      );
    }

    if (v.type === 'line_chart') return <LineChartCard key={`line-${idx}`} visual={v} cardId={`c${idx}-${v.points.length}`} />;
    if (v.type === 'bar_chart') return <CapitalBulletCard key={`bar-${idx}`} visual={v} />;
    if (v.type === 'donut_chart') return <ShareBreakdownCard key={`donut-${idx}`} visual={v} />;
    if (v.type === 'flow_diagram') return <FlowCard key={`flow-${idx}`} visual={v} />;
    if (v.type === 'table') return <SpreadDumbbellCard key={`tbl-${idx}`} visual={v} />;

    if (v.type === 'timeline') {
      return (
        <section key={`tl-${idx}`} className="zf-dv-card" aria-label={v.title}>
          <div className="zf-dv-head">
            <div className="zf-dv-titles">
              <h4 className="zf-dv-title">{v.title}</h4>
              <p className="zf-dv-sub">Chronological regulatory record</p>
            </div>
          </div>
          <div className="zf-dv-spine">
            {v.events.map((ev, ei) => (
              <div key={`${ev.date}-${ei}`} className="zf-dv-spine-row">
                <div className="zf-dv-spine-rail" aria-hidden="true">
                  <span
                    className={`zf-dv-node ${
                      ev.tone === 'ok'
                        ? 'is-active-node'
                        : ev.tone === 'risk'
                          ? 'is-risk-node'
                          : 'is-draft-node'
                    }`}
                  />
                  {ei < v.events.length - 1 && <span className="zf-dv-stem" />}
                </div>
                <div className="zf-dv-spine-btn is-static">
                  <div className="zf-cg-tl-date zf-dv-num">{ev.date}</div>
                  <div className="zf-dv-spine-title">{ev.title}</div>
                  {ev.detail && <div className="zf-dv-spine-detail">{ev.detail}</div>}
                </div>
              </div>
            ))}
          </div>
          <div className="zf-dv-foot"><span>{v.source}</span></div>
        </section>
      );
    }

    if (v.type === 'comparison_cards') {
      return (
        <section key={`cmp-${idx}`} className="zf-dv-card" aria-label={v.title}>
          <div className="zf-dv-head">
            <div className="zf-dv-titles"><h4 className="zf-dv-title">{v.title}</h4></div>
          </div>
          <div className="zf-cg-cmp-grid">
            {v.cards.map((card, ci) => (
              <div key={`${card.title}-${ci}`} className="zf-cg-cmp-card">
                <div className="zf-cg-cmp-head">
                  <span className="zf-cg-cmp-title">{card.title}</span>
                  {card.badge && (
                    <span className="zf-cg-cmp-badge" style={{ color: TONE_COLOR[card.tone], backgroundColor: TONE_BG[card.tone] }}>
                      {card.badge}
                    </span>
                  )}
                </div>
                <div className="zf-cg-cmp-rows">
                  {card.rows.map((row, ri) => (
                    <div key={`${row.label}-${ri}`} className="zf-cg-cmp-row">
                      <span className="zf-cg-cmp-lbl">{row.label}</span>
                      <span className="zf-cg-cmp-val zf-dv-num">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="zf-dv-foot"><span>{v.source}</span></div>
        </section>
      );
    }

    // checklist
    if (v.type === 'checklist') {
      return (
        <section key={`chk-${idx}`} className="zf-dv-card" aria-label={v.title}>
          <div className="zf-dv-head">
            <div className="zf-dv-titles"><h4 className="zf-dv-title">{v.title}</h4></div>
          </div>
          <div className="zf-cg-chk-list">
            {v.items.map((item, ii) => {
              const tone = item.status === 'done' ? 'ok' : item.status === 'risk' ? 'risk' : 'warn';
              const glyph = item.status === 'done' ? '✓' : item.status === 'risk' ? '!' : '•';
              return (
                <div key={ii} className="zf-cg-chk-row">
                  <span className="zf-cg-chk-mark" style={{ color: TONE_COLOR[tone], backgroundColor: TONE_BG[tone] }} aria-hidden="true">
                    {glyph}
                  </span>
                  <span className="zf-cg-chk-text">{item.text}</span>
                </div>
              );
            })}
          </div>
          <div className="zf-dv-foot"><span>{v.source}</span></div>
        </section>
      );
    }

    return null;
  };

  return (
    <div className="zf-cp-visuals">
      {callouts.map((c, ci) => (
        <div
          key={`co-${ci}`}
          className="zf-cg-callout"
          style={{ borderLeftColor: TONE_COLOR[c.tone], backgroundColor: TONE_BG[c.tone] }}
        >
          <div className="zf-cg-callout-title" style={{ color: TONE_COLOR[c.tone] }}>{c.title}</div>
          <div className="zf-cg-callout-body">{c.body}</div>
        </div>
      ))}

      {mainDeck.length > 1 && (
        <div className="zf-dv-deck-tabs" role="tablist" aria-label="Visual views">
          {mainDeck.map((v, i) => (
            <button
              key={`deck-${v.type}-${i}`}
              type="button"
              role="tab"
              aria-selected={safeIdx === i}
              className={`zf-dv-deck-tab${safeIdx === i ? ' is-active' : ''}`}
              onClick={() => setSelectedIdx(i)}
            >
              {shortVisualTabLabel(v)}
            </button>
          ))}
        </div>
      )}

      {active && renderVisual(active, safeIdx)}
    </div>
  );
}
