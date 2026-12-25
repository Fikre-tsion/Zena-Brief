import type { Story } from './sources';

export type TopicGroup = 'live' | 'soon';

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
  { id: 'live', en: 'Available now', am: 'አሁን ዝግጁ' },
  { id: 'soon', en: 'Coming soon', am: 'በቅርቡ' },
];

/**
 * Focused 10-topic taxonomy designed for quick mobile scanning:
 * 6 live core Ethiopian beats + 4 sample upcoming categories (Honesty Rule #5).
 */
export const CURATED_TOPICS: ReadonlyArray<CuratedTopic> = [
  // 6 Live core beats (combined cleanly — zero overlap, zero clutter)
  { id: 'official', group: 'live', en: 'NBE & Policy', am: 'NBEና ፖሊሲ', live: true, tintLight: '#e8eff8', tintDark: '#172334', accent: '#174780', accentDark: '#7bb0f2' },
  { id: 'markets', group: 'live', en: 'Markets & FX', am: 'ገበያና ምንዛሬ', live: true, tintLight: '#e3f4ec', tintDark: '#13281f', accent: '#126f4c', accentDark: '#68cf9f' },
  { id: 'business', group: 'live', en: 'Business & Trade', am: 'ንግድና ገበያ', live: true, tintLight: '#f3ece3', tintDark: '#262019', accent: '#6b4523', accentDark: '#deb285' },
  { id: 'tech', group: 'live', en: 'Tech & Fintech', am: 'ቴክና ፊንቴክ', live: true, tintLight: '#fff0e9', tintDark: '#2c1c16', accent: '#c94322', accentDark: '#ff9673' },
  { id: 'politics', group: 'live', en: 'Politics & Law', am: 'ፖሊሲና ሕግ', live: true, tintLight: '#efeaf6', tintDark: '#231d2f', accent: '#533980', accentDark: '#bfa4ed' },
  { id: 'national', group: 'live', en: 'Ethiopia Daily', am: 'አገራዊ ዜና', live: true, tintLight: '#e4f1f2', tintDark: '#162628', accent: '#1a646a', accentDark: '#78cad0' },

  // 4 Sample coming-soon beats (vote for what launches next)
  { id: 'world', group: 'soon', en: 'Horn & World', am: 'ቀጠናና ዓለም', live: false, tintLight: '#eaf1f6', tintDark: '#1a242c', accent: '#2a587a', accentDark: '#87b8db' },
  { id: 'sports', group: 'soon', en: 'Sports', am: 'ስፖርት', live: false, tintLight: '#eaf5e5', tintDark: '#1a2815', accent: '#2d741a', accentDark: '#8bd675' },
  { id: 'health', group: 'soon', en: 'Health', am: 'ጤና', live: false, tintLight: '#e7f4ee', tintDark: '#162720', accent: '#1b7350', accentDark: '#76d1ab' },
  { id: 'culture', group: 'soon', en: 'Culture & Life', am: 'ባህልና ኑሮ', live: false, tintLight: '#fbeaf0', tintDark: '#2b1a21', accent: '#a33057', accentDark: '#f08db0' },
];

/** Real-time story count helper for live beats (kept for future filters & analytics). */
export function countStoriesForTopic(topicId: string, stories: readonly Story[]): number {
  switch (topicId) {
    case 'official':
      return stories.filter((s) => s.articles.some((a) => a.isOfficial) || (s.regulators?.length ?? 0) > 0).length;
    case 'markets':
      return stories.filter(
        (s) =>
          s.topic === 'markets' ||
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
