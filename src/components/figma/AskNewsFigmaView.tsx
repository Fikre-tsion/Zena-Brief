'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createThreadId,
  deleteChatThread,
  deriveThreadTitle,
  groupThreadsByRecency,
  loadChatThreads,
  saveChatThreads,
  togglePinChatThread,
  upsertChatThread,
  type AskToolId,
  type StoredAskTurn,
  type StoredChatThread,
} from '@/lib/chat-history';
import { downloadCopilotBriefPng } from '@/lib/copilot-canvas';
import {
  COPILOT_BILINGUAL_DISCLAIMER,
  COPILOT_DISCLAIMERS,
  COPILOT_MODES,
  FREE_DAILY_AI_CAP,
  MAX_HISTORY_TURNS,
  PRO_MONTHLY_AI_CAP,
  parseCopilotCommand,
  type CopilotMode,
  type CopilotVisual,
} from '@/lib/copilot-schema';
import { enrichVisualFormats } from '@/lib/copilot-visual-formats';
import { formatDecisionBriefCopy, parseDecisionBrief } from '@/lib/decision-brief';
import { detectScriptLang } from '@/lib/format';
import { SOURCES, type AskResponse, type FeedResponse, type Lang } from '@/lib/sources';
import { splitCitationSegments } from '@/lib/story-helpers';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { OPEN_BETA_FREE_TRIALS } from '@/lib/trial';
import { useAudioBriefing } from './AudioBriefingProvider';
import { CopilotVisualRenderer } from './CopilotVisualRenderer';
import {
  IconArrowRight,
  IconArrowUp,
  IconCheckCircle,
  IconShield,
  IconVolume,
} from './ModernIcons';
import { OutletMark } from './OutletMark';

export const FREE_ASK_LIMIT = FREE_DAILY_AI_CAP;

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

interface ToolDefinition {
  id: AskToolId;
  group: 'tools' | 'formats' | 'style';
  labelEn: string;
  labelAm: string;
  descEn: string;
  descAm: string;
  placeholderEn: string;
  placeholderAm: string;
  internalPrefix?: string;
  defaultQuery?: string;
  defaultMode: CopilotMode;
  deterministic?: boolean;
  accent: string;
}

const TOOL_CATALOG: readonly ToolDefinition[] = [
  {
    id: 'fx',
    group: 'tools',
    labelEn: 'Live FX Rates',
    labelAm: 'የቀጥታ ምንዛሬ',
    descEn: 'USD, EUR & GBP quotes + trend chart',
    descAm: 'USD፣ EUR እና GBP ተመንና ገበታ',
    placeholderEn: 'Pair (e.g. USD/ETB, EUR/ETB)…',
    placeholderAm: 'ምንዛሬ (ለምሳሌ USD/ETB)…',
    internalPrefix: '/fx',
    defaultQuery: 'USD/ETB',
    defaultMode: 'brief',
    deterministic: true,
    accent: '#0f6e66',
  },
  {
    id: 'compare',
    group: 'tools',
    labelEn: 'Bank Spread Compare',
    labelAm: 'የባንኮች ንጽጽር',
    descEn: 'Dumbbell spreads, savings & capital',
    descAm: 'ልዩነት፣ ቁጠባና ካፒታል',
    placeholderEn: 'Pair to compare (e.g. USD/ETB)…',
    placeholderAm: 'ለንጽጽር (ለምሳሌ USD/ETB)…',
    internalPrefix: '/compare',
    defaultQuery: 'USD/ETB',
    defaultMode: 'quant',
    deterministic: true,
    accent: '#1f4e79',
  },
  {
    id: 'calc',
    group: 'tools',
    labelEn: 'FX & SBB/96 Calc',
    labelAm: 'FX እና SBB/96 ስሌት',
    descEn: 'Convert currency or check 18% cap',
    descAm: 'ገንዘብ መለወጫ ወይም 18% ገደብ',
    placeholderEn: 'e.g. 1000 USD or SBB/96 20B tier 1 500M open',
    placeholderAm: 'ለምሳሌ 1000 USD ወይም SBB/96 20B tier 1 500M open',
    internalPrefix: '/calc',
    defaultMode: 'quant',
    deterministic: true,
    accent: '#9a6300',
  },
  {
    id: 'diagram',
    group: 'formats',
    labelEn: 'Flow Diagram',
    labelAm: 'የፍሰት ዲያግራም',
    descEn: 'Visual NBE directive rule chain',
    descAm: 'የመመሪያ ሕግ ቅደም ተከተል',
    placeholderEn: 'Directive (e.g. FXD/04/2026 or SBB/96/2025)…',
    placeholderAm: 'መመሪያ (ለምሳሌ FXD/04/2026)…',
    internalPrefix: '/directive',
    defaultQuery: 'FXD/04/2026',
    defaultMode: 'diagram',
    deterministic: true,
    accent: '#c84b31',
  },
  {
    id: 'donut',
    group: 'formats',
    labelEn: 'Capital Share Chart',
    labelAm: 'የካፒታል ድርሻ ገበታ',
    descEn: 'Disclosed bank capital share breakdown',
    descAm: 'የባንክ ካፒታል ድርሻ ምስል',
    placeholderEn: 'e.g. Bank capital share…',
    placeholderAm: 'ለምሳሌ የባንክ ካፒታል ድርሻ…',
    internalPrefix: '/compare',
    defaultQuery: 'Bank capital share',
    defaultMode: 'quant',
    deterministic: true,
    accent: '#1f4e79',
  },
  {
    id: 'timeline',
    group: 'formats',
    labelEn: 'Policy Timeline',
    labelAm: 'የመመሪያ ጊዜ መስመር',
    descEn: 'Effective dates & amendment trail',
    descAm: 'ቀናትና የማሻሻያ ታሪክ',
    placeholderEn: 'Directive (e.g. FXD/01/2024 or 15B capital)…',
    placeholderAm: 'መመሪያ (ለምሳሌ FXD/01/2024)…',
    internalPrefix: '/directive',
    defaultQuery: 'FXD/01/2024',
    defaultMode: 'diagram',
    deterministic: true,
    accent: '#1f4e79',
  },
  {
    id: 'matrix',
    group: 'formats',
    labelEn: 'Comparison Matrix',
    labelAm: 'የጎን-ለጎን ንጽጽር',
    descEn: 'Structured cards comparing rules or banks',
    descAm: 'መመሪያዎችን ወይም ባንኮችን አወዳድር',
    placeholderEn: 'What to compare (e.g. USD/ETB or FXD/04/2026)…',
    placeholderAm: 'የሚወዳደር ነገር…',
    internalPrefix: '/compare',
    defaultQuery: 'USD/ETB',
    defaultMode: 'brief',
    deterministic: true,
    accent: '#0f6e66',
  },
  {
    id: 'checklist',
    group: 'formats',
    labelEn: 'Compliance Checklist',
    labelAm: 'የማረጋገጫ ዝርዝር',
    descEn: 'Step-by-step verification items',
    descAm: 'የሚረጋገጡ ነጥቦች ዝርዝር',
    placeholderEn: 'Rule or topic (e.g. SBB/96/2025)…',
    placeholderAm: 'መመሪያ ወይም ርዕስ…',
    internalPrefix: '/directive',
    defaultQuery: 'SBB/96/2025',
    defaultMode: 'diagram',
    deterministic: true,
    accent: '#0f6e66',
  },
  {
    id: 'simple',
    group: 'style',
    labelEn: 'Plain English',
    labelAm: 'ቀላል ማብራሪያ',
    descEn: 'Short, jargon-free explanation',
    descAm: 'አጭርና ግልጽ ማብራሪያ',
    placeholderEn: 'Ask anything to explain simply…',
    placeholderAm: 'በቀላሉ እንዲብራራ ይጠይቁ…',
    defaultMode: 'simple',
    accent: '#5c6b7a',
  },
  {
    id: 'analogy',
    group: 'style',
    labelEn: 'Ethiopian Analogy',
    labelAm: 'በምሳሌ ማብራሪያ',
    descEn: 'Everyday local analogy preserving facts',
    descAm: 'በየዕለቱ ሕይወት ምሳሌ',
    placeholderEn: 'Ask anything to explain with an analogy…',
    placeholderAm: 'በምሳሌ እንዲብራራ ይጠይቁ…',
    defaultMode: 'analogy',
    accent: '#a63a24',
  },
];

