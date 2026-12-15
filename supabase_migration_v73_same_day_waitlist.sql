-- ==============================================================================
-- MIGRATION V73: Same-Day Waitlist Alerts ("Avísame si se libera un espacio hoy")
-- Alerts automatically expire at the end of the day (expires_at / alert_date).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.waitlist_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id UUID NULL,
  session_id TEXT NOT NULL,
  client_name TEXT,
  alert_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expires_at TIMESTAMPTZ NOT NULL,
  notified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_waitlist_alerts_tenant_date
  ON public.waitlist_alerts (tenant_id, alert_date, notified, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_alerts_unique_day_session
  ON public.waitlist_alerts (tenant_id, session_id, alert_date);

ALTER TABLE public.waitlist_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public insert same-day waitlist alert" ON public.waitlist_alerts;
CREATE POLICY "Public insert same-day waitlist alert"
  ON public.waitlist_alerts
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete own waitlist alert" ON public.waitlist_alerts;
CREATE POLICY "Public delete own waitlist alert"
  ON public.waitlist_alerts
  FOR DELETE TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Tenant members manage waitlist alerts" ON public.waitlist_alerts;
CREATE POLICY "Tenant members manage waitlist alerts"
  ON public.waitlist_alerts
  FOR ALL TO authenticated
  USING (public.is_tenant_member(tenant_id) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id) OR public.is_superadmin());
