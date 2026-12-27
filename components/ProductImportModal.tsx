import React, { useMemo, useRef, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';
import {
  parseProductsCSV,
  downloadProductImportTemplate,
  ParsedProductRow,
} from '../lib/productImport';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Loader2,
} from 'lucide-react';

interface ProductImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatBRL = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const newProductId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const ProductImportModal: React.FC<ProductImportModalProps> = ({ isOpen, onClose }) => {
  const { products, importProducts, addToast } = useStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedProductRow[] | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const summary = useMemo(() => {
    if (!rows) return null;
    const withErrors = rows.filter((r) => r.errors.length > 0).length;
    const duplicates = rows.filter((r) => r.errors.length === 0 && r.duplicate).length;
    const ready = rows.filter((r) => r.errors.length === 0 && !r.duplicate).length;
    return { total: rows.length, withErrors, duplicates, ready };
  }, [rows]);

  if (!isOpen) return null;

  const reset = () => {
    setFileName('');
    setRows(null);
    setFatalError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (importing) return;
    reset();
    onClose();
  };

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setRows(null);
    setFatalError(null);
    if (/\.xlsx?$/i.test(file.name)) {
      setFatalError(
        'Arquivo do Excel (.xlsx) ainda não é aceito direto. No Excel, use "Salvar como" e escolha "CSV (separado por vírgulas)" — ou baixe nosso modelo abaixo e preencha nele.'
      );
      return;
    }
    try {
      const text = await file.text();
      const result = parseProductsCSV(text, products);
      setRows(result.rows);
      setFatalError(result.fatalError);
    } catch {
      setFatalError('Não consegui ler esse arquivo. Confira se é um CSV válido e tente de novo.');
    }
  };

  const handleConfirm = async () => {
    if (!rows || !summary || summary.ready === 0) return;
    const toImport: Product[] = rows
      .filter((r) => r.errors.length === 0 && !r.duplicate)
      .map((r) => ({
        id: newProductId(),
        name: r.name,
        category: r.category,
        price: r.price,
        costPrice: r.costPrice,
        stock: r.stock,
        description: r.description,
        imageUrl: 'https://placehold.co/200x200?text=Sem+Imagem',
        barcode: r.barcode,
      }));
    setImporting(true);
    try {
      const { imported, failed } = await importProducts(toImport);
      if (imported > 0 && failed === 0) {
        reset();
        onClose();
      }
    } catch {
      addToast('Erro ao importar produtos. Tente de novo.', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet size={20} className="text-emerald-600" />
              Importar produtos por planilha
            </h3>
            <p className="text-xs text-slate-500">
              Cadastre vários produtos de uma vez a partir de um arquivo CSV.
            </p>
          </div>
          <button
            onClick={handleClose}
            className="p-1 hover:bg-slate-200 rounded-full transition-colors text-slate-400 hover:text-slate-800"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 text-sm text-slate-700 space-y-2">
            <p>
              <strong>Como funciona:</strong> baixe o modelo, preencha com seus produtos
              (nome e preço são obrigatórios) e envie o arquivo aqui. Você confere tudo
              antes de gravar — nada é importado sem sua confirmação.
            </p>
            <button
              onClick={downloadProductImportTemplate}
              className="inline-flex items-center gap-1.5 bg-white border border-emerald-200 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-emerald-100 transition-all active:scale-95"
            >
              <Download size={14} /> Baixar modelo de planilha
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full border-2 border-dashed border-slate-300 rounded-xl p-6 flex flex-col items-center gap-2 text-slate-500 hover:border-emerald-400 hover:text-emerald-600 hover:bg-emerald-50/50 transition-all"
          >
            <Upload size={28} />
            <span className="text-sm font-semibold">
              {fileName ? fileName : 'Clique para escolher o arquivo CSV'}
            </span>
            <span className="text-xs">Aceita preço em formato brasileiro, ex.: 1.234,56</span>
          </button>

          {fatalError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-100 text-red-700 rounded-xl p-3 text-sm">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <p>{fatalError}</p>
            </div>
          )}

          {rows && summary && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                  <p className="text-lg font-bold text-slate-800">{summary.total}</p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Linhas lidas</p>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-2">
                  <p className="text-lg font-bold text-emerald-700">{summary.ready}</p>
                  <p className="text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">Prontos p/ importar</p>
                </div>
                <div className="bg-amber-50 border border-amber-100 rounded-xl p-2">
                  <p className="text-lg font-bold text-amber-700">{summary.duplicates}</p>
                  <p className="text-[10px] uppercase tracking-wider text-amber-600 font-semibold">Duplicados (pulados)</p>
                </div>
                <div className="bg-red-50 border border-red-100 rounded-xl p-2">
                  <p className="text-lg font-bold text-red-700">{summary.withErrors}</p>
                  <p className="text-[10px] uppercase tracking-wider text-red-600 font-semibold">Com erro (pulados)</p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="px-3 py-2">Linha</th>
                        <th className="px-3 py-2">Produto</th>
                        <th className="px-3 py-2">Preço</th>
                        <th className="px-3 py-2">Estoque</th>
                        <th className="px-3 py-2">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.slice(0, 100).map((row) => (
                        <tr key={row.line} className={row.errors.length > 0 ? 'bg-red-50/60' : row.duplicate ? 'bg-amber-50/60' : ''}>
                          <td className="px-3 py-2 text-slate-400 font-mono text-xs">{row.line}</td>
                          <td className="px-3 py-2">
                            <p className="font-semibold text-slate-800 leading-tight">{row.name || '(sem nome)'}</p>
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{row.category}</p>
                            {row.errors.map((err) => (
                              <p key={err} className="text-xs text-red-600 flex items-center gap-1 mt-0.5">
                                <AlertCircle size={12} /> {err}
                              </p>
                            ))}
                            {row.warnings.map((warn) => (
                              <p key={warn} className="text-xs text-amber-600 flex items-center gap-1 mt-0.5">
                                <AlertTriangle size={12} /> {warn}
                              </p>
                            ))}
                          </td>
                          <td className="px-3 py-2 font-mono text-emerald-600 whitespace-nowrap">{formatBRL(row.price)}</td>
                          <td className="px-3 py-2 font-mono text-slate-600">{row.stock} un</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {row.errors.length > 0 ? (
                              <span className="text-xs font-bold text-red-600">Erro</span>
                            ) : row.duplicate ? (
                              <span className="text-xs font-bold text-amber-600">Duplicado</span>
                            ) : (
                              <span className="text-xs font-bold text-emerald-600 inline-flex items-center gap-1">
                                <CheckCircle size={12} /> OK
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length > 100 && (
                  <p className="text-xs text-slate-400 p-2 bg-slate-50">
                    Mostrando as primeiras 100 linhas de {rows.length}. Todas as linhas válidas serão importadas.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 flex gap-2 bg-white">
          <button
            onClick={handleClose}
            disabled={importing}
            className="flex-1 py-2.5 border border-slate-200 rounded-lg text-slate-500 hover:bg-slate-50 transition-colors uppercase tracking-wider text-xs font-bold disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={handleConfirm}
            disabled={importing || !summary || summary.ready === 0}
            className="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-all shadow-sm uppercase tracking-wider text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {importing ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Importando...
              </>
            ) : summary && summary.ready > 0 ? (
              `Importar ${summary.ready} produto(s)`
            ) : (
              'Importar produtos'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
