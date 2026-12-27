import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Variáveis do Supabase não encontradas. Verifique seu arquivo .env');
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

/**
 * Colunas de `profiles` que o navegador pode ler.
 *
 * NUNCA use select('*') em profiles: a tabela guarda
 * `admin_password_hash` (hash scrypt da senha administrativa), que não
 * pode ir para o navegador — nem o do próprio dono. A migração
 * 20261226_hide_admin_hash.sql revoga o SELECT dessa coluna para
 * anon/authenticated, então select('*') passa a falhar com
 * "permission denied". Liste sempre as colunas explicitamente.
 */
export const PROFILE_COLUMNS =
  'id, email, full_name, role, subscription_status, subscription_expiry, store_name, last_seen_at, last_sale_at, created_at, updated_at, expires_at, asaas_customer_id' as const;

/**
 * Headers com o JWT da sessão atual, para as rotas autenticadas da API
 * (/api/asaas/*). Sem sessão, retorna só o Content-Type e a API responde 401.
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}
