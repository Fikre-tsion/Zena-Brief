'use client';

import { useEffect, useState } from 'react';
import { getCopy } from '@/lib/i18n';
import type { ProProvider } from '@/lib/prefs';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconCheckCircle, IconShieldCheck, IconX } from './Icons';

interface SimulatedCheckoutSheetProps {
  open: boolean;
  ui: Lang;
  initialProvider: ProProvider;
  onConfirm: (provider: ProProvider) => void;
  onClose: () => void;
}

export function SimulatedCheckoutSheet({
  open,
  ui,
  initialProvider,
  onConfirm,
  onClose,
}: SimulatedCheckoutSheetProps) {
  const t = getCopy(ui);
  const [provider, setProvider] = useState<ProProvider>(initialProvider);
  const [mockPhone, setMockPhone] = useState('');

  useEffect(() => {
    if (open) {
      setProvider(initialProvider);
      setMockPhone('');
    }
  }, [initialProvider, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="zb-sheet-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="zb-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zb-checkout-title"
      >
        <div className="zb-sheet-grabber" aria-hidden="true" />

        <div className="zb-sheet-header">
          <div>
            <h2 id="zb-checkout-title" className="zb-section-title" lang={ui}>
              {t.checkout.title}
            </h2>
            <p className="zb-section-sub" lang={ui}>
              {t.checkout.subtitle}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-action"
            aria-label={t.common.close}
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="zb-sheet-body">
          <div className="zb-notice is-warning" role="note">
            <div className="zb-notice-lead">
              <IconShieldCheck size={16} style={{ marginTop: 2, flexShrink: 0 }} />
              <span lang={ui}>{t.checkout.sandboxBanner}</span>
            </div>
          </div>

          <div className="zb-provider-grid" role="group" aria-label={t.checkout.providerLabel}>
            <button
              type="button"
              className="zb-provider-btn zb-press"
              aria-pressed={provider === 'telebirr'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('telebirr');
              }}
            >
              {t.checkout.providerTelebirr}
            </button>
            <button
              type="button"
              className="zb-provider-btn zb-press"
              aria-pressed={provider === 'chapa'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('chapa');
              }}
            >
              {t.checkout.providerChapa}
            </button>
          </div>

          <div className="zb-panel-card" style={{ backgroundColor: 'var(--zb-surface)', padding: 12, gap: 8 }}>
            <div className="zb-section-head" style={{ fontSize: 13 }}>
              <span style={{ color: 'var(--zb-on-surface-variant)' }}>{t.checkout.planLabel}</span>
              <strong>{t.checkout.planName}</strong>
            </div>
            <div className="zb-section-head" style={{ fontSize: 13 }}>
              <span style={{ color: 'var(--zb-on-surface-variant)' }}>{t.checkout.plannedRateLabel}</span>
              <span className="zb-tabular">{t.checkout.plannedRateValue}</span>
            </div>
            <div className="zb-section-head" style={{ fontSize: 13 }}>
              <span style={{ color: 'var(--zb-on-surface-variant)' }}>{t.checkout.providerLabel}</span>
              <span>
                {provider === 'chapa' ? t.checkout.providerChapa : t.checkout.providerTelebirr}
              </span>
            </div>
            <div
              className="zb-section-head"
              style={{
                paddingTop: 8,
                borderTop: '1px solid var(--zb-outline)',
                fontSize: 13.5,
              }}
            >
              <strong>{t.checkout.dueTodayLabel}</strong>
              <strong style={{ color: 'var(--zb-primary)' }}>{t.checkout.dueTodayValue}</strong>
            </div>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--zb-on-surface-variant)' }} lang={ui}>
              {provider === 'chapa' ? t.checkout.chapaLabel : t.checkout.phoneLabel}
            </span>
            <input
              type="text"
              className="zb-input"
              value={mockPhone}
              onChange={(e) => setMockPhone(e.target.value)}
              placeholder={t.checkout.phonePlaceholder}
              autoComplete="off"
            />
          </label>

          <p className="zb-section-sub" style={{ lineHeight: 1.5 }} lang={ui}>
            {t.checkout.disclaimer}
          </p>
        </div>

        <div className="zb-sheet-footer">
          <button
            type="button"
            className="zb-btn-primary zb-press"
            style={{ flex: '1 1 auto' }}
            onClick={() => {
              triggerHaptic('success');
              onConfirm(provider);
            }}
          >
            <IconCheckCircle size={16} />
            <span lang={ui}>{t.checkout.confirm}</span>
          </button>
          <button type="button" className="zb-btn-secondary zb-press" onClick={onClose}>
            {t.checkout.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
