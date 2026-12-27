import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  formatBRL,
  isValidWhatsAppNumber,
  normalizeBrazilianPhone,
} from '../lib/whatsapp';

describe('normalizeBrazilianPhone', () => {
  it('formatos comuns viram 55 + DDD + celular com 9º dígito', () => {
    assert.equal(normalizeBrazilianPhone('(11) 98765-4321'), '5511987654321');
    assert.equal(normalizeBrazilianPhone('+55 11 98765-4321'), '5511987654321');
    assert.equal(normalizeBrazilianPhone('5511987654321'), '5511987654321');
    assert.equal(normalizeBrazilianPhone('11987654321'), '5511987654321');
  });
  it('0 de tronco e celular antigo de 8 dígitos', () => {
    assert.equal(normalizeBrazilianPhone('011987654321'), '5511987654321');
    assert.equal(normalizeBrazilianPhone('(11) 8765-4321'), '5511987654321');
  });
  it('DDD 55 não é confundido com DDI', () => {
    assert.equal(normalizeBrazilianPhone('(55) 98765-4321'), '5555987654321');
    assert.equal(normalizeBrazilianPhone('+55 (55) 98765-4321'), '5555987654321');
  });
  it('fixo é mantido (WhatsApp Business em fixo)', () => {
    assert.equal(normalizeBrazilianPhone('(11) 3456-7890'), '551134567890');
  });
  it('inválidos e placeholder retornam null', () => {
    assert.equal(normalizeBrazilianPhone(''), null);
    assert.equal(normalizeBrazilianPhone(null), null);
    assert.equal(normalizeBrazilianPhone('123'), null);
    assert.equal(normalizeBrazilianPhone('(10) 98765-4321'), null); // DDD com zero
    assert.equal(normalizeBrazilianPhone('(11) 18765-4321'), null); // 9 dígitos sem começar com 9
    assert.equal(normalizeBrazilianPhone('(11) 99999-9999'), null); // placeholder
    assert.equal(isValidWhatsAppNumber('(11) 98765-4321'), true);
    assert.equal(isValidWhatsAppNumber('abc'), false);
  });
});

describe('buildWhatsAppUrl e formatBRL', () => {
  it('URL wa.me com mensagem codificada', () => {
    const url = buildWhatsAppUrl('(11) 98765-4321', 'Olá, loja!');
    assert.equal(url, `https://wa.me/5511987654321?text=${encodeURIComponent('Olá, loja!')}`);
    assert.equal(buildWhatsAppUrl('123', 'oi'), null);
  });
  it('formatBRL em reais', () => {
    assert.ok(formatBRL(99.8).includes('99,80'));
    assert.ok(formatBRL(Number.NaN).includes('0,00'));
  });
});

describe('buildOrderWhatsAppMessage', () => {
  const base = {
    orderId: '123',
    storeName: 'Loja Teste',
    customerName: 'Maria',
    customerPhone: '11987654321',
    items: [{ name: 'Caneca', quantity: 2, price: 49.9 }],
    total: 99.8,
  };

  it('entrega em casa com dinheiro e troco', () => {
    const msg = buildOrderWhatsAppMessage({
      ...base,
      deliveryType: 'delivery',
      address: 'Rua A',
      number: '10',
      neighborhood: 'Centro',
      paymentMethod: 'cash',
      changeFor: 'R$ 100',
    });
    assert.ok(msg.includes('NOVO PEDIDO #123 - Loja Teste'));
    assert.ok(msg.includes('2x Caneca'));
    assert.ok(msg.includes('Rua A, 10 - Centro'));
    assert.ok(msg.includes('Dinheiro (troco para R$ 100)'));
    assert.ok(msg.includes('99,80'));
  });

  it('Pix com retirada inclui comprovante e horário limite', () => {
    const msg = buildOrderWhatsAppMessage({
      ...base,
      deliveryType: 'pickup',
      paymentMethod: 'pix',
      pixExpiresAt: new Date(2026, 11, 27, 15, 30).toISOString(),
    });
    assert.ok(msg.includes('Retirada no balcão'));
    assert.ok(msg.includes('comprovante do Pix'));
    assert.ok(msg.includes('15:30'));
  });

  it('cartão sem dados opcionais não quebra', () => {
    const msg = buildOrderWhatsAppMessage({
      orderId: '9', customerName: 'João', deliveryType: 'pickup',
      paymentMethod: 'card', items: [], total: 0,
    });
    assert.ok(msg.includes('Cartão'));
    assert.ok(!msg.includes('Telefone'));
  });
});
