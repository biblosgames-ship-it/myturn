-- ==============================================================================
-- MIGRATION V72: Staff Compensation Type (Porcentaje vs Alquiler de Asiento)
-- + Strict Financial & Agenda Privacy for Chair-Rental Professionals
-- ==============================================================================

-- 1. Add compensation_type column to staff_members ('percentage' | 'chair_rental')
ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS user_id UUID,
  ADD COLUMN IF NOT EXISTS access_role TEXT DEFAULT 'professional',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS compensation_type TEXT NOT NULL DEFAULT 'percentage';

-- Ensure existing rows have a clean compensation_type
UPDATE public.staff_members
SET compensation_type = 'percentage'
WHERE compensation_type IS NULL
   OR lower(trim(compensation_type)) NOT IN ('percentage', 'chair_rental');

-- 2. Helper: resolve the authenticated user's staff_members.id within a tenant
CREATE OR REPLACE FUNCTION public.my_staff_member_id(p_tenant_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.staff_members
  WHERE tenant_id = p_tenant_id
    AND (
      user_id = auth.uid()
      OR (
        coalesce(trim(email), '') <> ''
        AND lower(trim(email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
      )
    )
  ORDER BY created_at ASC
  LIMIT 1;
$$;

-- 3. Helper: check whether a given staff_members.id is in 'chair_rental' mode
CREATE OR REPLACE FUNCTION public.is_chair_rental_staff(p_staff_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members
    WHERE id = p_staff_id
      AND lower(coalesce(compensation_type, 'percentage')) = 'chair_rental'
  );
$$;

-- 4. Helper: strict transaction access rule
--    - SuperAdmin: full access
--    - Chair-rental professional transactions: ONLY that exact professional (never owner, never other staff)
--    - Percentage professional / owner / store transactions:
--        * Owner / Admin / legacy 'barber' owner: full access (excluding chair_rental above)
--        * Non-owner staff: ONLY their own transactions (staff_id = my_staff_member_id)
CREATE OR REPLACE FUNCTION public.can_access_transaction(p_tenant_id UUID, p_staff_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_superadmin()
    OR (
      public.is_tenant_member(p_tenant_id)
      AND (
        CASE
          WHEN p_staff_id IS NOT NULL AND public.is_chair_rental_staff(p_staff_id) THEN
            public.my_staff_member_id(p_tenant_id) = p_staff_id
          WHEN lower(coalesce(public.get_auth_role(), '')) IN ('owner', 'admin', 'barber') THEN
            true
          ELSE
            p_staff_id IS NOT NULL AND p_staff_id = public.my_staff_member_id(p_tenant_id)
        END
      )
    );
$$;

GRANT EXECUTE ON FUNCTION public.my_staff_member_id(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_chair_rental_staff(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_transaction(UUID, UUID) TO authenticated;

-- 5. Enforce privacy at RLS level on public.transactions
DROP POLICY IF EXISTS "Owners manage transactions" ON public.transactions;
DROP POLICY IF EXISTS "Transactions isolation" ON public.transactions;
DROP POLICY IF EXISTS "Staff and owner scoped transactions" ON public.transactions;

CREATE POLICY "Staff and owner scoped transactions"
  ON public.transactions
  FOR ALL TO authenticated
  USING (public.can_access_transaction(tenant_id, staff_id))
  WITH CHECK (public.can_access_transaction(tenant_id, staff_id));

-- 6. Protect chair-rental appointments from owner edits/deletes (clients can still cancel their own)
DROP POLICY IF EXISTS "Owners and clients update appointments" ON public.appointments;
DROP POLICY IF EXISTS "Owners and clients delete appointments" ON public.appointments;

CREATE POLICY "Owners and clients update appointments"
  ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    public.is_superadmin()
    OR client_user_id = auth.uid()
    OR client_id = auth.uid()
    OR (
      public.is_tenant_member(tenant_id)
      AND (
        staff_id IS NULL
        OR NOT public.is_chair_rental_staff(staff_id)
        OR public.my_staff_member_id(tenant_id) = staff_id
      )
    )
  )
  WITH CHECK (
    public.is_superadmin()
    OR client_user_id = auth.uid()
    OR client_id = auth.uid()
    OR (
      public.is_tenant_member(tenant_id)
      AND (
        staff_id IS NULL
        OR NOT public.is_chair_rental_staff(staff_id)
        OR public.my_staff_member_id(tenant_id) = staff_id
      )
    )
  );

CREATE POLICY "Owners and clients delete appointments"
  ON public.appointments
  FOR DELETE TO authenticated
  USING (
    public.is_superadmin()
    OR client_user_id = auth.uid()
    OR client_id = auth.uid()
    OR (
      public.is_tenant_member(tenant_id)
      AND (
        staff_id IS NULL
        OR NOT public.is_chair_rental_staff(staff_id)
        OR public.my_staff_member_id(tenant_id) = staff_id
      )
    )
  );
