'use client';

import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number; filled?: boolean };

export function IconHome({ size = 22, filled = false, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      {filled ? (
        <path
          d="M11.12 2.86a1.4 1.4 0 0 1 1.76 0l7.5 6.08A1.8 1.8 0 0 1 21 10.34V19a2.5 2.5 0 0 1-2.5 2.5h-3.2a1 1 0 0 1-1-1v-4.2a2.3 2.3 0 0 0-4.6 0v4.2a1 1 0 0 1-1 1H5.5A2.5 2.5 0 0 1 3 19v-8.66c0-.55.25-1.06.62-1.4l7.5-6.08Z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M3.75 10.25 11.2 4.1a1.25 1.25 0 0 1 1.6 0l7.45 6.15M5.5 9.6V19a1.75 1.75 0 0 0 1.75 1.75h2.25v-4.5a2.5 2.5 0 0 1 5 0v4.5h2.25A1.75 1.75 0 0 0 18.5 19V9.6"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function IconNewspaper({ size = 22, filled = false, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M5.25 3.5A2.25 2.25 0 0 0 3 5.75V18a3 3 0 0 0 3 3h12.25A2.75 2.75 0 0 0 21 18.25V8.75a2.25 2.25 0 0 0-2.25-2.25H17v-.75A2.25 2.25 0 0 0 14.75 3.5h-9.5Zm1.5 4.25a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-.75.75H7.5a.75.75 0 0 1-.75-.75v-2Zm0 5.25a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 0 1.5H7.5a.75.75 0 0 1-.75-.75Zm0 3.25a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 0 1.5H7.5a.75.75 0 0 1-.75-.75ZM17 8.5h1.5a.25.25 0 0 1 .25.25v9.5a.75.75 0 0 1-1.5 0V8.5H17Z"
          fill="currentColor"
        />
      ) : (
        <>
          <path
            d="M17 7.25h1.75A1.75 1.75 0 0 1 20.5 9v9.25a2.25 2.25 0 0 1-2.25 2.25H5.75A2.25 2.25 0 0 1 3.5 18.25V6a2 2 0 0 1 2-2H15a2 2 0 0 1 2 2v12.25a2 2 0 0 0 1.75 2"
            stroke="currentColor"
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="6.75" y="7.25" width="7" height="3.25" rx="0.75" stroke="currentColor" strokeWidth={1.7} />
          <path d="M6.75 13.75h7M6.75 16.75h4.5" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function IconSparkle({ size = 22, filled = false, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M10.7 3.6c.22-.66 1.15-.66 1.37 0l1.42 4.24a2.4 2.4 0 0 0 1.52 1.52l4.24 1.42c.66.22.66 1.15 0 1.37l-4.24 1.42a2.4 2.4 0 0 0-1.52 1.52l-1.42 4.24c-.22.66-1.15.66-1.37 0l-1.42-4.24a2.4 2.4 0 0 0-1.52-1.52L3.52 12.15c-.66-.22-.66-1.15 0-1.37l4.24-1.42a2.4 2.4 0 0 0 1.52-1.52L10.7 3.6Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke={filled ? 'none' : 'currentColor'}
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      <path
        d="M19.2 3.2v3.6M17.4 5h3.6"
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconBookmarks({ size = 22, filled = false, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      {filled ? (
        <>
          <path
            d="M8.5 3h9A2.5 2.5 0 0 1 20 5.5v11.1c0 .7-.8 1.1-1.36.68l-2.64-2"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            opacity={0.55}
          />
          <path
            d="M6.75 6h8.5A1.75 1.75 0 0 1 17 7.75v12.88c0 .76-.86 1.2-1.48.74L11 18.02l-4.52 3.35A.92.92 0 0 1 5 20.63V7.75A1.75 1.75 0 0 1 6.75 6Z"
            fill="currentColor"
          />
        </>
      ) : (
        <>
          <path
            d="M8.75 3.75h8.5A1.75 1.75 0 0 1 19 5.5v11.75"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5.5 8A1.75 1.75 0 0 1 7.25 6.25h7.5A1.75 1.75 0 0 1 16.5 8v12.45a.6.6 0 0 1-.96.48L11 17.55l-4.54 3.38a.6.6 0 0 1-.96-.48V8Z"
            stroke="currentColor"
            strokeWidth={1.85}
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function IconBookmark({ size = 20, filled = false, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M6.75 4.25h10.5a1.5 1.5 0 0 1 1.5 1.5v14.3a.55.55 0 0 1-.88.44L12 16.1l-5.87 4.39a.55.55 0 0 1-.88-.44V5.75a1.5 1.5 0 0 1 1.5-1.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="m9.4 10.6 1.75 1.75 3.45-3.65"
          stroke="#ffffff"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function IconShare({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M20.6 4.1 3.55 10.82c-.73.29-.7 1.33.04 1.58l6.22 2.11 2.11 6.22c.25.74 1.29.77 1.58.04L20.6 4.1ZM9.8 14.5l5.4-5.4"
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconSearch({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="11" cy="11" r="6.75" stroke="currentColor" strokeWidth={2} />
      <path d="m16.2 16.2 4.05 4.05" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

export function IconArrowRight({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M5 12h14m0 0-5.5-5.5M19 12l-5.5 5.5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconArrowUp({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 19V5m0 0-5.5 5.5M12 5l5.5 5.5" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconArrowLeft({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M19 12H5m0 0 5.5-5.5M5 12l5.5 5.5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconChevronDown({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="m6.5 9.5 5.5 5.5 5.5-5.5" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconChevronRight({ size = 17, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="m9.5 6.5 5.5 5.5-5.5 5.5" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconCheck({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="m5.5 12.5 4.2 4.2L18.5 7.5" stroke="currentColor" strokeWidth={2.35} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPlus({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 5.5v13M5.5 12h13" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" />
    </svg>
  );
}

export function IconMoon({ size = 21, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M20.2 14.3A8.35 8.35 0 0 1 9.7 3.8a8.5 8.5 0 1 0 10.5 10.5Z"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconSun({ size = 21, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth={1.9} />
      <path
        d="M12 2.8v2.1M12 19.1v2.1M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M2.8 12h2.1M19.1 12h2.1M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconLayers({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 3.5 3.5 8.2 12 12.9l8.5-4.7L12 3.5Z" stroke="currentColor" strokeWidth={1.9} strokeLinejoin="round" />
      <path d="m3.5 12.5 8.5 4.7 8.5-4.7M3.5 16.5l8.5 4.5 8.5-4.5" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconClock({ size = 13, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="8.75" stroke="currentColor" strokeWidth={2.2} />
      <path d="M12 7.5V12l3.1 2" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconTrend({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="m3.5 16.5 5.5-5.5 4 4 7.5-7.5M14.5 7.5h6v6" stroke="currentColor" strokeWidth={1.95} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBank({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M3.5 9.5 12 4l8.5 5.5H3.5ZM5.5 12v6M10 12v6M14 12v6M18.5 12v6M3.5 19.5h17" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBuilding({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M4.5 20.5V5.25A1.25 1.25 0 0 1 5.75 4h7.5A1.25 1.25 0 0 1 14.5 5.25v15.25M14.5 10.5h3.75A1.25 1.25 0 0 1 19.5 11.75v8.75M3 20.5h18M8 8h3M8 12h3M8 16h3" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBell({ size = 20, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M6.2 9.8a5.8 5.8 0 1 1 11.6 0c0 4.8 1.9 6.3 1.9 6.3H4.3s1.9-1.5 1.9-6.3ZM9.8 19.2a2.5 2.5 0 0 0 4.4 0" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBarChart({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M5 19v-6.5M12 19V5M19 19v-9.5" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />
    </svg>
  );
}

export function IconShield({ size = 17, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 3.2 4.8 6.1v5.6c0 4.8 3.2 8.2 7.2 9.3 4-1.1 7.2-4.5 7.2-9.3V6.1L12 3.2Z" stroke="currentColor" strokeWidth={1.9} strokeLinejoin="round" />
      <path d="m9 12 2.1 2.1L15.4 9.7" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconCheckCircle({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth={1.95} />
      <path d="m8.3 12.2 2.5 2.5 5-5.1" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconBriefcase({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <rect x="3" y="7" width="18" height="13" rx="2.5" stroke="currentColor" strokeWidth={1.85} />
      <path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7M3 12.5h18" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" />
    </svg>
  );
}

export function IconCpu({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2" stroke="currentColor" strokeWidth={1.85} />
      <rect x="10" y="10" width="4" height="4" rx="0.8" fill="currentColor" />
      <path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" />
    </svg>
  );
}

export function IconScale({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 3.5v16.5M7 20h10M4.5 7.5h15" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" />
      <path d="m6 7.5-2.6 5.4a2.9 2.9 0 0 0 5.2 0L6 7.5ZM18 7.5l-2.6 5.4a2.9 2.9 0 0 0 5.2 0L18 7.5Z" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" />
    </svg>
  );
}

export function IconGlobe({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <circle cx="12" cy="12" r="8.75" stroke="currentColor" strokeWidth={1.85} />
      <path d="M3.5 12h17M12 3.25c2.4 2.4 3.6 5.35 3.6 8.75S14.4 18.35 12 20.75M12 3.25C9.6 5.65 8.4 8.6 8.4 12s1.2 6.35 3.6 8.75" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" />
    </svg>
  );
}

export function IconTrophy({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M7.5 4h9v5.2a4.5 4.5 0 0 1-9 0V4ZM12 13.7V18M8.5 20h7M7.5 5.5H5a1.5 1.5 0 0 0-1.5 1.5v.8a3.2 3.2 0 0 0 3.2 3.2h.9M16.5 5.5H19a1.5 1.5 0 0 1 1.5 1.5v.8a3.2 3.2 0 0 1-3.2 3.2h-.9" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconHeartPulse({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 19.6s-7.5-4.7-8.7-9.3A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.7 3.6c-1.2 4.6-8.7 9.3-8.7 9.3Z" stroke="currentColor" strokeWidth={1.85} strokeLinejoin="round" />
      <path d="M7.2 12h2.1l1.4-2.5 2 5 1.3-2.5h2.6" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPalette({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17h1.4a2.2 2.2 0 0 0 1.6-3.7 1.8 1.8 0 0 1 1.3-3h1.9a2.3 2.3 0 0 0 2.3-2.3A8.5 8.5 0 0 0 12 3.5Z" stroke="currentColor" strokeWidth={1.85} strokeLinejoin="round" />
      <circle cx="8.2" cy="11" r="1" fill="currentColor" />
      <circle cx="11.5" cy="7.9" r="1" fill="currentColor" />
      <circle cx="15.7" cy="9.2" r="1" fill="currentColor" />
    </svg>
  );
}

export function IconLeaf({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M5 19c0-7.5 4.8-13.5 14.5-14C19 14.7 13 19.5 5 19Z" stroke="currentColor" strokeWidth={1.85} strokeLinejoin="round" />
      <path d="M5 19c3.5-3.5 7.2-6.8 11-9.2" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" />
    </svg>
  );
}

export function IconGem({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M7.2 4.5h9.6l4 5.2L12 19.8 3.2 9.7l4-5.2Z" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
      <path d="M3.2 9.7h17.6M8.8 4.5 12 19.8l3.2-15.3" stroke="currentColor" strokeWidth={1.55} strokeLinejoin="round" />
    </svg>
  );
}

export function IconFilm({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" stroke="currentColor" strokeWidth={1.85} />
      <path d="M8 5v14M16 5v14M3.5 9.5H8M3.5 14.5H8M16 9.5h4.5M16 14.5h4.5" stroke="currentColor" strokeWidth={1.6} />
    </svg>
  );
}

export function IconGradCap({ size = 15, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="m2.8 9.8 9.2-4.6 9.2 4.6-9.2 4.6-9.2-4.6Z" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
      <path d="M6.5 11.7V16c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7v-4.3M21.2 9.8v4.8" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPlay({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M7.5 5.4c0-.95 1.04-1.53 1.85-1.03l10.3 6.32a1.2 1.2 0 0 1 0 2.04l-10.3 6.32c-.81.5-1.85-.08-1.85-1.03V5.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function IconPause({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <rect x="6.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
    </svg>
  );
}

export function IconSkipNext({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M6.2 5.6a1.1 1.1 0 0 1 1.7-.92l8.1 5.4v-4.5a1 1 0 1 1 2 0v12.84a1 1 0 1 1-2 0v-4.5l-8.1 5.4a1.1 1.1 0 0 1-1.7-.92V5.6Z" fill="currentColor" />
    </svg>
  );
}

export function IconSkipPrev({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M17.8 5.6a1.1 1.1 0 0 0-1.7-.92l-8.1 5.4v-4.5a1 1 0 1 0-2 0v12.84a1 1 0 1 0 2 0v-4.5l8.1 5.4a1.1 1.1 0 0 0 1.7-.92V5.6Z" fill="currentColor" />
    </svg>
  );
}

export function IconVolume({ size = 18, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path
        d="M4.5 9.5h3.2l4.1-3.5a.8.8 0 0 1 1.3.6v10.8a.8.8 0 0 1-1.3.6l-4.1-3.5H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
      <path d="M16.2 9.1a4 4 0 0 1 0 5.8M18.9 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
    </svg>
  );
}

export function IconHeadphones({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      <path d="M4.5 13.5v-1.5a7.5 7.5 0 0 1 15 0v1.5" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" />
      <rect x="3.5" y="12.5" width="4" height="6.8" rx="2" stroke="currentColor" strokeWidth={1.8} />
      <rect x="16.5" y="12.5" width="4" height="6.8" rx="2" stroke="currentColor" strokeWidth={1.8} />
    </svg>
  );
}
