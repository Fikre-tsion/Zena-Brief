'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getOutletStyle } from '@/lib/figma-helpers';
import { detectScriptLang } from '@/lib/format';
import { SOURCES, type AskResponse, type Lang } from '@/lib/sources';
import { splitCitationSegments } from '@/lib/story-helpers';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { OutletMark } from './OutletMark';

export const FREE_ASK_LIMIT = 3;

interface AskTurn {
  id: string;
  question: string;
  response?: AskResponse;
  error?: string;
}

interface AskNewsFigmaViewProps {
  ui: Lang;
  proPreview: boolean;
  remainingAsks: number;
  seededQuestion: string | null;
  onConsumeSeed: () => void;
  onAskSucceeded: () => void;
  onOpenPro: () => void;
}

const SOURCE_ID_BY_NAME = new Map(SOURCES.map((s) => [s.name.toLowerCase(), s.id]));

export function AskNewsFigmaView({
  ui,
  proPreview,
  remainingAsks,
  seededQuestion,
  onConsumeSeed,
  onAskSucceeded,
  onOpenPro,
}: AskNewsFigmaViewProps) {
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const citeRefs = useRef<Map<string, HTMLElement>>(new Map());
  const exhausted = !proPreview && remainingAsks <= 0;

  const submitQuestion = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || asking) return;
      if (!proPreview && remainingAsks <= 0) {
        triggerHaptic('error');
        return;
      }

      const id = `ask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setAsking(true);
      setInput('');
      setTurns((prev) => [{ id, question }, ...prev]);
      triggerHaptic('light');

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, lang: ui }),
        });
        if (!res.ok) throw new Error(res.status === 429 ? 'rate_limit' : `http_${res.status}`);
        const data = (await res.json()) as AskResponse;
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, response: data } : t)));
        onAskSucceeded();
        triggerHaptic(data.covered ? 'success' : 'light');
      } catch (err) {
        const msg =
          err instanceof Error && err.message === 'rate_limit'
            ? ui === 'am'
              ? 'በጣም ብዙ ጥያቄዎች ተልከዋል። ትንሽ ቆይተው ይሞክሩ።'
              : 'Too many requests. Please wait a moment and try again.'
            : ui === 'am'
              ? 'አሁን መልስ መስጠት አልተቻለም። እባክዎ እንደገና ይሞክሩ።'
              : 'Could not answer right now. Please try again shortly.';
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, error: msg } : t)));
        triggerHaptic('error');
      } finally {
        setAsking(false);
      }
    },
    [asking, onAskSucceeded, proPreview, remainingAsks, ui],
  );

  useEffect(() => {
    if (!seededQuestion) return;
    const clean = seededQuestion.trim();
    onConsumeSeed();
    if (clean && !exhausted && !asking) {
      void submitQuestion(clean);
    }
  }, [asking, exhausted, onConsumeSeed, seededQuestion, submitQuestion]);

  const jumpToCite = (turnId: string, idx: number) => {
    const key = `${turnId}:${idx}`;
    const el = citeRefs.current.get(key);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlighted(key);
    window.setTimeout(() => setHighlighted((c) => (c === key ? null : c)), 1800);
  };

  const copyTurn = async (turn: AskTurn) => {
    if (!turn.response) return;
    const lines = [turn.response.answer];
    if (turn.response.citations.length > 0) {
      lines.push('');
      turn.response.citations.forEach((c, i) => {
        lines.push(`[${i + 1}] ${c.sourceName}: ${c.title} — ${c.url}`);
      });
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(turn.id);
      window.setTimeout(() => setCopiedId((c) => (c === turn.id ? null : c)), 1800);
    } catch {
      // Ignore clipboard denials.
    }
  };

  const samplePrompts =
    ui === 'am'
      ? [
          { q: 'ዛሬ ከብሔራዊ ባንክ (NBE) አዲስ መመሪያ ወይም ጨረታ አለ?', guardrail: false },
          { q: 'የዛሬ ዋና የኢትዮጵያ የቢዝነስና ኢኮኖሚ ዜናዎችን አጠቃልልልኝ።', guardrail: false },
          { q: 'የጥበቃ ሙከራ፡ የ2030 የዓለም ዋንጫ ማን አሸነፈ?', guardrail: true },
        ]
      : [
          { q: 'What are the latest NBE or banking updates this week?', guardrail: false },
          { q: 'Summarize Ethiopia’s top business and market stories.', guardrail: false },
          { q: 'Test Guardrail: Who won the 2030 World Cup?', guardrail: true },
        ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Dark Hero with Figma Signal Wave */}
      <header className="zf-ask-hero">
        <div className="zf-ask-art" aria-hidden="true">
          <img src="/figma/ask-signal-wave.png" alt="" />
          <div className="zf-ask-art-mask" />
        </div>

        <div className="zf-ask-hero-content">
          <div className="zf-ask-quota">
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                backgroundColor: exhausted ? '#ff9c76' : '#81c995',
              }}
            />
            <span>
              {proPreview
                ? ui === 'am'
                  ? 'ፕሮ ያልተገደበ'
                  : 'Pro Unlimited'
                : ui === 'am'
                  ? `ዛሬ ${remainingAsks}/${FREE_ASK_LIMIT} ነጻ`
                  : `${remainingAsks}/${FREE_ASK_LIMIT} free today`}
            </span>
          </div>

          <h1 className="zf-ask-title" lang={ui}>
            {ui === 'am' ? 'ዜናውን ይጠይቁ' : 'Ask the News'}
            <span style={{ color: 'var(--bright)' }} aria-hidden="true">.</span>
          </h1>
          <p className="zf-ask-sub" lang={ui}>
            {ui === 'am'
              ? 'መልሶች የሚመሠረቱት ባለፉት 7 ቀናት በተሰበሰቡ ዜናዎች ላይ ብቻ ነው።'
              : 'Answers come only from the last 7 days of Ethiopian news.'}
          </p>
        </div>

        <form
          className="zf-ask-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(input);
          }}
        >
          <img
            src="/figma/sparkle-ink.svg"
            alt=""
            width={20}
            height={20}
            style={{ display: 'block', flexShrink: 0 }}
          />
          <input
            type="text"
            className="zf-ask-input"
            value={input}
            maxLength={280}
            onChange={(e) => setInput(e.target.value)}
            placeholder={ui === 'am' ? 'ስለ አንድ ዜና ይጠይቁ…' : 'Ask about a story…'}
            aria-label={ui === 'am' ? 'ስለ ዜና ጥያቄ ያስገቡ' : 'Ask a question'}
            disabled={exhausted || asking}
            enterKeyHint="send"
          />
          <button
            type="submit"
            className="zf-ask-send"
            disabled={!input.trim() || asking || exhausted}
            aria-label={ui === 'am' ? 'ላክ' : 'Submit question'}
          >
            <img
              src="/figma/submit-arrow.svg"
              alt=""
              width={22}
              height={22}
              style={{ display: 'block' }}
            />
          </button>
        </form>
      </header>

      {/* Body */}
      <div style={{ padding: '18px 18px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {exhausted && (
          <div className="zf-ask-card is-guardrail" role="status">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src="/figma/info-gold.svg" alt="" width={18} height={18} style={{ display: 'block' }} />
              <span style={{ flex: '1 1 auto', fontSize: 13, fontWeight: 600, color: 'var(--gold)' }}>
                {ui === 'am'
                  ? 'የዛሬ ነጻ ገደብ ተጠናቋል። ፕሮ ማሳያን ይክፈቱ።'
                  : 'Daily free limit reached. Preview Pro for unlimited Q&A.'}
              </span>
              <button
                type="button"
                className="zf-btn-reset"
                style={{
                  backgroundColor: 'var(--bright)',
                  color: '#171714',
                  padding: '8px 14px',
                  borderRadius: 20,
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
                onClick={onOpenPro}
              >
                {ui === 'am' ? 'ፕሮ' : 'Pro'}
              </button>
            </div>
          </div>
        )}

        {/* Active Live Turns */}
        {turns.map((turn) => {
          const res = turn.response;
          const pending = !res && !turn.error;
          return (
            <div key={turn.id} className={`zf-ask-card${res && !res.covered ? ' is-guardrail' : ''}`}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                {res && !res.covered && (
                  <img
                    src="/figma/shield-gold.svg"
                    alt=""
                    width={17}
                    height={17}
                    style={{ display: 'block', marginTop: 4, flexShrink: 0 }}
                  />
                )}
                <div
                  className={detectScriptLang(turn.question) === 'am' ? 'zf-headline-am' : 'zf-ask-q-serif'}
                  style={
                    detectScriptLang(turn.question) === 'am'
                      ? { flex: '1 1 auto', fontSize: 16, fontWeight: 600, color: 'var(--ink)' }
                      : undefined
                  }
                >
                  {turn.question}
                </div>
              </div>

              {pending && (
                <div style={{ fontSize: 13.5, color: 'var(--mute)', fontWeight: 500 }}>
                  {ui === 'am' ? 'የተሰበሰቡ ምንጮችን በመፈተሽ ላይ…' : 'Checking collected Ethiopian sources…'}
                </div>
              )}

              {turn.error && (
                <div style={{ fontSize: 13.5, color: 'var(--gold)', fontWeight: 600 }}>
                  {turn.error}
                </div>
              )}

              {res && !res.covered && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>
                    {ui === 'am'
                      ? 'በተሰበሰቡ ዜናዎች ውስጥ አልተሸፈነም'
                      : 'Not covered in recent collected stories'}
                  </div>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: '21px', color: 'var(--gold)' }}>
                    {res.answer ||
                      (ui === 'am'
                        ? 'ይህን ጥያቄ የሚደግፍ የተረጋገጠ ምንጭ የለም።'
                        : 'No verified source in the last 7 days of reporting addresses this question.')}
                  </p>
                </div>
              )}

              {res && res.covered && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <img
                      src="/figma/sparkle-link.svg"
                      alt=""
                      width={18}
                      height={18}
                      style={{ display: 'block' }}
                    />
                    <span style={{ flex: '1 1 auto', fontSize: 13, fontWeight: 600, color: 'var(--link)' }}>
                      {ui === 'am' ? 'በምንጭ የተደገፈ መልስ' : 'Grounded answer'}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--green)' }}>
                      <img src="/figma/check-circle-sm.svg" alt="" width={15} height={15} style={{ display: 'block' }} />
                      {res.citations.length} {res.citations.length === 1 ? 'source' : 'sources'}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: 0,
                      fontSize: 15,
                      lineHeight: '23px',
                      color: 'var(--body)',
                    }}
                    lang={detectScriptLang(res.answer)}
                  >
                    {splitCitationSegments(res.answer, res.citations.length).map((seg, i) =>
                      seg.type === 'cite' ? (
                        <button
                          key={`c-${i}-${seg.index}`}
                          type="button"
                          className="zf-cite-chip"
                          onClick={() => jumpToCite(turn.id, seg.index)}
                        >
                          [{seg.index}]
                        </button>
                      ) : (
                        <span key={`t-${i}`}>{seg.value}</span>
                      ),
                    )}
                  </p>

                  {res.citations.length > 0 && (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ flex: '1 1 auto', fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>
                          {ui === 'am' ? 'የምንጭ ማገናኛዎች' : 'Publisher links'}
                        </span>
                        <button
                          type="button"
                          className="zf-btn-reset"
                          style={{ fontSize: 12, fontWeight: 600, color: 'var(--link)', padding: '4px 8px' }}
                          onClick={() => void copyTurn(turn)}
                        >
                          {copiedId === turn.id
                            ? ui === 'am'
                              ? 'ተቀድቷል'
                              : 'Copied'
                            : ui === 'am'
                              ? 'ቅዳ'
                              : 'Copy'}
                        </button>
                      </div>

                      <div className="zf-cite-links-box">
                        {res.citations.map((cite, idx) => {
                          const key = `${turn.id}:${idx + 1}`;
                          const sid =
                            SOURCE_ID_BY_NAME.get(cite.sourceName.toLowerCase()) || cite.sourceName;
                          return (
                            <button
                              key={`${cite.id}-${idx}`}
                              ref={(el) => {
                                if (el) citeRefs.current.set(key, el);
                                else citeRefs.current.delete(key);
                              }}
                              type="button"
                              className={`zf-cite-row${highlighted === key ? ' is-highlighted' : ''}`}
                              onClick={() => {
                                triggerHaptic('light');
                                openExternal(cite.url);
                              }}
                            >
                              <OutletMark sourceId={sid} sourceName={cite.sourceName} size={24} />
                              <span
                                style={{
                                  flex: '1 1 auto',
                                  minWidth: 0,
                                  fontSize: 13,
                                  fontWeight: 600,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {cite.sourceName}
                              </span>
                              <img
                                src="/figma/external-link-ink.svg"
                                alt=""
                                width={17}
                                height={17}
                                className="zf-icon-adapt"
                                style={{ display: 'block', flexShrink: 0 }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Try a question header + live clickable examples */}
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: turns.length > 0 ? 6 : 0 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.65px', color: 'var(--ink)' }} lang={ui}>
            {ui === 'am' ? 'ጥያቄ ይሞክሩ' : 'Try a question'}
          </h2>
          {turns.length > 0 ? (
            <button
              type="button"
              className="zf-btn-reset"
              style={{ fontSize: 12, fontWeight: 600, color: 'var(--link)' }}
              onClick={() => setTurns([])}
            >
              {ui === 'am' ? 'አጽዳ' : 'Clear'}
            </button>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--mute)' }}>
              {ui === 'am' ? 'ቀጥታ ምሳሌዎች' : 'Live examples'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {samplePrompts.map((item) => (
            <button
              key={item.q}
              type="button"
              className={`zf-ask-card${item.guardrail ? ' is-guardrail' : ''}`}
              disabled={asking || exhausted}
              style={{ border: item.guardrail ? undefined : 'none', cursor: 'pointer', textAlign: 'left' }}
              onClick={() => void submitQuestion(item.q)}
            >
              <div className="zf-ask-prompt-btn" style={{ pointerEvents: 'none' }}>
                {item.guardrail && (
                  <img
                    src="/figma/shield-gold.svg"
                    alt=""
                    width={16}
                    height={16}
                    style={{ display: 'block', flexShrink: 0 }}
                  />
                )}
                <span
                  className={item.guardrail ? undefined : 'zf-ask-q-serif'}
                  style={
                    item.guardrail
                      ? {
                          flex: '1 1 auto',
                          fontSize: 14,
                          fontWeight: 600,
                          lineHeight: '20px',
                          color: 'var(--gold)',
                        }
                      : undefined
                  }
                >
                  {item.q}
                </span>
                <img
                  src={item.guardrail ? '/figma/chevron-down-gold.svg' : '/figma/chevron-down-ask.svg'}
                  alt=""
                  width={19}
                  height={19}
                  className={item.guardrail ? undefined : 'zf-icon-adapt'}
                  style={{ display: 'block', flexShrink: 0 }}
                />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Unused guard */}
      {false && getOutletStyle('nbe').letter}
    </div>
  );
}
