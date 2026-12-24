'use client';

import { useEffect, useState } from 'react';
import {
  detectScriptLang,
  formatClock,
  getOutletColor,
  getOutletInitials,
  relativeTime,
} from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import type { Lang, Story } from '@/lib/sources';
import { getConfidenceMeta, getUniqueSources } from '@/lib/story-helpers';
import { openExternal, shareStory, triggerHaptic } from '@/lib/telegram';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBookmark,
  IconExternalLink,
  IconFileText,
  IconMessageSquare,
  IconShare,
  IconShieldCheck,
} from './Icons';

type CoverageFilter = 'all' | 'en' | 'am';

interface StoryDetailViewProps {
  story: Story | null;
  ui: Lang;
  saved: boolean;
  variant: 'mobile-overlay' | 'desktop-pane';
  onBack?: () => void;
  onToggleSave: (storyId: string) => void;
  onAskAbout: (prompt: string) => void;
}

export function StoryDetailView({
  story,
  ui,
  saved,
  variant,
  onBack,
  onToggleSave,
  onAskAbout,
}: StoryDetailViewProps) {
  const t = getCopy(ui);
  const [covLang, setCovLang] = useState<CoverageFilter>('all');

  useEffect(() => {
    setCovLang('all');
  }, [story?.id]);

  useEffect(() => {
    if (variant !== 'mobile-overlay' || !story || !onBack) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, story, variant]);

  if (!story) {
    if (variant === 'desktop-pane') {
      return (
        <div className="zb-empty-pane">
          <span className="zb-empty-icon">
            <IconFileText size={22} />
          </span>
          <h2 className="zb-section-title" lang={ui}>
            {t.detail.emptyPaneTitle}
          </h2>
          <p className="zb-section-sub" style={{ maxWidth: 340, lineHeight: 1.5 }} lang={ui}>
            {t.detail.emptyPaneBody}
          </p>
        </div>
      );
    }
    return null;
  }

  const lead = story.articles[0];
  if (!lead) return null;

  const uniqueSources = getUniqueSources(story.articles);
  const enCount = uniqueSources.filter((a) => a.lang === 'en').length;
  const amCount = uniqueSources.filter((a) => a.lang === 'am').length;
  const filteredCoverage = uniqueSources.filter((a) => covLang === 'all' || a.lang === covLang);
  const leadLang = detectScriptLang(lead.title);
  const altArticle = uniqueSources.find((a) => a.lang !== lead.lang);

  const firstRegulator = story.regulators?.[0] ?? lead.regulator;
  const hasOfficial = story.articles.some((a) => a.isOfficial) || Boolean(firstRegulator);
  const officialLabel = firstRegulator
    ? `${firstRegulator} ${t.story.officialBadge}`
    : lead.badge || t.story.officialBadge;

  const preferredSummary =
    story.summary?.[ui]?.trim() ||
    story.summary?.en?.trim() ||
    story.summary?.am?.trim() ||
    '';
  const hasSummary = Boolean(preferredSummary) && story.summarySource !== 'none';
  const briefKind: 'gemini' | 'carried' | 'excerpt' = hasSummary
    ? story.summarySource === 'carried'
      ? 'carried'
      : story.summarySource === 'gemini'
        ? 'gemini'
        : 'excerpt'
    : 'excerpt';
  const briefText = hasSummary ? preferredSummary : lead.snippet.trim();
  const briefHeading =
    briefKind === 'gemini'
      ? t.story.summaryAi
      : briefKind === 'carried'
        ? t.story.summaryCarried
        : t.story.summaryExcerpt;

  const b = story.scoreBreakdown;
  const conf = getConfidenceMeta(story, ui);
  const fmtNum = (val: number) => (Number.isInteger(val) ? String(val) : val.toFixed(1));
  const confNote =
    conf.level === 'high'
      ? t.proof.confidenceHigh
      : conf.level === 'medium'
        ? t.proof.confidenceMedium
        : t.proof.confidenceSingle;

  const handleAsk = () => {
    triggerHaptic('light');
    const prompt =
      ui === 'am'
        ? `ስለዚህ ዜና ዋና እውነታዎችን አጠቃልልልኝ፡ ${lead.title.slice(0, 110)}`
        : `What are different publishers reporting on: ${lead.title.slice(0, 120)}`;
    onAskAbout(prompt);
  };

  const innerContent = (
    <div className="zb-detail-body">
      {/* Meta Badges & Headline */}
      <section className="zb-section" style={{ gap: 10 }}>
        <div className="zb-story-badges">
          {story.topic && (
            <span className="zb-badge zb-badge-topic" lang={ui}>
              {t.filters.topics[story.topic]}
            </span>
          )}
          {hasOfficial && (
            <span className="zb-badge zb-badge-official">
              <IconShieldCheck size={11} />
              <span>{officialLabel}</span>
            </span>
          )}
          {enCount > 0 && amCount > 0 ? (
            <span className="zb-badge zb-badge-en">EN + አማርኛ</span>
          ) : amCount > 0 ? (
            <span className="zb-badge zb-badge-am" lang="am">
              አማርኛ
            </span>
          ) : (
            <span className="zb-badge zb-badge-en">English</span>
          )}
          <span className="zb-story-time" style={{ marginLeft: 'auto' }} suppressHydrationWarning>
            {relativeTime(lead.publishedAt, ui)} · {formatClock(lead.publishedAt)}
          </span>
        </div>

        <h1 className="zb-detail-title" lang={leadLang}>
          {lead.title}
        </h1>

        {altArticle && (
          <div className="zb-detail-alt-headline" lang={detectScriptLang(altArticle.title)}>
            <span
              style={{
                display: 'block',
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--zb-on-surface-variant)',
                marginBottom: 4,
              }}
              lang={ui}
            >
              {t.detail.alsoIn(altArticle.lang === 'am' ? 'አማርኛ' : 'English')} ·{' '}
              {altArticle.sourceName}
            </span>
            {altArticle.title}
          </div>
        )}
      </section>

      {/* Clearly Labeled Summary / Excerpt Card */}
      {briefText && (
        <section className="zb-panel-card">
          <div className="zb-section-head">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: briefKind === 'gemini' ? 'var(--zb-primary)' : 'var(--zb-on-surface-variant)',
              }}
              lang={ui}
            >
              <IconFileText size={15} />
              <span>{briefHeading}</span>
            </span>
            <span className="zb-story-time">{t.story.sourcesCount(uniqueSources.length)}</span>
          </div>

          <p
            style={{
              margin: 0,
              fontSize: 14.5,
              lineHeight: detectScriptLang(briefText) === 'am' ? 1.7 : 1.58,
              color: 'var(--zb-on-surface)',
            }}
            lang={detectScriptLang(briefText)}
          >
            {briefText}
          </p>

          <div
            style={{
              paddingTop: 10,
              borderTop: '1px solid var(--zb-outline)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--zb-on-surface-variant)' }} lang={ui}>
              {t.detail.groundedNote}
            </span>
            <button
              type="button"
              className="zb-notice-action"
              style={{
                color: 'var(--zb-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                textDecoration: 'none',
              }}
              onClick={handleAsk}
            >
              <IconMessageSquare size={14} />
              <span lang={ui}>{t.detail.askHandoff}</span>
              <IconArrowRight size={13} />
            </button>
          </div>
        </section>
      )}

      {/* Full Coverage Publisher Comparison */}
      <section className="zb-section">
        <div className="zb-section-head">
          <h2 className="zb-section-title" lang={ui}>
            {t.detail.coverageHeading}
          </h2>
          <span className="zb-story-time">{t.detail.publishersCount(uniqueSources.length)}</span>
        </div>

        {enCount > 0 && amCount > 0 && (
          <div className="zb-underline-tabs" style={{ background: 'transparent', padding: 0 }}>
            <button
              type="button"
              className={`zb-underline-tab${covLang === 'all' ? ' is-active' : ''}`}
              onClick={() => setCovLang('all')}
            >
              {t.detail.filterAll(uniqueSources.length)}
            </button>
            <button
              type="button"
              className={`zb-underline-tab${covLang === 'en' ? ' is-active' : ''}`}
              onClick={() => setCovLang('en')}
            >
              {t.detail.filterEn(enCount)}
            </button>
            <button
              type="button"
              lang="am"
              className={`zb-underline-tab zb-ethiopic${covLang === 'am' ? ' is-active' : ''}`}
              onClick={() => setCovLang('am')}
            >
              {t.detail.filterAm(amCount)}
            </button>
          </div>
        )}

        <div className="zb-panel-list">
          {filteredCoverage.map((article) => {
            const artTitleLang = detectScriptLang(article.title);
            const artSnippetLang = article.snippet ? detectScriptLang(article.snippet) : artTitleLang;
            return (
              <article
                key={article.id}
                className="zb-panel-row"
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div className="zb-story-top-row">
                  <div className="zb-story-source-row">
                    <span
                      className={`zb-outlet-mono${article.isOfficial ? ' is-official' : ''}`}
                      style={{ backgroundColor: getOutletColor(article.sourceId) }}
                      aria-hidden="true"
                    >
                      {getOutletInitials(article.sourceId, article.sourceName)}
                    </span>
                    <span className="zb-source-name">{article.sourceName}</span>
                    {article.isOfficial && (
                      <span className="zb-badge zb-badge-official">
                        <IconShieldCheck size={10} />
                        <span>{article.badge || t.story.officialBadge}</span>
                      </span>
                    )}
                  </div>
                  <span className="zb-story-time" suppressHydrationWarning>
                    {relativeTime(article.publishedAt, ui)}
                  </span>
                </div>

                <h3
                  style={{
                    margin: 0,
                    fontSize: 15,
                    fontWeight: 600,
                    lineHeight: artTitleLang === 'am' ? 1.62 : 1.4,
                    color: 'var(--zb-on-surface)',
                  }}
                  lang={artTitleLang}
                >
                  {article.title}
                </h3>

                {article.snippet && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      lineHeight: artSnippetLang === 'am' ? 1.66 : 1.48,
                      color: 'var(--zb-on-surface-variant)',
                    }}
                    lang={artSnippetLang}
                  >
                    {article.snippet}
                  </p>
                )}

                <button
                  type="button"
                  style={{
                    alignSelf: 'flex-start',
                    border: 0,
                    background: 'transparent',
                    padding: '4px 0',
                    minHeight: 36,
                    color: 'var(--zb-primary)',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer',
                  }}
                  onClick={() => {
                    triggerHaptic('light');
                    openExternal(article.url);
                  }}
                >
                  <span lang={ui}>{t.story.readOn(article.sourceName)}</span>
                  <IconExternalLink size={14} />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Transparent Ranking Breakdown */}
      <section className="zb-panel-card">
        <div className="zb-section-head">
          <h2 className="zb-section-title" style={{ fontSize: 14.5 }} lang={ui}>
            {t.detail.rankingHeading}
          </h2>
          <span className="zb-mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--zb-primary)' }}>
            {fmtNum(b.total)} pts
          </span>
        </div>

        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.48, color: 'var(--zb-on-surface-variant)' }} lang={ui}>
          {confNote}
        </p>

        <div className="zb-formula-strip">
          {b.outletCount} × 3 + {fmtNum(b.officialBonus)} + {fmtNum(b.recencyScore)} ={' '}
          {fmtNum(b.total)} · {t.proof.formulaLabel}
        </div>

        <div className="zb-score-chips">
          <span className="zb-score-chip">
            {t.proof.outletRow(b.outletCount)}: <strong>+{fmtNum(b.sourceBonus)}</strong>
          </span>
          <span className={`zb-score-chip${b.officialBonus > 0 ? ' is-official' : ''}`}>
            {t.proof.officialBonusRow}: <strong>+{fmtNum(b.officialBonus)}</strong>
          </span>
          <span className="zb-score-chip">
            {t.proof.recencyRow}: <strong>+{fmtNum(b.recencyScore)}</strong>
          </span>
          <span className="zb-score-chip is-total">
            {t.proof.totalRow}: <strong>{fmtNum(b.total)}</strong>
          </span>
        </div>
      </section>
    </div>
  );

  const toolbar = (
    <div className="zb-detail-header">
      {variant === 'mobile-overlay' && onBack ? (
        <button
          type="button"
          className="zb-detail-back zb-press"
          onClick={() => {
            triggerHaptic('light');
            onBack();
          }}
        >
          <IconArrowLeft size={19} />
          <span lang={ui}>{t.detail.headerTitle}</span>
        </button>
      ) : (
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--zb-primary)', paddingLeft: 8 }} lang={ui}>
          {t.detail.headerTitle}
        </span>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          className={`zb-icon-action zb-press${saved ? ' is-active' : ''}`}
          aria-pressed={saved}
          aria-label={saved ? t.story.saved : t.story.save}
          onClick={() => {
            triggerHaptic(saved ? 'light' : 'success');
            onToggleSave(story.id);
          }}
        >
          <IconBookmark size={18} filled={saved} />
        </button>
        <button
          type="button"
          className="zb-icon-action zb-press"
          aria-label={t.story.share}
          onClick={() => {
            triggerHaptic('light');
            shareStory(lead, briefText);
          }}
        >
          <IconShare size={17} />
        </button>
      </div>
    </div>
  );

  if (variant === 'mobile-overlay') {
    return (
      <div className="zb-detail-overlay" role="dialog" aria-modal="true" aria-label={t.detail.headerTitle}>
        {toolbar}
        <div className="zb-narrow-page" style={{ paddingBottom: 'calc(var(--zb-safe-bottom) + 28px)' }}>
          {innerContent}
        </div>
      </div>
    );
  }

  return (
    <aside aria-label={t.detail.headerTitle}>
      {toolbar}
      {innerContent}
    </aside>
  );
}
