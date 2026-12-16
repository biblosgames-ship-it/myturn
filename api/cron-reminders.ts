// Vercel Cron Serverless Function (Node.js):
// Runs daily (configured in vercel.json) to send automatic Web Push reminders
// ONLY for businesses with push_reminder_settings.enabled = true AND mode = 'auto':
//  1) Upcoming appointments scheduled for the next 24 hours
//  2) Frequent clients whose visit cadence is due or overdue (max 1 reminder per 7 days)
//
// Optimized for scale:
// - Eliminates N+1 per-tenant sequential HTTP queries (uses global batched reads)
// - Windows finished visits to the last 120 days (prevents 1,000-row truncation)
// - Sends Web Push notifications in parallel chunks of 20
// - Batch-updates sent timestamps and expired subscriptions with `id=in.(...)`

import webpush from 'web-push';

function getEnv(name: string): string {
  return (process.env[name] || '').trim().replace(/^["']|["']$/g, '');
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PUSH_CONCURRENCY = 20;

async function runInBatches<T>(items: T[], batchSize: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    await Promise.allSettled(slice.map(fn));
  }
}

async function patchIdsInChunks(
  supabaseUrl: string,
  table: string,
  ids: string[],
  body: Record<string, any>,
  headers: Record<string, string>
) {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  for (let i = 0; i < uniqueIds.length; i += 100) {
    const chunk = uniqueIds.slice(i, i + 100).map((id) => encodeURIComponent(id)).join(',');
    await fetch(`${supabaseUrl}/rest/v1/${table}?id=in.(${chunk})`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body),
    });
  }
}

