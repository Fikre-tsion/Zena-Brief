import type { Story } from './sources';

export type TopicGroup = 'markets_policy' | 'ethiopia_world' | 'culture_life';

export interface CuratedTopic {
  id: string;
  group: TopicGroup;
  en: string;
  am: string;
  live: boolean;
  tintLight: string;
  tintDark: string;
  accent: string;
  accentDark: string;
}

export const TOPIC_GROUPS: ReadonlyArray<{
  id: TopicGroup;
  en: string;
  am: string;
}> = [
  { id: 'markets_policy', en: 'Available now · Markets & Policy', am: 'አሁን ዝግጁ · ገበያና ፖሊሲ' },
  { id: 'ethiopia_world', en: 'Ethiopia & World', am: 'ኢትዮጵያና ዓለም' },
  { id: 'culture_life', en: 'Coming soon · Sports, Culture & Life', am: 'በቅርቡ · ስፖርት፣ ባህልና ኑሮ' },
];

/**
 * Curated 16-topic taxonomy with distinct, harmonious editorial accent palettes
 * (vivid yet refined — never garish neon). Only beats backed by live current
 * feeds are marked live: true (Honesty Rule #5).
 */
export const CURATED_TOPICS: ReadonlyArray<CuratedTopic> = [
  // Group 1: Markets & Policy (6 — ALL Live)
  { id: 'official', group: 'markets_policy', en: 'NBE & Regulators', am: 'NBEና ተቆጣጣሪ', live: true, tintLight: '#e8eff8', tintDark: '#172334', accent: '#174780', accentDark: '#7bb0f2' },
  { id: 'markets', group: 'markets_policy', en: 'Markets & ESX', am: 'ገበያና ESX', live: true, tintLight: '#e3f4ec', tintDark: '#13281f', accent: '#126f4c', accentDark: '#68cf9f' },
  { id: 'finance', group: 'markets_policy', en: 'FX & Banking', am: 'ምንዛሬና ባንክ', live: true, tintLight: '#fdf1dd', tintDark: '#2a2213', accent: '#995700', accentDark: '#f2b85c' },
  { id: 'business', group: 'markets_policy', en: 'Business & Trade', am: 'ንግድና ኢንቨስትመንት', live: true, tintLight: '#f3ece3', tintDark: '#262019', accent: '#6b4523', accentDark: '#deb285' },
  { id: 'tech', group: 'markets_policy', en: 'Tech & Fintech', am: 'ቴክና ፊንቴክ', live: true, tintLight: '#fff0e9', tintDark: '#2c1c16', accent: '#c94322', accentDark: '#ff9673' },
  { id: 'politics', group: 'markets_policy', en: 'Politics & Law', am: 'ፖሊሲና ሕግ', live: true, tintLight: '#efeaf6', tintDark: '#231d2f', accent: '#533980', accentDark: '#bfa4ed' },

  // Group 2: Ethiopia & World (4 — Ethiopia Daily Live; 3 Waitlist)
  { id: 'national', group: 'ethiopia_world', en: 'Ethiopia Daily', am: 'አገራዊ ዜና', live: true, tintLight: '#e4f1f2', tintDark: '#162628', accent: '#1a646a', accentDark: '#78cad0' },
  { id: 'world', group: 'ethiopia_world', en: 'Horn & World', am: 'ቀጠናና ዓለም', live: false, tintLight: '#eaf1f6', tintDark: '#1a242c', accent: '#2a587a', accentDark: '#87b8db' },
  { id: 'health', group: 'ethiopia_world', en: 'Health', am: 'ጤና', live: false, tintLight: '#e7f4ee', tintDark: '#162720', accent: '#1b7350', accentDark: '#76d1ab' },
  { id: 'education', group: 'ethiopia_world', en: 'Education', am: 'ትምህርት', live: false, tintLight: '#faf2dc', tintDark: '#282213', accent: '#946600', accentDark: '#edc564' },

  // Group 3: Sports, Culture & Life (6 — ALL Waitlist)
  { id: 'sports', group: 'culture_life', en: 'Sports & Football', am: 'ስፖርትና እግር ኳስ', live: false, tintLight: '#eaf5e5', tintDark: '#1a2815', accent: '#2d741a', accentDark: '#8bd675' },
  { id: 'entertainment', group: 'culture_life', en: 'Entertainment', am: 'መዝናኛ', live: false, tintLight: '#fbeaf0', tintDark: '#2b1a21', accent: '#a33057', accentDark: '#f08db0' },
  { id: 'style', group: 'culture_life', en: 'Fashion & Beauty', am: 'ፋሽንና ውበት', live: false, tintLight: '#faebe6', tintDark: '#2b1d19', accent: '#a34229', accentDark: '#f0a08b' },
  { id: 'history', group: 'culture_life', en: 'History & Culture', am: 'ታሪክና ባህል', live: false, tintLight: '#f5eee1', tintDark: '#272116', accent: '#7a541f', accentDark: '#dec08e' },
  { id: 'climate', group: 'culture_life', en: 'Climate & Energy', am: 'አየር ንብረትና ኃይል', live: false, tintLight: '#e5f3f0', tintDark: '#152824', accent: '#176b5d', accentDark: '#72cfc0' },
  { id: 'lifestyle', group: 'culture_life', en: 'Travel & Life', am: 'ጉዞና ኑሮ', live: false, tintLight: '#edebf7', tintDark: '#1f1d2a', accent: '#4b4080', accentDark: '#b2a8e8' },
];

/** Honest real-time story count per live curated topic using existing Story fields. */
export function countStoriesForTopic(topicId: string, stories: readonly Story[]): number {
  switch (topicId) {
    case 'official':
      return stories.filter((s) => s.articles.some((a) => a.isOfficial) || (s.regulators?.length ?? 0) > 0).length;
    case 'markets':
      return stories.filter((s) => s.topic === 'markets').length;
    case 'finance':
      return stories.filter((s) =>
        s.articles.some((a) =>
          (a.entities ?? []).some((e) => ['FX', 'Banking', 'IMF', 'Eurobond', 'Inflation'].includes(e)),
        ),
      ).length;
    case 'business':
      return stories.filter((s) => s.topic === 'business').length;
    case 'tech':
      return stories.filter((s) =>
        s.articles.some(
          (a) =>
            a.sourceId === 'shega' ||
            (a.entities ?? []).some((e) => ['Telebirr', 'Ethio Telecom', 'Safaricom'].includes(e)),
        ),
      ).length;
    case 'politics':
      return stories.filter((s) => s.topic === 'politics').length;
    case 'national':
      return stories.filter((s) => s.topic === 'society').length;
    default:
      return 0;
  }
}
