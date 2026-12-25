'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDecisionBriefCopy, parseDecisionBrief } from '@/lib/decision-brief';
import { getOutletStyle, getStoryImageUrl, getTopicTone } from '@/lib/figma-helpers';
import { detectScriptLang } from '@/lib/format';
import { SOURCES, type AskResponse, type FeedResponse, type Lang, type Story } from '@/lib/sources';
import { splitCitationSegments } from '@/lib/story-helpers';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { useAudioBriefing } from './AudioBriefingProvider';
import {
  IconArrowRight,
  IconArrowUp,
  IconCheckCircle,
  IconShield,
  IconSparkle,
  IconVolume,
} from './ModernIcons';
import { OutletMark } from './OutletMark';
import { StoryImage } from './StoryImage';
import { UpgradePill } from './UpgradePill';

export const FREE_ASK_LIMIT = 3;

interface AskTurn {
  id: string;
  question: string;
  response?: AskResponse;
  error?: string;
}

interface AskNewsFigmaViewProps {
  ui: Lang;
  firstName: string | null;
  feed: FeedResponse | null;
  proPreview: boolean;
  remainingAsks: number;
  seededQuestion: string | null;
  onConsumeSeed: () => void;
  onAskSucceeded: () => void;
  onOpenPro: () => void;
  onFeedback?: (rating: 'helpful' | 'needs_work', contextId: string) => void;
  onToast?: (message: string) => void;
}

const SOURCE_ID_BY_NAME = new Map(SOURCES.map((s) => [s.name.toLowerCase(), s.id]));

/**
 * 04 · Ask the News — Light Airy Floating Orb layout matching Figma v2.
 * Uses real Telegram firstName only (never hardcoded fake names) and live story thumbnails.
 */