const TOOL_BY_ID = new Map<AskToolId, ToolDefinition>(TOOL_CATALOG.map((t) => [t.id, t]));
const SOURCE_ID_BY_NAME = new Map(SOURCES.map((s) => [s.name.toLowerCase(), s.id]));
const PRO_MONTH_STORAGE_KEY = 'zb:pro-ask-month:v1';

const MODE_LABELS: Readonly<Record<CopilotMode, { en: string; am: string }>> = {
  brief: { en: 'Brief', am: 'አጭር' },
  simple: { en: 'Simple', am: 'ቀላል' },
  analogy: { en: 'Analogy', am: 'ምሳሌ' },
  diagram: { en: 'Diagram', am: 'ፍሰት' },
  quant: { en: 'Quant', am: 'ቁጥር' },
};

const QUICK_STARTERS: ReadonlyArray<{
  labelEn: string;
  labelAm: string;
  query: string;
  toolId?: AskToolId;
}> = [
  { labelEn: 'USD/ETB rates', labelAm: 'የUSD/ETB ተመን', query: 'USD/ETB', toolId: 'fx' },
  { labelEn: 'Bank spreads', labelAm: 'የባንኮች ልዩነት', query: 'USD/ETB', toolId: 'compare' },
  { labelEn: 'FXD/04 rules', labelAm: 'FXD/04 መመሪያ', query: 'FXD/04/2026', toolId: 'diagram' },
  { labelEn: 'Banking news', labelAm: 'የባንክ ዜናዎች', query: 'What happened in banking this week?' },
];

interface SuggestedPrompt {
  labelEn: string;
  labelAm: string;
  queryEn: string;
  queryAm: string;
  toolId?: AskToolId;
}

const SUGGESTED_QUESTIONS: readonly SuggestedPrompt[] = [
  {
    labelEn: 'What are the latest NBE rules for exporters?',
    labelAm: 'የብሔራዊ ባንክ የላኪዎች መመሪያ ምንድን ነው?',
    queryEn: 'What are the NBE FX rules for exporters under FXD/04/2026?',
    queryAm: 'የብሔራዊ ባንክ FXD/04/2026 የላኪዎች መመሪያ ምንድን ነው?',
  },
  {
    labelEn: 'How does the 18% bank FX exposure cap work?',
    labelAm: 'የ18% የባንኮች የውጭ ምንዛሬ ገደብ እንዴት ይሰራል?',
    queryEn: 'What happens if a bank breaches the 18% FX limit under SBB/96/2025?',
    queryAm: 'ባንክ የ18% የውጭ ምንዛሬ ገደብ ቢጥስ ምን ይሆናል (SBB/96/2025)?',
  },
  {
    labelEn: 'What changed with ECMA and ESX capital markets?',
    labelAm: 'በECMA እና ESX የካፒታል ገበያ ምን አዲስ ነገር አለ?',
    queryEn: 'What is ECMA and ESX in Ethiopia?',
    queryAm: 'በኢትዮጵያ ECMA እና ESX ምንድን ናቸው?',
  },
  {
    labelEn: 'Convert 1,000 USD to ETB at live bank rates',
    labelAm: '1,000 USD በዛሬው የባንክ ተመን ወደ ETB ቀይር',
    queryEn: '1000 USD to ETB',
    queryAm: '1000 USD to ETB',
    toolId: 'calc',
  },
];

function getFollowUpSuggestions(turn: StoredAskTurn): SuggestedPrompt[] {
  const q = `${turn.question} ${turn.toolId ?? ''}`.toLowerCase();
  const isFx =
    turn.toolId === 'fx' ||
    turn.toolId === 'compare' ||
    turn.toolId === 'calc' ||
    /\b(usd|eur|gbp|etb|birr|fx|forex|rate|spread|convert)\b/.test(q);
  const isReg =
    turn.toolId === 'diagram' ||
    /\b(fxd|sbb|nbe|ecma|esx|directive|capital|exposure|exporter)\b/.test(q);

  const pool: SuggestedPrompt[] = isFx
    ? [
        {
          labelEn: 'Convert 1,000 USD',
          labelAm: '1,000 USD ቀይር',
          queryEn: '1000 USD to ETB',
          queryAm: '1000 USD to ETB',
          toolId: 'calc',
        },
        {
          labelEn: 'FXD/04 exporter rules',
          labelAm: 'FXD/04 የላኪዎች ሕግ',
          queryEn: 'FXD/04/2026',
          queryAm: 'FXD/04/2026',
          toolId: 'diagram',
        },
        {
          labelEn: 'Latest banking news',
          labelAm: 'የባንክ ዜናዎች',
          queryEn: 'What happened in banking this week?',
          queryAm: 'በዚህ ሳምንት በባንክ ዘርፍ ምን አዲስ ነገር አለ?',
        },
      ]
    : isReg
      ? [
          {
            labelEn: 'Compare bank USD spreads',
            labelAm: 'የባንኮች USD ልዩነት',
            queryEn: 'USD/ETB',
            queryAm: 'USD/ETB',
            toolId: 'compare',
          },
          {
            labelEn: '18% FX exposure cap',
            labelAm: 'የ18% የFX ገደብ',
            queryEn: 'What happens if a bank breaches the 18% FX limit under SBB/96/2025?',
            queryAm: 'ባንክ የ18% የውጭ ምንዛሬ ገደብ ቢጥስ ምን ይሆናል (SBB/96/2025)?',
          },
          {
            labelEn: 'What is ECMA & ESX?',
            labelAm: 'ECMA እና ESX ምንድን ናቸው?',
            queryEn: 'What is ECMA and ESX in Ethiopia?',
            queryAm: 'በኢትዮጵያ ECMA እና ESX ምንድን ናቸው?',
          },
        ]
      : [
          {
            labelEn: 'USD/ETB rates today',
            labelAm: 'የዛሬው USD/ETB ተመን',
            queryEn: 'USD/ETB',
            queryAm: 'USD/ETB',
            toolId: 'fx',
          },
          {
            labelEn: 'NBE exporter rules',
            labelAm: 'የNBE የላኪዎች መመሪያ',
            queryEn: 'What are the NBE FX rules for exporters under FXD/04/2026?',
            queryAm: 'የብሔራዊ ባንክ FXD/04/2026 የላኪዎች መመሪያ ምንድን ነው?',
          },
          {
            labelEn: 'ECMA & ESX updates',
            labelAm: 'የECMA እና ESX ዝመናዎች',
            queryEn: 'What is ECMA and ESX in Ethiopia?',
            queryAm: 'በኢትዮጵያ ECMA እና ESX ምንድን ናቸው?',
          },
        ];

  const currentNorm = turn.question.trim().toLowerCase();
  return pool.filter((item) => {
    const enNorm = item.queryEn.trim().toLowerCase();
    return enNorm !== currentNorm && item.queryAm.trim().toLowerCase() !== currentNorm;
  });
}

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

