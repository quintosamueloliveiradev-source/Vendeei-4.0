import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsv,
  buildCustomersCsv,
  buildProductsCsv,
  buildSalesCsv,
  escapeCsvCell,
  exportFileName,
  formatDateBR,
  formatDecimalBR,
  slugifyStoreName,
} from '../lib/csvExport';
import { parseProductsCSV } from '../lib/productImport';
import type { Customer, Product, Sale } from '../types';

describe('escapeCsvCell', () => {
  it('texto simples passa direto; vazio vira vazio', () => {
    assert.equal(escapeCsvCell('Café'), 'Café');
    assert.equal(escapeCsvCell(null), '');
    assert.equal(escapeCsvCell(undefined), '');
    assert.equal(escapeCsvCell(42), '42');
  });
  it('separador, aspas e quebra de linha são escapados', () => {
    assert.equal(escapeCsvCell('a;b'), '"a;b"');
    assert.equal(escapeCsvCell('disse "oi"'), '"disse ""oi"""');
    assert.equal(escapeCsvCell('linha1\nlinha2'), '"linha1\nlinha2"');
  });
  it('fórmula de planilha é neutralizada, número brasileiro não', () => {
    assert.equal(escapeCsvCell('=2+2'), "'=2+2");
    assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
    assert.equal(escapeCsvCell('-12,90'), '-12,90'); // lucro negativo continua número
    assert.equal(escapeCsvCell('-1.234,56'), '-1.234,56');
  });
});

describe('formatação pt-BR', () => {
  it('formatDecimalBR com milhar, negativo e inválido', () => {
    assert.equal(formatDecimalBR(1234.5), '1.234,50');
    assert.equal(formatDecimalBR(-12.9), '-12,90');
    assert.equal(formatDecimalBR(0), '0,00');
    assert.equal(formatDecimalBR(Number.NaN), '0,00');
    assert.equal(formatDecimalBR(1000000), '1.000.000,00');
  });
  it('formatDateBR aceita ISO, mantém dd/mm/aaaa e rejeita inválida', () => {
    assert.equal(formatDateBR(new Date(2026, 11, 27)), '27/12/2026');
    assert.equal(formatDateBR('27/12/2026'), '27/12/2026');
    assert.equal(formatDateBR('não é data'), '');
    assert.equal(formatDateBR(null), '');
  });
  it('slug e nome de arquivo', () => {
    assert.equal(slugifyStoreName('Ateliê Tetê Mimos!'), 'atelie-tete-mimos');
    assert.equal(
      exportFileName('produtos', 'Minha Loja', new Date(2026, 11, 27)),
      'vendeei-produtos-minha-loja-2026-12-27.csv',
    );
    assert.equal(exportFileName('vendas', '', new Date(2026, 0, 5)), 'vendeei-vendas-2026-01-05.csv');
  });
});

describe('buildCsv e exportações', () => {
  it('BOM, separador ; e CRLF', () => {
    const csv = buildCsv(['a', 'b'], [['1', '2']]);
    assert.ok(csv.startsWith('﻿a;b\r\n1;2\r\n'));
  });

  const products: Product[] = [
    {
      id: '1', name: 'Café; especial "premium"', category: 'Bebidas', price: 1234.56,
      costPrice: 800, stock: 2, description: 'linha1\nlinha2', barcode: '7891',
    },
    {
      id: '2', name: 'Caneca', category: 'Presentes', price: 34.9,
      costPrice: 15.5, stock: 12, description: '', barcode: '',
    },
  ];

  it('round-trip: exportar produtos e reimportar sem perder dados', () => {
    const csv = buildProductsCsv(products);
    const { rows, fatalError } = parseProductsCSV(csv);
    assert.equal(fatalError, null);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].name, 'Café; especial "premium"');
    assert.equal(rows[0].price, 1234.56);
    assert.equal(rows[0].costPrice, 800);
    assert.equal(rows[0].description, 'linha1\nlinha2');
    assert.equal(rows[1].price, 34.9);
    assert.deepEqual(rows.flatMap((r) => r.errors), []);
  });

  it('clientes e vendas com rótulos em pt-BR', () => {
    const customers: Customer[] = [{
      id: 'c1', name: 'Maria', contact: '11987654321', cpf: '123.456.789-00',
      createdAt: '2026-12-01T12:00:00', totalSpent: 250.5, email: 'maria@exemplo.com',
    }];
    const customersCsv = buildCustomersCsv(customers);
    assert.ok(customersCsv.includes('Maria;11987654321;maria@exemplo.com'));
    assert.ok(customersCsv.includes('250,50'));

    const sales: Sale[] = [{
      id: 's1', timestamp: new Date(2026, 11, 27, 14, 5).getTime(),
      subtotal: 100, discount: 10, surcharge: 0, total: 90, profit: -5,
      customerName: 'Maria',
      items: [{ ...products[1], quantity: 2 }],
      paymentMethod: 'pix', status: 'awaiting_payment',
    }];
    const salesCsv = buildSalesCsv(sales);
    assert.ok(salesCsv.includes('Aguardando pagamento')); // nunca "Estornada"
    assert.ok(salesCsv.includes('Pix'));
    assert.ok(salesCsv.includes('-5,00'));
    assert.ok(salesCsv.includes('2x Caneca'));
  });

  it('listas vazias geram só o cabeçalho', () => {
    assert.equal(buildProductsCsv([]).trim().split('\r\n').length, 1);
    assert.equal(buildCustomersCsv([]).trim().split('\r\n').length, 1);
    assert.equal(buildSalesCsv([]).trim().split('\r\n').length, 1);
  });
});
