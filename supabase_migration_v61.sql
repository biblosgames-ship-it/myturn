-- ==============================================================================
-- MIGRATION V61: DEMO REQUESTS (CAPTACIÓN DE LEADS DESDE LA LANDING PAGE B2B)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.demo_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  category TEXT DEFAULT 'Belleza',
  whatsapp TEXT NOT NULL,
  daily_clients INTEGER DEFAULT 12,
  notes TEXT,
  status TEXT DEFAULT 'new', -- 'new' | 'contacted' | 'converted' | 'archived'
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_demo_requests_created_at ON public.demo_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_demo_requests_status ON public.demo_requests(status);

ALTER TABLE public.demo_requests ENABLE ROW LEVEL SECURITY;

-- Cualquier visitante de la landing page puede solicitar una demo gratis
DROP POLICY IF EXISTS "Public insert demo requests" ON public.demo_requests;
CREATE POLICY "Public insert demo requests" ON public.demo_requests
  FOR INSERT WITH CHECK (true);

-- Solo SuperAdmins pueden consultar y gestionar los leads de demo
DROP POLICY IF EXISTS "SuperAdmin manage demo requests" ON public.demo_requests;
CREATE POLICY "SuperAdmin manage demo requests" ON public.demo_requests
  FOR ALL USING (public.is_superadmin());

NOTIFY pgrst, 'reload schema';
