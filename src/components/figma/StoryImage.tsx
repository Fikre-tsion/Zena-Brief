'use client';

import { useState, type ReactNode } from 'react';

interface StoryImageProps {
  src: string | null;
  alt: string;
  priority?: boolean;
  className?: string;
  style?: React.CSSProperties;
  fallback: ReactNode;
}

/**
 * Renders a real proxied publisher thumbnail with object-cover framing.
 * Gracefully falls back to the editorial monogram gradient tile when no image
 * exists or if the upstream CDN fails to load.
 */
export function StoryImage({
  src,
  alt,
  priority = false,
  className,
  style,
  fallback,
}: StoryImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const usable = src && failedSrc !== src ? src : null;

  if (!usable) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={usable}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        ...style,
      }}
      onError={() => setFailedSrc(usable)}
    />
  );
}
