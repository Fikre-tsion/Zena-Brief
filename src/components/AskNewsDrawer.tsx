'use client';

import { useState } from 'react';
import { ASK } from '@/lib/askText';
import { relativeTime } from '@/lib/i18n';
import type { Lang } from '@/lib/sources';

interface Citation { title: string; sourceName: string; url: string; publishedAt: string }
interface AskResult { answered: boolean; answer: string; citations: Citation[] }

interface WebApp {
  HapticFeedback?: { impactOccurred(style: 'light'): void };
  openLink?(url: string): void;
  openTelegramLink?(url: string): void;
}
const webApp = () => (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;
const tap = () => webApp()?.HapticFeedback?.impactOccurred('light');

function open(url: string) {
  tap();
  const app = webApp();
  if (url.startsWith('https://t.me/') && app?.openTelegramLink) app.openTelegramLink(url);
  else if (app?.openLink) app.openLink(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

const primary = 'bg-[var(--tg-theme-button-color,#0b6b4f)] text-[var(--tg-theme-button-text-color,#fff)]';

export default function AskNewsDrawer({ lang }: { lang: Lang }) {
  const t = ASK[lang];
  const [isOpen, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState('');

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 3 || loading) return;
    tap();
    setQuestion(q); setAsked(q); setLoading(true); setResult(null); setError('');
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, lang }),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 429) return setError(t.busy);
      const data = (await res.json()) as AskResult;
      if (!res.ok) return setError(data.answer || t.failed);
      setResult(data);
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Spacer keeps the last story above the fixed bar. */}
      <div aria-hidden className="h-24" />
      <div className="fixed inset-x-0 bottom-0 z-40 px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
        <button type="button" onClick={() => { tap(); setOpen(true); }} className={`mx-auto block min-h-12 w-full max-w-md rounded-full font-semibold shadow-lg ${primary}`}>
          Ask the News • ዜናውን ይጠይቁ
        </button>
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={() => setOpen(false)}>
          <div
            role="dialog" aria-modal="true" aria-label={t.title}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-[var(--tg-theme-bg-color,#fff)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-[var(--tg-theme-text-color,#17211d)]"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">{t.title}</h2>
              <button type="button" autoFocus onClick={() => { tap(); setOpen(false); }} className="min-h-11 px-2 text-sm underline">{t.close}</button>
            </div>
            <p className="text-sm opacity-70">{t.hint}</p>

            <div className="mt-3 flex flex-col gap-2">
              {t.suggestions.map((s) => (
                <button key={s} type="button" disabled={loading} onClick={() => ask(s)} className="min-h-11 rounded-lg border border-current/20 px-3 py-2 text-left text-sm disabled:opacity-50">{s}</button>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                value={question} maxLength={300} placeholder={t.placeholder} aria-label={t.placeholder}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && ask(question)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-current/30 bg-transparent px-3 text-base"
              />
              <button type="button" disabled={loading || question.trim().length < 3} onClick={() => ask(question)} className={`min-h-11 rounded-lg px-4 font-semibold disabled:opacity-50 ${primary}`}>{t.ask}</button>
            </div>

            <div aria-live="polite" className="mt-4">
              {asked && <p className="mb-2 text-sm font-semibold">{asked}</p>}
              {loading && (
                <div role="status" aria-label={t.loading} className="space-y-2 motion-safe:animate-pulse">
                  {['w-full', 'w-5/6', 'w-2/3'].map((w) => <div key={w} className={`h-4 rounded bg-current/15 ${w}`} />)}
                </div>
              )}
              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              {result && !result.answered && <p className="rounded-lg border border-dashed border-current/40 p-3 text-sm">{result.answer}</p>}
              {result?.answered && (
                <>
                  <p className="whitespace-pre-line leading-relaxed">{result.answer}</p>
                  <h3 className="mt-3 mb-2 text-sm font-semibold">{t.sources}</h3>
                  <div className="flex flex-wrap gap-2">
                    {result.citations.map((c) => (
                      <button key={c.url} type="button" title={c.title} onClick={() => open(c.url)} className="min-h-11 max-w-full rounded-full border border-current/25 px-3 py-1 text-left text-xs">
                        <span className="block font-semibold">{c.sourceName}, {relativeTime(c.publishedAt, lang)}</span>
                        <span className="block max-w-64 truncate opacity-70">{c.title}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
