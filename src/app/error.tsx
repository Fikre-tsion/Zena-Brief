'use client';

import { useEffect } from 'react';
import { BOT_APP_URL } from '@/lib/telegram';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Zena Brief client error:', error?.message);
  }, [error]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '28px 22px',
        textAlign: 'center',
        backgroundColor: 'var(--paper, #f8f7f4)',
        color: 'var(--ink, #171717)',
        gap: 14,
      }}
    >
      <img
        src="/figma/zena-z-logo.png"
        alt="Zena Brief"
        width={48}
        height={48}
        style={{ display: 'block', objectFit: 'contain' }}
      />
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
        Zena Brief hit a hiccup
      </h1>
      <p style={{ margin: 0, maxWidth: 320, fontSize: 14, lineHeight: 1.5, color: 'var(--mute, #67645f)' }}>
        Reload the briefing here, or open Zena Brief directly inside Telegram.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 6 }}>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            minHeight: 44,
            padding: '0 20px',
            borderRadius: 99,
            border: 'none',
            backgroundColor: '#171717',
            color: '#f8f7f4',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Try again
        </button>
        <a
          href={BOT_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 44,
            padding: '0 20px',
            borderRadius: 99,
            border: '1px solid #d8d5cf',
            backgroundColor: '#ffffff',
            color: '#171717',
            fontSize: 14,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          Open in Telegram
        </a>
      </div>
    </div>
  );
}
