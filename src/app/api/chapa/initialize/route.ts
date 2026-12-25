import { NextRequest, NextResponse } from 'next/server';
import {
  generateMerchantRef,
  hasChapaKey,
  initChapaHostedPayment,
  isValidChapaPlanTier,
  sanitizeEmail,
  sanitizePhone,
} from '@/lib/chapa';
import { checkRateLimit, saveChapaPayment } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_S = 60;
const DEFAULT_ORIGIN = 'https://zena-brief.vercel.app';

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

function resolveSafeReturnOrigin(req: NextRequest): string {
  const host = req.headers.get('host')?.trim() || '';
  if (/^localhost(:\d+)?$/i.test(host) || /^127\.0\.0\.1(:\d+)?$/i.test(host)) {
    return `http://${host}`;
  }
  if (/\.vercel\.app$/i.test(host)) {
    return `https://${host}`;
  }
  return DEFAULT_ORIGIN;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`chapa-init:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_S);
  const baseHeaders: Record<string, string> = {
    'Cache-Control': 'no-store',
    'X-RateLimit-Remaining': String(rl.remaining),
  };

  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many checkout attempts. Please wait a moment.' },
      {
        status: 429,
        headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSeconds) },
      },
    );
  }

  if (!hasChapaKey()) {
    return NextResponse.json(
      { error: 'Chapa checkout is not configured on this server yet.' },
      { status: 503, headers: baseHeaders },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400, headers: baseHeaders });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400, headers: baseHeaders });
  }

  const obj = body as Record<string, unknown>;
  if (!isValidChapaPlanTier(obj.planTier)) {
    return NextResponse.json(
      { error: 'planTier must be "pro" or "enterprise".' },
      { status: 400, headers: baseHeaders },
    );
  }

  const planTier = obj.planTier;
  const userId =
    typeof obj.userId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(obj.userId)
      ? obj.userId
      : undefined;
  const email = sanitizeEmail(obj.email, userId);
  const phone = sanitizePhone(obj.phone);
  const firstName =
    typeof obj.firstName === 'string' && obj.firstName.trim()
      ? obj.firstName.trim().slice(0, 48)
      : 'Zena';
  const lastName =
    typeof obj.lastName === 'string' && obj.lastName.trim()
      ? obj.lastName.trim().slice(0, 48)
      : 'Reader';

  const merchantReference = generateMerchantRef(planTier);
  const origin = resolveSafeReturnOrigin(req);
  const returnUrl = `${origin}/?chapa_return=1&plan=${planTier}&tx=${encodeURIComponent(merchantReference)}`;

  try {
    const init = await initChapaHostedPayment({
      planTier,
      email,
      firstName,
      lastName,
      ...(phone ? { phone } : {}),
      returnUrl,
      merchantReference,
    });

    const nowIso = new Date().toISOString();
    await saveChapaPayment({
      paymentReference: init.paymentReference,
      merchantReference: init.merchantReference,
      planTier,
      amount: init.amount,
      currency: init.currency,
      status: 'PENDING',
      ...(userId ? { userId } : {}),
      testMode: init.testMode,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return NextResponse.json(
      {
        ok: true,
        checkoutUrl: init.checkoutUrl,
        paymentReference: init.paymentReference,
        merchantReference: init.merchantReference,
        planTier,
        amount: init.amount,
        currency: init.currency,
        testMode: init.testMode,
        ...(init.expiresAt ? { expiresAt: init.expiresAt } : {}),
      },
      { headers: baseHeaders },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start Chapa checkout.';
    console.warn('Chapa initialize failed:', message);
    return NextResponse.json(
      { error: 'Could not initialize Chapa checkout. Please try again.' },
      { status: 502, headers: baseHeaders },
    );
  }
}
