'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import { getOutletStyle, getStoryImageUrl, getTopicTone } from '@/lib/figma-helpers';
import { SOURCES, type FeedResponse, type Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { countStoriesForTopic, CURATED_TOPICS } from '@/lib/topics';
import {
  IconBank,
  IconBell,
  IconBookmark,
  IconBuilding,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconLayers,
  IconMoon,
  IconNewspaper,
  IconPlus,
  IconSearch,
  IconShare,
  IconShield,
  IconSparkle,
  IconSun,
  IconTrend,
} from './ModernIcons';
import { OutletMark } from './OutletMark';
import { StoryImage } from './StoryImage';

interface FollowingViewProps {
  ui: Lang;
  firstName: string | null;
  darkTheme: boolean;
  feed: FeedResponse | null;
  savedIds: readonly string[];
  readCount: number;
  outletReads: Readonly<Record<string, number>>;
  followedTopics: readonly string[];
  followedOutlets: readonly string[];
  proPreview: boolean;
  onToggleTheme: () => void;
  onOpenSaved: () => void;
  onToggleTopic: (topicId: string) => void;
  onToggleOutlet: (outletId: string) => void;
  onOpenPlans: () => void;
  onOpenFeedback: () => void;
  onEditTopics: () => void;
  onOpenGuide: () => void;
  onReplayOnboarding: () => void;
}

function getTopicIcon(id: string) {
  switch (id) {
    case 'official':
      return <IconBell size={16} />;
    case 'markets':
      return <IconTrend size={16} />;
    case 'finance':
      return <IconBank size={16} />;
    case 'business':
      return <IconBuilding size={16} />;
    case 'tech':
      return <IconShare size={15.5} />;
    case 'politics':
      return <IconShield size={15.5} />;
    case 'national':
      return <IconNewspaper size={16} />;
    case 'world':
      return <IconLayers size={15.5} />;
    case 'health':
    case 'education':
      return <IconSearch size={15.5} />;
    case 'climate':
      return <IconClock size={15.5} />;
    default:
      return <IconSparkle size={15.5} />;
  }
}

/**
 * 05 · Redesigned Following page:
 * - Personal Reading Snapshot strip (Read / Saved / Following)
 * - Fanned Saved Stories Library card
 * - Creative color-coded Topics mosaic with real live counts
 * - Adaptive Publishers directory (ALL 13 live feeds ranked by what the user reads!)
 * - Clean grouped Settings & Tools card
 */
export function FollowingView({
  ui,
  firstName,
  darkTheme,
  feed,
  savedIds,
  readCount,
  outletReads,
  followedTopics,
  followedOutlets,
  proPreview,
  onToggleTheme,
  onOpenSaved,
  onToggleTopic,
  onToggleOutlet,
  onOpenPlans,
  onOpenFeedback,
  onEditTopics,
  onOpenGuide,
  onReplayOnboarding,
}: FollowingViewProps) {
  const [showAllPublishers, setShowAllPublishers] = useState(false);

  const stories = feed?.stories ?? [];
  const savedSet = new Set(savedIds);
  const savedStories = stories.filter((s) => savedSet.has(s.id));
  const fanItems = (savedStories.length > 0 ? savedStories : stories).slice(0, 4);
  const fanTransforms = [
    'translate(-22px, 3px) rotate(-8deg)',
    'translate(-8px, 1px) rotate(-3deg)',
    'translate(8px, 4px) rotate(4deg)',
    'translate(22px, 1px) rotate(11deg)',
  ];

  const topicSet = new Set(followedTopics);
  const selectedTopicsCount = CURATED_TOPICS.filter((t) => topicSet.has(t.id)).length;

  // Compute live article counts per publisher and rank publishers dynamically
  // by (1) user's reading consumption, (2) followed status, (3) official status, (4) live volume.
  const rankedPublishers = useMemo(() => {
    const liveCounts = new Map<string, number>();
    for (const s of stories) {
      const seen = new Set<string>();
      for (const a of s.articles) {
        if (seen.has(a.sourceId)) continue;
        seen.add(a.sourceId);
        liveCounts.set(a.sourceId, (liveCounts.get(a.sourceId) ?? 0) + 1);
      }
    }

    const followedSet = new Set(followedOutlets);
    return [...SOURCES]
      .map((src) => ({
        ...src,
        reads: outletReads[src.id] ?? 0,
        liveStories: liveCounts.get(src.id) ?? 0,
        isFollowed: followedSet.has(src.id),
      }))
      .sort((a, b) => {
        if (b.reads !== a.reads) return b.reads - a.reads;
        if (a.isFollowed !== b.isFollowed) return a.isFollowed ? -1 : 1;
        if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
        return b.liveStories - a.liveStories;
      });
  }, [followedOutlets, outletReads, stories]);

  const visiblePublishers = showAllPublishers ? rankedPublishers : rankedPublishers.slice(0, 6);
  const hasAnyReads = Object.values(outletReads).some((v) => v > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* App Bar */}
      <header className="zf-appbar" style={{ minHeight: 66 }}>
        <h1 className="zf-page-title-serif" lang={ui}>
          {ui === 'am' ? 'እከተላለሁ' : 'Following'}
          <span className="zf-page-dot" aria-hidden="true">.</span>
        </h1>
        <button
          type="button"
          className="zf-tap-44"
          aria-label={darkTheme ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={() => {
            triggerHaptic('select');
            onToggleTheme();
          }}
        >
          {darkTheme ? <IconSun size={18.5} /> : <IconMoon size={18.5} />}
        </button>
      </header>

      <div style={{ padding: '0 18px 26px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--mute)' }} lang={ui}>
          {firstName
            ? ui === 'am'
              ? `ለ${firstName} የቴሌግራም መታወቂያ ተቀምጧል — እንደ ንባብዎ ይስተካከላል።`
              : `Personalized for ${firstName}’s Telegram ID. Adapts as you read.`
            : ui === 'am'
              ? 'በቴሌግራም መታወቂያዎ ተቀምጧል — እንደ ንባብዎ ይስተካከላል።'
              : 'Saved to your Telegram ID. Adapts automatically as you read.'}
        </p>

        {/* Personal Reading Snapshot */}
        <div className="zf-stats-strip">
          <div className="zf-stat-tile">
            <span className="zf-mono" style={{ fontSize: 19, fontWeight: 700, color: 'var(--ink)' }}>
              {readCount}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mute)' }}>
              {ui === 'am' ? 'ያነበቡት' : 'Stories read'}
            </span>
          </div>
          <div className="zf-stat-tile">
            <span className="zf-mono" style={{ fontSize: 19, fontWeight: 700, color: 'var(--ink)' }}>
              {savedIds.length}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mute)' }}>
              {ui === 'am' ? 'የተቀመጡ' : 'Saved'}
            </span>
          </div>
          <div className="zf-stat-tile">
            <span className="zf-mono" style={{ fontSize: 19, fontWeight: 700, color: 'var(--link)' }}>
              {followedOutlets.length}
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mute)' }}>
              {ui === 'am' ? 'ምንጮች' : 'Publishers'}
            </span>
          </div>
        </div>

        {/* Saved Stories Card with Fanned Covers */}
        <button
          type="button"
          className="zf-saved-card-v2 zf-pressable"
          onClick={() => {
            triggerHaptic('light');
            onOpenSaved();
          }}
        >
          <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--link)' }}>
              <IconBookmark size={13.5} />
              <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.8px' }}>
                {ui === 'am' ? 'ማህደር' : 'LIBRARY'}
              </span>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18.5, fontWeight: 700, letterSpacing: '-0.4px', color: 'var(--ink)' }}>
                {ui === 'am' ? 'የተቀመጡ ዜናዎች' : 'Saved stories'}
              </span>
              <span
                style={{
                  minWidth: 23,
                  height: 23,
                  padding: '0 7px',
                  borderRadius: 99,
                  backgroundColor: 'var(--ink)',
                  color: 'var(--paper)',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {savedIds.length}
              </span>
            </div>
          </div>

          <div className="zf-fan-stack" aria-hidden="true">
            {fanItems.map((s, idx) => {
              const tone = getTopicTone(s.topic, s.articles.some((a) => a.isOfficial));
              const st = getOutletStyle(s.articles[0].sourceId);
              return (
                <span
                  key={s.id}
                  className="zf-fan-cover"
                  style={{
                    background: tone.bg,
                    transform: fanTransforms[idx] || fanTransforms[3],
                    zIndex: idx + 1,
                  }}
                >
                  <StoryImage
                    src={getStoryImageUrl(s)}
                    alt=""
                    fallback={
                      <span
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {st.letter}
                      </span>
                    }
                  />
                </span>
              );
            })}
          </div>

          <IconChevronRight size={17} style={{ color: 'var(--mute)', flexShrink: 0 }} />
        </button>

        {/* Creative Color-Coded Topics Strip */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.4px', color: 'var(--ink)' }}>
              {ui === 'am' ? 'ርዕሶች' : 'Your beats'}
            </h2>
            <button
              type="button"
              className="zf-btn-reset"
              style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--link)' }}
              onClick={() => {
                triggerHaptic('light');
                onEditTopics();
              }}
            >
              {ui === 'am' ? `${selectedTopicsCount} ተመርጧል · ሁሉንም` : `${selectedTopicsCount} active · All 16`}
            </button>
          </div>

          <div className="zf-topics-scroll" style={{ paddingBottom: 4 }}>
            {CURATED_TOPICS.map((topic) => {
              const active = topicSet.has(topic.id);
              const liveCount = topic.live ? countStoriesForTopic(topic.id, stories) : 0;
              const tint = darkTheme ? topic.tintDark : topic.tintLight;
              const accent = darkTheme ? topic.accentDark : topic.accent;

              return (
                <button
                  key={topic.id}
                  type="button"
                  aria-pressed={active}
                  className={`zf-topic-scroll-card${active ? ' is-followed' : ''}${!topic.live && !active ? ' is-soon' : ''}`}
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
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        backgroundColor: active ? accent : darkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.85)',
                        color: active ? (darkTheme ? '#111110' : '#ffffff') : accent,
                      }}
                    >
                      {getTopicIcon(topic.id)}
                    </span>
                    <span
                      className="zf-onboard-check"
                      style={{
                        width: 21,
                        height: 21,
                        backgroundColor: active ? accent : 'transparent',
                        borderColor: active ? accent : 'var(--stroke)',
                        color: active ? (darkTheme ? '#111110' : '#ffffff') : 'var(--mute)',
                      }}
                    >
                      {active ? <IconCheck size={12} /> : <IconPlus size={11.5} />}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                      {ui === 'am' ? topic.am : topic.en}
                    </span>
                    {topic.live ? (
                      <span style={{ fontSize: 11, fontWeight: 600, color: accent }}>
                        {liveCount > 0
                          ? ui === 'am'
                            ? `${liveCount} ቀጥታ ዜና`
                            : `${liveCount} stories live`
                          : ui === 'am'
                            ? 'ቀጥታ'
                            : 'Live feed'}
                      </span>
                    ) : (
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--mute)' }}>
                        {ui === 'am' ? 'በቅርቡ ይመጣል' : 'Coming soon'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Adaptive Publishers Directory — Ranked by User Consumption (ALL 13 Live Sources!) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.4px', color: 'var(--ink)' }}>
              {ui === 'am' ? 'የዜና ምንጮች' : 'Publishers'}
            </h2>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>
              {hasAnyReads
                ? ui === 'am'
                  ? 'እንደ ንባብዎ የተደረደረ'
                  : 'Ranked by your reading'
                : ui === 'am'
                  ? `${SOURCES.length} ቀጥታ ምንጮች`
                  : `${SOURCES.length} live sources`}
            </span>
          </div>

          {visiblePublishers.map((pub) => {
            const st = getOutletStyle(pub.id, pub.name);
            return (
              <div key={pub.id} className="zf-pub-row">
                <OutletMark sourceId={pub.id} sourceName={pub.name} size={36} />
                <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        fontSize: 14.5,
                        fontWeight: 600,
                        color: 'var(--ink)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {ui === 'am' ? st.shortLabel : pub.name}
                    </span>
                    {pub.isOfficial && (
                      <span className="zf-official-chip" style={{ fontSize: 10, padding: '1px 6px' }}>
                        {ui === 'am' ? 'ይፋዊ' : 'Official'}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                    {pub.reads > 0
                      ? ui === 'am'
                        ? `${pub.reads} አንብተዋል · ${pub.liveStories} ዜና`
                        : `Read ${pub.reads}× · ${pub.liveStories} live`
                      : ui === 'am'
                        ? `${pub.lang === 'am' ? 'አማ' : 'EN'} · ${pub.liveStories} ቀጥታ ዜና`
                        : `${pub.lang === 'am' ? 'AM' : 'EN'} · ${pub.liveStories} live`}
                  </span>
                </div>

                <button
                  type="button"
                  aria-pressed={pub.isFollowed}
                  className={`zf-follow-pill-btn${pub.isFollowed ? ' is-following' : ''}`}
                  style={{ minHeight: 33, minWidth: 88, fontSize: 12.5, padding: '0 12px' }}
                  onClick={() => {
                    triggerHaptic('select');
                    onToggleOutlet(pub.id);
                  }}
                >
                  {pub.isFollowed && <IconCheck size={13} />}
                  <span>
                    {pub.isFollowed
                      ? ui === 'am'
                        ? 'እየተከተሉ'
                        : 'Following'
                      : ui === 'am'
                        ? 'ተከተል'
                        : 'Follow'}
                  </span>
                </button>
              </div>
            );
          })}

          {rankedPublishers.length > 6 && (
            <button
              type="button"
              className="zf-btn-reset"
              style={{
                marginTop: 8,
                minHeight: 40,
                borderRadius: 12,
                backgroundColor: 'var(--soft)',
                color: 'var(--ink)',
                fontSize: 13,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              onClick={() => {
                triggerHaptic('select');
                setShowAllPublishers((v) => !v);
              }}
            >
              <span>
                {showAllPublishers
                  ? ui === 'am'
                    ? 'ጥቂቶችን አሳይ'
                    : 'Show fewer publishers'
                  : ui === 'am'
                    ? `ሁሉንም ${rankedPublishers.length} ምንጮች አሳይ`
                    : `Show all ${rankedPublishers.length} publishers`}
              </span>
              <IconChevronDown
                size={15}
                style={{
                  transform: showAllPublishers ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s ease',
                }}
              />
            </button>
          )}
        </div>

        {/* Clean Grouped Preferences & Support Card */}
        <div className="zf-group-card">
          <button
            type="button"
            className="zf-group-row"
            onClick={() => {
              triggerHaptic('light');
              onOpenPlans();
            }}
          >
            <IconSparkle size={16} style={{ color: 'var(--link)', flexShrink: 0 }} />
            <span style={{ flex: '1 1 auto', fontSize: 14.5, fontWeight: 700 }}>
              {ui === 'am' ? 'የማጠቃለያ እቅዶች' : 'Briefing plans'}
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: proPreview ? 'var(--green-ink)' : 'var(--mute)' }}>
              {proPreview ? (ui === 'am' ? 'ፕሮ' : 'Pro') : ui === 'am' ? 'መሠረታዊ' : 'Basic'}
            </span>
            <IconChevronRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
          </button>

          <button
            type="button"
            className="zf-group-row"
            onClick={() => {
              triggerHaptic('light');
              onOpenFeedback();
            }}
          >
            <IconBell size={16} style={{ color: 'var(--link)', flexShrink: 0 }} />
            <span style={{ flex: '1 1 auto', fontSize: 14.5, fontWeight: 600 }}>
              {ui === 'am' ? 'አስተያየት ይላኩ' : 'Send feedback'}
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--mute)' }}>
              {ui === 'am' ? 'ርዕስ / ሀሳብ' : 'Topics & ideas'}
            </span>
            <IconChevronRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
          </button>

          <button
            type="button"
            className="zf-group-row"
            onClick={() => {
              triggerHaptic('light');
              onOpenGuide();
            }}
          >
            <IconLayers size={15.5} style={{ color: 'var(--mute)', flexShrink: 0 }} />
            <span style={{ flex: '1 1 auto', fontSize: 14, fontWeight: 600 }}>
              {ui === 'am' ? 'ዜና ብሪፍ እንዴት ይሠራል?' : 'How Zena Brief works'}
            </span>
            <IconChevronRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
          </button>

          <button
            type="button"
            className="zf-group-row"
            onClick={() => {
              triggerHaptic('light');
              onReplayOnboarding();
            }}
          >
            <IconNewspaper size={15.5} style={{ color: 'var(--mute)', flexShrink: 0 }} />
            <span style={{ flex: '1 1 auto', fontSize: 14, fontWeight: 600 }}>
              {ui === 'am' ? 'መነሻ ገጽ (Welcome)' : 'Welcome page'}
            </span>
            <IconChevronRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
          </button>
        </div>
      </div>
    </div>
  );
}
