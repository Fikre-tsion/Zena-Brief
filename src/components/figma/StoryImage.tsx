'use client';

import { useEffect, useState, type ReactNode } from 'react';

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
 * Keeps the editorial fallback visible underneath until the image loads cleanly
 * so cards never flash blank dark squares while fetching or on CDN errors.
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
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const usable = src && failedSrc !== src ? src : null;
  const loaded = usable !== null && loadedSrc === usable;

  useEffect(() => {
    if (!usable) return;
    setLoadedSrc((prev) => (prev === usable ? prev : null));
  }, [usable]);

  if (!usable) {
    return <>{fallback}</>;
  }

  return (
    <span style={{ position: 'relative', display: 'block', width: '100%', height: '100%' }}>
      {!loaded && (
        <span style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' }}>
          {fallback}
        </span>
      )}
      <img
        src={usable}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={className}
        style={{
          position: 'relative',
          display: 'block',
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: loaded ? 1 : 0,
          transition: 'opacity 0.22s ease',
          ...style,
        }}
        onLoad={() => setLoadedSrc(usable)}
        onError={() => setFailedSrc(usable)}
      />
    </span>
  );
}
