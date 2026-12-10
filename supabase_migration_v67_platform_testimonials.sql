-- ==============================================================================
-- Migration v67: Platform Testimonials & Visibility Setting (Opiniones en Home)
-- Managed from SuperAdmin SaaS Dashboard, displayed below the bottom banner on ClientUserHub
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Superadmin manage platform settings" ON public.platform_settings;

CREATE POLICY "Public read platform settings"
  ON public.platform_settings
  FOR SELECT
  USING (true);

CREATE POLICY "Superadmin manage platform settings"
  ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- Default hidden until real testimonials are ready
INSERT INTO public.platform_settings (key, value)
VALUES ('show_testimonials', '{"enabled": false}'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.platform_testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  comment TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_location TEXT NOT NULL DEFAULT 'Santo Domingo, Rep. Dom.',
  author_photo_url TEXT,
  rating INTEGER NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.platform_testimonials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active platform testimonials" ON public.platform_testimonials;
DROP POLICY IF EXISTS "Superadmin manage platform testimonials" ON public.platform_testimonials;

CREATE POLICY "Public read active platform testimonials"
  ON public.platform_testimonials
  FOR SELECT
  USING (is_active = true OR public.is_superadmin());

CREATE POLICY "Superadmin manage platform testimonials"
  ON public.platform_testimonials
  FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- Seed 4 Dominican Republic sample testimonials only if table is empty
INSERT INTO public.platform_testimonials (
  title, comment, author_name, author_location, author_photo_url, rating, is_active, sort_order
)
SELECT v.title, v.comment, v.author_name, v.author_location, v.author_photo_url, v.rating, true, v.sort_order
FROM (
  VALUES
    (
      'La mejor plataforma de reservas',
      'Una experiencia increíble, me encanta lo fácil que es reservar mi turno y ver la fila en vivo sin perder tiempo esperando.',
      'Carla M.',
      'Santo Domingo, Rep. Dom.',
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=160&h=160&fit=crop&crop=faces',
      5,
      1
    ),
    (
      'Una herramienta útil y práctica',
      'Mi Turno me facilita la vida en el negocio. Los clientes agendan solos sin escribir por WhatsApp y el orden en caja es otro nivel.',
      'Daniel R.',
      'Santiago, Rep. Dom.',
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=160&h=160&fit=crop&crop=faces',
      5,
      2
    ),
    (
      'Ideal para encontrar barberías',
      'Llevo meses usando Mi Turno y es, con diferencia, la mejor plataforma de reservas que he probado. ¡Totalmente recomendable!',
      'Joel P.',
      'Punta Cana, Rep. Dom.',
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&h=160&fit=crop&crop=faces',
      5,
      3
    ),
    (
      'Mi opción preferida para cuidarme',
      'Es mi aplicación favorita para reservar salón y spa. Me ayuda a descubrir negocios cerca de mí y agendar en segundos.',
      'Camila G.',
      'La Romana, Rep. Dom.',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=160&h=160&fit=crop&crop=faces',
      5,
      4
    )
) AS v(title, comment, author_name, author_location, author_photo_url, rating, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.platform_testimonials);

NOTIFY pgrst, 'reload schema';
