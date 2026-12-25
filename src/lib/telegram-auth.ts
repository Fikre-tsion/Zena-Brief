import { createHmac, timingSafeEqual } from 'node:crypto';

export interface TelegramInitDataUser {
  id: number;
  first_name?: string;
  username?: string;
}

export interface TelegramInitDataVerification {
  ok: boolean;
  user?: TelegramInitDataUser;
  reason?: string;
}

const DEFAULT_MAX_AGE_SECONDS = 86_400;
const MAX_FUTURE_SKEW_SECONDS = 300;
const HEX_SHA256_RE = /^[0-9a-f]{64}$/i;
const DIGITS_ONLY_RE = /^\d+$/;

/**
 * Server-side Telegram WebApp `initData` HMAC-SHA256 verifier per official spec:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * Ready for production billing (Telebirr/Chapa) while keeping public read-only
 * browsing login-free when TELEGRAM_BOT_TOKEN is not configured.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds: number = DEFAULT_MAX_AGE_SECONDS,
): TelegramInitDataVerification {
  if (!initData || typeof initData !== 'string') {
    return { ok: false, reason: 'missing_init_data' };
  }
  if (!botToken || typeof botToken !== 'string') {
    return { ok: false, reason: 'missing_bot_token' };
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { ok: false, reason: 'malformed_init_data' };
  }

  const hashes = params.getAll('hash');
  if (hashes.length !== 1) {
    return { ok: false, reason: 'missing_or_duplicate_hash' };
  }

  const receivedHash = hashes[0];
  if (!HEX_SHA256_RE.test(receivedHash)) {
    return { ok: false, reason: 'invalid_hash_format' };
  }

  const entries: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    entries.push([key, value]);
  }
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const dataCheckString = entries.map(([key, value]) => `${key}=${value}`).join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedDigest = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const receivedDigest = Buffer.from(receivedHash, 'hex');

  if (
    expectedDigest.length !== receivedDigest.length ||
    !timingSafeEqual(expectedDigest, receivedDigest)
  ) {
    return { ok: false, reason: 'signature_mismatch' };
  }

  if (maxAgeSeconds > 0) {
    const authDateRaw = params.get('auth_date');
    if (!authDateRaw || !DIGITS_ONLY_RE.test(authDateRaw)) {
      return { ok: false, reason: 'missing_auth_date' };
    }
    const authDate = Number.parseInt(authDateRaw, 10);
    if (!Number.isSafeInteger(authDate)) {
      return { ok: false, reason: 'invalid_auth_date' };
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    const ageSeconds = nowSeconds - authDate;
    if (ageSeconds > maxAgeSeconds) {
      return { ok: false, reason: 'expired' };
    }
    if (ageSeconds < -MAX_FUTURE_SKEW_SECONDS) {
      return { ok: false, reason: 'future_auth_date' };
    }
  }

  const rawUser = params.get('user');
  if (!rawUser) {
    return { ok: true };
  }

  try {
    const parsed = JSON.parse(rawUser) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.id !== 'number' ||
      !Number.isSafeInteger(parsed.id) ||
      parsed.id <= 0
    ) {
      return { ok: false, reason: 'invalid_user_payload' };
    }

    const user: TelegramInitDataUser = { id: parsed.id };
    if (typeof parsed.first_name === 'string') user.first_name = parsed.first_name;
    if (typeof parsed.username === 'string') user.username = parsed.username;
    return { ok: true, user };
  } catch {
    return { ok: false, reason: 'invalid_user_json' };
  }
}
