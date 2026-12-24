import type { Metadata, Viewport } from 'next';
import { Instrument_Sans, Noto_Sans_Ethiopic, Source_Code_Pro } from 'next/font/google';
import Script from 'next/script';
import type { ReactNode } from 'react';
import './globals.css';
import './zena.css';

const instrument = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-instrument',
  display: 'swap',
});

const ethiopic = Noto_Sans_Ethiopic({
  subsets: ['ethiopic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ethiopic',
  display: 'swap',
});

const sourceCodePro = Source_Code_Pro({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Zena Brief • ዜና ብሪፍ',
  description:
    'Calm bilingual Ethiopian news discovery and full-coverage briefing in English and Amharic.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F8FA' },
    { media: '(prefers-color-scheme: dark)', color: '#0E1621' },
  ],
};

// Synchronous anti-FOUC bootstrap: respects saved theme choice, Telegram colorScheme, or OS preference.
const antiFoucScript = `(function(){try{var d=document.documentElement,pref='';try{pref=localStorage.getItem('zb:theme')||'';}catch(e){}var s=(pref==='light'||pref==='dark')?pref:((window.Telegram&&window.Telegram.WebApp&&window.Telegram.WebApp.platform&&window.Telegram.WebApp.platform!=='unknown'&&(window.Telegram.WebApp.colorScheme==='dark'||window.Telegram.WebApp.colorScheme==='light'))?window.Telegram.WebApp.colorScheme:((window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'));d.dataset.theme=s;d.style.colorScheme=s;}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${instrument.variable} ${ethiopic.variable} ${sourceCodePro.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: antiFoucScript }} />
      </head>
      <body className="zb-body">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        {children}
      </body>
    </html>
  );
}
