'use client';

import { useCallback, useEffect, useState } from 'react';
import { TOPICS, type Article, type FeedResponse, type Lang, type Story, type Topic } from '@/lib/sources';

interface TelegramWebApp {
  platform: string;
  initDataUnsafe?: { user?: { first_name?: string } };
  ready(): void;
  expand(): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  HapticFeedback?: { selectionChanged(): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

type Filter = 'all' | Lang;

const UI = {
  en: {
    hello: 'Hello', all: 'All', official: 'Official', read: 'Read Original ↗', share: 'Share',
    live: (n: number, t: number) => `Live from ${n}/${t} Ethiopian sources`,
    empty: 'No stories match. Choose All to see everything.', error: 'Could not load the feed.',
    retry: 'Try again', refresh: 'Refresh now', loading: 'Loading news',
    coverage: (n: number) => `${n} sources reported this`,
    topics: { markets: 'Markets', business: 'Business', politics: 'Politics', society: 'Society', other: 'Other' },
  },
  am: {
    hello: 'ሰላም', all: 'ሁሉም', official: 'ይፋዊ', read: 'ዋናውን ያንብቡ ↗', share: 'አጋራ',
    live: (n: number, t: number) => `ከ${t} የኢትዮጵያ ምንጮች ${n}ቱ እየሰሩ ነው`,
    empty: 'የሚዛመድ ዜና የለም። ሁሉንም ለማየት “ሁሉም”ን ይምረጡ።', error: 'ዜናውን መጫን አልተቻለም።',
    retry: 'እንደገና ይሞክሩ', refresh: 'አሁን አድስ', loading: 'ዜና በመጫን ላይ',
    coverage: (n: number) => `${n} ምንጮች ዘግበውታል`,
    topics: { markets: 'ገበያ', business: 'ንግድ', politics: 'ፖለቲካ', society: 'ማህበራዊ', other: 'ሌላ' },
  },
} as const;

function relativeTime(iso: string, lang: Lang): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const [value, unit]: [number, Intl.RelativeTimeFormatUnit] =
    minutes < 60 ? [minutes, 'minute']
    : minutes < 1440 ? [Math.floor(minutes / 60), 'hour']
    : [Math.floor(minutes / 1440), 'day'];
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-value, unit);
}

function open(url: string): void {
  const tg = window.Telegram?.WebApp;
  if (!tg || tg.platform === 'unknown') {
    window.open(url, '_blank', 'noopener,noreferrer'); // normal browser
  } else if (url.startsWith('https://t.me/')) {
    tg.openTelegramLink(url); // stays inside Telegram
  } else {
    tg.openLink(url);
  }
}

function share(article: Article): void {
  const query = `url=${encodeURIComponent(article.url)}&text=${encodeURIComponent(article.title)}`;
  open(`https://t.me/share/url?${query}`);
}

