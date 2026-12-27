import React from 'react';
import { AlertTriangle, RefreshCcw, Store } from 'lucide-react';
import { reportError } from '../lib/monitoring';

interface State {
  hasError: boolean;
}

/**
 * Última linha de defesa da tela: se algo quebrar na renderização, o
 * lojista vê uma tela de recuperação amigável (em vez de tela branca) e
 * o erro é reportado para o monitoramento.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  declare props: { children: React.ReactNode };
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    reportError('react_error', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-16 h-16 bg-emerald-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-200 mb-6">
          <Store size={32} />
        </div>
        <div className="flex items-center gap-2 text-amber-600 mb-2">
          <AlertTriangle size={20} />
          <span className="text-xs font-bold uppercase tracking-widest">Ops, algo travou aqui</span>
        </div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight mb-2">
          Não foi culpa sua — recarregue a página
        </h1>
        <p className="text-slate-500 font-medium max-w-md mb-8">
          Seus dados estão salvos e seguros. Se o problema continuar depois de recarregar,
          feche e abra o Vendeei novamente.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-6 py-3.5 bg-emerald-500 text-white rounded-2xl font-bold shadow-lg shadow-emerald-200 hover:bg-emerald-600 transition-all flex items-center gap-2"
        >
          <RefreshCcw size={18} />
          Recarregar o Vendeei
        </button>
      </div>
    );
  }
}
