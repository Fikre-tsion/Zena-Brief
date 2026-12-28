'use client';

import { useEffect, useState } from 'react';
import type { ProProvider } from '@/lib/prefs';
import {
  buildReceiptFromVerify,
  loadLastReceipt,
  saveLastReceipt,
  type ChapaVerifyPayload,
  type TransactionReceipt,
} from '@/lib/receipt';
import type { Lang } from '@/lib/sources';
import { getTelegram, isTelegramContext, openExternal, triggerHaptic } from '@/lib/telegram';
import { IconArrowRight, IconBuilding, IconCheck, IconShield } from './figma/ModernIcons';
import { IconX } from './Icons';

export const PENDING_CHAPA_KEY = 'zb:chapa:pending';
const ALLOWED_CHAPA_HOSTS = new Set(['checkout.chapa.global', 'checkout.chapa.co']);

function isAllowedChapaCheckoutUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      (parsed.port === '' || parsed.port === '443') &&
      ALLOWED_CHAPA_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export interface PendingChapaTx {
  paymentReference: string;
  merchantReference: string;
  checkoutUrl: string;
  planTier: 'pro' | 'enterprise';
  amount: number;
  testMode?: boolean;
  createdAt: string;
}

interface SimulatedCheckoutSheetProps {
  open: boolean;
  ui: Lang;
  initialProvider?: ProProvider;
  planTier?: 'pro' | 'enterprise';
  userId?: string;
  firstName?: string | null;
  onConfirm: (provider: ProProvider, receipt?: TransactionReceipt) => void;
  onViewReceipt?: (receipt: TransactionReceipt) => void;
  onClose: () => void;
  onRequestTeamAccess?: () => void;
}

