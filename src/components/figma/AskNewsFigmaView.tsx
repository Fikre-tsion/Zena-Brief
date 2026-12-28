'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadCopilotBriefPng } from '@/lib/copilot-canvas';
import {
  COPILOT_BILINGUAL_DISCLAIMER,
  COPILOT_MODES,
  FREE_DAILY_AI_CAP,
  MAX_HISTORY_TURNS,
  PRO_MONTHLY_AI_CAP,
  parseCopilotCommand,
  type CopilotMode,
  type CopilotSlash,
  type CopilotVisual,
} from '@/lib/copilot-schema';
import { formatDecisionBriefCopy, parseDecisionBrief } from '@/lib/decision-brief';
import { getOutletStyle, getStoryImageUrl, getTopicTone } from '@/lib/figma-helpers';
import { detectScriptLang } from '@/lib/format';
import { SOURCES, type AskResponse, type FeedResponse, type Lang, type Story } from '@/lib/sources';
import { splitCitationSegments } from '@/lib/story-helpers';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { useAudioBriefing } from './AudioBriefingProvider';
import { CopilotVisualRenderer } from './CopilotVisualRenderer';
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

export const FREE_ASK_LIMIT = FREE_DAILY_AI_CAP;

interface AskTurn {
  id: string;
  question: string;
  modeRequested: CopilotMode;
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
const PRO_MONTH_STORAGE_KEY = 'zb:pro-ask-month:v1';

const MODE_LABELS: Readonly<Record<CopilotMode, { en: string; am: string }>> = {
  brief: { en: 'Brief', am: 'አጭር' },
  simple: { en: 'Simple', am: 'ቀላል' },
  analogy: { en: 'Analogy', am: 'ምሳሌ' },
  diagram: { en: 'Diagram', am: 'ፍሰት' },
  quant: { en: 'Quant', am: 'ቁጥር' },
};

const SLASH_HINTS: ReadonlyArray<{ cmd: CopilotSlash; sample: string; labelEn: string; labelAm: string }> = [
  { cmd: '/fx', sample: '/fx USD/ETB', labelEn: 'Live FX + trend', labelAm: 'የቀጥታ ምንዛሬ' },
  { cmd: '/compare', sample: '/compare USD/ETB', labelEn: 'Spreads + capital (Quant)', labelAm: 'ባንኮች ንጽጽር (ቁጥር)' },
  { cmd: '/calc', sample: '/calc 1000 USD', labelEn: 'Convert or SBB/96 calc', labelAm: 'ቀጥተኛ ስሌት' },
  { cmd: '/directive', sample: '/directive FXD/04/2026', labelEn: 'Rule chain (Diagram)', labelAm: 'የመመሪያ ፍሰት' },
  { cmd: '/diagram', sample: '/diagram SBB/96/2025', labelEn: 'Visual rule flow', labelAm: 'ምስላዊ ፍሰት' },
  { cmd: '/simple', sample: '/simple ', labelEn: 'Plain explanation', labelAm: 'ቀላል ማብራሪያ' },
  { cmd: '/analogy', sample: '/analogy ', labelEn: 'Ethiopian analogy', labelAm: 'በምሳሌ ማብራሪያ' },
];

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function readProMonthUsed(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(PRO_MONTH_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { month?: unknown; used?: unknown };
    if (parsed.month !== currentMonthKey()) return 0;
    return typeof parsed.used === 'number' && Number.isFinite(parsed.used) ? Math.max(0, Math.floor(parsed.used)) : 0;
  } catch {
    return 0;
  }
}

function writeProMonthUsed(used: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PRO_MONTH_STORAGE_KEY,
      JSON.stringify({ month: currentMonthKey(), used }),
    );
  } catch {
    // Non-fatal quota error.
  }
}

