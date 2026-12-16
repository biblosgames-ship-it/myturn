-- Migration v74: Scalability composite indexes for thousands of tenants & hundreds of thousands of appointments
-- Safe & idempotent: uses IF NOT EXISTS and guards optional tables/columns.

-- 1. Appointments: fast owner dashboard window (recent + future 3-12+ months) & client today-only queue
CREATE INDEX IF NOT EXISTS idx_appointments_tenant_datetime
  ON public.appointments (tenant_id, date_time);

CREATE INDEX IF NOT EXISTS idx_appointments_tenant_status_datetime
  ON public.appointments (tenant_id, status, date_time);

CREATE INDEX IF NOT EXISTS idx_appointments_tenant_staff_datetime
  ON public.appointments (tenant_id, staff_id, date_time);

-- Partial index for fast global cron reminder scan (next 24h unnotified active appointments)
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_appointments_cron_reminders
    ON public.appointments (date_time)
    WHERE status IN ('waiting', 'pending') AND push_reminder_sent_at IS NULL;
EXCEPTION WHEN undefined_column THEN NULL;
END $$;

-- 2. Tenants: fast public directory pagination, slug lookup & server search
CREATE INDEX IF NOT EXISTS idx_tenants_created_at_desc
  ON public.tenants (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tenants_slug
  ON public.tenants (slug);

-- Enable pg_trgm for fast ILIKE '%search%' across thousands of businesses
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_tenants_name_trgm
  ON public.tenants USING gin (name gin_trgm_ops);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenants_address_trgm
    ON public.tenants USING gin (address gin_trgm_ops);
EXCEPTION WHEN undefined_column THEN NULL;
END $$;

-- 3. Transactions: fast recent 180-day finance dashboard & per-staff isolation
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_created_desc
  ON public.transactions (tenant_id, created_at DESC);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_transactions_tenant_staff_created_desc
    ON public.transactions (tenant_id, staff_id, created_at DESC);
EXCEPTION WHEN undefined_column THEN NULL;
END $$;

-- 4. Staff, Services, Messages, Push Subscriptions & Same-Day Waitlist
CREATE INDEX IF NOT EXISTS idx_staff_members_tenant
  ON public.staff_members (tenant_id);

CREATE INDEX IF NOT EXISTS idx_services_tenant
  ON public.services (tenant_id);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_messages_tenant_created
    ON public.messages (tenant_id, created_at DESC);
EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active_tenant
    ON public.push_subscriptions (tenant_id)
    WHERE is_active = true;
EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_waitlist_alerts_tenant_day_active
    ON public.waitlist_alerts (tenant_id, target_date)
    WHERE is_active = true;
EXCEPTION WHEN undefined_table OR undefined_column THEN NULL;
END $$;
