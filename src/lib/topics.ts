import { getOfficialClass } from './source-catalog';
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
 * Data-backed 14-topic taxonomy (verified against live 143-story production feed):
 * - 10 live beats (every one has real active stories across our 13 feeds)
 * - 4 high-demand coming-soon chips to gauge market interest honestly (Honesty Rule #5)
 */
export const CURATED_TOPICS: ReadonlyArray<CuratedTopic> = [
  // 10 Live beats (real verified coverage right now)
  { id: 'official', group: 'live', en: 'NBE & Policy', am: 'NBEና ፖሊሲ', live: true, tintLight: '#e8eff8', tintDark: '#172334', accent: '#174780', accentDark: '#7bb0f2' },
  { id: 'markets', group: 'live', en: 'Markets & FX', am: 'ገበያና ምንዛሬ', live: true, tintLight: '#e3f4ec', tintDark: '#13281f', accent: '#126f4c', accentDark: '#68cf9f' },
  { id: 'business', group: 'live', en: 'Business & Trade', am: 'ንግድና ገበያ', live: true, tintLight: '#f3ece3', tintDark: '#262019', accent: '#6b4523', accentDark: '#deb285' },
  { id: 'tech', group: 'live', en: 'Tech & Fintech', am: 'ቴክና ፊንቴክ', live: true, tintLight: '#fff0e9', tintDark: '#2c1c16', accent: '#c94322', accentDark: '#ff9673' },
  { id: 'politics', group: 'live', en: 'Politics & Law', am: 'ፖሊሲና ሕግ', live: true, tintLight: '#efeaf6', tintDark: '#231d2f', accent: '#533980', accentDark: '#bfa4ed' },
  { id: 'national', group: 'live', en: 'Ethiopia Daily', am: 'አገራዊ ዜና', live: true, tintLight: '#e4f1f2', tintDark: '#162628', accent: '#1a646a', accentDark: '#78cad0' },
  { id: 'world', group: 'live', en: 'Horn & World', am: 'ቀጠናና ዓለም', live: true, tintLight: '#eaf1f6', tintDark: '#1a242c', accent: '#2a587a', accentDark: '#87b8db' },
  { id: 'climate', group: 'live', en: 'Climate & Energy', am: 'አየር ንብረትና ኃይል', live: true, tintLight: '#e5f3f0', tintDark: '#152824', accent: '#176b5d', accentDark: '#72cfc0' },
  { id: 'health', group: 'live', en: 'Health', am: 'ጤና', live: true, tintLight: '#e7f4ee', tintDark: '#162720', accent: '#1b7350', accentDark: '#76d1ab' },
  { id: 'sports', group: 'live', en: 'Sports', am: 'ስፖርት', live: true, tintLight: '#eaf5e5', tintDark: '#1a2815', accent: '#2d741a', accentDark: '#8bd675' },

  // 4 Sample coming-soon beats (vote next — high consumer & lifestyle demand)
  { id: 'beauty', group: 'soon', en: 'Fashion & Beauty', am: 'ፋሽንና ውበት', live: false, tintLight: '#faebe6', tintDark: '#2b1d19', accent: '#a34229', accentDark: '#f0a08b' },
  { id: 'wellness', group: 'soon', en: 'Wellness & Life', am: 'ጤንነትና ኑሮ', live: false, tintLight: '#fdf1dd', tintDark: '#2a2213', accent: '#995700', accentDark: '#f2b85c' },
  { id: 'entertainment', group: 'soon', en: 'Entertainment', am: 'መዝናኛ', live: false, tintLight: '#fbeaf0', tintDark: '#2b1a21', accent: '#a33057', accentDark: '#f08db0' },
  { id: 'education', group: 'soon', en: 'Education & Jobs', am: 'ትምህርትና ሥራ', live: false, tintLight: '#edebf7', tintDark: '#1f1d2a', accent: '#4b4080', accentDark: '#b2a8e8' },
];

/** Real-time story count helper for live beats (kept for future filters & analytics). */
export function countStoriesForTopic(topicId: string, stories: readonly Story[]): number {
  switch (topicId) {
    case 'official':
      return stories.filter(
        (s) =>
          s.articles.some((a) => getOfficialClass(a.sourceId) === 'primary_regulator') ||
          (s.regulators?.length ?? 0) > 0,
      ).length;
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
    case 'world':
      return stories.filter((s) =>
        s.articles.some((a) =>
          /(?:somalia|eritrea|sudan|egypt|kenya|djibouti|saudi|trump|china|russia|ukraine|african union|igad|diplomacy|summit|global|ሶማሊያ|ኤርትራ|ሱዳን|ግብጽ|ኬንያ|ሳዑዲ|ዓለም|አፍሪካ ህብረት|ዲፕሎማሲ)/i.test(
            `${a.title} ${a.snippet}`,
          ),
        ),
      ).length;
    case 'climate':
      return stories.filter((s) =>
        s.articles.some((a) =>
          /(?:climate|flood|drought|el ni[nñ]o|rain|weather|solar|energy|power|grid|gerd|agriculture|coffee|wheat|ድርቅ|ጎርፍ|ዝናብ|አየር ንብረት|ኃይል|ኤሌክትሪክ|ግብርና|ቡና|ስንዴ)/i.test(
            `${a.title} ${a.snippet}`,
          ),
        ),
      ).length;
    case 'health':
      return stories.filter((s) =>
        s.articles.some((a) =>
          /(?:health|hospital|medical|doctor|vaccine|disease|malaria|cholera|outbreak|clinic|patient|medicine|ጤና|ሆስፒታል|ሕክምና|በሽታ|ወባ|ኮሌራ|ክትባት|ታካሚ|መድኃኒት|ሐኪም)/i.test(
            `${a.title} ${a.snippet}`,
          ),
        ),
      ).length;
    case 'sports':
      return stories.filter((s) =>
        s.articles.some((a) =>
          /(?:sport|football|soccer|premier league|fifa|athletics|marathon|match|goal|league|tournament|ስፖርት|እግር ኳስ|አትሌቲክስ|ማራቶን|ሊግ|ዋንጫ)/i.test(
            `${a.title} ${a.snippet}`,
          ),
        ),
      ).length;
    default:
      return 0;
  }
}
