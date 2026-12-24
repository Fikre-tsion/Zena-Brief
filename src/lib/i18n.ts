import type { Lang } from './sources';

export interface Copy {
  brand: {
    name: string;
    otherName: string;
    tagline: string;
  };
  header: {
    searchToggle: string;
    searchPlaceholder: string;
    clearSearch: string;
    langToggle: string;
    refresh: string;
    refreshing: string;
    profileAria: string;
    sourcesLive: (live: number, total: number) => string;
  };
  masthead: {
    briefingTitle: string;
    editionTop5: string;
    editionAll: string;
    editionForYou: string;
    editionSaved: string;
    updatedAt: (time: string) => string;
    staleNotice: string;
    refreshFailedNotice: string;
    sourcesBtn: string;
    bilingualTag: string;
  };
  sourceHealth: {
    title: string;
    subtitle: (live: number, total: number) => string;
    close: string;
    statusLive: string;
    statusFallback: string;
    statusOffline: string;
    officialTag: string;
    itemsCount: (count: number) => string;
    latencyMs: (ms: number) => string;
    empty: string;
    storageUpstash: string;
    storageMemory: string;
  };
  filters: {
    topicAria: string;
    langAria: string;
    topics: {
      all: string;
      official: string;
      markets: string;
      business: string;
      politics: string;
      society: string;
      other: string;
    };
    topicDescs: {
      markets: string;
      business: string;
      politics: string;
      society: string;
      other: string;
    };
    langs: {
      all: string;
      en: string;
      am: string;
    };
    clear: string;
  };
  story: {
    topPick: string;
    officialBadge: string;
    singleSource: string;
    sourcesCount: (count: number) => string;
    fullCoverage: (count: number) => string;
    moreOutlets: (count: number) => string;
    openArticle: string;
    readOn: (source: string) => string;
    share: string;
    save: string;
    saved: string;
    whyRanked: string;
    summaryAi: string;
    summaryCarried: string;
    summaryExcerpt: string;
    regulatorsLabel: string;
    alsoCoveredBy: string;
    askAboutStory: string;
    fromFollowed: string;
  };
  detail: {
    headerTitle: string;
    coverageHeading: string;
    publishersCount: (count: number) => string;
    groundedNote: string;
    filterAll: (count: number) => string;
    filterEn: (count: number) => string;
    filterAm: (count: number) => string;
    rankingHeading: string;
    emptyPaneTitle: string;
    emptyPaneBody: string;
    askHandoff: string;
    alsoIn: (lang: string) => string;
  };
  discover: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    matchesCount: (count: number) => string;
    topicsTitle: string;
    topicsSubtitle: string;
    regulatorsTitle: string;
    regulatorsSubtitle: string;
    clustersTitle: string;
    clustersSubtitle: string;
    sourcesTitle: string;
    sourcesSubtitle: (live: number, total: number) => string;
    follow: string;
    following: string;
    compare: string;
    viewAll: string;
    noMatches: (query: string) => string;
    clearSearch: string;
  };
  saved: {
    title: string;
    subtitle: string;
    countLabel: (count: number) => string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyBody: string;
    browseHome: string;
    removedToast: string;
    savedToast: string;
    undo: string;
    unsave: string;
  };
  profile: {
    title: string;
    subtitle: string;
    readerFallback: string;
    connectedTg: (username?: string) => string;
    browserGuest: string;
    languageTitle: string;
    languageDesc: string;
    appearanceTitle: string;
    appearanceDesc: string;
    themeSystem: string;
    themeLight: string;
    themeDark: string;
    followedTopicsTitle: string;
    followedTopicsDesc: string;
    followedRegulatorsTitle: string;
    followedRegulatorsDesc: string;
    sourceHealthTitle: string;
    sourceHealthAction: string;
    plansTitle: string;
    plansSubtitle: string;
    simulationBanner: string;
    tierFree: string;
    tierPro: string;
    tierEnterprise: string;
    currentPlan: string;
    featured: string;
    teams: string;
    previewTelebirr: string;
    previewChapa: string;
    switchFree: string;
    activeStatus: (provider: string) => string;
    enterpriseNote: string;
    aboutTitle: string;
    aboutBody: string;
    privacyTitle: string;
    privacyBody: string;
    transparencyFooter: string;
  };
  proof: {
    formulaLabel: string;
    outletRow: (count: number) => string;
    officialBonusRow: string;
    recencyRow: string;
    totalRow: string;
    confidenceHigh: string;
    confidenceMedium: string;
    confidenceSingle: string;
  };
  empty: {
    searchTitle: string;
    searchBody: (query: string) => string;
    filterTitle: string;
    filterBody: string;
    forYouTitle: string;
    forYouBody: string;
    forYouCta: string;
    errorTitle: string;
    errorBody: string;
    retry: string;
    resetFilters: string;
    askAbout: (query: string) => string;
    browseAll: string;
  };
  ask: {
    title: string;
    subtitle: string;
    groundingNotice: string;
    placeholder: string;
    submit: string;
    thinking: string;
    quotaFree: (left: number, limit: number) => string;
    quotaPro: string;
    quotaReached: string;
    quotaReachedCta: string;
    examplesTitle: string;
    examples: readonly string[];
    notCoveredTitle: string;
    notCoveredBody: string;
    browseDiscover: string;
    sourcesTitle: string;
    citationHint: string;
    copyBrief: string;
    copied: string;
    clear: string;
    errorText: string;
    rateLimitText: string;
    corpusNote: (count: number) => string;
  };
  checkout: {
    title: string;
    subtitle: string;
    sandboxBanner: string;
    providerTelebirr: string;
    providerChapa: string;
    planLabel: string;
    planName: string;
    plannedRateLabel: string;
    plannedRateValue: string;
    providerLabel: string;
    dueTodayLabel: string;
    dueTodayValue: string;
    phoneLabel: string;
    chapaLabel: string;
    phonePlaceholder: string;
    confirm: string;
    cancel: string;
    disclaimer: string;
    activatedToast: string;
  };
  nav: {
    home: string;
    discover: string;
    ask: string;
    saved: string;
  };
  common: {
    close: string;
    back: string;
    loading: string;
    error: string;
    copy: string;
    copied: string;
  };
}

