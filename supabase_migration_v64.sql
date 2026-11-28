-- Migration v64: Business geolocation coordinates for "Negocios cerca de mí" discovery
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

CREATE INDEX IF NOT EXISTS idx_tenants_lat_lng
  ON public.tenants (latitude, longitude);