function ToolGlyph({ id }: { id: AskToolId }) {
  const props = { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (id) {
    case 'fx':
      return <svg {...props}><path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" /></svg>;
    case 'compare':
      return <svg {...props}><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20v-4" /></svg>;
    case 'calc':
      return <svg {...props}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8" /><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01" /></svg>;
    case 'diagram':
      return <svg {...props}><rect x="3" y="3" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><rect x="9" y="9.5" width="6" height="5" rx="1" /><path d="M6 8v4h3M15 12h3v4" /></svg>;
    case 'donut':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M12 3v5M21 12h-5" /></svg>;
    case 'timeline':
      return <svg {...props}><circle cx="6" cy="6" r="2" /><circle cx="6" cy="12" r="2" /><circle cx="6" cy="18" r="2" /><path d="M11 6h9M11 12h7M11 18h9" /></svg>;
    case 'matrix':
      return <svg {...props}><rect x="3" y="4" width="8" height="16" rx="1.5" /><rect x="13" y="4" width="8" height="16" rx="1.5" /></svg>;
    case 'checklist':
      return <svg {...props}><path d="M4 7l2 2 3-3" /><path d="M12 8h8" /><path d="M4 15l2 2 3-3" /><path d="M12 16h8" /></svg>;
    case 'simple':
      return <svg {...props}><path d="M4 6h16M4 12h12M4 18h8" /></svg>;
    case 'analogy':
      return <svg {...props}><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z" /></svg>;
  }
}

function SearchGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function PinGlyph({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 7h16M4 12h12M4 17h16" />
    </svg>
  );
}

function NewChatIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="17.5" height="17.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 19v3" />
    </svg>
  );
}

function NewsGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z" />
    </svg>
  );
}

