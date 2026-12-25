'use client';

export type PlanTier = 'free' | 'pro' | 'enterprise';

/**
 * Tilted frosted glass Zena Brief prism resting in tier-matched mist
 * on the right edge of the hero plan card. Pure CSS/GPU — 60fps on Android 9–11.
 */
export function HeroPlanArt({ tier }: { tier: PlanTier }) {
  return (
    <div className={`zf-popplan-art is-${tier}`} aria-hidden="true">
      <span className="zf-popplan-cloud zf-cloud-back" />
      <span className="zf-popplan-cloud zf-cloud-front" />

      {tier === 'enterprise' && (
        <div className="zf-glass-device is-secondary">
          <div className="zf-glass-device-sheen" />
        </div>
      )}

      <div className="zf-glass-device is-primary">
        <div className="zf-glass-device-sheen" />
        <div className="zf-glass-device-edge" />
        <div className="zf-glass-device-inner">
          <span className="zf-glass-disc" />
          <span className="zf-glass-line is-short" />
          <span className="zf-glass-line is-mid" />
          <span className="zf-glass-line is-long" />
          <span className="zf-glass-chip" />
        </div>
      </div>
    </div>
  );
}
