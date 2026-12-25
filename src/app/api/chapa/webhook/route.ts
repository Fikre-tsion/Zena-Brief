import { NextRequest, NextResponse } from 'next/server';
import {
  CHAPA_CURRENCY,
  CHAPA_TX_REF_RE,
  PLAN_AMOUNTS_ETB,
  getChapaSecretKey,
  verifyChapaPayment,
  verifyChapaWebhookSignature,
} from '@/lib/chapa';
import { getChapaPayment, saveChapaPayment } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

export async function POST(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CHAPA_WEBHOOK_SECRET?.trim() || getChapaSecretKey();
  if (!secret) {
    return NextResponse.json({ error: 'Webhook not configured.' }, { status: 503 });
  }

  const rawBody = await req.text();
  const sig =
    req.headers.get('x-chapa-signature') ||
    req.headers.get('chapa-signature') ||
    '';

  if (!verifyChapaWebhookSignature(rawBody, sig, secret)) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const obj = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const data = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : obj;
  const candidateRef =
    (typeof data.reference === 'string' && data.reference) ||
    (typeof data.chapa_reference === 'string' && data.chapa_reference) ||
    (typeof data.payment_reference === 'string' && data.payment_reference) ||
    (typeof data.tx_ref === 'string' && data.tx_ref) ||
    '';

  const cleanRef = candidateRef.trim();
  if (!CHAPA_TX_REF_RE.test(cleanRef)) {
    return NextResponse.json({ ok: true, ignored: 'no_reference' });
  }

  try {
    // Double-verify directly with Chapa API v2 per official webhook security docs.
    const verified = await verifyChapaPayment(cleanRef);
    const stored = await getChapaPayment(cleanRef);
    const expectedAmount = stored?.amount ?? PLAN_AMOUNTS_ETB[stored?.planTier ?? 'pro'];
    const paid = verified.paid && verified.currency === CHAPA_CURRENCY && verified.amount >= expectedAmount;
    const nowIso = new Date().toISOString();

    if (stored) {
      await saveChapaPayment({
        ...stored,
        status: paid ? 'PAID' : verified.status,
        ...(verified.paymentMethod ? { paymentMethod: verified.paymentMethod } : {}),
        ...(paid ? { verifiedAt: stored.verifiedAt ?? nowIso } : {}),
        updatedAt: nowIso,
      });
    }

    return NextResponse.json({ ok: true, paid, status: paid ? 'PAID' : verified.status });
  } catch (err) {
    console.warn('Chapa webhook double-verify failed:', err instanceof Error ? err.message : 'Unknown error');
    return NextResponse.json({ error: 'Verification failed.' }, { status: 502 });
  }
}
