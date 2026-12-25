'use client';

import { useEffect, useState } from 'react';
import type { ProProvider } from '@/lib/prefs';
import type { Lang } from '@/lib/sources';
import { triggerHaptic } from '@/lib/telegram';
import { IconCheckCircle, IconShield } from './figma/ModernIcons';
import { IconX } from './Icons';

interface SimulatedCheckoutSheetProps {
  open: boolean;
  ui: Lang;
  initialProvider: ProProvider;
  planTier?: 'pro' | 'enterprise';
  onConfirm: (provider: ProProvider) => void;
  onClose: () => void;
}

export function SimulatedCheckoutSheet({
  open,
  ui,
  initialProvider,
  planTier = 'pro',
  onConfirm,
  onClose,
}: SimulatedCheckoutSheetProps) {
  const isAm = ui === 'am';
  const [provider, setProvider] = useState<ProProvider>(initialProvider);
  const [contact, setContact] = useState('');

  useEffect(() => {
    if (open) {
      setProvider(initialProvider);
      setContact('');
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

  const isEnterprise = planTier === 'enterprise';
  const planName = isEnterprise
    ? isAm
      ? 'ኢንተርፕራይዝ መከታተያ'
      : 'Enterprise Monitor'
    : isAm
      ? 'ፕሮ ማጠቃለያ'
      : 'Pro Briefing';
  const planRate = isEnterprise ? '10,000 ETB' : '200 ETB';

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
        style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="zb-sheet-grabber" aria-hidden="true" />

        <div className="zb-sheet-header" style={{ borderBottomColor: 'var(--line)' }}>
          <div>
            <h2 id="zb-checkout-title" className="zb-sheet-title" style={{ color: 'var(--ink)' }} lang={ui}>
              {isAm ? 'ክፍያ ይጨርሱ' : 'Complete checkout'}
            </h2>
            <p className="zb-sheet-subtitle" style={{ color: 'var(--mute)' }} lang={ui}>
              {isAm ? 'የሚፈልጉትን የኢትዮጵያ ክፍያ ዘዴ ይምረጡ።' : 'Choose your Ethiopian payment rail.'}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-btn"
            style={{ backgroundColor: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            aria-label={isAm ? 'ዝጋ' : 'Close'}
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="zb-sheet-body" style={{ gap: 12 }}>
          {/* Payment Rails */}
          <div className="zb-provider-grid" role="group" aria-label={isAm ? 'የክፍያ ዘዴ' : 'Payment provider'}>
            <button
              type="button"
              className="zf-checkout-rail"
              aria-pressed={provider === 'telebirr'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('telebirr');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: '#16845b' }} />
                <span>{isAm ? 'ቴሌብር (Telebirr)' : 'Telebirr'}</span>
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)', paddingLeft: 13 }}>
                {isAm ? 'ሞባይል ዋሌት' : 'Mobile wallet'}
              </span>
            </button>

            <button
              type="button"
              className="zf-checkout-rail"
              aria-pressed={provider === 'chapa'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('chapa');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: '#d99100' }} />
                <span>{isAm ? 'ቻፓ (Chapa)' : 'Chapa'}</span>
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)', paddingLeft: 13 }}>
                {isAm ? 'CBE Birr · ካርዶች' : 'CBE Birr · Cards'}
              </span>
            </button>
          </div>

          {/* Crisp Summary Card */}
          <div
            className="zb-summary-box"
            style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <div className="zb-summary-row">
              <span style={{ color: 'var(--mute)' }}>{isAm ? 'እቅድ' : 'Plan'}</span>
              <strong>{planName}</strong>
            </div>
            <div className="zb-summary-row">
              <span style={{ color: 'var(--mute)' }}>{isAm ? 'ወርሃዊ ዋጋ' : 'Monthly rate'}</span>
              <span>
                {planRate} / {isAm ? 'ወር' : 'mo'}
              </span>
            </div>
            <div className="zb-summary-row">
              <span style={{ color: 'var(--mute)' }}>{isAm ? 'የክፍያ ዘዴ' : 'Provider'}</span>
              <span>{provider === 'chapa' ? 'Chapa' : 'Telebirr'}</span>
            </div>
            <div
              className="zb-summary-row"
              style={{
                paddingTop: 9,
                marginTop: 3,
                borderTop: '1px solid var(--line)',
              }}
            >
              <strong>{isAm ? 'ዛሬ የሚከፈል' : 'Due today'}</strong>
              <strong style={{ color: 'var(--link)', fontSize: 15 }}>0 ETB</strong>
            </div>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }} lang={ui}>
              {provider === 'chapa'
                ? isAm
                  ? 'ስልክ ወይም ኢሜይል (አማራጭ)'
                  : 'Phone or email (optional)'
                : isAm
                  ? 'የቴሌብር ስልክ ቁጥር (አማራጭ)'
                  : 'Telebirr phone (optional)'}
            </span>
            <input
              type="text"
              className="zb-input"
              style={{
                height: 46,
                padding: '0 13px',
                borderRadius: 12,
                backgroundColor: 'var(--card)',
                borderColor: 'var(--stroke)',
                color: 'var(--ink)',
              }}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={provider === 'chapa' ? 'name@company.com / 09XX...' : '09XX XXX XXX'}
              autoComplete="off"
            />
          </label>

          {/* Clean, honest sandbox notice (no yellow alarm box, no "demo" word) */}
          <div className="zf-checkout-note" role="note">
            <IconShield size={15} style={{ flexShrink: 0, color: 'var(--mute)' }} />
            <span lang={ui}>
              {isAm
                ? 'ቀዳሚ ተደራሽነት · የሙከራ ክፍያ — ዛሬ 0 ብር ይከፈላል። ምንም ገንዘብ ከዋሌትዎ አይቀነስም።'
                : 'Early access · Sandbox checkout — 0 ETB charged today. Live billing verifies Telegram initData HMAC on the server.'}
            </span>
          </div>
        </div>

        <div className="zb-sheet-footer" style={{ backgroundColor: 'var(--paper)', borderTopColor: 'var(--line)' }}>
          <button
            type="button"
            className="zf-plan-hero-cta"
            style={{ minHeight: 48, flex: '1 1 auto', fontSize: 14.5 }}
            onClick={() => {
              triggerHaptic('success');
              onConfirm(provider);
            }}
          >
            <IconCheckCircle size={16} />
            <span lang={ui}>
              {isAm ? 'ቀዳሚ ተደራሽነት አንቃ (0 ብር)' : 'Activate Early Access (0 ETB)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