function getSessionClientId(): string {
  if (typeof window === 'undefined') return 'server-session';
  try {
    const key = 'zb:ask-cid:session';
    let existing = window.sessionStorage.getItem(key);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `zb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return 'ephemeral-session';
  }
}

function isDeterministicSlashQuestion(raw: string): boolean {
  const { slash } = parseCopilotCommand(raw);
  return slash === '/fx' || slash === '/compare' || slash === '/calc' || slash === '/directive' || slash === '/diagram';
}

/**
 * Ask AI + Specialized Zena FX Copilot view.
 * Preserves the full 38-source news assistant while adding mode switching (`brief` default,
 * `/compare` -> `quant`, `/directive` -> `diagram`), slash commands, verified visuals,
 * session-only 4-turn context, cancel/interruption, regulatory status metadata, and disclaimers.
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
  const [selectedMode, setSelectedMode] = useState<CopilotMode>('brief');
  const [slashTrayOpen, setSlashTrayOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  // Session-only conversation history (never persisted to localStorage or cloud).
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const [turnVotes, setTurnVotes] = useState<Record<string, 'helpful' | 'needs_work'>>({});
  const [expandedTrace, setExpandedTrace] = useState<Record<string, boolean>>({});
  const [proMonthUsed, setProMonthUsed] = useState<number>(0);
  const [proHydrated, setProHydrated] = useState<boolean>(false);
  const [promptPage, setPromptPage] = useState(0);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedPngId, setSavedPngId] = useState<string | null>(null);
  const citeRefs = useRef<Map<string, HTMLElement>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setProMonthUsed(readProMonthUsed());
    setProHydrated(true);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const proRemaining = Math.max(0, PRO_MONTHLY_AI_CAP - proMonthUsed);
  const aiExhausted = proPreview ? proRemaining <= 0 : remainingAsks <= 0;
  const showSlashTray = slashTrayOpen || input.trimStart().startsWith('/');

  const sendMlFeedback = useCallback(
    (rating: 'helpful' | 'needs_work' | 'click', featureVector?: number[]) => {
      if (!featureVector || featureVector.length !== 7) return;
      void fetch('/api/ask/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, featureVector }),
        keepalive: true,
      }).catch(() => {
        // Non-blocking learning event.
      });
    },
    [],
  );

  const cancelActiveAsk = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAsking(false);
    triggerHaptic('light');
  }, []);

  const submitQuestion = useCallback(
    async (raw: string, overrideMode?: CopilotMode) => {
      const question = raw.trim();
      if (!question || asking) return;

      const parsedCmd = parseCopilotCommand(question, overrideMode);
      const isDeterministicTool = isDeterministicSlashQuestion(question);
      const currentProUsed = readProMonthUsed();
      const liveAiExhausted = proPreview ? currentProUsed >= PRO_MONTHLY_AI_CAP : remainingAsks <= 0;

      if (liveAiExhausted && !isDeterministicTool) {
        triggerHaptic('error');
        onToast?.(
          ui === 'am'
            ? 'የAI ትንታኔ ገደብ ተሞልቷል። `/fx`፣ `/compare` እና `/calc` አሁንም ይሰራሉ።'
            : 'AI narrative limit reached. Deterministic /fx, /compare & /calc tools still work.',
        );
        return;
      }

      // Auto-select quant for /compare and diagram for /directive (manual override allowed).
      const effectiveMode: CopilotMode = overrideMode
        ? overrideMode
        : parsedCmd.slash === '/compare'
          ? 'quant'
          : parsedCmd.slash === '/directive' || parsedCmd.slash === '/diagram'
            ? 'diagram'
            : parsedCmd.slash === '/simple'
              ? 'simple'
              : parsedCmd.slash === '/analogy'
                ? 'analogy'
                : selectedMode;

      setSelectedMode(effectiveMode);
      setSlashTrayOpen(false);

      const historyPayload = turns
        .filter((t) => t.response?.answer)
        .slice(0, MAX_HISTORY_TURNS)
        .reverse()
        .flatMap((t) => [
          { role: 'user' as const, text: t.question.slice(0, 280) },
          { role: 'assistant' as const, text: (t.response?.answer ?? '').slice(0, 280) },
        ])
        .slice(-MAX_HISTORY_TURNS);

      const id = `ask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const controller = new AbortController();
      abortRef.current = controller;

      setAsking(true);
      setInput('');
      setTurns((prev) => [{ id, question, modeRequested: effectiveMode }, ...prev]);
      triggerHaptic('light');

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Zena-Client-Id': getSessionClientId(),
          },
          body: JSON.stringify({
            question,
            lang: ui,
            mode: effectiveMode,
            history: historyPayload,
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(res.status === 429 ? 'rate_limit' : `http_${res.status}`);
        const data = (await res.json()) as AskResponse;
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, response: data } : t)));

        // Count ONLY actual LLM narrative turns against daily/monthly AI allowance.
        const usedLlm = data.trace ? !data.trace.zeroLlm : data.mode === 'gemini';
        if (usedLlm) {
          if (proPreview) {
            const nextUsed = readProMonthUsed() + 1;
            setProMonthUsed(nextUsed);
            writeProMonthUsed(nextUsed);
          } else {
            onAskSucceeded();
          }
        }
        triggerHaptic(data.covered ? 'success' : 'light');
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === id
                ? { ...t, error: ui === 'am' ? 'ጥያቄው ተቋርጧል።' : 'Request cancelled.' }
                : t,
            ),
          );
          return;
        }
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
        if (abortRef.current === controller) abortRef.current = null;
        setAsking(false);
      }
    },
    [asking, onAskSucceeded, onToast, proPreview, remainingAsks, selectedMode, turns, ui],
  );

  useEffect(() => {
    if (!seededQuestion || !proHydrated || asking) return;
    const clean = seededQuestion.trim();
    onConsumeSeed();
    if (clean) {
      void submitQuestion(clean);
    }
  }, [asking, onConsumeSeed, proHydrated, seededQuestion, submitQuestion]);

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
      turn.response.disclaimer ?? (turn.response.visuals?.length ? COPILOT_BILINGUAL_DISCLAIMER : undefined),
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

  const saveTurnPng = async (turn: AskTurn) => {
    if (!turn.response) return;
    const visuals = (turn.response.visuals ?? []) as CopilotVisual[];
    const src = turn.response.citations[0]?.sourceName || 'Zena Brief Verified Tools';
    const ok = await downloadCopilotBriefPng({
      question: turn.question,
      answer: turn.response.answer,
      visual: visuals[0],
      sourceLabel: src,
      lang: ui,
    });
    if (ok) {
      triggerHaptic('success');
      setSavedPngId(turn.id);
      onToast?.(ui === 'am' ? 'PNG ምስል ተቀምጧል ✓' : 'PNG brief saved ✓');
      window.setTimeout(() => setSavedPngId((c) => (c === turn.id ? null : c)), 2200);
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
          { q: '/directive FXD/04/2026', matchStory: official },
        ],
        [
          { q: '/compare USD/ETB', matchStory: banking },
          { q: 'የጥበቃ ሙከራ፡ የ2030 ዓለም ዋንጫ ማን አሸነፈ?', guardrail: true, matchStory: null },
        ],
        [
          { q: '/calc 1000 USD', matchStory: official },
          { q: 'የኢትዮጵያ ዋና የቢዝነስ ዜናዎችን አጠቃልልልኝ።', matchStory: other },
        ],
      ];
    }

    return [
      [
        { q: 'What happened in banking this week?', matchStory: banking },
        { q: '/directive FXD/04/2026', matchStory: official },
      ],
      [
        { q: '/compare USD/ETB', matchStory: banking },
        { q: 'Test Guardrail: Who won the 2030 World Cup?', guardrail: true, matchStory: null },
      ],
      [
        { q: '/calc 1000 USD', matchStory: official },
        { q: 'Summarize Ethiopia’s top business stories.', matchStory: other },
      ],
    ];
  }, [feed?.stories, ui]);

  const activeSuggestions = suggestedPages[promptPage % suggestedPages.length];
  const audio = useAudioBriefing();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto' }}>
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

      {/* Quota strip — honest hard caps, zero "unlimited" claims */}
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
              backgroundColor: aiExhausted ? 'var(--gold)' : 'var(--signal)',
              flexShrink: 0,
            }}
          />
          <span lang={ui}>
            {proPreview
              ? ui === 'am'
                ? `Pro · ${proRemaining}/${PRO_MONTHLY_AI_CAP} በወር ቀርቷል`
                : `Pro · ${proRemaining}/${PRO_MONTHLY_AI_CAP} AI turns left`
              : ui === 'am'
                ? `${remainingAsks}/${FREE_DAILY_AI_CAP} ነጻ AI ዛሬ ቀርቷል`
                : `${remainingAsks}/${FREE_DAILY_AI_CAP} free AI left today`}
          </span>
          {!proPreview && (
            <>
              <span aria-hidden="true">·</span>
              <span style={{ color: 'var(--link)', fontWeight: 700 }}>
                {ui === 'am' ? 'ያሳድጉ' : 'Upgrade'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Mode chips: Brief default, manual override anytime */}
      <div className="zf-cp-mode-bar" role="tablist" aria-label={ui === 'am' ? 'የማብራሪያ ዘይቤ' : 'Explanation mode'}>
        {COPILOT_MODES.map((m) => {
          const active = selectedMode === m;
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={active}
              className={`zf-cp-mode-chip${active ? ' is-active' : ''}`}
              onClick={() => {
                triggerHaptic('select');
                setSelectedMode(m);
              }}
            >
              {MODE_LABELS[m][ui]}
            </button>
          );
        })}
      </div>

      <div style={{ padding: '4px 18px 116px', display: 'flex', flexDirection: 'column', flex: '1 1 auto', gap: 12 }}>
        {turns.length === 0 ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', paddingTop: 2 }}>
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
                style={{ fontSize: ui === 'am' ? 27 : 32, lineHeight: '36px' }}
              >
                {ui === 'am' ? 'ዜናና የFX ጥያቄ ይጠይቁ' : 'Ask news & FX'}
                <span className="zf-page-dot" aria-hidden="true">.</span>
              </h2>

              <p
                style={{
                  margin: '6px 0 0',
                  maxWidth: 300,
                  fontSize: 13.5,
                  lineHeight: ui === 'am' ? '21px' : '19px',
                  color: 'var(--mute)',
                }}
                lang={ui}
              >
                {ui === 'am'
                  ? '32 ንቁ ምንጮች (38 በዝርዝር) + ቀጥተኛ የFX/NBE መሣሪያዎች (/fx, /compare, /calc, /directive)።'
                  : '32 active feeds (38 catalog) + deterministic FX & NBE tools (/fx, /compare, /calc, /directive).'}
              </p>
            </div>

            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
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
                    disabled={asking || (aiExhausted && !isDeterministicSlashQuestion(item.q))}
                    onClick={() => void submitQuestion(item.q)}
                  >
                    <div
                      style={{
                        width: 52,
                        height: 42,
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
                        fontSize: 13.5,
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
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: '1 1 auto' }}
            aria-live="polite"
            aria-atomic="false"
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.6px', color: 'var(--mute)' }}>
                {ui === 'am' ? 'በምንጭ የተደገፈ · ክፍለ-ጊዜ ብቻ' : 'GROUNDED · SESSION ONLY'}
              </span>
              <button
                type="button"
                className="zf-btn-reset"
                style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--link)' }}
                onClick={() => {
                  cancelActiveAsk();
                  setTurns([]);
                }}
              >
                {ui === 'am' ? 'አዲስ ውይይት' : 'New chat'}
              </button>
            </div>

            {turns.map((turn) => {
              const res = turn.response;
              const pending = !res && !turn.error;
              const visuals = (res?.visuals ?? []) as CopilotVisual[];
              const traceOpen = Boolean(expandedTrace[turn.id]);

              return (
                <div key={turn.id} className={`zf-ask-turn-card${res && !res.covered ? ' is-guardrail' : ''}`}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    {res && !res.covered && (
                      <IconShield size={17} style={{ color: 'var(--gold)', marginTop: 3, flexShrink: 0 }} />
                    )}
                    <div
                      className={detectScriptLang(turn.question) === 'am' ? 'zf-headline-am' : 'zf-serif'}
                      style={{ fontSize: detectScriptLang(turn.question) === 'am' ? 16 : 18.5, fontWeight: 600, color: 'var(--ink)', lineHeight: '24px', minWidth: 0, overflowWrap: 'anywhere' }}
                    >
                      {turn.question}
                    </div>
                  </div>

                  {pending && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 13, color: 'var(--mute)' }}>
                        {ui === 'am' ? 'ምንጮችና መሣሪያዎችን በመፈተሽ ላይ…' : 'Checking verified sources & tools…'}
                      </span>
                      <button
                        type="button"
                        className="zf-cp-mini-btn"
                        onClick={cancelActiveAsk}
                      >
                        {ui === 'am' ? 'አቁም' : 'Stop'}
                      </button>
                    </div>
                  )}

                  {turn.error && (
                    <div style={{ fontSize: 13.5, color: 'var(--gold)', fontWeight: 600 }}>
                      {turn.error}
                    </div>
                  )}

                  {/* Collapsible Execution Trace Pill */}
                  {res?.trace && (
                    <div className="zf-cp-trace-wrap">
                      <button
                        type="button"
                        className="zf-cp-trace-pill"
                        aria-expanded={traceOpen}
                        onClick={() =>
                          setExpandedTrace((prev) => ({ ...prev, [turn.id]: !prev[turn.id] }))
                        }
                      >
                        <span>
                          {res.trace.zeroLlm ? 'Zero-LLM' : res.modeUsed ?? 'brief'}
                          {' · '}
                          {res.trace.sourcesCount} src
                          {' · '}
                          {res.trace.totalMs}ms
                          {res.trace.staleData ? ' · STALE' : ''}
                          {res.trace.abstainedLocally ? ` · ${res.trace.guardrailMs}ms guard` : ''}
                        </span>
                        <span aria-hidden="true">{traceOpen ? '▴' : '▾'}</span>
                      </button>
                      {traceOpen && (
                        <div className="zf-cp-trace-detail">
                          <div><strong>Tools:</strong> {res.trace.toolsRun.join(', ') || 'none'}</div>
                          <div><strong>Calc used:</strong> {res.trace.calcUsed ? 'Yes (deterministic TS)' : 'No'}</div>
                          {res.droppedVisuals ? <div><strong>Dropped ungrounded visuals:</strong> {res.droppedVisuals}</div> : null}
                          {res.trace.missingBanks?.length ? (
                            <div><strong>Unavailable banks:</strong> {res.trace.missingBanks.join(', ')}</div>
                          ) : null}
                          {res.trace.regulatoryConflicts?.map((c, idx) => (
                            <div key={idx} style={{ color: '#b45309' }}><strong>Version note:</strong> {c}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {res && !res.covered && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)' }}>
                        {ui === 'am' ? 'በተሰበሰቡ መረጃዎች አልተሸፈነም' : 'Not covered in verified sources'}
                      </div>
                      <p style={{ margin: 0, fontSize: 14, lineHeight: '21px', color: 'var(--gold)' }}>
                        {res.answer}
                      </p>
                    </div>
                  )}

                  {res && res.covered && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <IconSparkle size={14} style={{ color: 'var(--link)' }} />
                        <span style={{ flex: '1 1 auto', fontSize: 12.5, fontWeight: 700, color: 'var(--link)' }}>
                          {res.trace?.zeroLlm
                            ? ui === 'am' ? 'ቀጥተኛ የተረጋገጠ መረጃ' : 'Verified deterministic brief'
                            : ui === 'am' ? 'በምንጭ የተደገፈ መልስ' : 'Grounded answer'}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: 600, color: 'var(--green-ink)' }}>
                          <IconCheckCircle size={13.5} />
                          {(() => {
                            const n = res.trace?.sourcesCount ?? res.citations.length;
                            return <span>{n} {n === 1 ? 'src' : 'srcs'}</span>;
                          })()}
                        </span>
                      </div>

                      {/* Regulatory status pills exposing source, article, effective date & verification */}
                      {res.regulatoryRefs && res.regulatoryRefs.length > 0 && (
                        <div className="zf-cp-reg-list">
                          {res.regulatoryRefs.map((r) => (
                            <div key={r.code} className={`zf-cp-reg-chip is-${r.status}`}>
                              <strong>{r.code}</strong> · {r.status.replace('_', ' ').toUpperCase()} · {r.effectiveDate}
                              <div className="zf-cp-reg-sub">
                                {r.article} · <em>{r.verificationStatus.replace(/_/g, ' ')}</em>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Verified declarative visuals (charts, KPI strips, flow diagrams, tables) */}
                      {visuals.length > 0 && <CopilotVisualRenderer visuals={visuals} />}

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
                                <p style={{ margin: 0, fontSize: 14.5, lineHeight: '22px', color: 'var(--ink)' }}>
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
                            style={{ margin: 0, fontSize: 14.5, lineHeight: '22px', color: 'var(--body)', whiteSpace: 'pre-line' }}
                            lang={detectScriptLang(res.answer)}
                          >
                            {renderInline(res.answer, 'p')}
                          </p>
                        );
                      })()}

                      {/* Bilingual non-advisory disclaimer */}
                      {res.disclaimer && (
                        <div className="zf-cp-disclaimer" lang={ui}>
                          {res.disclaimer}
                        </div>
                      )}

                      {/* Action bar: Listen, Copy, Save PNG */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`zf-ask-listen-btn${audio.isPlayingTrack(`ask:${turn.id}`) ? ' is-live' : ''}`}
                          aria-pressed={audio.isPlayingTrack(`ask:${turn.id}`)}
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
                          <IconVolume size={13} />
                          <span>
                            {audio.isPlayingTrack(`ask:${turn.id}`)
                              ? ui === 'am' ? 'አቁም' : 'Pause'
                              : ui === 'am' ? 'ያዳምጡ' : 'Listen'}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="zf-cp-mini-btn"
                          onClick={() => void copyTurn(turn)}
                        >
                          {copiedId === turn.id
                            ? ui === 'am' ? 'ተቀድቷል ✓' : 'Copied ✓'
                            : ui === 'am' ? 'ቅዳ' : 'Copy'}
                        </button>

                        <button
                          type="button"
                          className="zf-cp-mini-btn"
                          onClick={() => void saveTurnPng(turn)}
                        >
                          {savedPngId === turn.id
                            ? ui === 'am' ? 'ተቀምጧል ✓' : 'Saved ✓'
                            : ui === 'am' ? 'PNG' : 'Save PNG'}
                        </button>
                      </div>

                      {/* 1-tap Re-explain pills — omit currently active mode so row stays clean on 390px */}
                      <div className="zf-cp-reexplain-row">
                        <span style={{ fontSize: 11, color: 'var(--mute)' }}>
                          {ui === 'am' ? 'እንደገና፡' : 'Re-explain:'}
                        </span>
                        {(['simple', 'analogy', 'diagram', 'quant'] as const)
                          .filter((rm) => rm !== (res.modeUsed ?? turn.modeRequested))
                          .map((rm) => (
                            <button
                              key={rm}
                              type="button"
                              className="zf-cp-reexplain-chip"
                              disabled={asking}
                              onClick={() => void submitQuestion(turn.question, rm)}
                            >
                              {MODE_LABELS[rm][ui]}
                            </button>
                          ))}
                      </div>

                      {res.citations.length > 0 && (
                        <div style={{ borderRadius: 12, border: '1px solid var(--line)', overflow: 'hidden', backgroundColor: 'var(--paper)' }}>
                          {res.citations.map((cite, idx) => {
                            const key = `${turn.id}:${idx + 1}`;
                            const sid = SOURCE_ID_BY_NAME.get(cite.sourceName.toLowerCase()) || cite.sourceName;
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
                                <OutletMark sourceId={sid} sourceName={cite.sourceName} size={22} />
                                <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {cite.sourceName}
                                </span>
                                <IconArrowRight size={14} style={{ color: 'var(--mute)', flexShrink: 0 }} />
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {onFeedback && (
                        <div style={{ paddingTop: 6, borderTop: '1px solid var(--line)' }}>
                          {turnVotes[turn.id] ? (
                            <div className="zf-appreciation-box" role="status">
                              <span>
                                {turnVotes[turn.id] === 'helpful'
                                  ? ui === 'am' ? 'ተመዝግቧል።' : 'Noted — thanks.'
                                  : ui === 'am' ? 'አመሰግናለሁ — እናሻሽላለን።' : 'Thanks — we’ll sharpen this.'}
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

        {/* Quota CTA card (honest caps — zero "unlimited" claims) */}
        {aiExhausted && (
          <div className="zf-cta-limit-card" role="status">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--ink)' }} lang={ui}>
                  {proPreview
                    ? ui === 'am'
                      ? `${PRO_MONTHLY_AI_CAP}/${PRO_MONTHLY_AI_CAP} የወሩ AI ተጠቅመዋል`
                      : `${PRO_MONTHLY_AI_CAP}/${PRO_MONTHLY_AI_CAP} Pro AI turns used this month`
                    : ui === 'am'
                      ? `ዛሬ ${FREE_DAILY_AI_CAP}/${FREE_DAILY_AI_CAP} ተጠቅመዋል`
                      : `${FREE_DAILY_AI_CAP}/${FREE_DAILY_AI_CAP} free AI turns used today`}
                </div>
                <div style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }} lang={ui}>
                  {proPreview
                    ? ui === 'am'
                      ? '`/fx`፣ `/compare` እና `/calc` መሣሪያዎች አሁንም ይሰራሉ።'
                      : 'Deterministic /fx, /compare & /calc tools stay available.'
                    : ui === 'am'
                      ? '150 የAI ትንታኔዎች/ወር · 199 ብር/ወር'
                      : 'Pro: 150 AI narrative turns/mo · 199 ETB/mo'}
                </div>
              </div>

              {!proPreview && (
                <button
                  type="button"
                  className="zf-btn-reset"
                  style={{
                    minHeight: 36,
                    padding: '0 14px',
                    borderRadius: 99,
                    backgroundColor: 'var(--ink)',
                    color: 'var(--paper)',
                    fontSize: 13,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                  onClick={() => {
                    triggerHaptic('medium');
                    onOpenPro();
                  }}
                >
                  {ui === 'am' ? 'ፕሮ →' : 'Go Pro →'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Composer Wrapper with Upward-Anchored Slash Autocomplete Tray (never behind BottomDock) */}
        <div className="zf-cp-composer-wrap">
          {showSlashTray && (
            <div className="zf-cp-slash-tray" role="listbox" aria-label="Copilot commands">
              {SLASH_HINTS.map((item) => (
                <button
                  key={item.cmd}
                  type="button"
                  className="zf-cp-slash-item"
                  onClick={() => {
                    triggerHaptic('select');
                    setInput(item.sample);
                    setSlashTrayOpen(false);
                  }}
                >
                  <span className="zf-cp-slash-cmd">{item.cmd}</span>
                  <span className="zf-cp-slash-desc">{ui === 'am' ? item.labelAm : item.labelEn}</span>
                </button>
              ))}
            </div>
          )}

          <form
            className="zf-ask-composer-v2"
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(input);
            }}
          >
            <button
              type="button"
              className="zf-cp-slash-toggle"
              aria-label={ui === 'am' ? 'ትእዛዞች' : 'Show slash commands'}
              aria-expanded={showSlashTray}
              onClick={() => setSlashTrayOpen((v) => !v)}
            >
              /
            </button>
            <input
              type="text"
              className="zf-ask-input-v2"
              value={input}
              maxLength={280}
              onChange={(e) => setInput(e.target.value)}
              placeholder={ui === 'am' ? 'ዜና ወይም /fx ይጠይቁ…' : 'Ask news or try /fx, /calc…'}
              aria-label={ui === 'am' ? 'ስለ ዜና ወይም FX ጥያቄ ያስገቡ' : 'Ask a question'}
              disabled={asking}
              enterKeyHint="send"
            />
            {asking ? (
              <button
                type="button"
                onClick={cancelActiveAsk}
                aria-label={ui === 'am' ? 'አቁም' : 'Cancel request'}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 999,
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--paper)',
                  color: 'var(--ink)',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                ■
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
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
                  cursor: !input.trim() ? 'default' : 'pointer',
                  opacity: !input.trim() ? 0.52 : 1,
                  transition: 'opacity 0.16s ease, transform 0.16s var(--ease-spring)',
                }}
              >
                <IconArrowUp size={17.5} />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
