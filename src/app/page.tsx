'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AskZenaView, FREE_ASK_LIMIT } from '@/components/AskZenaView';
import { BottomNav, type AppTab } from '@/components/BottomNav';
import { DiscoverView } from '@/components/DiscoverView';
import { Header } from '@/components/Header';
import { HomeFeedView, type HomeEdition } from '@/components/HomeFeedView';
import { ProfileSettingsView } from '@/components/ProfileSettingsView';
import { SavedStoriesView } from '@/components/SavedStoriesView';
import { SimulatedCheckoutSheet } from '@/components/SimulatedCheckoutSheet';
import { SourceHealthSheet } from '@/components/SourceHealthSheet';
import { StoryDetailView } from '@/components/StoryDetailView';
import { todayKey } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import {
  defaultPrefs,
  hydratePrefsFromCloud,
  loadPrefs,
  savePrefs,
  type ProProvider,
  type StoredPrefs,
  type ThemePreference,
} from '@/lib/prefs';
import type { FeedResponse, Lang, Regulator, Story, Topic } from '@/lib/sources';
import { filterStories } from '@/lib/story-helpers';
import {
  initTelegram,
  resolveColorScheme,
  setBackButton,
  subscribeThemeChange,
} from '@/lib/telegram';

interface ToastState {
  message: string;
  undoStoryId?: string;
}

