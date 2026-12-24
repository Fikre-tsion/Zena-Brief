export interface TelegramWebApp {
  platform: string;
  initDataUnsafe?: { user?: { first_name?: string } };
  ready(): void;
  expand(): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  HapticFeedback?: { selectionChanged(): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function openUrl(url: string): void {
  const tg = window.Telegram?.WebApp;
  if (!tg || tg.platform === 'unknown') {
    window.open(url, '_blank', 'noopener,noreferrer'); // normal browser
  } else if (url.startsWith('https://t.me/')) {
    tg.openTelegramLink(url); // stays inside Telegram
  } else {
    tg.openLink(url);
  }
}

export function shareToTelegram(url: string, text: string): void {
  openUrl(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
}

export function tap(): void {
  window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
}
