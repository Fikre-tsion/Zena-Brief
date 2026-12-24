export function SkeletonFeed() {
  return (
    <div className="zb-feed-surface" role="status" aria-label="Loading briefing">
      {[0, 1, 2, 3].map((idx) => (
        <article
          key={idx}
          className={`zb-story-card${idx === 0 ? ' is-lead' : ''}`}
          aria-hidden="true"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="zb-skel" style={{ width: 22, height: 22, borderRadius: 4 }} />
            <span className="zb-skel" style={{ width: 108, height: 12 }} />
            <span className="zb-skel" style={{ width: 44, height: 16, marginLeft: 'auto' }} />
          </div>
          <span className="zb-skel" style={{ display: 'block', width: '92%', height: idx === 0 ? 20 : 16 }} />
          <span className="zb-skel" style={{ display: 'block', width: '70%', height: idx === 0 ? 20 : 16 }} />
          {idx === 0 && (
            <span className="zb-skel" style={{ display: 'block', width: '88%', height: 36 }} />
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="zb-skel" style={{ width: 64, height: 12 }} />
            <span className="zb-skel" style={{ width: 96, height: 32, borderRadius: 9999 }} />
          </div>
        </article>
      ))}
    </div>
  );
}
