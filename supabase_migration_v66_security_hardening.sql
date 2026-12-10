-- ==============================================================================
-- Migration v66: Comprehensive Security Hardening (Anti-Privilege Escalation & RLS)
-- Protects against DevTools / F12 role tampering, cross-tenant takeover,
-- billing/plan forgery, exposed claim tokens, open customer_debts, platform_ads,
-- and unauthorized storage overwrites.
-- ==============================================================================

-- ==============================================================================
-- 0. ENSURE REQUIRED COLUMNS EXIST (IDEMPOTENT SAFETY GUARD)
-- ==============================================================================
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS owner TEXT,
  ADD COLUMN IF NOT EXISTS owner_email TEXT,
  ADD COLUMN IF NOT EXISTS owner_phone TEXT,
  ADD COLUMN IF NOT EXISTS claim_token TEXT,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS featured_badge TEXT DEFAULT 'DESTACADO',
  ADD COLUMN IF NOT EXISTS show_global_ads BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active';

-- ==============================================================================
-- 1. HARDENED IDENTITY & AUTHORIZATION HELPERS
-- ==============================================================================

-- SuperAdmin check MUST trust ONLY cryptographically signed JWT email or app_metadata
-- NEVER trust editable public.users.role!
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@myturn.app',
      'miturno.me@gmail.com',
      'carlossbl017@gmail.com'
    )
    OR coalesce((auth.jwt() -> 'app_metadata' ->> 'is_superadmin')::boolean, false);
$$;

CREATE OR REPLACE FUNCTION public.tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id FROM public.users WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_auth_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_superadmin()
    OR (
      p_tenant_id IS NOT NULL
      AND p_tenant_id = public.tenant_id()
      AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_owner(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_superadmin()
    OR (
      p_tenant_id IS NOT NULL
      AND p_tenant_id = public.tenant_id()
      AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber')
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_superadmin() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.tenant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tenant_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_tenant_owner(UUID) TO authenticated;

-- ==============================================================================
-- 2. TRIGGER GUARD ON public.users (BLOCKS ROLE & TENANT_ID TAMPERING VIA F12)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.protect_users_privilege_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow SQL Editor / service_role, verified SECURITY DEFINER RPCs, and JWT-verified SuperAdmins
  IF auth.uid() IS NULL
     OR current_setting('myturn.bypass_privilege_guard', true) = 'on'
     OR public.is_superadmin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.id <> auth.uid() THEN
      RAISE EXCEPTION 'Permiso denegado: solo puedes crear tu propio perfil.';
    END IF;
    IF NEW.role IS NULL OR trim(NEW.role) = '' THEN
      NEW.role := 'client';
    END IF;
    IF lower(NEW.role) <> 'client' OR NEW.tenant_id IS NOT NULL THEN
      RAISE EXCEPTION 'Permiso denegado: no puedes asignar rol privilegiado ni negocio directamente.';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id THEN
      RAISE EXCEPTION 'Permiso denegado: no puedes cambiar el identificador de usuario.';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'Permiso denegado: no puedes modificar tu rol ni el negocio asignado.';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_users_privilege_fields ON public.users;
CREATE TRIGGER trg_protect_users_privilege_fields
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_users_privilege_fields();

-- Tighten public.users RLS policies
DROP POLICY IF EXISTS "Users can read own profile and team" ON public.users;
DROP POLICY IF EXISTS "Users read own and team" ON public.users;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
DROP POLICY IF EXISTS "Users manage own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Users update own profile" ON public.users;

CREATE POLICY "Users can read own profile and team" ON public.users
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR (tenant_id IS NOT NULL AND public.is_tenant_member(tenant_id))
    OR public.is_superadmin()
  );

CREATE POLICY "Users can insert own profile" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() OR public.is_superadmin());

CREATE POLICY "Users can update own profile" ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_superadmin())
  WITH CHECK (id = auth.uid() OR public.is_superadmin());