const EN_COPY: Copy = {
  brand: {
    name: 'Zena Brief',
    otherName: 'ዜና ብሪፍ',
    tagline: 'Discover beyond the headlines',
  },
  header: {
    searchToggle: 'Search stories',
    searchPlaceholder: 'Search headlines, NBE, forex...',
    clearSearch: 'Clear search',
    langToggle: 'አማርኛ',
    refresh: 'Refresh feeds',
    refreshing: 'Refreshing...',
    profileAria: 'Profile and Settings',
    sourcesLive: (live, total) => `${live}/${total} live`,
  },
  masthead: {
    briefingTitle: 'Your briefing',
    editionTop5: 'Top 5',
    editionAll: 'All',
    editionForYou: 'For you',
    editionSaved: 'Saved',
    updatedAt: (time) => `Updated ${time}`,
    staleNotice: 'Showing cached snapshot while sources reconnect.',
    refreshFailedNotice: 'Refresh failed — showing the last cached snapshot.',
    sourcesBtn: 'Sources',
    bilingualTag: 'EN & አማ',
  },
  sourceHealth: {
    title: 'Source Health',
    subtitle: (live, total) => `${live} of ${total} public feeds responding`,
    close: 'Close source status',
    statusLive: 'Live',
    statusFallback: 'Fallback',
    statusOffline: 'Offline',
    officialTag: 'Official',
    itemsCount: (count) => (count === 1 ? '1 item' : `${count} items`),
    latencyMs: (ms) => `${Math.round(ms)} ms`,
    empty: 'No source diagnostics available yet.',
    storageUpstash: 'Upstash Redis',
    storageMemory: 'In-memory cache',
  },
  filters: {
    topicAria: 'Filter by topic',
    langAria: 'Filter by language',
    topics: {
      all: 'Top stories',
      official: 'Official',
      markets: 'Markets',
      business: 'Business',
      politics: 'Politics',
      society: 'Society',
      other: 'Other',
    },
    topicDescs: {
      markets: 'FX, banking, ESX & capital markets',
      business: 'Companies, trade, telecom & startups',
      politics: 'Policy, parliament & public affairs',
      society: 'Education, infrastructure & civic life',
      other: 'General national & regional coverage',
    },
    langs: {
      all: 'All langs',
      en: 'EN',
      am: 'አማ',
    },
    clear: 'Reset',
  },
  story: {
    topPick: 'Lead story',
    officialBadge: 'Official',
    singleSource: 'Single source',
    sourcesCount: (count) => (count === 1 ? '1 source' : `${count} sources`),
    fullCoverage: (count) => `Full coverage (${count})`,
    moreOutlets: (count) => `+${count}`,
    openArticle: 'Read original',
    readOn: (source) => `Read on ${source}`,
    share: 'Share',
    save: 'Save story',
    saved: 'Saved',
    whyRanked: 'Ranking breakdown',
    summaryAi: 'Zena Summary',
    summaryCarried: 'Cached AI summary',
    summaryExcerpt: 'Publisher excerpt',
    regulatorsLabel: 'Regulator',
    alsoCoveredBy: 'Also covered by',
    askAboutStory: 'Ask Zena',
    fromFollowed: 'Followed',
  },
  detail: {
    headerTitle: 'Full Coverage',
    coverageHeading: 'Coverage of this story',
    publishersCount: (count) => (count === 1 ? '1 publisher' : `${count} publishers`),
    groundedNote: 'Synthesized strictly from linked original reports.',
    filterAll: (count) => `All (${count})`,
    filterEn: (count) => `EN (${count})`,
    filterAm: (count) => `አማርኛ (${count})`,
    rankingHeading: 'Why this story ranked here',
    emptyPaneTitle: 'Select a story to inspect full coverage',
    emptyPaneBody:
      'Compare English and Amharic publisher headlines, verify official regulator notices, and inspect transparent ranking math.',
    askHandoff: 'Ask Zena about this story',
    alsoIn: (lang) => `Also reported in ${lang}`,
  },
  discover: {
    title: 'Discover',
    subtitle: 'Topics, regulators & verified public sources',
    searchPlaceholder: 'Search topics, publishers, or events...',
    matchesCount: (count) => (count === 1 ? '1 match' : `${count} matches`),
    topicsTitle: 'Topics & Sectors',
    topicsSubtitle: 'Follow topics to personalize your briefing',
    regulatorsTitle: 'Regulators Watchlist',
    regulatorsSubtitle: 'Official circulars from NBE, ECMA & ESX',
    clustersTitle: 'Developing Multi-Source Stories',
    clustersSubtitle: 'Corroborated clusters across outlets',
    sourcesTitle: 'Verified Sources Directory',
    sourcesSubtitle: (live, total) => `${live}/${total} live public feeds`,
    follow: 'Follow',
    following: 'Following',
    compare: 'Compare',
    viewAll: 'Open in feed',
    noMatches: (query) => `No indexed stories or sources match "${query}".`,
    clearSearch: 'Clear search',
  },
  saved: {
    title: 'Saved Stories',
    subtitle: 'Your reading list',
    countLabel: (count) => (count === 1 ? '1 story' : `${count} stories`),
    searchPlaceholder: 'Filter saved stories...',
    emptyTitle: 'No saved stories yet',
    emptyBody:
      'Tap the bookmark icon on any story card or coverage page to keep it here across your Telegram devices.',
    browseHome: 'Browse Home Feed',
    removedToast: 'Removed from Saved',
    savedToast: 'Saved to reading list',
    undo: 'Undo',
    unsave: 'Remove bookmark',
  },
  profile: {
    title: 'Profile & Settings',
    subtitle: 'Preferences & transparency',
    readerFallback: 'Telegram Reader',
    connectedTg: (username) =>
      username ? `Connected via Telegram · @${username}` : 'Connected via Telegram',
    browserGuest: 'Guest browser session · zero login required',
    languageTitle: 'Reading Language',
    languageDesc: 'Interface labels and default summary preference',
    appearanceTitle: 'Appearance',
    appearanceDesc: 'Sync with Telegram theme or choose light / dark',
    themeSystem: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    followedTopicsTitle: 'Followed Topics',
    followedTopicsDesc: 'Shown in your "For you" feed filter',
    followedRegulatorsTitle: 'Followed Regulators',
    followedRegulatorsDesc: 'Highlighted across feed & coverage views',
    sourceHealthTitle: 'Live Source Health',
    sourceHealthAction: 'Inspect all feeds',
    plansTitle: 'Subscription Tiers',
    plansSubtitle: 'Transparent roadmap pricing — simulation only',
    simulationBanner:
      'Hackathon MVP Simulation — 0 ETB charged. No real payment, OTP, or wallet debit occurs.',
    tierFree: 'Free',
    tierPro: 'Pro Briefing',
    tierEnterprise: 'Enterprise Monitor',
    currentPlan: 'Current',
    featured: 'Featured',
    teams: 'Teams',
    previewTelebirr: 'Preview Telebirr',
    previewChapa: 'Preview Chapa',
    switchFree: 'Switch to Free',
    activeStatus: (provider) => `Pro Preview active (${provider})`,
    enterpriseNote: 'Roadmap tier for banks, brokers & research desks. Post-MVP rollout.',
    aboutTitle: 'About Zena Brief',
    aboutBody:
      'Zena Brief is a bilingual Ethiopian news discovery platform — not a news publisher. Every brief links directly to original reporting.',
    privacyTitle: 'Privacy',
    privacyBody:
      'Only your Telegram display name and reading preferences are stored locally and optionally in Telegram CloudStorage. Zero ad tracking.',
    transparencyFooter:
      'Public sources only · snippets capped at 180 chars · no paywall bypass · direct publisher attribution',
  },
  proof: {
    formulaLabel: 'Outlets × 3 + Official + Recency = Total',
    outletRow: (count) => `${count} ${count === 1 ? 'outlet' : 'outlets'} × 3`,
    officialBonusRow: 'Official regulator bonus',
    recencyRow: 'Recency weight',
    totalRow: 'Total score',
    confidenceHigh: 'High confidence — corroborated across multiple independent outlets.',
    confidenceMedium: 'Cross-checked — verified by a second outlet or official regulator.',
    confidenceSingle: 'Single source — treat as developing until corroborated.',
  },
  empty: {
    searchTitle: 'No matching stories',
    searchBody: (query) => `Nothing in the current brief matches "${query}".`,
    filterTitle: 'No stories for these filters',
    filterBody: 'Try another topic or switch back to all languages.',
    forYouTitle: 'Follow topics to build your feed',
    forYouBody: 'Pick sectors or regulators in Discover to see personalized coverage here.',
    forYouCta: 'Open Discover',
    errorTitle: 'Could not reach the news desk',
    errorBody: 'Check your connection and retry to pull the latest Ethiopian feeds.',
    retry: 'Retry',
    resetFilters: 'Clear filters',
    askAbout: (query) => `Ask Zena about "${query}"`,
    browseAll: 'Browse Top stories',
  },
  ask: {
    title: 'Ask Zena',
    subtitle: 'Grounded intelligence from indexed Ethiopian coverage',
    groundingNotice:
      'Answers are strictly grounded in recent collected stories and official releases — never outside speculation.',
    placeholder: 'Ask about NBE, ESX, fuel, telecom, policy...',
    submit: 'Send question',
    thinking: 'Checking recent sources...',
    quotaFree: (left, limit) => `${left}/${limit} free today`,
    quotaPro: 'Pro Unlimited',
    quotaReached: 'Daily free limit reached. Activate Pro Preview in Settings for unlimited asks.',
    quotaReachedCta: 'Open Settings',
    examplesTitle: 'Suggested questions',
    examples: [
      'Any new directives from NBE today?',
      'What happened on the ESX or ECMA this week?',
      'Latest Ethiopian telecom or banking updates?',
      'Summarize today’s top business stories.',
    ],
    notCoveredTitle: 'Not covered in recent collected stories.',
    notCoveredBody:
      'No verified publisher report in the current feed addresses this question. Zena Brief will not speculate.',
    browseDiscover: 'Browse coverage in Discover',
    sourcesTitle: 'Supporting Sources',
    citationHint: 'Select inline citation numbers to jump to the matching source report.',
    copyBrief: 'Copy brief',
    copied: 'Copied',
    clear: 'Clear',
    errorText: 'Could not answer right now. Please try again shortly.',
    rateLimitText: 'Too many requests. Please wait a moment and try again.',
    corpusNote: (count) => `${count} indexed items`,
  },
  checkout: {
    title: 'Simulated Checkout',
    subtitle: 'Sandbox preview of Ethiopian payment rails',
    sandboxBanner: 'Sandbox preview — 0 ETB charged today. No payment leaves your wallet.',
    providerTelebirr: 'Telebirr',
    providerChapa: 'Chapa',
    planLabel: 'Plan',
    planName: 'Pro Briefing',
    plannedRateLabel: 'Planned rate',
    plannedRateValue: '200 ETB / mo',
    providerLabel: 'Provider',
    dueTodayLabel: '0 ETB charged today',
    dueTodayValue: '0 ETB',
    phoneLabel: 'Telebirr phone (optional mock input)',
    chapaLabel: 'Phone or email (optional mock input)',
    phonePlaceholder: '09XX XXX XXX (optional mock input)',
    confirm: 'Confirm Simulation',
    cancel: 'Cancel',
    disclaimer:
      'Hackathon MVP Simulation — 0 ETB charged. Production billing verifies Telegram initData HMAC on the server before activating.',
    activatedToast: 'Pro Preview activated — 0 ETB charged.',
  },
  nav: {
    home: 'Home',
    discover: 'Discover',
    ask: 'Ask Zena',
    saved: 'Saved',
  },
  common: {
    close: 'Close',
    back: 'Back',
    loading: 'Loading...',
    error: 'Something went wrong',
    copy: 'Copy',
    copied: 'Copied',
  },
};