/** Today in the Ethiopian or Gregorian calendar, on Addis Ababa time. */
function today(ui: Lang): { main: string; other: string } {
  const format = (locale: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Addis_Ababa' }).format(new Date());
  const ethiopian = format('am-ET-u-ca-ethiopic');
  const gregorian = format(ui === 'am' ? 'am-ET-u-ca-gregory' : 'en-GB');
  return ui === 'am' ? { main: ethiopian, other: gregorian } : { main: gregorian, other: ethiopian };
}

/** Keeps only the outlets in the chosen language; the first one left leads. */
function visible(stories: Story[], lang: Filter, topic: Topic | 'all'): Story[] {
  return stories.flatMap((s) => {
    if (topic !== 'all' && s.topic !== topic) return [];
    const articles = s.articles.filter((a) => lang === 'all' || a.lang === lang);
    return articles.length ? [{ ...s, articles }] : [];
  });
}

interface StoryProps {
  story: Story;
  ui: Lang;
  first: boolean;
}

function StoryItem({ story, ui, first }: StoryProps) {
  const t = UI[ui];
  const [lead] = story.articles;
  // One row per outlet besides the lead's.
  const others = [...new Map(story.articles.map((a) => [a.sourceId, a])).values()].filter((a) => a.sourceId !== lead.sourceId);
  return (
    <article className={first ? 'story first' : 'story'}>
      <div className="meta">
        <b>{lead.sourceName}</b>
        {lead.isOfficial && <span className="official">✓ {t.official}</span>}
        <time dateTime={lead.publishedAt}>{relativeTime(lead.publishedAt, ui)}</time>
        {story.topic && <span>{t.topics[story.topic]}</span>}
      </div>
      <div lang={lead.lang}>
        <h2>{lead.title}</h2>
        {lead.snippet && <p className="snippet">{lead.snippet}</p>}
      </div>
      {others.length > 0 && (
        <details className="coverage">
          <summary>{t.coverage(others.length + 1)}</summary>
          <ul>
            {others.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => open(a.url)}>
                  <small>{a.sourceName}, {relativeTime(a.publishedAt, ui)}</small>
                  <span lang={a.lang}>{a.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="actions">
        <button type="button" className="primary" onClick={() => open(lead.url)}>{t.read}</button>
        <button type="button" onClick={() => share(lead)}>{t.share}</button>
      </div>
    </article>
  );
}

export default function Home() {
  const [ui, setUi] = useState<Lang>('en');
  const [filter, setFilter] = useState<Filter>('all');
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const [date, setDate] = useState<{ main: string; other: string } | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const t = UI[ui];

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(refresh ? '/api/feed?refresh=1' : '/api/feed', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeed((await res.json()) as FeedResponse);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready();
    tg?.expand();
    setName(tg?.initDataUnsafe?.user?.first_name ?? null);
    void load();
  }, [load]);

  // Set after mount so server and client render the same HTML.
  useEffect(() => setDate(today(ui)), [ui]);

  const stories = visible(feed?.stories ?? [], filter, topic);
  const topics = TOPICS.filter((x) => feed?.stories.some((s) => s.topic === x));
  const pick = (action: () => void) => () => {
    window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
    action();
  };

  return (
    <main className="shell" lang={ui}>
      <header className="mast">
        <div className="brandrow">
          <h1 className="brand">Zena Brief • ዜና ብሪፍ</h1>
          <div className="toggle">
            {(['en', 'am'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={ui === l} onClick={pick(() => setUi(l))}>
                {l === 'en' ? 'English' : 'አማርኛ'}
              </button>
            ))}
          </div>
        </div>
        <p className="today">{date?.main ?? '\u00a0'}</p>
        <p className="sub split">
          <span>{date?.other}</span>
          <span>{name ? `${t.hello}, ${name}` : t.hello} 👋</span>
        </p>
      </header>

      <nav className="filters">
        <div className="langs">
          {(['all', 'en', 'am'] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={pick(() => setFilter(f))}>
              {f === 'all' ? t.all : f === 'en' ? 'English' : 'አማርኛ'}
            </button>
          ))}
        </div>
        <div className="topics">
          {topics.length > 0 &&
            (['all', ...topics] as const).map((x) => (
              <button key={x} type="button" aria-pressed={topic === x} onClick={pick(() => setTopic(x))}>
                {x === 'all' ? t.all : t.topics[x]}
              </button>
            ))}
        </div>
      </nav>

      {feed && (
        <details className="health">
          <summary>
            <span className={feed.health.live === feed.health.total ? 'dot' : 'dot off'} />
            {t.live(feed.health.live, feed.health.total)}
          </summary>
          <ul>
            {feed.sourceStatuses.map((s) => (
              <li key={s.id}>
                <span>{s.name}</span>
                <span>{s.ok ? `✓ ${s.count}` : s.error}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="link" disabled={loading} onClick={() => void load(true)}>{t.refresh}</button>
        </details>
      )}

      {loading && (
        <div role="status" aria-label={t.loading}>
          {(feed ? [0] : [0, 1, 2, 3]).map((i) => (
            <div key={i} className="ghost" aria-hidden="true"><i /><i /><i /></div>
          ))}
        </div>
      )}
      {failed && (
        <div className="state">
          <p>{t.error}</p>
          <button type="button" className="link" onClick={() => void load()}>{t.retry}</button>
        </div>
      )}
      {!loading && !failed && stories.length === 0 && <p className="state">{t.empty}</p>}

      {stories.map((s, i) => (
        <StoryItem key={s.id} story={s} ui={ui} first={i === 0} />
      ))}
    </main>
  );
}
