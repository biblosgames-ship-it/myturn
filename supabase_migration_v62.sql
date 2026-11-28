-- Migration v62: Multi-professional access (Staff & Receptionist login + self-profile management)
-- Run this in Supabase SQL Editor to enable independent staff/receptionist accounts.

ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS access_role TEXT DEFAULT 'professional',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- Index for instant email auto-linking when an invited professional or receptionist signs in
CREATE INDEX IF NOT EXISTS idx_staff_members_email_lower
  ON public.staff_members (lower(email));

CREATE INDEX IF NOT EXISTS idx_staff_members_user_id
  ON public.staff_members (user_id);

-- Allow authenticated users to find their own invited staff_members row by email or user_id
DROP POLICY IF EXISTS "Staff can view own invited row" ON public.staff_members;
CREATE POLICY "Staff can view own invited row"
  ON public.staff_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(email) = lower(auth.jwt() ->> 'email')
  );

-- Allow a linked professional to update their own profile (name, role, image_url) or claim their user_id on first sign-in
DROP POLICY IF EXISTS "Staff can update own profile" ON public.staff_members;
CREATE POLICY "Staff can update own profile"
  ON public.staff_members
  FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(email) = lower(auth.jwt() ->> 'email')
  )
  WITH CHECK (
    user_id = auth.uid()
    OR lower(email) = lower(auth.jwt() ->> 'email')
  );
