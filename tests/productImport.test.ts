import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseBRNumber, parseProductsCSV } from '../lib/productImport';

describe('parseBRNumber', () => {
  it('formato brasileiro com milhar e decimal', () => {
    assert.equal(parseBRNumber('1.234,56'), 1234.56);
    assert.equal(parseBRNumber('12,90'), 12.9);
    assert.equal(parseBRNumber('R$ 9,99'), 9.99);
  });
  it('milhar sem decimal e formato americano', () => {
    assert.equal(parseBRNumber('1.234'), 1234);
    assert.equal(parseBRNumber('12.90'), 12.9);
    assert.equal(parseBRNumber('49'), 49);
  });
  it('negativo e inválidos', () => {
    assert.equal(parseBRNumber('-5,50'), -5.5);
    assert.ok(Number.isNaN(parseBRNumber('')));
    assert.ok(Number.isNaN(parseBRNumber('abc')));
    assert.ok(Number.isNaN(parseBRNumber('1,2,3')));
  });
});

describe('parseProductsCSV', () => {
  it('CSV pt-BR com ; e preços brasileiros', () => {
    const csv = [
      'nome;preco;custo;estoque;categoria;codigo de barras;descricao',
      'Camiseta P;49,90;22,00;30;Vestuário;7891;Algodão',
      'Item caro;1.299,90;800,00;2;Geral;;',
    ].join('\n');
    const { rows, fatalError } = parseProductsCSV(csv);
    assert.equal(fatalError, null);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].price, 49.9);
    assert.equal(rows[0].stock, 30);
    assert.equal(rows[1].price, 1299.9);
    assert.deepEqual(rows[0].errors, []);
  });

  it('CSV com vírgula, aspas e BOM', () => {
    const csv = '﻿nome,preco,estoque\n"Caneca, grande",34.90,12';
    const { rows, fatalError } = parseProductsCSV(csv);
    assert.equal(fatalError, null);
    assert.equal(rows[0].name, 'Caneca, grande');
    assert.equal(rows[0].price, 34.9);
  });

  it('cabeçalhos com acento e aliases', () => {
    const { rows, fatalError } = parseProductsCSV('Produto;Preço de venda;Qtd\nBolo;25,00;4');
    assert.equal(fatalError, null);
    assert.equal(rows[0].name, 'Bolo');
    assert.equal(rows[0].stock, 4);
  });

  it('erros por linha: nome vazio, preço vazio/inválido/zero, estoque inválido', () => {
    const csv = [
      'nome;preco;estoque',
      ';10,00;1',
      'Sem preço;;1',
      'Preço texto;abc;1',
      'Preço zero;0,00;1',
      'Estoque ruim;10,00;-2',
    ].join('\n');
    const { rows } = parseProductsCSV(csv);
    assert.equal(rows.length, 5);
    for (const row of rows) assert.ok(row.errors.length > 0, `linha ${row.line}`);
    assert.equal(rows[0].line, 2);
  });

  it('avisos: custo maior que preço e estoque fracionado', () => {
    const { rows } = parseProductsCSV('nome;preco;custo;estoque\nX;10,00;15,00;2,7');
    assert.deepEqual(rows[0].errors, []);
    assert.equal(rows[0].stock, 2);
    assert.equal(rows[0].warnings.length, 2);
  });

  it('duplicados contra a loja e dentro da planilha são marcados', () => {
    const csv = [
      'nome;preco;codigo de barras',
      'Café;5,50;111',
      'cafe;6,00;222',
      'Chá;4,00;111',
      'Suco;7,00;333',
    ].join('\n');
    const { rows } = parseProductsCSV(csv, [{ name: 'Suco', barcode: '999' }]);
    assert.equal(rows[0].duplicate, false);
    assert.equal(rows[1].duplicate, true); // mesmo nome normalizado
    assert.equal(rows[2].duplicate, true); // mesmo código
    assert.equal(rows[3].duplicate, true); // já existe na loja
  });

  it('arquivo vazio, só cabeçalho e cabeçalho sem colunas obrigatórias', () => {
    assert.ok(parseProductsCSV('').fatalError);
    assert.ok(parseProductsCSV('nome;preco').fatalError);
    assert.ok(parseProductsCSV('foo;bar\nx;y').fatalError);
  });

  it('categoria padrão Geral e campos opcionais vazios', () => {
    const { rows } = parseProductsCSV('nome;preco\nBolo;25,00');
    assert.equal(rows[0].category, 'Geral');
    assert.equal(rows[0].costPrice, 0);
    assert.equal(rows[0].barcode, '');
  });
});
