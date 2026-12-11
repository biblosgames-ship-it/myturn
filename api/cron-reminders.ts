// Vercel Cron Serverless Function (Node.js):
// Runs daily (configured in vercel.json) to send automatic Web Push reminders
// ONLY for businesses with push_reminder_settings.enabled = true AND mode = 'auto':
//  1) Upcoming appointments scheduled for today/soon
//  2) Frequent clients whose visit cadence is due or overdue (max 1 reminder per 7 days)

import webpush from 'web-push';

function getEnv(name: string): string {
  return (process.env[name] || '').trim().replace(/^["']|["']$/g, '');
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export default async function handler(req: any, res: any) {
  // Optional CRON_SECRET verification when configured
  const cronSecret = getEnv('CRON_SECRET');
  if (cronSecret) {
    const auth = String(req.headers?.authorization || '');
    if (auth !== `Bearer ${cronSecret}`) {
      res.status(401).json({ error: 'Unauthorized cron invocation' });
      return;
    }
  }

  const supabaseUrl = (getEnv('VITE_SUPABASE_URL') || getEnv('SUPABASE_URL')).replace(/\/$/, '');
  const serviceKey = getEnv('SUPABASE_SERVICE_ROLE_KEY') || getEnv('VITE_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY');
  const vapidPublic = getEnv('VITE_VAPID_PUBLIC_KEY') || getEnv('VAPID_PUBLIC_KEY');
  const vapidPrivate = getEnv('VAPID_PRIVATE_KEY');
  const vapidSubject = getEnv('VAPID_SUBJECT') || 'mailto:miturno.me@gmail.com';

  if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate) {
    res.status(200).json({
      ok: false,
      skipped: true,
      reason: 'Missing SUPABASE or VAPID environment variables in Vercel.',
    });
    return;
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  let appointmentPushesSent = 0;
  let frequentPushesSent = 0;
  const now = new Date();
  const nowIso = now.toISOString();

  try {
    // 1. Fetch tenants
    const tenantsRes = await fetch(
      `${supabaseUrl}/rest/v1/tenants?select=id,name,slug,push_reminder_settings`,
      { headers }
    );
    if (!tenantsRes.ok) {
      res.status(500).json({ error: 'Failed to load tenants' });
      return;
    }
    const tenants: any[] = (await tenantsRes.json()) || [];

    for (const tenant of tenants) {
      const settings = tenant.push_reminder_settings || {
        enabled: true,
        mode: 'auto',
        appointmentHoursBefore: 2,
        frequentClientReminders: true,
      };
      if (settings.enabled === false || settings.mode !== 'auto') {
        continue;
      }

      // Fetch active push subscriptions for this tenant
      const subsRes = await fetch(
        `${supabaseUrl}/rest/v1/push_subscriptions?tenant_id=eq.${encodeURIComponent(tenant.id)}&is_active=eq.true&select=*`,
        { headers }
      );
      const subs: any[] = subsRes.ok ? (await subsRes.json()) || [] : [];
      if (subs.length === 0) continue;

      const businessUrl = tenant.slug ? `/${tenant.slug}` : '/';

      // A) Upcoming appointment reminders (next 24 hours, not yet notified)
      const horizonIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
      const aptsRes = await fetch(
        `${supabaseUrl}/rest/v1/appointments?tenant_id=eq.${encodeURIComponent(tenant.id)}&status=in.(waiting,pending)&push_reminder_sent_at=is.null&date_time=gte.${encodeURIComponent(nowIso)}&date_time=lte.${encodeURIComponent(horizonIso)}&select=id,client_name,date_time,session_id,client_user_id`,
        { headers }
      );
      const upcomingApts: any[] = aptsRes.ok ? (await aptsRes.json()) || [] : [];

      for (const apt of upcomingApts) {
        const cleanName = String(apt.client_name || 'Cliente').split(' (')[0].trim().toLowerCase();
        const matchedSubs = subs.filter(
          (s) =>
            (apt.client_user_id && s.user_id === apt.client_user_id) ||
            (apt.session_id && s.session_id === apt.session_id) ||
            (cleanName && s.client_name && String(s.client_name).toLowerCase().includes(cleanName))
        );
        if (matchedSubs.length === 0) continue;

        const aptTime = new Date(apt.date_time).toLocaleTimeString('es-DO', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });

        const payload = JSON.stringify({
          title: `⏰ Recordatorio de cita • ${tenant.name}`,
          body: `Tienes una cita programada a las ${aptTime}. Toca aquí para ver tu turno en vivo.`,
          url: businessUrl,
          icon: '/pwa-192x192.png',
          tag: `apt-${apt.id}`,
        });

        let delivered = false;
        for (const sub of matchedSubs) {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              payload
            );
            delivered = true;
            appointmentPushesSent += 1;
          } catch (err: any) {
            if (err?.statusCode === 404 || err?.statusCode === 410) {
              await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${sub.id}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify({ is_active: false }),
              });
            }
          }
        }

        if (delivered) {
          await fetch(`${supabaseUrl}/rest/v1/appointments?id=eq.${apt.id}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ push_reminder_sent_at: nowIso }),
          });
        }
      }

      // B) Frequent clients cadence reminder (only if enabled)
      if (settings.frequentClientReminders !== false) {
        const finRes = await fetch(
          `${supabaseUrl}/rest/v1/appointments?tenant_id=eq.${encodeURIComponent(tenant.id)}&status=eq.finished&order=date_time.asc&select=client_name,client_user_id,session_id,date_time`,
          { headers }
        );
        const finishedApts: any[] = finRes.ok ? (await finRes.json()) || [] : [];

        // Group finished visits per client (by user_id / session_id / name)
        const visitsByKey: Record<string, { name: string; userId?: string; sessionId?: string; dates: number[] }> = {};
        for (const a of finishedApts) {
          const cleanName = String(a.client_name || '').split(' (')[0].trim();
          const key = a.client_user_id
            ? `u:${a.client_user_id}`
            : a.session_id
            ? `s:${a.session_id}`
            : `n:${cleanName.toLowerCase()}`;
          if (!visitsByKey[key]) {
            visitsByKey[key] = {
              name: cleanName || 'Cliente',
              userId: a.client_user_id || undefined,
              sessionId: a.session_id || undefined,
              dates: [],
            };
          }
          visitsByKey[key].dates.push(new Date(a.date_time).getTime());
        }

        for (const profile of Object.values(visitsByKey)) {
          if (profile.dates.length === 0) continue;
          const sorted = profile.dates.sort((a, b) => a - b);
          const lastVisitMs = sorted[sorted.length - 1];
          const daysSinceLast = Math.floor((now.getTime() - lastVisitMs) / MS_PER_DAY);

          // Compute personal cadence (default 15 days if 1 visit)
          let cadenceDays = 15;
          if (sorted.length >= 2) {
            let sumGaps = 0;
            let countGaps = 0;
            for (let i = 1; i < sorted.length; i++) {
              const gap = (sorted[i] - sorted[i - 1]) / MS_PER_DAY;
              if (gap >= 3 && gap <= 90) {
                sumGaps += gap;
                countGaps += 1;
              }
            }
            if (countGaps > 0) {
              cadenceDays = Math.max(7, Math.min(45, Math.round(sumGaps / countGaps)));
            }
          }

          // Only remind if due soon or overdue (within 2 days of cycle or past cycle, up to 60 days)
          if (daysSinceLast < cadenceDays - 2 || daysSinceLast > 60) continue;

          // Match subscriber devices that haven't been notified in the last 7 days
          const matchingSubs = subs.filter((s) => {
            const lastNotifMs = s.last_notified_at ? new Date(s.last_notified_at).getTime() : 0;
            if (lastNotifMs > 0 && now.getTime() - lastNotifMs < 7 * MS_PER_DAY) return false;
            if (profile.userId && s.user_id === profile.userId) return true;
            if (profile.sessionId && s.session_id === profile.sessionId) return true;
            if (profile.name && s.client_name && String(s.client_name).toLowerCase().includes(profile.name.toLowerCase())) {
              return true;
            }
            return false;
          });

          if (matchingSubs.length === 0) continue;

          const payload = JSON.stringify({
            title: `✨ ¡Hola ${profile.name}! Te esperamos en ${tenant.name}`,
            body: `Ya pasaron ${daysSinceLast} días desde tu última visita. Toca aquí para apartar tu próxima cita en segundos.`,
            url: businessUrl,
            icon: '/pwa-192x192.png',
            tag: `freq-${tenant.id}`,
          });

          for (const sub of matchingSubs) {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload
              );
              frequentPushesSent += 1;
              await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${sub.id}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify({ last_notified_at: nowIso }),
              });
            } catch (err: any) {
              if (err?.statusCode === 404 || err?.statusCode === 410) {
                await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${sub.id}`, {
                  method: 'PATCH',
                  headers,
                  body: JSON.stringify({ is_active: false }),
                });
              }
            }
          }
        }
      }
    }

    res.status(200).json({
      ok: true,
      appointmentPushesSent,
      frequentPushesSent,
      ranAt: nowIso,
    });
  } catch (err: any) {
    console.error('cron-reminders error:', err);
    res.status(500).json({ error: err?.message || 'Cron execution error' });
  }
}
