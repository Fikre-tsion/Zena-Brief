import { NextRequest, NextResponse } from 'next/server';
import {
  type FeedbackRating,
  ML_MODEL_VERSION,
  sanitizeFeatureVector,
  updateWeightsFromFeedback,
} from '@/lib/ml/retrieval';
import { checkRateLimit, getRerankerState, saveRerankerState } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_S = 60;
const VALID_RATINGS = new Set<FeedbackRating>(['helpful', 'needs_work', 'click']);

function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const hops = xff.split(',').map((h) => h.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1].slice(0, 64);
  }
  return 'unknown';
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const clientIp = getClientIp(req);
  const rl = await checkRateLimit(`askfb:${clientIp}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_S);
  const baseHeaders: Record<string, string> = {
    'Cache-Control': 'no-store',
    'X-RateLimit-Remaining': String(rl.remaining),
  };

  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many feedback events. Please slow down.' },
      {
        status: 429,
        headers: {
          ...baseHeaders,
          'Retry-After': String(rl.retryAfterSeconds),
        },
      },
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

  const obj = body as { rating?: unknown; featureVector?: unknown };
  const rating = obj.rating;
  if (typeof rating !== 'string' || !VALID_RATINGS.has(rating as FeedbackRating)) {
    return NextResponse.json(
      { error: 'rating must be "helpful", "needs_work", or "click".' },
      { status: 400, headers: baseHeaders },
    );
  }

  const features = sanitizeFeatureVector(obj.featureVector);
  if (!features) {
    return NextResponse.json(
      { error: 'featureVector must be an array of 7 finite numbers in [0, 1].' },
      { status: 400, headers: baseHeaders },
    );
  }

  const current = await getRerankerState();
  const updated = updateWeightsFromFeedback(current, features, rating as FeedbackRating);
  await saveRerankerState(updated);

  return NextResponse.json(
    {
      ok: true,
      updates: updated.updates,
      modelVersion: ML_MODEL_VERSION,
    },
    { headers: baseHeaders },
  );
}
