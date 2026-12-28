'use client';

import { useMemo, useState } from 'react';
import type {
  RegulatorWarning,
  SourceControlAction,
  TasteProfile,
} from '@/lib/adaptive-ranker';
import { getOfficialClass } from '@/lib/source-catalog';
import { getOutletStyle, getStoryImageUrl, getTopicTone } from '@/lib/figma-helpers';
import { SOURCES, type FeedResponse, type Lang, type SourceVertical } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { CURATED_TOPICS } from '@/lib/topics';
import { IconX } from '@/components/Icons';
import {
  IconArrowRight,
  IconBell,
  IconBookmark,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconLayers,
  IconMoon,
  IconNewspaper,
  IconShield,
  IconSun,
} from './ModernIcons';
import { OutletMark } from './OutletMark';
import { StoryImage } from './StoryImage';
import { UpgradePill } from './UpgradePill';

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
  tasteProfile?: TasteProfile;
  regulatorWarnings?: readonly RegulatorWarning[];
  onSourceControl?: (sourceId: string, action: SourceControlAction) => void;
  onResetAlgorithm?: () => void;
  lastReceiptRef?: string | null;
  onViewLastReceipt?: () => void;
}

type PublisherFilter = 'all' | 'official' | 'tech' | 'business' | 'more';

const PUB_FILTERS: ReadonlyArray<{ id: PublisherFilter; en: string; am: string }> = [
  { id: 'all', en: 'All', am: 'ሁሉም' },
  { id: 'official', en: 'Official', am: 'ይፋዊ' },
  { id: 'tech', en: 'Tech & AI', am: 'ቴክና AI' },
  { id: 'business', en: 'Business', am: 'ቢዝነስ' },
  { id: 'more', en: 'More', am: 'ሌሎች' },
];

