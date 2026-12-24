'use client';

import { getOutletStyle } from '@/lib/figma-helpers';
import type { Article } from '@/lib/sources';

interface OutletMarkProps {
  sourceId: string;
  sourceName?: string;
  size?: number;
  borderColor?: string;
  fontSize?: number;
}

export function OutletMark({
  sourceId,
  sourceName,
  size = 21,
  borderColor,
  fontSize,
}: OutletMarkProps) {
  const st = getOutletStyle(sourceId, sourceName);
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
        backgroundColor: st.bg,
        color: st.fg,
        fontSize: computedFont,
        ...(borderColor ? { border: `1.7px solid ${borderColor}` } : {}),
      }}
    >
      {st.letter}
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
