'use client';

import { useState } from 'react';
import { getOutletStyle } from '@/lib/figma-helpers';
import type { Article } from '@/lib/sources';

interface OutletMarkProps {
  sourceId: string;
  sourceName?: string;
  size?: number;
  borderColor?: string;
  fontSize?: number;
}

/**
 * Renders the real official publisher profile logo (downloaded locally under /sources/)
 * inside a crisp circular avatar frame, with automatic monogram fallback if missing/broken.
 */
export function OutletMark({
  sourceId,
  sourceName,
  size = 21,
  borderColor,
  fontSize,
}: OutletMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const st = getOutletStyle(sourceId, sourceName);
  const showAvatar = Boolean(st.avatarUrl) && !imgFailed;
  const isContain = st.avatarFit === 'contain';

  const computedFont =
    fontSize ??
    (st.letter.length >= 3
      ? Math.max(7.5, Math.round(size * 0.34))
      : st.letter.length === 2
        ? Math.max(8.5, Math.round(size * 0.42))
        : Math.max(10, Math.round(size * 0.52)));

  return (
    <span
      className="zf-outlet-dot"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        backgroundColor: showAvatar && isContain ? '#ffffff' : st.bg,
        color: st.fg,
        fontSize: computedFont,
        overflow: 'hidden',
        padding: showAvatar && isContain ? Math.max(1, Math.round(size * 0.1)) : 0,
        border: borderColor
          ? `1.7px solid ${borderColor}`
          : showAvatar && isContain
            ? '1px solid var(--line)'
            : undefined,
      }}
    >
      {showAvatar ? (
        <img
          src={st.avatarUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: isContain ? 'contain' : 'cover',
            borderRadius: isContain ? 0 : '999px',
          }}
        />
      ) : (
        st.letter
      )}
    </span>
  );
}

interface OutletStackProps {
  articles: readonly Article[];
  size?: number;
  borderColor?: string;
  max?: number;
}

export function OutletStack({
  articles,
  size = 25,
  borderColor = '#171714',
  max = 3,
}: OutletStackProps) {
  const seen = new Set<string>();
  const unique: Article[] = [];
  for (const a of articles) {
    if (seen.has(a.sourceId)) continue;
    seen.add(a.sourceId);
    unique.push(a);
    if (unique.length >= max) break;
  }

  return (
    <span className="zf-outlet-stack" aria-hidden="true">
      {unique.map((a) => (
        <OutletMark
          key={a.sourceId}
          sourceId={a.sourceId}
          sourceName={a.sourceName}
          size={size}
          borderColor={borderColor}
        />
      ))}
    </span>
  );
}
