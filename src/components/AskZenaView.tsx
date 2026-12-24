'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectScriptLang,
  getOutletInitials,
  relativeTime,
} from '@/lib/format';
import { askModeLabel, getCopy } from '@/lib/i18n';
import { SOURCES, type AskResponse, type Lang } from '@/lib/sources';
import { splitCitationSegments } from '@/lib/story-helpers';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import {
  IconArrowRight,
  IconArrowUp,
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconInfo,
  IconShieldCheck,
  IconX,
} from './Icons';

export const FREE_ASK_LIMIT = 3;

interface AskTurn {
  id: string;
  question: string;
  response?: AskResponse;
  error?: string;
}

interface AskZenaViewProps {
  ui: Lang;
  proPreview: boolean;
  remainingAsks: number;
  seededQuestion: string | null;
  onConsumeSeed: () => void;
  onAskSucceeded: () => void;
  onOpenDiscover: () => void;
  onOpenSettings: () => void;
}

const SOURCE_COLOR_MAP = new Map(
  SOURCES.map((s) => [s.name.toLowerCase(), { id: s.id, color: s.color }]),
);

function getSourceMeta(sourceName: string): { id: string; color: string } {
  return (
    SOURCE_COLOR_MAP.get(sourceName.toLowerCase()) ?? {
      id: sourceName.toLowerCase().replace(/\s+/g, '-'),
      color: '#52627A',
    }
  );
}

