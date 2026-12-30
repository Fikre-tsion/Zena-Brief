import type { CalcFxResult, BankCapitalToolResult, FxToolSnapshot } from './copilot-tools';
import type { RegulatoryRecord } from './regulatory-refs';
import type { Lang } from './sources';

export const COPILOT_MODES = ['brief', 'simple', 'analogy', 'diagram', 'quant'] as const;
export type CopilotMode = (typeof COPILOT_MODES)[number];

export const COPILOT_SLASHES = [
  '/fx',
  '/compare',
  '/calc',
  '/diagram',
  '/directive',
  '/simple',
  '/analogy',
] as const;
export type CopilotSlash = (typeof COPILOT_SLASHES)[number];

export const FREE_DAILY_AI_CAP = 3;
export const PRO_MONTHLY_AI_CAP = 150;
export const MAX_HISTORY_TURNS = 4;
export const MAX_HISTORY_MSG_LEN = 280;

export const COPILOT_DISCLAIMERS: Readonly<Record<Lang, string>> = {
  en: 'Informational only — not financial, FX, or legal advice. Verify active rules and live rates with NBE and your bank.',
  am: 'ለመረጃ ብቻ — የፋይናንስ፣ የምንዛሬ ወይም የሕግ ምክር አይደለም። የወቅቱን ሕግና ተመን ከNBE እና ከባንክዎ ያረጋግጡ።',
};

export const COPILOT_BILINGUAL_DISCLAIMER =
  'Informational only — not financial, FX, or legal advice. Verify with NBE & your bank. · ለመረጃ ብቻ — የፋይናንስ ወይም የሕግ ምክር አይደለም። ከNBE እና ባንክዎ ያረጋግጡ።';

export interface CopilotHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type CopilotVisual =
  | {
      type: 'line_chart';
      title: string;
      unit: string;
      source: string;
      points: Array<{ label: string; value: number }>;
    }
  | {
      type: 'bar_chart';
      title: string;
      unit: string;
      source: string;
      target?: { label: string; value: number };
      baselineTarget?: { label: string; value: number };
      bars: Array<{ label: string; value: number; note?: string }>;
    }
  | {
      type: 'kpi_strip';
      items: Array<{
        label: string;
        value: number;
        formatted: string;
        source: string;
        tone?: 'ok' | 'warn' | 'risk';
      }>;
    }
  | {
      type: 'flow_diagram';
      title: string;
      steps: Array<{
        id: string;
        label: string;
        detail?: string;
        tone: 'neutral' | 'ok' | 'warn' | 'risk';
      }>;
      edges: Array<{ from: string; to: string; label?: string }>;
    }
  | {
      type: 'table';
      title: string;
      source: string;
      columns: Array<{ key: string; label: string; align: 'left' | 'right' }>;
      rows: Array<Record<string, string | number>>;
    }
  | {
      type: 'donut_chart';
      title: string;
      unit: string;
      source: string;
      slices: Array<{ label: string; value: number; color: string }>;
    }
  | {
      type: 'timeline';
      title: string;
      source: string;
      events: Array<{
        date: string;
        title: string;
        detail?: string;
        tone: 'neutral' | 'ok' | 'warn' | 'risk';
      }>;
    }
  | {
      type: 'comparison_cards';
      title: string;
      source: string;
      cards: Array<{
        title: string;
        badge?: string;
        tone: 'neutral' | 'ok' | 'warn' | 'risk';
        rows: Array<{ label: string; value: string }>;
      }>;
    }
  | {
      type: 'checklist';
      title: string;
      source: string;
      items: Array<{
        text: string;
        status: 'done' | 'pending' | 'risk';
      }>;
    }
  | {
      type: 'callout';
      tone: 'neutral' | 'ok' | 'warn' | 'risk';
      title: string;
      body: string;
    };

export interface ExecutionTrace {
  toolsRun: string[];
  sourcesCount: number;
  calcUsed: boolean;
  guardrailMs: number;
  totalMs: number;
  abstainedLocally: boolean;
  zeroLlm: boolean;
  regulatoryConflicts?: string[];
  staleData?: boolean;
  missingBanks?: string[];
}

