'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconCheckCircle } from '@/components/Icons';
import { SimulatedCheckoutSheet } from '@/components/SimulatedCheckoutSheet';
import { AskNewsFigmaView, FREE_ASK_LIMIT } from '@/components/figma/AskNewsFigmaView';
import { BottomDock, type FigmaTab } from '@/components/figma/BottomDock';
import { FollowingView } from '@/components/figma/FollowingView';
import { ForYouView } from '@/components/figma/ForYouView';
import { FullCoverageView } from '@/components/figma/FullCoverageView';
import { HeadlinesView } from '@/components/figma/HeadlinesView';
import {
  DailyFiveSheet,
  HowZenaWorksSheet,
  SavedStoriesSheet,
  SearchSheet,
  SharePreviewSheet,
  SourceHealthSheet,
} from '@/components/figma/Sheets';
import { todayKey } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import {
  defaultPrefs,
  hydratePrefsFromCloud,
  loadPrefs,
  savePrefs,
  type ProProvider,
  type StoredPrefs,
} from '@/lib/prefs';
import type { FeedResponse, Lang, Story } from '@/lib/sources';
import {
  applyTelegramChrome,
  initTelegram,
  resolveColorScheme,
  setBackButton,
  subscribeThemeChange,
} from '@/lib/telegram';

