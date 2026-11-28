-- ==============================================================================
-- Migration v65: Fix SuperAdmin DELETE permissions on public.tenants
-- Solves silent delete failure (missing FOR DELETE RLS policy) and safely
-- detaches public.users.tenant_id before deleting test businesses / invitations.
-- ==============================================================================

-- 1. Helper to identify SaaS SuperAdmins (by role or authorized email)
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND lower(coalesce(role, '')) IN ('admin', 'superadmin')
    )
    OR lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@myturn.app',
      'miturno.me@gmail.com',
      'carlossbl017@gmail.com'
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_superadmin() TO authenticated;

-- 2. Add explicit DELETE RLS policy on public.tenants for SuperAdmins
DROP POLICY IF EXISTS "Allow system deletes for Tenants" ON public.tenants;
DROP POLICY IF EXISTS "Allow superadmin deletes for Tenants" ON public.tenants;

CREATE POLICY "Allow superadmin deletes for Tenants"
ON public.tenants
FOR DELETE
TO authenticated
USING (public.is_superadmin());

-- 3. Also ensure SuperAdmins can UPDATE/INSERT any tenant cleanly
DROP POLICY IF EXISTS "Allow updates for owners and admins" ON public.tenants;
CREATE POLICY "Allow updates for owners and admins"
ON public.tenants
FOR UPDATE
TO authenticated
USING (
  id = public.tenant_id()
  OR public.is_superadmin()
)
WITH CHECK (
  id = public.tenant_id()
  OR public.is_superadmin()
);

-- 4. Bulletproof RPC to delete a business or invitation without deleting user accounts
CREATE OR REPLACE FUNCTION public.superadmin_delete_tenant(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_count INTEGER := 0;
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Permiso denegado: solo el SuperAdmin puede eliminar negocios o invitaciones.';
  END IF;

  -- Detach linked users FIRST so ON DELETE CASCADE on users(tenant_id) never deletes user profiles
  UPDATE public.users
  SET tenant_id = NULL
  WHERE tenant_id = p_tenant_id;

  -- Clean up any optional tables that might reference tenant_id without ON DELETE CASCADE
  IF to_regclass('public.staff_members') IS NOT NULL THEN
    DELETE FROM public.staff_members WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.appointments') IS NOT NULL THEN
    DELETE FROM public.appointments WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.services') IS NOT NULL THEN
    DELETE FROM public.services WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.work_stations') IS NOT NULL THEN
    DELETE FROM public.work_stations WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.transactions') IS NOT NULL THEN
    DELETE FROM public.transactions WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.inventory') IS NOT NULL THEN
    DELETE FROM public.inventory WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.saved_tenants') IS NOT NULL THEN
    DELETE FROM public.saved_tenants WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.reviews') IS NOT NULL THEN
    DELETE FROM public.reviews WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.messages') IS NOT NULL THEN
    DELETE FROM public.messages WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.support_tickets') IS NOT NULL THEN
    DELETE FROM public.support_tickets WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.customer_debts') IS NOT NULL THEN
    DELETE FROM public.customer_debts WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.business_ads') IS NOT NULL THEN
    DELETE FROM public.business_ads WHERE tenant_id = p_tenant_id;
  END IF;

  IF to_regclass('public.products') IS NOT NULL THEN
    DELETE FROM public.products WHERE tenant_id = p_tenant_id;
  END IF;

  -- Finally delete the tenant / invitation record itself
  DELETE FROM public.tenants WHERE id = p_tenant_id;
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  IF v_deleted_count = 0 THEN
    RAISE EXCEPTION 'No se encontró el registro con ID % para eliminar.', p_tenant_id;
  END IF;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.superadmin_delete_tenant(UUID) TO authenticated;
