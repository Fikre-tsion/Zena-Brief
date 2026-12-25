import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  PLAN_AMOUNTS_ETB,
  extractChapaPaymentRef,
  generateMerchantRef,
  isPaidStatus,
  sanitizeEmail,
  sanitizePhone,
  verifyChapaWebhookSignature,
} from '../src/lib/chapa';

describe('Chapa API v2 helpers & security guards (chapa.ts)', () => {
  it('extracts paymentReference strictly from HTTPS Chapa checkout hosts', () => {
    assert.equal(
      extractChapaPaymentRef('https://checkout.chapa.global/test/payment/hosted/TEST08c9ddf7ae2ac55078007964e101a188'),
      'TEST08c9ddf7ae2ac55078007964e101a188',
    );
    assert.equal(
      extractChapaPaymentRef('https://checkout.chapa.co/pay/CH0Vn2VASWCi'),
      'CH0Vn2VASWCi',
    );
    // Reject non-HTTPS, evil hosts, userinfo tricks, and malformed refs
    assert.equal(extractChapaPaymentRef('http://checkout.chapa.global/pay/TEST123456'), null);
    assert.equal(extractChapaPaymentRef('https://evil.example/pay/TEST123456'), null);
    assert.equal(extractChapaPaymentRef('https://user:pass@checkout.chapa.global/pay/TEST123456'), null);
    assert.equal(extractChapaPaymentRef('https://checkout.chapa.global/pay/short'), null);
  });

  it('generates <= 20 char alphanumeric merchant references and enforces server-side pricing', () => {
    const proRef = generateMerchantRef('pro');
    const entRef = generateMerchantRef('enterprise');
    assert.match(proRef, /^ZBP[A-Z0-9]+$/);
    assert.match(entRef, /^ZBE[A-Z0-9]+$/);
    assert.ok(proRef.length <= 20);
    assert.ok(entRef.length <= 20);
    assert.notEqual(proRef, entRef);
    assert.equal(PLAN_AMOUNTS_ETB.pro, 200);
    assert.equal(PLAN_AMOUNTS_ETB.enterprise, 10000);
  });

  it('validates webhook HMAC-SHA256 signatures in constant time and rejects tampering', () => {
    const secret = 'test-webhook-secret';
    const rawBody = JSON.stringify({ event: 'charge.success', data: { reference: 'TESTabc12345' } });
    const sig = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

    assert.equal(verifyChapaWebhookSignature(rawBody, sig, secret), true);
    assert.equal(verifyChapaWebhookSignature(rawBody + ' ', sig, secret), false);
    assert.equal(verifyChapaWebhookSignature(rawBody, sig, 'wrong-secret'), false);
    assert.equal(verifyChapaWebhookSignature(rawBody, '', secret), false);
    assert.equal(verifyChapaWebhookSignature(rawBody, 'not-hex', secret), false);
  });

  it('sanitizes emails, Ethiopian phone numbers, and paid statuses safely', () => {
    assert.equal(sanitizeEmail('User@Example.com', '123'), 'user@example.com');
    assert.equal(sanitizeEmail('bad-email', '42'), 'reader.42@zenabrief.et');
    assert.equal(sanitizePhone('0911223344'), '0911223344');
    assert.equal(sanitizePhone('+251911223344'), '+251911223344');
    assert.equal(sanitizePhone('12345'), undefined);
    assert.equal(isPaidStatus('SUCCESS'), true);
    assert.equal(isPaidStatus('succeeded'), true);
    assert.equal(isPaidStatus('PENDING'), false);
    assert.equal(isPaidStatus('FAILED'), false);
  });
});
