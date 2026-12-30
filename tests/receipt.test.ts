import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPrintableReceiptHtml,
  buildReceiptFromVerify,
  buildTelegramReceiptLink,
  buildTelegramShareReceiptUrl,
  escapeHtml,
  formatReceiptAmount,
  formatReceiptText,
  isValidReceipt,
  maskContact,
  maskEmail,
  maskPhone,
  sanitizeReceiptRef,
} from '../src/lib/receipt';

describe('Chapa v2 transaction receipt & report helpers (receipt.ts)', () => {
  it('masks emails and Ethiopian phone numbers to prevent PII leaks in exported reports', () => {
    assert.equal(maskEmail('fikretsion@zenabrief.et'), 'fi***@zenabrief.et');
    assert.equal(maskEmail('a@b.et'), 'a***@b.et');
    assert.equal(maskEmail('ab@b.et'), 'a***@b.et');
    assert.equal(maskPhone('+251911223344'), '+251 ***3344');
    assert.equal(maskPhone('0911223344'), '09***3344');
    assert.equal(maskContact('user@example.com'), 'us***@example.com');
    assert.equal(maskContact('   '), undefined);
  });

  it('builds validated receipts and fails honest on testMode when omitted', () => {
    const receipt = buildReceiptFromVerify(
      {
        ok: true,
        paid: true,
        status: 'PAID',
        planTier: 'pro',
        amount: 199,
        currency: 'ETB',
        serviceFee: 4.5,
        paymentReference: 'TEST08c9ddf7ae2ac55078007964e101a188',
        merchantReference: 'ZBP1234ABCD',
        paymentMethod: 'telebirr',
        verifiedAt: '2026-12-28T15:00:00.000Z',
      },
      {
        payerName: 'Fikre',
        payerContact: 'fikre@zenabrief.et',
      },
    );

    assert.equal(isValidReceipt(receipt), true);
    assert.equal(receipt.testMode, true, 'must default to testMode when server omits flag');
    assert.equal(receipt.amount, 199);
    assert.equal(receipt.serviceFee, 4.5);
    assert.equal(receipt.payerContactMasked, 'fi***@zenabrief.et');
    assert.equal(formatReceiptAmount(receipt.amount), '199 ETB');
    assert.equal(formatReceiptAmount(receipt.serviceFee), '4.50 ETB');

    assert.equal(sanitizeReceiptRef('bad<script>'), 'unknown-ref');
    assert.equal(sanitizeReceiptRef('A'.repeat(57)), 'unknown-ref');
    assert.equal(isValidReceipt({ ...receipt, paymentReference: 'short' }), false);
    assert.equal(isValidReceipt({ ...receipt, amount: -5 }), false);
    assert.equal(isValidReceipt({ ...receipt, payerContactMasked: 'raw@email.com' }), false);
    // Server-verified planTier must always beat client fallback.
    const noEscalation = buildReceiptFromVerify(
      { paid: true, status: 'PAID', planTier: 'pro', amount: 199, paymentReference: 'TESTREF12345678', merchantReference: 'ZBP12345678' },
      { planTier: 'enterprise' },
    );
    assert.equal(noEscalation.planTier, 'pro');
  });

  it('formats plain-text transaction reports with honest Test Mode disclosure and Telegram bot links', () => {
    const receipt = buildReceiptFromVerify(
      {
        paid: true,
        status: 'PAID',
        planTier: 'enterprise',
        amount: 9999,
        paymentReference: 'TESTENT1234567890',
        merchantReference: 'ZBE1234567890',
        testMode: true,
        verifiedAt: '2026-12-28T15:00:00.000Z',
      },
      { payerContact: '+251911223344' },
    );

    const textEn = formatReceiptText(receipt, 'en');
    assert.match(textEn, /TEST MODE \(0 real ETB charged\)/);
    assert.match(textEn, /9,999 ETB/);
    assert.match(textEn, /ZBE1234567890/);
    assert.match(textEn, /\+251 \*\*\*3344/);
    assert.doesNotMatch(textEn, /911223344/, 'full phone number must never appear');
    assert.match(textEn, /@ZenaBriefBot/);

    const botLink = buildTelegramReceiptLink(receipt);
    assert.equal(botLink, 'https://t.me/ZenaBriefBot?start=receipt_ZBE1234567890');

    const shareUrl = buildTelegramShareReceiptUrl(receipt, 'en');
    assert.match(shareUrl, /^https:\/\/t\.me\/share\/url\?/);
    assert.doesNotMatch(shareUrl, /3344/, 'share URL must omit masked contact info too');
    assert.match(decodeURIComponent(shareUrl), /TEST MODE/);
  });

  it('strictly escapes HTML in printable receipt reports to prevent XSS', () => {
    assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

    const xssReceipt = buildReceiptFromVerify(
      {
        paid: true,
        status: '<img src=x onerror=alert(1)>',
        planTier: 'pro',
        amount: 199,
        paymentReference: 'TESTSAFE12345678',
        merchantReference: 'ZBP12345678',
        paymentMethod: '<b>card</b>',
        testMode: true,
        verifiedAt: '2026-12-28T15:00:00.000Z',
      },
      { payerName: '<script>evil()</script>' },
    );

    const html = buildPrintableReceiptHtml(xssReceipt, 'en');
    assert.doesNotMatch(html, /<script>/i, 'no raw script tags permitted in printable HTML');
    assert.doesNotMatch(html, /<img src=x/i, 'injected img tags must be escaped');
    assert.match(html, /&lt;script&gt;evil\(\)&lt;\/script&gt;/);
    assert.match(html, /Content-Security-Policy/);
    assert.match(html, /TEST MODE \(Chapa v2 Sandbox\)/);
  });
});
