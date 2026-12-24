interface TelegramWebApp {
  initDataUnsafe?: { user?: { id: number; first_name?: string } };
  HapticFeedback?: { impactOccurred: (style: 'light') => void };
}

const webApp = () => (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;

// Call these only in effects or event handlers.
export const telegramUserId = () => webApp()?.initDataUnsafe?.user?.id.toString() ?? null;
export const tap = () => webApp()?.HapticFeedback?.impactOccurred('light');
