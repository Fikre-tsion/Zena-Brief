import type { Lang } from './sources';

export const NOT_COVERED: Record<Lang, string> = {
  en: 'Not covered in our collected stories.',
  am: 'በተሰበሰቡ ዜናዎች ውስጥ አልተካተተም።',
};

export const ASK = {
  en: {
    title: 'Ask the News', close: 'Close', placeholder: 'Ask about the collected stories', ask: 'Ask',
    sources: 'Sources', loading: 'Checking the collected stories', failed: 'Could not get an answer. Try again.',
    busy: 'Too many questions. Wait a minute, then try again.',
    hint: 'Answers come only from the stories we collected.',
    suggestions: ['What happened in Ethiopian banking this week?', 'Any new NBE or policy updates?', 'Top tech and startup news?'],
  },
  am: {
    title: 'ዜናውን ይጠይቁ', close: 'ዝጋ', placeholder: 'ስለተሰበሰቡት ዜናዎች ይጠይቁ', ask: 'ጠይቅ',
    sources: 'ምንጮች', loading: 'የተሰበሰቡ ዜናዎችን በመፈተሽ ላይ', failed: 'መልስ ማግኘት አልተቻለም። እንደገና ይሞክሩ።',
    busy: 'ብዙ ጥያቄዎች ልከዋል። ከአንድ ደቂቃ በኋላ ይሞክሩ።',
    hint: 'መልሶቹ ከሰበሰብናቸው ዜናዎች ብቻ ናቸው።',
    suggestions: ['በዚህ ሳምንት በኢትዮጵያ ባንኮች ዙሪያ ምን ተከሰተ?', 'አዲስ የብሔራዊ ባንክ ወይም የፖሊሲ ዜና አለ?', 'ዋና ዋና የቴክኖሎጂና ስታርታፕ ዜናዎች ምንድናቸው?'],
  },
} as const;
