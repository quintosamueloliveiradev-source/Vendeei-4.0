// Importação de produtos por planilha (CSV).
// Funções puras, sem dependência de UI/banco, para poder testar o parse
// e a validação isolados. Aceita separador ";" (Excel pt-BR) ou ",",
// preços em formato brasileiro (1.234,56) e cabeçalhos em português.

export interface ParsedProductRow {
  /** Número da linha na planilha (1 = cabeçalho), para mensagens de erro. */
  line: number;
  name: string;
  category: string;
  price: number;
  costPrice: number;
  stock: number;
  barcode: string;
  description: string;
  /** Erros que impedem a importação desta linha. */
  errors: string[];
  /** Avisos: a linha importa, mas vale conferir. */
  warnings: string[];
  /** Já existe produto com mesmo nome ou código (na loja ou na planilha). */
  duplicate: boolean;
}

export interface ProductImportParseResult {
  rows: ParsedProductRow[];
  /** Erro geral do arquivo (ex.: sem coluna de nome/preço). */
  fatalError: string | null;
}

const HEADER_ALIASES: Record<string, string[]> = {
  name: ['nome', 'produto', 'nome do produto', 'name', 'descricao do produto'],
  price: ['preco', 'preco de venda', 'valor', 'valor de venda', 'price', 'preco venda', 'venda'],
  costPrice: ['custo', 'preco de custo', 'valor de custo', 'cost', 'cost price', 'preco custo'],
  stock: ['estoque', 'quantidade', 'qtd', 'stock', 'estoque inicial', 'quantidade em estoque'],
  category: ['categoria', 'category', 'grupo'],
  barcode: ['codigo', 'codigo de barras', 'cod barras', 'barcode', 'ean', 'sku', 'referencia'],
  description: ['descricao', 'description', 'obs', 'observacao'],
};

const normalizeHeader = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeName = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Converte número em formato brasileiro ou americano para number.
 * "1.234,56" -> 1234.56 | "12,90" -> 12.9 | "12.90" -> 12.9
 * "1.234" -> 1234 (milhar) | "R$ 9,99" -> 9.99
 * Retorna NaN se não for um número reconhecível.
 */
