import type { Article, Lang, Story, StoryConfidence, Topic } from './sources';

export type FeedMode = 'top5' | 'all' | 'saved';
export type LangFilter = 'all' | Lang;
export type TopicFilter = 'all' | 'official' | Topic;

export type CitationSegment =
  | { type: 'text'; value: string }
  | { type: 'cite'; index: number };

export interface ConfidenceMeta {
  level: StoryConfidence;
  label: string;
}

const CITATION_TOKEN_RE = /\[(\d+)\]/g;

export function getUniqueSources(articles: readonly Article[]): Article[] {
  const seen = new Set<string>();
  const unique: Article[] = [];
  for (const article of articles) {
    if (seen.has(article.sourceId)) continue;
    seen.add(article.sourceId);
    unique.push(article);
  }
  return unique;
}

function storyMatchesQuery(story: Story, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const parts: string[] = [];
  if (story.topic) parts.push(story.topic);
  if (story.regulators?.length) parts.push(...story.regulators);
  if (story.summary?.en) parts.push(story.summary.en);
  if (story.summary?.am) parts.push(story.summary.am);

  for (const article of story.articles) {
    parts.push(article.title, article.snippet, article.sourceName);
    if (article.badge) parts.push(article.badge);
    if (article.regulator) parts.push(article.regulator);
    if (article.entities?.length) parts.push(...article.entities);
  }

  const haystack = parts.join(' ').toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function filterStories(
  stories: readonly Story[],
  langFilter: LangFilter,
  topicFilter: TopicFilter,
  query: string,
  mode: FeedMode,
  savedIds: readonly string[] | ReadonlySet<string>,
): Story[] {
  const savedSet = savedIds instanceof Set ? savedIds : new Set(savedIds);
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const matched = stories.filter((story) => {
    if (mode === 'saved' && !savedSet.has(story.id)) return false;

    if (topicFilter === 'official') {
      const hasOfficial =
        story.articles.some((article) => article.isOfficial) ||
        (story.regulators?.length ?? 0) > 0;
      if (!hasOfficial) return false;
    } else if (topicFilter !== 'all' && story.topic !== topicFilter) {
      return false;
    }

    if (langFilter !== 'all' && !story.articles.some((article) => article.lang === langFilter)) {
      return false;
    }

    return storyMatchesQuery(story, tokens);
  });

  return mode === 'top5' ? matched.slice(0, 5) : matched;
}

export function getConfidenceMeta(story: Story, ui: Lang): ConfidenceMeta {
  const outletCount =
    story.scoreBreakdown?.outletCount && story.scoreBreakdown.outletCount > 0
      ? story.scoreBreakdown.outletCount
      : getUniqueSources(story.articles).length;
  const hasOfficial = story.articles.some((article) => article.isOfficial);

  if (story.confidence === 'high') {
    return {
      level: 'high',
      label: ui === 'am' ? `ከፍተኛ እምነት · ${outletCount} ምንጮች` : `Verified · ${outletCount} outlets`,
    };
  }

  if (story.confidence === 'medium') {
    if (outletCount >= 2) {
      return {
        level: 'medium',
        label:
          ui === 'am' ? `ተረጋግጧል · ${outletCount} ምንጮች` : `Cross-checked · ${outletCount} outlets`,
      };
    }
    if (hasOfficial) {
      return {
        level: 'medium',
        label: ui === 'am' ? 'ይፋዊ ምንጭ' : 'Official source',
      };
    }
    return {
      level: 'medium',
      label: ui === 'am' ? 'መካከለኛ እምነት' : 'Cross-checked',
    };
  }

  return {
    level: 'single',
    label: ui === 'am' ? 'ነጠላ ምንጭ' : 'Single source',
  };
}

/**
 * Splits `[1]`, `[2]` inline citation tokens safely without dangerouslySetInnerHTML.
 * Only numbers in 1..citationCount become clickable citation chips; everything else
 * remains literal text.
 */
export function splitCitationSegments(answer: string, citationCount: number): CitationSegment[] {
  if (!answer) return [];
  const safeMax = Number.isFinite(citationCount) ? Math.max(0, Math.floor(citationCount)) : 0;
  const segments: CitationSegment[] = [];

  const pushText = (text: string) => {
    if (!text) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === 'text') {
      prev.value += text;
    } else {
      segments.push({ type: 'text', value: text });
    }
  };

  CITATION_TOKEN_RE.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = CITATION_TOKEN_RE.exec(answer)) !== null) {
    if (match.index > lastIndex) {
      pushText(answer.slice(lastIndex, match.index));
    }

    const index = Number.parseInt(match[1], 10);
    if (Number.isSafeInteger(index) && index >= 1 && index <= safeMax) {
      segments.push({ type: 'cite', index });
    } else {
      pushText(match[0]);
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < answer.length) {
    pushText(answer.slice(lastIndex));
  }

  return segments;
}
