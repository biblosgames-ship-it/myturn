import { supabase } from './supabase';

export interface PushReminderSettings {
  enabled: boolean;
  mode: 'auto' | 'manual';
  appointmentHoursBefore: number;
  frequentClientReminders: boolean;
}

export const DEFAULT_PUSH_REMINDER_SETTINGS: PushReminderSettings = {
  enabled: true,
  mode: 'auto',
  appointmentHoursBefore: 2,
  frequentClientReminders: true,
};

export function normalizePushReminderSettings(raw: unknown): PushReminderSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PUSH_REMINDER_SETTINGS };
  const obj = raw as Record<string, unknown>;
  return {
    enabled: obj.enabled !== false,
    mode: obj.mode === 'manual' ? 'manual' : 'auto',
    appointmentHoursBefore:
      typeof obj.appointmentHoursBefore === 'number' && obj.appointmentHoursBefore >= 1 && obj.appointmentHoursBefore <= 48
        ? obj.appointmentHoursBefore
        : 2,
    frequentClientReminders: obj.frequentClientReminders !== false,
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getVapidPublicKey(): string {
  return String((import.meta as any).env?.VITE_VAPID_PUBLIC_KEY || '').trim();
}

export interface SubscribePushParams {
  tenantId: string;
  sessionId?: string | null;
  clientName?: string | null;
  clientPhone?: string | null;
}

export interface SubscribePushResult {
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribedToPush: boolean;
  message: string;
}

/**
 * Requests browser notification permission and registers a real Web Push subscription
 * in `public.push_subscriptions` so this client receives background reminders even when closed.
 */
export async function subscribeDeviceToPush(params: SubscribePushParams): Promise<SubscribePushResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribedToPush: false,
      message: 'Tu navegador no soporta notificaciones. En iPhone, instala primero Mi Turno en tu pantalla de inicio.',
    };
  }

  let permission = Notification.permission;
  if (permission !== 'granted') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribedToPush: false,
      message: 'Permiso de notificaciones denegado. Puedes activarlo en los ajustes de tu navegador.',
    };
  }

  const vapidPublicKey = getVapidPublicKey();
  if (!isWebPushSupported() || !vapidPublicKey) {
    return {
      ok: true,
      permission: 'granted',
      subscribedToPush: false,
      message: 'Notificaciones locales activadas en este navegador.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as unknown as BufferSource,
      });
    }

    const subJson = subscription.toJSON();
    const endpoint = subJson.endpoint || subscription.endpoint;
    const p256dh = subJson.keys?.p256dh || '';
    const auth = subJson.keys?.auth || '';

    if (!endpoint || !p256dh || !auth) {
      return {
        ok: true,
        permission: 'granted',
        subscribedToPush: false,
        message: 'Notificaciones locales activadas.',
      };
    }

    const { data: { session } } = await supabase.auth.getSession();

    await supabase.from('push_subscriptions').upsert(
      {
        tenant_id: params.tenantId,
        user_id: session?.user?.id || null,
        session_id: params.sessionId || null,
        client_name: params.clientName?.trim() || null,
        client_phone: params.clientPhone?.trim() || null,
        endpoint,
        p256dh,
        auth,
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'tenant_id,endpoint' }
    );

    return {
      ok: true,
      permission: 'granted',
      subscribedToPush: true,
      message: '¡Notificaciones push activadas! Te avisaremos automáticamente aunque cierres la app.',
    };
  } catch (err) {
    console.warn('Web Push subscription warning:', err);
    return {
      ok: true,
      permission: 'granted',
      subscribedToPush: false,
      message: 'Notificaciones activadas en este navegador.',
    };
  }
}

export interface SendManualPushParams {
  tenantId: string;
  title: string;
  body: string;
  url?: string;
  targetClientName?: string;
  targetClientPhone?: string;
  broadcastAll?: boolean;
}

export async function sendManualPushNotification(
  params: SendManualPushParams
): Promise<{ ok: boolean; sent: number; totalSubscribers: number; error?: string }> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      return { ok: false, sent: 0, totalSubscribers: 0, error: 'Debes iniciar sesión para enviar notificaciones.' };
    }

    const res = await fetch('/api/send-push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        sent: 0,
        totalSubscribers: Number(data.totalSubscribers || 0),
        error: data.error || `Error (${res.status}) al enviar notificación push.`,
      };
    }

    return {
      ok: true,
      sent: Number(data.sent || 0),
      totalSubscribers: Number(data.totalSubscribers || 0),
    };
  } catch (err: any) {
    return {
      ok: false,
      sent: 0,
      totalSubscribers: 0,
      error: err?.message || 'No se pudo conectar con el servicio de notificaciones push.',
    };
  }
}
