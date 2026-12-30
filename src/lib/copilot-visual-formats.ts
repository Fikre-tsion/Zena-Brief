import type { AskToolId } from './chat-history';
import type { CopilotVisual } from './copilot-schema';
import type { AskResponse, Lang } from './sources';

const EDITORIAL_SHARE_COLORS = ['#1f4e79', '#c84b31', '#0f6e66', '#9a6300', '#5c6b7a', '#9a948b'] as const;

function detectRequestedFormat(question: string, toolId?: AskToolId): AskToolId | null {
  if (toolId === 'donut' || toolId === 'timeline' || toolId === 'matrix' || toolId === 'checklist') {
    return toolId;
  }
  const q = question.toLowerCase();
  if (/\b(donut|pie\s*chart|share\s*breakdown|proportion)\b/i.test(q) || q.includes('ፓይ')) return 'donut';
  if (/\b(timeline|chronolog|amendment\s*history|effective\s*dates)\b/i.test(q) || q.includes('ጊዜ')) return 'timeline';
  if (/\b(checklist|action\s*steps|what\s+should\s+i\s+check|to-?do)\b/i.test(q) || q.includes('ዝርዝር')) return 'checklist';
  if (/\b(matrix|side[\s-]by[\s-]side|pros?\s+(?:and|&)\s+cons?)\b/i.test(q)) return 'matrix';
  return null;
}

function isCapitalTopic(question: string): boolean {
  return /\b(capital|bank|cbe|awash|abyssinia|dashen|zemen|share|tier\s*1|15b|5b|compare)\b/i.test(question);
}

/**
 * Pure, grounded visual format projector.
 * Derives alternate representations (`donut_chart`, `timeline`, `comparison_cards`,
 * `checklist`, `callout`) strictly from verified data already returned by `/api/ask`.
 * Never stacks unrelated bank capital donuts ahead of a pure FX rate question.
 */
