// Vercel Serverless Function (Node.js): Manual Web Push delivery for a business's subscribed clients.
// Verifies the caller's Supabase JWT & membership in the requested tenant before sending.

import webpush from 'web-push';

function getEnv(name: string): string {
  return (process.env[name] || '').trim().replace(/^["']|["']$/g, '');
}

const GLOBAL_ADMIN_EMAILS = [
  'admin@myturn.app',
  'miturno.me@gmail.com',
  'carlossbl017@gmail.com',
  'jcpr211085@gmail.com',
  'admin@miturno.me',
  'biblosgames@gmail.com',
];

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const supabaseUrl = (getEnv('VITE_SUPABASE_URL') || getEnv('SUPABASE_URL')).replace(/\/$/, '');
  const serviceKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = getEnv('VITE_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY');
  const vapidPublic = getEnv('VITE_VAPID_PUBLIC_KEY') || getEnv('VAPID_PUBLIC_KEY');
  const vapidPrivate = getEnv('VAPID_PRIVATE_KEY');
  const vapidSubject = getEnv('VAPID_SUBJECT') || 'mailto:miturno.me@gmail.com';

  if (!vapidPublic || !vapidPrivate) {
    res.status(503).json({
      error: 'Faltan las variables VAPID (VITE_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY) en Vercel para enviar Push reales.',
    });
    return;
  }

  if (!supabaseUrl || (!serviceKey && !anonKey)) {
    res.status(500).json({ error: 'Configuración de Supabase incompleta en el servidor.' });
    return;
  }

  // 1. Verify caller JWT via Supabase Auth
  const authHeader = String(req.headers?.authorization || '');
  const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!accessToken) {
    res.status(401).json({ error: 'Sesión requerida para enviar notificaciones.' });
    return;
  }

  const { tenantId, title, body, url, targetClientName, targetClientPhone, targetSessionIds, broadcastAll } = req.body || {};
  if (!tenantId || !title || !body) {
    res.status(400).json({ error: 'Faltan datos obligatorios (tenantId, title, body).' });
    return;
  }

  const dbKey = serviceKey || anonKey;
  const dbAuthBearer = serviceKey ? serviceKey : accessToken;

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonKey || dbKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!userRes.ok) {
      res.status(401).json({ error: 'Sesión inválida o expirada.' });
      return;
    }
    const authUser = await userRes.json();
    const callerEmail = String(authUser?.email || '').toLowerCase().trim();
    const isSuperAdmin = GLOBAL_ADMIN_EMAILS.includes(callerEmail);

    if (!isSuperAdmin) {
      const profileRes = await fetch(
        `${supabaseUrl}/rest/v1/users?id=eq.${encodeURIComponent(authUser.id)}&select=tenant_id,role&limit=1`,
        {
          headers: {
            apikey: dbKey,
            Authorization: `Bearer ${dbAuthBearer}`,
          },
        }
      );
      const profiles = await profileRes.json().catch(() => []);
      const prof = Array.isArray(profiles) ? profiles[0] : null;
      const allowedRoles = ['owner', 'barber', 'staff', 'receptionist', 'superadmin', 'admin'];
      if (!prof || prof.tenant_id !== tenantId || !allowedRoles.includes(String(prof.role || '').toLowerCase())) {
        res.status(403).json({ error: 'No tienes permisos para enviar notificaciones de este negocio.' });
        return;
      }
    }

    // 2. Fetch active push subscriptions for this tenant
    const subsRes = await fetch(
      `${supabaseUrl}/rest/v1/push_subscriptions?tenant_id=eq.${encodeURIComponent(tenantId)}&is_active=eq.true&select=*`,
      {
        headers: {
          apikey: dbKey,
          Authorization: `Bearer ${dbAuthBearer}`,
        },
      }
    );

    if (!subsRes.ok) {
      const errTxt = await subsRes.text();
      res.status(500).json({ error: `Error leyendo suscripciones: ${errTxt}` });
      return;
    }

    const allSubs: any[] = (await subsRes.json()) || [];
    let targets = allSubs;

    if (!broadcastAll && Array.isArray(targetSessionIds) && targetSessionIds.length > 0) {
      const sessionSet = new Set(targetSessionIds.map((s: any) => String(s || '').trim()).filter(Boolean));
      targets = allSubs.filter((s) => s.session_id && sessionSet.has(String(s.session_id).trim()));
    } else if (!broadcastAll && (targetClientName || targetClientPhone)) {
      const normPhone = String(targetClientPhone || '').replace(/\D/g, '');
      const normName = String(targetClientName || '').trim().toLowerCase();
      targets = allSubs.filter((s) => {
        const sPhone = String(s.client_phone || '').replace(/\D/g, '');
        const sName = String(s.client_name || '').trim().toLowerCase();
        if (normPhone && sPhone && (sPhone.endsWith(normPhone.slice(-8)) || normPhone.endsWith(sPhone.slice(-8)))) {
          return true;
        }
        if (normName && sName && (sName.includes(normName) || normName.includes(sName))) {
          return true;
        }
        return false;
      });
    }

    if (targets.length === 0) {
      res.status(200).json({
        ok: true,
        sent: 0,
        totalSubscribers: allSubs.length,
        message: 'Este cliente aún no ha activado notificaciones push en su celular.',
      });
      return;
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const payload = JSON.stringify({
      title: String(title).slice(0, 120),
      body: String(body).slice(0, 260),
      url: url || '/',
      icon: '/pwa-192x192.png',
    });

    let sent = 0;
    const deadIds: string[] = [];
    const sentIds: string[] = [];

    await Promise.all(
      targets.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload
          );
          sent += 1;
          sentIds.push(sub.id);
        } catch (pushErr: any) {
          const status = pushErr?.statusCode;
          if (status === 404 || status === 410) {
            deadIds.push(sub.id);
          }
        }
      })
    );

    const nowIso = new Date().toISOString();
    if (sentIds.length > 0) {
      await fetch(
        `${supabaseUrl}/rest/v1/push_subscriptions?id=in.(${sentIds.join(',')})`,
        {
          method: 'PATCH',
          headers: {
            apikey: dbKey,
            Authorization: `Bearer ${dbAuthBearer}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ last_notified_at: nowIso }),
        }
      );
    }

    if (deadIds.length > 0) {
      await fetch(
        `${supabaseUrl}/rest/v1/push_subscriptions?id=in.(${deadIds.join(',')})`,
        {
          method: 'PATCH',
          headers: {
            apikey: dbKey,
            Authorization: `Bearer ${dbAuthBearer}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ is_active: false }),
        }
      );
    }

    res.status(200).json({ ok: true, sent, totalSubscribers: allSubs.length });
  } catch (err: any) {
    console.error('send-push error:', err);
    res.status(500).json({ error: err?.message || 'Error interno enviando notificación push.' });
  }
}
