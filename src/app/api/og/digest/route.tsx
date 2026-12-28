import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';

export const runtime = 'edge';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const edition = searchParams.get('edition') || 'Morning Briefing';
  const date = searchParams.get('date') || 'Addis Ababa · EAT';
  const headline = (searchParams.get('headline') || 'Ethiopian Market & Policy Briefing').slice(0, 120);
  const source = searchParams.get('source') || 'Zena Brief';
  const sourcesCount = (searchParams.get('sourcesCount') || '32').replace(/[^\d]/g, '').slice(0, 3) || '32';
  const slot = (searchParams.get('slot') || 'morning').toLowerCase();

  // Distinct color palette for Morning, Afternoon, and Evening editions
  const palettes: Record<string, { bg1: string; bg2: string; accent: string; pill: string }> = {
    morning: { bg1: '#072920', bg2: '#0f4c3a', accent: '#facc15', pill: '#14532d' },
    afternoon: { bg1: '#27170c', bg2: '#5c2d16', accent: '#fb923c', pill: '#7c2d12' },
    evening: { bg1: '#0f172a', bg2: '#1e293b', accent: '#38bdf8', pill: '#1e3a8a' },
  };
  const theme = palettes[slot] ?? palettes.morning;

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '54px 64px',
          background: `linear-gradient(135deg, ${theme.bg1} 0%, ${theme.bg2} 100%)`,
          color: '#faf8f5',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Brand & Edition Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                background: '#e05a2b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '30px',
                fontWeight: 800,
                color: '#ffffff',
              }}
            >
              Z
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '-0.5px' }}>
                ZENA BRIEF
              </span>
              <span style={{ fontSize: '16px', color: '#cbd5e1' }}>
                Ethiopian Market &amp; News Intelligence
              </span>
            </div>
          </div>

          <div
            style={{
              background: theme.pill,
              border: `2px solid ${theme.accent}`,
              color: theme.accent,
              padding: '10px 22px',
              borderRadius: '999px',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            {edition}
          </div>
        </div>

        {/* Center Lead Headline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', margin: '12px 0' }}>
          <div
            style={{
              fontSize: '18px',
              fontWeight: 700,
              color: theme.accent,
              textTransform: 'uppercase',
              letterSpacing: '1.5px',
            }}
          >
            TOP STORY · {source}
          </div>
          <div
            style={{
              fontSize: '46px',
              fontWeight: 800,
              lineHeight: 1.2,
              color: '#ffffff',
              letterSpacing: '-0.8px',
            }}
          >
            {headline}
          </div>
        </div>

        {/* Bottom Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(255,255,255,0.18)',
            paddingTop: '22px',
            fontSize: '20px',
            color: '#cbd5e1',
          }}
        >
          <span>{date}</span>
          <span style={{ color: theme.accent, fontWeight: 700 }}>
            {sourcesCount} Verified Sources · Grounded AI Q&amp;A · @ZenaBriefBot
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}