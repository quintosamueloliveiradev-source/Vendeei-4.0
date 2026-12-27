import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { KeyRound } from 'lucide-react';

/**
 * Recuperação da senha administrativa esquecida.
 * O lojista confirma a senha da conta (a de login) e define uma nova
 * senha admin. No modo demo não há conta, então só redefine a local.
 * onSuccess recebe a nova senha, para o fluxo chamador já usá-la
 * (ex.: confirmar o estorno sem digitar de novo).
 */
export const AdminPasswordRecovery: React.FC<{
  onSuccess: (newPassword: string) => void;
  onCancel: () => void;
}> = ({ onSuccess, onCancel }) => {
  const { resetAdminPassword, isDemoMode } = useStore();
  const [accountPassword, setAccountPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) { setError('Mínimo 6 caracteres.'); return; }
    if (newPassword !== confirmPassword) { setError('Senhas não conferem.'); return; }
    setSubmitting(true);
    try {
      if (await resetAdminPassword(accountPassword, newPassword)) {
        onSuccess(newPassword);
      } else {
        setError(isDemoMode
          ? 'Erro ao redefinir a senha.'
          : 'Senha da conta incorreta ou erro ao redefinir.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-5 py-4 bg-white border-2 border-slate-300 rounded-2xl text-body-md font-body-md font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none transition-all placeholder:text-slate-200 font-debug-mono text-debug-mono';
  const labelClass =
    'text-label-sm font-label-sm text-slate-400 uppercase tracking-wider';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-100 text-body-md font-body-md text-indigo-800 leading-relaxed font-semibold">
        {isDemoMode
          ? 'Modo demo: defina uma nova senha administrativa local.'
          : 'Esqueceu a senha administrativa? Confirme a senha da sua conta (a que você usa para entrar no Vendeei) e crie uma nova.'}
      </div>

      <div className="space-y-4">
        {!isDemoMode && (
          <div className="space-y-2">
            <label className={labelClass}>Senha da Conta (login)</label>
            <input
              autoFocus type="password" value={accountPassword}
              onChange={e => setAccountPassword(e.target.value)}
              className={inputClass} placeholder="••••••••" required
            />
          </div>
        )}
        <div className="space-y-2">
          <label className={labelClass}>Nova Senha Administrativa</label>
          <input
            autoFocus={isDemoMode} type="password" value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            className={inputClass} placeholder="Mínimo 6 caracteres" required
          />
        </div>
        <div className="space-y-2">
          <label className={labelClass}>Confirmar Nova Senha</label>
          <input
            type="password" value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            className={inputClass} placeholder="••••••••" required
          />
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 text-red-600 rounded-xl text-xs font-bold border border-red-100">
          {error}
        </div>
      )}

      <div className="flex gap-4 pt-2">
        <button
          type="button" onClick={onCancel}
          className="flex-1 px-4 py-4 border-2 border-slate-200 text-slate-500 rounded-2xl hover:bg-slate-50 font-title-md text-xs uppercase tracking-wider transition-colors"
        >
          Voltar
        </button>
        <button
          type="submit" disabled={submitting}
          className="flex-1 px-4 py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-2xl font-title-md text-xs uppercase tracking-wider shadow-lg shadow-indigo-200 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
        >
          <KeyRound size={16} /> Redefinir Senha
        </button>
      </div>
    </form>
  );
};
