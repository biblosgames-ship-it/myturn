// Edge Function: Serves a business logo as a real HTTP image even when stored as base64 data URI,
// so WhatsApp / Facebook / iMessage link previews can always render the business logo.

export const config = {
  runtime: 'edge',
};

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return buffer;
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || '').trim();
  const fallbackLogoUrl = `${url.origin}/logo-minurno-5.png`;

  if (!slug) {
    return Response.redirect(fallbackLogoUrl, 302);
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
      return Response.redirect(fallbackLogoUrl, 302);
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
    const encoded = encodeURIComponent(slug);
    const filter = isUuid
      ? `or=(id.eq.${encoded},slug.ilike.${encoded})`
      : `slug=ilike.${encoded}`;

    const res = await fetch(`${supabaseUrl}/rest/v1/tenants?${filter}&select=*&limit=1`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });

    if (!res.ok) {
      return Response.redirect(fallbackLogoUrl, 302);
    }

    const rows = await res.json();
    const tenant = Array.isArray(rows) ? rows[0] : null;
    const rawLogo = String(tenant?.logo_url || tenant?.logo || tenant?.cover_url || '').trim();

    if (!rawLogo) {
      return Response.redirect(fallbackLogoUrl, 302);
    }

    if (rawLogo.startsWith('https://') || rawLogo.startsWith('http://')) {
      return Response.redirect(rawLogo, 302);
    }

    if (rawLogo.startsWith('/')) {
      return Response.redirect(`${url.origin}${rawLogo}`, 302);
    }

    const dataUriMatch = rawLogo.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (dataUriMatch) {
      const mimeType = dataUriMatch[1];
      const base64Data = dataUriMatch[2];
      const buffer = decodeBase64ToArrayBuffer(base64Data);
      return new Response(buffer, {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      });
    }
  } catch (err) {
    console.error('business-logo error:', err);
  }

  return Response.redirect(fallbackLogoUrl, 302);
}
