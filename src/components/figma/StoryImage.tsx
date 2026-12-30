'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

interface StoryImageProps {
  src: string | null;
  alt: string;
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
  fallback: ReactNode;
}

/**
 * Renders a real proxied publisher thumbnail with object-cover framing.
 * Hoists positioning (`position: absolute`, `inset`, `top/right/bottom/left`, `zIndex`)
 * onto the outer wrapper so hero/share fill layouts never collapse or shrink inside padding (H-3),
 * and checks `img.complete && img.naturalWidth > 0` on mount/update so cached or
 * pre-hydrated images never remain stuck at `opacity: 0` (H-4).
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
  const imgRef = useRef<HTMLImageElement | null>(null);
  const usable = src && failedSrc !== src ? src : null;
  const loaded = usable !== null && loadedSrc === usable;

  useEffect(() => {
    if (!usable) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoadedSrc(usable);
      return;
    }
    setLoadedSrc((prev) => (prev === usable ? prev : null));
  }, [usable]);

  if (!usable) {
    return <>{fallback}</>;
  }

  const isAbsoluteFill = style?.position === 'absolute' || style?.position === 'fixed';
  const {
    position: _pos,
    inset: _inset,
    top: _top,
    right: _right,
    bottom: _bottom,
    left: _left,
    zIndex: _zIndex,
    ...restStyle
  } = style ?? {};

  const hasExplicitOffsets =
    _top !== undefined || _right !== undefined || _bottom !== undefined || _left !== undefined;

  const wrapperStyle: CSSProperties = isAbsoluteFill
    ? {
        position: _pos,
        ...(hasExplicitOffsets
          ? {
              ...(_top !== undefined ? { top: _top } : {}),
              ...(_right !== undefined ? { right: _right } : {}),
              ...(_bottom !== undefined ? { bottom: _bottom } : {}),
              ...(_left !== undefined ? { left: _left } : {}),
            }
          : _inset !== undefined
            ? { inset: _inset }
            : { top: 0, right: 0, bottom: 0, left: 0 }),
        ...(_zIndex !== undefined ? { zIndex: _zIndex } : {}),
        display: 'block',
        width: restStyle.width ?? '100%',
        height: restStyle.height ?? '100%',
        ...(restStyle.borderRadius !== undefined ? { borderRadius: restStyle.borderRadius } : {}),
        overflow: 'hidden',
      }
    : {
        position: 'relative',
        display: 'block',
        width: restStyle.width ?? '100%',
        height: restStyle.height ?? '100%',
        ...(restStyle.borderRadius !== undefined ? { borderRadius: restStyle.borderRadius } : {}),
        overflow: 'hidden',
      };

  const imgStyle: CSSProperties = {
    position: 'relative',
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    opacity: loaded ? 1 : 0,
    transition: 'opacity 0.22s ease',
    ...(isAbsoluteFill ? restStyle : style),
  };

  return (
    <span style={wrapperStyle}>
      {!loaded && (
        <span style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' }}>
          {fallback}
        </span>
      )}
      <img
        ref={imgRef}
        src={usable}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={className}
        style={imgStyle}
        onLoad={() => setLoadedSrc(usable)}
        onError={() => setFailedSrc(usable)}
      />
    </span>
  );
}
