import { NextRequest, NextResponse } from 'next/server';
import {
  CHAPA_CURRENCY,
  CHAPA_TX_REF_RE,
  PLAN_AMOUNTS_ETB,
  hasChapaKey,
  isPaidStatus,
  verifyChapaPayment,
} from '@/lib/chapa';
import { checkRateLimit, getChapaPayment, saveChapaPayment } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_S = 60;

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`chapa-verify:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_S);
  const baseHeaders: Record<string, string> = {
    'Cache-Control': 'no-store',
    'X-RateLimit-Remaining': String(rl.remaining),
  };

  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many verification checks. Please wait a moment.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSeconds) } },
    );
  }

  if (!hasChapaKey()) {
    return NextResponse.json(
      { error: 'Chapa verification is not configured on this server.' },
      { status: 503, headers: baseHeaders },
    );
  }

  const ref = req.nextUrl.searchParams.get('ref')?.trim() || '';
  if (!CHAPA_TX_REF_RE.test(ref)) {
    return NextResponse.json(
      { error: 'Invalid or missing payment reference.' },
      { status: 400, headers: baseHeaders },
    );
  }

  const stored = await getChapaPayment(ref);

  try {
    const result = await verifyChapaPayment(ref);
    const unmatched = !stored;
    const expectedTier = stored?.planTier ?? 'pro';
    const expectedAmount = stored?.amount ?? PLAN_AMOUNTS_ETB[expectedTier];
    const amountValid =
      !unmatched &&
      Number.isFinite(expectedAmount) &&
      expectedAmount > 0 &&
      result.currency === CHAPA_CURRENCY &&
      result.amount >= expectedAmount;
    const paid = result.paid && amountValid;

    const nowIso = new Date().toISOString();
    const alreadyPaid = stored ? isPaidStatus(stored.status) : false;
    // Monotonic transition guard: never downgrade a recorded PAID transaction to PENDING/FAILED.
    const nextStatus = alreadyPaid && !paid ? stored!.status : paid ? 'PAID' : result.status;
    if (stored) {
      await saveChapaPayment({
        ...stored,
        status: nextStatus,
        ...(result.paymentMethod ? { paymentMethod: result.paymentMethod } : {}),
        ...(paid ? { verifiedAt: stored.verifiedAt ?? nowIso } : {}),
        updatedAt: nowIso,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        paid,
        status: nextStatus,
        amountValid,
        ...(unmatched ? { unmatched: true } : {}),
        planTier: expectedTier,
        amount: result.amount,
        currency: result.currency,
        paymentReference: result.paymentReference,
        merchantReference: result.merchantReference ?? stored?.merchantReference ?? null,
        paymentMethod: result.paymentMethod,
        serviceFee: result.serviceFee,
        ...(paid ? { verifiedAt: stored?.verifiedAt ?? nowIso } : {}),
        testMode: result.testMode,
      },
      { headers: baseHeaders },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to verify payment.';
    console.warn('Chapa verify failed:', message);
    return NextResponse.json(
      { error: 'Could not verify payment with Chapa right now.' },
      { status: 502, headers: baseHeaders },
    );
  }
}
