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
    sourcesLive: (live: number, total: number) => string;
  };
  masthead: {
    editionTop5: string;
    editionAll: string;
    editionSaved: string;
    updatedAt: (time: string) => string;
    staleNotice: string;
    sourcesBtn: string;
    followAlerts: string;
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
    outletsCount: (count: number) => string;
    moreOutlets: (count: number) => string;
    openArticle: string;
    share: string;
    save: string;
    saved: string;
    whyRanked: string;
    summaryLabel: string;
    summaryAi: string;
    summaryCarried: string;
    regulatorsLabel: string;
    alsoCoveredBy: string;
  };
  proof: {
    title: string;
    close: string;
    formulaLabel: string;
    outletRow: (count: number) => string;
    officialBonusRow: string;
    recencyRow: string;
    totalRow: string;
    sourcesCovered: string;
    shareStory: string;
    openLead: string;
    confidenceHigh: string;
    confidenceMedium: string;
    confidenceSingle: string;
  };
  empty: {
    searchTitle: string;
    searchBody: (query: string) => string;
    filterTitle: string;
    filterBody: string;
    savedTitle: string;
    savedBody: string;
    errorTitle: string;
    errorBody: string;
    retry: string;
    resetFilters: string;
    askAbout: (query: string) => string;
    browseTop5: string;
  };
  ask: {
    title: string;
    subtitle: string;
    placeholder: string;
    submit: string;
    thinking: string;
    quotaLeft: (left: number, limit: number) => string;
    quotaReached: string;
    quotaReachedCta: string;
    examplesTitle: string;
    examples: readonly string[];
    notCoveredTitle: string;
    notCoveredBody: string;
    sourcesTitle: string;
    citationHint: string;
    copyBrief: string;
    copied: string;
    clear: string;
    errorText: string;
    corpusNote: (count: number) => string;
  };
  pro: {
    title: string;
    badge: string;
    subtitle: string;
    priceLabel: string;
    simulationBanner: string;
    benefitsTitle: string;
    benefits: ReadonlyArray<{ title: string; desc: string }>;
    followTitle: string;
    followDesc: string;
    activeStatus: (provider: string) => string;
    activateBtn: string;
    manageBtn: string;
    checkoutTitle: string;
    checkoutSubtitle: string;
    providerTelebirr: string;
    providerChapa: string;
    providerNote: string;
    phonePlaceholder: string;
    confirmSimulated: string;
    cancelBtn: string;
    resetPreview: string;
    simulationDisclaimer: string;
    activatedToast: string;
  };
  nav: {
    top5: string;
    all: string;
    saved: string;
    ask: string;
    pro: string;
  };
  common: {
    close: string;
    back: string;
    loading: string;
    error: string;
    copy: string;
    copied: string;
    shareViaBot: string;
  };
}

