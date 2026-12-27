// Exportação de dados do lojista em planilha CSV que abre certo no
// Excel pt-BR: BOM para os acentos, separador ";" e valores/datas em
// formato brasileiro. Mesma decisão da importação de produtos
// (lib/productImport.ts): sem lib pesada de XLSX.
//
// Módulo puro (só downloadCsv toca no navegador) para ser testável.
// Exportação é leitura dos dados já carregados da própria loja
// (contexto/RLS) — não passa pela API nem exige senha administrativa.

import type { Customer, Product, Sale } from '../types';

export type CsvCell = string | number | null | undefined;

const NUMERIC_BR = /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+,\d+$/;

/**
 * Escapa uma célula CSV (separador ";"): aspas duplicadas e campo entre
 * aspas quando contém ;, aspas ou quebra de linha. Também neutraliza
 * fórmula de planilha (célula começando com =, +, -, @) prefixando
 * apóstrofo — exceto números em formato brasileiro, que o Excel deve
 * continuar lendo como número (ex.: lucro negativo "-12,90").
 */
export function escapeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text) && !NUMERIC_BR.test(text.trim())) {
    text = `'${text}`;
  }
  if (/[";\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Monta o CSV completo: BOM (acentos no Excel) + linhas CRLF. */
export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(';'));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/** 1234.5 -> "1.234,50" (formato que o Excel pt-BR lê como número). */
export function formatDecimalBR(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '';
  const [intPart, decPart] = Math.abs(safe).toFixed(decimals).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimals > 0 ? `${sign}${grouped},${decPart}` : `${sign}${grouped}`;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** timestamp/ISO/Date -> "27/12/2026". String já em dd/mm/aaaa é mantida. */
export function formatDateBR(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '' || value === '-') return '';
  if (typeof value === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(value.trim())) return value.trim();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** timestamp -> "27/12/2026 14:05". */
export function formatDateTimeBR(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${formatDateBR(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** "Ateliê Tetê Mimos!" -> "atelie-tete-mimos" (para nome de arquivo). */
export function slugifyStoreName(storeName: string | null | undefined): string {
  return (storeName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** vendeei-produtos-minha-loja-2026-12-27.csv */
export function exportFileName(
  kind: 'produtos' | 'clientes' | 'vendas',
  storeName: string | null | undefined,
  now: Date = new Date(),
): string {
  const slug = slugifyStoreName(storeName);
  const date = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  return slug ? `vendeei-${kind}-${slug}-${date}.csv` : `vendeei-${kind}-${date}.csv`;
}

/**
 * Produtos no MESMO formato do modelo de importação
 * (nome;preco;custo;estoque;categoria;codigo de barras;descricao),
 * para o lojista exportar, editar no Excel e reimportar se quiser.
 */
export function buildProductsCsv(products: Product[]): string {
  const rows = products.map((p) => [
    p.name,
    formatDecimalBR(p.price),
    formatDecimalBR(p.costPrice),
    Number.isInteger(p.stock) ? String(p.stock) : formatDecimalBR(p.stock),
    p.category,
    p.barcode || '',
    p.description || '',
  ]);
  return buildCsv(
    ['nome', 'preco', 'custo', 'estoque', 'categoria', 'codigo de barras', 'descricao'],
    rows,
  );
}

export function buildCustomersCsv(customers: Customer[]): string {
  const rows = customers.map((c) => [
    c.name,
    c.contact || '',
    c.email || '',
    c.cpf || '',
    formatDateBR(c.createdAt),
    formatDecimalBR(c.totalSpent || 0),
  ]);
  return buildCsv(
    ['nome', 'telefone', 'email', 'cpf', 'data de cadastro', 'total gasto'],
    rows,
  );
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Dinheiro',
  pix: 'Pix',
  credit: 'Cartão de crédito',
  debit: 'Cartão de débito',
};

export const SALE_STATUS_LABELS: Record<string, string> = {
  completed: 'Concluída',
  canceled: 'Estornada',
  pending: 'Pendente',
  awaiting_payment: 'Aguardando pagamento',
};

export function buildSalesCsv(sales: Sale[]): string {
  const rows = sales.map((s) => [
    s.id,
    formatDateTimeBR(s.timestamp),
    s.customerName || 'Consumidor Final',
    s.items.map((i) => `${i.quantity}x ${i.name}`).join(' | '),
    formatDecimalBR(s.subtotal),
    formatDecimalBR(s.discount),
    formatDecimalBR(s.surcharge),
    formatDecimalBR(s.total),
    formatDecimalBR(s.profit),
    PAYMENT_METHOD_LABELS[s.paymentMethod] || s.paymentMethod,
    SALE_STATUS_LABELS[s.status || 'completed'] || s.status || '',
  ]);
  return buildCsv(
    ['id', 'data', 'cliente', 'itens', 'subtotal', 'desconto', 'taxa/acrescimo', 'total', 'lucro', 'metodo de pagamento', 'status'],
    rows,
  );
}

/** Dispara o download do CSV no navegador do lojista. */
export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
