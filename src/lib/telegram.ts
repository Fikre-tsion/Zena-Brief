import type { Article } from './sources';

export const BOT_HANDLE = '@ZenaBriefBot';
export const BOT_APP_URL = 'https://t.me/ZenaBriefBot/app';

export type TelegramColorScheme = 'light' | 'dark';
export type HapticKind = 'select' | 'light' | 'medium' | 'success' | 'error';

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

export interface TelegramSafeAreaInset {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface TelegramBackButton {
  isVisible?: boolean;
  show: () => void;
  hide: () => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
}

export interface TelegramHapticFeedback {
  selectionChanged: () => void;
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
}

export interface TelegramCloudStorage {
  getItem: (key: string, cb: (error: Error | string | null, value?: string) => void) => void;
  setItem: (
    key: string,
    value: string,
    cb?: (error: Error | string | null, stored?: boolean) => void,
  ) => void;
}

export interface TelegramWebApp {
  platform?: string;
  version?: string;
  colorScheme?: TelegramColorScheme;
  themeParams?: TelegramThemeParams;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: TelegramSafeAreaInset;
  contentSafeAreaInset?: TelegramSafeAreaInset;
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramUser;
    start_param?: string;
    auth_date?: number;
    query_id?: string;
  };
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (eventType: string, eventHandler: () => void) => void;
  offEvent?: (eventType: string, eventHandler: () => void) => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink?: (url: string) => void;
  BackButton?: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
  CloudStorage?: TelegramCloudStorage;
}

