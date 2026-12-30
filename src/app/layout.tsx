import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Newsreader, Noto_Sans_Ethiopic, Plus_Jakarta_Sans } from 'next/font/google';
import Script from 'next/script';
import type { ReactNode } from 'react';
import './globals.css';
import './zena-figma.css';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-mono',
  display: 'swap',
});

const ethiopic = Noto_Sans_Ethiopic({
  subsets: ['ethiopic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ethiopic',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Zena Brief • ዜና ብሪፍ',
  description:
    'Bilingual Ethiopian news and market briefing in English and Amharic with cross-outlet clustering, verification, and grounded Q&A.',
  manifest: '/manifest.json',
  icons: {
    icon: '/figma/zena-z-logo.png',
    apple: '/figma/zena-z-logo.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f7f4' },
    { media: '(prefers-color-scheme: dark)', color: '#111110' },
  ],
};

// Default to warm paper light theme matching the Figma design unless the user explicitly toggled dark or Telegram reports dark.
const antiFoucScript = `(function(){try{var d=document.documentElement,saved=null;try{var k=Object.keys(localStorage).find(function(x){return x.indexOf('zb:')===0&&x.indexOf(':prefs')>0;});if(k){var p=JSON.parse(localStorage.getItem(k)||'{}');if(p.themeOverride==='dark'||p.themeOverride==='light')saved=p.themeOverride;}}catch(e){}var tg=window.Telegram&&window.Telegram.WebApp,s=saved||(tg&&tg.platform&&tg.platform!=='unknown'&&(tg.colorScheme==='dark'||tg.colorScheme==='light')?tg.colorScheme:'light');d.dataset.theme=s;d.style.colorScheme=s;}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${newsreader.variable} ${jetbrainsMono.variable} ${ethiopic.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: antiFoucScript }} />
      </head>
      <body className="zf-body">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="afterInteractive"
        />
        <noscript>
          <div style={{ maxWidth: 420, margin: '48px auto', padding: '24px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
            <h1>Zena Brief • ዜና ብሪፍ</h1>
            <p>Bilingual Ethiopian news &amp; market briefing with cross-language story grouping and source-cited Q&amp;A.</p>
            <a
              href="https://t.me/ZenaBriefBot/app"
              style={{ display: 'inline-block', marginTop: 12, padding: '12px 22px', borderRadius: 99, backgroundColor: '#171717', color: '#f8f7f4', textDecoration: 'none', fontWeight: 700 }}
            >
              Open in Telegram (@ZenaBriefBot)
            </a>
          </div>
        </noscript>
        {children}
      </body>
    </html>
  );
}
