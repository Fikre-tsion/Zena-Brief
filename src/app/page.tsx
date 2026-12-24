
'use client';

import { useCallback, useEffect, useState } from 'react';
import AskNewsDrawer from '@/components/AskNewsDrawer';
import ProAlertModal from '@/components/ProAlertModal';
import StoryCard from '@/components/StoryCard';
import TopicBar from '@/components/TopicBar';
import { P4, relativeTime, UI } from '@/lib/i18n';
import { topFive } from '@/lib/rank';
import { SECTORS, type FeedResponse, type Lang, type Sector } from '@/lib/sources';
import { tap } from '@/lib/telegram';
import { useFollowedSectors } from '@/lib/useFollowedSectors';

/** Today in the Ethiopian or Gregorian calendar, on Addis Ababa time. */
function today(ui: Lang): { main: string; other: string } {
  const format = (locale: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Addis_Ababa' }).format(new Date());
  const ethiopian = format('am-ET-u-ca-ethiopic');
  const gregorian = format(ui === 'am' ? 'am-ET-u-ca-gregory' : 'en-GB');
  return ui === 'am' ? { main: ethiopian, other: gregorian } : { main: gregorian, other: ethiopian };
}

export default function Home() {
  const [lang, setLang] = useState<Lang>('en');
  const [view, setView] = useState<'top' | 'mine' | 'all'>('top');
  const [sector, setSector] = useState<Sector | 'all'>('all');
  const [date, setDate] = useState<{ main: string; other: string } | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [now, setNow] = useState<number>(0);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [busy, setBusy] = useState<'load' | 'refresh' | null>('load');
  const [failed, setFailed] = useState<'load' | 'refresh' | null>(null);
  const { followed, toggle } = useFollowedSectors();
  const t = UI[lang];

  const load = useCallback(async (refresh = false) => {
    setBusy(refresh ? 'refresh' : 'load');
    setFailed(null);
    try {
      if (refresh) {
        const run = await fetch('/api/ingest', { method: 'POST' });
        if (!run.ok) throw new Error(`HTTP ${run.status}`);
      }
      const res = await fetch('/api/feed', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeed((await res.json()) as FeedResponse);
    } catch {
      setFailed(refresh ? 'refresh' : 'load');
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready();
    tg?.expand();
    setName(tg?.initDataUnsafe?.user?.first_name ?? null);
    setNow(Date.now());
    void load();
  }, [load]);

  // Set after mount so server and client render the same HTML.
  useEffect(() => setDate(today(lang)), [lang]);

  // Fall back to Top 5 if the user unfollows their last sector while viewing "My Briefing".
  const activeView = view === 'mine' && followed.length === 0 ? 'top' : view;

  const clusters = feed?.clusters ?? [];
  // Sectors come from Gemini, so only AI stories have one worth filtering on.
  const sectors = SECTORS.filter((s) => clusters.some((c) => c.aiGenerated && c.sector === s));
  const shown =
    activeView === 'top' ? topFive(clusters, now)
      : activeView === 'mine' ? clusters.filter((c) => c.aiGenerated && followed.includes(c.sector))
        : sector === 'all' ? clusters
          : clusters.filter((c) => c.aiGenerated && c.sector === sector);

  const pick = (action: () => void) => () => {
    tap();
    action();
  };

  return (
    <main className="shell" lang={lang}>
      <header className="mast">
        <div className="brandrow">
          <h1 className="brand">Zena Brief • ዜና ብሪፍ</h1>
          <div className="flex items-center gap-2">
            <ProAlertModal lang={lang} />
            <div className="toggle">
              {(['en', 'am'] as const).map((l) => (
                <button key={l} type="button" aria-pressed={lang === l} onClick={pick(() => setLang(l))}>
                  {l === 'en' ? 'English' : 'አማርኛ'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="today">{date?.main ?? '\u00a0'}</p>
        <p className="sub split">
          <span>{date?.other}</span>
          <span>{name ? `${t.hello}, ${name}` : t.hello} 👋</span>
        </p>
      </header>

      <TopicBar lang={lang} followed={followed} onToggle={toggle} />

      <nav className="filters">
        <div className="views">
          <button type="button" aria-pressed={activeView === 'top'} onClick={pick(() => setView('top'))}>
            {t.top}
          </button>
          {followed.length > 0 && (
            <button type="button" aria-pressed={activeView === 'mine'} onClick={pick(() => setView('mine'))}>
              {P4[lang].mine}
            </button>
          )}
          <button type="button" aria-pressed={activeView === 'all'} onClick={pick(() => setView('all'))}>
            {t.all}
          </button>
        </div>
        {activeView === 'all' && sectors.length > 0 && (
          <div className="topics">
            {(['all', ...sectors] as const).map((s) => (
              <button key={s} type="button" aria-pressed={sector === s} onClick={pick(() => setSector(s))}>
                {s === 'all' ? t.allSectors : t.sectors[s]}
              </button>
            ))}
          </div>
        )}
      </nav>

      {feed && (
        <details className="health">
          <summary>
            <span className={feed.health.live === feed.health.total ? 'dot' : 'dot off'} />
            {t.live(feed.health.live, feed.health.total)}
          </summary>
          <p>{t.updated} {relativeTime(feed.fetchedAt, lang)}</p>
          <ul>
            {feed.sourceStatuses.map((s) => (
              <li key={s.id}>
                <span>{s.name}</span>
                <span>{s.ok ? `✓ ${s.count}` : s.error}</span>
              </li>
            ))}
          </ul>
          {feed.canRefresh && (
            <button type="button" className="link" disabled={busy !== null} onClick={() => void load(true)}>{t.refresh}</button>
          )}
        </details>
      )}

      {busy === 'refresh' && <p className="state" role="status">{t.refreshing}</p>}
      {busy === 'load' && (
        <div role="status" aria-label={t.loading}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="ghost" aria-hidden="true"><i /><i /><i /></div>
          ))}
        </div>
      )}
      {failed && (
        <div className="state" role="alert">
          <p>{failed === 'refresh' ? t.refreshFailed : t.error}</p>
          <button type="button" className="link" onClick={() => void load(failed === 'refresh')}>{t.retry}</button>
        </div>
      )}
      {feed && shown.length === 0 && <p className="state">{t.empty}</p>}

      {shown.map((c, i) => (
        <div key={c.id} className={c.aiGenerated && followed.includes(c.sector) ? 'rounded-xl ring-2 ring-emerald-600' : ''}>
          <StoryCard cluster={c} lang={lang} position={activeView === 'top' ? i + 1 : undefined} />
        </div>
      ))}

      <AskNewsDrawer key={lang} lang={lang} />
    </main>
  );
}
