// Decisões puras do webhook/assinatura Asaas, extraídas de api/index.ts
// para serem testáveis sem rede nem banco. A API continua responsável por
// buscar o pagamento na fonte (Asaas) e gravar no Supabase; aqui só
// decidimos, a partir de dados já verificados, o que fazer.
//
// IMPORTANTE (lição de 2026-12-27): api/index.ts importa este módulo como
// '../lib/asaasWebhook.js' — import relativo em api/ exige extensão .js
// porque a função serverless roda como ESM no Node.

import { timingSafeEqual } from 'crypto';

/** Preço mensal da assinatura Vendeei (Pix). */
export const SUBSCRIPTION_PRICE_BRL = 14.9;
/** Dias de acesso concedidos por pagamento confirmado. */
export const SUBSCRIPTION_DAYS = 30;

/** Comparação em tempo constante (tokens). */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export type WebhookTokenDecision =
  | { ok: true }
  | { ok: false; status: number; error: string; reason: 'invalid-token' | 'not-configured' };

/**
 * Token do webhook: se configurado, precisa bater (tempo constante).
 * Sem token em produção, rejeita; fora de produção aceita para
 * desenvolvimento local (comportamento histórico da API).
 */
export function evaluateWebhookToken(input: {
  received: string;
  configured: string | undefined;
  nodeEnv: string | undefined;
}): WebhookTokenDecision {
  if (input.configured) {
    if (!safeEqual(input.received, input.configured)) {
      return { ok: false, status: 401, error: 'Token do webhook inválido.', reason: 'invalid-token' };
    }
    return { ok: true };
  }
  if (input.nodeEnv === 'production') {
    return { ok: false, status: 500, error: 'Webhook não configurado no servidor.', reason: 'not-configured' };
  }
  return { ok: true };
}

export interface VerifiedAsaasPayment {
  id?: unknown;
  status?: unknown;
  value?: unknown;
  externalReference?: unknown;
}

export type WebhookDecision =
  | { action: 'activate'; userId: string; paymentId: string; expiryIso: string }
  | { action: 'ignore'; reason: string }
  | { action: 'error'; status: number; error: string };

const CONFIRMED_STATUSES = ['CONFIRMED', 'RECEIVED'];
const CONFIRMED_EVENTS = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'];

/**
 * Decide o que fazer com um evento do webhook depois que o pagamento foi
 * relido na API do Asaas (fonte confiável — nunca o corpo da requisição).
 *
 * - Evento que não é confirmação: ignora.
 * - Sem payment.id: erro 400 (corpo malformado).
 * - Status não confirmado na fonte: ignora (webhook forjado/adiantado).
 * - Valor diferente do preço da assinatura: ignora. Antes desta rodada o
 *   valor não era conferido; um pagamento de outro valor com o mesmo
 *   externalReference ativaria a assinatura.
 * - Sem externalReference (userId): ignora.
 * - Pagamento já processado (idempotência): ignora, para o retry do
 *   Asaas não estender a assinatura de novo.
 * - Caso contrário: ativa por SUBSCRIPTION_DAYS a partir de agora.
 */
export function evaluateVerifiedAsaasPayment(input: {
  eventType: unknown;
  payment: VerifiedAsaasPayment | null | undefined;
  alreadyProcessed?: boolean;
  now?: Date;
}): WebhookDecision {
  if (typeof input.eventType !== 'string' || !CONFIRMED_EVENTS.includes(input.eventType)) {
    return { action: 'ignore', reason: 'unsupported-event' };
  }

  const payment = input.payment || {};
  if (!payment.id) {
    return { action: 'error', status: 400, error: 'payment.id ausente.' };
  }
  const paymentId = String(payment.id);

  if (typeof payment.status !== 'string' || !CONFIRMED_STATUSES.includes(payment.status)) {
    return { action: 'ignore', reason: 'payment-not-confirmed' };
  }

  const value = Number(payment.value);
  if (!Number.isFinite(value) || value < SUBSCRIPTION_PRICE_BRL - 0.005) {
    return { action: 'ignore', reason: 'amount-mismatch' };
  }

  const userId = typeof payment.externalReference === 'string' ? payment.externalReference : '';
  if (!userId) {
    return { action: 'ignore', reason: 'missing-external-reference' };
  }

  if (input.alreadyProcessed) {
    return { action: 'ignore', reason: 'already-processed' };
  }

  const expiry = new Date(input.now ?? new Date());
  expiry.setDate(expiry.getDate() + SUBSCRIPTION_DAYS);
  return { action: 'activate', userId, paymentId, expiryIso: expiry.toISOString() };
}
