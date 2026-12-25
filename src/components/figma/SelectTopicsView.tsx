'use client';

import type { FeedResponse, Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { CURATED_TOPICS } from '@/lib/topics';
import {
  IconArrowRight,
  IconBank,
  IconBriefcase,
  IconCheck,
  IconCpu,
  IconFilm,
  IconGem,
  IconGlobe,
  IconGradCap,
  IconHeartPulse,
  IconLeaf,
  IconNewspaper,
  IconPlus,
  IconScale,
  IconSparkle,
  IconSun,
  IconTrend,
  IconTrophy,
} from './ModernIcons';

export function renderTopicIcon(id: string, size = 15) {
  switch (id) {
    case 'official':
      return <IconBank size={size} />;
    case 'markets':
      return <IconTrend size={size} />;
    case 'business':
      return <IconBriefcase size={size} />;
    case 'tech':
      return <IconCpu size={size} />;
    case 'politics':
      return <IconScale size={size} />;
    case 'national':
      return <IconNewspaper size={size} />;
    case 'world':
      return <IconGlobe size={size} />;
    case 'climate':
      return <IconLeaf size={size} />;
    case 'health':
      return <IconHeartPulse size={size} />;
    case 'sports':
      return <IconTrophy size={size} />;
    case 'beauty':
      return <IconGem size={size} />;
    case 'wellness':
      return <IconSun size={size} />;
    case 'entertainment':
      return <IconFilm size={size} />;
    case 'education':
      return <IconGradCap size={size} />;
    default:
      return <IconSparkle size={size} />;
  }
}

interface SelectTopicsViewProps {
  ui: Lang;
  darkTheme?: boolean;
  feed?: FeedResponse | null;
  mandatory?: boolean;
  followedTopics: readonly string[];
  onToggleTopic: (id: string) => void;
  onContinue: () => void;
  onSkip: () => void;
}

/**
 * 00b · Clean hug-content capsule pill topic selector (no Skip/Back button):
 * 10 verified live beats + 4 consumer/lifestyle upcoming chips to gauge demand.
 */
export function SelectTopicsView({
  ui,
  mandatory = false,
  followedTopics,
  onToggleTopic,
  onContinue,
  onSkip,
}: SelectTopicsViewProps) {
  const isAm = ui === 'am';
  const selectedSet = new Set(followedTopics);
  const liveTopics = CURATED_TOPICS.filter((t) => t.live);
  const soonTopics = CURATED_TOPICS.filter((t) => !t.live);
  const selectedCount = CURATED_TOPICS.filter((t) => selectedSet.has(t.id)).length;

  return (
    <div className="zf-welcome-wrap zf-view-enter" style={{ gap: 20 }}>
      {/* Top Bar — brand header + subtle Skip button */}
      <header style={{ display: 'flex', alignItems: 'center', gap: 9, paddingTop: 4 }}>
        <img
          src="/figma/zena-z-logo.png"
          alt="Zena Brief"
          width={28}
          height={28}
          style={{ display: 'block', flexShrink: 0, objectFit: 'contain' }}
        />
        <span
          style={{
            fontSize: 19,
            fontWeight: 800,
            letterSpacing: '-0.8px',
            color: 'var(--ink)',
            marginRight: 'auto',
          }}
        >
          Zena Brief
        </span>
        <button
          type="button"
          className="zf-btn-reset"
          style={{
            height: 34,
            padding: '0 14px',
            borderRadius: 99,
            backgroundColor: 'var(--soft)',
            color: 'var(--ink)',
            fontSize: 13,
            fontWeight: 600,
          }}
          onClick={() => {
            triggerHaptic('light');
            onSkip();
          }}
        >
          {mandatory ? (isAm ? 'ዝለል' : 'Skip') : isAm ? 'ተመለስ' : 'Back'}
        </button>
      </header>

      {/* Progress & Tight Headline */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{ width: 26, height: 4, borderRadius: 99, backgroundColor: 'var(--selected)' }} />
          <span style={{ width: 26, height: 4, borderRadius: 99, backgroundColor: 'var(--signal)' }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)', marginLeft: 4 }}>
            {isAm ? '2 ከ 2' : '2 of 2'}
          </span>
          {selectedCount > 0 && (
            <span
              style={{
                marginLeft: 'auto',
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--ink)',
              }}
            >
              {isAm ? `${selectedCount} ተመርጧል` : `${selectedCount} selected`}
            </span>
          )}
        </div>

        <h1
          className={`zf-welcome-headline${isAm ? ' zf-ethiopic' : ''}`}
          lang={ui}
          style={{ fontSize: isAm ? 28 : 34, lineHeight: isAm ? '38px' : '37px' }}
        >
          {isAm ? 'ርዕሶችዎን ይምረጡ' : 'Pick your beats'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>

        <p
          style={{
            margin: 0,
            fontSize: 14,
            lineHeight: isAm ? '21px' : '20px',
            color: 'var(--mute)',
            maxWidth: 310,
          }}
          lang={ui}
        >
          {isAm
            ? 'የሚስቡዎትን ርዕሶች ይንኩ — በማንኛውም ጊዜ መቀየር ይችላሉ።'
            : 'Tap what matters to you. You can update this anytime.'}
        </p>
      </div>

      {/* 10 Live Capsule Pills (verified against active feeds) */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="zf-topic-section-label">
          <span>{isAm ? 'አሁን ዝግጁ' : 'Available now'}</span>
          <span className="zf-topic-section-line" aria-hidden="true" />
        </div>

        <div className="zf-topic-pill-cloud">
          {liveTopics.map((topic) => {
            const active = selectedSet.has(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                aria-pressed={active}
                className={`zf-topic-pill${active ? ' is-selected' : ''}`}
                onClick={() => {
                  triggerHaptic('select');
                  onToggleTopic(topic.id);
                }}
              >
                <span className="zf-topic-pill-icon">{renderTopicIcon(topic.id, 14.5)}</span>
                <span lang={ui}>{isAm ? topic.am : topic.en}</span>
                <span className="zf-topic-pill-action" aria-hidden="true">
                  {active ? <IconCheck size={11.5} /> : <IconPlus size={11.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 Market-Focused Coming-Soon Chips */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="zf-topic-section-label">
          <span>{isAm ? 'በቅርቡ · ቀጣዩን ይምረጡ' : 'Coming soon · vote next'}</span>
          <span className="zf-topic-section-line" aria-hidden="true" />
        </div>

        <div className="zf-topic-pill-cloud">
          {soonTopics.map((topic) => {
            const active = selectedSet.has(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                aria-pressed={active}
                className={`zf-topic-pill is-soon${active ? ' is-selected' : ''}`}
                onClick={() => {
                  triggerHaptic('select');
                  onToggleTopic(topic.id);
                }}
              >
                <span className="zf-topic-pill-icon">{renderTopicIcon(topic.id, 14.5)}</span>
                <span lang={ui}>{isAm ? topic.am : topic.en}</span>
                <span className="zf-topic-pill-action" aria-hidden="true">
                  {active ? <IconCheck size={11.5} /> : <IconPlus size={11.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Primary Continue CTA */}
      <div style={{ marginTop: 'auto', paddingTop: 10 }}>
        <button
          type="button"
          className={`zf-topic-continue-btn${selectedCount > 0 ? ' is-active' : ''}`}
          onClick={() => {
            triggerHaptic('success');
            onContinue();
          }}
        >
          <span>
            {selectedCount === 0
              ? isAm
                ? 'ወደ ማጠቃለያው ቀጥል'
                : 'Continue to briefing'
              : isAm
                ? `ዝግጁ (${selectedCount})`
                : `Ready (${selectedCount})`}
          </span>
          <IconArrowRight size={16.5} />
        </button>
      </div>
    </div>
  );
}
