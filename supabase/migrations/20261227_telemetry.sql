-- ==========================================
-- Monitoramento de erros + funil (2026-12-27)
-- Rodar no SQL Editor do Supabase (projeto SmartPOS).
-- Idempotente: pode rodar mais de uma vez.
--
-- Ordem segura de publicação: o código é fail-soft, então pode publicar
-- o código ANTES ou DEPOIS desta migração — sem a tabela, a telemetria
-- simplesmente não grava e nada quebra para o lojista. Com a tabela, os
-- eventos/erros começam a aparecer no Painel do Administrador.
--
-- Segurança:
-- - Inserção só pelo backend (service-role, via POST /api/telemetry,
--   que valida/sanitiza o payload e aplica rate limiting). Nenhuma
--   policy de INSERT para anon/authenticated: o navegador não grava
--   direto nesta tabela.
-- - Leitura só do admin mestre (mesmo critério das outras migrações).
-- - Sem dado pessoal: nada de e-mail/CPF/telefone; user_id só quando
--   logado, para o Samuel saber qual loja bateu no erro.
-- ==========================================

CREATE TABLE IF NOT EXISTS public.telemetry_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('event', 'error')),
  name TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  session_id TEXT,
  route TEXT,
  message TEXT,
  stack TEXT,
  user_agent TEXT,
  props JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS telemetry_events_name_created_idx
  ON public.telemetry_events (name, created_at DESC);
CREATE INDEX IF NOT EXISTS telemetry_events_kind_created_idx
  ON public.telemetry_events (kind, created_at DESC);

ALTER TABLE public.telemetry_events ENABLE ROW LEVEL SECURITY;

-- Leitura: só o admin mestre (o painel roda com a sessão dele).
DROP POLICY IF EXISTS "telemetry_admin_read" ON public.telemetry_events;
CREATE POLICY "telemetry_admin_read" ON public.telemetry_events
  FOR SELECT
  USING (auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com');

-- Sem policy de INSERT/UPDATE/DELETE: só o backend (service-role,
-- que ignora RLS) escreve. Grants mínimos para o PostgREST enxergar
-- a tabela na leitura do admin.
REVOKE ALL ON public.telemetry_events FROM anon;
GRANT SELECT ON public.telemetry_events TO authenticated;

-- Retenção (decisão do Samuel, rodar manualmente quando quiser limpar):
-- DELETE FROM public.telemetry_events WHERE created_at < now() - interval '90 days';
