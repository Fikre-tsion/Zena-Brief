import type { Lang } from './sources';

export const RECEIPT_STORAGE_KEY = 'zb:chapa:last-receipt';
const BOT_START_REF_MAX = 56; // Telegram start= max is 64 chars ("receipt_" is 8 chars).
const REF_RE = /^[A-Za-z0-9_-]{8,56}$/;

export type ReceiptPlanTier = 'pro' | 'enterprise';

export interface TransactionReceipt {
  version: 1;
  provider: 'chapa';
  planTier: ReceiptPlanTier;
  amount: number;
  currency: 'ETB';
  serviceFee: number;
  paymentReference: string;
  merchantReference: string;
  paymentMethod: string | null;
  status: string;
  paid: boolean;
  testMode: boolean;
  verifiedAt: string;
  payerLabel?: string;
  payerContactMasked?: string;
}

export interface ChapaVerifyPayload {
  ok?: boolean;
  paid?: boolean;
  status?: string;
  amountValid?: boolean;
  planTier?: string;
  amount?: number;
  currency?: string;
  paymentReference?: string;
  merchantReference?: string | null;
  paymentMethod?: string | null;
  serviceFee?: number;
  testMode?: boolean;
  verifiedAt?: string;
}

export function sanitizeReceiptRef(raw: unknown): string {
  if (typeof raw !== 'string') return 'unknown-ref';
  const trimmed = raw.trim();
  if (!REF_RE.test(trimmed)) return 'unknown-ref';
  return trimmed;
}

export function maskEmail(raw: string): string {
  const trimmed = raw.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0 || at === trimmed.length - 1) return '***';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const head = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${head}***@${domain}`;
}

export function maskPhone(raw: string): string {
  const cleaned = raw.replace(/[^\d+]/g, '').trim();
  if (cleaned.length < 7) return '***';
  const prefix = cleaned.startsWith('+251') ? '+251 ' : cleaned.slice(0, 2);
  const tail = cleaned.slice(-4);
  return `${prefix}***${tail}`;
}

export function maskContact(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.includes('@')) return maskEmail(trimmed);
  return maskPhone(trimmed);
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeNonNegativeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n * 100) / 100;
}

function normalizeIsoTimestamp(value: unknown): string {
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  return new Date().toISOString();
}

export function buildReceiptFromVerify(
  payload: ChapaVerifyPayload,
  fallback?: {
    planTier?: ReceiptPlanTier;
    amount?: number;
    paymentReference?: string;
    merchantReference?: string;
    payerName?: string | null;
    payerContact?: string | null;
  },
): TransactionReceipt {
  // Always prefer server-verified planTier; never let client fallback escalate 'pro' -> 'enterprise'.
  const planTier: ReceiptPlanTier =
    payload.planTier === 'enterprise' || payload.planTier === 'pro'
      ? payload.planTier
      : fallback?.planTier === 'enterprise'
        ? 'enterprise'
        : 'pro';
  const fallbackAmount = fallback?.amount ?? (planTier === 'enterprise' ? 9999 : 199);
  const amount = safeNonNegativeNumber(payload.amount, fallbackAmount) || fallbackAmount;
  const serviceFee = safeNonNegativeNumber(payload.serviceFee, 0);
  const paymentReference = sanitizeReceiptRef(payload.paymentReference ?? fallback?.paymentReference);
  const merchantReference = sanitizeReceiptRef(
    payload.merchantReference ?? fallback?.merchantReference ?? paymentReference,
  );
  const paymentMethod =
    typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
      ? payload.paymentMethod.trim().slice(0, 48)
      : null;
  const status =
    typeof payload.status === 'string' && payload.status.trim()
      ? payload.status.trim().toUpperCase().slice(0, 24)
      : payload.paid
        ? 'PAID'
        : 'PENDING';
  // Fail-honest: treat as testMode unless server explicitly returned false.
  const testMode = payload.testMode !== false;
  const paid = payload.paid === true;
  const payerLabel =
    typeof fallback?.payerName === 'string' && fallback.payerName.trim()
      ? fallback.payerName.trim().slice(0, 48)
      : undefined;
  const payerContactMasked = maskContact(fallback?.payerContact);

  return {
    version: 1,
    provider: 'chapa',
    planTier,
    amount,
    currency: 'ETB',
    serviceFee,
    paymentReference,
    merchantReference,
    paymentMethod,
    status,
    paid,
    testMode,
    verifiedAt: normalizeIsoTimestamp(payload.verifiedAt),
    ...(payerLabel ? { payerLabel } : {}),
    ...(payerContactMasked ? { payerContactMasked } : {}),
  };
}

export function isValidReceipt(value: unknown): value is TransactionReceipt {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.version === 1 &&
    obj.provider === 'chapa' &&
    (obj.planTier === 'pro' || obj.planTier === 'enterprise') &&
    typeof obj.amount === 'number' &&
    Number.isFinite(obj.amount) &&
    obj.amount >= 0 &&
    obj.currency === 'ETB' &&
    typeof obj.serviceFee === 'number' &&
    Number.isFinite(obj.serviceFee) &&
    obj.serviceFee >= 0 &&
    typeof obj.paymentReference === 'string' &&
    REF_RE.test(obj.paymentReference) &&
    typeof obj.merchantReference === 'string' &&
    REF_RE.test(obj.merchantReference) &&
    typeof obj.status === 'string' &&
    obj.status.length > 0 &&
    obj.status.length <= 24 &&
    typeof obj.paid === 'boolean' &&
    typeof obj.testMode === 'boolean' &&
    typeof obj.verifiedAt === 'string' &&
    !Number.isNaN(Date.parse(obj.verifiedAt)) &&
    (obj.paymentMethod === null || (typeof obj.paymentMethod === 'string' && obj.paymentMethod.length <= 48)) &&
    (obj.payerLabel === undefined || (typeof obj.payerLabel === 'string' && obj.payerLabel.length <= 48)) &&
    (obj.payerContactMasked === undefined ||
      (typeof obj.payerContactMasked === 'string' &&
        obj.payerContactMasked.length <= 64 &&
        obj.payerContactMasked.includes('***')))
  );
}

export function formatReceiptAmount(amount: number, currency = 'ETB'): string {
  const safe = safeNonNegativeNumber(amount, 0);
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency}`;
}

