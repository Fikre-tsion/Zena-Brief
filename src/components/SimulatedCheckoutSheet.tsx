'use client';

import { useEffect, useState } from 'react';
import type { ProProvider } from '@/lib/prefs';
import type { Lang } from '@/lib/sources';
import { getTelegram, isTelegramContext, openExternal, triggerHaptic } from '@/lib/telegram';
import { IconArrowRight, IconCheckCircle, IconShield } from './figma/ModernIcons';
import { IconX } from './Icons';

export const PENDING_CHAPA_KEY = 'zb:chapa:pending';

export interface PendingChapaTx {
  paymentReference: string;
  merchantReference: string;
  checkoutUrl: string;
  planTier: 'pro' | 'enterprise';
  amount: number;
  createdAt: string;
}

interface SimulatedCheckoutSheetProps {
  open: boolean;
  ui: Lang;
  initialProvider: ProProvider;
  planTier?: 'pro' | 'enterprise';
  userId?: string;
  firstName?: string | null;
  onConfirm: (provider: ProProvider) => void;
  onClose: () => void;
}

export function SimulatedCheckoutSheet({
  open,
  ui,
  initialProvider,
  planTier = 'pro',
  userId,
  firstName,
  onConfirm,
  onClose,
}: SimulatedCheckoutSheetProps) {
  const isAm = ui === 'am';
  const [provider, setProvider] = useState<ProProvider>(initialProvider);
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [pendingTx, setPendingTx] = useState<PendingChapaTx | null>(null);

  useEffect(() => {
    if (!open) return;
    setProvider(initialProvider);
    setContact('');
    setSubmitting(false);
    setVerifying(false);
    setErrorMsg(null);
    setStatusNote(null);

    try {
      const raw = window.localStorage.getItem(PENDING_CHAPA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingChapaTx;
        if (parsed?.paymentReference && parsed?.checkoutUrl && parsed.planTier === planTier) {
          setPendingTx(parsed);
        } else {
          setPendingTx(null);
        }
      } else {
        setPendingTx(null);
      }
    } catch {
      setPendingTx(null);
    }
  }, [initialProvider, open, planTier]);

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
  const isChapa = provider === 'chapa';
  const planName = isEnterprise
    ? isAm
      ? 'ኢንተርፕራይዝ መከታተያ'
      : 'Enterprise Monitor'
    : isAm
      ? 'ፕሮ ማጠቃለያ'
      : 'Pro Briefing';
  const planRate = isEnterprise ? '10,000 ETB' : '200 ETB';

  const startChapaCheckout = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setStatusNote(null);
    triggerHaptic('medium');

    const trimmed = contact.trim();
    const isEmail = trimmed.includes('@');
    const payload = {
      planTier,
      ...(isEmail ? { email: trimmed } : trimmed ? { phone: trimmed } : {}),
      ...(userId ? { userId } : {}),
      ...(firstName ? { firstName } : {}),
    };

    try {
      const res = await fetch('/api/chapa/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        checkoutUrl?: string;
        paymentReference?: string;
        merchantReference?: string;
        amount?: number;
        testMode?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.checkoutUrl || !data.paymentReference) {
        throw new Error(data?.error || 'Could not start Chapa checkout.');
      }

      const nextTx: PendingChapaTx = {
        paymentReference: data.paymentReference,
        merchantReference: data.merchantReference ?? data.paymentReference,
        checkoutUrl: data.checkoutUrl,
        planTier,
        amount: data.amount ?? (isEnterprise ? 10000 : 200),
        createdAt: new Date().toISOString(),
      };

      try {
        window.localStorage.setItem(PENDING_CHAPA_KEY, JSON.stringify(nextTx));
      } catch {
        // Ignore restricted WebView storage errors.
      }
      setPendingTx(nextTx);
      setStatusNote(
        isAm
          ? 'የቻፓ የሙከራ ገጽ ተዘጋጅቷል። ክፍያውን ካጠናቀቁ በኋላ ከታች «ክፍያ አረጋግጥ» ይጫኑ።'
          : 'Chapa test checkout opened. Complete the test payment, then tap Verify payment below.',
      );

      const tg = getTelegram();
      if (tg && isTelegramContext(tg)) {
        openExternal(data.checkoutUrl);
      } else {
        window.location.assign(data.checkoutUrl);
      }
    } catch (err) {
      triggerHaptic('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAm
            ? 'የቻፓ ክፍያ ማስጀመር አልተቻለም። እባክዎ እንደገና ይሞክሩ።'
            : 'Could not start Chapa checkout. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const verifyPendingChapa = async () => {
    if (!pendingTx) return;
    setVerifying(true);
    setErrorMsg(null);
    setStatusNote(null);
    triggerHaptic('light');

    try {
      const res = await fetch(
        `/api/chapa/verify?ref=${encodeURIComponent(pendingTx.paymentReference)}`,
        { cache: 'no-store' },
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        paid?: boolean;
        status?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not verify Chapa payment right now.');
      }

      if (data.paid) {
        try {
          window.localStorage.removeItem(PENDING_CHAPA_KEY);
        } catch {
          // Non-fatal.
        }
        setPendingTx(null);
        triggerHaptic('success');
        onConfirm('chapa');
        return;
      }

      setStatusNote(
        isAm
          ? `ሁኔታ፡ ${data.status ?? 'PENDING'} — ክፍያው ገና አልተጠናቀቀም። የቻፓ ገጹን ጨርሰው እንደገና ያረጋግጡ።`
          : `Status: ${data.status ?? 'PENDING'} — payment is not completed yet. Finish Chapa checkout and verify again.`,
      );
    } catch (err) {
      triggerHaptic('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAm
            ? 'ማረጋገጥ አልተቻለም።'
            : 'Verification failed. Please try again.',
      );
    } finally {
      setVerifying(false);
    }
  };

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
              aria-pressed={provider === 'chapa'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('chapa');
                setErrorMsg(null);
                setStatusNote(null);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: '#16845b' }} />
                <span>{isAm ? 'ቻፓ (Chapa)' : 'Chapa'}</span>
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)', paddingLeft: 13 }}>
                {isAm ? 'v2 የሙከራ ክፍያ' : 'v2 test checkout'}
              </span>
            </button>

            <button
              type="button"
              className="zf-checkout-rail"
              aria-pressed={provider === 'telebirr'}
              onClick={() => {
                triggerHaptic('select');
                setProvider('telebirr');
                setErrorMsg(null);
                setStatusNote(null);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: '#d99100' }} />
                <span>{isAm ? 'ቴሌብር (Telebirr)' : 'Telebirr'}</span>
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--mute)', paddingLeft: 13 }}>
                {isAm ? 'ቀዳሚ ተደራሽነት' : 'Preview rail'}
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
              <span>{isChapa ? 'Chapa v2 (Test)' : 'Telebirr (Preview)'}</span>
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
              <strong style={{ color: 'var(--link)', fontSize: 15 }}>
                {isChapa ? `${planRate} (Test)` : '0 ETB'}
              </strong>
            </div>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }} lang={ui}>
              {isChapa
                ? isAm
                  ? 'ኢሜይል ወይም ስልክ (አማራጭ)'
                  : 'Email or phone (optional)'
                : isAm
                  ? 'የቴሌብር ስልክ ቁጥር (አማራጭ)'
                  : 'Telebirr phone (optional)'}
            </span>
            <input
              type={isChapa ? 'email' : 'text'}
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
              placeholder={isChapa ? 'you@example.com' : '09XX XXX XXX'}
              autoComplete={isChapa ? 'email' : 'off'}
            />
          </label>

          {isChapa && pendingTx && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: 12,
                borderRadius: 12,
                backgroundColor: 'var(--card)',
                border: '1px solid var(--line)',
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--mute)' }}>
                {isAm ? 'በመጠባበቅ ላይ ያለ ትዕዛዝ፡ ' : 'Pending test payment: '}
                <strong style={{ color: 'var(--ink)' }}>{pendingTx.merchantReference}</strong>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="zf-checkout-rail"
                  style={{ flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', fontSize: 12.5, fontWeight: 700 }}
                  onClick={() => openExternal(pendingTx.checkoutUrl)}
                >
                  {isAm ? 'ቻፓን እንደገና ክፈት' : 'Reopen Chapa'}
                </button>
                <button
                  type="button"
                  className="zf-checkout-rail"
                  disabled={verifying}
                  style={{
                    flex: 1,
                    minHeight: 38,
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: 'var(--green-ink)',
                  }}
                  onClick={() => void verifyPendingChapa()}
                >
                  {verifying
                    ? isAm
                      ? 'በማረጋገጥ ላይ…'
                      : 'Verifying…'
                    : isAm
                      ? 'ክፍያ አረጋግጥ'
                      : 'Verify payment'}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              style={{
                fontSize: 12.5,
                lineHeight: '18px',
                color: '#b42318',
                backgroundColor: '#fef3f2',
                border: '1px solid #fecdca',
                borderRadius: 10,
                padding: '9px 11px',
              }}
            >
              {errorMsg}
            </div>
          )}

          {statusNote && (
            <div
              role="status"
              style={{
                fontSize: 12.5,
                lineHeight: '18px',
                color: 'var(--body)',
                backgroundColor: 'var(--soft)',
                border: '1px solid var(--line)',
                borderRadius: 10,
                padding: '9px 11px',
              }}
            >
              {statusNote}
            </div>
          )}

          {/* Honest disclosure */}
          <div className="zf-checkout-note" role="note">
            <IconShield size={15} style={{ flexShrink: 0, color: 'var(--mute)' }} />
            <span lang={ui}>
              {isChapa
                ? isAm
                  ? 'Chapa v2 የሙከራ ሁኔታ — ምንም እውነተኛ ገንዘብ አይቀነስም። ክፍያው በሰርቨር በኩል ይረጋገጣል።'
                  : 'Chapa v2 test mode — no real money leaves any account. Status is verified server-side via Chapa API.'
                : isAm
                  ? 'ቀዳሚ ተደራሽነት · የቴሌብር ሙከራ — ዛሬ 0 ብር ይከፈላል።'
                  : 'Early access · Telebirr preview — 0 ETB charged today.'}
            </span>
          </div>
        </div>

        <div className="zb-sheet-footer" style={{ backgroundColor: 'var(--paper)', borderTopColor: 'var(--line)' }}>
          {isChapa ? (
            <button
              type="button"
              className="zf-plan-hero-cta"
              disabled={submitting}
              style={{ minHeight: 48, flex: '1 1 auto', fontSize: 14.5 }}
              onClick={() => void startChapaCheckout()}
            >
              <span lang={ui}>
                {submitting
                  ? isAm
                    ? 'ቻፓ በመክፈት ላይ…'
                    : 'Opening Chapa…'
                  : isAm
                    ? `በቻፓ ይክፈሉ · ${planRate} (ሙከራ)`
                    : `Pay ${planRate} via Chapa (Test)`}
              </span>
              {!submitting && <IconArrowRight size={16} />}
            </button>
          ) : (
            <button
              type="button"
              className="zf-plan-hero-cta"
              style={{ minHeight: 48, flex: '1 1 auto', fontSize: 14.5 }}
              onClick={() => {
                triggerHaptic('success');
                onConfirm('telebirr');
              }}
            >
              <IconCheckCircle size={16} />
              <span lang={ui}>
                {isAm ? 'ቀዳሚ ተደራሽነት አንቃ (0 ብር)' : 'Activate Early Access (0 ETB)'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
