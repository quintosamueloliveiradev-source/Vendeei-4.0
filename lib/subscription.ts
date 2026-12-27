// Lógica pura de acesso por assinatura do Vendeei (item 3 da fila de
// melhorias: avisos automáticos + bloqueio de assinatura paga vencida).
// Sem React, sem rede: recebe role/status/data e decide se o lojista entra
// ou cai na tela de bloqueio (SubscriptionGate). Testável isoladamente.
//
// Regras:
// - Admin master: acesso sempre.
// - Trial: entra enquanto a data de expiração não passou (sem data, entra —
//   comportamento histórico enquanto o perfil é criado).
// - Assinatura paga ("active"): entra enquanto subscription_expiry não
//   passou. Venceu, bloqueia — sem dias de tolerância extras (os avisos de
//   lib/notices.ts já alertam 5 dias antes). Sem data de expiração, entra:
//   não há vencimento para cobrar (perfis antigos/ativados manualmente).
// - "expired" / "canceled" / "inactive" / status desconhecido: bloqueia.

export type SubscriptionBlockReason =
  | 'trial-expired'
  | 'subscription-expired'
  | 'subscription-inactive';

export interface SubscriptionAccessInput {
  /** profiles.role — admin master é isento. */
  role?: string | null;
  /** profiles.subscription_status (ou subscriptionStatus normalizado). */
  status?: string | null;
  /** profiles.subscription_expiry (ou trialEndDate): fim do trial ou da assinatura paga. */
  expiry?: string | null;
  now?: Date;
}

function expiryMs(expiry: string | null | undefined): number | null {
  if (!expiry) return null;
  const ms = new Date(expiry).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Motivo do bloqueio, ou null se o acesso está liberado.
 * O acesso vale enquanto `now < expiry`; no instante do vencimento já
 * bloqueia (mesma fronteira que o trial sempre usou).
 */
export function subscriptionBlockReason(
  input: SubscriptionAccessInput,
): SubscriptionBlockReason | null {
  if (input.role === 'admin') return null;

  const nowMs = (input.now ?? new Date()).getTime();
  const expiry = expiryMs(input.expiry);

  if (input.status === 'trial') {
    if (expiry === null) return null;
    return nowMs < expiry ? null : 'trial-expired';
  }

  if (input.status === 'active') {
    if (expiry === null) return null;
    return nowMs < expiry ? null : 'subscription-expired';
  }

  return 'subscription-inactive';
}

/** true se o lojista pode usar o sistema agora. */
export function hasSubscriptionAccess(input: SubscriptionAccessInput): boolean {
  return subscriptionBlockReason(input) === null;
}
