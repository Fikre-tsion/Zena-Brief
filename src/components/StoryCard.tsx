'use client';

import { detectScriptLang, getOutletColor, getOutletInitials, relativeTime } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import type { Lang, Story } from '@/lib/sources';
import { getUniqueSources } from '@/lib/story-helpers';
import { triggerHaptic } from '@/lib/telegram';
import { IconBookmark, IconLayers, IconShieldCheck } from './Icons';
import { SourceAvatarStack } from './SourceAvatarStack';

interface StoryCardProps {
  story: Story;
  ui: Lang;
  isLead?: boolean;
  selected?: boolean;
  saved: boolean;
  onSelect: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
}

export function StoryCard({
  story,
  ui,
  isLead = false,
  selected = false,
  saved,
  onSelect,
  onToggleSave,
}: StoryCardProps) {
  const t = getCopy(ui);
  const lead = story.articles[0];
  if (!lead) return null;

  const uniqueSources = getUniqueSources(story.articles);
  const outletCount = uniqueSources.length;
  const hasEn = story.articles.some((a) => a.lang === 'en');
  const hasAm = story.articles.some((a) => a.lang === 'am');
  const titleLang = detectScriptLang(lead.title);

  // Single authoritative official badge — never emit duplicate "Official" tags.
  const firstRegulator = story.regulators?.[0] ?? lead.regulator;
  const hasOfficial = story.articles.some((a) => a.isOfficial) || Boolean(firstRegulator);
  const officialLabel = firstRegulator
    ? `${firstRegulator} ${t.story.officialBadge}`
    : lead.badge || t.story.officialBadge;

  // Honest summarySource resolution — never claim AI summary for cached or excerpt text.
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
  const briefText = hasSummary ? preferredSummary : isLead ? lead.snippet.trim() : '';
  const briefLang = briefText ? detectScriptLang(briefText) : ui;
  const briefKicker =
    briefKind === 'gemini'
      ? t.story.summaryAi
      : briefKind === 'carried'
        ? t.story.summaryCarried
        : t.story.summaryExcerpt;

  const related = isLead ? uniqueSources.slice(1, 3) : [];
  const leadLangBadge =
    hasEn && hasAm ? (
      <span className="zb-badge zb-badge-en">EN + አማ</span>
    ) : hasAm ? (
      <span className="zb-badge zb-badge-am" lang="am">
        አማ
      </span>
    ) : (
      <span className="zb-badge zb-badge-en">EN</span>
    );

  return (
    <article
      className={`zb-story-card${isLead ? ' is-lead' : ''}${selected ? ' is-selected' : ''}`}
      onClick={() => {
        triggerHaptic('light');
        onSelect(story);
      }}
    >
      <div className="zb-story-top-row">
        <div className="zb-story-source-row">
          {outletCount >= 2 ? (
            <SourceAvatarStack articles={story.articles} max={2} />
          ) : (
            <span
              className={`zb-outlet-mono${lead.isOfficial ? ' is-official' : ''}`}
              style={{ backgroundColor: getOutletColor(lead.sourceId) }}
              aria-hidden="true"
            >
              {getOutletInitials(lead.sourceId, lead.sourceName)}
            </span>
          )}
          <span className="zb-source-name">{lead.sourceName}</span>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          {hasOfficial && (
            <span className="zb-badge zb-badge-official">
              <IconShieldCheck size={11} />
              <span>{officialLabel}</span>
            </span>
          )}
          {leadLangBadge}
        </div>
      </div>

      <button
        type="button"
        className="zb-story-headline-btn"
        onClick={(e) => {
          e.stopPropagation();
          triggerHaptic('light');
          onSelect(story);
        }}
      >
        <h2 className="zb-story-headline" lang={titleLang}>
          {lead.title}
        </h2>
      </button>

      {briefText && (
        <p
          className={`zb-summary-note${briefKind !== 'gemini' ? ` is-${briefKind}` : ''}`}
          lang={briefLang}
        >
          <span className="zb-summary-kicker" lang={ui}>
            {briefKicker}
          </span>
          {briefText}
        </p>
      )}

      {related.length > 0 && (
        <div className="zb-related-stack">
          {related.map((item) => (
            <div key={item.id} className="zb-related-item">
              <span className="zb-related-meta">
                {item.sourceName} · {item.lang === 'am' ? 'አማ' : 'EN'}
              </span>
              <span className="zb-related-title" lang={detectScriptLang(item.title)}>
                {item.title}
              </span>
            </div>
          ))}
        </div>
      )}

      <footer className="zb-story-footer">
        <span className="zb-story-time" suppressHydrationWarning>
          {relativeTime(lead.publishedAt, ui)}
          {outletCount === 1 ? ` · ${t.story.singleSource}` : ''}
        </span>

        <div className="zb-story-footer-actions">
          {outletCount >= 2 && (
            <button
              type="button"
              className="zb-coverage-pill zb-press"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('light');
                onSelect(story);
              }}
            >
              <IconLayers size={14} style={{ color: 'var(--zb-primary)' }} />
              <span lang={ui}>{t.story.fullCoverage(outletCount)}</span>
            </button>
          )}

          <button
            type="button"
            className="zb-footer-icon-btn zb-press"
            aria-pressed={saved}
            aria-label={saved ? t.story.saved : t.story.save}
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(saved ? 'light' : 'success');
              onToggleSave(story.id);
            }}
          >
            <IconBookmark size={18} filled={saved} />
          </button>
        </div>
      </footer>
    </article>
  );
}
