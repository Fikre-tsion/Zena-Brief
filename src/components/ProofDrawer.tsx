'use client';

import { detectScriptLang, getOutletColor, getOutletInitials, relativeTime } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import type { Lang, Story } from '@/lib/sources';
import { getConfidenceMeta } from '@/lib/story-helpers';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { IconExternalLink, IconShieldCheck } from './Icons';

interface ProofDrawerProps {
  id: string;
  open: boolean;
  story: Story;
  ui: Lang;
}

export function ProofDrawer({ id, open, story, ui }: ProofDrawerProps) {
  const t = getCopy(ui);
  const conf = getConfidenceMeta(story, ui);
  const b = story.scoreBreakdown;
  const confNote =
    conf.level === 'high'
      ? t.proof.confidenceHigh
      : conf.level === 'medium'
        ? t.proof.confidenceMedium
        : t.proof.confidenceSingle;

  const fmtNum = (val: number) => (Number.isInteger(val) ? String(val) : val.toFixed(1));

  return (
    <div
      id={id}
      className={`zb-drawer-collapse${open ? ' is-open' : ''}`}
      aria-hidden={!open}
    >
      <div className="zb-drawer-inner">
        <div className="zb-proof-panel">
          <p className="zb-proof-conf-note" lang={ui}>
            {confNote}
          </p>

          <div className="zb-formula-line zb-tabular" lang={ui}>
            {b.outletCount} × 3 + {fmtNum(b.officialBonus)} + {fmtNum(b.recencyScore)} ={' '}
            {fmtNum(b.total)} {ui === 'am' ? 'ነጥብ' : 'pts'}
            {' · '}
            <span>{t.proof.formulaLabel}</span>
          </div>

          <div className="zb-score-chips">
            <span className="zb-score-chip">
              <span>{t.proof.outletRow(b.outletCount)}:</span>
              <strong>+{fmtNum(b.sourceBonus)}</strong>
            </span>
            <span className={`zb-score-chip${b.officialBonus > 0 ? ' is-official' : ''}`}>
              <span>{t.proof.officialBonusRow}:</span>
              <strong>+{fmtNum(b.officialBonus)}</strong>
            </span>
            <span className="zb-score-chip">
              <span>{t.proof.recencyRow}:</span>
              <strong>+{fmtNum(b.recencyScore)}</strong>
            </span>
            <span className="zb-score-chip is-total">
              <span>{t.proof.totalRow}:</span>
              <strong>{fmtNum(b.total)}</strong>
            </span>
          </div>

          <h4 className="zb-proof-sources-title" lang={ui}>
            {t.proof.sourcesCovered} ({story.articles.length})
          </h4>

          <ul className="zb-proof-source-list">
            {story.articles.map((article) => {
              const titleLang = detectScriptLang(article.title);
              return (
                <li key={article.id}>
                  <button
                    type="button"
                    className="zb-proof-source-btn"
                    tabIndex={open ? 0 : -1}
                    onClick={() => {
                      triggerHaptic('light');
                      openExternal(article.url);
                    }}
                  >
                    <span
                      className={`zb-avatar${article.isOfficial ? ' is-official' : ''}`}
                      style={{
                        backgroundColor: getOutletColor(article.sourceId),
                        marginTop: 2,
                      }}
                      aria-hidden="true"
                    >
                      {getOutletInitials(article.sourceId, article.sourceName)}
                    </span>

                    <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                      <div className="zb-proof-source-meta">
                        <span>{article.sourceName}</span>
                        {article.isOfficial && (
                          <span className="zb-badge zb-badge-official">
                            <IconShieldCheck size={11} />
                            {article.badge || t.story.officialBadge}
                          </span>
                        )}
                        <span className="zb-card-time" suppressHydrationWarning>
                          {relativeTime(article.publishedAt, ui)}
                        </span>
                      </div>
                      <div className="zb-proof-source-title" lang={titleLang}>
                        {article.title}
                      </div>
                    </div>

                    <IconExternalLink
                      size={14}
                      style={{ color: 'var(--zb-muted)', flexShrink: 0, marginTop: 4 }}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