export function SimulatedCheckoutSheet({
  open,
  ui,
  planTier = 'pro',
  userId,
  firstName,
  onConfirm,
  onViewReceipt,
  onClose,
  onRequestTeamAccess,
}: SimulatedCheckoutSheetProps) {
  const isAm = ui === 'am';
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [pendingTx, setPendingTx] = useState<PendingChapaTx | null>(null);
  const [savedReceipt, setSavedReceipt] = useState<TransactionReceipt | null>(null);

  useEffect(() => {
    if (!open) return;
    setContact('');
    setSubmitting(false);
    setVerifying(false);
    setErrorMsg(null);
    setStatusNote(null);
    setSavedReceipt(loadLastReceipt());

    try {
      const raw = window.localStorage.getItem(PENDING_CHAPA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingChapaTx;
        if (
          parsed?.paymentReference &&
          isAllowedChapaCheckoutUrl(parsed.checkoutUrl) &&
          parsed.planTier === planTier
        ) {
          setPendingTx(parsed);
        } else {
          if (!isAllowedChapaCheckoutUrl(parsed?.checkoutUrl)) {
            try {
              window.localStorage.removeItem(PENDING_CHAPA_KEY);
            } catch {
              // Non-fatal.
            }
          }
          setPendingTx(null);
        }
      } else {
        setPendingTx(null);
      }
    } catch {
      setPendingTx(null);
    }
  }, [open, planTier]);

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
  const planRate = isEnterprise ? '9,999 ETB' : '199 ETB';

  const startChapaCheckout = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setStatusNote(null);
    setSavedReceipt(loadLastReceipt());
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

      if (
        !res.ok ||
        !data?.ok ||
        !isAllowedChapaCheckoutUrl(data.checkoutUrl) ||
        !data.paymentReference
      ) {
        throw new Error(data?.error || 'Could not start Chapa checkout.');
      }

      const nextTx: PendingChapaTx = {
        paymentReference: data.paymentReference,
        merchantReference: data.merchantReference ?? data.paymentReference,
        checkoutUrl: data.checkoutUrl.trim(),
        planTier,
        amount: data.amount ?? (isEnterprise ? 9999 : 199),
        testMode: data.testMode !== false,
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
    setSavedReceipt(loadLastReceipt());
    triggerHaptic('light');

    try {
      const res = await fetch(
        `/api/chapa/verify?ref=${encodeURIComponent(pendingTx.paymentReference)}`,
        { cache: 'no-store' },
      );
      const data = (await res.json().catch(() => null)) as (ChapaVerifyPayload & { error?: string }) | null;

      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not verify Chapa payment right now.');
      }

      if (data.paid) {
        if (
          data.amountValid !== true ||
          data.currency !== 'ETB' ||
          data.planTier !== pendingTx.planTier
        ) {
          throw new Error(
            isAm
              ? 'የክፍያው እቅድ ወይም መጠን ከተጠበቀው ጋር አይመሳሰልም።'
              : 'Verified payment plan or amount does not match this checkout.',
          );
        }
        const receipt = buildReceiptFromVerify(data, {
          planTier: pendingTx.planTier,
          amount: pendingTx.amount,
          paymentReference: pendingTx.paymentReference,
          merchantReference: pendingTx.merchantReference,
          payerName: firstName,
          payerContact: contact.trim() || null,
        });
        saveLastReceipt(receipt);
        setSavedReceipt(receipt);
        try {
          window.localStorage.removeItem(PENDING_CHAPA_KEY);
        } catch {
          // Non-fatal.
        }
        setPendingTx(null);
        triggerHaptic('success');
        onConfirm('chapa', receipt);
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
              {isAm ? 'በቻፓ በደህንነት ይክፈሉ።' : 'Secure hosted checkout powered by Chapa.'}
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
              <span style={{ color: 'var(--mute)' }}>{isAm ? 'ሁኔታ' : 'Mode'}</span>
              <span>{isAm ? 'የሙከራ ክፍያ (v2)' : 'Test checkout (v2)'}</span>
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
              <strong style={{ color: 'var(--link)', fontSize: 15 }}>{planRate} (Test)</strong>
            </div>
          </div>

          {!isEnterprise && (
            <ul className="zf-pro-bullets" aria-label={isAm ? 'የፕሮ ጥቅሞች' : 'Pro benefits'}>
              <li lang={ui}>
                <IconCheck size={14} style={{ color: 'var(--green-ink)', flexShrink: 0 }} />
                <span>
                  {isAm
                    ? 'ሙሉ FX ምት፣ የNBE መመሪያ ራዳር እና ካፒታል (15B ረቂቅ) ገበታዎች'
                    : 'Full FX Pulse, Compliance Radar & Bank Capital (15B draft) charts'}
                </span>
              </li>
              <li lang={ui}>
                <IconCheck size={14} style={{ color: 'var(--green-ink)', flexShrink: 0 }} />
                <span>
                  {isAm
                    ? 'በወር 150 የAsk AI ትንታኔ + ፈጣን FX/ካልክ መሣሪያዎች'
                    : '150 grounded Ask AI narrative turns/mo + FX tools'}
                </span>
              </li>
              <li lang={ui}>
                <IconCheck size={14} style={{ color: 'var(--green-ink)', flexShrink: 0 }} />
                <span>
                  {isAm
                    ? 'ፈጣን NBE/ECMA/ESX ማሳወቂያ እና EN/አማ ድምፅ ማጠቃለያ'
                    : 'Instant NBE/ECMA/ESX alerts & Walking Mode audio'}
                </span>
              </li>
            </ul>
          )}

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--mute)' }} lang={ui}>
              {isAm ? 'ኢሜይል ወይም ስልክ (አማራጭ)' : 'Email or phone (optional)'}
            </span>
            <input
              type="email"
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
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          {pendingTx && (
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
                  onClick={() => {
                    if (isAllowedChapaCheckoutUrl(pendingTx.checkoutUrl)) {
                      openExternal(pendingTx.checkoutUrl);
                    }
                  }}
                >
                  {isAm ? 'እንደገና ክፈት' : 'Reopen checkout'}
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

          {/* Honest disclosure driven by server testMode when known */}
          <div className="zf-checkout-note" role="note">
            <IconShield size={15} style={{ flexShrink: 0, color: 'var(--mute)' }} />
            <span lang={ui}>
              {pendingTx?.testMode === false
                ? isAm
                  ? 'ቀጥታ የቻፓ ክፍያ — ከክፍያ በኋላ የግብይት ሪፖርት / PNG ደረሰኝ ይዘጋጃል።'
                  : 'Live Chapa checkout — verified payments generate a downloadable transaction report & PNG receipt.'
                : isAm
                  ? 'የሙከራ ሁኔታ — ምንም እውነተኛ ገንዘብ አይቀነስም። ከክፍያ በኋላ የግብይት ሪፖርት / PNG ደረሰኝ ይዘጋጃል።'
                  : 'Test mode — no real money leaves any account. Verified payments generate a downloadable transaction report & PNG receipt.'}
            </span>
          </div>

          {savedReceipt && onViewReceipt && (
            <button
              type="button"
              className="zf-checkout-rail"
              style={{
                width: '100%',
                minHeight: 38,
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--link)',
              }}
              onClick={() => {
                triggerHaptic('light');
                onViewReceipt(savedReceipt);
              }}
            >
              {isAm
                ? `የመጨረሻውን የግብይት ሪፖርት ይመልከቱ (${savedReceipt.merchantReference})`
                : `View last transaction report (${savedReceipt.merchantReference})`}
            </button>
          )}
        </div>

        <div className="zb-sheet-footer" style={{ backgroundColor: 'var(--paper)', borderTopColor: 'var(--line)', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void startChapaCheckout()}
            aria-label={
              isAm
                ? `በቻፓ ${planRate} ይክፈሉ (ሙከራ)`
                : `Pay ${planRate} with Chapa (Test)`
            }
            style={{
              width: '100%',
              minHeight: 52,
              borderRadius: 999,
              border: '1px solid rgba(125, 200, 62, 0.28)',
              backgroundColor: '#112a41',
              color: '#f8fafc',
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: '-0.2px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 9,
              padding: '0 20px',
              cursor: submitting ? 'wait' : 'pointer',
              opacity: submitting ? 0.8 : 1,
              boxShadow: '0 10px 24px -10px rgba(17, 42, 65, 0.55)',
              transition: 'transform 0.16s ease, opacity 0.16s ease',
            }}
          >
            {submitting ? (
              <span lang={ui}>{isAm ? 'በመክፈት ላይ…' : 'Opening…'}</span>
            ) : (
              <>
                <span lang={ui}>{isAm ? `ይክፈሉ · ${planRate}` : `Pay ${planRate} with`}</span>
                <img
                  src="/figma/chapa-logo.png"
                  alt="Chapa"
                  width={79}
                  height={20}
                  style={{ display: 'block', height: 20, width: 'auto', objectFit: 'contain' }}
                />
                <IconArrowRight size={16} style={{ color: '#7dc83e', flexShrink: 0 }} />
              </>
            )}
          </button>

          <div className="zf-b2b-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: '1 1 auto' }}>
              <span className="zf-b2b-icon" aria-hidden="true">
                <IconBuilding size={15} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)', lineHeight: '16px' }} lang={ui}>
                  {isAm ? 'ለባንኮች፣ የሕግ ቢሮዎች እና ቡድኖች' : 'For Banks, Law Firms & Teams'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--mute)', lineHeight: '16px' }} lang={ui}>
                  {isAm ? 'ብዙ መቀመጫዎች · ስክሪንሾት ወይም ማጣቀሻ ለ@ZenaBriefBot ይላኩ' : 'Bulk seats · Send receipt or screenshot to @ZenaBriefBot'}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="zf-b2b-btn"
              onClick={() => {
                triggerHaptic('light');
                openExternal('https://t.me/ZenaBriefBot?start=b2b');
                onRequestTeamAccess?.();
              }}
            >
              {isAm ? 'የቡድን መዳረሻ' : 'Request Team Access'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
