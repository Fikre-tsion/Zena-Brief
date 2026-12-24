import type { RawArticle, StoryCluster } from './sources';

const HOUR = 3_600_000;
const TOP_WINDOW_MS = 48 * HOUR;

/** Newest report: under 3h = 4, under 6h = 3, under 12h = 2, under 24h = 1, older = 0. */
export function recencyBonus(latestAt: string, now: number): number {
  const hours = (now - Date.parse(latestAt)) / HOUR;
  return hours < 3 ? 4 : hours < 6 ? 3 : hours < 12 ? 2 : hours < 24 ? 1 : 0;
}

export function facts(articles: RawArticle[]) {
  return {
    articleIds: articles.map((a) => a.id),
    uniqueSourceCount: new Set(articles.map((a) => a.sourceId)).size,
    hasOfficialSource: articles.some((a) => a.isOfficial),
    latestAt: articles.map((a) => a.publishedAt).sort().at(-1) ?? new Date(0).toISOString(),
  };
}

/** rankScore = uniqueSourceCount * 3 + (official ? 4 : 0) + recencyBonus. Ties: newest, then id. */
export function rankClusters(clusters: StoryCluster[], now: number = Date.now()): StoryCluster[] {
  return clusters
    .map((c) => {
      const bonus = recencyBonus(c.latestAt, now);
      return { ...c, recencyBonus: bonus, rankScore: c.uniqueSourceCount * 3 + (c.hasOfficialSource ? 4 : 0) + bonus };
    })
    .sort((a, b) => b.rankScore - a.rankScore || b.latestAt.localeCompare(a.latestAt) || a.id.localeCompare(b.id));
}

/** Top 5 of already ranked clusters. Older than 48h only if there are not five newer ones. */
export function topFive(ranked: StoryCluster[], now: number = Date.now()): StoryCluster[] {
  const recent = (c: StoryCluster) => now - Date.parse(c.latestAt) < TOP_WINDOW_MS;
  return [...ranked.filter(recent), ...ranked.filter((c) => !recent(c))].slice(0, 5);
}
