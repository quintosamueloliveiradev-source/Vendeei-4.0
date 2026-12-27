import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCatalogOrderTotals,
  calculatePosTotals,
  calculateSaleTotals,
  finalSurchargeForMethod,
  normalizeCatalogCart,
} from '../lib/saleTotals';

const cart = [
  { price: 49.9, costPrice: 22, quantity: 2 },
  { price: 10, costPrice: 4, quantity: 1 },
]; // subtotal 109.80, custo 48

describe('calculateSaleTotals (venda fechada no PDV)', () => {
  it('subtotal, total com desconto/taxa e lucro', () => {
    const t = calculateSaleTotals(cart, 9.8, 0);
    assert.equal(Number(t.subtotal.toFixed(2)), 109.8);
    assert.equal(Number(t.total.toFixed(2)), 100);
    assert.equal(t.costTotal, 48);
    assert.equal(Number(t.profit.toFixed(2)), 52);
  });
  it('desconto maior que o subtotal não gera total negativo', () => {
    const t = calculateSaleTotals(cart, 500, 0);
    assert.equal(t.total, 0);
    assert.equal(t.profit, -48);
  });
  it('carrinho vazio zera tudo', () => {
    assert.deepEqual(calculateSaleTotals([], 0, 0), {
      subtotal: 0, costTotal: 0, total: 0, profit: 0,
    });
  });
});

describe('calculatePosTotals (tela do PDV)', () => {
  it('taxa do cartão incide sobre o subtotal com desconto', () => {
    const t = calculatePosTotals(cart, 9.8, 10, 0);
    assert.equal(Number(t.baseForTax.toFixed(2)), 100);
    assert.equal(Number(t.surchargeValue.toFixed(2)), 10);
    assert.equal(Number(t.total.toFixed(2)), 110);
  });
  it('troco só quando o recebido cobre o total', () => {
    assert.equal(Number(calculatePosTotals(cart, 9.8, 0, 150).change.toFixed(2)), 50);
    assert.equal(calculatePosTotals(cart, 9.8, 0, 50).change, 0);
    assert.equal(calculatePosTotals(cart, 9.8, 0, 100).change, 0);
  });
  it('taxa só entra em cartão', () => {
    assert.equal(finalSurchargeForMethod('credit', 10), 10);
    assert.equal(finalSurchargeForMethod('debit', 10), 10);
    assert.equal(finalSurchargeForMethod('cash', 10), 0);
    assert.equal(finalSurchargeForMethod('pix', 10), 0);
  });
});

describe('normalizeCatalogCart (pedido do catálogo)', () => {
  it('soma duplicados e aceita quantidades válidas', () => {
    const result = normalizeCatalogCart([
      { id: 'a', quantity: 2 },
      { id: 'a', quantity: 3 },
      { id: 'b', quantity: 1 },
    ]);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.quantities.get('a'), 5);
      assert.equal(result.quantities.get('b'), 1);
    }
  });
  it('rejeita vazio, item inválido e quantidade acima do limite', () => {
    assert.equal(normalizeCatalogCart([]).ok, false);
    assert.equal(normalizeCatalogCart('não é lista').ok, false);
    assert.equal(normalizeCatalogCart([{ id: '', quantity: 1 }]).ok, false);
    assert.equal(normalizeCatalogCart([{ id: 'a', quantity: 0 }]).ok, false);
    assert.equal(normalizeCatalogCart([{ id: 'a', quantity: 1.5 }]).ok, false);
    assert.equal(normalizeCatalogCart([{ id: 'a', quantity: 101 }]).ok, false);
    assert.equal(
      normalizeCatalogCart([{ id: 'a', quantity: 60 }, { id: 'a', quantity: 60 }]).ok,
      false,
    );
  });
});

describe('calculateCatalogOrderTotals (servidor)', () => {
  const lines = [
    { price: 49.9, costPrice: 22, quantity: 2 },
    { price: 10, costPrice: 4, quantity: 1 },
  ];
  it('dinheiro/cartão cobra o valor real', () => {
    const t = calculateCatalogOrderTotals(lines, 'cash', 'pix_identified', 0.15);
    assert.equal(t.subtotal, 109.8);
    assert.equal(t.total, 109.8);
    assert.equal(t.profit, 61.8);
  });
  it('pix_identified soma centavos limitados a R$ 0,20', () => {
    assert.equal(calculateCatalogOrderTotals(lines, 'pix', 'pix_identified', 0.07).total, 109.87);
    assert.equal(calculateCatalogOrderTotals(lines, 'pix', 'pix_identified', 5).total, 110);
    assert.equal(calculateCatalogOrderTotals(lines, 'pix', 'pix_identified', -1).total, 109.8);
  });
  it('pix_promotional subtrai sem ficar negativo', () => {
    assert.equal(calculateCatalogOrderTotals(lines, 'pix', 'pix_promotional', 0.1).total, 109.7);
    const cheap = [{ price: 0.05, costPrice: 0, quantity: 1 }];
    assert.equal(calculateCatalogOrderTotals(cheap, 'pix', 'pix_promotional', 0.2).total, 0);
  });
  it('regra desconhecida/valor real não altera o total', () => {
    assert.equal(calculateCatalogOrderTotals(lines, 'pix', 'valor_real', 0.15).total, 109.8);
    assert.equal(calculateCatalogOrderTotals(lines, 'pix', 'outra', 'abc').total, 109.8);
  });
});
