'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AskNewsView, FREE_ASK_LIMIT } from '@/components/AskNewsView';
import { BottomNav, type AppTab } from '@/components/BottomNav';
import { EmptyState } from '@/components/EmptyState';
import { FilterRail } from '@/components/FilterRail';
import { Header } from '@/components/Header';
import { IconCheckCircle } from '@/components/Icons';
import { Masthead } from '@/components/Masthead';
import { ProPreviewView } from '@/components/ProPreviewView';
import { SimulatedCheckoutSheet } from '@/components/SimulatedCheckoutSheet';
import { SkeletonFeed } from '@/components/SkeletonFeed';
import { SourceHealthSheet } from '@/components/SourceHealthSheet';
import { StoryCard } from '@/components/StoryCard';
import { todayKey } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import {
  defaultPrefs, hydratePrefsFromCloud, loadPrefs, savePrefs,
  type ProProvider, type StoredPrefs,
} from '@/lib/prefs';
import type { FeedResponse, Lang, Regulator } from '@/lib/sources';
import { filterStories, type FeedMode } from '@/lib/story-helpers';
import { initTelegram, setBackButton, subscribeThemeChange } from '@/lib/telegram';

export default function Home() {
  const [userId, setUserId] = useState('anon');
  const [firstName, setFirstName] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<StoredPrefs>(() => defaultPrefs());
  const [tab, setTab] = useState<AppTab>('briefing');
  const [mode, setMode] = useState<FeedMode>('top5');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hardError, setHardError] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [checkoutProvider, setCheckoutProvider] = useState<ProProvider | null>(null);
  const [seededQuestion, setSeededQuestion] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const feedRef = useRef<FeedResponse | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  feedRef.current = feed;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const updatePrefs = useCallback((updater: (prev: StoredPrefs) => StoredPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePrefs(userId, next);
      return next;
    });
  }, [userId]);

  const loadFeed = useCallback(async (isRefresh = false) => {
    if (isRefresh && feedRef.current) setRefreshing(true);
    else setLoading(true);
    setHardError(false);
    setRefreshFailed(false);
    try {
      const res = await fetch(isRefresh ? '/api/feed?refresh=1' : '/api/feed', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeed((await res.json()) as FeedResponse);
    } catch {
      if (isRefresh && feedRef.current) setRefreshFailed(true);
      else setHardError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const info = initTelegram();
    setUserId(info.userId);
    setFirstName(info.firstName);
    setPrefs(loadPrefs(info.userId));
    const unsubscribeTheme = subscribeThemeChange(() => {});
    let active = true;
    void hydratePrefsFromCloud(info.userId).then((merged) => {
      if (active && merged) setPrefs(merged);
    });
    void loadFeed(false);
    return () => {
      active = false;
      unsubscribeTheme();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [loadFeed]);

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = prefs.ui;
  }, [prefs.ui]);

  useEffect(() => {
    if (checkoutProvider !== null) return setBackButton(true, () => setCheckoutProvider(null));
    if (healthOpen) return setBackButton(true, () => setHealthOpen(false));
    if (searchOpen && tab === 'briefing') {
      return setBackButton(true, () => {
        setQuery('');
        setSearchOpen(false);
      });
    }
    if (tab !== 'briefing') return setBackButton(true, () => setTab('briefing'));
    return setBackButton(false, () => {});
  }, [checkoutProvider, healthOpen, searchOpen, tab]);

  const savedSet = useMemo(() => new Set(prefs.savedIds), [prefs.savedIds]);
  const visibleStories = useMemo(
    () => (feed ? filterStories(feed.stories, prefs.langFilter, prefs.topic, query, mode, savedSet) : []),
    [feed, mode, prefs.langFilter, prefs.topic, query, savedSet],
  );
  const today = todayKey();
  const remainingAsks = Math.max(0, FREE_ASK_LIMIT - (prefs.askDate === today ? prefs.askCount : 0));
  const t = getCopy(prefs.ui);

  const toggleSave = useCallback((storyId: string) => {
    updatePrefs((prev) => ({
      ...prev,
      savedIds: prev.savedIds.includes(storyId)
        ? prev.savedIds.filter((id) => id !== storyId)
        : [storyId, ...prev.savedIds].slice(0, 120),
    }));
  }, [updatePrefs]);

  const toggleRegulator = useCallback((reg: Regulator) => {
    updatePrefs((prev) => {
      const curr = prev.followedRegulators ?? [];
      return {
        ...prev,
        followedRegulators: curr.includes(reg) ? curr.filter((r) => r !== reg) : [...curr, reg],
      };
    });
  }, [updatePrefs]);

  const handleAskSeed = useCallback((prompt: string) => {
    setSeededQuestion(prompt);
    setTab('ask');
  }, []);

  const handleAskSucceeded = useCallback(() => {
    updatePrefs((prev) => {
      const key = todayKey();
      return { ...prev, askDate: key, askCount: (prev.askDate === key ? prev.askCount : 0) + 1 };
    });
  }, [updatePrefs]);

  const resetFilters = useCallback(() => {
    setQuery('');
    setSearchOpen(false);
    updatePrefs((prev) => ({ ...prev, topic: 'all', langFilter: 'all' }));
  }, [updatePrefs]);

  const emptyKind = hardError
    ? 'error'
    : mode === 'saved' && prefs.savedIds.length === 0
      ? 'saved'
      : query.trim()
        ? 'search'
        : 'filter';

  return (
    <div className="zb-shell" lang={prefs.ui}>
      <Header
        ui={prefs.ui}
        onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
        liveCount={feed?.health.live ?? 0}
        totalCount={feed?.health.total ?? 0}
        refreshing={refreshing}
        onOpenHealth={() => setHealthOpen(true)}
        onBrandClick={() => {
          setTab('briefing');
          setMode('top5');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main className="zb-main">
        {tab === 'briefing' && (
          <>
            <Masthead
              ui={prefs.ui}
              firstName={firstName}
              fetchedAt={feed?.fetchedAt}
              stale={feed?.stale}
              refreshFailed={refreshFailed}
              refreshing={refreshing}
              onRefresh={() => void loadFeed(true)}
            />
            <FilterRail
              ui={prefs.ui}
              mode={mode}
              onChangeMode={setMode}
              totalCount={feed?.stories.length ?? 0}
              savedCount={prefs.savedIds.length}
              topicFilter={prefs.topic}
              onChangeTopic={(topic) => updatePrefs((prev) => ({ ...prev, topic }))}
              langFilter={prefs.langFilter}
              onChangeLangFilter={(langFilter) => updatePrefs((prev) => ({ ...prev, langFilter }))}
              searchOpen={searchOpen}
              onToggleSearch={setSearchOpen}
              query={query}
              onChangeQuery={setQuery}
            />
            {loading ? (
              <SkeletonFeed />
            ) : hardError || visibleStories.length === 0 ? (
              <EmptyState
                kind={emptyKind}
                ui={prefs.ui}
                query={query}
                onRetry={() => void loadFeed(false)}
                onResetFilters={resetFilters}
                onAskQuery={handleAskSeed}
                onBrowseTop5={() => setMode('top5')}
              />
            ) : (
              <div className="zb-feed">
                {visibleStories.map((story, idx) => (
                  <StoryCard
                    key={story.id}
                    story={story}
                    rank={idx + 1}
                    ui={prefs.ui}
                    variant={idx === 0 && mode !== 'saved' ? 'hero' : 'regular'}
                    saved={savedSet.has(story.id)}
                    followedRegulators={prefs.followedRegulators}
                    onToggleSave={toggleSave}
                    onAskAbout={handleAskSeed}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'ask' && (
          <AskNewsView
            ui={prefs.ui}
            proPreview={prefs.proPreview}
            remainingAsks={remainingAsks}
            seededQuestion={seededQuestion}
            onConsumeSeed={() => setSeededQuestion(null)}
            onAskSucceeded={handleAskSucceeded}
            onOpenPro={() => setTab('pro')}
          />
        )}

        {tab === 'pro' && (
          <ProPreviewView
            ui={prefs.ui}
            proPreview={prefs.proPreview}
            proProvider={prefs.proProvider}
            followedRegulators={prefs.followedRegulators ?? []}
            onToggleRegulator={toggleRegulator}
            onOpenCheckout={setCheckoutProvider}
            onDeactivate={() => {
              updatePrefs((prev) => ({ ...prev, proPreview: false, proProvider: undefined }));
              showToast(prefs.ui === 'am' ? 'ወደ ነጻ እቅድ ተመልሰዋል' : 'Switched back to Free plan');
            }}
          />
        )}
      </main>

      <BottomNav ui={prefs.ui} activeTab={tab} proActive={prefs.proPreview} onSelectTab={setTab} />
      <SourceHealthSheet
        open={healthOpen}
        ui={prefs.ui}
        feed={feed}
        refreshing={refreshing}
        onRefresh={() => void loadFeed(true)}
        onClose={() => setHealthOpen(false)}
      />
      <SimulatedCheckoutSheet
        open={checkoutProvider !== null}
        ui={prefs.ui}
        initialProvider={checkoutProvider ?? 'telebirr'}
        onConfirm={(provider) => {
          updatePrefs((prev) => ({ ...prev, proPreview: true, proProvider: provider }));
          setCheckoutProvider(null);
          showToast(t.pro.activatedToast);
        }}
        onClose={() => setCheckoutProvider(null)}
      />
      {toast && (
        <div className="zb-toast" role="status" aria-live="polite">
          <IconCheckCircle size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
