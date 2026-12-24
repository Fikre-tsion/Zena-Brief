import { NextResponse, type NextRequest } from 'next/server';
import { SECTORS, type Sector } from '@/lib/sources';
import { getPrefs, savePrefs } from '@/lib/store';

// PRODUCTION HARDENING: userId is currently trusted as sent, so anyone who knows an ID
// can read or change that user's sectors. Before launch, have the client send
// Telegram.WebApp.initData, verify its HMAC-SHA256 signature with the bot token
// (secret = HMAC_SHA256("WebAppData", botToken)), check auth_date, and take the
// user ID from the verified data only.
const validId = (v: unknown): v is string => typeof v === 'string' && /^\d{1,20}$/.test(v);
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get('userId');
  if (!validId(userId)) return bad('Invalid userId');
  return NextResponse.json({ sectors: await getPrefs(userId) });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { userId?: unknown; sectors?: unknown } | null;
  const userId = body?.userId;
  const sectors = body?.sectors;
  if (!validId(userId) || !Array.isArray(sectors)) return bad('Expected userId and sectors');
  const clean = SECTORS.filter((s: Sector) => sectors.includes(s));
  await savePrefs(userId, clean);
  return NextResponse.json({ sectors: clean });
}
