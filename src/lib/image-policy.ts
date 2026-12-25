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
]);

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
  if (!isAllowedHost(parsed.hostname)) return null;
  // Signed Telegram CDN /file/<base64> tokens can randomly contain substrings like "1X1".
  if (!isTelegramFileCdn(parsed) && SKIP_IMAGE_RE.test(trimmed)) return null;

  return parsed.toString();
}

export function buildImageProxyUrl(raw: unknown): string | null {
  const safe = isAllowedImageUrl(raw);
  if (!safe) return null;
  return `/api/image?url=${encodeURIComponent(safe)}`;
}