export function isCopilotMode(value: unknown): value is CopilotMode {
  return typeof value === 'string' && (COPILOT_MODES as readonly string[]).includes(value);
}

/**
 * Parses an optional leading slash command and resolves explanation mode.
 * Required UX rule: default is `brief`; `/compare` auto-selects `quant`;
 * `/directive` auto-selects `diagram`. Explicit manual `requestedMode` overrides.
 */
export function parseCopilotCommand(
  rawQuestion: string,
  requestedMode?: unknown,
): {
  slash: CopilotSlash | null;
  cleanQuestion: string;
  mode: CopilotMode;
} {
  const trimmed = rawQuestion.replace(/\s+/g, ' ').trim();
  const match = trimmed.match(/^(\/[a-z]+)(?:\s+(.*))?$/i);
  const candidate = match?.[1]?.toLowerCase() ?? '';
  const slash = (COPILOT_SLASHES as readonly string[]).includes(candidate)
    ? (candidate as CopilotSlash)
    : null;
  const cleanQuestion = slash ? (match?.[2] ?? '').trim() : trimmed;

  let mode: CopilotMode = 'brief';
  if (slash === '/compare') mode = 'quant';
  else if (slash === '/directive' || slash === '/diagram') mode = 'diagram';
  else if (slash === '/simple') mode = 'simple';
  else if (slash === '/analogy') mode = 'analogy';

  if (isCopilotMode(requestedMode)) {
    mode = requestedMode;
  }

  return { slash, cleanQuestion, mode };
}

/**
 * Strips HTML tags, scripts, Mermaid fences, angle brackets, javascript: URIs,
 * and raw URLs from untrusted model/user display strings.
 */
export function sanitizeCopilotText(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/```mermaid[\s\S]*?```/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeHistory(
  raw: unknown,
): { ok: true; turns: CopilotHistoryTurn[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, turns: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'History must be an array.' };
  }
  const turns: CopilotHistoryTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid history entry.' };
    }
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') {
      return { ok: false, error: 'History entries require valid role and text.' };
    }
    const clean = text.replace(/\s+/g, ' ').trim();
    if (Array.from(clean).length > MAX_HISTORY_MSG_LEN * 2) {
      return { ok: false, error: `History message exceeds allowed length.` };
    }
    if (clean) {
      turns.push({ role, text: Array.from(clean).slice(0, MAX_HISTORY_MSG_LEN).join('') });
    }
  }
  return { ok: true, turns: turns.slice(-MAX_HISTORY_TURNS) };
}

function isGroundedNumber(val: number, factNumbers: readonly number[]): boolean {
  if (!Number.isFinite(val)) return false;
  for (const f of factNumbers) {
    const tol = Math.max(0.01, Math.abs(f) * 0.001);
    if (Math.abs(val - f) <= tol) return true;
  }
  return false;
}

/**
 * Validates declarative `CopilotVisual[]` against strict bounds, XSS hygiene,
 * and numeric grounding (`factNumbers` from deterministic tools).
 * Any visual containing HTML/script tricks or ungrounded numbers is dropped.
 */
