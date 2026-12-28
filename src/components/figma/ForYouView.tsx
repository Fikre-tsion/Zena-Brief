'use client';

import { useMemo, useState } from 'react';
import type {
  RankedStory,
  RegulatorWarning,
} from '@/lib/adaptive-ranker';
import {
  getWatchlistOption,
  matchesWatchlist,
  WATCHLIST_OPTIONS,
  type WatchlistFilter,
} from '@/lib/decision-brief';
import {
  extractRealFigure,
  formatDualBriefingHeader,
  formatShortDate,
  getDisplaySourceName,
  getOutletStyle,
  getStoryHeadline,
  getStoryImageUrl,
  getStoryOutletCount,
  getTimeGreeting,
  getTopicLabel,
  getTopicTone,
  splitHeadlineHighlight,
} from '@/lib/figma-helpers';
import { getOfficialClass } from '@/lib/source-catalog';
import { relativeTime } from '@/lib/format';
import type { FeedResponse, Lang, Story } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { extractStoryBody } from '@/lib/tts';
import { useAudioBriefing, type AudioTrack } from './AudioBriefingProvider';
import {
  IconArrowRight,
  IconBookmark,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconLayers,
  IconSearch,
  IconShare,
  IconShield,
  IconSparkle,
  IconVolume,
} from './ModernIcons';
import { GreetingBar } from './GreetingBar';
import { OutletMark, OutletStack } from './OutletMark';
import { ProfileBadgeButton } from './ProfileBadgeButton';
import { StoryImage } from './StoryImage';

interface ForYouViewProps {
  ui: Lang;
  firstName?: string | null;
  photoUrl?: string | null;
  feed: FeedResponse | null;
  loading: boolean;
  hardError: boolean;
  savedIds: ReadonlySet<string>;
  readIds: ReadonlySet<string>;
  translating?: boolean;
  resolveHeadline?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  resolveSummary?: (story: Story) => { text: string; lang: Lang; translated: boolean };
  onChangeUi: (next: Lang) => void;
  onOpenSearch: () => void;
  onOpenHealth: () => void;
  onOpenDailyFive: () => void;
  onOpenStory: (story: Story) => void;
  onToggleSave: (storyId: string) => void;
  onOpenShare: (story: Story) => void;
  onGoHeadlines: (filterOfficial?: boolean) => void;
  onRetry: () => void;
  proPreview?: boolean;
  onOpenPlans?: () => void;
  onAskAbout?: (question: string) => void;
  rankedStories?: readonly RankedStory[];
  regulatorWarnings?: readonly RegulatorWarning[];
  followedOutlets?: readonly string[];
  onExpandBrief?: (story: Story) => void;
  onAudioSignal?: (story: Story) => void;
}

const MAX_TRENDING_STORY_RINGS = 15;

function getRingShortLabel(story: Story, ui: Lang): string {
  const art = story.articles[0];
  const st = getOutletStyle(art.sourceId, art.sourceName);
  if (ui === 'am') {
    if (art.sourceId === 'tikvah') return 'ቲክቫህ';
    if (art.sourceId === 'addis-standard-am' || art.sourceId === 'addis-standard') return 'አዲስ ስታ.';
    if (art.sourceId === 'ena') return 'ኢዜአ';
    if (art.sourceId === 'fana' || art.sourceId === 'fana-en') return 'ፋና';
    if (art.sourceId === 'ebc') return 'ኢቢሲ';
    if (art.sourceId === 'shega') return 'ሸጋ';
    if (art.sourceId === 'capital') return 'ካፒታል';
    if (art.sourceId === 'reporter') return 'ሪፖርተር';
    if (art.sourceId === 'addis-fortune') return 'ፎርቹን';
    if (art.sourceId === 'borkena-am') return 'ቦርከና';
    if (art.sourceId === 'wazema') return 'ዋዜማ';
  }
  const map: Record<string, string> = {
    'techcrunch-ai': 'TC AI',
    'techcrunch-startups': 'TC Startup',
    'deepmind-blog': 'DeepMind',
    'openai-news': 'OpenAI',
    'huggingface-blog': 'HF Blog',
    'ars-technica': 'Ars Tech',
    'rest-of-world': 'Rest World',
    'new-business-ethiopia': 'NBE Biz',
    'how-we-made-it': 'Made It',
    'further-africa': 'Further AF',
    'disrupt-africa': 'Disrupt',
    'tech-in-africa': 'Tech Africa',
    'addis-standard': 'Addis Std',
    'addis-standard-am': 'Addis Std',
  };
  return (map[art.sourceId] ?? st.shortLabel).slice(0, 11);
}

