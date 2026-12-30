import type { Lang } from './sources';

export const FEEDBACK_CATEGORIES = ['helpful', 'translation', 'missing', 'bug'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_MAX_NOTE_LEN = 300;
export const FEEDBACK_MAX_TOPICS = 10;

export interface SanitizedFeedback {
  category: FeedbackCategory;
  note: string;
  topics: string[];
  lang: Lang;
}

const CATEGORY_SET = new Set<string>(FEEDBACK_CATEGORIES);

const CATEGORY_META: Readonly<Record<FeedbackCategory, { emoji: string; label: string }>> = {
  helpful: { emoji: '🌟', label: 'Great briefing' },
  translation: { emoji: '🌐', label: 'Translation quality' },
  missing: { emoji: '🧭', label: 'Topic / source request' },
  bug: { emoji: '🐞', label: 'UI or bug report' },
};

export function escapeTelegramHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripControlChars(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export function sanitizeFeedbackInput(
  raw: unknown,
): { ok: true; data: SanitizedFeedback } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid feedback payload.' };
  }
  const obj = raw as Record<string, unknown>;
  const rawCat = typeof obj.category === 'string' ? obj.category.trim().toLowerCase() : '';
  if (!CATEGORY_SET.has(rawCat)) {
    return { ok: false, error: 'Unsupported feedback category.' };
  }

  const rawNote = typeof obj.note === 'string' ? stripControlChars(obj.note) : '';
  const note = Array.from(rawNote).slice(0, FEEDBACK_MAX_NOTE_LEN).join('').trim();

  const topics: string[] = [];
  if (Array.isArray(obj.topics)) {
    const seen = new Set<string>();
    for (const item of obj.topics) {
      if (typeof item !== 'string') continue;
      const clean = item.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 28);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        topics.push(clean);
      }
      if (topics.length >= FEEDBACK_MAX_TOPICS) break;
    }
  }

  const lang: Lang = obj.lang === 'am' ? 'am' : 'en';

  return {
    ok: true,
    data: {
      category: rawCat as FeedbackCategory,
      note,
      topics,
      lang,
    },
  };
}

export interface FeedbackSender {
  verified: boolean;
  id?: number;
  firstName?: string;
  username?: string;
}

export function formatFeedbackTelegramMessage(args: {
  id: string;
  feedback: SanitizedFeedback;
  sender: FeedbackSender;
  createdAtIso: string;
}): string {
  const { id, feedback, sender, createdAtIso } = args;
  const meta = CATEGORY_META[feedback.category];
  const eatDate = new Date(createdAtIso);
  const eatLabel = Number.isNaN(eatDate.getTime())
    ? createdAtIso
    : eatDate.toLocaleString('en-GB', {
        timeZone: 'Africa/Addis_Ababa',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) + ' EAT';

  let fromLine = 'Anonymous reader (web / unverified)';
  if (sender.verified && sender.id != null) {
    const cleanName = escapeTelegramHtml((sender.firstName || 'Telegram user').slice(0, 64));
    const cleanUser = sender.username
      ? ` (@${escapeTelegramHtml(sender.username.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32))})`
      : '';
    fromLine = `${cleanName}${cleanUser} · ID <code>${sender.id}</code> ✓`;
  }

  const lines: string[] = [
    `${meta.emoji} <b>New Reader Feedback · ${escapeTelegramHtml(meta.label)}</b>`,
    `<b>From:</b> ${fromLine}`,
    `<b>Language:</b> ${feedback.lang === 'am' ? 'አማርኛ (AM)' : 'English (EN)'}`,
  ];

  if (feedback.topics.length > 0) {
    lines.push(`<b>Topics:</b> ${escapeTelegramHtml(feedback.topics.join(', '))}`);
  }

  if (feedback.note) {
    lines.push('', `💬 <i>"${escapeTelegramHtml(feedback.note)}"</i>`);
  }

  lines.push('', `<code>${escapeTelegramHtml(id)}</code> · ${escapeTelegramHtml(eatLabel)}`);
  return lines.join('\n');
}