export function validateCopilotVisuals(
  rawVisuals: unknown,
  factNumbers: readonly number[],
): { visuals: CopilotVisual[]; droppedVisuals: number } {
  if (!Array.isArray(rawVisuals)) return { visuals: [], droppedVisuals: 0 };
  const visuals: CopilotVisual[] = [];
  let droppedVisuals = 0;

  for (const raw of rawVisuals.slice(0, 6)) {
    if (!raw || typeof raw !== 'object') {
      droppedVisuals += 1;
      continue;
    }
    const v = raw as Record<string, unknown>;
    const type = v.type;

    if (type === 'line_chart') {
      const title = sanitizeCopilotText(v.title, 120);
      const unit = sanitizeCopilotText(v.unit, 24);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !unit || !source || !Array.isArray(v.points)) {
        droppedVisuals += 1;
        continue;
      }
      const pts: Array<{ label: string; value: number }> = [];
      let grounded = true;
      for (const p of v.points.slice(0, 31)) {
        if (!p || typeof p !== 'object') { grounded = false; break; }
        const label = sanitizeCopilotText((p as Record<string, unknown>).label, 24);
        const value = (p as Record<string, unknown>).value;
        if (!label || typeof value !== 'number' || !isGroundedNumber(value, factNumbers)) {
          grounded = false;
          break;
        }
        pts.push({ label, value });
      }
      if (!grounded || pts.length < 2) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'line_chart', title, unit, source, points: pts });
      continue;
    }

    if (type === 'bar_chart') {
      const title = sanitizeCopilotText(v.title, 120);
      const unit = sanitizeCopilotText(v.unit, 24);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !unit || !source || !Array.isArray(v.bars)) {
        droppedVisuals += 1;
        continue;
      }
      let target: { label: string; value: number } | undefined;
      if (v.target && typeof v.target === 'object') {
        const tl = sanitizeCopilotText((v.target as Record<string, unknown>).label, 40);
        const tv = (v.target as Record<string, unknown>).value;
        if (!tl || typeof tv !== 'number' || !isGroundedNumber(tv, factNumbers)) {
          droppedVisuals += 1;
          continue;
        }
        target = { label: tl, value: tv };
      }
      let baselineTarget: { label: string; value: number } | undefined;
      if (v.baselineTarget && typeof v.baselineTarget === 'object') {
        const bl = sanitizeCopilotText((v.baselineTarget as Record<string, unknown>).label, 40);
        const bv = (v.baselineTarget as Record<string, unknown>).value;
        if (!bl || typeof bv !== 'number' || !isGroundedNumber(bv, factNumbers)) {
          droppedVisuals += 1;
          continue;
        }
        baselineTarget = { label: bl, value: bv };
      }
      const bars: Array<{ label: string; value: number; note?: string }> = [];
      let grounded = true;
      for (const b of v.bars.slice(0, 10)) {
        if (!b || typeof b !== 'object') { grounded = false; break; }
        const rec = b as Record<string, unknown>;
        const label = sanitizeCopilotText(rec.label, 40);
        const value = rec.value;
        const note = rec.note !== undefined ? sanitizeCopilotText(rec.note, 60) : undefined;
        if (!label || typeof value !== 'number' || !isGroundedNumber(value, factNumbers)) {
          grounded = false;
          break;
        }
        bars.push({ label, value, ...(note ? { note } : {}) });
      }
      if (!grounded || bars.length < 1) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({
        type: 'bar_chart',
        title,
        unit,
        source,
        ...(target ? { target } : {}),
        ...(baselineTarget ? { baselineTarget } : {}),
        bars,
      });
      continue;
    }

    if (type === 'kpi_strip') {
      if (!Array.isArray(v.items)) {
        droppedVisuals += 1;
        continue;
      }
      const items: Array<{ label: string; value: number; formatted: string; source: string; tone?: 'ok' | 'warn' | 'risk' }> = [];
      let grounded = true;
      for (const it of v.items.slice(0, 4)) {
        if (!it || typeof it !== 'object') { grounded = false; break; }
        const rec = it as Record<string, unknown>;
        const label = sanitizeCopilotText(rec.label, 48);
        const formatted = sanitizeCopilotText(rec.formatted, 36);
        const source = sanitizeCopilotText(rec.source, 60);
        const value = rec.value;
        const tone = rec.tone === 'ok' || rec.tone === 'warn' || rec.tone === 'risk' ? rec.tone : undefined;
        if (!label || !formatted || !source || typeof value !== 'number' || !isGroundedNumber(value, factNumbers)) {
          grounded = false;
          break;
        }
        items.push({ label, value, formatted, source, ...(tone ? { tone } : {}) });
      }
      if (!grounded || items.length < 2) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'kpi_strip', items });
      continue;
    }

    if (type === 'flow_diagram') {
      const title = sanitizeCopilotText(v.title, 120);
      if (!title || !Array.isArray(v.steps)) {
        droppedVisuals += 1;
        continue;
      }
      const steps: Array<{ id: string; label: string; detail?: string; tone: 'neutral' | 'ok' | 'warn' | 'risk' }> = [];
      const ids = new Set<string>();
      for (const s of v.steps.slice(0, 6)) {
        if (!s || typeof s !== 'object') continue;
        const rec = s as Record<string, unknown>;
        const id = sanitizeCopilotText(rec.id, 24).replace(/[^a-zA-Z0-9_-]/g, '');
        const label = sanitizeCopilotText(rec.label, 60);
        const detail = rec.detail !== undefined ? sanitizeCopilotText(rec.detail, 120) : undefined;
        const tone =
          rec.tone === 'ok' || rec.tone === 'warn' || rec.tone === 'risk' ? rec.tone : 'neutral';
        if (!id || !label || ids.has(id)) continue;
        ids.add(id);
        steps.push({ id, label, ...(detail ? { detail } : {}), tone });
      }
      if (steps.length < 3) {
        droppedVisuals += 1;
        continue;
      }
      const edges: Array<{ from: string; to: string; label?: string }> = [];
      if (Array.isArray(v.edges)) {
        for (const e of v.edges.slice(0, 8)) {
          if (!e || typeof e !== 'object') continue;
          const rec = e as Record<string, unknown>;
          const from = sanitizeCopilotText(rec.from, 24).replace(/[^a-zA-Z0-9_-]/g, '');
          const to = sanitizeCopilotText(rec.to, 24).replace(/[^a-zA-Z0-9_-]/g, '');
          const label = rec.label !== undefined ? sanitizeCopilotText(rec.label, 40) : undefined;
          if (ids.has(from) && ids.has(to)) {
            edges.push({ from, to, ...(label ? { label } : {}) });
          }
        }
      }
      visuals.push({ type: 'flow_diagram', title, steps, edges });
      continue;
    }

    if (type === 'table') {
      const title = sanitizeCopilotText(v.title, 120);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !source || !Array.isArray(v.columns) || !Array.isArray(v.rows)) {
        droppedVisuals += 1;
        continue;
      }
      const columns: Array<{ key: string; label: string; align: 'left' | 'right' }> = [];
      for (const c of v.columns.slice(0, 5)) {
        if (!c || typeof c !== 'object') continue;
        const rec = c as Record<string, unknown>;
        const key = sanitizeCopilotText(rec.key, 24).replace(/[^a-zA-Z0-9_]/g, '');
        const label = sanitizeCopilotText(rec.label, 32);
        const align = rec.align === 'right' ? 'right' : 'left';
        if (key && label) columns.push({ key, label, align });
      }
      if (columns.length < 2) {
        droppedVisuals += 1;
        continue;
      }
      const rows: Array<Record<string, string | number>> = [];
      let grounded = true;
      for (const r of v.rows.slice(0, 12)) {
        if (!r || typeof r !== 'object') { grounded = false; break; }
        const srcRow = r as Record<string, unknown>;
        const cleanRow: Record<string, string | number> = {};
        for (const col of columns) {
          const cell = srcRow[col.key];
          if (typeof cell === 'number') {
            if (!isGroundedNumber(cell, factNumbers)) { grounded = false; break; }
            cleanRow[col.key] = cell;
          } else {
            cleanRow[col.key] = sanitizeCopilotText(String(cell ?? '—'), 60) || '—';
          }
        }
        if (!grounded) break;
        rows.push(cleanRow);
      }
      if (!grounded || rows.length < 1) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'table', title, source, columns, rows });
      continue;
    }

    if (type === 'donut_chart') {
      const title = sanitizeCopilotText(v.title, 120);
      const unit = sanitizeCopilotText(v.unit, 24);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !source || !Array.isArray(v.slices)) {
        droppedVisuals += 1;
        continue;
      }
      const slices: Array<{ label: string; value: number; color: string }> = [];
      let grounded = true;
      for (const s of v.slices.slice(0, 6)) {
        if (!s || typeof s !== 'object') { grounded = false; break; }
        const rec = s as Record<string, unknown>;
        const label = sanitizeCopilotText(rec.label, 40);
        const value = rec.value;
        const color = typeof rec.color === 'string' && /^#[0-9a-f]{3,6}$/i.test(rec.color) ? rec.color : '#c84b31';
        if (!label || typeof value !== 'number' || value <= 0 || !isGroundedNumber(value, factNumbers)) {
          grounded = false;
          break;
        }
        slices.push({ label, value, color });
      }
      if (!grounded || slices.length < 2) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'donut_chart', title, unit, source, slices });
      continue;
    }

    if (type === 'timeline') {
      const title = sanitizeCopilotText(v.title, 120);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !source || !Array.isArray(v.events)) {
        droppedVisuals += 1;
        continue;
      }
      const events: Array<{ date: string; title: string; detail?: string; tone: 'neutral' | 'ok' | 'warn' | 'risk' }> = [];
      for (const ev of v.events.slice(0, 8)) {
        if (!ev || typeof ev !== 'object') continue;
        const rec = ev as Record<string, unknown>;
        const date = sanitizeCopilotText(rec.date, 40);
        const evTitle = sanitizeCopilotText(rec.title, 80);
        const detail = rec.detail !== undefined ? sanitizeCopilotText(rec.detail, 120) : undefined;
        const tone = rec.tone === 'ok' || rec.tone === 'warn' || rec.tone === 'risk' ? rec.tone : 'neutral';
        if (date && evTitle) events.push({ date, title: evTitle, ...(detail ? { detail } : {}), tone });
      }
      if (events.length < 1) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'timeline', title, source, events });
      continue;
    }

    if (type === 'comparison_cards') {
      const title = sanitizeCopilotText(v.title, 120);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !source || !Array.isArray(v.cards)) {
        droppedVisuals += 1;
        continue;
      }
      const cards: Array<{ title: string; badge?: string; tone: 'neutral' | 'ok' | 'warn' | 'risk'; rows: Array<{ label: string; value: string }> }> = [];
      for (const c of v.cards.slice(0, 4)) {
        if (!c || typeof c !== 'object') continue;
        const rec = c as Record<string, unknown>;
        const cTitle = sanitizeCopilotText(rec.title, 48);
        const badge = rec.badge !== undefined ? sanitizeCopilotText(rec.badge, 24) : undefined;
        const tone = rec.tone === 'ok' || rec.tone === 'warn' || rec.tone === 'risk' ? rec.tone : 'neutral';
        const rows = Array.isArray(rec.rows)
          ? rec.rows.slice(0, 6).flatMap((rw) => {
              if (!rw || typeof rw !== 'object') return [];
              const rr = rw as Record<string, unknown>;
              const lbl = sanitizeCopilotText(rr.label, 32);
              const val = sanitizeCopilotText(rr.value, 60);
              return lbl && val ? [{ label: lbl, value: val }] : [];
            })
          : [];
        if (cTitle && rows.length > 0) cards.push({ title: cTitle, ...(badge ? { badge } : {}), tone, rows });
      }
      if (cards.length < 2) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'comparison_cards', title, source, cards });
      continue;
    }

    if (type === 'checklist') {
      const title = sanitizeCopilotText(v.title, 120);
      const source = sanitizeCopilotText(v.source, 80);
      if (!title || !source || !Array.isArray(v.items)) {
        droppedVisuals += 1;
        continue;
      }
      const items: Array<{ text: string; status: 'done' | 'pending' | 'risk' }> = [];
      for (const it of v.items.slice(0, 8)) {
        if (!it || typeof it !== 'object') continue;
        const rec = it as Record<string, unknown>;
        const text = sanitizeCopilotText(rec.text, 160);
        const status = rec.status === 'done' || rec.status === 'risk' ? rec.status : 'pending';
        if (text) items.push({ text, status });
      }
      if (items.length < 1) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'checklist', title, source, items });
      continue;
    }

    if (type === 'callout') {
      const title = sanitizeCopilotText(v.title, 80);
      const body = sanitizeCopilotText(v.body, 320);
      const tone = v.tone === 'ok' || v.tone === 'warn' || v.tone === 'risk' ? v.tone : 'neutral';
      if (!title || !body) {
        droppedVisuals += 1;
        continue;
      }
      visuals.push({ type: 'callout', tone, title, body });
      continue;
    }

    droppedVisuals += 1;
  }

  return { visuals, droppedVisuals };
}