export function AskZenaView({
  ui,
  proPreview,
  remainingAsks,
  seededQuestion,
  onConsumeSeed,
  onAskSucceeded,
  onOpenDiscover,
  onOpenSettings,
}: AskZenaViewProps) {
  const t = getCopy(ui);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [highlightedCite, setHighlightedCite] = useState<string | null>(null);

  const highlightTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const citeRefs = useRef<Map<string, HTMLElement>>(new Map());
  const exhausted = !proPreview && remainingAsks <= 0;

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const submitQuestion = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || asking) return;
      if (!proPreview && remainingAsks <= 0) {
        triggerHaptic('error');
        return;
      }

      const turnId = `ask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setAsking(true);
      setInput('');
      setTurns((prev) => [{ id: turnId, question }, ...prev]);
      triggerHaptic('light');

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, lang: ui }),
        });

        if (!res.ok) {
          throw new Error(res.status === 429 ? 'rate_limit' : `http_${res.status}`);
        }

        const data = (await res.json()) as AskResponse;
        setTurns((prev) =>
          prev.map((item) => (item.id === turnId ? { ...item, response: data } : item)),
        );
        onAskSucceeded();
        triggerHaptic(data.covered ? 'success' : 'light');
      } catch (err) {
        const message =
          err instanceof Error && err.message === 'rate_limit'
            ? t.ask.rateLimitText
            : t.ask.errorText;
        setTurns((prev) =>
          prev.map((item) => (item.id === turnId ? { ...item, error: message } : item)),
        );
        triggerHaptic('error');
      } finally {
        setAsking(false);
      }
    },
    [asking, onAskSucceeded, proPreview, remainingAsks, t.ask.errorText, t.ask.rateLimitText, ui],
  );

  useEffect(() => {
    if (!seededQuestion) return;
    const clean = seededQuestion.trim();
    onConsumeSeed();
    if (!clean) return;
    setInput(clean);
    if (!exhausted && !asking) {
      void submitQuestion(clean);
    }
  }, [asking, exhausted, onConsumeSeed, seededQuestion, submitQuestion]);

  const jumpToCitation = (turnId: string, citeNum: number) => {
    triggerHaptic('select');
    const key = `${turnId}:${citeNum}`;
    const el = citeRefs.current.get(key);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedCite(key);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedCite((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  const handleCopy = async (turn: AskTurn) => {
    if (!turn.response) return;
    const lines = [turn.response.answer];
    if (turn.response.citations.length > 0) {
      lines.push('');
      turn.response.citations.forEach((c, idx) => {
        lines.push(`[${idx + 1}] ${c.sourceName}: ${c.title} — ${c.url}`);
      });
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    triggerHaptic('success');
    setCopiedId(turn.id);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedId((curr) => (curr === turn.id ? null : curr));
    }, 2000);
  };

  return (
    <div className="zb-narrow-page">
      <div className="zb-page">
        <div className="zb-section-head" style={{ alignItems: 'flex-start' }}>
          <div>
            <h1 className="zb-briefing-title" lang={ui}>
              {t.ask.title}
            </h1>
            <p className="zb-briefing-meta" lang={ui}>
              {t.ask.subtitle}
            </p>
          </div>
          <span
            className={`zb-pill-status zb-mono${exhausted ? ' is-fallback' : ' is-live'}`}
            role="status"
          >
            {proPreview ? t.ask.quotaPro : t.ask.quotaFree(remainingAsks, FREE_ASK_LIMIT)}
          </span>
        </div>

        {/* Calm Stitch Grounding Notice */}
        <div className="zb-notice" role="note">
          <div className="zb-notice-lead">
            <IconShieldCheck size={16} style={{ marginTop: 2, flexShrink: 0 }} />
            <span lang={ui}>{t.ask.groundingNotice}</span>
          </div>
        </div>

        {/* Input Form (16px font, crisp solid border) */}
        <form
          className="zb-ask-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(input);
          }}
        >
          <div className="zb-search-wrap" style={{ flex: '1 1 auto', minWidth: 0 }}>
            <input
              type="text"
              className="zb-input"
              style={{ paddingLeft: 12, paddingRight: 38 }}
              maxLength={280}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.ask.placeholder}
              aria-label={t.ask.placeholder}
              disabled={exhausted || asking}
              enterKeyHint="send"
            />
            {input && !asking && (
              <button
                type="button"
                className="zb-search-clear"
                aria-label={t.header.clearSearch}
                onClick={() => setInput('')}
              >
                <IconX size={16} />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="zb-ask-send zb-press"
            disabled={!input.trim() || asking || exhausted}
            aria-label={t.ask.submit}
          >
            <IconArrowUp size={18} />
          </button>
        </form>

        {exhausted && (
          <div className="zb-notice is-warning" role="status">
            <span lang={ui}>{t.ask.quotaReached}</span>
            <button type="button" className="zb-notice-action" onClick={onOpenSettings}>
              {t.ask.quotaReachedCta}
            </button>
          </div>
        )}

        {/* Suggested Prompts */}
        {turns.length === 0 && (
          <section className="zb-section">
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--zb-on-surface-variant)',
              }}
              lang={ui}
            >
              {t.ask.examplesTitle}
            </span>
            <div className="zb-prompt-chips">
              {t.ask.examples.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="zb-prompt-chip zb-press"
                  disabled={asking || exhausted}
                  onClick={() => void submitQuestion(prompt)}
                  lang={ui}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </section>
        )}

        {turns.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="zb-btn-secondary zb-press"
              style={{ minHeight: 34, fontSize: 12, padding: '0 10px' }}
              onClick={() => {
                triggerHaptic('light');
                setTurns([]);
              }}
            >
              {t.ask.clear}
            </button>
          </div>
        )}

        {/* Structured Intelligence Brief Turns (no chatbot bubbles) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {turns.map((turn) => {
            const res = turn.response;
            const pending = !res && !turn.error;
            return (
              <div key={turn.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="zb-query-card" lang={detectScriptLang(turn.question)}>
                  {turn.question}
                </div>

                {pending && (
                  <div className="zb-panel-card" role="status">
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--zb-on-surface-variant)' }} lang={ui}>
                      {t.ask.thinking}
                    </span>
                  </div>
                )}

                {turn.error && (
                  <div className="zb-notice is-warning" role="alert">
                    <span lang={ui}>{turn.error}</span>
                    <button
                      type="button"
                      className="zb-notice-action"
                      onClick={() => void submitQuestion(turn.question)}
                    >
                      {t.empty.retry}
                    </button>
                  </div>
                )}

                {res && !res.covered && (
                  <article className="zb-answer-card is-uncovered">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }} lang={ui}>
                        <IconInfo size={16} />
                        {t.ask.notCoveredTitle}
                      </span>
                      <span className="zb-badge zb-badge-neutral">
                        {askModeLabel(res.mode, res.modelUsed, ui)}
                      </span>
                    </div>

                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }} lang={ui}>
                      {t.ask.notCoveredBody}
                    </p>

                    <button
                      type="button"
                      className="zb-notice-action"
                      style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 5, textDecoration: 'none' }}
                      onClick={onOpenDiscover}
                    >
                      <span lang={ui}>{t.ask.browseDiscover}</span>
                      <IconArrowRight size={14} />
                    </button>
                  </article>
                )}

                {res && res.covered && (
                  <article className="zb-answer-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className={`zb-badge${res.mode === 'gemini' ? ' zb-badge-topic' : ' zb-badge-neutral'}`}>
                          {askModeLabel(res.mode, res.modelUsed, ui)}
                        </span>
                        {typeof res.corpusCount === 'number' && res.corpusCount > 0 && (
                          <span className="zb-story-time">{t.ask.corpusNote(res.corpusCount)}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        className="zb-follow-btn zb-press"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 32 }}
                        onClick={() => void handleCopy(turn)}
                      >
                        {copiedId === turn.id ? <IconCheck size={13} /> : <IconCopy size={13} />}
                        <span lang={ui}>{copiedId === turn.id ? t.ask.copied : t.ask.copyBrief}</span>
                      </button>
                    </div>

                    <p className="zb-answer-text" lang={detectScriptLang(res.answer)}>
                      {splitCitationSegments(res.answer, res.citations.length).map((seg, idx) =>
                        seg.type === 'cite' ? (
                          <button
                            key={`c-${idx}-${seg.index}`}
                            type="button"
                            className="zb-cite-chip"
                            onClick={() => jumpToCitation(turn.id, seg.index)}
                            aria-label={`Source ${seg.index}`}
                          >
                            {seg.index}
                          </button>
                        ) : (
                          <span key={`t-${idx}`}>{seg.value}</span>
                        ),
                      )}
                    </p>

                    {res.citations.length > 0 && (
                      <div style={{ paddingTop: 10, borderTop: '1px solid var(--zb-outline)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--zb-on-surface-variant)' }} lang={ui}>
                          {t.ask.sourcesTitle}
                        </span>

                        {res.citations.map((cite, idx) => {
                          const num = idx + 1;
                          const key = `${turn.id}:${num}`;
                          const meta = getSourceMeta(cite.sourceName);
                          return (
                            <div
                              key={`${cite.id}-${num}`}
                              ref={(el) => {
                                if (el) citeRefs.current.set(key, el);
                                else citeRefs.current.delete(key);
                              }}
                            >
                              <button
                                type="button"
                                className={`zb-cite-card zb-press${highlightedCite === key ? ' is-highlighted' : ''}`}
                                onClick={() => {
                                  triggerHaptic('light');
                                  openExternal(cite.url);
                                }}
                              >
                                <span className="zb-cite-num">{num}</span>
                                <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span
                                      className={`zb-outlet-mono${cite.isOfficial ? ' is-official' : ''}`}
                                      style={{ width: 18, height: 18, fontSize: 8.5, backgroundColor: meta.color }}
                                      aria-hidden="true"
                                    >
                                      {getOutletInitials(meta.id, cite.sourceName)}
                                    </span>
                                    <span className="zb-source-name">{cite.sourceName}</span>
                                    {cite.isOfficial && (
                                      <span className="zb-badge zb-badge-official">
                                        {cite.badge || t.story.officialBadge}
                                      </span>
                                    )}
                                    <span className="zb-story-time">{relativeTime(cite.publishedAt, ui)}</span>
                                  </div>
                                  <div
                                    style={{
                                      marginTop: 4,
                                      fontSize: 13.5,
                                      fontWeight: 500,
                                      lineHeight: detectScriptLang(cite.title) === 'am' ? 1.6 : 1.4,
                                      color: 'var(--zb-on-surface)',
                                    }}
                                    lang={detectScriptLang(cite.title)}
                                  >
                                    {cite.title}
                                  </div>
                                </div>
                                <IconExternalLink size={14} style={{ color: 'var(--zb-on-surface-variant)', flexShrink: 0, marginTop: 3 }} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
