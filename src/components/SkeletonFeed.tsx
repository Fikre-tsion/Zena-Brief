export function SkeletonFeed() {
  return (
    <div className="zb-feed" role="status" aria-label="Loading briefing">
      <article className="zb-card is-hero" aria-hidden="true">
        <div className="zb-card-accent" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="zb-skeleton-line" style={{ width: 24, height: 16 }} />
          <span className="zb-skeleton-line" style={{ width: 54, height: 22, borderRadius: 999 }} />
          <span className="zb-skeleton-line" style={{ width: 96, height: 12 }} />
          <span className="zb-skeleton-line" style={{ width: 42, height: 12, marginLeft: 'auto' }} />
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
          <span className="zb-skeleton-line" style={{ width: 68, height: 20 }} />
          <span className="zb-skeleton-line" style={{ width: 56, height: 20 }} />
        </div>
        <span className="zb-skeleton-line" style={{ display: 'block', width: '94%', height: 22, marginTop: 12 }} />
        <span className="zb-skeleton-line" style={{ display: 'block', width: '76%', height: 22, marginTop: 7 }} />
        <span className="zb-skeleton-line" style={{ display: 'block', width: '100%', height: 56, marginTop: 12, borderRadius: 9 }} />
        <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
          <span className="zb-skeleton-line" style={{ flex: 1, height: 44, borderRadius: 11 }} />
          <span className="zb-skeleton-line" style={{ width: 84, height: 44, borderRadius: 11 }} />
          <span className="zb-skeleton-line" style={{ width: 44, height: 44, borderRadius: 11 }} />
          <span className="zb-skeleton-line" style={{ width: 44, height: 44, borderRadius: 11 }} />
        </div>
      </article>

      {[0, 1, 2].map((i) => (
        <article key={i} className="zb-card" aria-hidden="true">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="zb-skeleton-line" style={{ width: 22, height: 14 }} />
            <span className="zb-skeleton-line" style={{ width: 38, height: 22, borderRadius: 999 }} />
            <span className="zb-skeleton-line" style={{ width: 82, height: 12 }} />
            <span className="zb-skeleton-line" style={{ width: 36, height: 12, marginLeft: 'auto' }} />
          </div>
          <span className="zb-skeleton-line" style={{ display: 'block', width: '90%', height: 18, marginTop: 12 }} />
          <span className="zb-skeleton-line" style={{ display: 'block', width: '64%', height: 18, marginTop: 6 }} />
          <span className="zb-skeleton-line" style={{ display: 'block', width: '100%', height: 38, marginTop: 10, borderRadius: 8 }} />
          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            <span className="zb-skeleton-line" style={{ flex: 1, height: 44, borderRadius: 11 }} />
            <span className="zb-skeleton-line" style={{ width: 78, height: 44, borderRadius: 11 }} />
            <span className="zb-skeleton-line" style={{ width: 44, height: 44, borderRadius: 11 }} />
            <span className="zb-skeleton-line" style={{ width: 44, height: 44, borderRadius: 11 }} />
          </div>
        </article>
      ))}
    </div>
  );
}
