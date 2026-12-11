-- ==============================================================================
-- Migration v71: Real Web Push Notifications (Automatic & Manual Reminders)
-- Supports frequent-client cadence reminders + upcoming appointment reminders.
-- Idempotent and safe to run multiple times.
-- ==============================================================================

-- 1. Store per-business push reminder mode (auto vs manual) & preferences
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS push_reminder_settings JSONB DEFAULT '{
    "enabled": true,
    "mode": "auto",
    "appointmentHoursBefore": 2,
    "frequentClientReminders": true
  }'::jsonb;

-- 2. Track appointment reminder delivery so no appointment gets notified twice
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS push_reminder_sent_at TIMESTAMPTZ DEFAULT NULL;

-- 3. Push subscriptions registered by client devices (Android, iOS 16.4+ PWA, Desktop)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  session_id TEXT,
  client_name TEXT,
  client_phone TEXT,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  last_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (tenant_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_tenant_active
  ON public.push_subscriptions (tenant_id, is_active);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_session
  ON public.push_subscriptions (tenant_id, session_id);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user
  ON public.push_subscriptions (tenant_id, user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can register push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Clients can register push subscriptions"
  ON public.push_subscriptions
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Clients can refresh own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Clients can refresh own push subscriptions"
  ON public.push_subscriptions
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Tenant members can read own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Tenant members can read own push subscriptions"
  ON public.push_subscriptions
  FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id) OR public.is_superadmin());

DROP POLICY IF EXISTS "Tenant members can delete own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Tenant members can delete own push subscriptions"
  ON public.push_subscriptions
  FOR DELETE
  TO authenticated
  USING (public.is_tenant_member(tenant_id) OR public.is_superadmin());

NOTIFY pgrst, 'reload schema';
