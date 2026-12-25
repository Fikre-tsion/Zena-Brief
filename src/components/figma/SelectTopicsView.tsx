'use client';

import type { CSSProperties } from 'react';
import type { FeedResponse, Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { countStoriesForTopic, CURATED_TOPICS, TOPIC_GROUPS } from '@/lib/topics';
import {
  IconArrowRight,
  IconBank,
  IconBell,
  IconBuilding,
  IconCheck,
  IconClock,
  IconLayers,
  IconNewspaper,
  IconPlus,
  IconSearch,
  IconShare,
  IconShield,
  IconSparkle,
  IconTrend,
} from './ModernIcons';

function renderTopicIcon(id: string) {
  switch (id) {
    case 'official':
      return <IconBell size={16.5} />;
    case 'markets':
      return <IconTrend size={16.5} />;
    case 'finance':
      return <IconBank size={16.5} />;
    case 'business':
      return <IconBuilding size={16.5} />;
    case 'tech':
      return <IconShare size={16.5} />;
    case 'politics':
      return <IconShield size={16.5} />;
    case 'national':
      return <IconNewspaper size={16.5} />;
    case 'world':
      return <IconLayers size={16.5} />;
    case 'health':
    case 'education':
      return <IconSearch size={16.5} />;
    case 'climate':
      return <IconClock size={16.5} />;
    default:
      return <IconSparkle size={16.5} />;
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
 * 00b · Creative editorial tinted-squircle 16-topic mosaic with live story counts.
 */
export function SelectTopicsView({
  ui,
  darkTheme = false,
  feed = null,
  mandatory = false,
  followedTopics,
  onToggleTopic,
  onContinue,
  onSkip,
}: SelectTopicsViewProps) {
  const selectedSet = new Set(followedTopics);
  const selectedCount = CURATED_TOPICS.filter((t) => selectedSet.has(t.id)).length;
  const stories = feed?.stories ?? [];

  return (
    <div className="zf-welcome-wrap zf-view-enter" style={{ gap: 18 }}>
      {/* Top Bar */}
      <header style={{ display: 'flex', alignItems: 'center', gap: 9, paddingTop: 4 }}>
        <img
          src="/figma/solar-disc-v2.svg"
          alt="Zena Brief"
          width={29}
          height={29}
          style={{ display: 'block', flexShrink: 0 }}
        />
        <span
          style={{
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: '-0.85px',
            color: 'var(--ink)',
            marginRight: 'auto',
          }}
        >
          Zena Brief
        </span>
        {!mandatory && (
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
            {ui === 'am' ? 'ተመለስ' : 'Back'}
          </button>
        )}
      </header>

      {/* Progress & Headline */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{ width: 28, height: 4, borderRadius: 99, backgroundColor: 'var(--selected)' }} />
          <span style={{ width: 28, height: 4, borderRadius: 99, backgroundColor: 'var(--signal)' }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)', marginLeft: 4 }}>
            {ui === 'am' ? '2 ከ 2' : '2 of 2'}
          </span>
          <span style={{ marginLeft: 'auto', fontSize: 12.5, fontWeight: 700, color: 'var(--link)' }}>
            {ui === 'am' ? `${selectedCount} ተመርጧል` : `${selectedCount} selected`}
          </span>
        </div>

        <h1
          className={`zf-welcome-headline${ui === 'am' ? ' zf-ethiopic' : ''}`}
          lang={ui}
          style={{ fontSize: ui === 'am' ? 28 : 34, lineHeight: ui === 'am' ? '38px' : '36px' }}
        >
          {ui === 'am' ? 'የሚወዷቸውን ርዕሶች ይምረጡ' : 'Build your news desk'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>

        <p style={{ margin: 0, fontSize: 13.5, lineHeight: ui === 'am' ? '21px' : '19px', color: 'var(--body)' }} lang={ui}>
          {ui === 'am'
            ? 'አሁን ዝግጁ የሆኑ ርዕሶችን ወዲያው ያንብቡ። «በቅርቡ» ምልክት ያላቸው ምርጫዎን ለቀጣይ ምንጮች ያስቀምጣሉ።'
            : 'Pick the beats that shape your morning. Live counts update now; “Soon” votes guide upcoming feeds.'}
        </p>
      </div>

      {/* 3 Creative Color-Coded Editorial Groups */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {TOPIC_GROUPS.map((grp) => {
          const items = CURATED_TOPICS.filter((t) => t.group === grp.id);
          return (
            <section key={grp.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '0.65px',
                    color: 'var(--mute)',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {ui === 'am' ? grp.am : grp.en}
                </span>
                <span style={{ flex: '1 1 auto', height: 1, backgroundColor: 'var(--line)' }} aria-hidden="true" />
              </div>

              <div className="zf-topics-grid" style={{ gap: 10 }}>
                {items.map((topic) => {
                  const active = selectedSet.has(topic.id);
                  const liveCount = topic.live ? countStoriesForTopic(topic.id, stories) : 0;
                  const tint = darkTheme ? topic.tintDark : topic.tintLight;
                  const accent = darkTheme ? topic.accentDark : topic.accent;

                  return (
                    <button
                      key={topic.id}
                      type="button"
                      aria-pressed={active}
                      className={`zf-topic-mosaic-tile${active ? ' is-selected' : ''}${!topic.live && !active ? ' is-soon' : ''}`}
                      style={
                        {
                          backgroundColor: active ? tint : topic.live ? tint : 'var(--card)',
                          '--topic-accent': accent,
                        } as CSSProperties
                      }
                      onClick={() => {
                        triggerHaptic('select');
                        onToggleTopic(topic.id);
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                        <span
                          className="zf-topic-badge-sq"
                          style={{
                            backgroundColor: active ? accent : darkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.85)',
                            color: active ? (darkTheme ? '#111110' : '#ffffff') : accent,
                          }}
                        >
                          {renderTopicIcon(topic.id)}
                        </span>

                        <span
                          className="zf-onboard-check"
                          style={{
                            width: 22,
                            height: 22,
                            backgroundColor: active ? accent : 'transparent',
                            borderColor: active ? accent : 'var(--stroke)',
                            color: active ? (darkTheme ? '#111110' : '#ffffff') : 'var(--mute)',
                          }}
                          aria-hidden="true"
                        >
                          {active ? <IconCheck size={12.5} /> : <IconPlus size={12} />}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span
                          style={{
                            fontSize: 13.5,
                            fontWeight: 700,
                            lineHeight: '17px',
                            color: 'var(--ink)',
                          }}
                          lang={ui}
                        >
                          {ui === 'am' ? topic.am : topic.en}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {topic.live ? (
                            <span
                              className="zf-topic-count-chip"
                              style={{
                                backgroundColor: darkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.78)',
                                color: accent,
                              }}
                            >
                              {liveCount > 0
                                ? ui === 'am'
                                  ? `${liveCount} ቀጥታ`
                                  : `${liveCount} live`
                                : ui === 'am'
                                  ? 'ቀጥታ'
                                  : 'Live'}
                            </span>
                          ) : (
                            <span className="zf-soon-badge">
                              {ui === 'am' ? 'በቅርቡ' : 'Soon'}
                            </span>
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Primary Continue CTA */}
      <div style={{ marginTop: 'auto', paddingTop: 10 }}>
        <button
          type="button"
          className="zf-cta-pill"
          onClick={() => {
            triggerHaptic('success');
            onContinue();
          }}
        >
          <span>
            {selectedCount === 0
              ? ui === 'am'
                ? 'ወደ ማጠቃለያው ቀጥል'
                : 'Continue to briefing'
              : ui === 'am'
                ? `ማጠቃለያዬን አሳይ (${selectedCount})`
                : `Show my briefing (${selectedCount})`}
          </span>
          <IconArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
