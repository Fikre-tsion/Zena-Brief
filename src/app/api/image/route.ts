import { NextRequest, NextResponse } from 'next/server';
import { isAllowedImageUrl } from '@/lib/image-policy';

export const runtime = 'nodejs';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB safety cap
const FETCH_TIMEOUT_MS = 10000;
const MAX_REDIRECTS = 2;

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

async function fetchAllowlistedImage(startUrl: string): Promise<Response | null> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safeUrl = isAllowedImageUrl(currentUrl);
    if (!safeUrl) return null;

    const res = await fetch(safeUrl, {
      redirect: 'manual',
      headers: {
        'User-Agent': 'ZenaBrief/1.0 (+https://zena-brief.vercel.app)',
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return null;
      try {
        currentUrl = new URL(loc, safeUrl).toString();
      } catch {
        return null;
      }
      continue;
    }

    return res;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url') ?? '';
  const allowedUrl = isAllowedImageUrl(rawUrl);
  if (!allowedUrl) {
    return NextResponse.json({ error: 'Image URL not allowed' }, { status: 400 });
  }

  try {
    let upstream: Response | null = null;
    try {
      upstream = await fetchAllowlistedImage(allowedUrl);
    } catch {
      // Single quick retry on transient CDN timeout / socket reset.
      upstream = await fetchAllowlistedImage(allowedUrl);
    }
    if (!upstream || !upstream.ok) {
      return new NextResponse(null, { status: 404 });
    }

    const contentType = (upstream.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      return new NextResponse(null, { status: 415 });
    }

    const declaredLen = Number.parseInt(upstream.headers.get('content-length') ?? '', 10);
    if (Number.isFinite(declaredLen) && declaredLen > MAX_BYTES) {
      return new NextResponse(null, { status: 413 });
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) {
      return new NextResponse(null, { status: buffer.byteLength === 0 ? 404 : 413 });
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.byteLength),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
