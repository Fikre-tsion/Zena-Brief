'use client';

import { getOutletColor, getOutletInitials } from '@/lib/format';
import type { Article } from '@/lib/sources';
import { getUniqueSources } from '@/lib/story-helpers';

interface SourceAvatarStackProps {
  articles: readonly Article[];
  max?: number;
}

export function SourceAvatarStack({ articles, max = 4 }: SourceAvatarStackProps) {
  const unique = getUniqueSources(articles);
  const shown = unique.slice(0, max);
  const overflow = unique.length - shown.length;

  return (
    <span className="zb-avatar-stack" aria-hidden="true">
      {shown.map((article) => (
        <span
          key={article.sourceId}
          className={`zb-avatar${article.isOfficial ? ' is-official' : ''}`}
          style={{ backgroundColor: getOutletColor(article.sourceId) }}
          title={article.sourceName}
        >
          {getOutletInitials(article.sourceId, article.sourceName)}
        </span>
      ))}
      {overflow > 0 && <span className="zb-avatar-more">+{overflow}</span>}
    </span>
  );
}