export function ForYouView({
  ui,
  firstName = null,
  photoUrl = null,
  feed,
  loading,
  hardError,
  savedIds,
  readIds,
  translating = false,
  resolveHeadline,
  resolveSummary,
  onChangeUi,
  onOpenSearch,
  onOpenHealth,
  onOpenDailyFive,
  onOpenStory,
  onToggleSave,
  onOpenShare,
  onGoHeadlines,
  onRetry,
  proPreview = false,
  onOpenPlans,
  onAskAbout,
  rankedStories,
  regulatorWarnings,
  followedOutlets = [],
  onExpandBrief,
  onAudioSignal,
}: ForYouViewProps) {
  const [aiBriefOpen, setAiBriefOpen] = useState(false);
  const [whyOpenId, setWhyOpenId] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistFilter>('all');
  const audio = useAudioBriefing();

  const stories = useMemo(
    () => (rankedStories && rankedStories.length > 0 ? rankedStories.map((r) => r.story) : (feed?.stories ?? [])),
    [feed?.stories, rankedStories],
  );
  const rankMetaById = useMemo(() => {
    const map = new Map<string, RankedStory>();
    if (rankedStories) {
      for (const r of rankedStories) map.set(r.story.id, r);
    }
    return map;
  }, [rankedStories]);
  const getBucketLabel = (bucket: RankedStory['bucket']) => {
    if (bucket === 'pinned') return ui === 'am' ? 'አስፈላጊ' : 'Pinned';
    if (bucket === 'consensus') return ui === 'am' ? 'ብዙ ምንጭ' : 'Consensus';
    if (bucket === 'explore') return ui === 'am' ? 'አዲስ' : 'Explore';
    if (bucket === 'serendipity') return ui === 'am' ? 'ግኝት' : 'Discovery';
    return ui === 'am' ? 'ለእርስዎ' : 'For you';
  };
  const filteredStories = useMemo(
    () => (watchlist === 'all' ? stories : stories.filter((s) => matchesWatchlist(s, watchlist))),
    [stories, watchlist],
  );
  const topFive = useMemo(() => stories.slice(0, 5), [stories]);
  const activeStories = watchlist === 'all' ? topFive : filteredStories.slice(0, 5);
  const activeWatchOpt = getWatchlistOption(watchlist);

  const buildTrack = (story: Story): AudioTrack => {
    const leadArt = story.articles[0];
    const hl = resolveHeadline
      ? resolveHeadline(story)
      : { ...getStoryHeadline(story, ui), translated: false };
    const sumRes = resolveSummary ? resolveSummary(story) : null;
    const body = sumRes?.text || extractStoryBody(story, ui, false);
    const otherLang: Lang = ui === 'am' ? 'en' : 'am';
    const altArt = story.articles.find((a) => a.lang === otherLang);
    const altSummary = otherLang === 'en' ? story.summary?.en : story.summary?.am;
    const altHeadline = altArt?.title?.trim() || (otherLang === 'en' ? altSummary?.slice(0, 120) : '');
    const altBody = altSummary?.trim() || altArt?.snippet?.trim() || '';
    const hasAlt = Boolean(altHeadline && altHeadline !== hl.text);

    return {
      id: `story:${story.id}`,
      sourceLabel: getDisplaySourceName(leadArt, ui),
      headline: hl.text,
      body,
      lang: hl.lang,
      ...(hasAlt
        ? {
            altLang: {
              lang: otherLang,
              headline: altHeadline || '',
              body: altBody || altHeadline || '',
            },
          }
        : {}),
      story,
    };
  };

  const handleListenTopFive = () => {
    if (topFive.length === 0) return;
    if (audio.status === 'playing' && audio.queue.length > 1) {
      audio.setExpanded(true);
      return;
    }
    audio.playQueue(topFive.map((s) => buildTrack(s)), 0, true);
  };
  // Storyboard rings: ALL user-chosen/followed channels + up to 15 top & trending channels,
  // ordered strictly by recency (newest post first), preferring photo-bearing stories per channel,
  // and keeping unseen rings ahead of seen rings (Telegram Stories pattern).
  const trendingSourceRings = useMemo(() => {
    const bySource = new Map<string, { story: Story; latestMs: number; bestScore: number }>();
    for (const s of stories) {
      const sid = s.articles[0]?.sourceId;
      if (!sid) continue;
      const pubMs = Date.parse(s.articles[0]?.publishedAt || '') || 0;
      const existing = bySource.get(sid);
      if (!existing) {
        bySource.set(sid, { story: s, latestMs: pubMs, bestScore: s.score });
        continue;
      }
      const latestMs = Math.max(existing.latestMs, pubMs);
      const bestScore = Math.max(existing.bestScore, s.score);
      const existingHasImg = Boolean(getStoryImageUrl(existing.story));
      const candidateHasImg = Boolean(getStoryImageUrl(s));
      const takeCandidate =
        (!existingHasImg && candidateHasImg) ||
        (existingHasImg === candidateHasImg && pubMs > existing.latestMs);
      bySource.set(sid, {
        story: takeCandidate ? s : existing.story,
        latestMs,
        bestScore,
      });
    }

    const followedSet = new Set(followedOutlets);
    const chosen: Array<{ story: Story; latestMs: number; bestScore: number }> = [];
    const others: Array<{ story: Story; latestMs: number; bestScore: number }> = [];

    for (const [sid, entry] of bySource.entries()) {
      if (followedSet.has(sid)) chosen.push(entry);
      else others.push(entry);
    }

    const byRecency = (
      a: { latestMs: number; bestScore: number },
      b: { latestMs: number; bestScore: number },
    ) => b.latestMs - a.latestMs || b.bestScore - a.bestScore;

    chosen.sort(byRecency);
    others.sort(byRecency);

    const chosenStories = chosen.map((e) => e.story);
    const trendingStories = others.slice(0, MAX_TRENDING_STORY_RINGS).map((e) => e.story);

    const splitRead = (list: Story[]) => [
      ...list.filter((s) => !readIds.has(s.id)),
      ...list.filter((s) => readIds.has(s.id)),
    ];

    const combined = [...splitRead(chosenStories), ...splitRead(trendingStories)];
    return combined.length > 0 ? combined : topFive;
  }, [followedOutlets, readIds, stories, topFive]);
  const lead = activeStories[0] ?? null;
  const rest = activeStories.slice(1);
  const readCount = topFive.filter((s) => readIds.has(s.id)).length;
  const nextDailyFive = useMemo(
    () => topFive.find((s) => !readIds.has(s.id)) ?? topFive[0] ?? null,
    [readIds, topFive],
  );
  const dualDate = useMemo(() => formatDualBriefingHeader(ui), [ui]);
  const greeting = useMemo(() => getTimeGreeting(ui), [ui]);
  const cleanName = firstName?.trim() || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Sticky Top App Bar */}
      <header className="zf-appbar zf-appbar--profile">
        <img
          src="/figma/zena-z-logo.png"
          alt="Zena Brief"
          width={28}
          height={28}
          style={{ display: 'block', flexShrink: 0, objectFit: 'contain' }}
        />
        <h1 className="zf-appbar-title" lang={ui}>
          {ui === 'am' ? 'ዜና ብሪፍ' : 'Zena Brief'}
        </h1>

        <div className="zf-lang-pill" role="group" aria-label="Language">
          <button
            type="button"
            className={`zf-lang-seg${ui === 'en' ? ' is-active' : ''}`}
            aria-pressed={ui === 'en'}
            onClick={() => {
              triggerHaptic('select');
              onChangeUi('en');
            }}
          >
            EN
          </button>
          <button
            type="button"
            className={`zf-lang-seg${ui === 'am' ? ' is-active' : ''}`}
            aria-pressed={ui === 'am'}
            onClick={() => {
              triggerHaptic('select');
              onChangeUi('am');
            }}
            style={{ fontFamily: 'var(--font-ethiopic), sans-serif', fontSize: 13.5 }}
          >
            አማ
          </button>
        </div>

        <button
          type="button"
          className="zf-tap-44"
          aria-label={ui === 'am' ? 'ዜና ይፈልጉ' : 'Search stories'}
          onClick={() => {
            triggerHaptic('light');
            onOpenSearch();
          }}
        >
          <IconSearch size={19} />
        </button>

        {onOpenPlans && (
          <ProfileBadgeButton
            ui={ui}
            firstName={cleanName}
            photoUrl={photoUrl}
            proPreview={proPreview}
            onClick={onOpenPlans}
          />
        )}
      </header>

      {/* Dedicated full greeting section above story rings (name always shown) */}
      <GreetingBar
        ui={ui}
        greeting={greeting}
        firstName={cleanName}
        ethDate={dualDate.eth}
        proPreview={proPreview}
        onListenTopFive={topFive.length > 0 ? handleListenTopFive : undefined}
        audioPlaying={audio.status === 'playing' && audio.queue.length > 1}
      />

      {/* Horizontal Top Trending News Sources Rings (1 top story per distinct publisher) */}
      {!loading && !hardError && trendingSourceRings.length > 0 && (
        <div className="zf-rings-row" role="list" aria-label={ui === 'am' ? 'ዋና የዜና ምንጮች' : 'Trending news sources'}>
          {trendingSourceRings.map((s) => {
            const isRead = readIds.has(s.id);
            const isOfficial =
              s.articles.some((a) => getOfficialClass(a.sourceId) === 'primary_regulator') ||
              (s.regulators?.length ?? 0) > 0;
            const tone = getTopicTone(s.topic, isOfficial);
            const st = getOutletStyle(s.articles[0].sourceId, s.articles[0].sourceName);
            return (
              <button
                key={`ring-${s.articles[0].sourceId}-${s.id}`}
                type="button"
                role="listitem"
                className={`zf-ring-item${isRead ? ' is-read' : ''}`}
                aria-label={`${st.shortLabel}: ${s.articles[0].title}`}
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(s);
                }}
              >
                <span className={`zf-ring-frame${isRead ? ' is-read' : ''}`}>
                  <span className="zf-ring-inner" style={{ background: tone.bg, display: 'block' }}>
                    <StoryImage
                      src={getStoryImageUrl(s)}
                      alt=""
                      style={{ objectPosition: 'center 25%' }}
                      fallback={
                        <span
                          className="zf-serif"
                          style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#ffffff',
                            fontSize: 16,
                            fontWeight: 700,
                          }}
                        >
                          {st.letter}
                        </span>
                      }
                    />
                  </span>
                  <span
                    className="zf-ring-badge"
                    aria-hidden="true"
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      backgroundColor: st.avatarUrl ? '#ffffff' : st.bg,
                      color: st.fg,
                      ...(isOfficial ? { boxShadow: '0 0 0 1.5px var(--gold)' } : {}),
                    }}
                  >
                    <OutletMark
                      sourceId={s.articles[0].sourceId}
                      sourceName={s.articles[0].sourceName}
                      size={18}
                    />
                  </span>
                </span>
                <span className="zf-ring-label" lang={ui}>
                  {getRingShortLabel(s, ui)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Briefing Date & 5-Segment Progress */}
      <div className="zf-briefing-header is-compact">
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          <div className="zf-briefing-sub" style={{ marginTop: 0 }}>
            <span suppressHydrationWarning>{dualDate.greg}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className="zf-live-inline-btn"
              onClick={() => {
                triggerHaptic('light');
                onOpenHealth();
              }}
              aria-label={ui === 'am' ? 'የምንጮች ሁኔታ' : 'Source health'}
            >
              <span className="zf-live-dot" aria-hidden="true" />
              <span>
                {feed
                  ? ui === 'am'
                    ? `${feed.health.live} ምንጮች ቀጥታ`
                    : `${feed.health.live} sources live`
                  : ui === 'am'
                    ? 'በመጫን ላይ'
                    : 'Connecting…'}
              </span>
            </button>
            {translating && (
              <span className="zf-translate-status">
                {ui === 'am' ? 'በመተርጎም ላይ…' : 'Translating…'}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          className="zf-progress-btn"
          onClick={() => {
            triggerHaptic('light');
            if (nextDailyFive) {
              onOpenStory(nextDailyFive);
            } else {
              onOpenDailyFive();
            }
          }}
          aria-label={
            readCount >= 5
              ? ui === 'am'
                ? 'የዕለቱ አምስት ዜናዎችን እንደገና ክፈት'
                : 'Replay your daily five'
              : ui === 'am'
                ? 'ወደ ቀጣዩ የዕለቱ ዜና ሂድ'
                : 'Go to next daily five story'
          }
        >
          <span className="zf-progress-bars" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((idx) => {
              const s = topFive[idx];
              const isRead = s ? readIds.has(s.id) : false;
              return <span key={idx} className={`zf-progress-seg${isRead ? ' is-read' : ''}`} />;
            })}
          </span>
          <span className="zf-progress-label" lang={ui}>
            {readCount === 0
              ? ui === 'am'
                ? `ጀምር · 0/5`
                : `Start · 0/5`
              : readCount >= 5
                ? ui === 'am'
                  ? `እንደገና · 5/5`
                  : `Replay · 5/5`
                : ui === 'am'
                  ? `ቀጣይ · ${readCount}/5`
                  : `Next · ${readCount}/5`}
            <IconArrowRight size={13.5} />
          </span>
        </button>
      </div>

      {/* Honest Regulator Mute/Pause Warning Banner */}
      {!loading && !hardError && regulatorWarnings && regulatorWarnings.length > 0 && (
        <div className="zf-reg-warn-banner" role="alert">
          <IconShield size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {regulatorWarnings.map((w) => (
              <span key={`${w.sourceId}-${w.regulator}`} lang={ui}>
                {ui === 'am' ? w.messageAm : w.messageEn}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Regulatory Watchlist Filter Bar */}
      {!loading && !hardError && stories.length > 0 && (
        <div
          className="zf-reg-strip"
          role="tablist"
          aria-label={ui === 'am' ? 'የቁጥጥር ክትትል ማጣሪያ' : 'Regulatory watchlist filter'}
          style={{ paddingTop: 2, paddingBottom: 10 }}
        >
          {WATCHLIST_OPTIONS.map((opt) => {
            const active = watchlist === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`zf-reg-pill${active ? ' is-active' : ''}`}
                style={{ paddingLeft: 12, paddingRight: 12 }}
                onClick={() => {
                  triggerHaptic('select');
                  setWatchlist(opt.id);
                }}
              >
                <span lang={ui}>{ui === 'am' ? opt.am : opt.en}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Empty Watchlist State with direct Ask AI shortcut */}
      {!loading && !hardError && watchlist !== 'all' && activeStories.length === 0 && (
        <div className="zf-watchlist-empty" role="status">
          <h3 className="zf-serif" style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
            {ui === 'am'
              ? `ለ${activeWatchOpt.am} አዲስ ዜና የለም`
              : `No live ${activeWatchOpt.en} stories right now`}
          </h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--body)', lineHeight: '20px' }} lang={ui}>
            {ui === 'am'
              ? 'ባለፉት 7 ቀናት ውስጥ የወጡ ተዛማጅ ዘገባዎችን Ask Zena ይጠይቁ።'
              : 'Ask Zena to check our full 7-day archive for any related briefings.'}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            {onAskAbout && (
              <button
                type="button"
                className="zf-dark-btn"
                onClick={() => {
                  triggerHaptic('light');
                  onAskAbout(ui === 'am' ? activeWatchOpt.askAm : activeWatchOpt.askEn);
                }}
              >
                <span>
                  {ui === 'am'
                    ? `ስለ ${activeWatchOpt.am} AI ይጠይቁ →`
                    : `Ask AI about ${activeWatchOpt.en} →`}
                </span>
              </button>
            )}
            <button
              type="button"
              className="zf-copy-brief-btn"
              style={{ minHeight: 38, padding: '0 14px' }}
              onClick={() => {
                triggerHaptic('select');
                setWatchlist('all');
              }}
            >
              {ui === 'am' ? 'ሁሉንም አሳይ' : 'Show all'}
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="zf-skeleton-card" style={{ aspectRatio: '16 / 9.4', width: '100%' }} />
          <div className="zf-skeleton-card" style={{ height: 28, width: '94%', borderRadius: 10 }} />
          <div className="zf-skeleton-card" style={{ height: 24, width: '76%', borderRadius: 10 }} />
          <div className="zf-skeleton-card" style={{ height: 104 }} />
          <div className="zf-skeleton-card" style={{ height: 104 }} />
        </div>
      )}

      {/* Hard Error State */}
      {!loading && hardError && (
        <div className="zf-edition-end" style={{ marginTop: 8 }}>
          <h3 className="zf-serif" style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
            {ui === 'am' ? 'ዜናውን ማግኘት አልተቻለም' : 'Could not reach the news desk'}
          </h3>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--body)', lineHeight: '21px' }} lang={ui}>
            {ui === 'am'
              ? 'ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።'
              : 'Check your connection and retry to pull the latest Ethiopian feeds.'}
          </p>
          <button type="button" className="zf-primary-btn" style={{ marginTop: 8 }} onClick={onRetry}>
            {ui === 'am' ? 'እንደገና ሞክር' : 'Retry'}
          </button>
        </div>
      )}

      {/* Lead Story — Clean Uncovered Rounded Photo + Content Below (Figma v2) */}
      {!loading && !hardError && lead && (() => {
        const leadArt = lead.articles[0];
        const headline = resolveHeadline
          ? resolveHeadline(lead)
          : { ...getStoryHeadline(lead, ui), translated: false };
        const parts = headline.lang === 'en' ? splitHeadlineHighlight(headline.text) : null;
        const outletCount = getStoryOutletCount(lead);
        const isOfficial = lead.articles.some((a) => getOfficialClass(a.sourceId) === 'primary_regulator');
        const tone = getTopicTone(lead.topic, isOfficial);
        const st = getOutletStyle(leadArt.sourceId, leadArt.sourceName);
        const isSaved = savedIds.has(lead.id);
        const resolvedSum = resolveSummary ? resolveSummary(lead) : null;
        const summaryEn =
          ui === 'en' && resolvedSum?.text
            ? resolvedSum.text
            : lead.summary?.en || (leadArt?.lang === 'en' ? leadArt.snippet : '');
        const summaryAm =
          ui === 'am' && resolvedSum?.text
            ? resolvedSum.text
            : lead.summary?.am || (leadArt?.lang === 'am' ? leadArt.snippet : '');
        const extraReports = lead.articles.slice(1);
        const leadImg = getStoryImageUrl(lead);

        return (
          <>
            <article className="zf-lead-v2 zf-stagger">
              <button
                type="button"
                className="zf-lead-photo-box"
                style={{ background: tone.bg }}
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(lead);
                }}
              >
                <StoryImage
                  src={leadImg}
                  alt=""
                  priority
                  style={{ position: 'absolute', inset: 0, objectPosition: 'center 25%' }}
                  fallback={
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        padding: 20,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-end',
                        alignItems: 'flex-start',
                        color: 'rgba(255,255,255,0.9)',
                      }}
                    >
                      <span className="zf-serif" style={{ fontSize: 48, fontWeight: 700, lineHeight: 1 }}>
                        {st.letter}
                      </span>
                    </div>
                  }
                />
                <span className="zf-desk-pill-float">
                  <span className="zf-desk-dot" aria-hidden="true" />
                  <span>{getTopicLabel(lead.topic, ui)}</span>
                </span>
              </button>

              <button
                type="button"
                className="zf-btn-reset"
                style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 7 }}
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStory(lead);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <OutletMark sourceId={leadArt.sourceId} sourceName={leadArt.sourceName} size={20} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                    {getDisplaySourceName(leadArt, ui)}
                  </span>
                  {isOfficial && (
                    <span className="zf-official-chip">
                      {ui === 'am' ? 'ይፋዊ' : 'Official'}
                    </span>
                  )}
                  <span style={{ fontSize: 12.5, color: 'var(--mute)' }} suppressHydrationWarning>
                    · {relativeTime(leadArt.publishedAt, ui)}
                  </span>
                  {headline.translated && (
                    <span className="zf-translated-pill">
                      {ui === 'am' ? 'ተተርጉሟል' : 'Translated'}
                    </span>
                  )}
                </div>

                <h3
                  className={`zf-lead-v2-headline${headline.lang === 'am' ? ' zf-headline-am' : ''}`}
                  lang={headline.lang}
                  style={headline.lang === 'am' ? { fontSize: 21 } : undefined}
                >
                  {parts && parts.highlight ? (
                    <>
                      {parts.before}
                      <em>{parts.highlight}</em>
                      {parts.after}
                    </>
                  ) : (
                    headline.text
                  )}
                </h3>
              </button>

              <div className="zf-lead-v2-actions">
                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    minHeight: 40,
                    paddingRight: 4,
                    color: 'var(--ink)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenStory(lead);
                  }}
                >
                  <OutletStack articles={lead.articles} size={20} borderColor="var(--paper)" />
                  <span>
                    {ui === 'am'
                      ? `${outletCount} ${outletCount === 1 ? 'ምንጭ' : 'ምንጮች'}`
                      : `${outletCount} ${outletCount === 1 ? 'source' : 'sources'}`}
                  </span>
                  <IconArrowRight size={13} style={{ color: 'var(--signal)' }} />
                </button>

                <button
                  type="button"
                  className="zf-btn-reset"
                  aria-expanded={aiBriefOpen}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    minHeight: 40,
                    padding: '0 6px',
                    color: 'var(--link)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    marginRight: 'auto',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                  onClick={() => {
                    triggerHaptic('select');
                    setAiBriefOpen((v) => {
                      const next = !v;
                      if (next) onExpandBrief?.(lead);
                      return next;
                    });
                  }}
                >
                  <IconSparkle size={13} />
                  <span>{ui === 'am' ? 'ማጠቃለያ' : 'AI brief'}</span>
                  <IconChevronDown
                    size={12.5}
                    style={{
                      transform: aiBriefOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s ease',
                    }}
                  />
                </button>

                {rankMetaById.has(lead.id) && (
                  <button
                    type="button"
                    className={`zf-why-btn${whyOpenId === lead.id ? ' is-open' : ''}`}
                    aria-expanded={whyOpenId === lead.id}
                    onClick={() => {
                      triggerHaptic('select');
                      setWhyOpenId((prev) => (prev === lead.id ? null : lead.id));
                    }}
                  >
                    <span>{ui === 'am' ? 'ለምን?' : 'Why?'}</span>
                  </button>
                )}

                <button
                  type="button"
                  className={`zf-tap-44${audio.isPlayingTrack(`story:${lead.id}`) ? ' is-audio-active' : ''}`}
                  aria-label={
                    audio.isPlayingTrack(`story:${lead.id}`)
                      ? ui === 'am'
                        ? 'ንባቡን አቁም'
                        : 'Pause story audio'
                      : ui === 'am'
                        ? 'ማጠቃለያውን ያዳምጡ'
                        : 'Listen to story summary'
                  }
                  aria-pressed={audio.isPlayingTrack(`story:${lead.id}`)}
                  style={{
                    color: audio.isPlayingTrack(`story:${lead.id}`) ? 'var(--signal)' : 'var(--ink)',
                  }}
                  onClick={() => {
                    if (!audio.isPlayingTrack(`story:${lead.id}`)) onAudioSignal?.(lead);
                    audio.playSingle(buildTrack(lead), false);
                  }}
                >
                  {audio.isPlayingTrack(`story:${lead.id}`) ? (
                    <span className="zf-wave is-live is-compact" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    <IconVolume size={17} />
                  )}
                </button>

                <button
                  type="button"
                  className={`zf-tap-44${isSaved ? ' zf-pop' : ''}`}
                  key={`lead-bm-${isSaved}`}
                  aria-label={isSaved ? 'Remove bookmark' : 'Bookmark story'}
                  aria-pressed={isSaved}
                  style={{ color: isSaved ? 'var(--signal)' : 'var(--ink)' }}
                  onClick={() => {
                    triggerHaptic('medium');
                    onToggleSave(lead.id);
                  }}
                >
                  <IconBookmark size={17} filled={isSaved} />
                </button>

                <button
                  type="button"
                  className="zf-tap-44"
                  aria-label="Share on Telegram"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenShare(lead);
                  }}
                >
                  <IconShare size={16.5} />
                </button>
              </div>

              {/* Smooth inline expandable AI brief */}
              {whyOpenId === lead.id && (() => {
                const meta = rankMetaById.get(lead.id);
                if (!meta) return null;
                return (
                  <div className="zf-why-box" role="note">
                    <span lang={ui}>{ui === 'am' ? meta.reasons.am : meta.reasons.en}</span>
                    <span className="zf-why-badge">{getBucketLabel(meta.bucket)}</span>
                  </div>
                );
              })()}
              {aiBriefOpen && (
                <div className="zf-ai-brief-inline">
                  {ui === 'am' ? (
                    <>
                      {summaryAm && (
                        <p className="zf-ethiopic" style={{ margin: 0, fontSize: 14, lineHeight: '23px', color: 'var(--ink)' }} lang="am">
                          {summaryAm}
                        </p>
                      )}
                      {summaryEn && (
                        <p style={{ margin: 0, fontSize: 13, lineHeight: '19px', color: 'var(--body)' }} lang="en">
                          {summaryEn}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      {summaryEn && (
                        <p style={{ margin: 0, fontSize: 14, lineHeight: '21px', color: 'var(--ink)' }} lang="en">
                          {summaryEn}
                        </p>
                      )}
                      {summaryAm && (
                        <p className="zf-ethiopic" style={{ margin: 0, fontSize: 13.5, lineHeight: '22px', color: 'var(--body)' }} lang="am">
                          {summaryAm}
                        </p>
                      )}
                    </>
                  )}
                  {extraReports.length > 0 && (
                    <div style={{ marginTop: 4, borderTop: '1px solid var(--selected)', paddingTop: 4 }}>
                      {extraReports.slice(0, 3).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className="zf-related-row"
                          style={{ borderColor: 'var(--selected)', minHeight: 40, padding: '6px 0' }}
                          onClick={() => onOpenStory(lead)}
                        >
                          <OutletMark sourceId={a.sourceId} sourceName={a.sourceName} size={18} />
                          <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {getDisplaySourceName(a, ui)}
                          </span>
                          <span style={{ fontSize: 11.5, color: 'var(--mute)' }}>
                            {formatShortDate(a.publishedAt, ui)}
                          </span>
                          <IconChevronRight size={14} style={{ color: 'var(--mute)' }} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>

            {/* Stories 02 — 05 (clean v2 rows matching 01-for-you.png) */}
            {rest.map((story, idx) => {
              const art = story.articles[0];
              const hl = resolveHeadline
                ? resolveHeadline(story)
                : { ...getStoryHeadline(story, ui), translated: false };
              const outletCountRow = getStoryOutletCount(story);
              const fig = extractRealFigure(story);
              const isSavedRow = savedIds.has(story.id);
              const toneRow = getTopicTone(
                story.topic,
                story.articles.some((a) => getOfficialClass(a.sourceId) === 'primary_regulator'),
              );
              const stRow = getOutletStyle(art.sourceId, art.sourceName);
              const rowImg = getStoryImageUrl(story);

              return (
                <article
                  key={story.id}
                  className="zf-row-v2 zf-stagger"
                  style={{ animationDelay: `${60 + idx * 45}ms` }}
                >
                  <div className="zf-row-v2-inner">
                    <button
                      type="button"
                      className="zf-row-v2-top"
                      onClick={() => {
                        triggerHaptic('light');
                        onOpenStory(story);
                      }}
                    >
                      <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <OutletMark sourceId={art.sourceId} sourceName={art.sourceName} size={20} />
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                            {getDisplaySourceName(art, ui)}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--mute)' }} suppressHydrationWarning>
                            · {relativeTime(art.publishedAt, ui)}
                          </span>
                          {hl.translated && (
                            <span className="zf-translated-pill">
                              {ui === 'am' ? 'ተተርጉሟል' : 'Translated'}
                            </span>
                          )}
                        </div>
                        <h4
                          className={`zf-row-v2-title${hl.lang === 'am' ? ' zf-headline-am' : ''}`}
                          lang={hl.lang}
                          style={hl.lang === 'am' ? { fontSize: 16.5 } : undefined}
                        >
                          {hl.text}
                        </h4>
                      </div>

                      <div className="zf-row-thumb" style={{ background: toneRow.bg }} aria-hidden="true">
                        <StoryImage
                          src={rowImg}
                          alt=""
                          style={{ objectPosition: 'center 25%' }}
                          fallback={
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                padding: 10,
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                color: '#ffffff',
                              }}
                            >
                              <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.6px', opacity: 0.78 }}>
                                {story.regulators?.[0] || getTopicLabel(story.topic, 'en').slice(0, 8)}
                              </span>
                              <span className="zf-serif" style={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}>
                                {stRow.letter}
                              </span>
                            </div>
                          }
                        />
                      </div>
                    </button>

                    <div className="zf-row-v2-actions">
                      <button
                        type="button"
                        className="zf-meta-chip"
                        onClick={() => {
                          triggerHaptic('light');
                          onOpenStory(story);
                        }}
                      >
                        <IconLayers size={13} />
                        <span>
                          {ui === 'am'
                            ? `${outletCountRow} ${outletCountRow === 1 ? 'ምንጭ' : 'ምንጮች'}`
                            : `${outletCountRow} ${outletCountRow === 1 ? 'source' : 'sources'}`}
                        </span>
                      </button>

                      {fig ? (
                        <>
                          <span className="zf-meta-sep" aria-hidden="true" />
                          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--link)' }}>
                            {fig.value} {fig.label}
                          </span>
                        </>
                      ) : story.topic && story.topic !== 'other' ? (
                        <>
                          <span className="zf-meta-sep" aria-hidden="true" />
                          <span className="zf-topic-match">
                            <IconCheck size={11} />
                            <span>
                              {story.topic === 'markets'
                                ? ui === 'am'
                                  ? 'ገበያ'
                                  : 'Markets'
                                : story.topic === 'business'
                                  ? ui === 'am'
                                    ? 'ቢዝነስ'
                                    : 'Banking'
                                  : story.topic === 'politics'
                                    ? ui === 'am'
                                      ? 'ፖለቲካ'
                                      : 'Policy'
                                    : ui === 'am'
                                      ? 'ማህበረሰብ'
                                      : 'Society'}
                            </span>
                          </span>
                        </>
                      ) : null}

                      <span style={{ flex: '1 1 auto' }} />

                      {rankMetaById.has(story.id) && (
                        <button
                          type="button"
                          className={`zf-why-btn${whyOpenId === story.id ? ' is-open' : ''}`}
                          aria-expanded={whyOpenId === story.id}
                          onClick={() => {
                            triggerHaptic('select');
                            setWhyOpenId((prev) => (prev === story.id ? null : story.id));
                          }}
                        >
                          <span>{ui === 'am' ? 'ለምን?' : 'Why?'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className={`zf-tap-44${audio.isPlayingTrack(`story:${story.id}`) ? ' is-audio-active' : ''}`}
                        aria-label={
                          audio.isPlayingTrack(`story:${story.id}`)
                            ? ui === 'am'
                              ? 'ንባቡን አቁም'
                              : 'Pause story audio'
                            : ui === 'am'
                              ? 'ማጠቃለያውን ያዳምጡ'
                              : 'Listen to story summary'
                        }
                        aria-pressed={audio.isPlayingTrack(`story:${story.id}`)}
                        style={{
                          color: audio.isPlayingTrack(`story:${story.id}`) ? 'var(--signal)' : 'var(--ink)',
                        }}
                        onClick={() => {
                          if (!audio.isPlayingTrack(`story:${story.id}`)) onAudioSignal?.(story);
                          audio.playSingle(buildTrack(story), false);
                        }}
                      >
                        {audio.isPlayingTrack(`story:${story.id}`) ? (
                          <span className="zf-wave is-live is-compact" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </span>
                        ) : (
                          <IconVolume size={16.5} />
                        )}
                      </button>

                      <button
                        type="button"
                        className={`zf-tap-44${isSavedRow ? ' zf-pop' : ''}`}
                        key={`bm-${story.id}-${isSavedRow}`}
                        aria-label={isSavedRow ? 'Remove bookmark' : 'Bookmark story'}
                        aria-pressed={isSavedRow}
                        style={{ color: isSavedRow ? 'var(--signal)' : 'var(--ink)' }}
                        onClick={() => {
                          triggerHaptic('medium');
                          onToggleSave(story.id);
                        }}
                      >
                        <IconBookmark size={17} filled={isSavedRow} />
                      </button>

                      <button
                        type="button"
                        className="zf-tap-44"
                        aria-label="Share on Telegram"
                        onClick={() => {
                          triggerHaptic('light');
                          onOpenShare(story);
                        }}
                      >
                        <IconShare size={16} />
                      </button>
                    </div>

                    {whyOpenId === story.id && (() => {
                      const meta = rankMetaById.get(story.id);
                      if (!meta) return null;
                      return (
                        <div className="zf-why-box" role="note">
                          <span lang={ui}>{ui === 'am' ? meta.reasons.am : meta.reasons.en}</span>
                          <span className="zf-why-badge">{getBucketLabel(meta.bucket)}</span>
                        </div>
                      );
                    })()}
                  </div>
                </article>
              );
            })}

            {/* Clean Edition Footer */}
            <div className="zf-edition-end">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                    {ui === 'am' ? 'ሁሉንም የዛሬ ዜናዎች ይመልከቱ' : 'That’s your top five'}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--mute)', marginTop: 2 }}>
                    {feed
                      ? ui === 'am'
                        ? `${feed.articles.length} ዘገባዎች ወደ ${feed.stories.length} ታሪኮች ተሰባስበዋል`
                        : `${feed.articles.length} reports deduplicated into ${feed.stories.length} stories`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '9px 14px',
                    borderRadius: 99,
                    backgroundColor: 'var(--soft)',
                    color: 'var(--ink)',
                    fontSize: 12.5,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  }}
                  onClick={() => {
                    triggerHaptic('light');
                    onGoHeadlines(false);
                  }}
                >
                  <span>{ui === 'am' ? 'ሁሉም' : 'Headlines'}</span>
                  <IconArrowRight size={14} />
                </button>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}