function applyThemeChoice(choice: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const resolved = choice === 'system' ? resolveColorScheme() : choice;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

export default function Home() {
  const [userId, setUserId] = useState('anon');
  const [firstName, setFirstName] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [isTelegram, setIsTelegram] = useState(false);
  const [prefs, setPrefs] = useState<StoredPrefs>(() => defaultPrefs());

  const [tab, setTab] = useState<AppTab>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [edition, setEdition] = useState<HomeEdition>('top5');
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hardError, setHardError] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [checkoutProvider, setCheckoutProvider] = useState<ProProvider | null>(null);
  const [seededQuestion, setSeededQuestion] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const feedRef = useRef<FeedResponse | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const themeChoiceRef = useRef<ThemePreference>('system');
  feedRef.current = feed;
  themeChoiceRef.current = prefs.theme ?? 'system';

  const showToast = useCallback((state: ToastState) => {
    setToast(state);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), state.undoStoryId ? 4000 : 2400);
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
    setRefreshFailed(false);
    try {
      const res = await fetch(isRefresh ? '/api/feed?refresh=1' : '/api/feed', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as FeedResponse;
      setFeed(data);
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
    const initialPrefs = loadPrefs(info.userId);
    setUserId(info.userId);
    setFirstName(info.firstName);
    setIsTelegram(info.isTelegram);
    setPrefs(initialPrefs);
    applyThemeChoice(initialPrefs.theme ?? 'system');

    if (typeof window !== 'undefined') {
      const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
      if (tgUser?.username) setUsername(tgUser.username);
    }

    const unsubscribeTheme = subscribeThemeChange(() => {
      if (themeChoiceRef.current === 'system') applyThemeChoice('system');
      else applyThemeChoice(themeChoiceRef.current);
    });

    let active = true;
    void hydratePrefsFromCloud(info.userId).then((merged) => {
      if (active && merged) {
        setPrefs(merged);
        applyThemeChoice(merged.theme ?? 'system');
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

  useEffect(() => {
    applyThemeChoice(prefs.theme ?? 'system');
  }, [prefs.theme]);

  // Native Telegram BackButton priority stack: Checkout -> Health -> Settings -> Mobile Detail -> Tab.
  useEffect(() => {
    if (checkoutProvider !== null) return setBackButton(true, () => setCheckoutProvider(null));
    if (healthOpen) return setBackButton(true, () => setHealthOpen(false));
    if (settingsOpen) return setBackButton(true, () => setSettingsOpen(false));
    if (mobileDetailOpen) return setBackButton(true, () => setMobileDetailOpen(false));
    if (tab !== 'home') return setBackButton(true, () => setTab('home'));
    return setBackButton(false, () => {});
  }, [checkoutProvider, healthOpen, mobileDetailOpen, settingsOpen, tab]);

  const savedSet = useMemo(() => new Set(prefs.savedIds), [prefs.savedIds]);
  const followedTopics = prefs.followedTopics ?? [];
  const followedRegulators = prefs.followedRegulators ?? [];
  const t = getCopy(prefs.ui);

  const homeStories = useMemo(() => {
    if (!feed) return [];
    const base = filterStories(
      feed.stories,
      prefs.langFilter,
      prefs.topic,
      '',
      edition === 'top5' ? 'top5' : 'all',
      savedSet,
    );
    if (edition !== 'forYou') return base;
    const topicSet = new Set(followedTopics);
    const regSet = new Set(followedRegulators);
    if (topicSet.size === 0 && regSet.size === 0) return [];
    return base.filter((s) => {
      const topicMatch = s.topic ? topicSet.has(s.topic) : false;
      const regMatch =
        (s.regulators ?? []).some((r) => regSet.has(r)) ||
        s.articles.some((a) => a.regulator && regSet.has(a.regulator));
      return topicMatch || regMatch;
    });
  }, [edition, feed, followedRegulators, followedTopics, prefs.langFilter, prefs.topic, savedSet]);

  const savedStories = useMemo(() => {
    if (!feed) return [];
    const byId = new Map(feed.stories.map((s) => [s.id, s]));
    return prefs.savedIds.map((id) => byId.get(id)).filter((s): s is Story => Boolean(s));
  }, [feed, prefs.savedIds]);

  // Auto-select Lead Story on desktop/tablet so split-pane is immediately rich.
  useEffect(() => {
    if (selectedStoryId || !feed?.stories.length) return;
    setSelectedStoryId(feed.stories[0].id);
  }, [feed?.stories, selectedStoryId]);

  const activeStory = useMemo(() => {
    if (!feed) return null;
    return feed.stories.find((s) => s.id === selectedStoryId) ?? null;
  }, [feed, selectedStoryId]);

  const handleSelectStory = useCallback((story: Story) => {
    setSelectedStoryId(story.id);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobileDetailOpen(true);
    }
  }, []);

  const toggleSave = useCallback(
    (storyId: string) => {
      const wasSaved = savedSet.has(storyId);
      updatePrefs((prev) => ({
        ...prev,
        savedIds: prev.savedIds.includes(storyId)
          ? prev.savedIds.filter((id) => id !== storyId)
          : [storyId, ...prev.savedIds].slice(0, 120),
      }));
      if (wasSaved) showToast({ message: t.saved.removedToast, undoStoryId: storyId });
      else showToast({ message: t.saved.savedToast });
    },
    [savedSet, showToast, t.saved.removedToast, t.saved.savedToast, updatePrefs],
  );

  const undoUnsave = useCallback(
    (storyId: string) => {
      updatePrefs((prev) => ({
        ...prev,
        savedIds: prev.savedIds.includes(storyId)
          ? prev.savedIds
          : [storyId, ...prev.savedIds].slice(0, 120),
      }));
      setToast(null);
    },
    [updatePrefs],
  );

  const toggleTopic = useCallback(
    (topic: Topic) => {
      updatePrefs((prev) => {
        const curr = prev.followedTopics ?? [];
        return {
          ...prev,
          followedTopics: curr.includes(topic) ? curr.filter((x) => x !== topic) : [...curr, topic],
        };
      });
    },
    [updatePrefs],
  );

  const toggleRegulator = useCallback(
    (reg: Regulator) => {
      updatePrefs((prev) => {
        const curr = prev.followedRegulators ?? [];
        return {
          ...prev,
          followedRegulators: curr.includes(reg) ? curr.filter((x) => x !== reg) : [...curr, reg],
        };
      });
    },
    [updatePrefs],
  );

  const handleAskAbout = useCallback((prompt: string) => {
    setMobileDetailOpen(false);
    setSettingsOpen(false);
    setSeededQuestion(prompt);
    setTab('ask');
  }, []);

  const handleAskSucceeded = useCallback(() => {
    updatePrefs((prev) => {
      const key = todayKey();
      return { ...prev, askDate: key, askCount: (prev.askDate === key ? prev.askCount : 0) + 1 };
    });
  }, [updatePrefs]);

  const today = todayKey();
  const remainingAsks = Math.max(0, FREE_ASK_LIMIT - (prefs.askDate === today ? prefs.askCount : 0));
  const useSplitPane = !settingsOpen && (tab === 'home' || tab === 'saved' || tab === 'discover');

  return (
    <div className="zb-shell" lang={prefs.ui}>
      {!settingsOpen && (
        <Header
          ui={prefs.ui}
          refreshing={refreshing}
          settingsOpen={settingsOpen}
          onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
          onOpenSettings={() => {
            setMobileDetailOpen(false);
            setSettingsOpen(true);
          }}
          onBrandClick={() => {
            setTab('home');
            setEdition('top5');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      <main className={`zb-main${settingsOpen ? ' is-settings' : ''}`}>
        {settingsOpen ? (
          <ProfileSettingsView
            ui={prefs.ui}
            firstName={firstName}
            username={username}
            isTelegram={isTelegram}
            theme={prefs.theme ?? 'system'}
            followedTopics={followedTopics}
            followedRegulators={followedRegulators}
            proPreview={prefs.proPreview}
            proProvider={prefs.proProvider}
            feed={feed}
            onBack={() => setSettingsOpen(false)}
            onChangeUi={(next) => updatePrefs((prev) => ({ ...prev, ui: next }))}
            onChangeTheme={(next) => updatePrefs((prev) => ({ ...prev, theme: next }))}
            onToggleTopic={toggleTopic}
            onToggleRegulator={toggleRegulator}
            onOpenHealth={() => setHealthOpen(true)}
            onOpenCheckout={setCheckoutProvider}
            onDeactivatePro={() => {
              updatePrefs((prev) => ({ ...prev, proPreview: false, proProvider: undefined }));
              showToast({ message: t.profile.switchFree });
            }}
          />
        ) : (
          <div className={`zb-workspace${useSplitPane ? ' has-split' : ''}`}>
            <div className="zb-list-pane">
              {tab === 'home' && (
                <HomeFeedView
                  ui={prefs.ui}
                  feed={feed}
                  stories={homeStories}
                  loading={loading}
                  refreshing={refreshing}
                  hardError={hardError}
                  refreshFailed={refreshFailed}
                  edition={edition}
                  onChangeEdition={setEdition}
                  topicFilter={prefs.topic}
                  onChangeTopic={(topic) => updatePrefs((prev) => ({ ...prev, topic }))}
                  langFilter={prefs.langFilter}
                  onChangeLangFilter={(langFilter) => updatePrefs((prev) => ({ ...prev, langFilter }))}
                  followedTopics={followedTopics}
                  followedRegulators={followedRegulators}
                  savedSet={savedSet}
                  selectedStoryId={selectedStoryId}
                  onSelectStory={handleSelectStory}
                  onToggleSave={toggleSave}
                  onRefresh={() => void loadFeed(true)}
                  onRetry={() => void loadFeed(false)}
                  onResetFilters={() =>
                    updatePrefs((prev) => ({ ...prev, topic: 'all', langFilter: 'all' }))
                  }
                  onOpenDiscover={() => setTab('discover')}
                />
              )}

              {tab === 'discover' && (
                <DiscoverView
                  ui={prefs.ui}
                  feed={feed}
                  refreshing={refreshing}
                  followedTopics={followedTopics}
                  followedRegulators={followedRegulators}
                  onToggleTopic={toggleTopic}
                  onToggleRegulator={toggleRegulator}
                  onOpenTopicInFeed={(topic) => {
                    updatePrefs((prev) => ({ ...prev, topic }));
                    setEdition('all');
                    setTab('home');
                  }}
                  onSelectStory={handleSelectStory}
                  onAskAbout={handleAskAbout}
                  onRefresh={() => void loadFeed(true)}
                />
              )}

              {tab === 'ask' && (
                <AskZenaView
                  ui={prefs.ui}
                  proPreview={prefs.proPreview}
                  remainingAsks={remainingAsks}
                  seededQuestion={seededQuestion}
                  onConsumeSeed={() => setSeededQuestion(null)}
                  onAskSucceeded={handleAskSucceeded}
                  onOpenDiscover={() => setTab('discover')}
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              )}

              {tab === 'saved' && (
                <SavedStoriesView
                  ui={prefs.ui}
                  savedStories={savedStories}
                  savedSet={savedSet}
                  selectedStoryId={selectedStoryId}
                  onSelectStory={handleSelectStory}
                  onToggleSave={toggleSave}
                  onBrowseHome={() => setTab('home')}
                />
              )}
            </div>

            {useSplitPane && (
              <div className="zb-detail-pane-desktop">
                <StoryDetailView
                  story={activeStory}
                  ui={prefs.ui}
                  saved={activeStory ? savedSet.has(activeStory.id) : false}
                  variant="desktop-pane"
                  onToggleSave={toggleSave}
                  onAskAbout={handleAskAbout}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {!settingsOpen && (
        <BottomNav
          ui={prefs.ui}
          activeTab={tab}
          onSelectTab={(next) => {
            setMobileDetailOpen(false);
            setTab(next);
          }}
        />
      )}

      {mobileDetailOpen && activeStory && (
        <StoryDetailView
          story={activeStory}
          ui={prefs.ui}
          saved={savedSet.has(activeStory.id)}
          variant="mobile-overlay"
          onBack={() => setMobileDetailOpen(false)}
          onToggleSave={toggleSave}
          onAskAbout={handleAskAbout}
        />
      )}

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
          showToast({ message: t.checkout.activatedToast });
        }}
        onClose={() => setCheckoutProvider(null)}
      />

      {toast && (
        <div className="zb-toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undoStoryId && (
            <button
              type="button"
              className="zb-toast-undo"
              onClick={() => undoUnsave(toast.undoStoryId!)}
            >
              {t.saved.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
