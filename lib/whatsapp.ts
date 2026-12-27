// Lógica pura do WhatsApp de pedidos do catálogo (item 4 da fila de melhorias).
// Sem React, sem rede: normaliza número brasileiro, monta a mensagem do
// pedido e gera o link wa.me. Testável isoladamente (scripts com tsx).
//
// O envio é feito pelo próprio cliente: ao finalizar, ele toca no botão e o
// WhatsApp dele abre com a mensagem pronta para a loja. Não há envio
// automático servidor -> lojista (isso exigiria a WhatsApp Business API
// oficial, com número dedicado, templates aprovados e custo por conversa).

/**
 * Normaliza um telefone brasileiro para o formato do wa.me: só dígitos, com
 * DDI 55 + DDD + número (13 dígitos para celular com 9º dígito).
 * Aceita máscara, com ou sem +55, com 0 de tronco e celular antigo de
 * 8 dígitos começando em 6-9 (ganha o 9º dígito). Retorna null se inválido.
 *
 * A desambiguação é pelo comprimento: 10/11 dígitos = DDD + número (mesmo
 * que o DDD seja 55, ex. Santa Maria/RS); 12/13 dígitos começando com 55 =
 * DDI + DDD + número.
 */
export function normalizeBrazilianPhone(input?: string | null): string | null {
  if (!input) return null;
  let digits = String(input).replace(/\D/g, '');
  if (!digits) return null;

  // 0 de tronco: 0 + DDD + número (11/12 dígitos) -> tira o zero.
  if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1);
  }

  let national: string;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    national = digits.slice(2);
  } else if (digits.length === 10 || digits.length === 11) {
    national = digits;
  } else {
    return null;
  }

  const ddd = national.slice(0, 2);
  let subscriber = national.slice(2);

  // DDD válido: dois dígitos, nenhum zero (11-19, 21, 22, 24, ..., 91-99).
  if (!/^[1-9][1-9]$/.test(ddd)) return null;

  if (subscriber.length === 8) {
    // Celular antigo (começa em 6-9) ganha o 9º dígito; fixo (2-5) fica
    // como está — WhatsApp Business pode ser registrado em número fixo.
    if (/^[6-9]/.test(subscriber)) {
      subscriber = `9${subscriber}`;
    } else if (!/^[2-5]/.test(subscriber)) {
      return null;
    }
  } else if (subscriber.length === 9) {
    if (!subscriber.startsWith('9')) return null;
  } else {
    return null;
  }

  const normalized = `55${ddd}${subscriber}`;

  // Número de exemplo que vinha como placeholder: trata como não configurado.
  if (normalized === '5511999999999') return null;

  return normalized;
}

/** true se o número configurado pela loja serve para gerar link wa.me. */
export function isValidWhatsAppNumber(input?: string | null): boolean {
  return normalizeBrazilianPhone(input) !== null;
}

/** Link wa.me com mensagem pré-preenchida, ou null se o número for inválido. */
export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  const normalized = normalizeBrazilianPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface OrderMessageItem {
  name: string;
  quantity: number;
  /** Preço unitário confirmado pelo servidor. */
  price: number;
}

export interface OrderMessageInput {
  orderId: string;
  storeName?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  deliveryType: 'pickup' | 'delivery';
  address?: string | null;
  number?: string | null;
  neighborhood?: string | null;
  reference?: string | null;
  paymentMethod: 'pix' | 'cash' | 'card';
  changeFor?: string | null;
  items: OrderMessageItem[];
  /** Total confirmado pelo servidor (já com a regra de centavos do Pix). */
  total: number;
  /** Para Pix: horário limite do comprovante (ISO), se houver. */
  pixExpiresAt?: string | null;
}

/**
 * Mensagem do pedido que o cliente envia para o WhatsApp da loja.
 * Itens e total devem vir da resposta do servidor (preço/estoque do banco),
 * nunca só do carrinho local.
 */
export function buildOrderWhatsAppMessage(input: OrderMessageInput): string {
  const paymentLabel =
    input.paymentMethod === 'cash'
      ? `Dinheiro${input.changeFor ? ` (troco para ${input.changeFor})` : ''}`
      : input.paymentMethod === 'pix'
        ? 'Pix'
        : 'Cartão';

  const lines: string[] = [];
  lines.push(`*🛍️ NOVO PEDIDO #${input.orderId}${input.storeName ? ` - ${input.storeName}` : ''}*`);
  lines.push('--------------------------------');
  lines.push(`*Cliente:* ${input.customerName}`);
  if (input.customerPhone) lines.push(`*Telefone:* ${input.customerPhone}`);
  if (input.customerEmail) lines.push(`*E-mail:* ${input.customerEmail}`);
  if (input.deliveryType === 'delivery') {
    const addressParts = [input.address, input.number].filter(Boolean).join(', ');
    const fullAddress = [addressParts, input.neighborhood].filter(Boolean).join(' - ');
    lines.push(`*Entrega:* Entrega em casa${fullAddress ? `\n*Endereço:* ${fullAddress}` : ''}${input.reference ? ` (${input.reference})` : ''}`);
  } else {
    lines.push('*Entrega:* Retirada no balcão');
  }
  lines.push('--------------------------------');
  lines.push('*ITENS DO PEDIDO:*');
  for (const item of input.items) {
    lines.push(`• ${item.quantity}x ${item.name} (${formatBRL(item.price * item.quantity)})`);
  }
  lines.push('--------------------------------');
  lines.push(`*Total:* ${formatBRL(input.total)}`);
  lines.push(`*Forma de pagamento:* ${paymentLabel}`);

  if (input.paymentMethod === 'pix') {
    lines.push('');
    lines.push('✅ Vou enviar o comprovante do Pix nesta conversa.');
    if (input.pixExpiresAt) {
      const expiry = new Date(input.pixExpiresAt);
      if (!Number.isNaN(expiry.getTime())) {
        const time = expiry.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        lines.push(`⏰ Comprovante até às *${time}* para não cancelar o pedido.`);
      }
    }
  }

  return lines.join('\n');
}
