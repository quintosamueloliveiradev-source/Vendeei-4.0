// Cálculos puros de venda (PDV) e pedido do catálogo.
// Extraídos de components/POS.tsx, context/StoreContext.tsx e
// api/index.ts sem mudar as regras: mesmos totais, mesmo arredondamento
// onde ele já existia. Testável isoladamente (tests/saleTotals.test.ts).

export interface SaleLineInput {
  price: number;
  costPrice?: number;
  quantity: number;
}

export interface SaleTotals {
  subtotal: number;
  costTotal: number;
  total: number;
  profit: number;
}

const lineSubtotal = (items: SaleLineInput[]): number =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0);

const lineCostTotal = (items: SaleLineInput[]): number =>
  items.reduce((sum, item) => sum + (item.costPrice || 0) * item.quantity, 0);

/**
 * Totais da venda fechada no PDV (completeSale): total nunca negativo,
 * lucro = total - custo. Desconto e acréscimo já vêm em R$.
 */
export function calculateSaleTotals(
  items: SaleLineInput[],
  discount: number,
  surcharge: number,
): SaleTotals {
  const subtotal = lineSubtotal(items);
  const costTotal = lineCostTotal(items);
  const total = Math.max(0, subtotal - discount + surcharge);
  return { subtotal, costTotal, total, profit: total - costTotal };
}

export interface PosTotals extends SaleTotals {
  /** Base sobre a qual a taxa do cartão incide (subtotal - desconto, >= 0). */
  baseForTax: number;
  /** Taxa do cartão em R$ sobre a base. */
  surchargeValue: number;
  /** Troco para o valor recebido (0 se não cobre o total). */
  change: number;
}

/**
 * Totais exibidos na tela do PDV enquanto o lojista monta a venda:
 * a taxa percentual incide sobre o subtotal já com desconto.
 */
export function calculatePosTotals(
  items: SaleLineInput[],
  discount: number,
  cardTaxPercent: number,
  receivedAmount: number,
): PosTotals {
  const subtotal = lineSubtotal(items);
  const costTotal = lineCostTotal(items);
  const baseForTax = Math.max(0, subtotal - discount);
  const surchargeValue = baseForTax * (cardTaxPercent / 100);
  const total = baseForTax + surchargeValue;
  const change = receivedAmount > total ? receivedAmount - total : 0;
  return {
    subtotal,
    costTotal,
    baseForTax,
    surchargeValue,
    total,
    profit: total - costTotal,
    change,
  };
}

/** Taxa do cartão só entra na venda se o pagamento for cartão. */
export function finalSurchargeForMethod(
  method: 'credit' | 'debit' | 'cash' | 'pix',
  surchargeValue: number,
): number {
  return method === 'credit' || method === 'debit' ? surchargeValue : 0;
}

// ---------------------------------------------------------------------------
// Pedido do catálogo online (servidor). Preço/custo/estoque vêm do banco;
// aqui só normalizamos o carrinho e calculamos os totais.
// ---------------------------------------------------------------------------

export type CatalogCartResult =
  | { ok: true; quantities: Map<string, number> }
  | { ok: false; message: string };

/**
 * Normaliza o carrinho que veio do navegador: só id + quantidade inteira
 * válida (1..100 por item e por produto somado), duplicados somados.
 */
export function normalizeCatalogCart(cart: unknown): CatalogCartResult {
  if (!Array.isArray(cart) || cart.length === 0 || cart.length > 100) {
    return { ok: false, message: 'Parâmetros storeId e cart são obrigatórios.' };
  }
  const quantities = new Map<string, number>();
  for (const item of cart as Array<{ id?: unknown; quantity?: unknown }>) {
    const id = typeof item?.id === 'string' ? item.id : '';
    const quantity = Number(item?.quantity);
    if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return { ok: false, message: 'Item do carrinho inválido.' };
    }
    quantities.set(id, (quantities.get(id) || 0) + quantity);
  }
  for (const quantity of quantities.values()) {
    if (quantity > 100) {
      return { ok: false, message: 'Quantidade por produto acima do limite.' };
    }
  }
  return { ok: true, quantities };
}

export interface CatalogOrderTotals {
  subtotal: number;
  total: number;
  costTotal: number;
  profit: number;
}

/**
 * Totais do pedido do catálogo a partir das linhas do banco. Os centavos
 * aleatórios do Pix são limitados a R$ 0,20 e a regra é a da loja:
 * pix_identified soma, pix_promotional subtrai (nunca abaixo de zero),
 * qualquer outra regra cobra o valor real.
 */
export function calculateCatalogOrderTotals(
  lines: SaleLineInput[],
  paymentMethod: string,
  pixRule: string,
  randomCents: unknown,
): CatalogOrderTotals {
  const subtotal = lineSubtotal(lines);
  let total = subtotal;
  if (paymentMethod === 'pix') {
    const cents = Math.min(0.2, Math.max(0, Number(randomCents) || 0));
    if (pixRule === 'pix_identified') {
      total = subtotal + cents;
    } else if (pixRule === 'pix_promotional') {
      total = Math.max(0, subtotal - cents);
    }
  }
  total = Number(total.toFixed(2));
  const costTotal = lineCostTotal(lines);
  const profitValue = Number((total - costTotal).toFixed(2));
  return {
    subtotal: Number(subtotal.toFixed(2)),
    total,
    costTotal,
    profit: Number.isNaN(profitValue) ? 0 : profitValue,
  };
}
