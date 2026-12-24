'use client';

import { useState } from 'react';
import { detectScriptLang, relativeTime } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import type { Lang, Regulator, Story } from '@/lib/sources';
import { getConfidenceMeta } from '@/lib/story-helpers';
import { openExternal, shareStory, triggerHaptic } from '@/lib/telegram';
import {
  IconBookmark,
  IconChevronDown,
  IconClock,
  IconExternalLink,
  IconLayers,
  IconShare,
  IconShieldCheck,
  IconSparkles,
} from './Icons';
import { ProofDrawer } from './ProofDrawer';
import { SourceAvatarStack } from './SourceAvatarStack';

interface StoryCardProps {
  story: Story;
  rank: number;
  ui: Lang;
  variant: 'hero' | 'regular';
  saved: boolean;
  followedRegulators?: readonly Regulator[];
  onToggleSave: (storyId: string) => void;
  onAskAbout: (prompt: string) => void;
}

export function StoryCard({
  story,
  rank,
  ui,
  variant,
  saved,
  followedRegulators = [],
  onToggleSave,
  onAskAbout,
}: StoryCardProps) {
  const [proofOpen, setProofOpen] = useState(false);
  const t = getCopy(ui);
  const lead = story.articles[0];
  if (!lead) return null;

  const isOfficial = story.articles.some((a) => a.isOfficial) || (story.regulators?.length ?? 0) > 0;
  const conf = getConfidenceMeta(story, ui);
  const rankLabel = String(rank).padStart(2, '0');
  const titleLang = detectScriptLang(lead.title);
  const drawerId = `proof-${story.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  // Honest summarySource resolution — never label cached or excerpt text as fresh AI Brief.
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
  const briefLang = briefText ? detectScriptLang(briefText) : ui;
  const briefKicker =
    briefKind === 'gemini'
      ? ui === 'am'
        ? 'የAI ማጠቃለያ'
        : 'AI Brief'
      : briefKind === 'carried'
        ? ui === 'am'
          ? 'የተቀመጠ AI ማጠቃለያ'
          : 'Cached AI Brief'
        : ui === 'am'
          ? 'ቅንጫቢ'
          : 'Excerpt';

  const scoreLabel = Number.isInteger(story.score)
    ? String(story.score)
    : story.score.toFixed(1);

  const regulators = story.regulators ?? (lead.regulator ? [lead.regulator] : []);
  const followedSet = new Set(followedRegulators);
  const showReadMoreLabel = t.story.openArticle;
  const askLabel = ui === 'am' ? 'AI ጠይቅ' : 'Ask AI';

  const handleAsk = () => {
    triggerHaptic('light');
    const prompt =
      ui === 'am'
        ? `ስለዚህ ዜና አጠቃላይ መረጃ ስጠኝ፡ ${lead.title.slice(0, 110)}`
        : `Summarize the context and key facts on: ${lead.title.slice(0, 120)}`;
    onAskAbout(prompt);
  };

  return (
    <article className={`zb-card${variant === 'hero' ? ' is-hero' : ''}`}>
      {variant === 'hero' && (
        <div
          className={`zb-card-accent${isOfficial ? ' is-official' : ''}`}
          aria-hidden="true"
        />
      )}

      <div className="zb-card-meta-top">
        <div className="zb-card-meta-left">
          <span className={`zb-rank${isOfficial ? ' is-official' : ''}`}>{rankLabel}</span>
          <SourceAvatarStack articles={story.articles} />
          <span
            className={`zb-conf-label${conf.level === 'high' ? ' is-high' : ''}`}
            lang={ui}
          >
            {conf.label}
          </span>
        </div>

        <time className="zb-card-time" dateTime={lead.publishedAt} suppressHydrationWarning>
          {relativeTime(lead.publishedAt, ui)}
        </time>
      </div>

      <div className="zb-badge-row">
        {variant === 'hero' && (
          <span className="zb-badge zb-badge-lead" lang={ui}>
            {t.story.topPick}
          </span>
        )}
        {regulators.map((reg) => (
          <span
            key={reg}
            className={`zb-badge zb-badge-official${followedSet.has(reg) ? ' zb-badge-followed' : ''}`}
          >
            <IconShieldCheck size={11} />
            {reg} {ui === 'am' ? 'ይፋዊ' : 'Official'}
          </span>
        ))}
        {regulators.length === 0 && isOfficial && (
          <span className="zb-badge zb-badge-official" lang={ui}>
            <IconShieldCheck size={11} />
            {lead.badge || t.story.officialBadge}
          </span>
        )}
        {story.topic && (
          <span className="zb-badge zb-badge-topic" lang={ui}>
            {t.filters.topics[story.topic]}
          </span>
        )}
      </div>

      <h2 className="zb-headline" lang={titleLang}>
        {lead.title}
      </h2>

      {briefText && (
        <div
          className={`zb-brief-box${briefKind === 'carried' ? ' is-carried' : briefKind === 'excerpt' ? ' is-excerpt' : ''}`}
        >
          <span className="zb-brief-kicker" lang={ui}>
            {briefKind === 'gemini' ? (
              <IconSparkles size={11} />
            ) : briefKind === 'carried' ? (
              <IconClock size={11} />
            ) : null}
            <span>{briefKicker}</span>
          </span>
          <p className="zb-brief-text" lang={briefLang}>
            {briefText}
          </p>
        </div>
      )}

      <div className="zb-proof-trigger-row">
        <button
          type="button"
          className="zb-proof-trigger"
          aria-expanded={proofOpen}
          aria-controls={drawerId}
          onClick={() => {
            triggerHaptic('select');
            setProofOpen((prev) => !prev);
          }}
        >
          <IconLayers size={13} />
          <span lang={ui}>{t.story.whyRanked}</span>
          <span className="zb-score-pill zb-tabular">{scoreLabel} pts</span>
          <IconChevronDown size={14} className={`zb-chevron${proofOpen ? ' is-open' : ''}`} />
        </button>

        <span className="zb-card-time" lang={ui}>
          {lead.sourceName}
        </span>
      </div>

      <ProofDrawer id={drawerId} open={proofOpen} story={story} ui={ui} />

      <div className="zb-card-actions">
        <button
          type="button"
          className="zb-btn-primary"
          onClick={() => {
            triggerHaptic('light');
            openExternal(lead.url);
          }}
        >
          <span lang={ui}>{showReadMoreLabel}</span>
          <IconExternalLink size={14} />
        </button>

        <button type="button" className="zb-btn-secondary" onClick={handleAsk}>
          <IconSparkles size={14} />
          <span lang={ui}>{askLabel}</span>
        </button>

        <button
          type="button"
          className="zb-icon-btn"
          aria-label={t.story.share}
          title={t.story.share}
          onClick={() => {
            triggerHaptic('light');
            shareStory(lead, briefText);
          }}
        >
          <IconShare size={17} />
        </button>

        <button
          type="button"
          className="zb-icon-btn"
          aria-pressed={saved}
          aria-label={saved ? t.story.saved : t.story.save}
          title={saved ? t.story.saved : t.story.save}
          onClick={() => {
            triggerHaptic(saved ? 'light' : 'success');
            onToggleSave(story.id);
          }}
        >
          <IconBookmark size={17} filled={saved} />
        </button>
      </div>
    </article>
  );
}