export default function Home() {
  const [userId, setUserId] = useState('anon');
  const [firstName, setFirstName] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<StoredPrefs>(() => defaultPrefs());
  const [darkTheme, setDarkTheme] = useState(false);

  const [tab, setTab] = useState<FigmaTab>('for-you');
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hardError, setHardError] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [dailyFiveOpen, setDailyFiveOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<Story | null>(null);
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

  const updatePrefs = useCallback(
    (updater: (prev: StoredPrefs) => StoredPrefs) => {
      setPrefs((prev) => {
        const next = updater(prev);
        savePrefs(userId, next);
        return next;
      });
    },
    [userId],
  );

  const loadFeed = useCallback(async (isRefresh = false) => {
    if (isRefresh && feedRef.current) setRefreshing(true);
    else setLoading(true);
    setHardError(false);
    try {
      const res = await fetch(isRefresh ? '/api/feed?refresh=1' : '/api/feed', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeed((await res.json()) as FeedResponse);
    } catch {
      if (!isRefresh || !feedRef.current) setHardError(true);
      else showToast('Could not refresh — showing cached brief');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    const info = initTelegram();
    setUserId(info.userId);
    setFirstName(info.firstName);
    const loaded = loadPrefs(info.userId);
    setPrefs(loaded);

    const initialScheme = loaded.themeOverride ?? resolveColorScheme();
    applyTelegramChrome(initialScheme);
    setDarkTheme(initialScheme === 'dark');

    const unsubscribeTheme = subscribeThemeChange((scheme) => {
      setPrefs((curr) => {
        if (curr.themeOverride) return curr;
        setDarkTheme(scheme === 'dark');
        return curr;
      });
    });

    let active = true;
    void hydratePrefsFromCloud(info.userId).then((merged) => {
      if (active && merged) {
        setPrefs(merged);
        if (merged.themeOverride) {
          applyTelegramChrome(merged.themeOverride);
          setDarkTheme(merged.themeOverride === 'dark');
        }
      }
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

  // Telegram native BackButton sync
  useEffect(() => {
    if (checkoutProvider !== null) return setBackButton(true, () => setCheckoutProvider(null));
    if (shareTarget !== null) return setBackButton(true, () => setShareTarget(null));
    if (guideOpen) return setBackButton(true, () => setGuideOpen(false));
    if (dailyFiveOpen) return setBackButton(true, () => setDailyFiveOpen(false));
    if (savedOpen) return setBackButton(true, () => setSavedOpen(false));
    if (healthOpen) return setBackButton(true, () => setHealthOpen(false));
    if (searchOpen) return setBackButton(true, () => setSearchOpen(false));
    if (selectedStory) return setBackButton(true, () => setSelectedStory(null));
    if (tab !== 'for-you') return setBackButton(true, () => setTab('for-you'));
    return setBackButton(false, () => {});
  }, [
    checkoutProvider,
    dailyFiveOpen,
    guideOpen,
    healthOpen,
    savedOpen,
    searchOpen,
    selectedStory,
    shareTarget,
    tab,
  ]);

  const savedSet = useMemo(() => new Set(prefs.savedIds), [prefs.savedIds]);
  const readSet = useMemo(() => new Set(prefs.readIds ?? []), [prefs.readIds]);
  const topFive = useMemo(() => feed?.stories.slice(0, 5) ?? [], [feed?.stories]);
  const savedStories = useMemo(
    () => (feed ? feed.stories.filter((s) => savedSet.has(s.id)) : []),
    [feed, savedSet],
  );
  const today = todayKey();
  const remainingAsks = Math.max(0, FREE_ASK_LIMIT - (prefs.askDate === today ? prefs.askCount : 0));
  const t = getCopy(prefs.ui);

  const openStory = useCallback(
    (story: Story) => {
      setSelectedStory(story);
      updatePrefs((prev) => {
        const curr = prev.readIds ?? [];
        if (curr.includes(story.id)) return prev;
        return { ...prev, readIds: [story.id, ...curr].slice(0, 40) };
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [updatePrefs],
  );

  const toggleSave = useCallback(
    (storyId: string) => {
      updatePrefs((prev) => {
        const exists = prev.savedIds.includes(storyId);
        showToast(
          exists
            ? prefs.ui === 'am'
              ? 'ከተቀመጡ ተወግዷል'
              : 'Removed from saved'
            : prefs.ui === 'am'
              ? 'በማህደር ተቀምጧል'
              : 'Saved to library',
        );
        return {
          ...prev,
          savedIds: exists
            ? prev.savedIds.filter((id) => id !== storyId)
            : [storyId, ...prev.savedIds].slice(0, 120),
        };
      });
    },
    [prefs.ui, showToast, updatePrefs],
  );

  const toggleListPref = useCallback(
    (field: 'followedTopics' | 'followedOutlets', itemId: string) => {
      updatePrefs((prev) => {
        const curr = prev[field] ?? [];
        const next = curr.includes(itemId)
          ? curr.filter((x) => x !== itemId)
          : [...curr, itemId].slice(0, 24);
        return { ...prev, [field]: next };
      });
    },
    [updatePrefs],
  );

  const toggleTheme = useCallback(() => {
    const nextScheme = darkTheme ? 'light' : 'dark';
    setDarkTheme(nextScheme === 'dark');
    applyTelegramChrome(nextScheme);
    updatePrefs((prev) => ({ ...prev, themeOverride: nextScheme }));
  }, [darkTheme, updatePrefs]);

  const handleGoHeadlines = useCallback(
    (filterOfficial?: boolean) => {
      setSelectedStory(null);
      setTab('headlines');
      if (filterOfficial) {
        updatePrefs((prev) => ({ ...prev, topic: 'official' }));
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [updatePrefs],
  );

  const handleAskSeed = useCallback((prompt: string) => {
    setSelectedStory(null);
    setSeededQuestion(prompt);
    setTab('ask');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleAskSucceeded = useCallback(() => {
    updatePrefs((prev) => {
      const key = todayKey();
      return { ...prev, askDate: key, askCount: (prev.askDate === key ? prev.askCount : 0) + 1 };
    });
  }, [updatePrefs]);

  return (
    <div className="zf-shell" lang={prefs.ui}>
      <main className={`zf-main${selectedStory ? ' is-detail' : ''}`}>
        {selectedStory ? (
          <FullCoverageView
            ui={prefs.ui}
            story={selectedStory}
            topFive={topFive}
            saved={savedSet.has(selectedStory.id)}
            onBack={() => setSelectedStory(null)}
            onToggleSave={() => toggleSave(selectedStory.id)}
            onOpenShare={() => setShareTarget(selectedStory)}
            onSelectStory={openStory}
            onGoHeadlines={() => handleGoHeadlines(false)}
            onAskAbout={handleAskSeed}
          />
        ) : tab === 'for-you' ? (
          <ForYouView
            ui={prefs.ui}
            feed={feed}
            loading={loading}
            hardError={hardError}
            savedIds={savedSet}
            readIds={readSet}
            onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenHealth={() => setHealthOpen(true)}
            onOpenDailyFive={() => setDailyFiveOpen(true)}
            onOpenStory={openStory}
            onToggleSave={toggleSave}
            onOpenShare={setShareTarget}
            onGoHeadlines={handleGoHeadlines}
            onRetry={() => void loadFeed(false)}
          />
        ) : tab === 'headlines' ? (
          <HeadlinesView
            ui={prefs.ui}
            feed={feed}
            topicFilter={prefs.topic}
            langFilter={prefs.langFilter}
            savedIds={savedSet}
            onChangeTopic={(topic) => updatePrefs((prev) => ({ ...prev, topic }))}
            onChangeLangFilter={(langFilter) => updatePrefs((prev) => ({ ...prev, langFilter }))}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenStory={openStory}
            onToggleSave={toggleSave}
            onOpenShare={setShareTarget}
          />
        ) : tab === 'ask' ? (
          <AskNewsFigmaView
            ui={prefs.ui}
            proPreview={prefs.proPreview}
            remainingAsks={remainingAsks}
            seededQuestion={seededQuestion}
            onConsumeSeed={() => setSeededQuestion(null)}
            onAskSucceeded={handleAskSucceeded}
            onOpenPro={() => setTab('following')}
          />
        ) : (
          <FollowingView
            ui={prefs.ui}
            firstName={firstName}
            darkTheme={darkTheme}
            feed={feed}
            savedIds={prefs.savedIds}
            followedTopics={prefs.followedTopics ?? ['markets', 'business']}
            followedOutlets={prefs.followedOutlets ?? ['nbe', 'shega']}
            proPreview={prefs.proPreview}
            proProvider={prefs.proProvider}
            onToggleTheme={toggleTheme}
            onOpenSaved={() => setSavedOpen(true)}
            onToggleTopic={(id) => toggleListPref('followedTopics', id)}
            onToggleOutlet={(id) => toggleListPref('followedOutlets', id)}
            onOpenCheckout={setCheckoutProvider}
            onDeactivatePro={() => {
              updatePrefs((prev) => ({ ...prev, proPreview: false, proProvider: undefined }));
              showToast(prefs.ui === 'am' ? 'ወደ ነጻ እቅድ ተመልሰዋል' : 'Switched back to Free plan');
            }}
            onOpenStory={openStory}
            onOpenGuide={() => setGuideOpen(true)}
          />
        )}
      </main>

      {!selectedStory && (
        <BottomDock
          ui={prefs.ui}
          activeTab={tab}
          onSelect={(next) => {
            setSelectedStory(null);
            setTab(next);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />
      )}

      {/* Figma Overlays & Sheets */}
      <SearchSheet
        open={searchOpen}
        ui={prefs.ui}
        feed={feed}
        onClose={() => setSearchOpen(false)}
        onSelectStory={openStory}
      />

      <SourceHealthSheet
        open={healthOpen}
        ui={prefs.ui}
        feed={feed}
        refreshing={refreshing}
        onRefresh={() => void loadFeed(true)}
        onClose={() => setHealthOpen(false)}
      />

      <DailyFiveSheet
        open={dailyFiveOpen}
        ui={prefs.ui}
        feed={feed}
        readIds={readSet}
        onClose={() => setDailyFiveOpen(false)}
        onSelectStory={openStory}
        onOpenGuide={() => setGuideOpen(true)}
      />

      <HowZenaWorksSheet open={guideOpen} ui={prefs.ui} onClose={() => setGuideOpen(false)} />

      <SavedStoriesSheet
        open={savedOpen}
        ui={prefs.ui}
        stories={savedStories}
        onClose={() => setSavedOpen(false)}
        onSelectStory={openStory}
        onRemove={toggleSave}
      />

      <SharePreviewSheet
        story={shareTarget}
        ui={prefs.ui}
        onClose={() => setShareTarget(null)}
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
        <div className="zf-toast" role="status" aria-live="polite">
          <IconCheckCircle size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
