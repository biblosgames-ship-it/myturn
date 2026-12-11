// Vercel Routing Middleware (Vite / non-Next.js)
// Serves business-specific Open Graph tags (logo, name, slogan) to WhatsApp,
// Facebook, Instagram, iMessage, Telegram, X/Twitter, and other link preview crawlers.

const RESERVED_PATHS = new Set([
  '',
  'barber',
  'superadmin',
  'para-negocios',
  'negocios',
  'landing',
  'demo',
  'empezar',
  'crear-negocio',
  'reset-password',
]);

const SOCIAL_BOT_REGEX =
  /WhatsApp|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|TelegramBot|Slackbot|Discordbot|Applebot|Instagram|Meta-ExternalAgent|Pinterest|SkypeUriPreview|vkShare|Embedly|Quora Link Preview/i;

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveOgImage(tenant: any, origin: string, lookupKey: string): string {
  const candidates = [tenant?.logo_url, tenant?.logo, tenant?.cover_url];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      return trimmed;
    }
    if (trimmed.startsWith('/')) {
      return `${origin}${trimmed}`;
    }
    if (trimmed.startsWith('data:image/')) {
      const slugOrId = tenant?.slug || tenant?.id || lookupKey;
      return `${origin}/api/business-logo?slug=${encodeURIComponent(String(slugOrId))}`;
    }
  }
  return `${origin}/logo-minurno-5.png`;
}

export default async function middleware(request: Request) {
  const userAgent = request.headers.get('user-agent') || '';

  // Fast path: human browsers bypass immediately with zero latency overhead
  if (!SOCIAL_BOT_REGEX.test(userAgent)) {
    return;
  }

  const url = new URL(request.url);
  const rawPath = url.pathname.replace(/^\/|\/$/g, '');
  let decodedPath = rawPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    decodedPath = rawPath;
  }

  // Ignore static files and internal API routes
  if (decodedPath.includes('.') || decodedPath.startsWith('_') || decodedPath.startsWith('api/')) {
    return;
  }

  // Support both /<slug> and /?barber=<slug>
  const barberParam = (url.searchParams.get('barber') || '').trim();
  const lookupKey = !RESERVED_PATHS.has(decodedPath.toLowerCase())
    ? decodedPath
    : barberParam;

  if (!lookupKey) {
    return;
  }

  try {
    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '')
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/\/$/, '');
    const supabaseKey = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '')
      .trim()
      .replace(/^["']|["']$/g, '');

    if (!supabaseUrl || !supabaseKey) {
      return;
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lookupKey);
    const encodedKey = encodeURIComponent(lookupKey);
    const filter = isUuid
      ? `or=(id.eq.${encodedKey},slug.ilike.${encodedKey})`
      : `slug=ilike.${encodedKey}`;

    const response = await fetch(
      `${supabaseUrl}/rest/v1/tenants?${filter}&select=*&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      }
    );

    if (!response.ok) {
      return;
    }

    const tenants = await response.json();
    if (!Array.isArray(tenants) || tenants.length === 0) {
      return;
    }

    const tenant = tenants[0];
    const businessName = (tenant.name || 'Mi Turno').trim();
    const businessSlogan =
      (tenant.slogan || '').trim() ||
      `Reserva tu cita en línea en ${businessName} y mira la fila en vivo sin hacer espera.`;
    const businessLogo = resolveOgImage(tenant, url.origin, lookupKey);
    const canonicalUrl = tenant.slug ? `${url.origin}/${tenant.slug}` : url.href;

    const safeTitle = escapeHtml(`${businessName} | Mi Turno`);
    const safeName = escapeHtml(businessName);
    const safeDesc = escapeHtml(businessSlogan);
    const safeImg = escapeHtml(businessLogo);
    const safeUrl = escapeHtml(canonicalUrl);

    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <title>${safeTitle}</title>
    <link rel="canonical" href="${safeUrl}" />
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Mi Turno" />
    <meta property="og:locale" content="es_DO" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:title" content="${safeName}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImg}" />
    <meta property="og:image:secure_url" content="${safeImg}" />
    <meta property="og:image:alt" content="Logo de ${safeName}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeName}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImg}" />
  </head>
  <body>
    <main>
      <h1>${safeName}</h1>
      <p>${safeDesc}</p>
      <img src="${safeImg}" alt="${safeName}" />
    </main>
  </body>
</html>`;

    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      },
    });
  } catch (err) {
    console.error('OG middleware error:', err);
  }

  return;
}

export const config = {
  matcher: ['/((?!api|assets|favicon.ico).*)'],
};
