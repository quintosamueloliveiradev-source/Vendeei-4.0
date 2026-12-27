import React, { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { supabase } from '../lib/supabase';
import { ViewState } from '../types';
import {
  Rocket,
  Package,
  ShoppingCart,
  Globe,
  KeyRound,
  CheckCircle,
  Circle,
  X,
  ArrowRight,
  Copy,
} from 'lucide-react';

interface OnboardingChecklistProps {
  setView: (view: ViewState) => void;
}

interface Step {
  id: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  done: boolean;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/**
 * Checklist de primeiros passos do lojista novo.
 * O progresso vem dos dados reais (produtos, vendas, catálogo, senha admin),
 * sem tabela nova no banco. Dispensar fica salvo no navegador do lojista.
 * Some sozinho quando todos os passos estão concluídos.
 */
export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({ setView }) => {
  const { user, profile, products, sales, allTimeStats, isDefaultPassword, isDemoMode, addToast } = useStore();
  const [catalogConfigured, setCatalogConfigured] = useState<boolean | null>(null);
  const storageKey = `vendeei_onboarding_dismissed_${user?.id || 'anon'}`;
  const [dismissed, setDismissed] = useState<boolean>(
    () => localStorage.getItem(storageKey) === 'true'
  );

  useEffect(() => {
    setDismissed(localStorage.getItem(storageKey) === 'true');
  }, [storageKey]);

  // Passo do catálogo: configurado quando o lojista salvou o WhatsApp de pedidos.
  useEffect(() => {
    if (isDemoMode || !user?.id) {
      setCatalogConfigured(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', 'catalog_settings_' + user.id)
          .maybeSingle();
        if (!cancelled) setCatalogConfigured(!!data?.value?.whatsapp_number);
      } catch {
        if (!cancelled) setCatalogConfigured(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, isDemoMode]);

  if (dismissed) return null;

  const hasProducts = products.length > 0;
  const hasSale = allTimeStats.salesCount > 0 || sales.some((s) => s.status !== 'canceled');
  const catalogLink = `${window.location.origin}/catalogo?store=${user?.id || ''}`;

  const steps: Step[] = [
    {
      id: 'products',
      icon: <Package size={18} />,
      title: 'Cadastre seus produtos',
      description: hasProducts
        ? `${products.length} produto(s) no estoque.`
        : 'Um a um ou todos de uma vez, importando uma planilha.',
      done: hasProducts,
      actionLabel: 'Importar planilha',
      onAction: () => {
        sessionStorage.setItem('vendeei_open_product_import', 'true');
        setView('inventory');
      },
      secondaryLabel: 'Cadastrar manualmente',
      onSecondary: () => setView('inventory'),
    },
    {
      id: 'sale',
      icon: <ShoppingCart size={18} />,
      title: 'Faça sua primeira venda',
      description: hasSale
        ? 'Primeira venda registrada. É assim que se começa!'
        : 'Abra o PDV, monte a venda e finalize. Leva segundos.',
      done: hasSale,
      actionLabel: 'Abrir o PDV',
      onAction: () => setView('pos'),
    },
    {
      id: 'catalog',
      icon: <Globe size={18} />,
      title: 'Compartilhe seu catálogo online',
      description: catalogConfigured
        ? 'Catálogo configurado. Divulgue o link para seus clientes!'
        : 'Configure o WhatsApp de pedidos e divulgue o link da sua loja.',
      done: catalogConfigured === true,
      actionLabel: 'Configurar catálogo',
      onAction: () => setView('catalog'),
      secondaryLabel: 'Copiar link',
      onSecondary: () => {
        navigator.clipboard.writeText(catalogLink);
        addToast('Link do catálogo copiado!', 'info');
      },
    },
    {
      id: 'admin-password',
      icon: <KeyRound size={18} />,
      title: 'Crie sua senha administrativa',
      description: isDefaultPassword
        ? 'Ela protege ações sensíveis, como estornar venda e restaurar backup.'
        : 'Senha administrativa configurada.',
      done: !isDefaultPassword,
      actionLabel: 'Configurar senha',
      onAction: () => setView('settings'),
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const storeName = profile?.store_name?.trim();

  return (
    <section className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden animate-fade-in">
      <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-white/20 rounded-xl shrink-0">
            <Rocket size={22} />
          </div>
          <div>
            <h3 className="font-bold text-base sm:text-lg leading-tight">
              {storeName ? `Vamos colocar a ${storeName} para vender!` : 'Vamos colocar sua loja para vender!'}
            </h3>
            <p className="text-emerald-50 text-xs sm:text-sm mt-0.5">
              {doneCount} de {steps.length} passos concluídos — falta pouco para sua loja estar completa.
            </p>
            <div className="mt-2 h-2 w-48 max-w-full bg-white/25 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-500"
                style={{ width: `${(doneCount / steps.length) * 100}%` }}
              />
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            localStorage.setItem(storageKey, 'true');
            setDismissed(true);
          }}
          className="p-1 hover:bg-white/20 rounded-full transition-colors shrink-0"
          aria-label="Dispensar primeiros passos"
          title="Dispensar"
        >
          <X size={18} />
        </button>
      </div>

      <ul className="divide-y divide-slate-100">
        {steps.map((step) => (
          <li key={step.id} className={`p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${step.done ? 'opacity-70' : ''}`}>
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {step.done ? (
                <CheckCircle size={22} className="text-emerald-500 shrink-0" />
              ) : (
                <Circle size={22} className="text-slate-300 shrink-0" />
              )}
              <div className={`p-2 rounded-xl shrink-0 ${step.done ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                {step.icon}
              </div>
              <div className="min-w-0">
                <p className={`font-semibold text-sm text-slate-800 ${step.done ? 'line-through decoration-emerald-300' : ''}`}>
                  {step.title}
                </p>
                <p className="text-xs text-slate-500 leading-snug">{step.description}</p>
              </div>
            </div>
            {!step.done && (
              <div className="flex items-center gap-2 pl-9 sm:pl-0 shrink-0">
                {step.secondaryLabel && (
                  <button
                    onClick={step.onSecondary}
                    className="px-3 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-all active:scale-95 inline-flex items-center gap-1"
                  >
                    {step.id === 'catalog' && <Copy size={12} />}
                    {step.secondaryLabel}
                  </button>
                )}
                <button
                  onClick={step.onAction}
                  className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm active:scale-95 inline-flex items-center gap-1"
                >
                  {step.actionLabel} <ArrowRight size={12} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
