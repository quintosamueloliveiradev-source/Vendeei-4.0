// Lógica pura dos avisos automáticos do Vendeei (item 3 da fila de melhorias).
// Sem React, sem rede: recebe status/datas/produtos e devolve os avisos que
// devem aparecer agora. Testável isoladamente (ver scripts de teste com tsx).

export type NoticeKind = 'trial-ending' | 'trial-expired' | 'subscription-ending' | 'subscription-expired' | 'low-stock';
export type NoticeSeverity = 'info' | 'warning' | 'urgent';
export type NoticeAction = 'checkout' | 'inventory';

export interface AppNotice {
  kind: NoticeKind;
  severity: NoticeSeverity;
  title: string;
  message: string;
  ctaLabel: string;
  action: NoticeAction;
  /**
   * Chave de "dispensado": muda quando a situação piora/muda (ex.: trial de
   * 3 para 1 dia, novo produto em estoque baixo), fazendo o aviso reaparecer
   * mesmo que a versão anterior tenha sido dispensada.
   */
  dismissKey: string;
}

export interface NoticeProduct {
  id: string;
  name: string;
  stock: number;
}

export interface BuildNoticesInput {
  /** profiles.subscription_status (ou subscriptionStatus normalizado). */
  status?: string | null;
  /** profiles.subscription_expiry (ou trialEndDate): fim do trial ou da assinatura paga. */
  expiry?: string | null;
  /** profiles.role — admin master não recebe aviso de cobrança. */
  role?: string | null;
  products: NoticeProduct[];
  now?: Date;
  /** Limiar de estoque baixo: produto com stock < limiar entra no aviso. */
  lowStockThreshold?: number;
}

/** Mesmo limiar que o card "Alertas de Reposição" do Dashboard já usava. */
export const LOW_STOCK_THRESHOLD = 5;
/** Trial: avisa faltando 3, 2, 1 dia (e no vencimento). */
export const TRIAL_NOTICE_DAYS = 3;
/** Assinatura paga: avisa faltando 5 dias ou menos (e no vencimento). */
export const SUBSCRIPTION_NOTICE_DAYS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Dias restantes até o vencimento, arredondando para cima (faltando 2,5 dias
 * conta como 3). Retorna null para data ausente/inválida e <= 0 se já venceu.
 */
export function daysRemaining(expiry: string | null | undefined, now: Date = new Date()): number | null {
  if (!expiry) return null;
  const expiryMs = new Date(expiry).getTime();
  if (Number.isNaN(expiryMs)) return null;
  return Math.ceil((expiryMs - now.getTime()) / DAY_MS);
}

function formatDatePtBr(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function subscriptionNotice(input: BuildNoticesInput, now: Date): AppNotice | null {
  const { status, expiry, role } = input;
  if (role === 'admin') return null;
  if (!status) return null;

  const days = daysRemaining(expiry, now);

  if (status === 'trial') {
    if (days === null) return null;
    if (days <= 0) {
      // Na prática a tela de bloqueio (SubscriptionGate) assume aqui; o aviso
      // existe para a lógica ficar completa e testável.
      return {
        kind: 'trial-expired',
        severity: 'urgent',
        title: 'Seu período de teste terminou',
        message: 'Assine por R$ 14,90/mês no Pix para continuar usando o Vendeei.',
        ctaLabel: 'Assinar agora',
        action: 'checkout',
        dismissKey: 'trial-expired',
      };
    }
    if (days > TRIAL_NOTICE_DAYS) return null;
    const when = days === 1 ? 'amanhã' : `em ${days} dias`;
    return {
      kind: 'trial-ending',
      severity: days === 1 ? 'urgent' : 'warning',
      title: `Seu teste grátis termina ${when}`,
      message: `Ative sua assinatura por R$ 14,90/mês no Pix e continue sem interrupção${expiry ? ` (teste até ${formatDatePtBr(expiry)})` : ''}.`,
      ctaLabel: 'Assinar agora',
      action: 'checkout',
      dismissKey: `trial-ending-${days}`,
    };
  }

  if (status === 'active') {
    if (days === null) return null;
    if (days <= 0) {
      // Assinatura paga vencida bloqueia o acesso (lib/subscription.ts) e a
      // tela de bloqueio assume; o aviso existe para a lógica ficar completa
      // e testável, sem duplicar com o SubscriptionGate.
      return {
        kind: 'subscription-expired',
        severity: 'urgent',
        title: 'Sua assinatura venceu',
        message: `Ela venceu${expiry ? ` em ${formatDatePtBr(expiry)}` : ''}. Renove por R$ 14,90 no Pix para manter sua assinatura em dia.`,
        ctaLabel: 'Renovar agora',
        action: 'checkout',
        dismissKey: `subscription-expired-${expiry ?? ''}`,
      };
    }
    if (days > SUBSCRIPTION_NOTICE_DAYS) return null;
    const when = days === 1 ? 'amanhã' : `em ${days} dias`;
    return {
      kind: 'subscription-ending',
      severity: days <= 1 ? 'urgent' : 'warning',
      title: `Sua assinatura vence ${when}`,
      message: `Renove por R$ 14,90 no Pix${expiry ? ` (vencimento em ${formatDatePtBr(expiry)})` : ''} e siga usando o Vendeei sem preocupação.`,
      ctaLabel: 'Renovar agora',
      action: 'checkout',
      dismissKey: `subscription-ending-${days}`,
    };
  }

  if (status === 'expired' || status === 'canceled' || status === 'inactive') {
    return {
      kind: 'subscription-expired',
      severity: 'urgent',
      title: 'Sua assinatura está vencida',
      message: 'Renove por R$ 14,90 no Pix para voltar a usar o Vendeei.',
      ctaLabel: 'Renovar agora',
      action: 'checkout',
      dismissKey: `subscription-expired-${status}`,
    };
  }

  return null;
}

function lowStockNotice(products: NoticeProduct[], threshold: number): AppNotice | null {
  const low = products
    .filter(p => p.stock < threshold)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'pt-BR'));
  if (low.length === 0) return null;

  const outOfStock = low.filter(p => p.stock <= 0).length;
  const names = low.slice(0, 3).map(p => p.name).join(', ');
  const rest = low.length > 3 ? ` e mais ${low.length - 3}` : '';
  const countLabel = low.length === 1 ? '1 produto' : `${low.length} produtos`;

  return {
    kind: 'low-stock',
    severity: outOfStock > 0 ? 'urgent' : 'warning',
    title: outOfStock > 0
      ? `${countLabel} para repor (${outOfStock} sem estoque)`
      : `${countLabel} com estoque baixo`,
    message: `${names}${rest} — abaixo de ${threshold} unidades. Confira e reponha para não perder venda.`,
    ctaLabel: 'Ver estoque',
    action: 'inventory',
    // Reaparece se o conjunto de produtos em falta mudar.
    dismissKey: `low-stock-${low.map(p => p.id).sort().join('.')}`,
  };
}

/**
 * Avisos que devem aparecer agora, cobrança primeiro, estoque depois.
 * Não muda nenhuma regra de acesso — só decide o que avisar.
 */
export function buildNotices(input: BuildNoticesInput): AppNotice[] {
  const now = input.now ?? new Date();
  const threshold = input.lowStockThreshold ?? LOW_STOCK_THRESHOLD;
  const notices: AppNotice[] = [];

  const billing = subscriptionNotice(input, now);
  if (billing) notices.push(billing);

  const stock = lowStockNotice(input.products ?? [], threshold);
  if (stock) notices.push(stock);

  return notices;
}