function CopyGlyph() {
  return (
    <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function ImageGlyph() {
  return (
    <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

function ThumbGlyph({ down = false }: { down?: boolean }) {
  return (
    <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={down ? { transform: 'rotate(180deg)' } : undefined}>
      <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  );
}

function isDeterministicPayload(raw: string, tool?: ToolDefinition): boolean {
  if (tool?.deterministic) return true;
  const { slash } = parseCopilotCommand(raw);
  return slash === '/fx' || slash === '/compare' || slash === '/calc' || slash === '/directive' || slash === '/diagram';
}

export function AskNewsFigmaView({
  ui,
  firstName,
  feed: _feed,
  proPreview,
  remainingAsks,
  seededQuestion,
  onConsumeSeed,
  onAskSucceeded,
  onOpenPro,
  onFeedback,
  onToast,
}: AskNewsFigmaViewProps) {
  void _feed;

  const [input, setInput] = useState('');
  const [activeTool, setActiveTool] = useState<AskToolId | null>(null);
  const [selectedMode, setSelectedMode] = useState<CopilotMode>('brief');
  const [toolMenuOpen, setToolMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [threads, setThreads] = useState<StoredChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [turns, setTurns] = useState<StoredAskTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [turnVotes, setTurnVotes] = useState<Record<string, 'helpful' | 'needs_work'>>({});
  const [expandedTrace, setExpandedTrace] = useState<Record<string, boolean>>({});
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [openReframeId, setOpenReframeId] = useState<string | null>(null);
  const [proMonthUsed, setProMonthUsed] = useState<number>(0);
  const [proHydrated, setProHydrated] = useState<boolean>(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedPngId, setSavedPngId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const citeRefs = useRef<Map<string, HTMLElement>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const activeThreadIdRef = useRef<string | null>(null);
  const audio = useAudioBriefing();

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  useEffect(() => {
    setProMonthUsed(readProMonthUsed());
    setThreads(loadChatThreads());
    setProHydrated(true);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Auto-grow multi-line textarea smoothly like ChatGPT.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(120, el.scrollHeight)}px`;
  }, [input]);

  // Auto-scroll smoothly to the latest message when turns grow.
  useEffect(() => {
    if (turns.length === 0) return;
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, asking]);

  const persistTurns = useCallback(
    (threadId: string, nextTurns: StoredAskTurn[], firstQuestion: string) => {
      const completed = nextTurns.filter((t) => t.response || t.error);
      if (completed.length === 0) return;
      const now = Date.now();
      setThreads((prev) => {
        const existing = prev.find((t) => t.id === threadId);
        const updated: StoredChatThread = {
          id: threadId,
          title: existing?.title || deriveThreadTitle(firstQuestion),
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          turns: completed,
        };
        const merged = upsertChatThread(prev, updated);
        saveChatThreads(merged);
        return merged;
      });
    },
    [],
  );

  const proRemaining = Math.max(0, PRO_MONTHLY_AI_CAP - proMonthUsed);
  const aiExhausted = OPEN_BETA_FREE_TRIALS ? false : proPreview ? proRemaining <= 0 : remainingAsks <= 0;
  const activeToolDef = activeTool ? TOOL_BY_ID.get(activeTool) ?? null : null;

  const focusComposer = useCallback(() => {
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, []);

  const selectTool = useCallback(
    (tool: ToolDefinition) => {
      triggerHaptic('select');
      setActiveTool(tool.id);
      setSelectedMode(tool.defaultMode);
      setToolMenuOpen(false);
      setModeMenuOpen(false);
      focusComposer();
    },
    [focusComposer],
  );

  const startNewChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAsking(false);
    setActiveThreadId(null);
    setTurns([]);
    setInput('');
    setActiveTool(null);
    setToolMenuOpen(false);
    setModeMenuOpen(false);
    setHistoryOpen(false);
    setExpandedTrace({});
    triggerHaptic('light');
    focusComposer();
  }, [focusComposer]);

  const loadThread = useCallback((thread: StoredChatThread) => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAsking(false);
    setActiveThreadId(thread.id);
    setTurns(thread.turns);
    setActiveTool(null);
    setToolMenuOpen(false);
    setModeMenuOpen(false);
    setHistoryOpen(false);
    setExpandedTrace({});
    triggerHaptic('select');
  }, []);

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      triggerHaptic('light');
      setThreads((prev) => {
        const next = deleteChatThread(prev, threadId);
        saveChatThreads(next);
        return next;
      });
      if (activeThreadIdRef.current === threadId) {
        setActiveThreadId(null);
        setTurns([]);
      }
    },
    [],
  );

  const handleTogglePin = useCallback((threadId: string) => {
    triggerHaptic('select');
    setThreads((prev) => {
      const next = togglePinChatThread(prev, threadId);
      saveChatThreads(next);
      return next;
    });
  }, []);

  const handleClearAllHistory = useCallback(() => {
    triggerHaptic('medium');
    setThreads([]);
    saveChatThreads([]);
    setActiveThreadId(null);
    setTurns([]);
    setHistoryOpen(false);
    onToast?.(ui === 'am' ? 'ታሪክ ተሰርዟል' : 'Chat history cleared');
  }, [onToast, ui]);

  const sendMlFeedback = useCallback(
    (rating: 'helpful' | 'needs_work' | 'click', featureVector?: number[]) => {
      if (!featureVector || featureVector.length !== 7) return;
      void fetch('/api/ask/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, featureVector }),
        keepalive: true,
      }).catch(() => {});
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
    async (
      raw: string,
      opts?: { overrideMode?: CopilotMode; toolId?: AskToolId | null; displayLabel?: string },
    ) => {
      const toolId = opts?.toolId !== undefined ? opts.toolId : activeTool;
      const toolDef = toolId ? TOOL_BY_ID.get(toolId) : undefined;
      const rawTrimmed = raw.trim();
      const effectiveRaw = rawTrimmed || toolDef?.defaultQuery || '';
      if (!effectiveRaw || asking) return;

      // Build backend query silently — users never see raw "/directive" text inside their chat box.
      const hasExplicitSlash = effectiveRaw.startsWith('/');
      const backendQuery =
        !hasExplicitSlash && toolDef?.internalPrefix
          ? `${toolDef.internalPrefix} ${effectiveRaw}`.trim()
          : effectiveRaw;
      const displayQuestion =
        opts?.displayLabel ||
        (hasExplicitSlash ? effectiveRaw.replace(/^\/[a-z]+\s*/i, '') || effectiveRaw : effectiveRaw);

      const parsedCmd = parseCopilotCommand(backendQuery, opts?.overrideMode);
      const isDet = isDeterministicPayload(backendQuery, toolDef);
      const currentProUsed = readProMonthUsed();
      const liveAiExhausted = OPEN_BETA_FREE_TRIALS
        ? false
        : proPreview
          ? currentProUsed >= PRO_MONTHLY_AI_CAP
          : remainingAsks <= 0;

      if (liveAiExhausted && !isDet) {
        triggerHaptic('error');
        onToast?.(
          ui === 'am'
            ? 'የAI ትንታኔ ገደብ ተሞልቷል። የቀጥታ FX፣ ንጽጽርና ስሌት መሣሪያዎች አሁንም ይሰራሉ።'
            : 'AI narrative limit reached. Live FX, Compare & Calc tools still work.',
        );
        return;
      }

      const effectiveMode: CopilotMode = opts?.overrideMode
        ? opts.overrideMode
        : toolDef
          ? toolDef.defaultMode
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
      setToolMenuOpen(false);
      setModeMenuOpen(false);
      setActiveTool(null);

      // Build chronological 4-turn context window for the backend.
      const historyPayload = turns
        .filter((t) => t.response?.answer)
        .slice(-MAX_HISTORY_TURNS)
        .flatMap((t) => [
          { role: 'user' as const, text: t.question.slice(0, 280) },
          { role: 'assistant' as const, text: (t.response?.answer ?? '').slice(0, 280) },
        ])
        .slice(-MAX_HISTORY_TURNS);

      const threadId = activeThreadIdRef.current ?? createThreadId();
      if (!activeThreadIdRef.current) {
        setActiveThreadId(threadId);
        activeThreadIdRef.current = threadId;
      }

      const id = `ask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const pendingTurn: StoredAskTurn = {
        id,
        question: displayQuestion,
        modeRequested: effectiveMode,
        ...(toolId ? { toolId } : {}),
        createdAt: Date.now(),
      };
      const controller = new AbortController();
      abortRef.current = controller;

      setAsking(true);
      setInput('');
      const withPending = [...turns, pendingTurn];
      setTurns(withPending);
      triggerHaptic('light');

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Zena-Client-Id': getSessionClientId(),
          },
          body: JSON.stringify({
            question: backendQuery,
            lang: ui,
            mode: effectiveMode,
            history: historyPayload,
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(res.status === 429 ? 'rate_limit' : `http_${res.status}`);
        const rawData = (await res.json()) as AskResponse;
        const enrichedVisuals = enrichVisualFormats({
          question: displayQuestion,
          toolId: toolId ?? undefined,
          response: rawData,
          lang: ui,
        });
        const data: AskResponse = { ...rawData, visuals: enrichedVisuals };
        const finishedTurns = withPending.map((t) => (t.id === id ? { ...t, response: data } : t));
        setTurns(finishedTurns);
        persistTurns(threadId, finishedTurns, withPending[0]?.question ?? displayQuestion);

        const usedLlm = data.trace ? !data.trace.zeroLlm : data.mode === 'gemini';
        if (usedLlm && !OPEN_BETA_FREE_TRIALS) {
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
          const cancelledTurns = withPending.map((t) =>
            t.id === id
              ? { ...t, error: ui === 'am' ? 'ጥያቄው ተቋርጧል።' : 'Request cancelled.' }
              : t,
          );
          setTurns(cancelledTurns);
          persistTurns(threadId, cancelledTurns, withPending[0]?.question ?? displayQuestion);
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
        const erroredTurns = withPending.map((t) => (t.id === id ? { ...t, error: msg } : t));
        setTurns(erroredTurns);
        persistTurns(threadId, erroredTurns, withPending[0]?.question ?? displayQuestion);
        triggerHaptic('error');
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setAsking(false);
      }
    },
    [activeTool, asking, onAskSucceeded, onToast, persistTurns, proPreview, remainingAsks, selectedMode, turns, ui],
  );

  useEffect(() => {
    if (!seededQuestion || !proHydrated || asking) return;
    const clean = seededQuestion.trim();
    onConsumeSeed();
    if (clean) void submitQuestion(clean);
  }, [asking, onConsumeSeed, proHydrated, seededQuestion, submitQuestion]);

  const handleVoiceInput = useCallback(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Rec) {
      // Honest graceful fallback: play the latest reply aloud if available, else notify.
      const lastDone = [...turns].reverse().find((t) => t.response?.covered);
      if (lastDone?.response) {
        audio.playSingle({
          id: `ask:${lastDone.id}`,
          sourceLabel: ui === 'am' ? 'ዜና ብሪፍ AI' : 'Ask Zena',
          headline: lastDone.question,
          body: lastDone.response.answer,
          lang: detectScriptLang(lastDone.response.answer),
        });
      } else {
        onToast?.(ui === 'am' ? 'የድምፅ ግብዓት በዚህ ብራውዘር አይደገፍም።' : 'Voice dictation is not available in this browser.');
      }
      return;
    }
    try {
      const rec = new Rec();
      rec.lang = ui === 'am' ? 'am-ET' : 'en-US';
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
          focusComposer();
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  }, [audio, focusComposer, onToast, turns, ui]);

  const jumpToCite = (turnId: string, idx: number) => {
    const key = `${turnId}:${idx}`;
    const el = citeRefs.current.get(key);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlighted(key);
    window.setTimeout(() => setHighlighted((c) => (c === key ? null : c)), 1800);
  };

  const copyTurn = async (turn: StoredAskTurn) => {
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
      // Ignore clipboard denial.
    }
  };

  const saveTurnPng = async (turn: StoredAskTurn) => {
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

  const filteredThreads = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return threads.filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.turns.some((turn) => turn.question.toLowerCase().includes(q))
      );
    });
  }, [historySearch, threads]);

  const pinnedThreads = useMemo(() => filteredThreads.filter((t) => t.pinned), [filteredThreads]);
  const unpinnedThreads = useMemo(() => filteredThreads.filter((t) => !t.pinned), [filteredThreads]);
  const groupedHistory = useMemo(() => groupThreadsByRecency(unpinnedThreads), [unpinnedThreads]);

  const canSend = Boolean(input.trim() || activeToolDef?.defaultQuery);

  return (
    <div className="zf-cg-shell">
      {/* ChatGPT-style top bar: History menu · Plan pill · New chat */}
      <header className="zf-cg-topbar">
        <button
          type="button"
          className="zf-cg-icon-btn"
          aria-label={ui === 'am' ? 'የውይይት ታሪክ' : 'Chat history'}
          onClick={() => {
            triggerHaptic('light');
            setHistoryOpen(true);
            setToolMenuOpen(false);
            setModeMenuOpen(false);
          }}
        >
          <MenuIcon />
        </button>

        <button
          type="button"
          className={`zf-cg-plan-pill${proPreview ? ' is-pro' : ''}`}
          onClick={() => {
            triggerHaptic('select');
            onOpenPro();
          }}
        >
          {proPreview ? (
            <span lang={ui}>
              {ui === 'am'
                ? OPEN_BETA_FREE_TRIALS ? 'PRO · ክፍት ሙከራ' : `PRO · ${proRemaining} ቀርቷል`
                : OPEN_BETA_FREE_TRIALS ? 'PRO · Open beta' : `PRO · ${proRemaining} left`}
            </span>
          ) : (
            <span lang={ui}>
              {ui === 'am'
                ? OPEN_BETA_FREE_TRIALS ? 'ነጻ ሙከራ · ' : 'ነጻ እቅድ · '
                : OPEN_BETA_FREE_TRIALS ? 'Free beta · ' : 'Free plan · '}
              <span className="zf-cg-upgrade-link">{ui === 'am' ? 'ያሳድጉ' : 'Upgrade'}</span>
            </span>
          )}
        </button>

        <button
          type="button"
          className="zf-cg-icon-btn"
          aria-label={ui === 'am' ? 'አዲስ ውይይት' : 'New chat'}
          onClick={startNewChat}
        >
          <NewChatIcon />
        </button>
      </header>

      {/* Main conversation scroll area */}
      <div
        className="zf-cg-scroll"
        aria-live="polite"
        aria-atomic="false"
        onClick={() => {
          if (toolMenuOpen) setToolMenuOpen(false);
          if (modeMenuOpen) setModeMenuOpen(false);
          if (openReframeId) setOpenReframeId(null);
        }}
      >
        {turns.length === 0 ? (
          <div className="zf-cg-empty">
            <img
              src="/figma/zena-z-logo.png"
              alt="Zena Brief"
              width={46}
              height={46}
              className="zf-cg-empty-logo"
            />
            <h2 className={`zf-cg-empty-title${ui === 'am' ? ' zf-ethiopic' : ''}`} lang={ui}>
              {firstName
                ? ui === 'am'
                  ? `ሰላም፣ ${firstName}`
                  : `Hello, ${firstName}`
                : ui === 'am'
                  ? 'ምን ልርዳዎ?'
                  : 'How can I help today?'}
            </h2>
            <p className="zf-cg-empty-sub" lang={ui}>
              {ui === 'am'
                ? 'NBE መመሪያዎች፣ ሪፖርቶችና ቀጥታ FX'
                : 'NBE directives, audited filings & live FX.'}
            </p>

            <div className="zf-cg-starter-grid">
              {QUICK_STARTERS.map((st) => (
                <button
                  key={st.labelEn}
                  type="button"
                  className="zf-cg-starter-pill"
                  disabled={asking}
                  onClick={() =>
                    void submitQuestion(st.query, {
                      toolId: st.toolId ?? null,
                      displayLabel: ui === 'am' ? st.labelAm : st.labelEn,
                    })
                  }
                >
                  <span className="zf-cg-starter-ico" aria-hidden="true">
                    {st.toolId ? <ToolGlyph id={st.toolId} /> : <NewsGlyph />}
                  </span>
                  <span lang={ui}>{ui === 'am' ? st.labelAm : st.labelEn}</span>
                </button>
              ))}
            </div>

            <div className="zf-cg-suggest-wrap">
              <div className="zf-cg-suggest-label" lang={ui}>
                {ui === 'am' ? 'የሚመከሩ ጥያቄዎች' : 'Suggested questions'}
              </div>
              <div className="zf-cg-suggest-list">
                {SUGGESTED_QUESTIONS.map((sq) => {
                  const label = ui === 'am' ? sq.labelAm : sq.labelEn;
                  const query = ui === 'am' ? sq.queryAm : sq.queryEn;
                  return (
                    <button
                      key={sq.labelEn}
                      type="button"
                      className="zf-cg-suggest-row"
                      disabled={asking}
                      onClick={() =>
                        void submitQuestion(query, {
                          toolId: sq.toolId ?? null,
                          displayLabel: label,
                        })
                      }
                    >
                      <span className="zf-cg-suggest-text" lang={ui}>
                        {label}
                      </span>
                      <IconArrowRight size={14} className="zf-cg-suggest-arrow" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="zf-cg-thread">
            {turns.map((turn, turnIdx) => {
              const res = turn.response;
              const pending = !res && !turn.error;
              const visuals = (res?.visuals ?? []) as CopilotVisual[];
              const traceOpen = Boolean(expandedTrace[turn.id]);
              const toolBadge = turn.toolId ? TOOL_BY_ID.get(turn.toolId) : undefined;

              return (
                <div key={turn.id} className="zf-cg-exchange">
                  {/* Right-aligned ChatGPT user bubble */}
                  <div className="zf-cg-user-row">
                    <div className="zf-cg-user-bubble">
                      {toolBadge && (
                        <div className="zf-cg-user-tool" style={{ color: toolBadge.accent }}>
                          <ToolGlyph id={toolBadge.id} />
                          <span>{ui === 'am' ? toolBadge.labelAm : toolBadge.labelEn}</span>
                        </div>
                      )}
                      <span lang={detectScriptLang(turn.question)}>{turn.question}</span>
                    </div>
                  </div>

                  {/* Full-width open editorial AI response */}
                  <div className="zf-cg-ai-block">
                    <div className="zf-cg-ai-head">
                      <img
                        src="/figma/zena-z-logo.png"
                        alt="Zena Brief"
                        width={22}
                        height={22}
                        className="zf-cg-ai-logo"
                      />
                      {res?.covered && (
                        <button
                          type="button"
                          className="zf-cg-src-meta"
                          aria-expanded={traceOpen}
                          onClick={() =>
                            setExpandedTrace((prev) => ({ ...prev, [turn.id]: !prev[turn.id] }))
                          }
                        >
                          <IconCheckCircle size={12} />
                          <span>
                            {res.trace?.sourcesCount ?? res.citations.length} {ui === 'am' ? 'ምንጭ' : 'src'}
                          </span>
                        </button>
                      )}
                    </div>

                    {res?.trace && traceOpen && (
                      <div className="zf-cp-trace-detail">
                        <div><strong>Engine:</strong> {res.trace.toolsRun.join(', ') || 'retrieval'} ({res.trace.totalMs}ms)</div>
                        <div><strong>Calc used:</strong> {res.trace.calcUsed ? 'Yes (deterministic TS)' : 'No'}</div>
                        {res.droppedVisuals ? <div><strong>Dropped ungrounded visuals:</strong> {res.droppedVisuals}</div> : null}
                        {res.trace.missingBanks?.length ? (
                          <div><strong>Unavailable banks:</strong> {res.trace.missingBanks.join(', ')}</div>
                        ) : null}
                        {res.trace.regulatoryConflicts?.map((c, idx) => (
                          <div key={idx} style={{ color: 'var(--dv-warn)' }}><strong>Version note:</strong> {c}</div>
                        ))}
                      </div>
                    )}

                    {pending && (
                      <div className="zf-cg-thinking">
                        <span className="zf-cg-pulse-dots" aria-hidden="true">
                          <span /><span /><span />
                        </span>
                        <span>{ui === 'am' ? 'ምንጮችን በመፈተሽ ላይ…' : 'Checking verified sources…'}</span>
                      </div>
                    )}

                    {turn.error && (
                      <div className="zf-cg-error-card">
                        <span>{turn.error}</span>
                        <button
                          type="button"
                          className="zf-cg-pivot-chip"
                          onClick={() => void submitQuestion(turn.question, { toolId: turn.toolId ?? null })}
                        >
                          {ui === 'am' ? 'እንደገና ሞክር' : 'Retry'}
                        </button>
                      </div>
                    )}

                    {res && !res.covered && (
                      <div className="zf-cg-guardrail">
                        <IconShield size={16} style={{ color: 'var(--dv-warn)', flexShrink: 0, marginTop: 2 }} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--dv-warn)' }}>
                              {ui === 'am' ? 'በተሰበሰቡ መረጃዎች አልተሸፈነም' : 'Outside verified coverage'}
                            </div>
                            <p style={{ margin: '3px 0 0', fontSize: 14, lineHeight: '21px', color: 'var(--body)' }}>
                              {res.answer}
                            </p>
                          </div>
                          <div className="zf-cg-pivot-row">
                            <button
                              type="button"
                              className="zf-cg-pivot-chip"
                              onClick={() => void submitQuestion('USD/ETB', { toolId: 'fx', displayLabel: ui === 'am' ? 'የUSD/ETB ተመን' : 'USD/ETB rates' })}
                            >
                              {ui === 'am' ? 'የUSD/ETB ተመን →' : 'USD/ETB rates →'}
                            </button>
                            <button
                              type="button"
                              className="zf-cg-pivot-chip"
                              onClick={() => void submitQuestion('FXD/04/2026', { toolId: 'diagram', displayLabel: ui === 'am' ? 'FXD/04 መመሪያ' : 'FXD/04 rules' })}
                            >
                              {ui === 'am' ? 'FXD/04 መመሪያ →' : 'FXD/04 rules →'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {res && res.covered && (
                      <div className="zf-cg-ai-content">
                        {/* 1. Answer-First Takeaway (ALWAYS above charts!) */}
                        {(() => {
                          const parsedBrief = parseDecisionBrief(res.answer);
                          const renderInline = (text: string, prefix: string) =>
                            splitCitationSegments(text, res.citations.length).map((seg, i) =>
                              seg.type === 'cite' ? (
                                <button
                                  key={`${prefix}-c-${i}-${seg.index}`}
                                  type="button"
                                  className="zf-cite-chip"
                                  onClick={() => {
                                    setExpandedSources((prev) => ({ ...prev, [turn.id]: true }));
                                    window.setTimeout(() => jumpToCite(turn.id, seg.index), 40);
                                  }}
                                >
                                  {seg.index}
                                </button>
                              ) : (
                                <span key={`${prefix}-t-${i}`}>{seg.value}</span>
                              ),
                            );

                          if (parsedBrief.keyTakeaway || parsedBrief.whoIsAffected) {
                            return (
                              <div className="zf-brief-structured" lang={detectScriptLang(res.answer)}>
                                {parsedBrief.keyTakeaway && (
                                  <p className="zf-cg-lead">
                                    <strong className="zf-brief-label">
                                      {ui === 'am' ? 'ዋና ነጥብ፡ ' : 'Key Takeaway: '}
                                    </strong>
                                    {renderInline(parsedBrief.keyTakeaway, 'kt')}
                                  </p>
                                )}
                                {parsedBrief.whoIsAffected && (
                                  <p className="zf-cg-affected">
                                    <strong className="zf-brief-label is-affected">
                                      {ui === 'am' ? 'የሚነካቸው፡ ' : 'Who Is Affected: '}
                                    </strong>
                                    {renderInline(parsedBrief.whoIsAffected, 'wa')}
                                  </p>
                                )}
                              </div>
                            );
                          }

                          const lines = res.answer
                            .split(/\r?\n/)
                            .map((line) => line.trim())
                            .filter(Boolean);
                          const blocks: Array<
                            | { type: 'p'; text: string }
                            | { type: 'ul'; items: string[] }
                          > = [];
                          for (const line of lines) {
                            const bulletMatch = line.match(/^(?:[•\-*]\s+)(.+)$/);
                            if (bulletMatch) {
                              const prev = blocks[blocks.length - 1];
                              if (prev && prev.type === 'ul') prev.items.push(bulletMatch[1]);
                              else blocks.push({ type: 'ul', items: [bulletMatch[1]] });
                            } else {
                              blocks.push({ type: 'p', text: line });
                            }
                          }
                          return (
                            <div className="zf-cg-body-stack" lang={detectScriptLang(res.answer)}>
                              {blocks.map((block, bIdx) =>
                                block.type === 'ul' ? (
                                  <ul key={`ul-${bIdx}`} className="zf-cg-bullets">
                                    {block.items.map((item, iIdx) => (
                                      <li key={`li-${bIdx}-${iIdx}`}>{renderInline(item, `li-${bIdx}-${iIdx}`)}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p key={`p-${bIdx}`} className="zf-cg-prose">
                                    {renderInline(block.text, `p-${bIdx}`)}
                                  </p>
                                ),
                              )}
                            </div>
                          );
                        })()}

                        {res.regulatoryRefs && res.regulatoryRefs.length > 0 && (
                          <div className="zf-cp-reg-list">
                            {res.regulatoryRefs.map((r) => (
                              <div key={r.code} className={`zf-cp-reg-chip is-${r.status}`}>
                                <strong>{r.code}</strong> · {r.status.replace(/_/g, ' ').toUpperCase()} · {r.effectiveDate}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* 2. Primary Interactive Visual (1 card visible, tabbed switcher) */}
                        {visuals.length > 0 && <CopilotVisualRenderer visuals={visuals} />}

                        {res.disclaimer && (
                          <div className="zf-cg-disclaimer-quiet" lang={ui}>
                            {COPILOT_DISCLAIMERS[ui]}
                          </div>
                        )}

                        {/* 3. Ultra-minimal ChatGPT icon-first action row */}
                        <div className="zf-cg-actions">
                          <button
                            type="button"
                            className={`zf-cg-act-ico${audio.isPlayingTrack(`ask:${turn.id}`) ? ' is-live' : ''}`}
                            aria-pressed={audio.isPlayingTrack(`ask:${turn.id}`)}
                            aria-label={
                              audio.isPlayingTrack(`ask:${turn.id}`)
                                ? ui === 'am' ? 'አቁም' : 'Pause audio'
                                : ui === 'am' ? 'ያዳምጡ' : 'Listen'
                            }
                            title={ui === 'am' ? 'ያዳምጡ' : 'Listen'}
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
                            <IconVolume size={16} />
                          </button>

                          <button
                            type="button"
                            className={`zf-cg-act-ico${copiedId === turn.id ? ' is-done' : ''}`}
                            aria-label={ui === 'am' ? 'ቅዳ' : 'Copy brief'}
                            title={copiedId === turn.id ? (ui === 'am' ? 'ተቀድቷል' : 'Copied') : ui === 'am' ? 'ቅዳ' : 'Copy'}
                            onClick={() => void copyTurn(turn)}
                          >
                            {copiedId === turn.id ? <IconCheckCircle size={15} /> : <CopyGlyph />}
                          </button>

                          <button
                            type="button"
                            className={`zf-cg-act-ico${savedPngId === turn.id ? ' is-done' : ''}`}
                            aria-label={ui === 'am' ? 'PNG አስቀምጥ' : 'Save PNG'}
                            title={savedPngId === turn.id ? (ui === 'am' ? 'ተቀምጧል' : 'Saved') : 'Save PNG'}
                            onClick={() => void saveTurnPng(turn)}
                          >
                            {savedPngId === turn.id ? <IconCheckCircle size={15} /> : <ImageGlyph />}
                          </button>

                          {onFeedback && !turnVotes[turn.id] && (
                            <>
                              <button
                                type="button"
                                className="zf-cg-act-ico"
                                aria-label="Helpful"
                                title="Helpful"
                                onClick={() => {
                                  triggerHaptic('select');
                                  setTurnVotes((v) => ({ ...v, [turn.id]: 'helpful' }));
                                  sendMlFeedback('helpful', res.retrieval?.learningFeatures);
                                  onFeedback('helpful', turn.id);
                                }}
                              >
                                <ThumbGlyph />
                              </button>
                              <button
                                type="button"
                                className="zf-cg-act-ico"
                                aria-label="Needs work"
                                title="Needs work"
                                onClick={() => {
                                  triggerHaptic('select');
                                  setTurnVotes((v) => ({ ...v, [turn.id]: 'needs_work' }));
                                  sendMlFeedback('needs_work', res.retrieval?.learningFeatures);
                                  onFeedback('needs_work', turn.id);
                                }}
                              >
                                <ThumbGlyph down />
                              </button>
                            </>
                          )}

                          <div className="zf-cg-reframe-wrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="zf-cg-reframe-link"
                              aria-expanded={openReframeId === turn.id}
                              onClick={() => setOpenReframeId((cur) => (cur === turn.id ? null : turn.id))}
                            >
                              <span>{ui === 'am' ? 'አቅጣጫ' : 'Reframe'} ▾</span>
                            </button>
                            {openReframeId === turn.id && (
                              <div className="zf-cg-reframe-menu" role="menu">
                                {(['simple', 'analogy', 'diagram', 'quant'] as const)
                                  .filter((rm) => rm !== (res.modeUsed ?? turn.modeRequested))
                                  .map((rm) => (
                                    <button
                                      key={rm}
                                      type="button"
                                      role="menuitem"
                                      className="zf-cg-mode-opt"
                                      disabled={asking}
                                      onClick={() => {
                                        setOpenReframeId(null);
                                        void submitQuestion(turn.question, {
                                          overrideMode: rm,
                                          toolId: turn.toolId ?? null,
                                        });
                                      }}
                                    >
                                      <span>{MODE_LABELS[rm][ui]}</span>
                                    </button>
                                  ))}
                              </div>
                            )}
                          </div>

                          {res.citations.length > 0 && (
                            <button
                              type="button"
                              className="zf-cg-src-link"
                              aria-expanded={Boolean(expandedSources[turn.id])}
                              onClick={() =>
                                setExpandedSources((prev) => ({ ...prev, [turn.id]: !prev[turn.id] }))
                              }
                            >
                              {res.citations.length} {ui === 'am' ? 'ምንጭ' : res.citations.length === 1 ? 'source' : 'sources'} {expandedSources[turn.id] ? '▴' : '▾'}
                            </button>
                          )}
                        </div>

                        {res.citations.length > 0 && expandedSources[turn.id] && (
                          <div className="zf-cg-cite-list">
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
                                  <OutletMark sourceId={sid} sourceName={cite.sourceName} size={20} />
                                  <span className="zf-cg-cite-name">{cite.sourceName}</span>
                                  <IconArrowRight size={14} style={{ color: 'var(--mute)', flexShrink: 0 }} />
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {turnIdx === turns.length - 1 && !asking && (() => {
                          const followUps = getFollowUpSuggestions(turn);
                          if (followUps.length === 0) return null;
                          return (
                            <div className="zf-cg-followups" role="group" aria-label={ui === 'am' ? 'ቀጣይ ጥያቄዎች' : 'Suggested follow-up questions'}>
                              {followUps.map((fq) => {
                                const label = ui === 'am' ? fq.labelAm : fq.labelEn;
                                const query = ui === 'am' ? fq.queryAm : fq.queryEn;
                                return (
                                  <button
                                    key={fq.labelEn}
                                    type="button"
                                    className="zf-cg-followup-pill"
                                    onClick={() =>
                                      void submitQuestion(query, {
                                        toolId: fq.toolId ?? null,
                                        displayLabel: label,
                                      })
                                    }
                                  >
                                    <span lang={ui}>{label}</span>
                                    <IconArrowRight size={12} aria-hidden="true" />
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={threadEndRef} style={{ height: 4 }} />
          </div>
        )}
      </div>

      {/* ChatGPT-style floating composer with + Tool Popover & Mode selector */}
      <div className="zf-cg-composer-dock">
        {aiExhausted && (
          <div className="zf-cg-quota-banner" role="status">
            <span lang={ui}>
              {proPreview
                ? ui === 'am'
                  ? `${PRO_MONTHLY_AI_CAP}/${PRO_MONTHLY_AI_CAP} የወሩ AI ተጠቅመዋል · ቀጥታ FX/ስሌት ክፍት ናቸው`
                  : `${PRO_MONTHLY_AI_CAP}/${PRO_MONTHLY_AI_CAP} Pro AI turns used · Live FX/Calc tools stay open`
                : ui === 'am'
                  ? `${FREE_DAILY_AI_CAP}/${FREE_DAILY_AI_CAP} ነጻ AI ተጠቅመዋል`
                  : `${FREE_DAILY_AI_CAP}/${FREE_DAILY_AI_CAP} free AI turns used today`}
            </span>
            {!proPreview && (
              <button type="button" className="zf-cg-quota-cta" onClick={onOpenPro}>
                {ui === 'am' ? '199 ብር/ወር →' : 'Go Pro · 199 ETB →'}
              </button>
            )}
          </div>
        )}

        {/* Upward + Tool Menu Popover (Image 3 style — NO "/" prefixes!) */}
        {toolMenuOpen && (
          <div className="zf-cg-tool-menu" role="menu" aria-label={ui === 'am' ? 'መሣሪያዎችና ቅርጸቶች' : 'Tools and visual formats'}>
            {(['tools', 'formats', 'style'] as const).map((group) => {
              const items = TOOL_CATALOG.filter((t) => t.group === group);
              const groupLabel =
                group === 'tools'
                  ? ui === 'am' ? 'ቀጥታ መረጃና ስሌት' : 'LIVE DATA & CALCULATORS'
                  : group === 'formats'
                    ? ui === 'am' ? 'ዲያግራምና የምስል ቅርጸቶች' : 'VISUAL FORMATS'
                    : ui === 'am' ? 'የማብራሪያ ዘይቤ' : 'EXPLANATION STYLES';
              return (
                <div key={group} className="zf-cg-menu-group">
                  <div className="zf-cg-menu-label">{groupLabel}</div>
                  {items.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      role="menuitem"
                      className={`zf-cg-menu-item${activeTool === tool.id ? ' is-selected' : ''}`}
                      onClick={() => selectTool(tool)}
                    >
                      <span className="zf-cg-menu-icon" style={{ color: tool.accent }}>
                        <ToolGlyph id={tool.id} />
                      </span>
                      <span className="zf-cg-menu-copy">
                        <span className="zf-cg-menu-title">{ui === 'am' ? tool.labelAm : tool.labelEn}</span>
                        <span className="zf-cg-menu-desc">{ui === 'am' ? tool.descAm : tool.descEn}</span>
                      </span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {/* Compact Mode Dropdown (Quantum 3 ⌄ style) */}
        {modeMenuOpen && (
          <div className="zf-cg-mode-popover" role="menu" aria-label={ui === 'am' ? 'የማብራሪያ ዘይቤ' : 'Explanation mode'}>
            {COPILOT_MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="menuitemradio"
                aria-checked={selectedMode === m}
                className={`zf-cg-mode-opt${selectedMode === m ? ' is-active' : ''}`}
                onClick={() => {
                  triggerHaptic('select');
                  setSelectedMode(m);
                  setModeMenuOpen(false);
                  focusComposer();
                }}
              >
                <span>{MODE_LABELS[m][ui]}</span>
                {selectedMode === m && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        )}

        <form
          className="zf-cg-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(input);
          }}
        >
          {activeToolDef && (
            <div className="zf-cg-selected-chip-row">
              <span className="zf-cg-selected-chip" style={{ color: activeToolDef.accent }}>
                <ToolGlyph id={activeToolDef.id} />
                <span>{ui === 'am' ? activeToolDef.labelAm : activeToolDef.labelEn}</span>
                <button
                  type="button"
                  aria-label="Remove tool"
                  className="zf-cg-chip-x"
                  onClick={() => {
                    setActiveTool(null);
                    focusComposer();
                  }}
                >
                  ×
                </button>
              </span>
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            className="zf-cg-textarea"
            value={input}
            maxLength={280}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submitQuestion(input);
              }
            }}
            placeholder={
              activeToolDef
                ? ui === 'am' ? activeToolDef.placeholderAm : activeToolDef.placeholderEn
                : ui === 'am' ? 'ስለ FX፣ ባንክ ወይም NBE ይጠይቁ…' : 'Ask about FX, banks, or NBE rules…'
            }
            aria-label={ui === 'am' ? 'ጥያቄ ያስገቡ' : 'Ask a question'}
            disabled={asking}
          />

          <div className="zf-cg-composer-bar">
            <button
              type="button"
              className={`zf-cg-plus-btn${toolMenuOpen ? ' is-open' : ''}`}
              aria-label={ui === 'am' ? 'መሣሪያዎችን ክፈት' : 'Open tools & formats'}
              aria-expanded={toolMenuOpen}
              onClick={() => {
                triggerHaptic('light');
                setToolMenuOpen((v) => !v);
                setModeMenuOpen(false);
              }}
            >
              <PlusIcon />
            </button>

            <div className="zf-cg-composer-right">
              <button
                type="button"
                className="zf-cg-mode-trigger"
                aria-expanded={modeMenuOpen}
                onClick={() => {
                  triggerHaptic('light');
                  setModeMenuOpen((v) => !v);
                  setToolMenuOpen(false);
                }}
              >
                <span>{MODE_LABELS[selectedMode][ui]}</span>
                <span aria-hidden="true" style={{ fontSize: 10 }}>▾</span>
              </button>

              <button
                type="button"
                className={`zf-cg-mic-btn${listening ? ' is-listening' : ''}`}
                aria-label={ui === 'am' ? 'ድምፅ' : 'Voice'}
                onClick={handleVoiceInput}
              >
                <MicIcon />
              </button>

              {asking ? (
                <button
                  type="button"
                  className="zf-cg-send-btn is-stop"
                  aria-label={ui === 'am' ? 'አቁም' : 'Stop'}
                  onClick={cancelActiveAsk}
                >
                  ■
                </button>
              ) : (
                <button
                  type="submit"
                  className="zf-cg-send-btn"
                  disabled={!canSend}
                  aria-label={ui === 'am' ? 'ላክ' : 'Send'}
                >
                  <IconArrowUp size={17} />
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Zena Brief Intelligence Sidebar Drawer (adapted, not copied) */}
      {historyOpen && (
        <div className="zf-cg-drawer-backdrop" onClick={() => setHistoryOpen(false)}>
          <aside
            className="zf-cg-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={ui === 'am' ? 'የዜና ብሪፍ ሳይድባር' : 'Zena Brief sidebar'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="zf-cg-drawer-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <img src="/figma/zena-z-logo.png" alt="Zena Brief" width={24} height={24} style={{ objectFit: 'contain' }} />
                <span className="zf-cg-drawer-title">{ui === 'am' ? 'ዜና ብሪፍ' : 'Zena Brief'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="zf-cg-icon-btn"
                  style={{ width: 32, height: 32, fontSize: 15 }}
                  aria-label={ui === 'am' ? 'ፈልግ' : 'Search chats'}
                  onClick={() => setSearchOpen((v) => !v)}
                >
                  <SearchGlyph />
                </button>
                <button
                  type="button"
                  className="zf-cg-icon-btn"
                  style={{ width: 32, height: 32, fontSize: 18 }}
                  aria-label={ui === 'am' ? 'ዝጋ' : 'Close'}
                  onClick={() => setHistoryOpen(false)}
                >
                  ×
                </button>
              </div>
            </div>

            {searchOpen && (
              <input
                type="search"
                autoFocus
                className="zf-cg-history-search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={ui === 'am' ? 'ውይይት ፈልግ…' : 'Search chats…'}
              />
            )}

            {/* Single calm primary action — tools live in the composer + menu */}
            <nav className="zf-cg-nav-list" aria-label="Chat actions">
              <button type="button" className="zf-cg-nav-row" onClick={startNewChat}>
                <NewChatIcon />
                <span>{ui === 'am' ? 'አዲስ ውይይት' : 'New chat'}</span>
              </button>
            </nav>

            <div className="zf-cg-history-list">
              {/* Pinned threads (only shown when non-empty) */}
              {pinnedThreads.length > 0 && (
                <div className="zf-cg-history-group">
                  <div className="zf-cg-history-grp-lbl">{ui === 'am' ? 'የተሰኩ' : 'Pinned'}</div>
                  {pinnedThreads.map((thr) => (
                    <div
                      key={thr.id}
                      className={`zf-cg-history-item${thr.id === activeThreadId ? ' is-active' : ''}`}
                    >
                      <button type="button" className="zf-cg-history-open" onClick={() => loadThread(thr)}>
                        <span className="zf-cg-history-item-title">{thr.title}</span>
                      </button>
                      <button
                        type="button"
                        className="zf-cg-pin-btn is-pinned"
                        aria-label={`Unpin ${thr.title}`}
                        onClick={() => handleTogglePin(thr.id)}
                      >
                        <PinGlyph filled />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Recents */}
              <div className="zf-cg-history-group">
                <div className="zf-cg-history-grp-row">
                  <span className="zf-cg-history-grp-lbl">{ui === 'am' ? 'የቅርብ ጊዜ' : 'Recents'}</span>
                  {threads.length > 0 && (
                    <button type="button" className="zf-cg-clear-btn" onClick={handleClearAllHistory}>
                      {ui === 'am' ? 'አጽዳ' : 'Clear'}
                    </button>
                  )}
                </div>
                {unpinnedThreads.length === 0 ? (
                  <div className="zf-cg-history-empty">
                    {ui === 'am' ? 'ገና የተቀመጠ ውይይት የለም።' : 'No saved chats yet.'}
                  </div>
                ) : (
                  ([
                    { key: 'today', label: ui === 'am' ? 'ዛሬ' : 'Today', list: groupedHistory.today },
                    { key: 'yesterday', label: ui === 'am' ? 'ትላንት' : 'Yesterday', list: groupedHistory.yesterday },
                    { key: 'earlier', label: ui === 'am' ? 'ቀደም ብሎ' : 'Earlier', list: groupedHistory.earlier },
                  ] as const).map(
                    (grp) =>
                      grp.list.length > 0 && (
                        <div key={grp.key} style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 8 }}>
                          <div className="zf-cg-history-sub-lbl">{grp.label}</div>
                          {grp.list.map((thr) => (
                            <div
                              key={thr.id}
                              className={`zf-cg-history-item${thr.id === activeThreadId ? ' is-active' : ''}`}
                            >
                              <button type="button" className="zf-cg-history-open" onClick={() => loadThread(thr)}>
                                <span className="zf-cg-history-item-title">{thr.title}</span>
                              </button>
                              <button
                                type="button"
                                className="zf-cg-pin-btn"
                                aria-label={`Pin ${thr.title}`}
                                onClick={() => handleTogglePin(thr.id)}
                              >
                                <PinGlyph />
                              </button>
                              <button
                                type="button"
                                className="zf-cg-history-del"
                                aria-label={`Delete ${thr.title}`}
                                onClick={() => handleDeleteThread(thr.id)}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      ),
                  )
                )}
              </div>
            </div>

            {/* Footer account anchor */}
            <button
              type="button"
              className="zf-cg-profile-foot"
              onClick={() => {
                setHistoryOpen(false);
                onOpenPro();
              }}
            >
              <span className="zf-cg-profile-avatar" aria-hidden="true">
                {(firstName || 'R').slice(0, 1).toUpperCase()}
              </span>
              <span className="zf-cg-profile-meta">
                <span className="zf-cg-profile-name">{firstName || (ui === 'am' ? 'አንባቢ' : 'Reader')}</span>
                <span className="zf-cg-profile-sub">
                  {ui === 'am' ? 'በመሣሪያዎ ብቻ ይቀመጣል' : 'Local device history'}
                </span>
              </span>
              <span className={`zf-cg-profile-tier${proPreview ? ' is-pro' : ''}`}>
                {proPreview ? 'PRO' : OPEN_BETA_FREE_TRIALS ? 'BETA' : 'FREE'}
              </span>
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
