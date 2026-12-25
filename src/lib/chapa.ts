import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export type ChapaPlanTier = 'pro' | 'enterprise';

export const CHAPA_API_BASE = 'https://api.chapa.global/v2';
export const CHAPA_CURRENCY = 'ETB';
export const CHAPA_TX_REF_RE = /^[A-Za-z0-9_-]{8,80}$/;

export const PLAN_AMOUNTS_ETB: Record<ChapaPlanTier, number> = {
  pro: 200,
  enterprise: 10000,
};

export const PLAN_DESCRIPTIONS: Record<ChapaPlanTier, string> = {
  pro: 'Zena Brief Pro monthly subscription',
  enterprise: 'Zena Brief Enterprise monthly subscription',
};

const ALLOWED_CHECKOUT_HOSTS = new Set(['checkout.chapa.global', 'checkout.chapa.co']);
const PAID_STATUSES = new Set(['SUCCESS', 'SUCCEEDED', 'PAID', 'COMPLETED']);

export interface ChapaInitInput {
  planTier: ChapaPlanTier;
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  returnUrl: string;
  merchantReference: string;
}

export interface ChapaInitResult {
  checkoutUrl: string;
  paymentReference: string;
  merchantReference: string;
  amount: number;
  currency: 'ETB';
  testMode: boolean;
  createdAt?: string;
  expiresAt?: string;
}

export interface ChapaVerifyResult {
  paymentReference: string;
  merchantReference: string | null;
  status: string;
  paid: boolean;
  amount: number;
  currency: string;
  paymentMethod: string | null;
  serviceFee: number;
  testMode: boolean;
}

export function getChapaSecretKey(): string {
  return process.env.CHAPA_SECRET_KEY?.trim() || process.env.CHAPA_TEST_PRIV?.trim() || '';
}

export function hasChapaKey(): boolean {
  return getChapaSecretKey().length > 0;
}

export function isChapaTestMode(): boolean {
  const key = getChapaSecretKey();
  return key.startsWith('CHAPA_TEST_') || key.startsWith('CHASECK_TEST-');
}

export function isValidChapaPlanTier(raw: unknown): raw is ChapaPlanTier {
  return raw === 'pro' || raw === 'enterprise';
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim()) && raw.trim().length <= 160;
}

export function sanitizeEmail(raw: unknown, userId?: string): string {
  if (typeof raw === 'string' && isValidEmail(raw)) {
    return raw.trim().toLowerCase();
  }
  const safeId = (userId || 'reader').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'reader';
  return `reader.${safeId}@zenabrief.et`;
}

export function sanitizePhone(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/[^\d+]/g, '').trim();
  if (/^(?:\+?251|0)[79]\d{8}$/.test(cleaned)) {
    return cleaned.slice(0, 15);
  }
  return undefined;
}

/** Chapa v2 caps merchant_reference at 20 characters. */
export function generateMerchantRef(planTier: ChapaPlanTier): string {
  const prefix = planTier === 'enterprise' ? 'ZBE' : 'ZBP';
  const ts = Date.now().toString(36).toUpperCase().slice(-8);
  const rand = randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
  return `${prefix}${ts}${rand}`.slice(0, 20);
}

/**
 * Validates that checkout_url is an HTTPS URL on Chapa's official hosted checkout domain
 * and extracts its final path segment as Chapa's internal paymentReference.
 */
export function extractChapaPaymentRef(checkoutUrl: string): string | null {
  if (!checkoutUrl || typeof checkoutUrl !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(checkoutUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (!ALLOWED_CHECKOUT_HOSTS.has(parsed.hostname.toLowerCase())) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  const last = segments[segments.length - 1];
  if (!last || !CHAPA_TX_REF_RE.test(last)) return null;
  return last;
}

export function isPaidStatus(status: unknown): boolean {
  if (typeof status !== 'string') return false;
  return PAID_STATUSES.has(status.trim().toUpperCase());
}

/**
 * Constant-time HMAC-SHA256 verification for Chapa webhook signatures
 * (`x-chapa-signature` or `chapa-signature` header computed over raw body).
 */
export function verifyChapaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!rawBody || !signatureHeader || !secret) return false;
  const receivedHex = signatureHeader.trim();
  if (!/^[0-9a-f]{64}$/i.test(receivedHex)) return false;

  const expectedDigest = createHmac('sha256', secret).update(rawBody, 'utf8').digest();
  const receivedDigest = Buffer.from(receivedHex, 'hex');
  if (expectedDigest.length !== receivedDigest.length) return false;
  return timingSafeEqual(expectedDigest, receivedDigest);
}

