'use client';

import type { CopilotVisual } from '@/lib/copilot-schema';

interface CopilotVisualRendererProps {
  visuals: readonly CopilotVisual[];
}

const TONE_COLOR = {
  ok: 'var(--green-ink)',
  warn: '#b45309',
  risk: '#b91c1c',
  neutral: 'var(--ink)',
} as const;

const TONE_BG = {
  ok: 'rgba(22, 163, 74, 0.08)',
  warn: 'rgba(217, 119, 6, 0.10)',
  risk: 'rgba(185, 28, 28, 0.08)',
  neutral: 'var(--soft)',
} as const;

export function CopilotVisualRenderer({ visuals }: CopilotVisualRendererProps) {
  if (!visuals || visuals.length === 0) return null;

  return (
    <div className="zf-cp-visuals">
      {visuals.map((v, idx) => {
        if (v.type === 'kpi_strip') {
          return (
            <div key={`kpi-${idx}`} className="zf-cp-kpi-grid">
              {v.items.map((item, i) => (
                <div
                  key={`${item.label}-${i}`}
                  className="zf-cp-kpi-cell"
                  style={{ borderColor: item.tone === 'risk' ? 'rgba(185,28,28,0.32)' : item.tone === 'warn' ? 'rgba(217,119,6,0.32)' : 'var(--line)' }}
                >
                  <div className="zf-cp-kpi-label">{item.label}</div>
                  <div
                    className="zf-cp-kpi-value"
                    style={{ color: item.tone ? TONE_COLOR[item.tone] : 'var(--ink)' }}
                  >
                    {item.formatted}
                  </div>
                  <div className="zf-cp-kpi-src">{item.source}</div>
                </div>
              ))}
            </div>
          );
        }

        if (v.type === 'line_chart') {
          const vals = v.points.map((p) => p.value);
          const min = Math.min(...vals);
          const max = Math.max(...vals);
          const span = Math.max(0.01, max - min);
          const w = 316;
          const h = 112;
          const padL = 8;
          const padR = 8;
          const padT = 10;
          const padB = 22;
          const pts = v.points.map((p, i) => {
            const x = padL + (i / Math.max(1, v.points.length - 1)) * (w - padL - padR);
            const y = padT + (h - padT - padB) - ((p.value - min) / span) * (h - padT - padB);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          });
          const last = v.points[v.points.length - 1];
          const first = v.points[0];

          return (
            <div key={`line-${idx}`} className="zf-cp-card">
              <div className="zf-cp-card-head">
                <span className="zf-cp-card-title">{v.title}</span>
                <span className="zf-cp-card-src">{last.value.toFixed(2)} {v.unit}</span>
              </div>
              <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label={v.title} style={{ display: 'block' }}>
                <polyline
                  fill="none"
                  stroke="#c84b31"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts.join(' ')}
                />
                <text x={padL} y={h - 4} fontSize="10" fill="var(--mute)">{first.label}</text>
                <text x={w - padR} y={h - 4} fontSize="10" fill="var(--mute)" textAnchor="end">{last.label}</text>
              </svg>
              <div className="zf-cp-card-foot">
                <span>{v.source}</span>
                <span>Min {min.toFixed(1)} · Max {max.toFixed(1)}</span>
              </div>
            </div>
          );
        }

        if (v.type === 'bar_chart') {
          const maxVal = Math.max(v.target?.value ?? 0, v.baselineTarget?.value ?? 0, ...v.bars.map((b) => b.value), 1);
          const targetPct = v.target ? Math.min(96, (v.target.value / maxVal) * 100) : null;
          const baselinePct = v.baselineTarget ? Math.min(96, (v.baselineTarget.value / maxVal) * 100) : null;

          return (
            <div key={`bar-${idx}`} className="zf-cp-card">
              <div className="zf-cp-card-head">
                <span className="zf-cp-card-title">{v.title}</span>
                <span className="zf-cp-card-src">{v.unit}</span>
              </div>
              <div className="zf-cp-bars">
                {v.bars.map((bar, bi) => {
                  const pct = Math.max(3, Math.min(100, (bar.value / maxVal) * 100));
                  const meetsTarget = v.target ? bar.value >= v.target.value : true;
                  return (
                    <div key={`${bar.label}-${bi}`} className="zf-cp-bar-row">
                      <span className="zf-cp-bar-label" title={bar.note ? `${bar.label} (${bar.note})` : bar.label}>
                        {bar.label}
                        {bar.note ? <small className="zf-cp-bar-note"> · {bar.note.replace(/^FY/i, '')}</small> : null}
                      </span>
                      <div className="zf-cp-bar-track">
                        {baselinePct !== null && (
                          <span className="zf-cp-bar-baseline" style={{ left: `${baselinePct}%` }} aria-hidden="true" />
                        )}
                        {targetPct !== null && (
                          <span className="zf-cp-bar-target" style={{ left: `${targetPct}%` }} aria-hidden="true" />
                        )}
                        <div
                          className="zf-cp-bar-fill"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: meetsTarget ? '#15803d' : '#c84b31',
                          }}
                        />
                      </div>
                      <span className="zf-cp-bar-num">{bar.value}</span>
                    </div>
                  );
                })}
              </div>
              <div className="zf-cp-card-foot">
                <span>{v.source}</span>
                {(v.baselineTarget || v.target) && (
                  <span>
                    {[
                      v.baselineTarget ? `Solid: ${v.baselineTarget.label}` : null,
                      v.target ? `Dashed: ${v.target.label}` : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
            </div>
          );
        }

        if (v.type === 'flow_diagram') {
          return (
            <div key={`flow-${idx}`} className="zf-cp-card">
              <div className="zf-cp-card-head">
                <span className="zf-cp-card-title">{v.title}</span>
                <span className="zf-cp-card-src">Flow</span>
              </div>
              <div className="zf-cp-flow">
                {v.steps.map((step, si) => {
                  const edgeLabel = v.edges.find((e) => e.from === step.id)?.label;
                  return (
                    <div key={step.id} className="zf-cp-flow-item">
                      <div
                        className="zf-cp-flow-node"
                        style={{
                          backgroundColor: TONE_BG[step.tone],
                          borderColor: step.tone === 'neutral' ? 'var(--line)' : TONE_COLOR[step.tone],
                        }}
                      >
                        <div className="zf-cp-flow-label" style={{ color: TONE_COLOR[step.tone] }}>
                          {step.label}
                        </div>
                        {step.detail && <div className="zf-cp-flow-detail">{step.detail}</div>}
                      </div>
                      {si < v.steps.length - 1 && (
                        <div className="zf-cp-flow-arrow" aria-hidden="true">
                          <span>↓</span>
                          {edgeLabel && <span className="zf-cp-flow-edge">{edgeLabel}</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        // table
        return (
          <div key={`tbl-${idx}`} className="zf-cp-card">
            <div className="zf-cp-card-head">
              <span className="zf-cp-card-title">{v.title}</span>
            </div>
            <div className="zf-cp-table-wrap">
              <table className="zf-cp-table">
                <thead>
                  <tr>
                    {v.columns.map((col) => (
                      <th key={col.key} style={{ textAlign: col.align }}>{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {v.rows.map((row, ri) => (
                    <tr key={ri}>
                      {v.columns.map((col) => {
                        const cell = row[col.key];
                        let formatted: string | number = cell;
                        if (typeof cell === 'number') {
                          if (col.key === 'spread' || /%/.test(col.label)) {
                            formatted = `${cell.toFixed(2)}%`;
                          } else if (col.key === 'buy' || col.key === 'sell') {
                            formatted = cell.toFixed(2);
                          } else {
                            formatted = cell.toLocaleString('en-US', { maximumFractionDigits: 2 });
                          }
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
            <div className="zf-cp-card-foot">
              <span>{v.source}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
