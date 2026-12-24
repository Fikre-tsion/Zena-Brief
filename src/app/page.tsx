'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Article, FeedResponse, Lang } from '@/lib/sources';

interface TelegramWebApp {
  platform: string;
  initDataUnsafe?: { user?: { first_name?: string } };
  ready(): void;
  expand(): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

type Filter = 'all' | Lang;

const UI = {
  en: {
    hello: 'Hello', guest: 'there', all: 'All', official: 'Official', read: 'Read Original ↗', share: 'Share',
    live: (n: number, t: number) => `Live from ${n}/${t} Ethiopian sources`,
    loading: 'Loading news…', empty: 'No stories in this language yet.', error: 'Could not load the feed.',
    retry: 'Try again', refresh: 'Refresh',
  },
  am: {
    hello: 'ሰላም', guest: 'እንኳን ደህና መጡ', all: 'ሁሉም', official: 'ይፋዊ', read: 'ዋናውን ያንብቡ ↗', share: 'አጋራ',
    live: (n: number, t: number) => `ከ${t} የኢትዮጵያ ምንጮች ${n}ቱ እየሰሩ ነው`,
    loading: 'ዜና በመጫን ላይ…', empty: 'በዚህ ቋንቋ ገና ዜና የለም።', error: 'ዜናውን መጫን አልተቻለም።',
    retry: 'እንደገና ይሞክሩ', refresh: 'አድስ',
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

export default function Home() {
  const [ui, setUi] = useState<Lang>('en');
  const [filter, setFilter] = useState<Filter>('all');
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

  const articles = feed?.articles.filter((a) => filter === 'all' || a.lang === filter) ?? [];
  const pill = (active: boolean) =>
    `min-h-11 rounded-full px-4 text-sm font-medium ${
      active ? 'bg-[var(--zb-button)] text-[var(--zb-button-text)]' : 'bg-[var(--zb-card)]'
    }`;

  return (
    <main className="mx-auto max-w-md px-4 pb-8 pt-4" lang={ui}>
      <header className="space-y-2">
        <h1 className="text-xl font-bold">Zena Brief • ዜና ብሪፍ</h1>
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm opacity-70">{t.hello}, {name ?? t.guest} 👋</p>
          <div className="flex shrink-0 gap-1">
            {(['en', 'am'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={ui === l} onClick={() => setUi(l)} className={pill(ui === l)}>
                {l === 'en' ? 'English' : 'አማርኛ'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <nav className="mt-3 flex gap-2">
        {(['all', 'en', 'am'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={pill(filter === f)}>
            {f === 'all' ? t.all : f === 'en' ? 'English' : 'አማርኛ'}
          </button>
        ))}
      </nav>

      {feed && (
        <details className="mt-3 rounded-xl bg-[var(--zb-card)] px-3 py-2 text-sm">
          <summary className="cursor-pointer">
            {feed.health.live > 0 ? '🟢' : '🔴'} {t.live(feed.health.live, feed.health.total)}
          </summary>
          <ul className="mt-2 space-y-1">
            {feed.sourceStatuses.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span>{s.ok ? '✅' : '⚠️'} {s.name}</span>
                <span className="opacity-60">{s.ok ? s.count : s.error}</span>
              </li>
            ))}
          </ul>
          <button type="button" disabled={loading} onClick={() => void load(true)} className={`mt-2 ${pill(true)}`}>
            {t.refresh}
          </button>
        </details>
      )}

      {loading && <p className="mt-6 text-center text-sm opacity-70" role="status">{t.loading}</p>}
      {failed && (
        <div className="mt-6 text-center text-sm">
          <p className="mb-2">{t.error}</p>
          <button type="button" onClick={() => void load()} className={pill(true)}>{t.retry}</button>
        </div>
      )}
      {!loading && !failed && articles.length === 0 && <p className="mt-6 text-center text-sm opacity-70">{t.empty}</p>}

      <ul className="mt-3 space-y-3">
        {articles.map((a) => (
          <li key={a.id}>
            <article className="rounded-2xl bg-[var(--zb-card)] p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-current px-2 py-0.5 font-medium">{a.sourceName}</span>
                {a.isOfficial && (
                  <span className="rounded-full bg-[var(--zb-button)] px-2 py-0.5 text-[var(--zb-button-text)]">{t.official}</span>
                )}
                <time dateTime={a.publishedAt} className="opacity-60">{relativeTime(a.publishedAt, ui)}</time>
              </div>
              <div lang={a.lang} className="break-words">
                <h2 className="mt-2 font-semibold leading-snug">{a.title}</h2>
                {a.snippet && <p className="mt-1 text-sm leading-relaxed opacity-80">{a.snippet}</p>}
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => open(a.url)} className={`flex-1 ${pill(true)}`}>{t.read}</button>
                <button type="button" onClick={() => share(a)} className={`${pill(false)} border border-current`}>{t.share}</button>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </main>
  );
}