function matchesPublisherFilter(
  src: { id: string; isOfficial: boolean; vertical?: SourceVertical },
  filter: PublisherFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'official') return getOfficialClass(src.id) === 'primary_regulator' || src.vertical === 'regulators';
  if (filter === 'tech') return src.vertical === 'tech';
  if (filter === 'business') return src.vertical === 'business';
  return (
    src.vertical === 'horn' ||
    src.vertical === 'health' ||
    src.vertical === 'sports' ||
    src.vertical === 'public_services' ||
    src.vertical === 'general'
  );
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
  onToggleTopic: _onToggleTopic,
  onToggleOutlet,
  onOpenPlans,
  onOpenFeedback,
  onEditTopics,
  onOpenGuide,
  onReplayOnboarding,
  tasteProfile,
  regulatorWarnings,
  onSourceControl,
  onResetAlgorithm,
  lastReceiptRef,
  onViewLastReceipt,
}: FollowingViewProps) {
  const [showAllPublishers, setShowAllPublishers] = useState(false);
  const [proCardDismissed, setProCardDismissed] = useState(false);
  const [pubFilter, setPubFilter] = useState<PublisherFilter>('all');
  const [expandedPubId, setExpandedPubId] = useState<string | null>(null);
  // Freeze the followed-priority sort snapshot for this visit so tapping Follow/Unfollow
  // never jumps rows out from under the user's thumb; re-sorts next time they revisit the tab.
  const [initialFollowedOrder] = useState(() => new Set(followedOutlets));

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
  const activeTopics = CURATED_TOPICS.filter((t) => topicSet.has(t.id));
  const selectedTopicsCount = activeTopics.length;
  const beatsPreview =
    activeTopics.length === 0
      ? ui === 'am'
        ? 'ምንም አልተመረጠም · ይምረጡ'
        : 'None yet · Tap to choose'
      : activeTopics.length <= 2
        ? activeTopics.map((t) => (ui === 'am' ? t.am : t.en)).join(', ')
        : `${activeTopics
            .slice(0, 2)
            .map((t) => (ui === 'am' ? t.am : t.en))
            .join(', ')} +${activeTopics.length - 2}`;
  void _onToggleTopic;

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
    const boostedSet = new Set(tasteProfile?.boostedSources ?? []);
    const mutedSet = new Set(tasteProfile?.mutedSources ?? []);
    const pausedMap = tasteProfile?.pausedSources ?? {};
    const nowMs = Date.now();
    return [...SOURCES]
      .filter((src) => matchesPublisherFilter(src, pubFilter))
      .map((src) => {
        const pausedUntil = pausedMap[src.id] ?? 0;
        const isPaused = pausedUntil > nowMs;
        return {
          ...src,
          reads: outletReads[src.id] ?? 0,
          liveStories: liveCounts.get(src.id) ?? 0,
          isFollowed: followedSet.has(src.id),
          isBoosted: boostedSet.has(src.id),
          isMuted: mutedSet.has(src.id),
          isPaused,
          sortFollowed: initialFollowedOrder.has(src.id),
        };
      })
      .sort((a, b) => {
        if (a.isBoosted !== b.isBoosted) return a.isBoosted ? -1 : 1;
        if (b.reads !== a.reads) return b.reads - a.reads;
        if (a.sortFollowed !== b.sortFollowed) return a.sortFollowed ? -1 : 1;
        const aReg = getOfficialClass(a.id) === 'primary_regulator';
        const bReg = getOfficialClass(b.id) === 'primary_regulator';
        if (aReg !== bReg) return aReg ? -1 : 1;
        return b.liveStories - a.liveStories;
      });
  }, [followedOutlets, initialFollowedOrder, outletReads, pubFilter, stories, tasteProfile]);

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
        <UpgradePill
          ui={ui}
          proPreview={proPreview}
          variant="full"
          onClick={onOpenPlans}
        />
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
              const tone = getTopicTone(
                s.topic,
                s.articles.some((a) => getOfficialClass(a.sourceId) === 'primary_regulator'),
              );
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

        {/* Frosted Soft-Gradient "Upgrade To Pro" Card (modeled directly on user's sample #4) */}
        {!proPreview && !proCardDismissed && (
          <section className="zf-pro-glass-card" aria-label={ui === 'am' ? 'ወደ ፕሮ ያድጉ' : 'Upgrade to Pro'}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span className="zf-pro-glass-badge">
                {ui === 'am' ? 'ፕሮ · 199 ብር/ወር' : 'Pro · 199 ETB/mo'}
              </span>
              <button
                type="button"
                className="zf-pro-glass-close"
                aria-label={ui === 'am' ? 'ዝጋ' : 'Dismiss'}
                onClick={() => {
                  triggerHaptic('light');
                  setProCardDismissed(true);
                }}
              >
                <IconX size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.45px', color: 'var(--ink)' }} lang={ui}>
                {ui === 'am' ? 'ወደ ፕሮ ያድጉ' : 'Upgrade To Pro'}
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: ui === 'am' ? '20px' : '19px', color: 'var(--body)', maxWidth: 290 }} lang={ui}>
                {ui === 'am'
                  ? 'ሰፊ Ask Zena፣ የNBE/ECMA/ESX ማንቂያና የ7:30 ጠዋት ማጠቃለያ።'
                  : 'Expanded Ask Zena, NBE/ECMA/ESX Alerts & 7:30 AM Digests.'}
              </p>
            </div>

            <button
              type="button"
              className="zf-pro-glass-cta"
              onClick={() => {
                triggerHaptic('medium');
                onOpenPlans();
              }}
            >
              <span>{ui === 'am' ? 'እቅድ ይመልከቱ' : 'Upgrade Plan'}</span>
              <IconArrowRight size={15.5} />
            </button>

            <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: 'var(--mute)' }}>
              {ui === 'am' ? 'Chapa v2 የሙከራ ክፍያ · እውነተኛ ክፍያ የለም' : 'Chapa v2 test checkout · No real charge'}
            </div>
          </section>
        )}

        {/* Adaptive Publishers Directory — Ranked by User Consumption (ALL Verified Sources) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.4px', color: 'var(--ink)' }}>
              {ui === 'am' ? 'የዜና ምንጮች' : 'Publishers'}
            </h2>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>
              {(() => {
                const activeTotal = SOURCES.filter((s) => (s.tier ?? 'core') === 'core' || s.defaultEnabled !== false).length;
                return hasAnyReads
                  ? ui === 'am'
                    ? `እንደ ንባብዎ · ${activeTotal} ንቁ (${SOURCES.length})`
                    : `Ranked · ${activeTotal} active (${SOURCES.length} catalog)`
                  : ui === 'am'
                    ? `${activeTotal} ንቁ (${SOURCES.length} በዝርዝር)`
                    : `${activeTotal} active (${SOURCES.length} catalog)`;
              })()}
            </span>
          </div>

          <div
            className="zf-reg-strip"
            role="tablist"
            aria-label={ui === 'am' ? 'የምንጭ ማጣሪያ' : 'Filter publishers'}
            style={{ padding: '2px 0 8px' }}
          >
            {PUB_FILTERS.map((f) => {
              const active = pubFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`zf-reg-pill${active ? ' is-active' : ''}`}
                  style={{ paddingLeft: 11, paddingRight: 11 }}
                  onClick={() => {
                    triggerHaptic('select');
                    setPubFilter(f.id);
                    setShowAllPublishers(false);
                  }}
                >
                  <span lang={ui}>{ui === 'am' ? f.am : f.en}</span>
                </button>
              );
            })}
          </div>

          {regulatorWarnings && regulatorWarnings.length > 0 && (
            <div className="zf-reg-warn-banner" role="alert" style={{ margin: '0 0 8px' }}>
              <IconShield size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {regulatorWarnings.map((w) => (
                  <span key={`${w.sourceId}-${w.regulator}`} lang={ui}>
                    {ui === 'am' ? w.messageAm : w.messageEn}
                  </span>
                ))}
              </div>
            </div>
          )}

          {visiblePublishers.map((pub) => {
            const st = getOutletStyle(pub.id, pub.name);
            const trayOpen = expandedPubId === pub.id;
            return (
              <div key={pub.id} style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="zf-pub-row">
                  <OutletMark sourceId={pub.id} sourceName={pub.name} size={36} />
                  <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: 'var(--ink)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          maxWidth: 165,
                        }}
                      >
                        {ui === 'am' ? st.shortLabel : pub.name}
                      </span>
                      {getOfficialClass(pub.id) === 'primary_regulator' && (
                        <span className="zf-official-chip" style={{ fontSize: 10, padding: '1px 6px' }}>
                          {ui === 'am' ? 'ይፋዊ' : 'Official'}
                        </span>
                      )}
                      {pub.vertical === 'tech' && getOfficialClass(pub.id) !== 'primary_regulator' && (
                        <span className="zf-pub-tier-chip is-tech">Tech</span>
                      )}
                      {pub.isBoosted && (
                        <span className="zf-pub-tier-chip is-boost">
                          {ui === 'am' ? 'ተጨማሪ' : 'Boosted'}
                        </span>
                      )}
                      {pub.isMuted && (
                        <span className="zf-pub-tier-chip is-muted">
                          {ui === 'am' ? 'ዝም' : 'Muted'}
                        </span>
                      )}
                      {pub.isPaused && !pub.isMuted && (
                        <span className="zf-pub-tier-chip is-muted">
                          {ui === 'am' ? 'ለ7 ቀን ቆሟል' : 'Paused 7d'}
                        </span>
                      )}
                      {pub.defaultEnabled === false && !pub.isFollowed && !pub.isBoosted && (
                        <span className="zf-pub-tier-chip">
                          {ui === 'am' ? 'አማራጭ (ያልተበራ)' : 'Opt-in (inactive)'}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                      {pub.reads > 0
                        ? ui === 'am'
                          ? `${pub.reads} አንብተዋል · ${pub.liveStories} ዜና`
                          : `Read ${pub.reads}× · ${pub.liveStories} live`
                        : ui === 'am'
                          ? `${pub.lang === 'am' ? 'አማ' : 'EN'} · ${pub.liveStories} ቀጥታ`
                          : `${pub.lang === 'am' ? 'AM' : 'EN'} · ${pub.liveStories} live`}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-pressed={pub.isFollowed}
                    disabled={pub.defaultEnabled === false && pub.liveStories === 0 && !pub.isFollowed}
                    title={
                      pub.defaultEnabled === false && pub.liveStories === 0 && !pub.isFollowed
                        ? ui === 'am'
                          ? 'አማራጭ ምንጭ — በአሁኑ ጊዜ በቀጥታ አይሰበሰብም'
                          : 'Opt-in source — not polled in default ingest yet'
                        : undefined
                    }
                    className={`zf-follow-pill-btn${pub.isFollowed ? ' is-following' : ''}`}
                    style={{
                      minHeight: 32,
                      minWidth: 78,
                      fontSize: 12,
                      padding: '0 10px',
                      opacity: pub.defaultEnabled === false && pub.liveStories === 0 && !pub.isFollowed ? 0.5 : 1,
                    }}
                    onClick={() => {
                      triggerHaptic('select');
                      onToggleOutlet(pub.id);
                    }}
                  >
                    {pub.isFollowed && <IconCheck size={12.5} />}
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

                  {onSourceControl && (
                    <button
                      type="button"
                      className="zf-pub-more-btn"
                      aria-expanded={trayOpen}
                      aria-label={ui === 'am' ? 'ተጨማሪ የምንጭ ቁጥጥር' : `More controls for ${pub.name}`}
                      onClick={() => {
                        triggerHaptic('select');
                        setExpandedPubId((prev) => (prev === pub.id ? null : pub.id));
                      }}
                    >
                      ⋯
                    </button>
                  )}
                </div>

                {trayOpen && onSourceControl && (
                  <div className="zf-pub-controls-tray" role="group" aria-label={pub.name}>
                    <button
                      type="button"
                      className={`zf-pub-ctrl-btn${pub.isBoosted ? ' is-active' : ''}`}
                      onClick={() => {
                        triggerHaptic('select');
                        onSourceControl(pub.id, pub.isBoosted ? 'clear' : 'boost');
                      }}
                    >
                      {ui === 'am' ? 'አሳድግ' : 'Boost'}
                    </button>
                    <button
                      type="button"
                      className={`zf-pub-ctrl-btn is-warn${pub.isPaused ? ' is-active' : ''}`}
                      onClick={() => {
                        triggerHaptic('select');
                        onSourceControl(pub.id, pub.isPaused ? 'clear' : 'pause');
                      }}
                    >
                      {ui === 'am' ? '7 ቀን አቁም' : 'Pause 7d'}
                    </button>
                    <button
                      type="button"
                      className={`zf-pub-ctrl-btn is-warn${pub.isMuted ? ' is-active' : ''}`}
                      onClick={() => {
                        triggerHaptic('select');
                        onSourceControl(pub.id, pub.isMuted ? 'clear' : 'mute');
                      }}
                    >
                      {ui === 'am' ? 'ዝም አድርግ' : getOfficialClass(pub.id) === 'primary_regulator' ? 'Downgrade' : 'Mute'}
                    </button>
                    {(pub.isBoosted || pub.isMuted || pub.isPaused || pub.isFollowed) && (
                      <button
                        type="button"
                        className="zf-pub-ctrl-btn"
                        onClick={() => {
                          triggerHaptic('light');
                          onSourceControl(pub.id, 'clear');
                        }}
                      >
                        {ui === 'am' ? 'አጽዳ' : 'Reset'}
                      </button>
                    )}
                  </div>
                )}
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
            style={{ minHeight: 58, paddingTop: 10, paddingBottom: 10 }}
            onClick={() => {
              triggerHaptic('light');
              onEditTopics();
            }}
          >
            <IconLayers size={16} style={{ color: 'var(--link)', flexShrink: 0 }} />
            <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--ink)' }}>
                {ui === 'am' ? 'ርዕሶችዎ' : 'Your beats'}
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--mute)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {beatsPreview}
              </span>
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--link)', whiteSpace: 'nowrap' }}>
              {selectedTopicsCount}/{CURATED_TOPICS.length}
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

          {lastReceiptRef && onViewLastReceipt && (
            <button
              type="button"
              className="zf-group-row"
              onClick={() => {
                triggerHaptic('light');
                onViewLastReceipt();
              }}
            >
              <IconShield size={15.5} style={{ color: 'var(--green-ink)', flexShrink: 0 }} />
              <span style={{ flex: '1 1 auto', fontSize: 14, fontWeight: 600 }}>
                {ui === 'am' ? 'የመጨረሻ የግብይት ሪፖርት' : 'Last transaction report'}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)', fontFamily: 'ui-monospace, monospace' }}>
                {lastReceiptRef}
              </span>
              <IconChevronRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
            </button>
          )}

          {onResetAlgorithm && (
            <button
              type="button"
              className="zf-group-row"
              onClick={() => {
                triggerHaptic('medium');
                onResetAlgorithm();
              }}
            >
              <IconLayers size={15.5} style={{ color: 'var(--signal)', flexShrink: 0 }} />
              <span style={{ flex: '1 1 auto', fontSize: 14, fontWeight: 600, color: 'var(--signal)' }}>
                {ui === 'am' ? 'አልጎሪዝሜን ዳግም አስጀምር' : 'Reset my algorithm'}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                {tasteProfile ? `${tasteProfile.signalCount} signals` : 'Local'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
