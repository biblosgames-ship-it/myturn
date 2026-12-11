-- ==============================================================================
-- Migration v70: Temporary Print/Order File Uploads (PDF, JPG, PNG, Word) — 24h Auto-Expiry
-- Creates Storage bucket `order-files`, tracking table `order_attachments`,
-- and automatic 24-hour purge function (+ optional pg_cron schedule).
-- Idempotent and safe to run multiple times.
-- ==============================================================================

-- 1. Storage bucket for temporary client documents (15 MB limit per file)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'order-files',
  'order-files',
  true,
  15728640,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 15728640,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage policies for order-files bucket
DROP POLICY IF EXISTS "Public upload order files" ON storage.objects;
CREATE POLICY "Public upload order files"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'order-files');

DROP POLICY IF EXISTS "Public read order files" ON storage.objects;
CREATE POLICY "Public read order files"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'order-files');

DROP POLICY IF EXISTS "Authenticated delete expired order files" ON storage.objects;
CREATE POLICY "Authenticated delete expired order files"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'order-files');

-- 2. Tracking table for 24-hour file lifecycle
CREATE TABLE IF NOT EXISTS public.order_attachments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE NOT NULL,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  session_id TEXT,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_size BIGINT DEFAULT 0,
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  expires_at TIMESTAMPTZ DEFAULT (timezone('utc'::text, now()) + interval '24 hours') NOT NULL,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_order_attachments_tenant_expires
  ON public.order_attachments (tenant_id, expires_at)
  WHERE deleted_at IS NULL;

ALTER TABLE public.order_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clients can register uploaded order files" ON public.order_attachments;
CREATE POLICY "Clients can register uploaded order files"
  ON public.order_attachments
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Read active order attachments" ON public.order_attachments;
CREATE POLICY "Read active order attachments"
  ON public.order_attachments
  FOR SELECT
  TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND (
      expires_at > now()
      OR (auth.uid() IS NOT NULL AND public.is_tenant_member(tenant_id))
      OR public.is_superadmin()
    )
  );

DROP POLICY IF EXISTS "Tenant members manage order attachments" ON public.order_attachments;
CREATE POLICY "Tenant members manage order attachments"
  ON public.order_attachments
  FOR UPDATE
  TO authenticated
  USING (public.is_tenant_member(tenant_id) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id) OR public.is_superadmin());

-- 3. Server-side purge function (deletes expired storage objects & marks deleted_at)
CREATE OR REPLACE FUNCTION public.purge_expired_order_attachments()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  WITH expired AS (
    SELECT id, storage_path
    FROM public.order_attachments
    WHERE deleted_at IS NULL
      AND expires_at <= now()
  ),
  removed_storage AS (
    DELETE FROM storage.objects
    WHERE bucket_id = 'order-files'
      AND name IN (SELECT storage_path FROM expired)
  ),
  marked AS (
    UPDATE public.order_attachments
    SET deleted_at = now()
    WHERE id IN (SELECT id FROM expired)
    RETURNING id
  )
  SELECT count(*) INTO v_count FROM marked;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_expired_order_attachments() TO authenticated;

-- 4. Optional hourly pg_cron schedule (runs automatically if pg_cron extension is enabled)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'miturno-purge-expired-order-files',
      '0 * * * *',
      $cron$SELECT public.purge_expired_order_attachments();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- pg_cron not enabled on this tier; client/dashboard cleanup handles expiration seamlessly
  NULL;
END $$;

NOTIFY pgrst, 'reload schema';