export function buildDeterministicVisuals(args: {
  slash: CopilotSlash | null;
  mode: CopilotMode;
  manualOverride?: boolean;
  fx?: FxToolSnapshot | null;
  calc?: CalcFxResult | null;
  capital?: BankCapitalToolResult | null;
  regulatory?: readonly RegulatoryRecord[];
  lang: Lang;
}): CopilotVisual[] {
  const visuals: CopilotVisual[] = [];
  const { fx, calc, capital, regulatory, slash, mode, manualOverride } = args;

  // When a user explicitly re-explains a slash command in Simple or Analogy mode,
  // keep the response cleanly text-first instead of duplicating Quant/Diagram visuals.
  if (manualOverride && (mode === 'simple' || mode === 'analogy')) {
    return [];
  }

  if (calc?.ok && calc.kind === 'convert') {
    visuals.push({
      type: 'kpi_strip',
      items: [
        { label: `Mid (${calc.bank})`, value: calc.midValue, formatted: `${calc.midValue.toLocaleString('en-US')} ${calc.to}`, source: calc.bank, tone: 'ok' },
        { label: 'Spread', value: calc.spreadPct, formatted: `${calc.spreadPct.toFixed(2)}%`, source: calc.bank, tone: calc.spreadPct > 2.5 ? 'warn' : 'ok' },
        { label: 'Bank Buy', value: calc.buyUsed, formatted: `${calc.buyUsed.toFixed(2)}`, source: calc.bank },
        { label: 'Bank Sell', value: calc.sellUsed, formatted: `${calc.sellUsed.toFixed(2)}`, source: calc.bank },
      ],
    });
  }

  if (calc?.ok && calc.kind === 'sbb96_exposure') {
    visuals.push({
      type: 'kpi_strip',
      items: [
        { label: 'FX Exposure', value: calc.exposurePct, formatted: `${calc.exposurePct.toFixed(2)}%`, source: 'SBB/96/2025 Art. 5.1', tone: calc.breached ? 'risk' : 'ok' },
        { label: 'Max ±18% Limit', value: calc.maxAllowedEtb, formatted: `${calc.maxAllowedEtb.toLocaleString('en-US')} ETB`, source: 'SBB/96/2025' },
        { label: 'Excess', value: calc.excessEtb, formatted: `${calc.excessEtb.toLocaleString('en-US')} ETB`, source: 'Calc', tone: calc.breached ? 'risk' : 'ok' },
        { label: 'Daily Penalty', value: calc.dailyPenaltyEtb, formatted: `${calc.dailyPenaltyEtb.toLocaleString('en-US')} ETB`, source: '10%/yr rule', tone: calc.breached ? 'risk' : 'ok' },
      ],
    });
  }

  if (fx && (slash === '/fx' || slash === '/compare' || mode === 'quant' || !calc)) {
    if (fx.series.length >= 2) {
      visuals.push({
        type: 'line_chart',
        title: `${fx.pair} Trend${fx.stale ? ' (Stale)' : ''}`,
        unit: 'ETB',
        source: fx.asOf ? `${fx.seriesSource} · ${fx.asOf}` : fx.seriesSource,
        points: fx.series,
      });
    }
    if (fx.spreads.length >= 1) {
      visuals.push({
        type: 'table',
        title: `${fx.pair} Bank Spreads`,
        source: fx.missingBanks.length > 0
          ? `Live quotes (unavailable: ${fx.missingBanks.join(', ')})`
          : 'Live bank quotes',
        columns: [
          { key: 'bank', label: 'Bank', align: 'left' },
          { key: 'buy', label: 'Buy', align: 'right' },
          { key: 'sell', label: 'Sell', align: 'right' },
          { key: 'spread', label: 'Spread %', align: 'right' },
        ],
        rows: fx.spreads.map((r) => ({
          bank: r.bank,
          buy: r.buy,
          sell: r.sell,
          spread: r.spreadPct,
        })),
      });
    }
  }

  if (capital && (slash === '/compare' || mode === 'quant')) {
    visuals.push({
      type: 'bar_chart',
      title: 'Bank Capital (5B Active vs 15B Draft)',
      unit: 'B ETB',
      source: 'Audited FY24/25–25/26 filings',
      baselineTarget: { label: '5B Active', value: capital.activeUniversalFloorB },
      target: { label: '15B Draft', value: capital.proposedFloorB },
      bars: capital.banks.map((b) => ({
        label: b.name,
        value: b.capitalB,
        note: b.fiscalYear,
      })),
    });
  }

  if (regulatory && regulatory.length > 0 && (slash === '/directive' || slash === '/diagram' || mode === 'diagram')) {
    const hasFxd = regulatory.some((r) => r.code.startsWith('FXD/'));
    if (hasFxd) {
      visuals.push({
        type: 'flow_diagram',
        title: 'NBE FX Directive Amendment Chain',
        steps: [
          { id: 's1', label: 'FXD/01/2024 (Amended)', detail: 'Base 2024 framework', tone: 'neutral' },
          { id: 's2', label: 'FXD/04/2026 (Feb 2026)', detail: '100% service retention & forward FX', tone: 'ok' },
          { id: 's3', label: 'FXD/05/2026 (May 2026)', detail: 'LC/CAD bank approval & pro-rata fees', tone: 'ok' },
        ],
        edges: [
          { from: 's1', to: 's2', label: 'amended' },
          { from: 's2', to: 's3', label: 'latest' },
        ],
      });
    } else if (regulatory.some((r) => r.code === 'SBB/96/2025' || r.code === 'SBB/27/2001')) {
      visuals.push({
        type: 'flow_diagram',
        title: 'SBB/96/2025 Compliance Flow',
        steps: [
          { id: 'r1', label: 'SBB/27/2001 (Repealed)', detail: 'Replaced Nov 10, 2025', tone: 'neutral' },
          { id: 'r2', label: 'Daily Close Check', detail: 'Consolidated FX ≤ ±18% Tier 1 (Art. 5.1)', tone: 'ok' },
          { id: 'r3', label: 'Next-Day Square', detail: 'Uncorrected excess → 10% p.a. penalty (Art. 8/12)', tone: 'warn' },
        ],
        edges: [
          { from: 'r1', to: 'r2', label: 'replaced' },
          { from: 'r2', to: 'r3', label: 'breach' },
        ],
      });
    } else if (regulatory.some((r) => r.code === 'NBE-CAP-15B-DRAFT' || r.code === 'SBB/95/2025')) {
      visuals.push({
        type: 'flow_diagram',
        title: 'Active Floor vs. Proposed Draft Path',
        steps: [
          { id: 'c1', label: 'Active Floor: 5B ETB', detail: 'Current universal requirement', tone: 'ok' },
          { id: 'c2', label: 'SBB/95/2025 (Active)', detail: 'Basel II/III risk-based adequacy', tone: 'ok' },
          { id: 'c3', label: '15B ETB (Proposed Draft)', detail: 'Draft 2029–2032 roadmap — not enacted', tone: 'warn' },
        ],
        edges: [
          { from: 'c1', to: 'c2', label: 'parallel' },
          { from: 'c2', to: 'c3', label: 'if enacted' },
        ],
      });
    }
  }

  return visuals.slice(0, 4);
}
