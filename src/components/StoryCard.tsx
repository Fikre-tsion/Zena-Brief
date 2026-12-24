'use client';

import { relativeTime, UI } from '@/lib/i18n';
import type { Lang, StoryCluster } from '@/lib/sources';
import { openUrl, shareToTelegram } from '@/lib/telegram';

export interface StoryCardProps {
  cluster: StoryCluster;
  lang: Lang;
  position?: number; // set in the Top 5 view
}

export default function StoryCard({ cluster, lang, position }: StoryCardProps) {
  const t = UI[lang];
  const lead = cluster.articles[0];
  const headline = lang === 'am' ? cluster.headlineAm : cluster.headlineEn;
  const summary = lang === 'am' ? cluster.summaryAm : cluster.summaryEn;
  // Fallback text is in the publisher's language, whatever the toggle says.
  const textLang = cluster.aiGenerated ? lang : lead.lang;

  return (
    <article className={position === 1 ? 'story first' : 'story'}>
      <div className="meta">
        {position !== undefined && <span className="position">{position}</span>}
        <span className={cluster.uniqueSourceCount > 1 ? 'badge multi' : 'badge'}>{t.reported(cluster.uniqueSourceCount)}</span>
        {cluster.hasOfficialSource && <span className="official">✓ {t.official}</span>}
        <time dateTime={cluster.latestAt}>{relativeTime(cluster.latestAt, lang)}</time>
      </div>
      <div lang={textLang}>
        <h2>{headline}</h2>
        {summary && <p className="snippet">{summary}</p>}
      </div>
      <div className="meta">
        <span>{cluster.aiGenerated ? t.ai : `${t.original}, ${lead.sourceName}`}</span>
        {cluster.aiGenerated && <span>{t.sectors[cluster.sector]}</span>}
      </div>

      <details className={cluster.uniqueSourceCount > 1 ? 'coverage' : 'coverage single'}>
        <summary>{t.drawer}</summary>
        <ul>
          {cluster.articles.map((a) => (
            <li key={a.id}>
              <small>
                <b>{a.sourceName}</b>
                {a.isOfficial ? ` ✓ ${t.official}` : ''}, {relativeTime(a.publishedAt, lang)}
              </small>
              <p lang={a.lang}>{a.title}</p>
              <button type="button" className="link" onClick={() => openUrl(a.url)}>{t.read}</button>
            </li>
          ))}
        </ul>
        <div className="why">
          <p><b>{t.why}:</b> <span lang="en">{cluster.matchReason}</span></p>
          <p>
            <b>{t.score} {cluster.rankScore}</b> = {cluster.uniqueSourceCount} {t.from} × 3
            {cluster.hasOfficialSource ? ` + ${t.officialPoints} 4` : ''} + {t.recency} {cluster.recencyBonus}
          </p>
        </div>
      </details>

      <div className="actions">
        <button type="button" className="primary" onClick={() => shareToTelegram(lead.url, headline)}>{t.share}</button>
      </div>
    </article>
  );
}
