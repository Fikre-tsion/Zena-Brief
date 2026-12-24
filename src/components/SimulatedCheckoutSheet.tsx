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
            <h2 id="zb-checkout-title" className="zb-sheet-title" lang={ui}>
              {t.pro.checkoutTitle}
            </h2>
            <p className="zb-sheet-subtitle" lang={ui}>
              {t.pro.checkoutSubtitle}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-btn"
            aria-label={t.common.close}
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="zb-sheet-body">
          <div className="zb-amber-banner" role="note" style={{ marginTop: 0 }}>
            <div className="zb-amber-banner-body">
              <IconShieldCheck size={16} style={{ marginTop: 1, flexShrink: 0 }} />
              <span lang={ui}>
                {ui === 'am'
                  ? 'ማሳያ ብቻ — ዛሬ 0 ብር ይከፈላል። ምንም እውነተኛ ክፍያ አይካሄድም።'
                  : 'Sandbox preview — 0 ETB charged today. No payment leaves your wallet.'}
              </span>
            </div>
          </div>

          <div className="zb-provider-grid" role="group" aria-label="Payment provider">
            <button
              type="button"
              className="zb-provider-btn"
              aria-pressed={provider === 'telebirr'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('telebirr');
              }}
            >
              <span>{t.pro.providerTelebirr}</span>
            </button>
            <button
              type="button"
              className="zb-provider-btn"
              aria-pressed={provider === 'chapa'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('chapa');
              }}
            >
              <span>{t.pro.providerChapa}</span>
            </button>
          </div>

          <div className="zb-summary-box">
            <div className="zb-summary-row">
              <span style={{ color: 'var(--zb-muted)' }}>
                {ui === 'am' ? 'እቅድ' : 'Plan'}
              </span>
              <strong>{ui === 'am' ? 'ፕሮ ማጠቃለያ (Pro Briefing)' : 'Pro Briefing'}</strong>
            </div>
            <div className="zb-summary-row">
              <span style={{ color: 'var(--zb-muted)' }}>
                {ui === 'am' ? 'የታቀደ ዋጋ' : 'Planned rate'}
              </span>
              <span>200 ETB / {ui === 'am' ? 'ወር' : 'mo'}</span>
            </div>
            <div className="zb-summary-row">
              <span style={{ color: 'var(--zb-muted)' }}>
                {ui === 'am' ? 'የክፍያ መንገድ' : 'Provider'}
              </span>
              <span>{provider === 'chapa' ? t.pro.providerChapa : t.pro.providerTelebirr}</span>
            </div>
            <div
              className="zb-summary-row"
              style={{
                paddingTop: 8,
                marginTop: 2,
                borderTop: '1px solid var(--zb-divider)',
              }}
            >
              <strong>{ui === 'am' ? 'ዛሬ የሚከፈል' : '0 ETB charged today'}</strong>
              <strong style={{ color: 'var(--zb-brand)' }}>0 ETB</strong>
            </div>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--zb-muted)' }} lang={ui}>
              {provider === 'chapa'
                ? ui === 'am'
                  ? 'ኢሜይል ወይም ስልክ (አማራጭ ሙከራ)'
                  : 'Phone or email (optional mock input)'
                : ui === 'am'
                  ? 'ስልክ ቁጥር (አማራጭ ሙከራ)'
                  : 'Telebirr phone (optional mock input)'}
            </span>
            <input
              type="text"
              className="zb-input"
              style={{ height: 46, padding: '0 12px' }}
              value={mockPhone}
              onChange={(e) => setMockPhone(e.target.value)}
              placeholder={t.pro.phonePlaceholder}
              autoComplete="off"
            />
          </label>

          <p
            style={{
              margin: 0,
              fontSize: 11.5,
              lineHeight: 1.48,
              color: 'var(--zb-muted)',
            }}
            lang={ui}
          >
            {t.pro.simulationDisclaimer}
          </p>
        </div>

        <div className="zb-sheet-footer">
          <button
            type="button"
            className="zb-btn-primary"
            style={{ flex: '1 1 auto' }}
            onClick={() => {
              triggerHaptic('success');
              onConfirm(provider);
            }}
          >
            <IconCheckCircle size={16} />
            <span lang={ui}>
              {ui === 'am' ? 'ማሳያውን አረጋግጥ (0 ብር)' : 'Confirm Simulation'}
            </span>
          </button>
          <button type="button" className="zb-btn-secondary" onClick={onClose}>
            {t.pro.cancelBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
