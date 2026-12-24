import type { Lang } from './sources';

export const UI = {
  en: {
    hello: 'Hello', top: 'Top 5 Briefing', all: 'All Stories', allSectors: 'All', official: 'Official',
    read: 'Read Original ↗', share: 'Share to Telegram', drawer: 'Sources & AI Verification',
    reported: (n: number) => (n === 1 ? 'Reported by 1 source' : `Reported by ${n} sources`),
    ai: 'AI summary', original: 'Publisher’s own text', why: 'Why these are grouped',
    score: 'Rank score', from: 'sources', officialPoints: 'official', recency: 'recency',
    live: (n: number, t: number) => `Live from ${n}/${t} Ethiopian sources`,
    updated: 'Updated', refresh: 'Refresh now', refreshing: 'Fetching and grouping news…',
    refreshFailed: 'Refresh failed. The stories below are from the last update.',
    empty: 'No stories here yet. Try All Stories.', error: 'Could not load the feed.', retry: 'Try again', loading: 'Loading news',
    sectors: { banking: 'Banking', tech: 'Tech', policy: 'Policy', economy: 'Economy', general: 'General' },
  },
  am: {
    hello: 'ሰላም', top: 'ዋና 5 ዜናዎች', all: 'ሁሉም ዜናዎች', allSectors: 'ሁሉም', official: 'ይፋዊ',
    read: 'ዋናውን ያንብቡ ↗', share: 'በቴሌግራም አጋራ', drawer: 'ምንጮችና የAI ማረጋገጫ',
    reported: (n: number) => (n === 1 ? '1 ምንጭ ዘግቦታል' : `${n} ምንጮች ዘግበውታል`),
    ai: 'በAI የተጠቃለለ', original: 'የአሳታሚው ጽሑፍ', why: 'አብረው የተመደቡበት ምክንያት',
    score: 'የደረጃ ነጥብ', from: 'ምንጮች', officialPoints: 'ይፋዊ', recency: 'አዲስነት',
    live: (n: number, t: number) => `ከ${t} የኢትዮጵያ ምንጮች ${n}ቱ እየሰሩ ነው`,
    updated: 'የታደሰው', refresh: 'አሁን አድስ', refreshing: 'ዜና በማምጣትና በማደራጀት ላይ…',
    refreshFailed: 'ማደስ አልተቻለም። ከታች ያሉት ካለፈው ዝማኔ ናቸው።',
    empty: 'እዚህ ገና ዜና የለም። “ሁሉም ዜናዎች”ን ይሞክሩ።', error: 'ዜናውን መጫን አልተቻለም።', retry: 'እንደገና ይሞክሩ', loading: 'ዜና በመጫን ላይ',
    sectors: { banking: 'ባንክ', tech: 'ቴክኖሎጂ', policy: 'ፖሊሲ', economy: 'ኢኮኖሚ', general: 'አጠቃላይ' },
  },
} as const;

export function relativeTime(iso: string, lang: Lang): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const [value, unit]: [number, Intl.RelativeTimeFormatUnit] =
    minutes < 60 ? [minutes, 'minute']
    : minutes < 1440 ? [Math.floor(minutes / 60), 'hour']
    : [Math.floor(minutes / 1440), 'day'];
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-value, unit);
}

// ---- Phase 4 labels ----
export const P4 = {
  en: {
    follow: 'Follow What Matters', mine: 'My Briefing', pill: 'Pro / B2B Alerts', title: 'Zena Brief plans', close: 'Close',
    notice: 'Proposed business model. Paid plans, limits, digests and alerts are not live yet.',
    pay: 'Simulated Telebirr / Chapa Preview',
    simulated: 'Simulation only: no money was charged and nothing was activated.',
    tiers: [
      { name: 'Free', price: '0 ETB', body: 'Top 5 daily briefing and 3 Ask the News questions a day.' },
      { name: 'Pro Executive Briefing', price: '200 ETB / month', body: 'Unlimited Ask the News, a 7:30 AM Telegram bot digest and instant keyword alerts.' },
      { name: 'Enterprise B2B Monitor', price: '8,000–15,000 ETB / month', body: 'Team regulatory alerts (NBE, ECMA, ESX) for banks, NGOs and companies.' },
    ],
  },
  am: {
    follow: 'የሚፈልጉትን ዘርፍ ይምረጡ', mine: 'የእኔ ዜና', pill: 'Pro / B2B ማንቂያዎች', title: 'የዜና ብሪፍ ዕቅዶች', close: 'ዝጋ',
    notice: 'የታቀደ የንግድ ሞዴል ነው። የክፍያ ዕቅዶች፣ ገደቦች፣ ዕለታዊ መልእክቶችና ማንቂያዎች ገና አልጀመሩም።',
    pay: 'የTelebirr / Chapa ማሳያ (ሙከራ ብቻ)',
    simulated: 'ይህ ማሳያ ብቻ ነው፤ ምንም ገንዘብ አልተቆረጠም፣ ምንም አገልግሎት አልነቃም።',
    tiers: [
      { name: 'ነፃ', price: '0 ብር', body: 'ዕለታዊ ዋና 5 ዜናዎች እና በቀን 3 የ“ዜናውን ይጠይቁ” ጥያቄዎች።' },
      { name: 'Pro ለሥራ አስፈጻሚዎች', price: 'በወር 200 ብር', body: 'ያልተገደበ ጥያቄ፣ ጠዋት 1:30 በTelegram ቦት የዜና ማጠቃለያ እና ፈጣን የቁልፍ ቃል ማንቂያዎች።' },
      { name: 'Enterprise B2B ክትትል', price: 'በወር 8,000–15,000 ብር', body: 'ለባንኮች፣ ለመንግሥታዊ ያልሆኑ ድርጅቶችና ለኩባንያዎች የቁጥጥር ማንቂያዎች (NBE, ECMA, ESX)።' },
    ],
  },
} as const;

