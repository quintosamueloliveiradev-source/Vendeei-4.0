-- ==========================================
-- Endurecimento de segurança (2026-12-26)
-- Rodar no SQL Editor do Supabase. Idempotente: pode rodar mais de uma vez.
--
-- 1) app_settings passa a ter RLS:
--    - leitura pública só do anúncio global e das configs de catálogo
--      (a vitrine pública precisa disso);
--    - escrita só do dono do catálogo (catalog_settings_<uid>) ou do
--      admin mestre. Chaves como admin_password/subscription_price
--      deixam de ser legíveis/graváveis por qualquer usuário logado.
-- 2) profiles: usuário comum não consegue mais alterar o próprio
--    role/subscription_status/subscription_expiry (auto-ativação).
--    Quem altera é o backend com service-role (webhook do Asaas),
--    o admin mestre ou você pelo SQL Editor.
-- ==========================================

-- Colunas que o código já usa mas o schema.sql original não criava
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS catalog_open BOOLEAN DEFAULT true;

-- ---------- app_settings: RLS ----------
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_public_read" ON public.app_settings;
CREATE POLICY "app_settings_public_read" ON public.app_settings
  FOR SELECT
  USING (
    key = 'global_announcement'
    OR key LIKE 'catalog_settings_%'
    OR (auth.role() = 'authenticated' AND key = 'subscription_price')
    OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com'
  );

DROP POLICY IF EXISTS "app_settings_owner_write" ON public.app_settings;
CREATE POLICY "app_settings_owner_write" ON public.app_settings
  FOR INSERT
  WITH CHECK (
    key = 'catalog_settings_' || auth.uid()::text
    OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com'
  );

DROP POLICY IF EXISTS "app_settings_owner_update" ON public.app_settings;
CREATE POLICY "app_settings_owner_update" ON public.app_settings
  FOR UPDATE
  USING (
    key = 'catalog_settings_' || auth.uid()::text
    OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com'
  )
  WITH CHECK (
    key = 'catalog_settings_' || auth.uid()::text
    OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com'
  );

DROP POLICY IF EXISTS "app_settings_owner_delete" ON public.app_settings;
CREATE POLICY "app_settings_owner_delete" ON public.app_settings
  FOR DELETE
  USING (
    key = 'catalog_settings_' || auth.uid()::text
    OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com'
  );

-- ---------- profiles: trava de campos privilegiados ----------
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS TRIGGER AS $$
BEGIN
  -- Backend (service-role), SQL Editor e admin mestre podem tudo
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR auth.jwt() ->> 'email' = 'backup02atelietetemimos@gmail.com' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Perfil novo sempre nasce como cliente em trial (máx. 7 dias)
    NEW.role := 'customer';
    NEW.subscription_status := 'trial';
    IF NEW.subscription_expiry IS NULL
       OR NEW.subscription_expiry > now() + interval '7 days' THEN
      NEW.subscription_expiry := now() + interval '7 days';
    END IF;
    NEW.expires_at := NULL;
    RETURN NEW;
  END IF;

  -- UPDATE: campos de assinatura/cargo são imutáveis pelo próprio usuário,
  -- exceto marcar a própria assinatura como expirada (o app faz isso ao
  -- detectar o vencimento; só piora o próprio acesso, nunca melhora).
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.subscription_expiry IS DISTINCT FROM OLD.subscription_expiry
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR (NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
         AND NEW.subscription_status <> 'expired') THEN
    RAISE EXCEPTION 'Campos de assinatura só podem ser alterados pelo servidor.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_guard_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileged_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE PROCEDURE public.guard_profile_privileged_fields();
