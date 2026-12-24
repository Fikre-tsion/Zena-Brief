'use client';

import { getOutletColor, getOutletInitials } from '@/lib/format';
import type { Article } from '@/lib/sources';
import { getUniqueSources } from '@/lib/story-helpers';

interface SourceAvatarStackProps {
  articles: readonly Article[];
  max?: number;
}

export function SourceAvatarStack({ articles, max = 3 }: SourceAvatarStackProps) {
  const unique = getUniqueSources(articles);
  const shown = unique.slice(0, max);

  return (
    <span className="zb-avatar-stack" aria-hidden="true">
      {shown.map((article) => (
        <span
          key={article.sourceId}
          className={`zb-outlet-mono${article.isOfficial ? ' is-official' : ''}`}
          style={{ backgroundColor: getOutletColor(article.sourceId) }}
        >
          {getOutletInitials(article.sourceId, article.sourceName)}
        </span>
      ))}
    </span>
  );
}
