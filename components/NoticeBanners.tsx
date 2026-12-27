import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, PackageX, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AppNotice, buildNotices } from '../lib/notices';
import { ViewState } from '../types';

// Faixas de aviso automático (trial acabando, assinatura vencendo/vencida,
// estoque baixo). A regra de quando cada aviso aparece mora em lib/notices.ts;
// aqui só renderiza, dispensa (localStorage por usuário) e leva à ação.
// Aviso dispensado reaparece se a situação piorar (dismissKey muda).

const severityStyles: Record<AppNotice['severity'], { box: string; icon: string; cta: string }> = {
  info: {
    box: 'bg-emerald-50/70 border-emerald-200 border-l-emerald-500',
    icon: 'bg-emerald-100 text-emerald-600',
    cta: 'border-emerald-200 text-emerald-700 hover:bg-emerald-50',
  },
  warning: {
    box: 'bg-amber-50/70 border-amber-200 border-l-amber-500',
    icon: 'bg-amber-100 text-amber-600',
    cta: 'border-amber-200 text-amber-700 hover:bg-amber-50',
  },
  urgent: {
    box: 'bg-red-50/70 border-red-200 border-l-red-500',
    icon: 'bg-red-100 text-red-600',
    cta: 'border-red-200 text-red-700 hover:bg-red-50',
  },
};

function noticeIcon(notice: AppNotice) {
  if (notice.kind === 'low-stock') return <PackageX size={16} />;
  if (notice.severity === 'urgent') return <AlertTriangle size={16} />;
  return <Clock size={16} />;
}

interface NoticeBannersProps {
  currentView: ViewState;
  setView: (view: ViewState) => void;
  onCheckout: () => void;
}

export const NoticeBanners: React.FC<NoticeBannersProps> = ({ currentView, setView, onCheckout }) => {
  const { user, profile, products } = useStore();
  const storageKey = `vendeei_notices_dismissed_${user?.id ?? 'anon'}`;

  const [dismissed, setDismissed] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const notices = useMemo(() => {
    if (!profile) return [];
    return buildNotices({
      status: profile.subscriptionStatus || profile.subscription_status,
      expiry: profile.trialEndDate || profile.subscription_expiry,
      role: profile.role,
      products,
    }).filter(notice => {
      if (dismissed.includes(notice.dismissKey)) return false;
      // Estoque baixo só no Dashboard, para não poluir PDV/Estoque; cobrança
      // aparece em qualquer tela, é o aviso que não pode passar batido.
      if (notice.kind === 'low-stock' && currentView !== 'dashboard') return false;
      return true;
    });
  }, [profile, products, dismissed, currentView]);

  if (notices.length === 0) return null;

  const dismiss = (notice: AppNotice) => {
    const next = [...dismissed, notice.dismissKey];
    setDismissed(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Sem localStorage o aviso só some nesta sessão; tudo bem.
    }
  };

  const handleAction = (notice: AppNotice) => {
    if (notice.action === 'checkout') {
      onCheckout();
    } else {
      // Estoque abre já filtrado nos produtos para repor.
      sessionStorage.setItem('vendeei_inventory_low_stock', 'true');
      setView('inventory');
    }
  };

  return (
    <div className="mb-5 space-y-3">
      {notices.map(notice => {
        const styles = severityStyles[notice.severity];
        return (
          <div
            key={notice.dismissKey}
            className={`border border-l-4 p-3 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in shadow-sm ${styles.box}`}
            role="status"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${styles.icon}`}>
                {noticeIcon(notice)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 tracking-tight leading-snug">{notice.title}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 font-normal leading-snug">{notice.message}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              <button
                onClick={() => handleAction(notice)}
                className={`px-3 py-1.5 border bg-white rounded-lg text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${styles.cta}`}
              >
                {notice.ctaLabel}
              </button>
              <button
                onClick={() => dismiss(notice)}
                aria-label="Dispensar aviso"
                title="Dispensar aviso"
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-white/70 rounded-lg transition-colors cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