-- ==============================================================================
-- 3. PRIVATE CLAIM TOKENS TABLE (PREVENTS PUBLIC LEAK OF claim_token)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.business_claim_tokens (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  token TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.business_claim_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "SuperAdmin manage claim tokens" ON public.business_claim_tokens;
CREATE POLICY "SuperAdmin manage claim tokens" ON public.business_claim_tokens
  FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- Migrate existing claim tokens out of public tenants table
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'claim_token'
  ) THEN
    INSERT INTO public.business_claim_tokens (tenant_id, token)
    SELECT id, claim_token
    FROM public.tenants
    WHERE claim_token IS NOT NULL AND trim(claim_token) <> ''
    ON CONFLICT (tenant_id) DO UPDATE SET token = EXCLUDED.token;

    -- Scrub claim_token from publicly readable tenants rows
    PERFORM set_config('myturn.bypass_privilege_guard', 'on', true);
    UPDATE public.tenants SET claim_token = NULL WHERE claim_token IS NOT NULL;
  END IF;
END $$;

-- ==============================================================================
-- 4. TRIGGER GUARD ON public.tenants (LOCKS BILLING, STATUS & CLAIM TOKENS)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.protect_tenants_billing_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_email TEXT;
BEGIN
  v_jwt_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));

  -- If SuperAdmin sets claim_token on tenants, vault it into private business_claim_tokens
  -- and keep tenants.claim_token NULL so public SELECT never leaks it.
  IF public.is_superadmin() OR auth.uid() IS NULL THEN
    IF NEW.claim_token IS NOT NULL AND trim(NEW.claim_token) <> '' THEN
      IF TG_OP = 'UPDATE' THEN
        INSERT INTO public.business_claim_tokens (tenant_id, token)
        VALUES (NEW.id, trim(NEW.claim_token))
        ON CONFLICT (tenant_id) DO UPDATE SET token = EXCLUDED.token, created_at = now();
        NEW.claim_token := NULL;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF current_setting('myturn.bypass_privilege_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Force safe SaaS trial defaults on any non-superadmin insert
    NEW.plan_id := 'Free';
    NEW.expiry_date := now() + interval '30 days';
    NEW.is_featured := false;
    NEW.featured_badge := 'DESTACADO';
    NEW.show_global_ads := true;
    NEW.status := 'active';
    NEW.claim_token := NULL;
    IF v_jwt_email <> '' THEN
      NEW.owner := v_jwt_email;
      NEW.owner_email := v_jwt_email;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Preserve SaaS billing, promotion, ownership, and suspension controls
    NEW.plan_id := OLD.plan_id;
    NEW.expiry_date := OLD.expiry_date;
    NEW.is_featured := OLD.is_featured;
    NEW.featured_badge := OLD.featured_badge;
    NEW.show_global_ads := OLD.show_global_ads;
    NEW.claim_token := NULL;
    NEW.owner := OLD.owner;
    NEW.owner_email := OLD.owner_email;
    IF lower(coalesce(OLD.status, '')) = 'suspended' THEN
      NEW.status := OLD.status;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_tenants_billing_fields ON public.tenants;
CREATE TRIGGER trg_protect_tenants_billing_fields
  BEFORE INSERT OR UPDATE ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_tenants_billing_fields();

-- Also vault claim_token AFTER INSERT when SuperAdmin creates a new pre-configured proposal
CREATE OR REPLACE FUNCTION public.vault_new_tenant_claim_token()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.claim_token IS NOT NULL AND trim(NEW.claim_token) <> '' THEN
    INSERT INTO public.business_claim_tokens (tenant_id, token)
    VALUES (NEW.id, trim(NEW.claim_token))
    ON CONFLICT (tenant_id) DO UPDATE SET token = EXCLUDED.token, created_at = now();

    PERFORM set_config('myturn.bypass_privilege_guard', 'on', true);
    UPDATE public.tenants SET claim_token = NULL WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vault_new_tenant_claim_token ON public.tenants;
CREATE TRIGGER trg_vault_new_tenant_claim_token
  AFTER INSERT ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.vault_new_tenant_claim_token();

-- Harden public.tenants RLS policies
DROP POLICY IF EXISTS "Allow tenant creation" ON public.tenants;
DROP POLICY IF EXISTS "Authenticated create tenant" ON public.tenants;
DROP POLICY IF EXISTS "Owners update own tenant" ON public.tenants;
DROP POLICY IF EXISTS "Owners and superadmin update tenant" ON public.tenants;
DROP POLICY IF EXISTS "Allow updates for owners and admins" ON public.tenants;
DROP POLICY IF EXISTS "Allow public lookup by claim token" ON public.tenants;

CREATE POLICY "Authenticated create tenant" ON public.tenants
  FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "Owners and superadmin update tenant" ON public.tenants
  FOR UPDATE TO authenticated
  USING (public.is_tenant_owner(id))
  WITH CHECK (public.is_tenant_owner(id));

-- ==============================================================================
-- 5. VERIFIED SERVER-SIDE RPCs FOR ALL ROLE / TENANT LINKING FLOWS
-- ==============================================================================

-- 5A. Provision a new business (30-day Free trial) & link caller as owner
CREATE OR REPLACE FUNCTION public.provision_my_business(
  p_name TEXT,
  p_slug TEXT DEFAULT NULL,
  p_industry TEXT DEFAULT 'General',
  p_category TEXT DEFAULT 'Belleza',
  p_professional_name TEXT DEFAULT NULL,
  p_professional_title TEXT DEFAULT NULL,
  p_slogan TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_existing_tid UUID;
  v_is_admin BOOLEAN := public.is_superadmin();
  v_base_name TEXT;
  v_slug TEXT;
  v_new_tid UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para crear un negocio.';
  END IF;

  SELECT tenant_id INTO v_existing_tid FROM public.users WHERE id = v_uid;

  -- Non-admins who already own a business reuse their existing tenant
  IF v_existing_tid IS NOT NULL AND NOT v_is_admin THEN
    RETURN v_existing_tid;
  END IF;

  v_base_name := coalesce(nullif(trim(p_name), ''), 'Mi Negocio');
  v_slug := lower(regexp_replace(coalesce(nullif(trim(p_slug), ''), v_base_name), '[^a-zA-Z0-9-]+', '-', 'g'));
  v_slug := trim(both '-' FROM v_slug);
  IF v_slug = '' THEN
    v_slug := 'mi-negocio';
  END IF;

  -- Ensure slug uniqueness
  IF EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug) THEN
    v_slug := v_slug || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 5);
  END IF;

  PERFORM set_config('myturn.bypass_privilege_guard', 'on', true);

  INSERT INTO public.tenants (
    name,
    slug,
    category,
    industry,
    plan_id,
    expiry_date,
    professional_name,
    professional_title,
    slogan,
    owner,
    owner_email,
    owner_phone,
    is_open,
    booking_mode,
    status
  ) VALUES (
    v_base_name,
    v_slug,
    coalesce(nullif(trim(p_category), ''), 'Belleza'),
    coalesce(nullif(trim(p_industry), ''), 'General'),
    'Free',
    now() + interval '30 days',
    coalesce(nullif(trim(p_professional_name), ''), v_base_name),
    coalesce(nullif(trim(p_professional_title), ''), 'Especialista'),
    coalesce(nullif(trim(p_slogan), ''), 'Reserva tu turno sin esperar fila.'),
    v_email,
    v_email,
    nullif(trim(p_phone), ''),
    true,
    'online',
    'active'
  )
  RETURNING id INTO v_new_tid;

  INSERT INTO public.users (id, tenant_id, role, full_name, phone)
  VALUES (
    v_uid,
    v_new_tid,
    CASE WHEN v_is_admin THEN 'superadmin' ELSE 'owner' END,
    coalesce(nullif(trim(p_professional_name), ''), 'Propietario'),
    nullif(trim(p_phone), '')
  )
  ON CONFLICT (id) DO UPDATE
  SET tenant_id = EXCLUDED.tenant_id,
      role = CASE WHEN v_is_admin THEN 'superadmin' ELSE 'owner' END,
      full_name = coalesce(nullif(EXCLUDED.full_name, ''), public.users.full_name),
      phone = coalesce(EXCLUDED.phone, public.users.phone);

  RETURN v_new_tid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.provision_my_business(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- 5B. Server-verified auto-linking for owners & invited staff/receptionists on login
CREATE OR REPLACE FUNCTION public.sync_my_business_membership()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_meta_name TEXT := coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', '');
  v_is_admin BOOLEAN := public.is_superadmin();
  v_user RECORD;
  v_tenant RECORD;
  v_staff RECORD;
  v_assigned_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('role', NULL, 'tenant_id', NULL);
  END IF;

  PERFORM set_config('myturn.bypass_privilege_guard', 'on', true);

  SELECT id, role, tenant_id, full_name, phone INTO v_user
  FROM public.users WHERE id = v_uid;

  -- 1. SuperAdmin verified by JWT email
  IF v_is_admin THEN
    INSERT INTO public.users (id, role, tenant_id, full_name)
    VALUES (v_uid, 'superadmin', v_user.tenant_id, coalesce(nullif(v_meta_name, ''), v_user.full_name, 'Super Admin'))
    ON CONFLICT (id) DO UPDATE SET role = 'superadmin';

    RETURN jsonb_build_object('role', 'superadmin', 'tenant_id', v_user.tenant_id);
  END IF;

  -- 2. Already linked to a business with a non-client role
  IF v_user.id IS NOT NULL
     AND v_user.tenant_id IS NOT NULL
     AND lower(coalesce(v_user.role, 'client')) <> 'client' THEN
    SELECT id, name, slug INTO v_tenant FROM public.tenants WHERE id = v_user.tenant_id;
    RETURN jsonb_build_object(
      'role', v_user.role,
      'tenant_id', v_user.tenant_id,
      'tenant_name', v_tenant.name,
      'tenant_slug', v_tenant.slug
    );
  END IF;

  -- 3. Check if an existing tenant has this verified JWT email as owner_email or owner
  IF v_email <> '' THEN
    SELECT id, name, slug INTO v_tenant
    FROM public.tenants
    WHERE lower(trim(coalesce(owner_email, ''))) = v_email
       OR lower(trim(coalesce(owner, ''))) = v_email
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_tenant.id IS NOT NULL THEN
      INSERT INTO public.users (id, tenant_id, role, full_name)
      VALUES (v_uid, v_tenant.id, 'owner', coalesce(nullif(v_meta_name, ''), v_user.full_name, 'Propietario'))
      ON CONFLICT (id) DO UPDATE
      SET tenant_id = v_tenant.id,
          role = 'owner';

      RETURN jsonb_build_object(
        'role', 'owner',
        'tenant_id', v_tenant.id,
        'tenant_name', v_tenant.name,
        'tenant_slug', v_tenant.slug
      );
    END IF;

    -- 4. Check if invited in staff_members by verified JWT email
    SELECT id, tenant_id, name, access_role, user_id INTO v_staff
    FROM public.staff_members
    WHERE lower(trim(coalesce(email, ''))) = v_email
      AND coalesce(is_active, true) = true
    LIMIT 1;

    IF v_staff.id IS NOT NULL THEN
      v_assigned_role := CASE WHEN v_staff.access_role = 'receptionist' THEN 'receptionist' ELSE 'staff' END;

      IF v_staff.user_id IS NULL THEN
        UPDATE public.staff_members SET user_id = v_uid WHERE id = v_staff.id;
      END IF;

      INSERT INTO public.users (id, tenant_id, role, full_name)
      VALUES (v_uid, v_staff.tenant_id, v_assigned_role, coalesce(nullif(v_staff.name, ''), nullif(v_meta_name, ''), 'Profesional'))
      ON CONFLICT (id) DO UPDATE
      SET tenant_id = v_staff.tenant_id,
          role = v_assigned_role;

      SELECT id, name, slug INTO v_tenant FROM public.tenants WHERE id = v_staff.tenant_id;

      RETURN jsonb_build_object(
        'role', v_assigned_role,
        'tenant_id', v_staff.tenant_id,
        'tenant_name', v_tenant.name,
        'tenant_slug', v_tenant.slug
      );
    END IF;
  END IF;

  -- 5. Default client profile
  IF v_user.id IS NULL THEN
    INSERT INTO public.users (id, role, tenant_id, full_name)
    VALUES (v_uid, 'client', NULL, coalesce(nullif(v_meta_name, ''), 'Cliente'))
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'role', coalesce(v_user.role, 'client'),
    'tenant_id', v_user.tenant_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_my_business_membership() TO authenticated;

-- 5C. Safe public preview of a claimable business ONLY by exact secret claim_token
CREATE OR REPLACE FUNCTION public.get_business_for_claim(p_claim_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token TEXT := trim(coalesce(p_claim_token, ''));
  v_tenant RECORD;
BEGIN
  IF length(v_token) < 8 THEN
    RETURN NULL;
  END IF;

  SELECT t.id, t.name, t.slug, t.logo, t.logo_url, t.industry, t.plan_id, t.professional_name, t.status
  INTO v_tenant
  FROM public.business_claim_tokens bct
  JOIN public.tenants t ON t.id = bct.tenant_id
  WHERE bct.token = v_token
  LIMIT 1;

  IF v_tenant.id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_tenant.id,
    'name', v_tenant.name,
    'slug', v_tenant.slug,
    'logo', v_tenant.logo,
    'logo_url', v_tenant.logo_url,
    'industry', v_tenant.industry,
    'plan_id', v_tenant.plan_id,
    'professional_name', v_tenant.professional_name,
    'status', v_tenant.status
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_business_for_claim(TEXT) TO anon, authenticated;

-- 5D. Server-verified business claiming by secret token
CREATE OR REPLACE FUNCTION public.claim_business_by_token(
  p_claim_token TEXT,
  p_full_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_token TEXT := trim(coalesce(p_claim_token, ''));
  v_is_admin BOOLEAN := public.is_superadmin();
  v_tid UUID;
  v_tenant RECORD;
BEGIN
  IF v_uid IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Debes iniciar sesión para reclamar este negocio.';
  END IF;

  IF length(v_token) < 8 THEN
    RAISE EXCEPTION 'Token de vinculación inválido.';
  END IF;

  SELECT tenant_id INTO v_tid
  FROM public.business_claim_tokens
  WHERE token = v_token
  FOR UPDATE;

  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'El enlace de vinculación no es válido o ya fue utilizado.';
  END IF;

  PERFORM set_config('myturn.bypass_privilege_guard', 'on', true);

  UPDATE public.tenants
  SET owner = v_email,
      owner_email = v_email,
      status = 'active',
      claim_token = NULL
  WHERE id = v_tid
  RETURNING id, name, slug INTO v_tenant;

  DELETE FROM public.business_claim_tokens WHERE tenant_id = v_tid;

  INSERT INTO public.users (id, tenant_id, role, full_name)
  VALUES (
    v_uid,
    v_tid,
    CASE WHEN v_is_admin THEN 'superadmin' ELSE 'owner' END,
    coalesce(nullif(trim(p_full_name), ''), 'Propietario')
  )
  ON CONFLICT (id) DO UPDATE
  SET tenant_id = v_tid,
      role = CASE WHEN v_is_admin THEN 'superadmin' ELSE 'owner' END,
      full_name = coalesce(nullif(trim(p_full_name), ''), public.users.full_name);

  RETURN jsonb_build_object(
    'tenant_id', v_tenant.id,
    'name', v_tenant.name,
    'slug', v_tenant.slug
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_business_by_token(TEXT, TEXT) TO authenticated;

-- 5E. Server-verified invite code redemption (used by BarberAuth registration)
CREATE OR REPLACE FUNCTION public.redeem_invite_code(
  p_invite_code TEXT,
  p_business_name TEXT,
  p_slug TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_code TEXT := upper(trim(coalesce(p_invite_code, '')));
  v_is_admin BOOLEAN := public.is_superadmin();
  v_tid UUID;
  v_biz_name TEXT := coalesce(nullif(trim(p_business_name), ''), 'Mi Negocio');
  v_slug TEXT;
BEGIN
  IF v_uid IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Debes iniciar sesión para activar una invitación.';
  END IF;

  IF v_code = '' THEN
    RAISE EXCEPTION 'Código de invitación inválido.';
  END IF;

  SELECT id INTO v_tid
  FROM public.tenants
  WHERE name = ('Invitación: ' || v_code)
    AND (owner IS NULL OR trim(owner) = '' OR owner = 'Pendiente')
  FOR UPDATE
  LIMIT 1;

  IF v_tid IS NULL THEN
    RAISE EXCEPTION 'Código de invitación no encontrado o ya utilizado.';
  END IF;

  v_slug := lower(regexp_replace(coalesce(nullif(trim(p_slug), ''), v_biz_name), '[^a-zA-Z0-9-]+', '-', 'g'));
  v_slug := trim(both '-' FROM v_slug);
  IF v_slug = '' THEN v_slug := 'mi-negocio'; END IF;
  IF EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug AND id <> v_tid) THEN
    v_slug := v_slug || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 5);
  END IF;

  PERFORM set_config('myturn.bypass_privilege_guard', 'on', true);

  UPDATE public.tenants
  SET name = v_biz_name,
      slug = v_slug,
      plan_id = 'Free',
      expiry_date = now() + interval '30 days',
      owner = v_email,
      owner_email = v_email,
      status = 'active',
      claim_token = NULL
  WHERE id = v_tid;

  DELETE FROM public.business_claim_tokens WHERE tenant_id = v_tid;

  INSERT INTO public.users (id, tenant_id, role, full_name)
  VALUES (
    v_uid,
    v_tid,
    CASE WHEN v_is_admin THEN 'superadmin' ELSE 'owner' END,
    v_biz_name
  )
  ON CONFLICT (id) DO UPDATE
  SET tenant_id = v_tid,
      role = CASE WHEN v_is_admin THEN 'superadmin' ELSE 'owner' END,
      full_name = v_biz_name;

  RETURN v_tid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_invite_code(TEXT, TEXT, TEXT) TO authenticated;

-- 5F. SuperAdmin-only helper to read/regenerate private claim tokens
CREATE OR REPLACE FUNCTION public.superadmin_get_claim_tokens()
RETURNS TABLE(tenant_id UUID, token TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Permiso denegado: solo SuperAdmin.';
  END IF;
  RETURN QUERY SELECT bct.tenant_id, bct.token FROM public.business_claim_tokens bct;
END;
$$;

GRANT EXECUTE ON FUNCTION public.superadmin_get_claim_tokens() TO authenticated;

-- ==============================================================================
-- 6. CLOSE OPEN RLS POLICIES (customer_debts, platform_ads, saved_tenants, etc.)
-- ==============================================================================

-- 6A. customer_debts (was completely open USING (true)!)
DO $$
BEGIN
  IF to_regclass('public.customer_debts') IS NOT NULL THEN
    ALTER TABLE public.customer_debts ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow select customer_debts" ON public.customer_debts;
    DROP POLICY IF EXISTS "Allow insert customer_debts" ON public.customer_debts;
    DROP POLICY IF EXISTS "Allow update customer_debts" ON public.customer_debts;
    DROP POLICY IF EXISTS "Allow delete customer_debts" ON public.customer_debts;
    DROP POLICY IF EXISTS "Tenant staff manage own customer_debts" ON public.customer_debts;

    CREATE POLICY "Tenant staff manage own customer_debts"
      ON public.customer_debts
      FOR ALL TO authenticated
      USING (public.is_tenant_member(tenant_id))
      WITH CHECK (public.is_tenant_member(tenant_id));
  END IF;
END $$;

-- 6B. platform_ads (was writable by ANY authenticated user!)
DO $$
BEGIN
  IF to_regclass('public.platform_ads') IS NOT NULL THEN
    ALTER TABLE public.platform_ads ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Public read platform ads" ON public.platform_ads;
    DROP POLICY IF EXISTS "Superadmin manage platform ads" ON public.platform_ads;

    CREATE POLICY "Public read platform ads"
      ON public.platform_ads
      FOR SELECT
      USING (is_active = true OR public.is_superadmin());

    CREATE POLICY "Superadmin manage platform ads"
      ON public.platform_ads
      FOR ALL TO authenticated
      USING (public.is_superadmin())
      WITH CHECK (public.is_superadmin());
  END IF;
END $$;

-- 6C. transactions (strictly tenant business members & SuperAdmin)
DROP POLICY IF EXISTS "Owners manage transactions" ON public.transactions;
DROP POLICY IF EXISTS "Transactions isolation" ON public.transactions;
CREATE POLICY "Owners manage transactions"
  ON public.transactions
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

-- 6D. inventory (public read for storefront, write strictly tenant business members)
DROP POLICY IF EXISTS "Owners manage inventory" ON public.inventory;
DROP POLICY IF EXISTS "Inventory isolation" ON public.inventory;
CREATE POLICY "Owners manage inventory"
  ON public.inventory
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

-- 6E. services & work_stations (public read, write strictly tenant business members)
DROP POLICY IF EXISTS "Owners manage services" ON public.services;
DROP POLICY IF EXISTS "Owners and admins manage services" ON public.services;
DROP POLICY IF EXISTS "Services isolation" ON public.services;
CREATE POLICY "Owners and admins manage services"
  ON public.services
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Owners manage stations" ON public.work_stations;
DROP POLICY IF EXISTS "Station isolation" ON public.work_stations;
CREATE POLICY "Owners manage stations"
  ON public.work_stations
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

-- 6F. staff_members (public read, owners manage, staff self-update own profile)
DROP POLICY IF EXISTS "Owners manage staff" ON public.staff_members;
DROP POLICY IF EXISTS "Owners and admins manage staff" ON public.staff_members;
DROP POLICY IF EXISTS "Staff isolation" ON public.staff_members;
CREATE POLICY "Owners and admins manage staff"
  ON public.staff_members
  FOR ALL TO authenticated
  USING (public.is_tenant_owner(tenant_id))
  WITH CHECK (public.is_tenant_owner(tenant_id));

-- 6G. appointments (public queue read + insert kept for clients; UPDATE/DELETE strictly scoped)
DROP POLICY IF EXISTS "Owners and clients manage appointments" ON public.appointments;
DROP POLICY IF EXISTS "Owners and clients update appointments" ON public.appointments;
DROP POLICY IF EXISTS "Owners and clients delete appointments" ON public.appointments;
DROP POLICY IF EXISTS "Appointments isolation" ON public.appointments;

CREATE POLICY "Owners and clients update appointments"
  ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    public.is_tenant_member(tenant_id)
    OR client_user_id = auth.uid()
    OR client_id = auth.uid()
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id)
    OR client_user_id = auth.uid()
    OR client_id = auth.uid()
  );

CREATE POLICY "Owners and clients delete appointments"
  ON public.appointments
  FOR DELETE TO authenticated
  USING (
    public.is_tenant_member(tenant_id)
    OR client_user_id = auth.uid()
    OR client_id = auth.uid()
  );

-- 6H. saved_tenants (drop wide-open anonymous USING (true) policy)
DROP POLICY IF EXISTS "Allow anonymous management by device_id" ON public.saved_tenants;
DROP POLICY IF EXISTS "Allow management by user_id or device_id" ON public.saved_tenants;
DROP POLICY IF EXISTS "Manage saved tenants" ON public.saved_tenants;

CREATE POLICY "Manage saved tenants"
  ON public.saved_tenants
  FOR ALL
  USING (
    (auth.uid() IS NOT NULL AND user_id = auth.uid())
    OR (auth.uid() IS NULL AND user_id IS NULL)
    OR public.is_superadmin()
  )
  WITH CHECK (
    (auth.uid() IS NOT NULL AND user_id = auth.uid())
    OR (auth.uid() IS NULL AND user_id IS NULL)
    OR public.is_superadmin()
  );

-- 6I. support_tickets, reviews, messages & demo_requests
DROP POLICY IF EXISTS "Users manage own tickets" ON public.support_tickets;
CREATE POLICY "Users manage own tickets"
  ON public.support_tickets
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Owners manage reviews" ON public.reviews;
CREATE POLICY "Owners manage reviews"
  ON public.reviews
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "Owners manage messages" ON public.messages;
DROP POLICY IF EXISTS "Owners delete messages" ON public.messages;
DROP POLICY IF EXISTS "Allow owners manage messages" ON public.messages;
CREATE POLICY "Owners manage messages"
  ON public.messages
  FOR UPDATE TO authenticated
  USING (public.is_tenant_member(tenant_id))
  WITH CHECK (public.is_tenant_member(tenant_id));

CREATE POLICY "Owners delete messages"
  ON public.messages
  FOR DELETE TO authenticated
  USING (public.is_tenant_member(tenant_id));

DO $$
BEGIN
  IF to_regclass('public.demo_requests') IS NOT NULL THEN
    DROP POLICY IF EXISTS "SuperAdmin manage demo requests" ON public.demo_requests;
    CREATE POLICY "SuperAdmin manage demo requests"
      ON public.demo_requests
      FOR ALL TO authenticated
      USING (public.is_superadmin())
      WITH CHECK (public.is_superadmin());
  END IF;
END $$;

-- ==============================================================================
-- 7. HARDEN STORAGE BUCKETS (logos & staff-avatars — NO ANON WRITES, TENANT SCOPED)
-- ==============================================================================

DROP POLICY IF EXISTS "Authenticated upload logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload logos" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload staff avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update staff avatars" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete staff avatars" ON storage.objects;
DROP POLICY IF EXISTS "Tenant members upload own logos" ON storage.objects;
DROP POLICY IF EXISTS "Tenant members update own logos" ON storage.objects;
DROP POLICY IF EXISTS "Tenant members delete own logos" ON storage.objects;
DROP POLICY IF EXISTS "Tenant members upload own staff avatars" ON storage.objects;
DROP POLICY IF EXISTS "Tenant members update own staff avatars" ON storage.objects;
DROP POLICY IF EXISTS "Tenant members delete own staff avatars" ON storage.objects;

CREATE POLICY "Tenant members upload own logos"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'logos'
    AND (
      public.is_superadmin()
      OR (
        public.tenant_id() IS NOT NULL
        AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
        AND (
          name LIKE (public.tenant_id()::text || '/%')
          OR name LIKE (public.tenant_id()::text || '_%')
          OR name LIKE (public.tenant_id()::text || '.%')
        )
      )
    )
  );

CREATE POLICY "Tenant members update own logos"
  ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'logos'
    AND (
      public.is_superadmin()
      OR (
        public.tenant_id() IS NOT NULL
        AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
        AND (
          name LIKE (public.tenant_id()::text || '/%')
          OR name LIKE (public.tenant_id()::text || '_%')
          OR name LIKE (public.tenant_id()::text || '.%')
        )
      )
    )
  );

