import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Filter, RefreshCcw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  computeFunnel,
  groupErrors,
  type FunnelEventName,
  type TelemetryRow,
} from '../lib/telemetry';

type PeriodDays = 7 | 30;

export type TelemetryLoader = (days: PeriodDays) => Promise<TelemetryRow[]>;

/** Leitura real: RLS só deixa o admin mestre enxergar as linhas. */
const loadFromSupabase: TelemetryLoader = async (days) => {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('telemetry_events')
    .select('kind, name, user_id, session_id, route, message, stack, user_agent, props, created_at')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(5000);
  if (error) throw error;
  return (data || []) as TelemetryRow[];
};

const formatPercent = (value: number | null) =>
  value === null ? '—' : `${value.toFixed(value >= 10 ? 0 : 1).replace('.', ',')}%`;

/**
 * Monitoramento do Samuel: funil cadastro→trial→pagante e erros recentes.
 * Se a tabela ainda não existir (migração pendente), mostra o aviso em vez
 * de quebrar o painel.
 */
export const AdminMonitoring: React.FC<{ loadEvents?: TelemetryLoader }> = ({ loadEvents }) => {
  const [days, setDays] = useState<PeriodDays>(30);
  const [rows, setRows] = useState<TelemetryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await (loadEvents || loadFromSupabase)(days);
      setRows(data);
      setMigrationPending(false);
    } catch {
      setRows([]);
      setMigrationPending(true);
    } finally {
      setLoading(false);
    }
  }, [days, loadEvents]);

  useEffect(() => {
    load();
  }, [load]);

  const counts: Partial<Record<FunnelEventName, number>> = {};
  for (const row of rows) {
    if (row.kind === 'event') {
      const name = row.name as FunnelEventName;
      counts[name] = (counts[name] || 0) + 1;
    }
  }
  const funnel = computeFunnel(counts);
  const errors = groupErrors(rows, 15);
  const totalErrors = rows.filter((r) => r.kind === 'error').length;
  const maxCount = Math.max(1, ...funnel.map((s) => s.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-title-md font-title-md text-slate-900 flex items-center gap-2">
            <Activity className="text-emerald-500" size={20} />
            Funil e erros
          </h3>
          <p className="text-body-md font-body-md text-slate-500">
            Da visita na landing até a assinatura paga, e o que quebrou no caminho.
          </p>
        </div>
        <div className="flex gap-2">
          {([7, 30] as PeriodDays[]).map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-4 py-2 rounded-xl text-xs font-title-md uppercase font-semibold tracking-wider transition-all ${
                days === d
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-white text-slate-600 border border-slate-100 hover:bg-slate-50'
              }`}
            >
              {d} dias
            </button>
          ))}
          <button
            onClick={load}
            className="px-4 py-2 bg-emerald-500 text-white rounded-xl hover:bg-emerald-600 shadow-lg shadow-emerald-200 flex items-center gap-2 transition-all text-xs font-title-md uppercase font-bold tracking-wider"
          >
            <RefreshCcw size={16} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
        </div>
      </div>

      {migrationPending ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-start gap-4">
          <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={22} />
          <div>
            <p className="font-bold text-amber-900">Monitoramento aguardando a migração do banco</p>
            <p className="text-sm text-amber-800 mt-1">
              A tabela de telemetria ainda não existe no Supabase, então nada está sendo gravado
              (o sistema segue normal para os lojistas). Rode a migração{' '}
              <code className="font-mono font-bold">20261227_telemetry.sql</code> no SQL Editor do
              projeto SmartPOS para começar a coletar.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
            <h4 className="text-title-md font-title-md text-slate-900 mb-1 flex items-center gap-2">
              <Filter className="text-emerald-500" size={18} />
              Funil — últimos {days} dias
            </h4>
            <p className="text-sm text-slate-500 mb-6">
              Conversão de cada etapa em relação à anterior.
            </p>
            <div className="space-y-4">
              {funnel.map((step) => (
                <div
                  key={step.name}
                  className={step.name === 'catalog_order_placed' ? 'pt-4 border-t border-dashed border-slate-200' : ''}
                >
                  <div className="flex items-baseline justify-between gap-3 mb-1.5">
                    <span className="text-sm font-semibold text-slate-700">{step.label}</span>
                    <span className="text-sm text-slate-500">
                      <span className="font-black text-slate-900 text-base">{step.count}</span>
                      {step.conversionFromPrevious !== null && (
                        <span className="ml-2 font-bold text-emerald-600">
                          {formatPercent(step.conversionFromPrevious)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 rounded-full"
                      style={{ width: `${Math.max(step.count > 0 ? 2 : 0, (step.count / maxCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {rows.length === 0 && !loading && (
              <p className="text-sm text-slate-400 mt-6">
                Nenhum evento no período ainda — a coleta começa quando o código novo estiver no ar.
              </p>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
            <h4 className="text-title-md font-title-md text-slate-900 mb-1 flex items-center gap-2">
              <AlertTriangle className={totalErrors > 0 ? 'text-red-500' : 'text-emerald-500'} size={18} />
              Erros recentes
            </h4>
            <p className="text-sm text-slate-500 mb-6">
              {totalErrors === 0
                ? `Nenhum erro capturado nos últimos ${days} dias. 🎉`
                : `${totalErrors} erro(s) nos últimos ${days} dias, agrupados por mensagem.`}
            </p>
            <div className="space-y-3">
              {errors.map((group) => (
                <div key={group.message} className="p-4 bg-red-50/60 border border-red-100 rounded-2xl">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-red-900 break-words">{group.message}</p>
                    <span className="shrink-0 text-xs font-black bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                      {group.count}×
                    </span>
                  </div>
                  <p className="text-xs text-red-700/80 mt-1.5 font-medium">
                    {group.name}
                    {group.route ? ` · ${group.route}` : ''}
                    {group.lastSeen
                      ? ` · último em ${new Date(group.lastSeen).toLocaleString('pt-BR')}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