export function formatReceiptTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  try {
    return (
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Addis_Ababa',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(ms)) + ' EAT'
    );
  } catch {
    return new Date(ms).toISOString();
  }
}

export function getReceiptPlanLabel(planTier: ReceiptPlanTier, ui: Lang): string {
  if (planTier === 'enterprise') {
    return ui === 'am' ? 'ዜና ብሪፍ ኢንተርፕራይዝ (B2B)' : 'Zena Brief Enterprise (B2B)';
  }
  return ui === 'am' ? 'ዜና ብሪፍ ፕሮ' : 'Zena Brief Pro';
}

export function formatReceiptText(receipt: TransactionReceipt, ui: Lang = 'en'): string {
  const isAm = ui === 'am';
  const lines: string[] = [
    isAm ? 'ዜና ብሪፍ — የግብይት ሪፖርት (Chapa v2)' : 'Zena Brief — Transaction Report (Chapa v2)',
    '----------------------------------------',
  ];

  if (receipt.testMode) {
    lines.push(
      isAm
        ? 'ሁነታ: የሙከራ ሁኔታ (0 እውነተኛ ብር ተቀንሷል)'
        : 'Mode: TEST MODE (0 real ETB charged)',
    );
  } else {
    lines.push(isAm ? 'ሁነታ: ቀጥታ ክፍያ' : 'Mode: LIVE PAYMENT');
  }

  lines.push(
    `${isAm ? 'እቅድ' : 'Plan'}: ${getReceiptPlanLabel(receipt.planTier, ui)}`,
    `${isAm ? 'መጠን' : 'Amount'}: ${formatReceiptAmount(receipt.amount, receipt.currency)}`,
  );

  if (receipt.serviceFee > 0) {
    lines.push(`${isAm ? 'የአገልግሎት ክፍያ' : 'Service fee'}: ${formatReceiptAmount(receipt.serviceFee, receipt.currency)}`);
  }

  lines.push(
    `${isAm ? 'ሁኔታ' : 'Status'}: ${receipt.paid ? (isAm ? 'ተረጋግጧል (PAID)' : 'VERIFIED (PAID)') : receipt.status}`,
    `${isAm ? 'የቻፓ ማጣቀሻ' : 'Payment Ref'}: ${receipt.paymentReference}`,
    `${isAm ? 'የነጋዴ ማጣቀሻ' : 'Merchant Ref'}: ${receipt.merchantReference}`,
  );

  if (receipt.paymentMethod) {
    lines.push(`${isAm ? 'የክፍያ ዘዴ' : 'Method'}: ${receipt.paymentMethod}`);
  }
  if (receipt.payerLabel) {
    lines.push(`${isAm ? 'ደንበኛ' : 'Account'}: ${receipt.payerLabel}`);
  }
  if (receipt.payerContactMasked) {
    lines.push(`${isAm ? 'እውቂያ' : 'Contact'}: ${receipt.payerContactMasked}`);
  }

  lines.push(
    `${isAm ? 'የተረጋገጠበት ጊዜ' : 'Verified at'}: ${formatReceiptTimestamp(receipt.verifiedAt)}`,
    '----------------------------------------',
    isAm
      ? 'ማጣቀሻውን ወይም ስክሪንሾትን ወደ @ZenaBriefBot ይላኩ።'
      : 'Need manual or B2B review? Send this ref or screenshot to @ZenaBriefBot',
  );

  return lines.join('\n');
}

