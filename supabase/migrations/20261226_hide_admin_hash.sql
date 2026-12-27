-- ==========================================
-- Esconder o hash da senha administrativa do navegador (2026-12-26)
-- Rodar no SQL Editor do Supabase. Idempotente.
--
-- ⚠️ ORDEM IMPORTA: rode esta migração DEPOIS de publicar o código novo
-- (que lê profiles com lista explícita de colunas — PROFILE_COLUMNS em
-- lib/supabase.ts). Se rodar antes, o site antigo, que faz select('*')
-- em profiles, quebra ao carregar o perfil ("permission denied").
-- Código novo + banco antigo: funciona. Banco novo + código antigo: quebra.
--
-- Por que não basta "REVOKE SELECT (admin_password_hash)"?
-- No Postgres, se existe grant de SELECT na TABELA inteira (o padrão do
-- Supabase para anon/authenticated), revogar só a coluna NÃO tira o
-- acesso. É preciso revogar o SELECT da tabela e conceder de volta
-- apenas as colunas seguras. O mesmo vale para INSERT/UPDATE.
-- service_role e postgres não são afetados: a API continua lendo e
-- gravando o hash normalmente.
-- ==========================================

-- Garante as colunas que o frontend lê explicitamente
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS asaas_customer_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS admin_password_hash TEXT;

-- Visitante sem login não tem nada que ler/gravar em profiles
REVOKE ALL ON public.profiles FROM anon;

-- Usuário logado: só as colunas seguras (todas menos admin_password_hash).
-- RLS continua valendo por cima disso (dono/admin mestre).
REVOKE SELECT, INSERT, UPDATE ON public.profiles FROM authenticated;

GRANT SELECT (
  id, email, full_name, role, subscription_status, subscription_expiry,
  store_name, last_seen_at, last_sale_at, created_at, updated_at,
  expires_at, asaas_customer_id
) ON public.profiles TO authenticated;

GRANT INSERT (
  id, email, full_name, role, subscription_status, subscription_expiry,
  store_name, last_seen_at, last_sale_at, created_at, updated_at,
  expires_at, asaas_customer_id
) ON public.profiles TO authenticated;

GRANT UPDATE (
  id, email, full_name, role, subscription_status, subscription_expiry,
  store_name, last_seen_at, last_sale_at, created_at, updated_at,
  expires_at, asaas_customer_id
) ON public.profiles TO authenticated;

-- Resultado: select('*') em profiles a partir do navegador falha com
-- "permission denied for table profiles" — é o comportamento desejado.
-- Quem precisar ler perfil no frontend deve listar as colunas
-- (PROFILE_COLUMNS em lib/supabase.ts), nunca '*'.