const EN_COPY: Copy = {
  brand: {
    name: 'Zena Brief',
    otherName: 'ዜና ብሪፍ',
    tagline: 'Ethiopian news & market desk',
  },
  header: {
    searchToggle: 'Search stories',
    searchPlaceholder: 'Search headlines, NBE, forex…',
    clearSearch: 'Clear search',
    langToggle: 'አማ',
    refresh: 'Refresh feed',
    refreshing: 'Refreshing…',
    sourcesLive: (live, total) => `${live}/${total} live`,
  },
  masthead: {
    editionTop5: 'Top 5 Brief',
    editionAll: 'All Coverage',
    editionSaved: 'Saved Stories',
    updatedAt: (time) => `Updated ${time} EAT`,
    staleNotice: 'Showing cached snapshot while sources reconnect.',
    sourcesBtn: 'Sources',
    followAlerts: 'Alerts',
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
    storageUpstash: 'Shared snapshot cache',
    storageMemory: 'In-memory snapshot',
  },
  filters: {
    topicAria: 'Filter by topic',
    langAria: 'Filter by language',
    topics: {
      all: 'All',
      official: 'Official',
      markets: 'Markets',
      business: 'Business',
      politics: 'Politics',
      society: 'Society',
      other: 'Other',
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
    outletsCount: (count) => (count === 1 ? '1 outlet' : `${count} outlets`),
    moreOutlets: (count) => `+${count}`,
    openArticle: 'Read source',
    share: 'Share',
    save: 'Save',
    saved: 'Saved',
    whyRanked: 'Why ranked',
    summaryLabel: 'Brief',
    summaryAi: 'AI summary',
    summaryCarried: 'Lead summary',
    regulatorsLabel: 'Regulator',
    alsoCoveredBy: 'Also covered by',
  },
  proof: {
    title: 'Why this story ranked here',
    close: 'Close ranking breakdown',
    formulaLabel: 'Outlets × 3 + Official + Recency = Score',
    outletRow: (count) => `${count} ${count === 1 ? 'outlet' : 'outlets'} × 3`,
    officialBonusRow: 'Official regulator bonus',
    recencyRow: 'Recency weight',
    totalRow: 'Total score',
    sourcesCovered: 'Sources covering this event',
    shareStory: 'Share on Telegram',
    openLead: 'Open lead report',
    confidenceHigh: 'High confidence — corroborated across multiple independent outlets.',
    confidenceMedium: 'Cross-checked — verified by a second outlet or official regulator.',
    confidenceSingle: 'Single source — treat as developing until corroborated.',
  },
  empty: {
    searchTitle: 'No matching stories',
    searchBody: (query) => `Nothing in the current brief matches “${query}”.`,
    filterTitle: 'No stories for these filters',
    filterBody: 'Try another topic or switch back to all languages.',
    savedTitle: 'No saved stories yet',
    savedBody: 'Bookmark any headline to read it later across your Telegram devices.',
    errorTitle: 'Could not reach the news desk',
    errorBody: 'Check your connection and retry to pull the latest Ethiopian feeds.',
    retry: 'Retry',
    resetFilters: 'Clear filters',
    askAbout: (query) => `Ask the News about “${query}”`,
    browseTop5: 'Browse Top 5',
  },
  ask: {
    title: 'Ask the News',
    subtitle: 'Answers strictly grounded in today’s live headlines and official releases.',
    placeholder: 'Ask about NBE, ESX, fuel, telecom, policy…',
    submit: 'Ask',
    thinking: 'Checking today’s sources…',
    quotaLeft: (left, limit) => `${left}/${limit} free asks today`,
    quotaReached: 'Daily free limit reached. Activate Pro Preview for unlimited asks.',
    quotaReachedCta: 'Open Pro Preview',
    examplesTitle: 'Try asking',
    examples: [
      'Any new directives from NBE today?',
      'What happened on the ESX or ECMA this week?',
      'Latest Ethiopian telecom or banking updates?',
      'Summarize today’s top business stories.',
    ],
    notCoveredTitle: 'Not covered in today’s brief',
    notCoveredBody: 'No verified source in the current feed addresses this question.',
    sourcesTitle: 'Cited sources',
    citationHint: 'Tap inline numbers like [1] to open the exact source report.',
    copyBrief: 'Copy brief',
    copied: 'Copied',
    clear: 'Clear',
    errorText: 'Could not answer right now. Please try again shortly.',
    corpusNote: (count) => `Grounded in ${count} live items`,
  },
  pro: {
    title: 'Zena Brief Pro',
    badge: 'Preview',
    subtitle: 'Built for Ethiopian founders, analysts, and market watchers.',
    priceLabel: 'ETB 299 / mo · preview',
    simulationBanner: 'Hackathon MVP Simulation — 0 ETB charged',
    benefitsTitle: 'Included in Pro Preview',
    benefits: [
      {
        title: 'Regulator alerts',
        desc: 'Follow NBE, ECMA, and ESX notices directly inside your brief.',
      },
      {
        title: 'Higher daily Ask quota',
        desc: 'Unlock expanded grounded Q&A across English and Amharic coverage.',
      },
      {
        title: 'Cross-outlet signal view',
        desc: 'Spot fast-developing market stories verified across multiple desks.',
      },
      {
        title: 'Morning brief sync',
        desc: 'Keep followed regulators and bookmarks synced across Telegram clients.',
      },
    ],
    followTitle: 'Followed regulators',
    followDesc: 'Select which official desks to highlight in your preview.',
    activeStatus: (provider) => `Pro Preview active (${provider})`,
    activateBtn: 'Try Pro Preview (0 ETB)',
    manageBtn: 'Manage preview',
    checkoutTitle: 'Simulated Checkout',
    checkoutSubtitle: 'Choose a local payment rail to test the flow.',
    providerTelebirr: 'Telebirr',
    providerChapa: 'Chapa',
    providerNote: 'No real payment, OTP, or wallet debit occurs.',
    phonePlaceholder: '09XX XXX XXX (optional mock input)',
    confirmSimulated: 'Activate Preview (0 ETB)',
    cancelBtn: 'Cancel',
    resetPreview: 'Deactivate preview',
    simulationDisclaimer:
      'Hackathon MVP Simulation — 0 ETB charged. Production billing verifies Telegram initData HMAC on the server before activating.',
    activatedToast: 'Pro Preview enabled — 0 ETB charged.',
  },
  nav: {
    top5: 'Top 5',
    all: 'All',
    saved: 'Saved',
    ask: 'Ask',
    pro: 'Pro',
  },
  common: {
    close: 'Close',
    back: 'Back',
    loading: 'Loading…',
    error: 'Something went wrong',
    copy: 'Copy',
    copied: 'Copied',
    shareViaBot: 'via @ZenaBriefBot',
  },
};

const AM_COPY: Copy = {
  brand: {
    name: 'ዜና ብሪፍ',
    otherName: 'Zena Brief',
    tagline: 'የኢትዮጵያ ዜና እና ገበያ ዴስክ',
  },
  header: {
    searchToggle: 'ዜና ይፈልጉ',
    searchPlaceholder: 'ርዕስ፣ NBE፣ ምንዛሪ ይፈልጉ…',
    clearSearch: 'ፍለጋ አጽዳ',
    langToggle: 'EN',
    refresh: 'ዜና አድስ',
    refreshing: 'በማደስ ላይ…',
    sourcesLive: (live, total) => `${live}/${total} ቀጥታ`,
  },
  masthead: {
    editionTop5: 'ዋና 5 ዜናዎች',
    editionAll: 'ሁሉም ሽፋን',
    editionSaved: 'የተቀመጡ ዜናዎች',
    updatedAt: (time) => `የተዘመነው ${time} EAT`,
    staleNotice: 'ምንጮች እንደገና እስኪገናኙ የተቀመጠ እትም እየታየ ነው።',
    sourcesBtn: 'ምንጮች',
    followAlerts: 'ማሳወቂያ',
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
    storageUpstash: 'የተጋራ መሸጎጫ',
    storageMemory: 'የጊዜያዊ ማህደረ ትውስታ መሸጎጫ',
  },
  filters: {
    topicAria: 'በርዕስ አጣራ',
    langAria: 'በቋንቋ አጣራ',
    topics: {
      all: 'ሁሉም',
      official: 'ይፋዊ',
      markets: 'ገበያ',
      business: 'ቢዝነስ',
      politics: 'ፖለቲካ',
      society: 'ማህበረሰብ',
      other: 'ሌላ',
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
    outletsCount: (count) => (count === 1 ? '1 ምንጭ' : `${count} ምንጮች`),
    moreOutlets: (count) => `+${count}`,
    openArticle: 'ምንጩን ክፈት',
    share: 'አጋራ',
    save: 'አስቀምጥ',
    saved: 'ተቀምጧል',
    whyRanked: 'የደረጃ ስሌት',
    summaryLabel: 'ማጠቃለያ',
    summaryAi: 'የAI ማጠቃለያ',
    summaryCarried: 'ከዋናው ዘገባ',
    regulatorsLabel: 'ተቆጣጣሪ',
    alsoCoveredBy: 'በተጨማሪ የዘገቡ',
  },
  proof: {
    title: 'ይህ ዜና እዚህ ደረጃ ላይ የቀረበበት ምክንያት',
    close: 'የደረጃ ስሌቱን ዝጋ',
    formulaLabel: 'ምንጮች × 3 + ይፋዊ + ቅርብነት = ነጥብ',
    outletRow: (count) => (count === 1 ? '1 ምንጭ × 3' : `${count} ምንጮች × 3`),
    officialBonusRow: 'የይፋዊ ተቆጣጣሪ ቦነስ',
    recencyRow: 'የቅርብነት ክብደት',
    totalRow: 'ጠቅላላ ነጥብ',
    sourcesCovered: 'ይህን ጉዳይ የዘገቡ ምንጮች',
    shareStory: 'በቴሌግራም አጋራ',
    openLead: 'ዋናውን ዘገባ ክፈት',
    confidenceHigh: 'ከፍተኛ እምነት — በበርካታ ነጻ ምንጮች የተረጋገጠ።',
    confidenceMedium: 'ተረጋግጧል — በሁለተኛ ምንጭ ወይም በይፋዊ ተቆጣጣሪ የተደገፈ።',
    confidenceSingle: 'ነጠላ ምንጭ — ተጨማሪ ማረጋገጫ እስኪገኝ በጥንቃቄ ያንብቡ።',
  },
  empty: {
    searchTitle: 'ተዛማጅ ዜና አልተገኘም',
    searchBody: (query) => `በአሁኑ ዜና ውስጥ «${query}»ን የሚመስል አልተገኘም።`,
    filterTitle: 'በዚህ ማጣሪያ ዜና የለም',
    filterBody: 'ሌላ ርዕስ ይምረጡ ወይም ወደ ሁሉም ቋንቋ ይመለሱ።',
    savedTitle: 'የተቀመጠ ዜና የለም',
    savedBody: 'ማንኛውንም ርዕስ አስቀምጠው በቴሌግራም መሳሪያዎችዎ በኋላ ያንብቡ።',
    errorTitle: 'ዜናውን ማግኘት አልተቻለም',
    errorBody: 'ግንኙነትዎን ያረጋግጡና የቅርብ ጊዜ ዜናዎችን ለማግኘት እንደገና ይሞክሩ።',
    retry: 'እንደገና ሞክር',
    resetFilters: 'ማጣሪያ አጽዳ',
    askAbout: (query) => `ስለ «${query}» ዜናውን ጠይቅ`,
    browseTop5: 'ዋና 5 እይ',
  },
  ask: {
    title: 'ዜናውን ጠይቅ',
    subtitle: 'መልሶች ሙሉ በሙሉ በዛሬው ቀጥታ ዜና እና ይፋዊ መግለጫዎች ላይ የተመሰረቱ ናቸው።',
    placeholder: 'ስለ NBE፣ ESX፣ ነዳጅ፣ ቴሌኮም ይጠይቁ…',
    submit: 'ጠይቅ',
    thinking: 'የዛሬ ምንጮችን በመፈተሽ ላይ…',
    quotaLeft: (left, limit) => `ዛሬ ${left}/${limit} ነጻ ጥያቄ ቀርቷል`,
    quotaReached: 'የዛሬው ነጻ ገደብ ተጠናቋል። ፕሮ ማሳያን በማንቃት ይቀጥሉ።',
    quotaReachedCta: 'ፕሮ ማሳያ ክፈት',
    examplesTitle: 'ምሳሌ ጥያቄዎች',
    examples: [
      'ዛሬ ከNBE አዲስ መመሪያ ወጥቷል?',
      'በESX ወይም ECMA ላይ የቅርብ ጊዜ ዜና ምንድን ነው?',
      'በቴሌኮም ወይም ባንክ ዘርፍ ምን አዲስ ነገር አለ?',
      'የዛሬ ዋና የቢዝነስ ዜናዎችን አጠቃልልልኝ።',
    ],
    notCoveredTitle: 'በዛሬው ዜና ውስጥ አልተገኘም',
    notCoveredBody: 'በአሁኑ ዜና ውስጥ ይህን ጥያቄ የሚመልስ የተረጋገጠ ምንጭ የለም።',
    sourcesTitle: 'የተጠቀሱ ምንጮች',
    citationHint: 'ምንጩን በቀጥታ ለመክፈት እንደ [1] ያሉ ቁጥሮችን ይጫኑ።',
    copyBrief: 'ማጠቃለያ ቅዳ',
    copied: 'ተቀድቷል',
    clear: 'አጽዳ',
    errorText: 'አሁን መልስ መስጠት አልተቻለም። እባክዎ ትንሽ ቆይተው ይሞክሩ።',
    corpusNote: (count) => `በ${count} ቀጥታ ዘገባዎች ላይ የተመሰረተ`,
  },
  pro: {
    title: 'ዜና ብሪፍ ፕሮ',
    badge: 'ማሳያ',
    subtitle: 'ለኢትዮጵያ ስራ ፈጣሪዎች፣ ተንታኞች እና የገበያ ተከታታዮች የተዘጋጀ።',
    priceLabel: '299 ብር / በወር · ማሳያ',
    simulationBanner: 'የሃካቶን MVP ማሳያ — 0 ብር አይከፈልም',
    benefitsTitle: 'በፕሮ ማሳያ ውስጥ የተካተቱ',
    benefits: [
      {
        title: 'የተቆጣጣሪ ማሳወቂያዎች',
        desc: 'የNBE፣ ECMA እና ESX መግለጫዎችን በቀጥታ ይከታተሉ።',
      },
      {
        title: 'ሰፊ የጥያቄ ገደብ',
        desc: 'በእንግሊዝኛ እና በአማርኛ ዜና ላይ ተጨማሪ ጥያቄዎችን ይጠይቁ።',
      },
      {
        title: 'የምንጮች ንጽጽር',
        desc: 'በበርካታ ምንጮች የተረጋገጡ የገበያ ዜናዎችን በፍጥነት ይለዩ።',
      },
      {
        title: 'የመሳሪያ ማመሳሰል',
        desc: 'የተከተሏቸውን ተቆጣጣሪዎች እና የተቀመጡ ዜናዎች በቴሌግራም ያመሳስሉ።',
      },
    ],
    followTitle: 'የሚከተሏቸው ተቆጣጣሪዎች',
    followDesc: 'በማሳያው ውስጥ ጎልተው እንዲታዩ የሚፈልጓቸውን ይፋዊ ምንጮች ይምረጡ።',
    activeStatus: (provider) => `ፕሮ ማሳያ ንቁ ነው (${provider})`,
    activateBtn: 'ፕሮ ማሳያ ሞክር (0 ብር)',
    manageBtn: 'ማሳያ አስተዳድር',
    checkoutTitle: 'የክፍያ ማሳያ',
    checkoutSubtitle: 'ፍሰቱን ለመሞከር የአካባቢ የክፍያ መንገድ ይምረጡ።',
    providerTelebirr: 'ቴሌብር (Telebirr)',
    providerChapa: 'ቻፓ (Chapa)',
    providerNote: 'ምንም እውነተኛ ክፍያ፣ OTP ወይም የሂሳብ ቅነሳ አይካሄድም።',
    phonePlaceholder: '09XX XXX XXX (አማራጭ የሙከራ ግቤት)',
    confirmSimulated: 'ማሳያውን አንቃ (0 ብር)',
    cancelBtn: 'ሰርዝ',
    resetPreview: 'ማሳያውን አጥፋ',
    simulationDisclaimer:
      'የሃካቶን MVP ማሳያ — 0 ብር አይከፈልም። በእውነተኛ ክፍያ ጊዜ Telegram initData HMAC በሰርቨር ይረጋገጣል።',
    activatedToast: 'ፕሮ ማሳያ ነቅቷል — 0 ብር አይከፈልም።',
  },
  nav: {
    top5: 'ዋና 5',
    all: 'ሁሉም',
    saved: 'የተቀመጡ',
    ask: 'ጠይቅ',
    pro: 'ፕሮ',
  },
  common: {
    close: 'ዝጋ',
    back: 'ተመለስ',
    loading: 'በመጫን ላይ…',
    error: 'ችግር አጋጥሟል',
    copy: 'ቅዳ',
    copied: 'ተቀድቷል',
    shareViaBot: 'በ @ZenaBriefBot',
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

/** Honest answer-mode badge for Ask the News responses. */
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
