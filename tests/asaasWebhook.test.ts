import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUBSCRIPTION_PRICE_BRL,
  evaluateVerifiedAsaasPayment,
  evaluateWebhookToken,
  safeEqual,
} from '../lib/asaasWebhook';

describe('safeEqual / evaluateWebhookToken', () => {
  it('comparação em tempo constante acerta igual e diferente', () => {
    assert.equal(safeEqual('segredo', 'segredo'), true);
    assert.equal(safeEqual('segredo', 'outro'), false);
    assert.equal(safeEqual('segredo', 'segredo-maior'), false);
    assert.equal(safeEqual('', ''), true);
  });
  it('token configurado precisa bater', () => {
    assert.deepEqual(
      evaluateWebhookToken({ received: 'abc', configured: 'abc', nodeEnv: 'production' }),
      { ok: true },
    );
    const bad = evaluateWebhookToken({ received: 'xyz', configured: 'abc', nodeEnv: 'production' });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.status, 401);
  });
  it('sem token: produção rejeita, desenvolvimento aceita', () => {
    const prod = evaluateWebhookToken({ received: '', configured: undefined, nodeEnv: 'production' });
    assert.equal(prod.ok, false);
    if (!prod.ok) assert.equal(prod.status, 500);
    assert.deepEqual(
      evaluateWebhookToken({ received: '', configured: undefined, nodeEnv: 'development' }),
      { ok: true },
    );
  });
});

describe('evaluateVerifiedAsaasPayment', () => {
  const NOW = new Date('2026-12-27T12:00:00Z');
  const paid = {
    id: 'pay_123',
    status: 'CONFIRMED',
    value: SUBSCRIPTION_PRICE_BRL,
    externalReference: 'user-1',
  };

  it('pagamento confirmado ativa por 30 dias', () => {
    const decision = evaluateVerifiedAsaasPayment({
      eventType: 'PAYMENT_CONFIRMED', payment: paid, now: NOW,
    });
    assert.equal(decision.action, 'activate');
    if (decision.action === 'activate') {
      assert.equal(decision.userId, 'user-1');
      assert.equal(decision.paymentId, 'pay_123');
      const days = (new Date(decision.expiryIso).getTime() - NOW.getTime()) / 86_400_000;
      assert.equal(Math.round(days), 30);
    }
  });
  it('PAYMENT_RECEIVED também ativa', () => {
    const decision = evaluateVerifiedAsaasPayment({
      eventType: 'PAYMENT_RECEIVED',
      payment: { ...paid, status: 'RECEIVED' },
      now: NOW,
    });
    assert.equal(decision.action, 'activate');
  });
  it('evento não relacionado é ignorado', () => {
    assert.deepEqual(
      evaluateVerifiedAsaasPayment({ eventType: 'PAYMENT_CREATED', payment: paid, now: NOW }),
      { action: 'ignore', reason: 'unsupported-event' },
    );
  });
  it('sem payment.id é erro 400', () => {
    const decision = evaluateVerifiedAsaasPayment({
      eventType: 'PAYMENT_CONFIRMED', payment: { status: 'CONFIRMED' }, now: NOW,
    });
    assert.equal(decision.action, 'error');
    if (decision.action === 'error') assert.equal(decision.status, 400);
  });
  it('status não confirmado na fonte é ignorado (webhook forjado)', () => {
    assert.deepEqual(
      evaluateVerifiedAsaasPayment({
        eventType: 'PAYMENT_CONFIRMED',
        payment: { ...paid, status: 'PENDING' },
        now: NOW,
      }),
      { action: 'ignore', reason: 'payment-not-confirmed' },
    );
  });
  it('valor abaixo do preço da assinatura não ativa', () => {
    assert.deepEqual(
      evaluateVerifiedAsaasPayment({
        eventType: 'PAYMENT_CONFIRMED',
        payment: { ...paid, value: 1 },
        now: NOW,
      }),
      { action: 'ignore', reason: 'amount-mismatch' },
    );
    assert.deepEqual(
      evaluateVerifiedAsaasPayment({
        eventType: 'PAYMENT_CONFIRMED',
        payment: { ...paid, value: 'abc' },
        now: NOW,
      }),
      { action: 'ignore', reason: 'amount-mismatch' },
    );
  });
  it('sem externalReference é ignorado', () => {
    assert.deepEqual(
      evaluateVerifiedAsaasPayment({
        eventType: 'PAYMENT_CONFIRMED',
        payment: { ...paid, externalReference: '' },
        now: NOW,
      }),
      { action: 'ignore', reason: 'missing-external-reference' },
    );
  });
  it('retry do mesmo pagamento não estende de novo (idempotência)', () => {
    assert.deepEqual(
      evaluateVerifiedAsaasPayment({
        eventType: 'PAYMENT_CONFIRMED', payment: paid, alreadyProcessed: true, now: NOW,
      }),
      { action: 'ignore', reason: 'already-processed' },
    );
  });
});