export default async function handler(req: any, res: any) {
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
    // 1. Fetch ALL active push subscriptions in 1 query (skips tenants with 0 subscribers)
    const allSubsRes = await fetch(
      `${supabaseUrl}/rest/v1/push_subscriptions?is_active=eq.true&select=id,tenant_id,user_id,session_id,client_name,endpoint,p256dh,auth,last_notified_at&limit=5000`,
      { headers }
    );
    if (!allSubsRes.ok) {
      res.status(500).json({ error: 'Failed to load push subscriptions' });
      return;
    }
    const allSubs: any[] = (await allSubsRes.json()) || [];
    if (allSubs.length === 0) {
      res.status(200).json({ ok: true, appointmentPushesSent: 0, frequentPushesSent: 0, ranAt: nowIso });
      return;
    }

    const subsByTenant = new Map<string, any[]>();
    for (const s of allSubs) {
      if (!s.tenant_id) continue;
      if (!subsByTenant.has(s.tenant_id)) subsByTenant.set(s.tenant_id, []);
      subsByTenant.get(s.tenant_id)!.push(s);
    }

    const activeTenantIds = Array.from(subsByTenant.keys());
    const tenants: any[] = [];
    for (let i = 0; i < activeTenantIds.length; i += 100) {
      const idList = activeTenantIds.slice(i, i + 100).map(encodeURIComponent).join(',');
      const tRes = await fetch(
        `${supabaseUrl}/rest/v1/tenants?id=in.(${idList})&select=id,name,slug,push_reminder_settings`,
        { headers }
      );
      if (tRes.ok) {
        const chunk = (await tRes.json()) || [];
        tenants.push(...chunk);
      }
    }

    const autoTenants = tenants.filter((t) => {
      const settings = t.push_reminder_settings || {
        enabled: true,
        mode: 'auto',
        appointmentHoursBefore: 2,
        frequentClientReminders: true,
      };
      return settings.enabled !== false && settings.mode === 'auto';
    });

    if (autoTenants.length === 0) {
      res.status(200).json({ ok: true, appointmentPushesSent: 0, frequentPushesSent: 0, ranAt: nowIso });
      return;
    }

    const tenantById = new Map<string, any>();
    autoTenants.forEach((t) => tenantById.set(t.id, t));

    const expiredSubIds: string[] = [];
    const notifiedAptIds: string[] = [];
    const frequentNotifiedSubIds: string[] = [];

    // 2A. Fetch ALL upcoming appointments in the next 24h in 1 global query
    const horizonIso = new Date(now.getTime() + MS_PER_DAY).toISOString();
    const aptsRes = await fetch(
      `${supabaseUrl}/rest/v1/appointments?status=in.(waiting,pending)&push_reminder_sent_at=is.null&date_time=gte.${encodeURIComponent(nowIso)}&date_time=lte.${encodeURIComponent(horizonIso)}&select=id,tenant_id,client_name,date_time,session_id,client_user_id&limit=2000`,
      { headers }
    );
    const upcomingApts: any[] = aptsRes.ok ? (await aptsRes.json()) || [] : [];

    type PushJob = {
      kind: 'apt' | 'freq';
      sub: any;
      aptId?: string;
      payload: string;
    };
    const pushJobs: PushJob[] = [];

    for (const apt of upcomingApts) {
      const tenant = tenantById.get(apt.tenant_id);
      if (!tenant) continue;
      const subs = subsByTenant.get(apt.tenant_id) || [];
      if (subs.length === 0) continue;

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
      const businessUrl = tenant.slug ? `/${tenant.slug}` : '/';
      const payload = JSON.stringify({
        title: `⏰ Recordatorio de cita • ${tenant.name}`,
        body: `Tienes una cita programada a las ${aptTime}. Toca aquí para ver tu turno en vivo.`,
        url: businessUrl,
        icon: '/pwa-192x192.png',
        tag: `apt-${apt.id}`,
      });

      for (const sub of matchedSubs) {
        pushJobs.push({ kind: 'apt', sub, aptId: apt.id, payload });
      }
    }

    // 2B. Fetch finished visits from the last 120 days (windowed so it never truncates at 1,000 ancient rows)
    const freqTenants = autoTenants.filter(
      (t) => (t.push_reminder_settings?.frequentClientReminders ?? true) !== false
    );
    if (freqTenants.length > 0) {
      const lookbackIso = new Date(now.getTime() - 120 * MS_PER_DAY).toISOString();
      const freqTenantSet = new Set(freqTenants.map((t) => t.id));
      const finRes = await fetch(
        `${supabaseUrl}/rest/v1/appointments?status=eq.finished&date_time=gte.${encodeURIComponent(lookbackIso)}&order=date_time.desc&select=tenant_id,client_name,client_user_id,session_id,date_time&limit=5000`,
        { headers }
      );
      const finishedApts: any[] = finRes.ok ? (await finRes.json()) || [] : [];

      const visitsByTenantClient = new Map<
        string,
        { tenantId: string; name: string; userId?: string; sessionId?: string; dates: number[] }
      >();

      for (const a of finishedApts) {
        if (!freqTenantSet.has(a.tenant_id)) continue;
        const cleanName = String(a.client_name || '').split(' (')[0].trim();
        const clientKey = a.client_user_id
          ? `u:${a.client_user_id}`
          : a.session_id
          ? `s:${a.session_id}`
          : `n:${cleanName.toLowerCase()}`;
        const compositeKey = `${a.tenant_id}|${clientKey}`;
        if (!visitsByTenantClient.has(compositeKey)) {
          visitsByTenantClient.set(compositeKey, {
            tenantId: a.tenant_id,
            name: cleanName || 'Cliente',
            userId: a.client_user_id || undefined,
            sessionId: a.session_id || undefined,
            dates: [],
          });
        }
        visitsByTenantClient.get(compositeKey)!.dates.push(new Date(a.date_time).getTime());
      }

      for (const profile of visitsByTenantClient.values()) {
        if (profile.dates.length === 0) continue;
        const sorted = profile.dates.sort((a, b) => a - b);
        const lastVisitMs = sorted[sorted.length - 1];
        const daysSinceLast = Math.floor((now.getTime() - lastVisitMs) / MS_PER_DAY);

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

        if (daysSinceLast < cadenceDays - 2 || daysSinceLast > 60) continue;

        const subs = subsByTenant.get(profile.tenantId) || [];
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
        const tenant = tenantById.get(profile.tenantId);
        if (!tenant) continue;

        const businessUrl = tenant.slug ? `/${tenant.slug}` : '/';
        const payload = JSON.stringify({
          title: `✨ ¡Hola ${profile.name}! Te esperamos en ${tenant.name}`,
          body: `Ya pasaron ${daysSinceLast} días desde tu última visita. Toca aquí para apartar tu próxima cita en segundos.`,
          url: businessUrl,
          icon: '/pwa-192x192.png',
          tag: `freq-${tenant.id}`,
        });

        for (const sub of matchingSubs) {
          pushJobs.push({ kind: 'freq', sub, payload });
        }
      }
    }

    // 3. Deliver Web Push notifications in parallel batches of 20
    await runInBatches(pushJobs, PUSH_CONCURRENCY, async (job) => {
      try {
        await webpush.sendNotification(
          { endpoint: job.sub.endpoint, keys: { p256dh: job.sub.p256dh, auth: job.sub.auth } },
          job.payload
        );
        if (job.kind === 'apt') {
          appointmentPushesSent += 1;
          if (job.aptId) notifiedAptIds.push(job.aptId);
        } else {
          frequentPushesSent += 1;
          frequentNotifiedSubIds.push(job.sub.id);
        }
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredSubIds.push(job.sub.id);
        }
      }
    });

    // 4. Persist state updates in fast batched PATCH calls
    await Promise.all([
      patchIdsInChunks(supabaseUrl, 'appointments', notifiedAptIds, { push_reminder_sent_at: nowIso }, headers),
      patchIdsInChunks(supabaseUrl, 'push_subscriptions', frequentNotifiedSubIds, { last_notified_at: nowIso }, headers),
      patchIdsInChunks(supabaseUrl, 'push_subscriptions', expiredSubIds, { is_active: false }, headers),
    ]);

    res.status(200).json({
      ok: true,
      tenantsProcessed: autoTenants.length,
      appointmentPushesSent,
      frequentPushesSent,
      expiredCleaned: expiredSubIds.length,
      ranAt: nowIso,
    });
  } catch (err: any) {
    console.error('cron-reminders error:', err);
    res.status(500).json({ error: err?.message || 'Cron execution error' });
  }
}