const AM_COPY: Copy = {
  brand: {
    name: 'ዜና ብሪፍ',
    otherName: 'Zena Brief',
    tagline: 'ከርዕሰ ዜናዎች ባሻገር ይረዱ',
  },
  header: {
    searchToggle: 'ዜና ይፈልጉ',
    searchPlaceholder: 'ርዕስ፣ NBE፣ ምንዛሪ ይፈልጉ...',
    clearSearch: 'ፍለጋ አጽዳ',
    langToggle: 'EN',
    refresh: 'ምንጮችን አድስ',
    refreshing: 'በማደስ ላይ...',
    profileAria: 'መገለጫ እና ቅንብሮች',
    sourcesLive: (live, total) => `${live}/${total} ቀጥታ`,
  },
  masthead: {
    briefingTitle: 'የዛሬው የዜና ማጠቃለያ',
    editionTop5: 'ዋና 5',
    editionAll: 'ሁሉም',
    editionForYou: 'ለእርስዎ',
    editionSaved: 'የተቀመጡ',
    updatedAt: (time) => `የተዘመነው ${time}`,
    staleNotice: 'ምንጮች እንደገና እስኪገናኙ የተቀመጠ እትም እየታየ ነው።',
    refreshFailedNotice: 'ማደስ አልተቻለም — የመጨረሻው የተቀመጠ እትም እየታየ ነው።',
    sourcesBtn: 'ምንጮች',
    bilingualTag: 'EN እና አማ',
  },
  sourceHealth: {
    title: 'የምንጮች ሁኔታ',
    subtitle: (live, total) => `ከ${total} ይፋዊ ምንጮች ${live} ምላሽ እየሰጡ ነው`,
    close: 'የምንጮች ሁኔታ ዝጋ',
    statusLive: 'ቀጥታ',
    statusFallback: 'ተጠባባቂ',
    statusOffline: 'ጠፍቷል',
    officialTag: 'ይፋዊ',
    itemsCount: (count) => (count === 1 ? '1 ዜና' : `${count} ዜናዎች`),
    latencyMs: (ms) => `${Math.round(ms)} ms`,
    empty: 'እስካሁን የምንጭ መረጃ የለም።',
    storageUpstash: 'Upstash Redis',
    storageMemory: 'ጊዜያዊ መሸጎጫ',
  },
  filters: {
    topicAria: 'በርዕስ አጣራ',
    langAria: 'በቋንቋ አጣራ',
    topics: {
      all: 'ዋና ዜናዎች',
      official: 'ይፋዊ',
      markets: 'ገበያ',
      business: 'ቢዝነስ',
      politics: 'ፖለቲካ',
      society: 'ማህበረሰብ',
      other: 'ሌላ',
    },
    topicDescs: {
      markets: 'ምንዛሪ፣ ባንክ፣ ESX እና የካፒታል ገበያ',
      business: 'ኩባንያዎች፣ ንግድ፣ ቴሌኮም እና ስታርትአፕ',
      politics: 'ፖሊሲ፣ ፓርላማ እና የህዝብ ጉዳዮች',
      society: 'ትምህርት፣ መሠረተ ልማት እና ማህበረሰብ',
      other: 'አጠቃላይ ሀገራዊ እና ክልላዊ ዘገባዎች',
    },
    langs: {
      all: 'ሁሉም ቋንቋ',
      en: 'EN',
      am: 'አማ',
    },
    clear: 'አጽዳ',
  },
  story: {
    topPick: 'ዋና ዜና',
    officialBadge: 'ይፋዊ',
    singleSource: 'ነጠላ ምንጭ',
    sourcesCount: (count) => (count === 1 ? '1 ምንጭ' : `${count} ምንጮች`),
    fullCoverage: (count) => `ሙሉ ሽፋን (${count})`,
    moreOutlets: (count) => `+${count}`,
    openArticle: 'ዋናውን አንብብ',
    readOn: (source) => `በ${source} አንብብ`,
    share: 'አጋራ',
    save: 'አስቀምጥ',
    saved: 'ተቀምጧል',
    whyRanked: 'የደረጃ ስሌት',
    summaryAi: 'የዜና ማጠቃለያ',
    summaryCarried: 'የተቀመጠ AI ማጠቃለያ',
    summaryExcerpt: 'የዘገባ ቅንጫቢ',
    regulatorsLabel: 'ተቆጣጣሪ',
    alsoCoveredBy: 'በተጨማሪ የዘገቡ',
    askAboutStory: 'ዜናን ጠይቅ',
    fromFollowed: 'የሚከተሉት',
  },
  detail: {
    headerTitle: 'ሙሉ ሽፋን',
    coverageHeading: 'የዚህ ዜና ሽፋን',
    publishersCount: (count) => (count === 1 ? '1 ምንጭ' : `${count} ምንጮች`),
    groundedNote: 'ከተገናኙ ዋና ዘገባዎች ብቻ የተጠናቀረ።',
    filterAll: (count) => `ሁሉም (${count})`,
    filterEn: (count) => `EN (${count})`,
    filterAm: (count) => `አማርኛ (${count})`,
    rankingHeading: 'ይህ ዜና እዚህ ደረጃ ላይ የቀረበበት ምክንያት',
    emptyPaneTitle: 'ሙሉ ሽፋን ለማየት ዜና ይምረጡ',
    emptyPaneBody:
      'የእንግሊዝኛ እና የአማርኛ ርዕሶችን ያወዳድሩ፣ ይፋዊ የተቆጣጣሪ መግለጫዎችን ያረጋግጡ፣ የደረጃ ስሌቱንም ይመልከቱ።',
    askHandoff: 'ስለዚህ ዜና ዜናን ይጠይቁ',
    alsoIn: (lang) => `በ${lang}ም ተዘግቧል`,
  },
  discover: {
    title: 'ያግኙ',
    subtitle: 'ርዕሶች፣ ተቆጣጣሪዎች እና የተረጋገጡ ምንጮች',
    searchPlaceholder: 'ርዕስ፣ ምንጭ ወይም ክስተት ይፈልጉ...',
    matchesCount: (count) => (count === 1 ? '1 ውጤት' : `${count} ውጤቶች`),
    topicsTitle: 'ርዕሶች እና ዘርፎች',
    topicsSubtitle: 'የእርስዎን ማጠቃለያ ለማስተካከል ርዕሶችን ይከተሉ',
    regulatorsTitle: 'የተቆጣጣሪዎች ክትትል',
    regulatorsSubtitle: 'ከNBE፣ ECMA እና ESX የወጡ ይፋዊ መግለጫዎች',
    clustersTitle: 'በበርካታ ምንጮች የተዘገቡ',
    clustersSubtitle: 'በምንጮች መካከል የተረጋገጡ ዜናዎች',
    sourcesTitle: 'የተረጋገጡ ምንጮች ዝርዝር',
    sourcesSubtitle: (live, total) => `${live}/${total} ቀጥታ ይፋዊ ምንጮች`,
    follow: 'ተከተል',
    following: 'እየተከተሉ',
    compare: 'አወዳድር',
    viewAll: 'በዜናው ክፈት',
    noMatches: (query) => `ከ"${query}" ጋር የሚዛመድ ዜና ወይም ምንጭ አልተገኘም።`,
    clearSearch: 'ፍለጋ አጽዳ',
  },
  saved: {
    title: 'የተቀመጡ ዜናዎች',
    subtitle: 'የማንበቢያ ዝርዝርዎ',
    countLabel: (count) => (count === 1 ? '1 ዜና' : `${count} ዜናዎች`),
    searchPlaceholder: 'የተቀመጡ ዜናዎችን አጣራ...',
    emptyTitle: 'የተቀመጠ ዜና የለም',
    emptyBody: 'በማንኛውም ዜና ላይ ያለውን የማስቀመጫ ምልክት በመጫን በቴሌግራም መሳሪያዎችዎ በኋላ ያንብቡ።',
    browseHome: 'የመነሻ ዜናዎችን እይ',
    removedToast: 'ከተቀመጡ ተወግዷል',
    savedToast: 'ወደ ማንበቢያ ዝርዝር ተቀምጧል',
    undo: 'መልስ',
    unsave: 'ማስቀመጫ አንሳ',
  },
  profile: {
    title: 'መገለጫ እና ቅንብሮች',
    subtitle: 'ምርጫዎች እና ግልጽነት',
    readerFallback: 'የቴሌግራም አንባቢ',
    connectedTg: (username) =>
      username ? `በቴሌግራም የተገናኘ · @${username}` : 'በቴሌግራም የተገናኘ',
    browserGuest: 'የእንግዳ ብራውዘር ክፍለ ጊዜ · መግባት አያስፈልግም',
    languageTitle: 'የንባብ ቋንቋ',
    languageDesc: 'የመተግበሪያ ቋንቋ እና ነባሪ ማጠቃለያ',
    appearanceTitle: 'ገጽታ',
    appearanceDesc: 'ከቴሌግራም ገጽታ ጋር ያመሳስሉ ወይም ይምረጡ',
    themeSystem: 'ስርዓት',
    themeLight: 'ብሩህ',
    themeDark: 'ጨለማ',
    followedTopicsTitle: 'የሚከተሏቸው ርዕሶች',
    followedTopicsDesc: 'በ«ለእርስዎ» ማጣሪያ ውስጥ ይታያሉ',
    followedRegulatorsTitle: 'የሚከተሏቸው ተቆጣጣሪዎች',
    followedRegulatorsDesc: 'በዜናው እና በሙሉ ሽፋን ውስጥ ጎልተው ይታያሉ',
    sourceHealthTitle: 'የምንጮች ቀጥታ ሁኔታ',
    sourceHealthAction: 'ሁሉንም ምንጮች እይ',
    plansTitle: 'የአገልግሎት እቅዶች',
    plansSubtitle: 'የታቀደ ዋጋ — የማሳያ ፍሰት ብቻ',
    simulationBanner:
      'የሃካቶን MVP ማሳያ — 0 ብር ይከፈላል። ምንም እውነተኛ ክፍያ፣ OTP ወይም የሂሳብ ቅነሳ አይካሄድም።',
    tierFree: 'ነጻ',
    tierPro: 'ፕሮ ማጠቃለያ',
    tierEnterprise: 'ኢንተርፕራይዝ ክትትል',
    currentPlan: 'የአሁኑ',
    featured: 'ተመራጭ',
    teams: 'ለቡድኖች',
    previewTelebirr: 'Telebirr ሙከራ',
    previewChapa: 'Chapa ሙከራ',
    switchFree: 'ወደ ነጻ ተመለስ',
    activeStatus: (provider) => `ፕሮ ማሳያ ንቁ ነው (${provider})`,
    enterpriseNote: 'ለባንኮች፣ ደላሎች እና የምርምር ቡድኖች የታቀደ እቅድ።',
    aboutTitle: 'ስለ ዜና ብሪፍ',
    aboutBody:
      'ዜና ብሪፍ የኢትዮጵያ ሁለት-ቋንቋ የዜና መፈለጊያ መድረክ ነው — አሳታሚ አይደለም። እያንዳንዱ ማጠቃለያ ወደ ዋናው ዘገባ በቀጥታ ይመራል።',
    privacyTitle: 'ግላዊነት',
    privacyBody:
      'የቴሌግራም መጠሪያ ስምዎ እና የንባብ ምርጫዎችዎ ብቻ በመሳሪያዎ ወይም በTelegram CloudStorage ይቀመጣሉ። ምንም የማስታወቂያ ክትትል የለም።',
    transparencyFooter:
      'ይፋዊ ምንጮች ብቻ · እስከ 180 ፊደላት ቅንጫቢ · ምንም የክፍያ ግድግዳ ማለፍ የለም · ቀጥተኛ የምንጭ ጥቅስ',
  },
  proof: {
    formulaLabel: 'ምንጮች × 3 + ይፋዊ + ቅርብነት = ነጥብ',
    outletRow: (count) => (count === 1 ? '1 ምንጭ × 3' : `${count} ምንጮች × 3`),
    officialBonusRow: 'የይፋዊ ተቆጣጣሪ ቦነስ',
    recencyRow: 'የቅርብነት ክብደት',
    totalRow: 'ጠቅላላ ነጥብ',
    confidenceHigh: 'ከፍተኛ እምነት — በበርካታ ነጻ ምንጮች የተረጋገጠ።',
    confidenceMedium: 'ተረጋግጧል — በሁለተኛ ምንጭ ወይም በይፋዊ ተቆጣጣሪ የተደገፈ።',
    confidenceSingle: 'ነጠላ ምንጭ — ተጨማሪ ማረጋገጫ እስኪገኝ በጥንቃቄ ያንብቡ።',
  },
  empty: {
    searchTitle: 'ተዛማጅ ዜና አልተገኘም',
    searchBody: (query) => `በአሁኑ ዜና ውስጥ ከ"${query}" ጋር የሚዛመድ አልተገኘም።`,
    filterTitle: 'በዚህ ማጣሪያ ዜና የለም',
    filterBody: 'ሌላ ርዕስ ይምረጡ ወይም ወደ ሁሉም ቋንቋ ይመለሱ።',
    forYouTitle: 'ማጠቃለያዎን ለመገንባት ርዕሶችን ይከተሉ',
    forYouBody: 'በእርስዎ ፍላጎት የተመረጠ ዜና ለማየት በ«ያግኙ» ውስጥ ዘርፎችን ወይም ተቆጣጣሪዎችን ይምረጡ።',
    forYouCta: 'ያግኙን ክፈት',
    errorTitle: 'ዜናውን ማግኘት አልተቻለም',
    errorBody: 'ግንኙነትዎን ያረጋግጡና የቅርብ ጊዜ ዜናዎችን ለማግኘት እንደገና ይሞክሩ።',
    retry: 'እንደገና ሞክር',
    resetFilters: 'ማጣሪያ አጽዳ',
    askAbout: (query) => `ስለ "${query}" ዜናን ጠይቅ`,
    browseAll: 'ዋና ዜናዎችን እይ',
  },
  ask: {
    title: 'ዜናን ይጠይቁ',
    subtitle: 'በተሰበሰቡ የኢትዮጵያ ዜናዎች ላይ የተመሰረተ መልስ',
    groundingNotice:
      'መልሶች በቅርብ ጊዜ በተሰበሰቡ ዜናዎች እና ይፋዊ መግለጫዎች ላይ ብቻ የተመሰረቱ ናቸው — ከውጭ ግምት የለም።',
    placeholder: 'ስለ NBE፣ ESX፣ ነዳጅ፣ ቴሌኮም ይጠይቁ...',
    submit: 'ጥያቄ ላክ',
    thinking: 'የቅርብ ምንጮችን በመፈተሽ ላይ...',
    quotaFree: (left, limit) => `ዛሬ ${left}/${limit} ነጻ`,
    quotaPro: 'ፕሮ ያልተገደበ',
    quotaReached: 'የዛሬው ነጻ ገደብ ተጠናቋል። ላልተገደበ ጥያቄ በቅንብሮች ውስጥ ፕሮ ማሳያን ያንቁ።',
    quotaReachedCta: 'ቅንብሮችን ክፈት',
    examplesTitle: 'ምሳሌ ጥያቄዎች',
    examples: [
      'ዛሬ ከNBE አዲስ መመሪያ ወጥቷል?',
      'በESX ወይም ECMA ላይ የቅርብ ጊዜ ዜና ምንድን ነው?',
      'በቴሌኮም ወይም ባንክ ዘርፍ ምን አዲስ ነገር አለ?',
      'የዛሬ ዋና የቢዝነስ ዜናዎችን አጠቃልልልኝ።',
    ],
    notCoveredTitle: 'በቅርብ ጊዜ በተሰበሰቡ ዜናዎች ውስጥ አልተሸፈነም።',
    notCoveredBody: 'በአሁኑ ዜና ውስጥ ይህን ጥያቄ የሚመልስ የተረጋገጠ ምንጭ የለም። ዜና ብሪፍ አይገምትም።',
    browseDiscover: 'በ«ያግኙ» ውስጥ ሽፋኑን እይ',
    sourcesTitle: 'የተጠቀሱ ምንጮች',
    citationHint: 'ወደ ተዛማጅ ምንጭ ዘገባ ለመዝለል የቁጥር ምልክቶቹን ይጫኑ።',
    copyBrief: 'ማጠቃለያ ቅዳ',
    copied: 'ተቀድቷል',
    clear: 'አጽዳ',
    errorText: 'አሁን መልስ መስጠት አልተቻለም። እባክዎ ትንሽ ቆይተው ይሞክሩ።',
    rateLimitText: 'በጣም ብዙ ጥያቄዎች ተልከዋል። እባክዎ ትንሽ ቆይተው ይሞክሩ።',
    corpusNote: (count) => `${count} ዘገባዎች`,
  },
  checkout: {
    title: 'የክፍያ ማሳያ',
    subtitle: 'የኢትዮጵያ የክፍያ መንገዶች ሙከራ',
    sandboxBanner: 'ማሳያ ብቻ — ዛሬ 0 ብር ይከፈላል። ምንም እውነተኛ ክፍያ አይካሄድም።',
    providerTelebirr: 'ቴሌብር (Telebirr)',
    providerChapa: 'ቻፓ (Chapa)',
    planLabel: 'እቅድ',
    planName: 'ፕሮ ማጠቃለያ',
    plannedRateLabel: 'የታቀደ ዋጋ',
    plannedRateValue: '200 ብር / ወር',
    providerLabel: 'የክፍያ መንገድ',
    dueTodayLabel: 'ዛሬ የሚከፈል',
    dueTodayValue: '0 ብር',
    phoneLabel: 'ስልክ ቁጥር (አማራጭ የሙከራ ግቤት)',
    chapaLabel: 'ስልክ ወይም ኢሜይል (አማራጭ የሙከራ ግቤት)',
    phonePlaceholder: '09XX XXX XXX (አማራጭ የሙከራ ግቤት)',
    confirm: 'ማሳያውን አረጋግጥ',
    cancel: 'ሰርዝ',
    disclaimer:
      'የሃካቶን MVP ማሳያ — 0 ብር ይከፈላል። በእውነተኛ ክፍያ ጊዜ Telegram initData HMAC በሰርቨር ይረጋገጣል።',
    activatedToast: 'ፕሮ ማሳያ ነቅቷል — 0 ብር ይከፈላል።',
  },
  nav: {
    home: 'መነሻ',
    discover: 'ያግኙ',
    ask: 'ዜናን ይጠይቁ',
    saved: 'የተቀመጡ',
  },
  common: {
    close: 'ዝጋ',
    back: 'ተመለስ',
    loading: 'በመጫን ላይ...',
    error: 'ችግር አጋጥሟል',
    copy: 'ቅዳ',
    copied: 'ተቀድቷል',
  },
};

