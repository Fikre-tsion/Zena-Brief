'use client';

import { useState } from 'react';
import {
  buildPrintableReceiptHtml,
  buildTelegramReceiptLink,
  formatReceiptAmount,
  formatReceiptText,
  formatReceiptTimestamp,
  getReceiptPlanLabel,
  sanitizeReceiptRef,
  type TransactionReceipt,
} from '@/lib/receipt';
import type { Lang } from '@/lib/sources';
import { openExternal, triggerHaptic } from '@/lib/telegram';
import { IconCheck, IconCheckCircle, IconShare, IconShield } from './figma/ModernIcons';
import { IconX } from './Icons';

interface TransactionReceiptCardProps {
  receipt: TransactionReceipt;
  ui: Lang;
  onDone: () => void;
  onToast?: (msg: string) => void;
}

async function copyPlainText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Draws a crisp 2x HiDPI editorial receipt PNG on Canvas (zero external deps). */
async function downloadReceiptPng(receipt: TransactionReceipt, ui: Lang): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const w = 720;
  const h = receipt.testMode ? 940 : 880;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.scale(scale, scale);

  // Warm editorial canvas background
  ctx.fillStyle = '#f7f5f0';
  ctx.fillRect(0, 0, w, h);

  // White receipt sheet
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e5e2dc';
  ctx.lineWidth = 2;
  const x = 44;
  const y = 44;
  const cw = w - 88;
  const ch = h - 88;
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 24);
  ctx.fill();
  ctx.stroke();

  // Header
  ctx.fillStyle = '#141413';
  ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Zena Brief', x + 40, y + 72);

  // Status pill
  const badgeText = receipt.paid ? (receipt.testMode ? 'VERIFIED · TEST' : 'VERIFIED') : receipt.status;
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const bw = Math.max(120, ctx.measureText(badgeText).width + 32);
  ctx.fillStyle = receipt.testMode ? '#fef3c7' : '#e8f7ee';
  ctx.beginPath();
  ctx.roundRect(x + cw - 40 - bw, y + 44, bw, 36, 18);
  ctx.fill();
  ctx.fillStyle = receipt.testMode ? '#92400e' : '#11643c';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, x + cw - 40 - bw / 2, y + 67);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#ebe8e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 40, y + 104);
  ctx.lineTo(x + cw - 40, y + 104);
  ctx.stroke();

  let cursorY = y + 140;

  if (receipt.testMode) {
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x + 40, cursorY - 18, cw - 80, 50, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      ui === 'am'
        ? 'TEST MODE · 0 እውነተኛ ብር ተቀንሷል (Chapa Sandbox)'
        : 'TEST MODE · 0 real ETB charged (Chapa v2 Sandbox)',
      x + 58,
      cursorY + 12,
    );
    cursorY += 74;
  }

  // Amount & plan
  ctx.fillStyle = '#141413';
  ctx.font = '800 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(formatReceiptAmount(receipt.amount, receipt.currency), x + 40, cursorY + 34);
  ctx.fillStyle = '#625f58';
  ctx.font = '500 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${getReceiptPlanLabel(receipt.planTier, ui)} · Chapa v2`, x + 40, cursorY + 68);
  cursorY += 112;

  const rows: Array<[string, string]> = [
    ['Status', receipt.paid ? 'VERIFIED (PAID)' : receipt.status],
    ['Payment Ref', receipt.paymentReference],
    ['Merchant Ref', receipt.merchantReference],
    ...(receipt.paymentMethod ? [['Method', receipt.paymentMethod] as [string, string]] : []),
    ...(receipt.serviceFee > 0 ? [['Service Fee', formatReceiptAmount(receipt.serviceFee, receipt.currency)] as [string, string]] : []),
    ...(receipt.payerLabel ? [['Account', receipt.payerLabel] as [string, string]] : []),
    ...(receipt.payerContactMasked ? [['Contact', receipt.payerContactMasked] as [string, string]] : []),
    ['Verified At', formatReceiptTimestamp(receipt.verifiedAt)],
  ];

  for (const [label, value] of rows) {
    ctx.fillStyle = '#625f58';
    ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(label, x + 40, cursorY);

    ctx.fillStyle = '#141413';
    ctx.font = '600 15.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    const clipped = value.length > 32 ? `${value.slice(0, 16)}…${value.slice(-12)}` : value;
    ctx.fillText(clipped, x + cw - 40, cursorY);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#efece6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 40, cursorY + 18);
    ctx.lineTo(x + cw - 40, cursorY + 18);
    ctx.stroke();
    cursorY += 54;
  }

  // Footer
  ctx.fillStyle = '#625f58';
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Send this receipt or screenshot to @ZenaBriefBot for B2B review.', x + 40, y + ch - 46);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      triggerBlobDownload(blob, `zena-brief-receipt-${sanitizeReceiptRef(receipt.merchantReference)}.png`);
      resolve(true);
    }, 'image/png');
  });
}

