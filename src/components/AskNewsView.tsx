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
  IconCheck,
  IconChevronRight,
  IconCopy,
  IconCrown,
  IconExternalLink,
  IconScale,
  IconSend,
  IconShieldCheck,
  IconSparkles,
  IconX,
} from './Icons';

export const FREE_ASK_LIMIT = 3;

interface AskTurn {
  id: string;
  question: string;
  response?: AskResponse;
  error?: string;
}

interface AskNewsViewProps {
  ui: Lang;
  proPreview: boolean;
  remainingAsks: number;
  seededQuestion: string | null;
  onConsumeSeed: () => void;
  onAskSucceeded: () => void;
  onOpenPro: () => void;
}

const SOURCE_COLOR_BY_NAME = new Map(
  SOURCES.map((s) => [s.name.toLowerCase(), { id: s.id, color: s.color }]),
);

function getCitationBadgeColor(sourceName: string): { id: string; color: string } {
  const exact = SOURCE_COLOR_BY_NAME.get(sourceName.toLowerCase());
  if (exact) return exact;
  return { id: sourceName.toLowerCase().replace(/\s+/g, '-'), color: '#374151' };
}

export function AskNewsView({
  ui,
  proPreview,
  remainingAsks,
  seededQuestion,
  onConsumeSeed,
  onAskSucceeded,
  onOpenPro,
}: AskNewsViewProps) {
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
        const isLimit = err instanceof Error && err.message === 'rate_limit';
        const message = isLimit
          ? ui === 'am'
            ? 'በጣም ብዙ ጥያቄዎች ተልከዋል። እባክዎ ትንሽ ቆይተው ይሞክሩ።'
            : 'Too many requests. Please wait a moment and try again.'
          : t.ask.errorText;
        setTurns((prev) =>
          prev.map((item) => (item.id === turnId ? { ...item, error: message } : item)),
        );
        triggerHaptic('error');
      } finally {
        setAsking(false);
      }
    },
    [asking, onAskSucceeded, proPreview, remainingAsks, t.ask.errorText, ui],
  );

  // Pre-seed question from StoryCard "Ask AI" or EmptyState "Ask the News about..."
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

  const handleJumpCitation = (turnId: string, citeIndex: number) => {
    triggerHaptic('select');
    const key = `${turnId}:${citeIndex}`;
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
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        return;
      }
    }
    triggerHaptic('success');
    setCopiedId(turn.id);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedId((curr) => (curr === turn.id ? null : curr));
    }, 2000);
  };

  const quotaLabel = proPreview
    ? ui === 'am'
      ? 'ፕሮ · 150/ወር'
      : 'Pro · 150/mo'
    : ui === 'am'
      ? `${remainingAsks}/${FREE_ASK_LIMIT} ነጻ ዛሬ`
      : `${remainingAsks}/${FREE_ASK_LIMIT} free today`;

  return (
    <section className="zb-view" aria-label={t.ask.title}>
      <div className="zb-view-header">
        <div style={{ minWidth: 0 }}>
          <h1 className="zb-view-title" lang={ui}>
            {t.ask.title}
          </h1>
          <p className="zb-view-subtitle" lang={ui}>
            {t.ask.subtitle}
          </p>
        </div>

        <span
          className={`zb-quota-pill${exhausted ? ' is-exhausted' : ''}`}
          role="status"
          lang={ui}
        >
          {proPreview && <IconCrown size={12} />}
          <span>{quotaLabel}</span>
        </span>
      </div>

      <form
        className="zb-ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(input);
        }}
      >
        <div className="zb-ask-input-wrap">
          <input
            type="text"
            className="zb-input"
            value={input}
            maxLength={280}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.ask.placeholder}
            aria-label={t.ask.title}
            disabled={exhausted || asking}
            enterKeyHint="send"
          />
          {input && !asking && (
            <button
              type="button"
              className="zb-search-clear"
              aria-label={t.header.clearSearch}
              style={{ right: 4, top: '50%', transform: 'translateY(-50%)' }}
              onClick={() => setInput('')}
            >
              <IconX size={16} />
            </button>
          )}
        </div>

        <button
          type="submit"
          className="zb-ask-send"
          disabled={!input.trim() || asking || exhausted}
          aria-label={t.ask.submit}
        >
          <IconSend size={18} />
        </button>
      </form>

      {exhausted && (
        <div className="zb-amber-banner" role="status">
          <div className="zb-amber-banner-body">
            <IconCrown size={15} style={{ marginTop: 2, flexShrink: 0 }} />
            <span lang={ui}>{t.ask.quotaReached}</span>
          </div>
          <button
            type="button"
            className="zb-banner-retry"
            onClick={() => {
              triggerHaptic('light');
              onOpenPro();
            }}
          >
            {ui === 'am' ? 'ፕሮ' : 'Pro'}
          </button>
        </div>
      )}

      {turns.length === 0 && (
        <div>
          <div className="zb-section-label" lang={ui} style={{ marginBottom: 6 }}>
            {t.ask.examplesTitle}
          </div>
          <div className="zb-starter-list">
            {t.ask.examples.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="zb-starter-btn"
                disabled={asking || exhausted}
                onClick={() => void submitQuestion(prompt)}
                lang={ui}
              >
                <span>{prompt}</span>
                <IconChevronRight size={15} style={{ color: 'var(--zb-muted)', flexShrink: 0 }} />
              </button>
            ))}
          </div>
        </div>
      )}

      {turns.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="zb-copy-btn"
            onClick={() => {
              triggerHaptic('light');
              setTurns([]);
            }}
          >
            {t.ask.clear}
          </button>
        </div>
      )}

      <div className="zb-turn-list">
        {turns.map((turn) => {
          const res = turn.response;
          const isPending = !res && !turn.error;
          const qLang = detectScriptLang(turn.question);

          return (
            <div key={turn.id} style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="zb-question-bubble" lang={qLang}>
                {turn.question}
              </div>

              {isPending && (
                <div className="zb-ask-thinking" style={{ marginTop: 8 }} role="status">
                  <span className="zb-typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span lang={ui}>{t.ask.thinking}</span>
                </div>
              )}

              {turn.error && (
                <div className="zb-amber-banner" role="alert" style={{ marginTop: 8 }}>
                  <span lang={ui}>{turn.error}</span>
                  <button
                    type="button"
                    className="zb-banner-retry"
                    onClick={() => void submitQuestion(turn.question)}
                  >
                    {t.empty.retry}
                  </button>
                </div>
              )}

              {res && !res.covered && (
                <article className="zb-answer-card is-uncovered">
                  <div className="zb-answer-meta">
                    <span className="zb-provenance-pill" lang={ui}>
                      <IconScale size={12} />
                      {askModeLabel(res.mode, res.modelUsed, ui)}
                    </span>
                    {typeof res.corpusCount === 'number' && res.corpusCount > 0 && (
                      <span className="zb-card-time" lang={ui}>
                        {t.ask.corpusNote(res.corpusCount)}
                      </span>
                    )}
                  </div>
                  <h3
                    style={{
                      margin: '0 0 4px',
                      fontSize: 14.5,
                      fontWeight: 700,
                      color: 'var(--zb-amber-ink)',
                    }}
                    lang={ui}
                  >
                    {ui === 'am'
                      ? 'በቅርብ ጊዜ በተሰበሰቡ ዜናዎች ውስጥ አልተሸፈነም'
                      : 'Not covered in recent collected stories'}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      lineHeight: 1.5,
                      color: 'var(--zb-amber-ink)',
                    }}
                    lang={ui}
                  >
                    {t.ask.notCoveredBody}
                  </p>
                </article>
              )}

              {res && res.covered && (
                <article className="zb-answer-card">
                  <div className="zb-answer-meta">
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span
                        className={`zb-provenance-pill${res.mode === 'gemini' ? ' is-ai' : ''}`}
                        lang={ui}
                      >
                        {res.mode === 'gemini' && <IconSparkles size={11} />}
                        <span>{askModeLabel(res.mode, res.modelUsed, ui)}</span>
                      </span>
                      {typeof res.corpusCount === 'number' && res.corpusCount > 0 && (
                        <span className="zb-card-time" lang={ui}>
                          {t.ask.corpusNote(res.corpusCount)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="zb-copy-btn"
                      onClick={() => void handleCopy(turn)}
                    >
                      {copiedId === turn.id ? <IconCheck size={13} /> : <IconCopy size={13} />}
                      <span lang={ui}>
                        {copiedId === turn.id ? t.ask.copied : t.ask.copyBrief}
                      </span>
                    </button>
                  </div>

                  <p className="zb-answer-text" lang={detectScriptLang(res.answer)}>
                    {splitCitationSegments(res.answer, res.citations.length).map((seg, i) =>
                      seg.type === 'cite' ? (
                        <button
                          key={`cite-${i}-${seg.index}`}
                          type="button"
                          className="zb-cite-chip"
                          onClick={() => handleJumpCitation(turn.id, seg.index)}
                          aria-label={`Jump to source ${seg.index}`}
                        >
                          {seg.index}
                        </button>
                      ) : (
                        <span key={`txt-${i}`}>{seg.value}</span>
                      ),
                    )}
                  </p>

                  {res.citations.length > 0 && (
                    <ul className="zb-cite-list" aria-label={t.ask.sourcesTitle}>
                      {res.citations.map((cite, idx) => {
                        const num = idx + 1;
                        const key = `${turn.id}:${num}`;
                        const meta = getCitationBadgeColor(cite.sourceName);
                        const isHighlighted = highlightedCite === key;

                        return (
                          <li
                            key={`${cite.id}-${num}`}
                            ref={(el) => {
                              if (el) citeRefs.current.set(key, el);
                              else citeRefs.current.delete(key);
                            }}
                          >
                            <button
                              type="button"
                              className={`zb-cite-card${isHighlighted ? ' is-highlighted' : ''}`}
                              onClick={() => {
                                triggerHaptic('light');
                                openExternal(cite.url);
                              }}
                            >
                              <span className="zb-cite-num">{num}</span>

                              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                                <div className="zb-proof-source-meta">
                                  <span
                                    className={`zb-avatar${cite.isOfficial ? ' is-official' : ''}`}
                                    style={{
                                      width: 18,
                                      height: 18,
                                      fontSize: 8,
                                      backgroundColor: meta.color,
                                      borderWidth: 1,
                                    }}
                                    aria-hidden="true"
                                  >
                                    {getOutletInitials(meta.id, cite.sourceName)}
                                  </span>
                                  <span>{cite.sourceName}</span>
                                  {cite.isOfficial && (
                                    <span className="zb-badge zb-badge-official">
                                      <IconShieldCheck size={10} />
                                      {cite.badge || t.story.officialBadge}
                                    </span>
                                  )}
                                  <span className="zb-card-time" suppressHydrationWarning>
                                    {relativeTime(cite.publishedAt, ui)}
                                  </span>
                                </div>
                                <div
                                  className="zb-proof-source-title"
                                  lang={detectScriptLang(cite.title)}
                                >
                                  {cite.title}
                                </div>
                              </div>

                              <IconExternalLink
                                size={14}
                                style={{ color: 'var(--zb-muted)', flexShrink: 0, marginTop: 4 }}
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