export function buildTelegramReceiptLink(receipt: TransactionReceipt): string {
  const safeRef = sanitizeReceiptRef(receipt.merchantReference).slice(0, BOT_START_REF_MAX);
  return `https://t.me/ZenaBriefBot?start=receipt_${safeRef}`;
}

export function buildTelegramShareReceiptUrl(receipt: TransactionReceipt, ui: Lang = 'en'): string {
  // Never include payerContactMasked or email/phone inside a share URL.
  const modeTag = receipt.testMode ? ' [TEST MODE · 0 real ETB]' : '';
  const summary =
    ui === 'am'
      ? `ዜና ብሪፍ የግብይት ሪፖርት${modeTag} — ${getReceiptPlanLabel(receipt.planTier, ui)}, ${formatReceiptAmount(receipt.amount, receipt.currency)}, Ref: ${receipt.merchantReference}, Status: ${receipt.status}`
      : `Zena Brief Transaction Report${modeTag} — ${getReceiptPlanLabel(receipt.planTier, ui)}, ${formatReceiptAmount(receipt.amount, receipt.currency)}, Ref: ${receipt.merchantReference}, Status: ${receipt.status}`;
  return `https://t.me/share/url?url=${encodeURIComponent(buildTelegramReceiptLink(receipt))}&text=${encodeURIComponent(summary)}`;
}

/**
 * Generates a self-contained, zero-script, XSS-safe printable HTML receipt
 * that works offline, inside mobile browsers, and as "Save as PDF".
 */