export function TransactionReceiptCard({
  receipt,
  ui,
  onDone,
  onToast,
}: TransactionReceiptCardProps) {
  const isAm = ui === 'am';
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleCopy = async () => {
    triggerHaptic('light');
    const ok = await copyPlainText(formatReceiptText(receipt, ui));
    if (ok) {
      setCopied(true);
      onToast?.(isAm ? 'የግብይት ሪፖርት ተቀድቷል' : 'Transaction report copied');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      onToast?.(isAm ? 'መቅዳት አልተቻለም' : 'Could not copy report');
    }
  };

  const handleDownloadPng = async () => {
    setDownloading(true);
    triggerHaptic('light');
    const ok = await downloadReceiptPng(receipt, ui);
    setDownloading(false);
    if (ok) {
      onToast?.(isAm ? 'የደረሰኝ ምስል ወርዷል' : 'Receipt image saved (.png)');
    } else {
      handleDownloadHtml();
    }
  };

  const handleDownloadHtml = () => {
    triggerHaptic('light');
    const html = buildPrintableReceiptHtml(receipt, ui);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, `zena-brief-receipt-${sanitizeReceiptRef(receipt.merchantReference)}.html`);
    onToast?.(isAm ? 'ሊታተም የሚችል ሪፖርት ወርዷል' : 'Printable report saved (.html)');
  };

  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: isAm ? 'እቅድ' : 'Plan', value: getReceiptPlanLabel(receipt.planTier, ui) },
    {
      label: isAm ? 'ሁኔታ' : 'Status',
      value: receipt.paid ? (isAm ? 'ተረጋግጧል (PAID)' : 'VERIFIED (PAID)') : receipt.status,
    },
    { label: isAm ? 'የቻፓ ማጣቀሻ' : 'Payment Ref', value: receipt.paymentReference, mono: true },
    { label: isAm ? 'የነጋዴ ማጣቀሻ' : 'Merchant Ref', value: receipt.merchantReference, mono: true },
    ...(receipt.paymentMethod
      ? [{ label: isAm ? 'የክፍያ ዘዴ' : 'Method', value: receipt.paymentMethod }]
      : []),
    ...(receipt.serviceFee > 0
      ? [{ label: isAm ? 'የአገልግሎት ክፍያ' : 'Service fee', value: formatReceiptAmount(receipt.serviceFee, receipt.currency) }]
      : []),
    ...(receipt.payerContactMasked
      ? [{ label: isAm ? 'እውቂያ' : 'Contact', value: receipt.payerContactMasked, mono: true }]
      : []),
    { label: isAm ? 'የተረጋገጠበት ጊዜ' : 'Verified at', value: formatReceiptTimestamp(receipt.verifiedAt) },
  ];

  return (
    <div
      className="zb-sheet-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDone();
      }}
    >
      <div
        className="zb-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zb-receipt-title"
        style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="zb-sheet-grabber" aria-hidden="true" />

        <div className="zb-sheet-header" style={{ borderBottomColor: 'var(--line)' }}>
          <div>
            <h2 id="zb-receipt-title" className="zb-sheet-title" style={{ color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 7 }} lang={ui}>
              <IconCheckCircle size={18} style={{ color: 'var(--green-ink)', flexShrink: 0 }} />
              <span>{isAm ? 'የግብይት ሪፖርት' : 'Transaction report'}</span>
            </h2>
            <p className="zb-sheet-subtitle" style={{ color: 'var(--mute)' }} lang={ui}>
              {isAm ? 'በChapa v2 ሰርቨር የተረጋገጠ ደረሰኝ' : 'Server-verified receipt via Chapa v2'}
            </p>
          </div>
          <button
            type="button"
            className="zb-icon-btn"
            style={{ backgroundColor: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            aria-label={isAm ? 'ዝጋ' : 'Close'}
            onClick={onDone}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="zb-sheet-body" style={{ gap: 12 }}>
          {receipt.testMode && (
            <div
              role="note"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 11px',
                borderRadius: 10,
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                color: '#92400e',
                fontSize: 12,
                fontWeight: 600,
                lineHeight: '17px',
              }}
            >
              <IconShield size={14} style={{ flexShrink: 0 }} />
              <span lang={ui}>
                {isAm
                  ? 'የሙከራ ሁኔታ (Chapa Sandbox) — ምንም እውነተኛ ገንዘብ አልተቀነሰም።'
                  : 'TEST MODE (Chapa Sandbox) — 0 real ETB charged.'}
              </span>
            </div>
          )}

          <div
            className="zb-summary-box"
            style={{ backgroundColor: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)', gap: 8 }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
              <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.8px', color: 'var(--ink)' }}>
                {formatReceiptAmount(receipt.amount, receipt.currency)}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: 999,
                  backgroundColor: receipt.testMode ? '#fef3c7' : '#e8f7ee',
                  color: receipt.testMode ? '#92400e' : '#11643c',
                }}
              >
                {receipt.paid ? (receipt.testMode ? 'VERIFIED · TEST' : 'VERIFIED') : receipt.status}
              </span>
            </div>

            {rows.map((row) => (
              <div key={row.label} className="zb-summary-row" style={{ gap: 10, alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--mute)', flexShrink: 0, fontSize: 12.5 }}>{row.label}</span>
                <span
                  style={{
                    color: 'var(--ink)',
                    fontWeight: 600,
                    textAlign: 'right',
                    wordBreak: 'break-all',
                    fontSize: row.mono ? 11.5 : 12.5,
                    fontFamily: row.mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
                  }}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="zf-checkout-rail"
              style={{ minHeight: 42, alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}
              onClick={() => void handleCopy()}
            >
              {copied ? <IconCheck size={14} style={{ color: 'var(--green-ink)' }} /> : null}
              <span lang={ui}>{copied ? (isAm ? 'ተቀድቷል' : 'Copied') : isAm ? 'ሪፖርት ቅዳ' : 'Copy report'}</span>
            </button>
            <button
              type="button"
              className="zf-checkout-rail"
              disabled={downloading}
              style={{ minHeight: 42, alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}
              onClick={() => void handleDownloadPng()}
            >
              <span lang={ui}>{downloading ? (isAm ? 'በማዘጋጀት ላይ…' : 'Saving…') : isAm ? 'ምስል አውርድ' : 'Save PNG'}</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="zf-checkout-rail"
              style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600, color: 'var(--body)' }}
              onClick={handleDownloadHtml}
            >
              <span lang={ui}>{isAm ? 'ሊታተም የሚችል HTML' : 'Printable report'}</span>
            </button>
            <button
              type="button"
              className="zf-checkout-rail"
              style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--link)' }}
              onClick={() => {
                triggerHaptic('light');
                openExternal(buildTelegramReceiptLink(receipt));
                onToast?.(isAm ? 'ወደ @ZenaBriefBot በመክፈት ላይ…' : 'Opening @ZenaBriefBot…');
              }}
            >
              <IconShare size={13} />
              <span lang={ui}>{isAm ? 'ለቦቱ ላክ' : 'Send to bot'}</span>
            </button>
          </div>
        </div>

        <div className="zb-sheet-footer" style={{ backgroundColor: 'var(--paper)', borderTopColor: 'var(--line)' }}>
          <button
            type="button"
            className="zf-dark-btn"
            style={{ width: '100%' }}
            onClick={() => {
              triggerHaptic('light');
              onDone();
            }}
          >
            {isAm ? 'ጨርስ — ወደ ዜና ብሪፍ' : 'Done — Back to Zena Brief'}
          </button>
        </div>
      </div>
    </div>
  );
}
