-- ==========================================
-- Rodada 2 de segurança (2026-12-26)
-- Rodar no SQL Editor do Supabase. Idempotente: pode rodar mais de uma vez.
--
-- 1) Senha administrativa POR USUÁRIO, só como hash:
--    - profiles.admin_password_hash guarda o hash scrypt criado pela API
--      (POST /api/admin-password/set). A senha em si nunca fica no banco.
--    - A antiga senha global em texto puro (app_settings 'admin_password',
--      que na prática nem era lida e valia 'admin' para todo mundo) é apagada.
--    - Quem ainda não configurou será convidado a criar a senha na primeira
--      ação protegida (estorno, reset, importação).
-- 2) Tabela customers com RLS de verdade:
--    - Só o lojista dono (auth.uid() = user_id) acessa os próprios clientes
--      pelo navegador. A vitrine pública NÃO lê mais essa tabela: o
--      reconhecimento por telefone virou POST /api/catalog/customer-lookup
--      no servidor, que devolve só {found, firstName}.
-- ==========================================

-- ---------- 1) Senha admin por usuário ----------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_password_hash TEXT;

-- Remove a senha global antiga em texto puro, se existir
DELETE FROM public.app_settings WHERE key = 'admin_password';

-- Estende a trava da rodada 1: o hash da senha admin também só pode ser
-- alterado pelo backend (service-role), pelo SQL Editor ou pelo admin
-- mestre — nunca direto pelo navegador do próprio usuário.
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'customer';
    NEW.subscription_status := 'trial';
    IF NEW.subscription_expiry IS NULL
       OR NEW.subscription_expiry > now() + interval '7 days' THEN
      NEW.subscription_expiry := now() + interval '7 days';
    END IF;
    NEW.expires_at := NULL;
    NEW.admin_password_hash := NULL;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.subscription_expiry IS DISTINCT FROM OLD.subscription_expiry
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.admin_password_hash IS DISTINCT FROM OLD.admin_password_hash
     OR (NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
         AND NEW.subscription_status <> 'expired') THEN
    RAISE EXCEPTION 'Campos de assinatura/senha só podem ser alterados pelo servidor.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_guard_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileged_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE PROCEDURE public.guard_profile_privileged_fields();

-- ---------- 2) Customers: cria se não existir + RLS do dono ----------
-- Em produção a tabela já existe; o CREATE abaixo só serve para
-- instalações novas e não altera a tabela existente.
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  name TEXT,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  cpf TEXT,
  total_spent NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Colunas que o código usa, caso a tabela antiga não tenha alguma
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS last_name TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS cpf TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS total_spent NUMERIC DEFAULT 0;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Sem políticas públicas/anon: só o dono, autenticado.
-- (O backend usa service-role e ignora RLS, como deve ser.)
DROP POLICY IF EXISTS "customers_owner_all" ON public.customers;
CREATE POLICY "customers_owner_all" ON public.customers
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
