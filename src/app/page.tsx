'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PENDING_CHAPA_KEY,
  SimulatedCheckoutSheet,
  type PendingChapaTx,
} from '@/components/SimulatedCheckoutSheet';
import { AskNewsFigmaView, FREE_ASK_LIMIT } from '@/components/figma/AskNewsFigmaView';
import { AudioBriefingPlayer } from '@/components/figma/AudioBriefingPlayer';
import { AudioBriefingProvider } from '@/components/figma/AudioBriefingProvider';
import { BottomDock, type FigmaTab } from '@/components/figma/BottomDock';
import { FollowingView } from '@/components/figma/FollowingView';
import { ForYouView } from '@/components/figma/ForYouView';
import { FullCoverageView } from '@/components/figma/FullCoverageView';
import { HeadlinesView } from '@/components/figma/HeadlinesView';
import { MarketsView } from '@/components/figma/MarketsView';
import { IconCheckCircle } from '@/components/figma/ModernIcons';
import { PlansView } from '@/components/figma/PlansView';
import { SelectTopicsView } from '@/components/figma/SelectTopicsView';
import {
  DailyFiveSheet,
  FeedbackSheet,
  HowZenaWorksSheet,
  SavedStoriesSheet,
  SearchSheet,
  SharePreviewSheet,
  SourceHealthSheet,
} from '@/components/figma/Sheets';
import { WelcomeView } from '@/components/figma/WelcomeView';
import { useStoryTranslations } from '@/lib/useStoryTranslations';
import { todayKey } from '@/lib/format';
import { getCopy } from '@/lib/i18n';
import {
  CURRENT_ONBOARDING_VERSION,
  defaultPrefs,
  hasCompletedOnboarding,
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

type OnboardingStep = 'none' | 'welcome' | 'topics';

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  const [isTelegram, setIsTelegram] = useState(false);
  const [userId, setUserId] = useState('anon');
  const [firstName, setFirstName] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<StoredPrefs>(() => defaultPrefs());
  const [darkTheme, setDarkTheme] = useState(false);

  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('welcome');
  const [tab, setTab] = useState<FigmaTab>('for-you');
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hardError, setHardError] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [dailyFiveOpen, setDailyFiveOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<Story | null>(null);
  const [checkoutProvider, setCheckoutProvider] = useState<ProProvider | null>(null);
  const [checkoutTier, setCheckoutTier] = useState<'pro' | 'enterprise'>('pro');
  const [seededQuestion, setSeededQuestion] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [outletReads, setOutletReads] = useState<Record<string, number>>({});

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

  const loadFeed = useCallback(
    async (isRefresh = false) => {
      if (isRefresh && feedRef.current) setRefreshing(true);
      else setLoading(true);
      setHardError(false);
      try {
        const res = await fetch(isRefresh ? '/api/feed?refresh=1' : '/api/feed', {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setFeed((await res.json()) as FeedResponse);
      } catch {
        if (!isRefresh || !feedRef.current) setHardError(true);
        else showToast('Could not refresh — showing cached brief');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    const info = initTelegram({ skipChrome: true });
    setIsTelegram(info.isTelegram);
    setUserId(info.userId);
    setFirstName(info.firstName);
    setPhotoUrl(info.photoUrl);
    const loaded = loadPrefs(info.userId);
    setPrefs(loaded);
    setOnboardingStep(hasCompletedOnboarding(loaded) ? 'none' : 'welcome');
    setHydrated(true);

    // telegram-web-app.js now loads afterInteractive so ordinary browsers never block.
    // Re-check once shortly after mount in case Telegram injected its SDK asynchronously.
    const sdkRetryTimer =
      !info.isTelegram
        ? window.setTimeout(() => {
            const retried = initTelegram({ skipChrome: true });
            if (retried.isTelegram) {
              setIsTelegram(true);
              setUserId(retried.userId);
              setFirstName(retried.firstName);
              setPhotoUrl(retried.photoUrl);
              const tgPrefs = loadPrefs(retried.userId);
              setPrefs(tgPrefs);
              setOnboardingStep(hasCompletedOnboarding(tgPrefs) ? 'none' : 'welcome');
              const tgScheme = tgPrefs.themeOverride ?? resolveColorScheme();
              applyTelegramChrome(tgScheme);
              setDarkTheme(tgScheme === 'dark');
            }
          }, 450)
        : null;

    try {
      const savedReads = JSON.parse(
        window.localStorage.getItem(`zb:${info.userId}:outletReads`) || '{}',
      ) as unknown;
      if (savedReads && typeof savedReads === 'object') {
        setOutletReads(savedReads as Record<string, number>);
      }
    } catch {
      // Non-fatal.
    }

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
        if (hasCompletedOnboarding(merged)) setOnboardingStep('none');
        if (merged.themeOverride) {
          applyTelegramChrome(merged.themeOverride);
          setDarkTheme(merged.themeOverride === 'dark');
        }
      }
    });

    // Auto-verify returning Chapa v2 hosted checkout transactions strictly server-side.
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('chapa_return') === '1') {
        const rawPending = window.localStorage.getItem(PENDING_CHAPA_KEY);
        const pending = rawPending ? (JSON.parse(rawPending) as PendingChapaTx) : null;
        window.history.replaceState({}, '', window.location.pathname);
        if (pending?.paymentReference) {
          void fetch(`/api/chapa/verify?ref=${encodeURIComponent(pending.paymentReference)}`, {
            cache: 'no-store',
          })
            .then((r) => r.json())
            .then((data: { ok?: boolean; paid?: boolean; status?: string }) => {
              if (!active) return;
              if (data?.ok && data.paid) {
                try {
                  window.localStorage.removeItem(PENDING_CHAPA_KEY);
                } catch {
                  // Non-fatal.
                }
                setPrefs((prev) => {
                  const next: StoredPrefs = { ...prev, proPreview: true, proProvider: 'chapa' };
                  savePrefs(info.userId, next);
                  return next;
                });
                setPlansOpen(false);
                showToast(
                  loaded.ui === 'am'
                    ? 'የቻፓ ክፍያ ተረጋግጧል — ፕሮ ነቅቷል!'
                    : 'Chapa payment verified — Pro activated!',
                );
              } else {
                setPlansOpen(true);
                setCheckoutTier(pending.planTier);
                setCheckoutProvider('chapa');
                showToast(
                  loaded.ui === 'am'
                    ? 'የቻፓ ክፍያ ገና አልተጠናቀቀም።'
                    : `Chapa payment ${data?.status ?? 'pending'} — finish checkout to activate.`,
                );
              }
            })
            .catch(() => {
              if (!active) return;
              showToast('Could not verify Chapa payment right now.');
            });
        }
      }
    } catch {
      // Non-fatal in restricted WebViews.
    }

    void loadFeed(false);
    return () => {
      active = false;
      if (sdkRetryTimer) window.clearTimeout(sdkRetryTimer);
      unsubscribeTheme();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [loadFeed]);

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = prefs.ui;
  }, [prefs.ui]);

  // Keep DOM data-theme and Telegram chrome strictly synced with React darkTheme state
  useEffect(() => {
    if (!hydrated) return;
    applyTelegramChrome(darkTheme ? 'dark' : 'light');
  }, [darkTheme, hydrated]);

  // Telegram native BackButton sync
  useEffect(() => {
    if (checkoutProvider !== null) return setBackButton(true, () => setCheckoutProvider(null));
    if (shareTarget !== null) return setBackButton(true, () => setShareTarget(null));
    if (guideOpen) return setBackButton(true, () => setGuideOpen(false));
    if (feedbackOpen) return setBackButton(true, () => setFeedbackOpen(false));
    if (dailyFiveOpen) return setBackButton(true, () => setDailyFiveOpen(false));
    if (savedOpen) return setBackButton(true, () => setSavedOpen(false));
    if (healthOpen) return setBackButton(true, () => setHealthOpen(false));
    if (searchOpen) return setBackButton(true, () => setSearchOpen(false));
    if (plansOpen) return setBackButton(true, () => setPlansOpen(false));
    if (selectedStory) return setBackButton(true, () => setSelectedStory(null));
    if (onboardingStep === 'topics') {
      return setBackButton(true, () =>
        setOnboardingStep(hasCompletedOnboarding(prefs) ? 'none' : 'welcome'),
      );
    }
    if (onboardingStep === 'none' && tab !== 'for-you') {
      return setBackButton(true, () => setTab('for-you'));
    }
    return setBackButton(false, () => {});
  }, [
    checkoutProvider,
    dailyFiveOpen,
    feedbackOpen,
    guideOpen,
    healthOpen,
    onboardingStep,
    plansOpen,
    prefs,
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
  const { translating, translatingFull, getHeadline, getSummary, getFullText } = useStoryTranslations(
    feed?.stories ?? [],
    prefs.ui,
    selectedStory,
  );

  const recordFeedback = useCallback(
    (category: string, note: string, silent = false) => {
      try {
        const key = `zb:${userId}:feedback`;
        const prev = JSON.parse(window.localStorage.getItem(key) || '[]') as Array<unknown>;
        const next = [{ category, note, at: new Date().toISOString() }, ...prev].slice(0, 40);
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Non-fatal storage denial.
      }
      if (!silent) {
        const isPositive = category.endsWith(':helpful');
        showToast(
          isPositive
            ? prefs.ui === 'am'
              ? 'ተመዝግቧል — እናመሰግናለን!'
              : 'Noted — glad that helped!'
            : prefs.ui === 'am'
              ? 'አመሰግናለሁ — ለማሻሻል ይረዳናል!'
              : 'Appreciate it — noted for improvement!',
        );
      }
    },
    [prefs.ui, showToast, userId],
  );

  const completeOnboarding = useCallback(() => {
    setOnboardingStep('none');
    updatePrefs((prev) => ({
      ...prev,
      onboarded: true,
      onboardedVersion: CURRENT_ONBOARDING_VERSION,
    }));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [updatePrefs]);

  const openStory = useCallback(
    (story: Story) => {
      setPlansOpen(false);
      setSelectedStory(story);
      const leadSourceId = story.articles[0]?.sourceId;
      if (leadSourceId) {
        setOutletReads((prev) => {
          const next = { ...prev, [leadSourceId]: (prev[leadSourceId] ?? 0) + 1 };
          try {
            window.localStorage.setItem(`zb:${userId}:outletReads`, JSON.stringify(next));
          } catch {
            // Non-fatal.
          }
          return next;
        });
      }
      updatePrefs((prev) => {
        const curr = prev.readIds ?? [];
        if (curr.includes(story.id)) return prev;
        return { ...prev, readIds: [story.id, ...curr].slice(0, 40) };
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [updatePrefs, userId],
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
      setPlansOpen(false);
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
    setPlansOpen(false);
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

  const onboardingDone = hasCompletedOnboarding(prefs);
  const showOnboarding = onboardingStep !== 'none';
  const showDock = hydrated && !showOnboarding && !selectedStory && !plansOpen;

  return (
    <AudioBriefingProvider ui={prefs.ui}>
    <div className="zf-shell" lang={prefs.ui}>
      <main
        className={`zf-main${selectedStory || plansOpen ? ' is-detail' : ''}${
          showOnboarding ? ' is-onboarding' : ''
        }`}
        style={plansOpen ? { paddingBottom: 0 } : undefined}
      >
        {onboardingStep === 'welcome' ? (
          <WelcomeView
            key="onboard-welcome"
            ui={prefs.ui}
            feed={feed}
            loading={loading}
            mandatory={!onboardingDone}
            showTelegramLink={!isTelegram}
            resolveHeadline={getHeadline}
            onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
            onGetStarted={() => {
              setOnboardingStep('topics');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onSkip={() => {
              if (!onboardingDone) return;
              setOnboardingStep('none');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            onPreviewStory={(story) => {
              completeOnboarding();
              openStory(story);
            }}
          />
        ) : onboardingStep === 'topics' ? (
          <SelectTopicsView
            key="onboard-topics"
            ui={prefs.ui}
            darkTheme={darkTheme}
            feed={feed}
            mandatory={!onboardingDone}
            followedTopics={prefs.followedTopics ?? []}
            onToggleTopic={(id) => toggleListPref('followedTopics', id)}
            onContinue={completeOnboarding}
            onSkip={completeOnboarding}
          />
        ) : plansOpen ? (
          <PlansView
            key="plans-view"
            ui={prefs.ui}
            proPreview={prefs.proPreview}
            proProvider={prefs.proProvider}
            onBack={() => setPlansOpen(false)}
            onChoosePro={() => {
              setCheckoutTier('pro');
              setCheckoutProvider('chapa');
            }}
            onChooseEnterprise={() => {
              setCheckoutTier('enterprise');
              setCheckoutProvider('chapa');
            }}
            onDeactivatePro={() => {
              updatePrefs((prev) => ({ ...prev, proPreview: false, proProvider: undefined }));
              showToast(prefs.ui === 'am' ? 'ወደ ነጻ እቅድ ተመልሰዋል' : 'Switched back to Basic plan');
            }}
          />
        ) : selectedStory ? (
          <div key={`detail-${selectedStory.id}`} className="zf-detail-enter">
            <FullCoverageView
              ui={prefs.ui}
              story={selectedStory}
              topFive={topFive}
              saved={savedSet.has(selectedStory.id)}
              translating={translating}
              translatingFull={translatingFull}
              resolveHeadline={getHeadline}
              resolveSummary={getSummary}
              resolveFullText={getFullText}
              onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
              onFeedback={(rating, id) => recordFeedback(`brief:${rating}`, id)}
              onBack={() => setSelectedStory(null)}
              onToggleSave={() => toggleSave(selectedStory.id)}
              onOpenShare={() => setShareTarget(selectedStory)}
              onSelectStory={openStory}
              onGoHeadlines={() => handleGoHeadlines(false)}
              onAskAbout={handleAskSeed}
            />
          </div>
        ) : tab === 'for-you' ? (
          <div key="tab-for-you" className="zf-view-enter">
            <ForYouView
              ui={prefs.ui}
              firstName={firstName}
              photoUrl={photoUrl}
              feed={feed}
              loading={loading}
              hardError={hardError}
              savedIds={savedSet}
              readIds={readSet}
              translating={translating}
              resolveHeadline={getHeadline}
              resolveSummary={getSummary}
              onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenHealth={() => setHealthOpen(true)}
              onOpenDailyFive={() => setDailyFiveOpen(true)}
              onOpenStory={openStory}
              onToggleSave={toggleSave}
              onOpenShare={setShareTarget}
              onGoHeadlines={handleGoHeadlines}
              onRetry={() => void loadFeed(false)}
              proPreview={prefs.proPreview}
              onAskAbout={handleAskSeed}
              onOpenPlans={() => {
                setPlansOpen(true);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
            />
          </div>
        ) : tab === 'headlines' ? (
          <div key="tab-headlines" className="zf-view-enter">
            <HeadlinesView
              ui={prefs.ui}
              feed={feed}
              topicFilter={prefs.topic}
              langFilter={prefs.langFilter}
              savedIds={savedSet}
              translating={translating}
              resolveHeadline={getHeadline}
              onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
              onChangeTopic={(topic) => updatePrefs((prev) => ({ ...prev, topic }))}
              onChangeLangFilter={(langFilter) => updatePrefs((prev) => ({ ...prev, langFilter }))}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenStory={openStory}
              onToggleSave={toggleSave}
              onOpenShare={setShareTarget}
              proPreview={prefs.proPreview}
              onOpenPlans={() => {
                setPlansOpen(true);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
            />
          </div>
        ) : tab === 'markets' ? (
          <div key="tab-markets" className="zf-view-enter">
            <MarketsView
              ui={prefs.ui}
              proPreview={prefs.proPreview}
              onChangeUi={(next: Lang) => updatePrefs((prev) => ({ ...prev, ui: next }))}
              onAskCompliance={handleAskSeed}
              onUnlockPro={() => {
                setCheckoutTier('pro');
                setCheckoutProvider('chapa');
              }}
              onOpenPlans={() => {
                setPlansOpen(true);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
            />
          </div>
        ) : tab === 'ask' ? (
          <div key="tab-ask" className="zf-view-enter" style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto' }}>
            <AskNewsFigmaView
              ui={prefs.ui}
              firstName={firstName}
              feed={feed}
              proPreview={prefs.proPreview}
              remainingAsks={remainingAsks}
              seededQuestion={seededQuestion}
              onConsumeSeed={() => setSeededQuestion(null)}
              onAskSucceeded={handleAskSucceeded}
              onOpenPro={() => setPlansOpen(true)}
              onFeedback={(rating, id) => recordFeedback(`ask:${rating}`, id)}
              onToast={showToast}
            />
          </div>
        ) : (
          <div key="tab-following" className="zf-view-enter">
            <FollowingView
              ui={prefs.ui}
              firstName={firstName}
              darkTheme={darkTheme}
              feed={feed}
              savedIds={prefs.savedIds}
              readCount={(prefs.readIds ?? []).length}
              outletReads={outletReads}
              followedTopics={prefs.followedTopics ?? []}
              followedOutlets={prefs.followedOutlets ?? []}
              proPreview={prefs.proPreview}
              onToggleTheme={toggleTheme}
              onOpenSaved={() => setSavedOpen(true)}
              onToggleTopic={(id) => toggleListPref('followedTopics', id)}
              onToggleOutlet={(id) => toggleListPref('followedOutlets', id)}
              onOpenPlans={() => {
                setPlansOpen(true);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              onOpenFeedback={() => setFeedbackOpen(true)}
              onEditTopics={() => {
                setOnboardingStep('topics');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              onOpenGuide={() => setGuideOpen(true)}
              onReplayOnboarding={() => {
                setOnboardingStep('welcome');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
            />
          </div>
        )}
      </main>

      {showDock && (
        <BottomDock
          ui={prefs.ui}
          activeTab={tab}
          onSelect={(next) => {
            setPlansOpen(false);
            setSelectedStory(null);
            setTab(next);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />
      )}

      <AudioBriefingPlayer
        ui={prefs.ui}
        dockVisible={showDock}
        aboveAskBar={Boolean(!showOnboarding && !plansOpen && selectedStory)}
        onOpenStory={openStory}
      />

      {/* Sheets & Overlays */}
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

      <FeedbackSheet
        open={feedbackOpen}
        ui={prefs.ui}
        onClose={() => setFeedbackOpen(false)}
        onSubmit={(cat, note) => recordFeedback(cat, note, true)}
      />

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
        initialProvider={checkoutProvider ?? 'chapa'}
        planTier={checkoutTier}
        userId={userId}
        firstName={firstName}
        onConfirm={(provider) => {
          updatePrefs((prev) => ({ ...prev, proPreview: true, proProvider: provider }));
          setCheckoutProvider(null);
          setPlansOpen(false);
          if (provider === 'chapa') {
            showToast(
              prefs.ui === 'am'
                ? 'የቻፓ ክፍያ ተረጋግጧል — ፕሮ ነቅቷል!'
                : 'Chapa payment verified — Pro activated!',
            );
          } else {
            showToast(t.pro.activatedToast);
          }
        }}
        onClose={() => setCheckoutProvider(null)}
        onRequestTeamAccess={() =>
          showToast(
            prefs.ui === 'am'
              ? 'የቡድን መዳረሻ ጥያቄ በቴሌግራም ተከፍቷል'
              : 'Opening team access request in @ZenaBriefBot…',
          )
        }
      />

      {toast && (
        <div className="zf-toast" role="status" aria-live="polite">
          <IconCheckCircle size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
    </AudioBriefingProvider>
  );
}