export const COPY: Record<Lang, Copy> = {
  en: EN_COPY,
  am: AM_COPY,
};

export function getCopy(ui: Lang): Copy {
  return COPY[ui] ?? EN_COPY;
}

/**
 * Honest clustering label derived strictly from runtime API metadata —
 * never hardcodes an unverified model version.
 */
export function groupingLabel(
  grouping: 'gemini' | 'basic',
  model?: string,
  cachedAt?: string,
  ui: Lang = 'en',
): string {
  const cleanModel = model?.trim();
  let base: string;
  if (grouping === 'gemini') {
    if (ui === 'am') {
      base = cleanModel ? `በ${cleanModel} የተደራጀ` : 'በAI የተደራጀ';
    } else {
      base = cleanModel ? `${cleanModel} clustering` : 'AI-assisted clustering';
    }
  } else {
    base = ui === 'am' ? 'በቃላት ትስስር የተደራጀ' : 'Keyword grouping';
  }

  if (cachedAt?.trim()) {
    return `${base}${ui === 'am' ? ' (ከመሸጎጫ)' : ' (cached)'}`;
  }
  return base;
}

/** Honest answer-mode badge for Ask Zena responses. */
export function askModeLabel(
  mode: 'gemini' | 'fallback',
  modelUsed?: string,
  ui: Lang = 'en',
): string {
  const cleanModel = modelUsed?.trim();
  if (mode === 'gemini') {
    if (ui === 'am') {
      return cleanModel ? `በAI የተደገፈ (${cleanModel})` : 'በAI የተደገፈ';
    }
    return cleanModel ? `AI-grounded (${cleanModel})` : 'AI-grounded';
  }
  return ui === 'am' ? 'የቃላት ፍለጋ (fallback)' : 'Keyword fallback';
}