CREATE POLICY "Tenant members delete own logos"
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'logos'
    AND (
      public.is_superadmin()
      OR (
        public.tenant_id() IS NOT NULL
        AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
        AND (
          name LIKE (public.tenant_id()::text || '/%')
          OR name LIKE (public.tenant_id()::text || '_%')
          OR name LIKE (public.tenant_id()::text || '.%')
        )
      )
    )
  );

CREATE POLICY "Tenant members upload own staff avatars"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'staff-avatars'
    AND (
      public.is_superadmin()
      OR (
        public.tenant_id() IS NOT NULL
        AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
        AND (
          name LIKE (public.tenant_id()::text || '/%')
          OR name LIKE (public.tenant_id()::text || '_%')
        )
      )
    )
  );

CREATE POLICY "Tenant members update own staff avatars"
  ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'staff-avatars'
    AND (
      public.is_superadmin()
      OR (
        public.tenant_id() IS NOT NULL
        AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
        AND (
          name LIKE (public.tenant_id()::text || '/%')
          OR name LIKE (public.tenant_id()::text || '_%')
        )
      )
    )
  );

CREATE POLICY "Tenant members delete own staff avatars"
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'staff-avatars'
    AND (
      public.is_superadmin()
      OR (
        public.tenant_id() IS NOT NULL
        AND lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'barber', 'staff', 'receptionist')
        AND (
          name LIKE (public.tenant_id()::text || '/%')
          OR name LIKE (public.tenant_id()::text || '_%')
        )
      )
    )
  );

NOTIFY pgrst, 'reload schema';
