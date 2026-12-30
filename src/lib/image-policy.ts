const ALLOWED_EXACT_HOSTS = new Set([
  'shegastrpool.blob.core.windows.net',
  'shega.co',
  'www.shega.co',
  'capitalethiopia.com',
  'www.capitalethiopia.com',
  'addisfortune.news',
  'www.addisfortune.news',
  'addisstandard.com',
  'www.addisstandard.com',
  'thereporterethiopia.com',
  'www.thereporterethiopia.com',
  'nbe.gov.et',
  'www.nbe.gov.et',
  'ecma.gov.et',
  'www.ecma.gov.et',
  'esx.et',
  'www.esx.et',
  'ena.et',
  'www.ena.et',
  'fanabc.com',
  'www.fanabc.com',
  'ebc.et',
  'www.ebc.et',
  // Verified extended & tech/AI RSS media hosts (probed 2026-12-28)
  'birrmetrics.com',
  'www.birrmetrics.com',
  'newbusinessethiopia.com',
  'www.newbusinessethiopia.com',
  'amharic.borkena.com',
  'borkena.com',
  'wazemaradio.com',
  'www.wazemaradio.com',
  'fanamc.com',
  'www.fanamc.com',
  'furtherafrica.com',
  'www.furtherafrica.com',
  'howwemadeitinafrica.com',
  'www.howwemadeitinafrica.com',
  'techcabal.com',
  'www.techcabal.com',
  'disruptafrica.com',
  'www.disruptafrica.com',
  'weetracker.com',
  'www.weetracker.com',
  'techinafrica.com',
  'www.techinafrica.com',
  'media-techinafrica.fra1.digitaloceanspaces.com',
  'thecondia.com',
  'www.thecondia.com',
  'restofworld.org',
  'fastly.restofworld.org',
  'techcrunch.com',
  'www.techcrunch.com',
  'images.euronews.com',
  'deepmind.google',
  'lh3.googleusercontent.com',
  'openai.com',
  'images.ctfassets.net',
  'cdn.arstechnica.net',
  'huggingface.co',
  'i0.wp.com',
  'substack-post-media.s3.amazonaws.com',
]);

// Path-scoped publisher/CDN hosts that also serve unrelated UGC outside these prefixes.
const SCOPED_HOST_PREFIXES: Readonly<Record<string, readonly string[]>> = {
  'huggingface.co': ['/blog/'],
  'i0.wp.com': ['/furtherafrica.com/', '/disruptafrica.com/'],
  'substack-post-media.s3.amazonaws.com': ['/public/images/'],
  'images.ctfassets.net': ['/kftzwdyauwt9/'],
};

const SKIP_IMAGE_RE =
  /(?:pixel|tracker|beacon|spacer|1x1|blank\.gif|avatar|emoji|sticker|gravatar|s\.w\.org\/images\/core\/emoji)/i;

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Reject IPv4 / IPv6 literals outright.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.startsWith('[')) {
    return false;
  }
  if (ALLOWED_EXACT_HOSTS.has(host)) return true;
  if (host.endsWith('.telesco.pe') && /^cdn\d*\.telesco\.pe$/.test(host)) return true;
  if (host.endsWith('.telegram.org') && /^cdn\d*\.telegram\.org$/.test(host)) return true;
  return false;
}

function isTelegramFileCdn(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const isCdnHost =
    (host.endsWith('.telesco.pe') && /^cdn\d*\.telesco\.pe$/.test(host)) ||
    (host.endsWith('.telegram.org') && /^cdn\d*\.telegram\.org$/.test(host));
  return isCdnHost && parsed.pathname.startsWith('/file/');
}

/**
 * Validates that an article image URL is HTTPS, non-tracking, and belongs strictly
 * to our verified Ethiopian news publisher or Telegram CDN allowlist.
 */
export function isAllowedImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1200) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port !== '' && parsed.port !== '443') return null;
  if (!isAllowedHost(parsed.hostname)) return null;
  const normalizedHost = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const scopedPrefixes = SCOPED_HOST_PREFIXES[normalizedHost];
  if (scopedPrefixes) {
    // Block percent-encoded path traversal / slash smuggling before and after decoding (M-2).
    const rawPath = parsed.pathname;
    if (/(?:%2e|%2f|%5c|\\|\.\.)/i.test(rawPath)) {
      return null;
    }
    let decodedPath = rawPath;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      return null;
    }
    if (/(?:\\|\.\.|%2e|%2f|%5c)/i.test(decodedPath)) {
      return null;
    }
    const matchesRaw = scopedPrefixes.some((prefix) => rawPath.startsWith(prefix));
    const matchesDecoded = scopedPrefixes.some((prefix) => decodedPath.startsWith(prefix));
    if (!matchesRaw || !matchesDecoded) {
      return null;
    }
  }
  // Signed Telegram CDN /file/<base64> tokens can randomly contain substrings like "1X1".
  if (!isTelegramFileCdn(parsed) && SKIP_IMAGE_RE.test(trimmed)) return null;

  return parsed.toString();
}

export function buildImageProxyUrl(raw: unknown): string | null {
  const safe = isAllowedImageUrl(raw);
  if (!safe) return null;
  return `/api/image?url=${encodeURIComponent(safe)}`;
}
