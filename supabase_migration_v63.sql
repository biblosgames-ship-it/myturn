-- Migration v63: Business cover photo (portada del local) for immersive client directory cards
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS cover_url TEXT;