export function buildPrintableReceiptHtml(receipt: TransactionReceipt, ui: Lang = 'en'): string {
  const isAm = ui === 'am';
  const title = isAm ? 'ዜና ብሪፍ — የግብይት ሪፖርት' : 'Zena Brief — Transaction Report';
  const modeBanner = receipt.testMode
    ? isAm
      ? 'የሙከራ ሁኔታ (Chapa v2 Sandbox) — ምንም እውነተኛ ገንዘብ አልተቀነሰም።'
      : 'TEST MODE (Chapa v2 Sandbox) — No real money was charged.'
    : '';
  const rows: Array<[string, string]> = [
    [isAm ? 'እቅድ' : 'Plan', getReceiptPlanLabel(receipt.planTier, ui)],
    [isAm ? 'መጠን' : 'Amount', formatReceiptAmount(receipt.amount, receipt.currency)],
    ...(receipt.serviceFee > 0
      ? [[isAm ? 'የአገልግሎት ክፍያ' : 'Service fee', formatReceiptAmount(receipt.serviceFee, receipt.currency)] as [string, string]]
      : []),
    [isAm ? 'ሁኔታ' : 'Status', receipt.paid ? (isAm ? 'ተረጋግጧል (PAID)' : 'VERIFIED (PAID)') : receipt.status],
    [isAm ? 'የቻፓ ማጣቀሻ' : 'Chapa Payment Ref', receipt.paymentReference],
    [isAm ? 'የነጋዴ ማጣቀሻ' : 'Merchant Ref', receipt.merchantReference],
    ...(receipt.paymentMethod ? [[isAm ? 'የክፍያ ዘዴ' : 'Payment method', receipt.paymentMethod] as [string, string]] : []),
    ...(receipt.payerLabel ? [[isAm ? 'ደንበኛ' : 'Account', receipt.payerLabel] as [string, string]] : []),
    ...(receipt.payerContactMasked ? [[isAm ? 'እውቂያ' : 'Contact', receipt.payerContactMasked] as [string, string]] : []),
    [isAm ? 'የተረጋገጠበት ጊዜ' : 'Verified at', formatReceiptTimestamp(receipt.verifiedAt)],
  ];

  const rowsHtml = rows
    .map(
      ([k, v]) =>
        `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`,
    )
    .join('\n      ');

  return `<!doctype html>
<html lang="${escapeHtml(ui)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(title)} · ${escapeHtml(receipt.merchantReference)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f7f5f0;color:#141413}
  .card{max-width:540px;margin:0 auto;background:#fff;border:1px solid #e5e2dc;border-radius:16px;padding:28px}
  .brand{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ebe8e1;padding-bottom:16px;margin-bottom:18px}
  .brand h1{font-size:20px;margin:0;letter-spacing:-.4px}
  .badge{font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:#e8f7ee;color:#11643c}
  .badge.warn{background:#fef3c7;color:#92400e}
  .test{margin:0 0 18px;padding:10px 12px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:12.5px;font-weight:600}
  .amount{font-size:30px;font-weight:800;letter-spacing:-.8px;margin:0 0 4px}
  .sub{font-size:12.5px;color:#625f58;margin:0 0 20px}
  table{width:100%;border-collapse:collapse;font-size:13.5px}
  th,td{padding:10px 0;border-bottom:1px solid #efece6;text-align:left;vertical-align:top}
  th{color:#625f58;font-weight:600;width:42%}
  td{color:#141413;font-weight:600;word-break:break-all;text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
  .foot{margin-top:20px;font-size:12px;color:#625f58;line-height:1.5}
  @media print{body{background:#fff;padding:0}.card{border:none;max-width:none;padding:16px}}
</style>
</head>
<body>
  <article class="card">
    <div class="brand">
      <h1>Zena Brief</h1>
      <span class="badge${receipt.testMode ? ' warn' : ''}">${escapeHtml(receipt.paid ? (receipt.testMode ? 'VERIFIED · TEST' : 'VERIFIED') : receipt.status)}</span>
    </div>
    ${modeBanner ? `<p class="test">${escapeHtml(modeBanner)}</p>` : ''}
    <p class="amount">${escapeHtml(formatReceiptAmount(receipt.amount, receipt.currency))}</p>
    <p class="sub">${escapeHtml(getReceiptPlanLabel(receipt.planTier, ui))} · Chapa v2</p>
    <table>
      ${rowsHtml}
    </table>
    <p class="foot">
      ${escapeHtml(
        isAm
          ? 'ይህ ሪፖርት በZena Brief ሰርቨር በኩል ከChapa v2 ተረጋግጧል። ለB2B ወይም ለተጨማሪ ማረጋገጫ ማጣቀሻውን ወይም ስክሪንሾትን ወደ @ZenaBriefBot ይላኩ።'
          : 'Verified server-side via Chapa v2. For manual or B2B confirmation, send this transaction report or screenshot to @ZenaBriefBot.',
      )}
    </p>
  </article>
</body>
</html>`;
}

export function saveLastReceipt(receipt: TransactionReceipt): void {
  if (typeof window === 'undefined' || !isValidReceipt(receipt)) return;
  try {
    window.localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(receipt));
  } catch {
    // Ignore restricted WebView storage errors.
  }
}

export function loadLastReceipt(): TransactionReceipt | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RECEIPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidReceipt(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearLastReceipt(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECEIPT_STORAGE_KEY);
  } catch {
    // Non-fatal.
  }
}