function redactError(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Unknown error';
  const key = getChapaSecretKey();
  return key ? msg.split(key).join('[REDACTED]') : msg;
}

export async function initChapaHostedPayment(input: ChapaInitInput): Promise<ChapaInitResult> {
  const secretKey = getChapaSecretKey();
  if (!secretKey) {
    throw new Error('CHAPA_SECRET_KEY is not configured.');
  }

  const amount = PLAN_AMOUNTS_ETB[input.planTier];
  const customer: Record<string, string> = {
    email: input.email,
    first_name: (input.firstName?.trim() || 'Zena').slice(0, 48),
    last_name: (input.lastName?.trim() || 'Reader').slice(0, 48),
  };
  if (input.phone) customer.phone_number = input.phone;

  const payload = {
    amount,
    currency: CHAPA_CURRENCY,
    merchant_reference: input.merchantReference.slice(0, 20),
    customer,
    return_url: input.returnUrl,
    description: PLAN_DESCRIPTIONS[input.planTier],
  };

  let res: Response;
  try {
    res = await fetch(`${CHAPA_API_BASE}/payments/hosted`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `zb-${input.merchantReference.slice(0, 20)}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });
  } catch (err) {
    throw new Error(`Chapa network error: ${redactError(err)}`);
  }

  const json = (await res.json().catch(() => null)) as {
    status?: string;
    message?: string;
    data?: {
      checkout_url?: string;
      created_at?: string;
      expires_at?: string;
    } | null;
  } | null;

  if (!res.ok || json?.status !== 'success' || !json.data?.checkout_url) {
    const reason = typeof json?.message === 'string' ? json.message.slice(0, 160) : `HTTP ${res.status}`;
    throw new Error(`Chapa init failed: ${redactError(new Error(reason))}`);
  }

  const checkoutUrl = json.data.checkout_url.trim();
  const paymentReference = extractChapaPaymentRef(checkoutUrl);
  if (!paymentReference) {
    throw new Error('Chapa returned an invalid or untrusted checkout URL.');
  }

  return {
    checkoutUrl,
    paymentReference,
    merchantReference: input.merchantReference.slice(0, 20),
    amount,
    currency: CHAPA_CURRENCY,
    testMode: isChapaTestMode(),
    ...(json.data.created_at ? { createdAt: json.data.created_at } : {}),
    ...(json.data.expires_at ? { expiresAt: json.data.expires_at } : {}),
  };
}

export async function verifyChapaPayment(paymentReference: string): Promise<ChapaVerifyResult> {
  const secretKey = getChapaSecretKey();
  if (!secretKey) {
    throw new Error('CHAPA_SECRET_KEY is not configured.');
  }
  const cleanRef = paymentReference.trim();
  if (!CHAPA_TX_REF_RE.test(cleanRef)) {
    throw new Error('Invalid Chapa payment reference.');
  }

  let res: Response;
  try {
    res = await fetch(`${CHAPA_API_BASE}/payments/${encodeURIComponent(cleanRef)}/verify`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new Error(`Chapa verify network error: ${redactError(err)}`);
  }

  const json = (await res.json().catch(() => null)) as {
    status?: string;
    message?: string;
    data?: {
      merchant_reference?: string | null;
      amount?: number | string;
      currency?: string;
      status?: string;
      payment_method?: string | null;
      service_fee?: number | string;
    } | null;
  } | null;

  if (!res.ok || json?.status !== 'success' || !json.data) {
    const reason = typeof json?.message === 'string' ? json.message.slice(0, 160) : `HTTP ${res.status}`;
    throw new Error(`Chapa verify failed: ${redactError(new Error(reason))}`);
  }

  const d = json.data;
  const status = typeof d.status === 'string' ? d.status.trim().toUpperCase() : 'UNKNOWN';
  const amount = Number(d.amount ?? 0);
  const currency = typeof d.currency === 'string' ? d.currency.trim().toUpperCase() : '';
  const serviceFee = Number(d.service_fee ?? 0);

  return {
    paymentReference: cleanRef,
    merchantReference: typeof d.merchant_reference === 'string' ? d.merchant_reference : null,
    status,
    paid: isPaidStatus(status),
    amount: Number.isFinite(amount) ? amount : 0,
    currency,
    paymentMethod:
      typeof d.payment_method === 'string' && d.payment_method.trim()
        ? d.payment_method.trim()
        : null,
    serviceFee: Number.isFinite(serviceFee) ? serviceFee : 0,
    testMode: isChapaTestMode(),
  };
}