export const parseBRNumber = (raw: string): number => {
  if (raw == null) return NaN;
  let value = String(raw).trim().replace(/R\$/gi, '').replace(/\s/g, '');
  if (!value) return NaN;
  const negative = value.startsWith('-');
  value = value.replace(/^-/, '');

  if (value.includes(',')) {
    // Vírgula é o separador decimal; pontos são milhar.
    value = value.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(value)) {
    // Só pontos em grupos de 3: separador de milhar (1.234 = 1234).
    value = value.replace(/\./g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(value)) return NaN;
  const parsed = parseFloat(value);
  return negative ? -parsed : parsed;
};

/** Divide o texto CSV em linhas de células, respeitando aspas. */
const splitCSV = (text: string, delimiter: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
};

const detectDelimiter = (headerLine: string): string => {
  const semicolons = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  const tabs = (headerLine.match(/\t/g) || []).length;
  if (tabs > semicolons && tabs > commas) return '\t';
  return semicolons >= commas ? ';' : ',';
};

export interface ExistingProductRef {
  name: string;
  barcode?: string;
}

/**
 * Lê o CSV e valida linha a linha. `existing` são os produtos já
 * cadastrados na loja, usados para marcar duplicados (que serão pulados).
 */
export const parseProductsCSV = (
  rawText: string,
  existing: ExistingProductRef[] = []
): ProductImportParseResult => {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return { rows: [], fatalError: 'O arquivo está vazio.' };
  }

  const firstLine = text.split(/\r?\n/)[0];
  const delimiter = detectDelimiter(firstLine);
  const table = splitCSV(text, delimiter).filter(
    (cells) => cells.some((c) => c.trim() !== '')
  );
  if (table.length === 0) {
    return { rows: [], fatalError: 'O arquivo está vazio.' };
  }

  // Mapeia colunas pelo cabeçalho.
  const header = table[0].map(normalizeHeader);
  const columnIndex: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = header.findIndex((h) => aliases.includes(h));
    if (idx >= 0) columnIndex[field] = idx;
  }

  if (columnIndex.name === undefined || columnIndex.price === undefined) {
    return {
      rows: [],
      fatalError:
        'Não encontrei as colunas obrigatórias "nome" e "preço" na primeira linha da planilha. Baixe o modelo e confira o cabeçalho.',
    };
  }
  if (table.length === 1) {
    return { rows: [], fatalError: 'A planilha só tem o cabeçalho, nenhum produto para importar.' };
  }

  const existingNames = new Set(existing.map((p) => normalizeName(p.name)));
  const existingBarcodes = new Set(
    existing.map((p) => (p.barcode || '').trim()).filter(Boolean)
  );
  const seenNames = new Set<string>();
  const seenBarcodes = new Set<string>();

  const cell = (cells: string[], field: string): string => {
    const idx = columnIndex[field];
    return idx === undefined ? '' : (cells[idx] || '').trim();
  };

  const rows: ParsedProductRow[] = table.slice(1).map((cells, i) => {
    const errors: string[] = [];
    const warnings: string[] = [];

    const name = cell(cells, 'name');
    if (!name) errors.push('Nome do produto está vazio.');

    const priceRaw = cell(cells, 'price');
    const price = parseBRNumber(priceRaw);
    if (!priceRaw) errors.push('Preço de venda está vazio.');
    else if (Number.isNaN(price)) errors.push(`Preço de venda inválido: "${priceRaw}".`);
    else if (price <= 0) errors.push('Preço de venda precisa ser maior que zero.');

    const costRaw = cell(cells, 'costPrice');
    let costPrice = 0;
    if (costRaw) {
      costPrice = parseBRNumber(costRaw);
      if (Number.isNaN(costPrice) || costPrice < 0) {
        errors.push(`Preço de custo inválido: "${costRaw}".`);
        costPrice = 0;
      } else if (!Number.isNaN(price) && costPrice > price) {
        warnings.push('Custo maior que o preço de venda (prejuízo por unidade).');
      }
    }

    const stockRaw = cell(cells, 'stock');
    let stock = 0;
    if (stockRaw) {
      const parsedStock = parseBRNumber(stockRaw);
      if (Number.isNaN(parsedStock) || parsedStock < 0) {
        errors.push(`Estoque inválido: "${stockRaw}".`);
      } else {
        stock = Math.floor(parsedStock);
        if (parsedStock !== stock) warnings.push('Estoque com fração foi arredondado para baixo.');
      }
    }

    const category = cell(cells, 'category') || 'Geral';
    const barcode = cell(cells, 'barcode');
    const description = cell(cells, 'description');

    let duplicate = false;
    const normalizedName = normalizeName(name);
    if (name && (existingNames.has(normalizedName) || seenNames.has(normalizedName))) {
      duplicate = true;
      warnings.push('Já existe produto com esse nome — esta linha será pulada.');
    }
    if (barcode && (existingBarcodes.has(barcode) || seenBarcodes.has(barcode))) {
      duplicate = true;
      warnings.push('Já existe produto com esse código de barras — esta linha será pulada.');
    }
    if (normalizedName) seenNames.add(normalizedName);
    if (barcode) seenBarcodes.add(barcode);

    return {
      line: i + 2,
      name,
      category,
      price: Number.isNaN(price) ? 0 : price,
      costPrice,
      stock,
      barcode,
      description,
      errors,
      warnings,
      duplicate,
    };
  });

  return { rows, fatalError: null };
};

/** Modelo de planilha para o lojista baixar e preencher (Excel pt-BR). */
export const PRODUCT_IMPORT_TEMPLATE_CSV = [
  'nome;preco;custo;estoque;categoria;codigo de barras;descricao',
  'Camiseta básica P;49,90;22,00;30;Vestuário;7890000000017;Camiseta de algodão',
  'Caneca personalizada;34,90;15,50;12;Presentes;;Caneca de cerâmica 300ml',
  'Exemplo com milhar;1.234,56;800,00;2;Geral;;Preço em formato brasileiro',
].join('\n');

export const downloadProductImportTemplate = (): void => {
  // BOM para o Excel abrir os acentos corretamente.
  const blob = new Blob(['\uFEFF' + PRODUCT_IMPORT_TEMPLATE_CSV], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'modelo-importacao-produtos-vendeei.csv';
  link.click();
  URL.revokeObjectURL(url);
};