export function enrichVisualFormats(args: {
  question: string;
  toolId?: AskToolId;
  response: AskResponse;
  lang: Lang;
}): CopilotVisual[] {
  const { question, toolId, response, lang } = args;
  const base = ((response.visuals ?? []) as CopilotVisual[]).filter(Boolean);
  if (!response.covered) return base;

  const extras: CopilotVisual[] = [];
  const existingTypes = new Set(base.map((v) => v.type));
  const wanted = detectRequestedFormat(question, toolId);

  // 1) Share / donut breakdown ONLY when the user genuinely asks about share/capital/banks.
  const barChart = base.find((v): v is Extract<CopilotVisual, { type: 'bar_chart' }> => v.type === 'bar_chart');
  if (barChart && barChart.bars.length >= 2 && wanted === 'donut' && isCapitalTopic(question)) {
    const valid = barChart.bars.filter((b) => Number.isFinite(b.value) && b.value > 0);
    if (valid.length >= 2) {
      const sorted = [...valid].sort((a, b) => b.value - a.value);
      const top = sorted.slice(0, 5);
      const restSum = sorted.slice(5).reduce((sum, b) => sum + b.value, 0);
      const slices = [
        ...top.map((b, i) => ({
          label: b.label,
          value: b.value,
          color: EDITORIAL_SHARE_COLORS[i % EDITORIAL_SHARE_COLORS.length],
        })),
        ...(restSum > 0
          ? [{ label: lang === 'am' ? 'ሌሎች' : 'Other', value: Number(restSum.toFixed(2)), color: '#9a948b' }]
          : []),
      ];
      if (!existingTypes.has('donut_chart')) {
        extras.push({
          type: 'donut_chart',
          title: lang === 'am' ? 'የተገለጸ ባንክ ካፒታል ድርሻ' : 'Share of disclosed bank capital',
          unit: barChart.unit,
          source: barChart.source,
          slices,
        });
      }
    }
  }

  // 2) Timeline built strictly from real regulatoryRefs (effectiveDate + status + article).
  const refs = response.regulatoryRefs ?? [];
  if (refs.length > 0 && (wanted === 'timeline' || toolId === 'diagram' || refs.length >= 2)) {
    if (!existingTypes.has('timeline')) {
      extras.push({
        type: 'timeline',
        title: lang === 'am' ? 'የመመሪያ ጊዜ መስመር' : 'Regulatory amendment timeline',
        source: lang === 'am' ? 'NBE / ECMA ይፋዊ መዝገብ' : 'NBE / ECMA Registry',
        events: refs.slice(0, 5).map((r) => ({
          date: r.effectiveDate,
          title: `${r.code} · ${r.status.replace(/_/g, ' ').toUpperCase()}`,
          detail: r.article,
          tone:
            r.status === 'active'
              ? 'ok'
              : r.status === 'repealed'
                ? 'risk'
                : 'warn',
        })),
      });
    }
  }

  // 3) Comparison cards built strictly from table rows or refs when matrix requested.
  if (wanted === 'matrix' && !existingTypes.has('comparison_cards')) {
    const tbl = base.find((v): v is Extract<CopilotVisual, { type: 'table' }> => v.type === 'table');
    if (tbl && tbl.rows.length >= 2) {
      extras.push({
        type: 'comparison_cards',
        title: lang === 'am' ? 'የጎን-ለጎን ንጽጽር' : 'Bank-by-bank comparison',
        source: tbl.source,
        cards: tbl.rows.slice(0, 4).map((row) => ({
          title: String(row[tbl.columns[0].key] ?? ''),
          badge: tbl.columns[1] ? `${tbl.columns[1].label}` : undefined,
          tone: 'neutral' as const,
          rows: tbl.columns.slice(1).map((col) => {
            const val = row[col.key];
            const fmt =
              typeof val === 'number'
                ? col.key === 'spread' || /%/.test(col.label)
                  ? `${val.toFixed(2)}%`
                  : col.key === 'buy' || col.key === 'sell'
                    ? val.toFixed(2)
                    : val.toLocaleString('en-US', { maximumFractionDigits: 2 })
                : String(val);
            return { label: col.label, value: fmt };
          }),
        })),
      });
    } else if (refs.length >= 2) {
      extras.push({
        type: 'comparison_cards',
        title: lang === 'am' ? 'የመመሪያዎች ንጽጽር' : 'Directive status matrix',
        source: 'NBE / ECMA Registry',
        cards: refs.slice(0, 4).map((r) => ({
          title: r.code,
          badge: r.status.replace(/_/g, ' ').toUpperCase(),
          tone: r.status === 'active' ? 'ok' : r.status === 'repealed' ? 'risk' : 'warn',
          rows: [
            { label: lang === 'am' ? 'ቀን' : 'Effective', value: r.effectiveDate },
            { label: lang === 'am' ? 'አንቀጽ' : 'Article', value: r.article },
            { label: lang === 'am' ? 'ማረጋገጫ' : 'Status', value: r.verificationStatus.replace(/_/g, ' ') },
          ],
        })),
      });
    }
  }

  // 4) Actionable compliance checklist built strictly from flow steps / refs / citations.
  if (wanted === 'checklist' && !existingTypes.has('checklist')) {
    const flow = base.find((v): v is Extract<CopilotVisual, { type: 'flow_diagram' }> => v.type === 'flow_diagram');
    const items =
      flow && flow.steps.length > 0
        ? flow.steps.slice(0, 6).map((s) => ({
            text: s.detail ? `${s.label} — ${s.detail}` : s.label,
            status: (s.tone === 'ok' ? 'done' : s.tone === 'risk' ? 'risk' : 'pending') as
              | 'done'
              | 'pending'
              | 'risk',
          }))
        : refs.length > 0
          ? refs.slice(0, 4).map((r) => ({
              text: `${r.code} (${r.status.replace(/_/g, ' ').toUpperCase()}): verify ${r.article}`,
              status: (r.status === 'active' ? 'done' : r.status === 'repealed' ? 'risk' : 'pending') as
                | 'done'
                | 'pending'
                | 'risk',
            }))
          : response.citations.slice(0, 4).map((c) => ({
              text: `${c.sourceName}: ${c.title}`,
              status: 'pending' as const,
            }));
    if (items.length > 0) {
      extras.push({
        type: 'checklist',
        title: lang === 'am' ? 'የማረጋገጫ ዝርዝር' : 'Compliance checklist',
        source: lang === 'am' ? 'በተረጋገጡ ምንጮች የተዘጋጀ' : 'Derived from verified sources',
        items,
      });
    }
  }

  // 5) Crisp callout highlight only when stale data or regulatory version conflicts exist.
  const conflicts = response.trace?.regulatoryConflicts ?? [];
  if ((conflicts.length > 0 || response.trace?.staleData) && !existingTypes.has('callout')) {
    extras.push({
      type: 'callout',
      tone: 'warn',
      title: lang === 'am' ? 'የማረጋገጫ ማስታወሻ' : 'Freshness & version note',
      body: [
        ...(response.trace?.staleData
          ? [lang === 'am' ? 'የምንዛሬ መረጃው ከ24 ሰዓት በላይ ቆይቷል።' : 'FX snapshot is older than 24h — verify live quotes before executing.']
          : []),
        ...conflicts.slice(0, 2),
      ].join(' '),
    });
  }

  if (wanted && extras.length > 0) {
    const wantedTypeMap: Partial<Record<AskToolId, CopilotVisual['type']>> = {
      donut: 'donut_chart',
      timeline: 'timeline',
      matrix: 'comparison_cards',
      checklist: 'checklist',
    };
    const targetType = wantedTypeMap[wanted];
    const sortedExtras = targetType
      ? [...extras].sort((a, b) => (a.type === targetType ? -1 : b.type === targetType ? 1 : 0))
      : extras;
    return [...sortedExtras, ...base].slice(0, 4);
  }
  return [...base, ...extras].slice(0, 4);
}
