-- ==============================================================================
-- MIGRATION V60: ADD NEW SUPERADMIN EMAIL (carlossbl017@gmail.com)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_superadmin() 
RETURNS BOOLEAN AS $$
  SELECT 
    COALESCE(LOWER(auth.jwt() ->> 'email') IN ('admin@myturn.app', 'miturno.me@gmail.com', 'carlossbl017@gmail.com'), false)
    OR
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'superadmin'));
$$ LANGUAGE sql STABLE SECURITY DEFINER;

UPDATE public.users 
SET role = 'superadmin' 
WHERE id IN (
  SELECT id FROM auth.users 
  WHERE LOWER(email) IN ('admin@myturn.app', 'miturno.me@gmail.com', 'carlossbl017@gmail.com')
);