export function AskNewsFigmaView({
  ui,
  firstName,
  feed,
  proPreview,
  remainingAsks,
  seededQuestion,
  onConsumeSeed,
  onAskSucceeded,
  onOpenPro,
  onFeedback,
  onToast,
}: AskNewsFigmaViewProps) {
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const [turnVotes, setTurnVotes] = useState<Record<string, 'helpful' | 'needs_work'>>({});
  const [promptPage, setPromptPage] = useState(0);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const citeRefs = useRef<Map<string, HTMLElement>>(new Map());
  const exhausted = !proPreview && remainingAsks <= 0;

  const sendMlFeedback = useCallback(
    (rating: 'helpful' | 'needs_work' | 'click', featureVector?: number[]) => {
      if (!featureVector || featureVector.length !== 7) return;
      void fetch('/api/ask/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, featureVector }),
        keepalive: true,
      }).catch(() => {
        // Non-blocking online learning event; never disrupt reading UI.
      });
    },
    [],
  );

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
    const text = formatDecisionBriefCopy(
      turn.question,
      turn.response.answer,
      turn.response.citations,
      ui,
    );
    try {
      await navigator.clipboard.writeText(text);
      triggerHaptic('success');
      setCopiedId(turn.id);
      onToast?.(ui === 'am' ? 'ከምንጮች ጋር ተቀድቷል ✓' : 'Copied with citations ✓');
      window.setTimeout(() => setCopiedId((c) => (c === turn.id ? null : c)), 2200);
    } catch {
      // Ignore clipboard denials.
    }
  };

  const suggestedPages = useMemo<
    ReadonlyArray<ReadonlyArray<{ q: string; guardrail?: boolean; matchStory?: Story | null }>>
  >(() => {
    const stories = feed?.stories ?? [];
    const banking = stories.find((s) => s.topic === 'markets' || s.topic === 'business') ?? stories[0] ?? null;
    const official =
      stories.find((s) => s.articles.some((a) => a.isOfficial) || (s.regulators?.length ?? 0) > 0) ??
      stories[1] ??
      stories[0] ??
      null;
    const other = stories[2] ?? stories[0] ?? null;

    if (ui === 'am') {
      return [
        [
          { q: 'በዚህ ሳምንት በባንክና ገበያ ምን ተዘገበ?', matchStory: banking },
          { q: 'ከብሔራዊ ባንክ (NBE) አዲስ መመሪያ አለ?', matchStory: official },
        ],
        [
          { q: 'የኢትዮጵያ ዋና የቢዝነስ ዜናዎችን አጠቃልልልኝ።', matchStory: other },
          { q: 'የጥበቃ ሙከራ፡ የ2030 ዓለም ዋንጫ ማን አሸነፈ?', guardrail: true, matchStory: null },
        ],
        [
          { q: 'ስለ ECMA፣ ESX እና የካፒታል ገበያ አዲስ መረጃ አለ?', matchStory: official },
          { q: 'የቴሌኮም፣ ፊንቴክና ገበያ እንቅስቃሴዎችን አጠቃልል።', matchStory: banking },
        ],
      ];
    }

    return [
      [
        { q: 'What happened in banking this week?', matchStory: banking },
        { q: 'Any new NBE directives?', matchStory: official },
      ],
      [
        { q: 'Summarize Ethiopia’s top business stories.', matchStory: other },
        { q: 'Test Guardrail: Who won the 2030 World Cup?', guardrail: true, matchStory: null },
      ],
      [
        { q: 'Any ECMA, ESX, or capital market updates this week?', matchStory: official },
        { q: 'Summarize telecom, fintech & market moves.', matchStory: banking },
      ],
    ];
  }, [feed?.stories, ui]);

  const activeSuggestions = suggestedPages[promptPage % suggestedPages.length];
  const audio = useAudioBriefing();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto' }}>
      {/* Light Top Bar */}
      <header className="zf-appbar" style={{ paddingRight: 18 }}>
        <img
          src="/figma/zena-z-logo.png"
          alt="Zena Brief"
          width={30}
          height={30}
          style={{ display: 'block', flexShrink: 0, objectFit: 'contain' }}
        />
        <h1 className="zf-appbar-title" style={{ fontSize: 21 }} lang={ui}>
          {ui === 'am' ? 'ዜና ብሪፍ' : 'Zena Brief'}
        </h1>

        <UpgradePill
          ui={ui}
          proPreview={proPreview}
          variant="compact"
          onClick={onOpenPro}
        />
      </header>

      {!proPreview && (
        <div className="zf-ask-quota-row">
          <button
            type="button"
            className="zf-ask-quota-chip"
            onClick={() => {
              triggerHaptic('select');
              onOpenPro();
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                backgroundColor: exhausted ? 'var(--gold)' : 'var(--signal)',
                flexShrink: 0,
              }}
            />
            <span lang={ui}>
              {ui === 'am'
                ? `${remainingAsks} ነጻ ማጠቃለያ ቀርቷል`
                : `${remainingAsks} free ${remainingAsks === 1 ? 'brief' : 'briefs'} left today`}
            </span>
            <span aria-hidden="true">·</span>
            <span style={{ color: 'var(--link)', fontWeight: 700 }}>
              {ui === 'am' ? 'ያሳድጉ' : 'Upgrade'}
            </span>
          </button>
        </div>
      )}

      <div style={{ padding: '2px 18px 14px', display: 'flex', flexDirection: 'column', flex: '1 1 auto', gap: 12 }}>
        {/* Empty State: Glowing Floating Orb + Greeting + Suggested Cards */}
        {turns.length === 0 ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', paddingTop: 4 }}>
              <div className="zf-ask-orb-wrap" aria-hidden="true">
                <img src="/figma/ask-orb.png" alt="" />
              </div>

              <span style={{ fontSize: 15, fontWeight: 500, color: 'var(--mute)', marginBottom: 4 }}>
                {firstName
                  ? ui === 'am'
                    ? `ሰላም፣ ${firstName}`
                    : `Hello, ${firstName}`
                  : ui === 'am'
                    ? 'ሰላም'
                    : 'Hello'}
              </span>

              <h2
                className={`zf-page-title-serif${ui === 'am' ? ' zf-ethiopic' : ''}`}
                lang={ui}
                style={{ fontSize: ui === 'am' ? 28 : 34, lineHeight: ui === 'am' ? '38px' : '38px' }}
              >
                {ui === 'am' ? 'የዛሬውን ዜና ይጠይቁ' : 'Ask today’s news'}
                <span className="zf-page-dot" aria-hidden="true">.</span>
              </h2>

              <p
                style={{
                  margin: '8px 0 0',
                  maxWidth: 290,
                  fontSize: 14,
                  lineHeight: ui === 'am' ? '22px' : '20px',
                  color: 'var(--mute)',
                }}
                lang={ui}
              >
                {ui === 'am'
                  ? 'መልሶች የሚመሠረቱት ባለፉት ሰባት ቀናት በተሰበሰቡ ዜናዎች ላይ ብቻ ነው።'
                  : 'Answers use only the past seven days of collected Ethiopian news.'}
              </p>
            </div>

            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--mute)' }}>
                  {ui === 'am' ? 'የሚጠቁሙ ጥያቄዎች' : 'SUGGESTED QUESTIONS'}
                </span>
                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 600, color: 'var(--link)' }}
                  onClick={() => {
                    triggerHaptic('select');
                    setPromptPage((p) => (p + 1) % suggestedPages.length);
                  }}
                >
                  <span>{ui === 'am' ? 'ሌሎች' : 'More'}</span>
                  <IconArrowRight size={14} />
                </button>
              </div>

              {activeSuggestions.map((item) => {
                const s = item.matchStory;
                const tone = s ? getTopicTone(s.topic, s.articles.some((a) => a.isOfficial)) : null;
                const st = s ? getOutletStyle(s.articles[0].sourceId, s.articles[0].sourceName) : null;
                return (
                  <button
                    key={item.q}
                    type="button"
                    className="zf-ask-suggest-card"
                    disabled={asking || exhausted}
                    onClick={() => void submitQuestion(item.q)}
                  >
                    <div
                      style={{
                        width: 56,
                        height: 44,
                        borderRadius: 10,
                        overflow: 'hidden',
                        flexShrink: 0,
                        background: item.guardrail ? 'var(--cream)' : tone?.bg || 'var(--soft)',
                        border: item.guardrail ? '1px solid var(--rim)' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: item.guardrail ? 'var(--gold)' : '#ffffff',
                      }}
                      aria-hidden="true"
                    >
                      {item.guardrail ? (
                        <IconShield size={18} />
                      ) : s ? (
                        <StoryImage
                          src={getStoryImageUrl(s)}
                          alt=""
                          fallback={
                            <span className="zf-serif" style={{ fontSize: 16, fontWeight: 700 }}>
                              {st?.letter ?? 'Z'}
                            </span>
                          }
                        />
                      ) : (
                        <IconSparkle size={18} />
                      )}
                    </div>

                    <span
                      style={{
                        flex: '1 1 auto',
                        minWidth: 0,
                        fontSize: 14,
                        fontWeight: 600,
                        lineHeight: '19px',
                        color: item.guardrail ? 'var(--gold)' : 'var(--ink)',
                      }}
                      lang={ui}
                    >
                      {item.q}
                    </span>

                    <IconArrowRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          /* Active Conversation Turns */
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: '1 1 auto' }}
            aria-live="polite"
            aria-atomic="false"
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.6px', color: 'var(--mute)' }}>
                {ui === 'am' ? 'በምንጭ የተደገፈ ውይይት' : 'GROUNDED ANSWERS'}
              </span>
              <button
                type="button"
                className="zf-btn-reset"
                style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--link)' }}
                onClick={() => setTurns([])}
              >
                {ui === 'am' ? 'አዲስ ውይይት' : 'New chat'}
              </button>
            </div>

            {turns.map((turn) => {
              const res = turn.response;
              const pending = !res && !turn.error;
              return (
                <div key={turn.id} className={`zf-ask-turn-card${res && !res.covered ? ' is-guardrail' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    {res && !res.covered && (
                      <IconShield size={17} style={{ color: 'var(--gold)', marginTop: 3, flexShrink: 0 }} />
                    )}
                    <div
                      className={detectScriptLang(turn.question) === 'am' ? 'zf-headline-am' : 'zf-serif'}
                      style={{ fontSize: detectScriptLang(turn.question) === 'am' ? 16 : 19, fontWeight: 600, color: 'var(--ink)', lineHeight: '24px' }}
                    >
                      {turn.question}
                    </div>
                  </div>

                  {pending && (
                    <div style={{ fontSize: 13.5, color: 'var(--mute)' }}>
                      {ui === 'am' ? 'የተሰበሰቡ ምንጮችን በመፈተሽ ላይ…' : 'Checking collected Ethiopian sources…'}
                    </div>
                  )}

                  {turn.error && (
                    <div style={{ fontSize: 13.5, color: 'var(--gold)', fontWeight: 600 }}>
                      {turn.error}
                    </div>
                  )}

                  {res && !res.covered && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)' }}>
                          {ui === 'am'
                            ? 'በተሰበሰቡ ዜናዎች ውስጥ አልተሸፈነም'
                            : 'Not covered in recent collected stories'}
                        </div>
                        {res.retrieval?.abstainedLocally && (
                          <span className="zf-ml-chip is-guardrail">
                            {ui === 'am'
                              ? `አካባቢያዊ ጥበቃ · ${res.retrieval.queryMs.toFixed(1)}ms`
                              : `Local guardrail · ${res.retrieval.queryMs.toFixed(1)}ms`}
                          </span>
                        )}
                      </div>
                      <p style={{ margin: 0, fontSize: 14, lineHeight: '21px', color: 'var(--gold)' }}>
                        {res.answer ||
                          (ui === 'am'
                            ? 'ይህን ጥያቄ የሚደግፍ የተረጋገጠ ምንጭ የለም።'
                            : 'No verified source in the last 7 days of reporting addresses this question.')}
                      </p>
                      <button
                        type="button"
                        className="zf-ask-listen-btn"
                        aria-pressed={audio.isPlayingTrack(`ask:${turn.id}`)}
                        onClick={() =>
                          audio.playSingle({
                            id: `ask:${turn.id}`,
                            sourceLabel: 'Ask Zena',
                            headline: turn.question,
                            body:
                              res.answer ||
                              (ui === 'am'
                                ? 'ይህን ጥያቄ የሚደግፍ የተረጋገጠ ምንጭ የለም።'
                                : 'Not covered in recent collected stories.'),
                            lang: detectScriptLang(res.answer || turn.question),
                          })
                        }
                      >
                        <IconVolume size={13.5} />
                        <span>
                          {audio.isPlayingTrack(`ask:${turn.id}`)
                            ? ui === 'am'
                              ? 'አቁም'
                              : 'Pause'
                            : ui === 'am'
                              ? 'ያዳምጡ'
                              : 'Listen'}
                        </span>
                      </button>
                    </div>
                  )}

                  {res && res.covered && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <IconSparkle size={14.5} style={{ color: 'var(--link)' }} />
                        <span style={{ flex: '1 1 auto', fontSize: 13, fontWeight: 700, color: 'var(--link)' }}>
                          {ui === 'am' ? 'በምንጭ የተደገፈ መልስ' : 'Grounded answer'}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--green-ink)' }}>
                          <IconCheckCircle size={14} />
                          <span>{res.citations.length} {res.citations.length === 1 ? 'source' : 'sources'}</span>
                        </span>
                      </div>

                      {(() => {
                        const parsedBrief = parseDecisionBrief(res.answer);
                        const renderInline = (text: string, prefix: string) =>
                          splitCitationSegments(text, res.citations.length).map((seg, i) =>
                            seg.type === 'cite' ? (
                              <button
                                key={`${prefix}-c-${i}-${seg.index}`}
                                type="button"
                                className="zf-cite-chip"
                                onClick={() => jumpToCite(turn.id, seg.index)}
                              >
                                [{seg.index}]
                              </button>
                            ) : (
                              <span key={`${prefix}-t-${i}`}>{seg.value}</span>
                            ),
                          );

                        if (parsedBrief.keyTakeaway || parsedBrief.whoIsAffected) {
                          return (
                            <div className="zf-brief-structured" lang={detectScriptLang(res.answer)}>
                              {parsedBrief.keyTakeaway && (
                                <p style={{ margin: 0, fontSize: 15, lineHeight: '23px', color: 'var(--ink)' }}>
                                  <strong className="zf-brief-label">
                                    {ui === 'am' ? 'ዋና ነጥብ፡ ' : 'Key Takeaway: '}
                                  </strong>
                                  {renderInline(parsedBrief.keyTakeaway, 'kt')}
                                </p>
                              )}
                              {parsedBrief.whoIsAffected && (
                                <p style={{ margin: 0, fontSize: 13.5, lineHeight: '20px', color: 'var(--body)' }}>
                                  <strong className="zf-brief-label is-affected">
                                    {ui === 'am' ? 'የሚነካቸው፡ ' : 'Who Is Affected: '}
                                  </strong>
                                  {renderInline(parsedBrief.whoIsAffected, 'wa')}
                                </p>
                              )}
                            </div>
                          );
                        }

                        return (
                          <p
                            style={{ margin: 0, fontSize: 15, lineHeight: '23px', color: 'var(--body)' }}
                            lang={detectScriptLang(res.answer)}
                          >
                            {renderInline(res.answer, 'p')}
                          </p>
                        );
                      })()}

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`zf-ask-listen-btn${audio.isPlayingTrack(`ask:${turn.id}`) ? ' is-live' : ''}`}
                          aria-pressed={audio.isPlayingTrack(`ask:${turn.id}`)}
                          aria-label={
                            audio.isPlayingTrack(`ask:${turn.id}`)
                              ? ui === 'am'
                                ? 'መልሱን ማንበብ አቁም'
                                : 'Pause answer audio'
                              : ui === 'am'
                                ? 'መልሱን በድምፅ ያዳምጡ'
                                : 'Listen to grounded answer'
                          }
                          onClick={() =>
                            audio.playSingle({
                              id: `ask:${turn.id}`,
                              sourceLabel: ui === 'am' ? 'ዜና ብሪፍ AI' : 'Ask Zena',
                              headline: turn.question,
                              body: res.answer,
                              lang: detectScriptLang(res.answer),
                            })
                          }
                        >
                          {audio.isPlayingTrack(`ask:${turn.id}`) ? (
                            <span className="zf-wave is-live is-compact" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                          ) : (
                            <IconVolume size={13.5} />
                          )}
                          <span>
                            {audio.isPlayingTrack(`ask:${turn.id}`)
                              ? ui === 'am'
                                ? 'አቁም'
                                : 'Pause'
                              : ui === 'am'
                                ? 'ያዳምጡ'
                                : 'Listen'}
                          </span>
                        </button>
                        {res.retrieval && (
                          <span
                            className="zf-ml-chip"
                            title={`${res.retrieval.modelVersion} · ${res.retrieval.candidatesScored} scored · ${res.retrieval.queryMs.toFixed(1)}ms`}
                          >
                            {Math.round(res.retrieval.confidence * 100)}% {ui === 'am' ? 'ተመሳሳይነት' : 'match'} · {res.retrieval.modelVersion.replace('zena-ir-', '')}
                          </span>
                        )}
                      </div>

                      {res.citations.length > 0 && (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }}>
                              {ui === 'am' ? 'የምንጭ ማገናኛዎች' : 'Publisher links'}
                            </span>
                            <button
                              type="button"
                              className="zf-btn-reset"
                              style={{ fontSize: 12, fontWeight: 600, color: 'var(--link)', padding: '4px 6px' }}
                              onClick={() => void copyTurn(turn)}
                            >
                              {copiedId === turn.id
                                ? ui === 'am' ? 'ከምንጮች ጋር ተቀድቷል ✓' : 'Copied with citations ✓'
                                : ui === 'am' ? 'ቅዳ' : 'Copy'}
                            </button>
                          </div>

                          <div style={{ borderRadius: 12, border: '1px solid var(--line)', overflow: 'hidden', backgroundColor: 'var(--paper)' }}>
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
                                    sendMlFeedback('click', res.retrieval?.learningFeatures);
                                    openExternal(cite.url);
                                  }}
                                >
                                  <OutletMark sourceId={sid} sourceName={cite.sourceName} size={23} />
                                  <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {cite.sourceName}
                                  </span>
                                  <IconArrowRight size={15} style={{ color: 'var(--mute)', flexShrink: 0 }} />
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                      {onFeedback && (
                        <div style={{ paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                          {turnVotes[turn.id] ? (
                            <div className="zf-appreciation-box" role="status">
                              <span style={{ flex: '1 1 auto' }}>
                                {turnVotes[turn.id] === 'helpful'
                                  ? ui === 'am'
                                    ? 'ተመዝግቧል — እንደጠቀመዎት ደስ ብሎናል።'
                                    : 'Noted — glad that hit the mark.'
                                  : ui === 'am'
                                    ? 'አመሰግናለሁ — መልሶቻችንን ለማሻሻል ይረዳናል።'
                                    : 'Fair call — thanks for helping us sharpen Ask News.'}
                              </span>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 11.5, color: 'var(--mute)', marginRight: 'auto' }}>
                                {ui === 'am' ? 'መልሱ ጠቃሚ ነበር?' : 'Rate answer'}
                              </span>
                              <button
                                type="button"
                                className="zf-feedback-chip"
                                style={{ minHeight: 28, fontSize: 11, padding: '0 9px' }}
                                onClick={() => {
                                  triggerHaptic('select');
                                  setTurnVotes((v) => ({ ...v, [turn.id]: 'helpful' }));
                                  sendMlFeedback('helpful', res.retrieval?.learningFeatures);
                                  onFeedback('helpful', turn.id);
                                }}
                              >
                                {ui === 'am' ? 'ጠቃሚ' : 'Helpful'}
                              </button>
                              <button
                                type="button"
                                className="zf-feedback-chip"
                                style={{ minHeight: 28, fontSize: 11, padding: '0 9px' }}
                                onClick={() => {
                                  triggerHaptic('select');
                                  setTurnVotes((v) => ({ ...v, [turn.id]: 'needs_work' }));
                                  sendMlFeedback('needs_work', res.retrieval?.learningFeatures);
                                  onFeedback('needs_work', turn.id);
                                }}
                              >
                                {ui === 'am' ? 'አሻሽል' : 'Needs work'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Minimalist Daily Limit Strip — direct CTA, zero fluff */}
        {exhausted && (
          <div className="zf-cta-limit-card" role="status">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)', lineHeight: '20px' }} lang={ui}>
                  {ui === 'am' ? `ዛሬ ${FREE_ASK_LIMIT}/${FREE_ASK_LIMIT} ተጠቅመዋል` : `${FREE_ASK_LIMIT}/${FREE_ASK_LIMIT} used today`}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--mute)', marginTop: 2 }} lang={ui}>
                  {ui === 'am' ? 'ያልተገደበ Ask AI · 200 ብር/ወር' : 'Unlimited Ask AI · 200 ETB/mo'}
                </div>
              </div>

              <button
                type="button"
                className="zf-btn-reset"
                style={{
                  minHeight: 38,
                  padding: '0 16px',
                  borderRadius: 99,
                  backgroundColor: 'var(--ink)',
                  color: 'var(--paper)',
                  fontSize: 13.5,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
                onClick={() => {
                  triggerHaptic('medium');
                  onOpenPro();
                }}
              >
                <span>{ui === 'am' ? 'ፕሮ' : 'Go Pro'}</span>
                <IconArrowRight size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTop: '1px solid var(--line)', fontSize: 11, color: 'var(--mute)' }}>
              <span>{ui === 'am' ? 'Chapa v2 የሙከራ ክፍያ · እውነተኛ ክፍያ የለም' : 'Chapa v2 test checkout · No real charge'}</span>
              {turns.length > 0 && (
                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink)', whiteSpace: 'nowrap' }}
                  onClick={() => setTurns([])}
                >
                  {ui === 'am' ? 'አጽዳ' : 'Clear'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bottom White Pill Composer matching Figma v2 */}
        <form
          className="zf-ask-composer-v2"
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(input);
          }}
        >
          <IconSparkle size={16.5} style={{ color: 'var(--link)', flexShrink: 0 }} />
          <input
            type="text"
            className="zf-ask-input-v2"
            value={input}
            maxLength={280}
            onChange={(e) => setInput(e.target.value)}
            placeholder={ui === 'am' ? 'ማንኛውንም ይጠይቁ…' : 'Ask anything…'}
            aria-label={ui === 'am' ? 'ስለ ዜና ጥያቄ ያስገቡ' : 'Ask a question'}
            disabled={exhausted || asking}
            enterKeyHint="send"
          />
          <button
            type="submit"
            disabled={!input.trim() || asking || exhausted}
            aria-label={ui === 'am' ? 'ላክ' : 'Submit question'}
            style={{
              width: 42,
              height: 42,
              borderRadius: 999,
              border: 'none',
              backgroundColor: 'var(--action)',
              color: '#171717',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              cursor: !input.trim() || asking || exhausted ? 'default' : 'pointer',
              opacity: !input.trim() || asking || exhausted ? 0.52 : 1,
              transition: 'opacity 0.16s ease, transform 0.16s var(--ease-spring)',
            }}
          >
            <IconArrowUp size={17.5} />
          </button>
        </form>
      </div>
    </div>
  );
}