export interface TelegramInitInfo {
  userId: string;
  firstName: string | null;
  photoUrl: string | null;
  isTelegram: boolean;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

const CHROME_HEX: Record<TelegramColorScheme, string> = {
  light: '#fbfaf7',
  dark: '#121210',
};

const TELEGRAM_HOSTS = new Set(['t.me', 'telegram.me', 'telegram.dog']);

export function getTelegram(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function isTelegramContext(tg: TelegramWebApp | null = getTelegram()): boolean {
  if (!tg) return false;
  if (tg.initData && tg.initData.length > 0) return true;
  if (tg.initDataUnsafe?.user?.id != null) return true;
  return Boolean(tg.platform && tg.platform !== 'unknown');
}

export function supportsTelegramVersion(tg: TelegramWebApp | null, minVersion: string): boolean {
  if (!tg) return false;
  try {
    if (typeof tg.isVersionAtLeast === 'function') {
      return Boolean(tg.isVersionAtLeast(minVersion));
    }
  } catch {
    // Fall through to manual semver comparison.
  }
  if (!tg.version) return false;
  const cur = tg.version.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const req = minVersion.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const len = Math.max(cur.length, req.length);
  for (let i = 0; i < len; i += 1) {
    const a = cur[i] ?? 0;
    const b = req[i] ?? 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return true;
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveColorScheme(): TelegramColorScheme {
  const tg = getTelegram();
  if (isTelegramContext(tg) && (tg?.colorScheme === 'dark' || tg?.colorScheme === 'light')) {
    return tg.colorScheme;
  }
  // Match Figma's warm paper light theme by default outside Telegram; users can toggle dark mode on Following.
  return 'light';
}

function syncSafeAreaVars(tg: TelegramWebApp): void {
  if (typeof document === 'undefined') return;
  try {
    const root = document.documentElement;
    const topInset =
      (Number.isFinite(tg.safeAreaInset?.top) ? tg.safeAreaInset!.top : 0) +
      (Number.isFinite(tg.contentSafeAreaInset?.top) ? tg.contentSafeAreaInset!.top : 0);
    const bottomInset =
      (Number.isFinite(tg.safeAreaInset?.bottom) ? tg.safeAreaInset!.bottom : 0) +
      (Number.isFinite(tg.contentSafeAreaInset?.bottom) ? tg.contentSafeAreaInset!.bottom : 0);
    if (topInset > 0) root.style.setProperty('--zb-safe-top', `${Math.round(topInset)}px`);
    if (bottomInset > 0) root.style.setProperty('--zb-safe-bottom', `${Math.round(bottomInset)}px`);
  } catch {
    // Non-fatal in restricted WebViews.
  }
}

function syncThemeParamVars(tg: TelegramWebApp): void {
  if (typeof document === 'undefined' || !isTelegramContext(tg) || !tg.themeParams) return;
  try {
    const root = document.documentElement;
    const map: Array<[string, string | undefined]> = [
      ['--tg-theme-bg-color', tg.themeParams.bg_color],
      ['--tg-theme-text-color', tg.themeParams.text_color],
      ['--tg-theme-hint-color', tg.themeParams.hint_color],
      ['--tg-theme-link-color', tg.themeParams.link_color],
      ['--tg-theme-button-color', tg.themeParams.button_color],
      ['--tg-theme-button-text-color', tg.themeParams.button_text_color],
      ['--tg-theme-secondary-bg-color', tg.themeParams.secondary_bg_color],
      ['--tg-theme-header-bg-color', tg.themeParams.header_bg_color],
      ['--tg-theme-accent-text-color', tg.themeParams.accent_text_color],
      ['--tg-theme-section-bg-color', tg.themeParams.section_bg_color],
      ['--tg-theme-section-header-text-color', tg.themeParams.section_header_text_color],
      ['--tg-theme-subtitle-text-color', tg.themeParams.subtitle_text_color],
      ['--tg-theme-destructive-text-color', tg.themeParams.destructive_text_color],
    ];
    for (const [cssVar, value] of map) {
      if (value && /^#[0-9a-f]{3,8}$/i.test(value)) {
        root.style.setProperty(cssVar, value);
      }
    }
  } catch {
    // Ignore restricted style mutations.
  }
}

export function applyTelegramChrome(scheme: TelegramColorScheme): void {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const prev = root.dataset.theme;
    const switching = Boolean(prev && prev !== scheme);
    if (switching) {
      root.dataset.themeSwitching = '1';
    }
    root.dataset.theme = scheme;
    root.style.colorScheme = scheme;
    if (switching) {
      void root.offsetHeight;
      const clear = () => {
        delete root.dataset.themeSwitching;
      };
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => window.requestAnimationFrame(clear));
      } else {
        setTimeout(clear, 32);
      }
    }
  }

  const tg = getTelegram();
  if (!tg || !isTelegramContext(tg)) return;

  syncThemeParamVars(tg);
  syncSafeAreaVars(tg);

  if (!supportsTelegramVersion(tg, '6.1')) return;
  const color = CHROME_HEX[scheme];
  const supportsHexHeader = supportsTelegramVersion(tg, '6.9');

  try {
    if (typeof tg.setHeaderColor === 'function') {
      tg.setHeaderColor(supportsHexHeader ? color : 'bg_color');
    }
  } catch {
    try {
      tg.setHeaderColor?.('bg_color');
    } catch {
      // Ignore unsupported client versions.
    }
  }

  try {
    if (typeof tg.setBackgroundColor === 'function') {
      tg.setBackgroundColor(color);
    }
  } catch {
    // Ignore unsupported client versions.
  }
}

export function subscribeThemeChange(cb: (scheme: TelegramColorScheme) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const tg = getTelegram();
  const handleTgTheme = () => {
    cb(resolveColorScheme());
  };

  let tgBound = false;
  if (tg && isTelegramContext(tg) && typeof tg.onEvent === 'function') {
    try {
      tg.onEvent('themeChanged', handleTgTheme);
      tgBound = true;
    } catch {
      tgBound = false;
    }
  }

  let mq: MediaQueryList | null = null;
  const handleMedia = () => {
    cb(resolveColorScheme());
  };

  if (typeof window.matchMedia === 'function') {
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', handleMedia);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(handleMedia);
      }
    } catch {
      mq = null;
    }
  }

  return () => {
    if (tgBound && tg && typeof tg.offEvent === 'function') {
      try {
        tg.offEvent('themeChanged', handleTgTheme);
      } catch {
        // Ignore teardown failures.
      }
    }
    if (mq) {
      try {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', handleMedia);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(handleMedia);
        }
      } catch {
        // Ignore teardown failures.
      }
    }
  };
}

/**
 * Validates that a Telegram user photo_url is HTTPS on an official Telegram host.
 */
export function sanitizeTelegramPhotoUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 't.me' ||
      host.endsWith('.t.me') ||
      host === 'telegram.org' ||
      host.endsWith('.telegram.org') ||
      host.endsWith('.telesco.pe') ||
      host.endsWith('.telegram-cdn.org')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function initTelegram(options?: { skipChrome?: boolean }): TelegramInitInfo {
  const tg = getTelegram();
  if (!tg) {
    return { userId: 'anon', firstName: null, photoUrl: null, isTelegram: false };
  }

  const inTelegram = isTelegramContext(tg);

  try {
    tg.ready();
  } catch {
    // Ignore when mocked or older WebView throws.
  }

  try {
    tg.expand();
  } catch {
    // Ignore expand failures.
  }

  // Guard carefully: only disable pull-to-collapse inside real Telegram clients on Bot API 7.7+.
  if (
    inTelegram &&
    supportsTelegramVersion(tg, '7.7') &&
    typeof tg.disableVerticalSwipes === 'function'
  ) {
    try {
      tg.disableVerticalSwipes();
    } catch {
      // Ignore if client rejects swipe lock.
    }
  }

  if (!options?.skipChrome) {
    applyTelegramChrome(resolveColorScheme());
  }

  const user = tg.initDataUnsafe?.user;
  const userId = user?.id != null ? String(user.id) : 'anon';
  const firstName = user?.first_name?.trim() || null;
  const photoUrl = sanitizeTelegramPhotoUrl(user?.photo_url);

  return { userId, firstName, photoUrl, isTelegram: inTelegram };
}

export function getTelegramInitData(): string {
  const tg = getTelegram();
  return tg?.initData && typeof tg.initData === 'string' ? tg.initData : '';
}

export function setBackButton(visible: boolean, onBack: () => void): () => void {
  const tg = getTelegram();
  if (!tg || !isTelegramContext(tg) || !tg.BackButton || !supportsTelegramVersion(tg, '6.1')) {
    return () => {};
  }

  const btn = tg.BackButton;

  if (!visible) {
    try {
      btn.hide();
    } catch {
      // Ignore unsupported call.
    }
    return () => {};
  }

  try {
    btn.onClick(onBack);
    btn.show();
  } catch {
    return () => {};
  }

  return () => {
    try {
      btn.offClick(onBack);
      btn.hide();
    } catch {
      // Ignore teardown failure.
    }
  };
}

export function triggerHaptic(kind: HapticKind): void {
  const tg = getTelegram();
  if (!tg || !isTelegramContext(tg) || !tg.HapticFeedback || !supportsTelegramVersion(tg, '6.1')) {
    return;
  }

  try {
    switch (kind) {
      case 'select':
        tg.HapticFeedback.selectionChanged();
        break;
      case 'light':
        tg.HapticFeedback.impactOccurred('light');
        break;
      case 'medium':
        tg.HapticFeedback.impactOccurred('medium');
        break;
      case 'success':
        tg.HapticFeedback.notificationOccurred('success');
        break;
      case 'error':
        tg.HapticFeedback.notificationOccurred('error');
        break;
    }
  } catch {
    // Ignore clients without haptic engines.
  }
}

export function openExternal(url: string): boolean {
  if (!isSafeHttpUrl(url)) return false;

  const parsed = new URL(url.trim());
  const href = parsed.href;
  const tg = getTelegram();

  if (tg && isTelegramContext(tg)) {
    const isTgHost = parsed.protocol === 'https:' && TELEGRAM_HOSTS.has(parsed.hostname.toLowerCase());
    if (isTgHost && typeof tg.openTelegramLink === 'function') {
      try {
        tg.openTelegramLink(href);
        return true;
      } catch {
        // Fall through to openLink / window.open.
      }
    }

    if (typeof tg.openLink === 'function') {
      try {
        if (supportsTelegramVersion(tg, '6.4')) {
          tg.openLink(href, { try_instant_view: true });
        } else {
          tg.openLink(href);
        }
        return true;
      } catch {
        // Fall through to window.open.
      }
    }
  }

  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(href, '_blank', 'noopener,noreferrer');
    return true;
  }

  return false;
}

export function shareStory(article: Article, brief?: string): boolean {
  const headline = article.title.trim();
  const cleanBrief = brief?.trim().slice(0, 220);
  const attribution = article.badge
    ? `${article.sourceName} (${article.badge})`
    : article.sourceName;

  const lines = [headline];
  if (cleanBrief && cleanBrief !== headline) {
    lines.push(cleanBrief);
  }
  lines.push(`— ${attribution}`);

  const text = `${lines.join('\n')}\n\nvia ${BOT_HANDLE} (${BOT_APP_URL})`;
  const safeArticleUrl = isSafeHttpUrl(article.url) ? article.url.trim() : BOT_APP_URL;
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(safeArticleUrl)}&text=${encodeURIComponent(text)}`;

  const tg = getTelegram();
  if (tg && isTelegramContext(tg) && typeof tg.openTelegramLink === 'function') {
    try {
      tg.openTelegramLink(shareUrl);
      return true;
    } catch {
      // Fall through to window.open.
    }
  }

  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    return true;
  }

  return false;
}
