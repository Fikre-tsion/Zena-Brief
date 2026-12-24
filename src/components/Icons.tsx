import type { SVGProps } from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function baseProps(size: number, className?: string, props?: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className,
    ...props,
  };
}

export function IconClock({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </svg>
  );
}

export function IconWifiOff({ size = 18, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <line x1="2" y1="2" x2="22" y2="22" />
      <path d="M8.5 16.5a5 5 0 0 1 7 0" />
      <path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
      <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
      <path d="M16.85 11.25a10 10 0 0 1 2.22 1.68" />
      <path d="M5 13a10 10 0 0 1 5.24-2.76" />
      <line x1="12" y1="20" x2="12.01" y2="20" />
    </svg>
  );
}

export function IconScale({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="M12 3v18" />
      <path d="M5 7h14" />
      <path d="m5 7-3 7a3.5 3.5 0 0 0 6 0L5 7Z" />
      <path d="m19 7-3 7a3.5 3.5 0 0 0 6 0l-3-7Z" />
      <path d="M8 21h8" />
    </svg>
  );
}

export function IconCopy({ size = 15, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconArrowRight({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  );
}

export function IconCheckCircle({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.4 2.4 4.8-5.1" />
    </svg>
  );
}

export function IconChevronRight({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <polyline points="9 6 15 12 9 18" />
    </svg>
  );
}

export function IconBookmark({ size = 17, filled = false, className, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg
      {...baseProps(size, className, props)}
      fill={filled ? 'currentColor' : 'none'}
    >
      <path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17l-6-3.8L6 21V4Z" />
    </svg>
  );
}

export function IconCheck({ size = 15, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function IconChevronDown({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function IconCrown({ size = 19, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="m3 8 4 3 5-6 5 6 4-3-2 10H5L3 8Z" />
      <path d="M5 20h14" />
    </svg>
  );
}

export function IconExternalLink({ size = 14, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="M14 4h6v6" />
      <path d="M10 14 20 4" />
      <path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" />
    </svg>
  );
}

export function IconLayers({ size = 16, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <polygon points="12 3 3 8 12 13 21 8 12 3" />
      <polyline points="3 12.5 12 17.5 21 12.5" />
      <polyline points="3 17 12 22 21 17" />
    </svg>
  );
}

export function IconNewspaper({ size = 19, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="M4 5h13a1 1 0 0 1 1 1v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1Z" />
      <path d="M18 9h2a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2" />
      <line x1="7" y1="9" x2="14" y2="9" />
      <line x1="7" y1="13" x2="14" y2="13" />
      <line x1="7" y1="17" x2="11" y2="17" />
    </svg>
  );
}

export function IconRefresh({ size = 17, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <polyline points="21 3 21 8.5 15.5 8.5" />
    </svg>
  );
}

export function IconSearch({ size = 17, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <circle cx="11" cy="11" r="7" />
      <line x1="20" y1="20" x2="16.2" y2="16.2" />
    </svg>
  );
}

export function IconSend({ size = 18, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

export function IconShare({ size = 17, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <line x1="8.2" y1="10.7" x2="15.8" y2="6.3" />
      <line x1="8.2" y1="13.3" x2="15.8" y2="17.7" />
    </svg>
  );
}

export function IconShieldCheck({ size = 13, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6l-7-3Z" />
      <path d="m9.2 12 1.9 1.9 3.8-3.8" />
    </svg>
  );
}

export function IconSparkles({ size = 18, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <path d="m12 3-1.4 4.2a2 2 0 0 1-1.3 1.3L5 10l4.3 1.5a2 2 0 0 1 1.3 1.3L12 17l1.4-4.2a2 2 0 0 1 1.3-1.3L19 10l-4.3-1.5a2 2 0 0 1-1.3-1.3L12 3Z" />
      <path d="M19 3v3M20.5 4.5h-3M5 18v2M6 19H4" />
    </svg>
  );
}

export function IconX({ size = 18, className, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, className, props)}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
