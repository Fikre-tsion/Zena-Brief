import type { Metadata, Viewport } from 'next';
import { Inter, Noto_Sans_Ethiopic } from 'next/font/google';
import Script from 'next/script';
import type { ReactNode } from 'react';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const ethiopic = Noto_Sans_Ethiopic({ subsets: ['ethiopic'], variable: '--font-ethiopic', display: 'swap' });

export const metadata: Metadata = {
  title: 'Zena Brief • ዜና ብሪፍ',
  description: 'Ethiopian market and news briefing in English and Amharic',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Telegram sets --tg-theme-* inside the app; the fallbacks apply in a normal browser.
const theme = `
:root {
  --zb-bg: var(--tg-theme-bg-color, #ffffff);
  --zb-text: var(--tg-theme-text-color, #111418);
  --zb-card: var(--tg-theme-secondary-bg-color, #f1f3f5);
  --zb-button: var(--tg-theme-button-color, #2481cc);
  --zb-button-text: var(--tg-theme-button-text-color, #ffffff);
}
@media (prefers-color-scheme: dark) {
  :root {
    --zb-bg: var(--tg-theme-bg-color, #17212b);
    --zb-text: var(--tg-theme-text-color, #f5f5f5);
    --zb-card: var(--tg-theme-secondary-bg-color, #232e3c);
    --zb-button: var(--tg-theme-button-color, #5288c1);
  }
}`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${ethiopic.variable}`} suppressHydrationWarning>
      <body
        style={{
          background: 'var(--zb-bg)',
          color: 'var(--zb-text)',
          fontFamily: 'var(--font-inter), var(--font-ethiopic), sans-serif',
        }}
      >
        <style>{theme}</style>
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
