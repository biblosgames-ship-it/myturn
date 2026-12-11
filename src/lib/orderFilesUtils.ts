import { supabase } from './supabase';

export interface OrderFileAttachment {
  name: string;
  url: string;
  path: string;
  size: number;
  type: string;
  uploadedAt: string;
  expiresAt: string;
}

export interface OrderLocationPin {
  fieldId?: string;
  label?: string;
  lat: number;
  lng: number;
  reference?: string;
}

export function buildWazeNavigationUrl(lat: number, lng: number): string {
  return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
}

export function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function buildOpenStreetMapEmbedUrl(lat: number, lng: number): string {
  const delta = 0.004;
  const bbox = `${(lng - delta).toFixed(6)},${(lat - delta).toFixed(6)},${(lng + delta).toFixed(6)},${(lat + delta).toFixed(6)}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function encodeChatLocationToken(loc: OrderLocationPin): string {
  const safeLabel = (loc.label || 'Ubicación de entrega').replace(/\|/g, '-').replace(/\]\]/g, '');
  const safeRef = (loc.reference || '').replace(/\|/g, '-').replace(/\]\]/g, '').replace(/\n/g, ' ');
  return `[[LOC|${safeLabel}|${loc.lat.toFixed(6)}|${loc.lng.toFixed(6)}|${safeRef}]]`;
}

export function extractLocationsFromFormResponses(responses: Record<string, any> | null | undefined): OrderLocationPin[] {
  if (!responses || typeof responses !== 'object') return [];
  const locs: OrderLocationPin[] = [];
  if (Array.isArray(responses._locations)) {
    responses._locations.forEach((l: any) => {
      if (l && typeof l.lat === 'number' && typeof l.lng === 'number' && Number.isFinite(l.lat) && Number.isFinite(l.lng)) {
        locs.push({
          fieldId: l.fieldId,
          label: l.label || 'Ubicación de entrega',
          lat: l.lat,
          lng: l.lng,
          reference: l.reference || '',
        });
      }
    });
  }
  return locs;
}

export const ORDER_FILE_BUCKET = 'order-files';
export const ORDER_FILE_TTL_HOURS = 24;
export const MAX_ORDER_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export const ACCEPTED_ORDER_FILE_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx'];

export const ACCEPTED_ORDER_FILE_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,application/pdf,image/jpeg,image/png,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileBadgeInfo(fileName: string): { label: string; bg: string; color: string } {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return { label: 'PDF', bg: 'rgba(239,68,68,0.16)', color: '#f87171' };
  if (ext === 'doc' || ext === 'docx') return { label: 'WORD', bg: 'rgba(59,130,246,0.18)', color: '#60a5fa' };
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return { label: 'IMG', bg: 'rgba(16,185,129,0.16)', color: '#34d399' };
  return { label: 'DOC', bg: 'rgba(245,158,11,0.16)', color: '#fbbf24' };
}

export function isAttachmentExpired(att: { expiresAt?: string; uploadedAt?: string }): boolean {
  const now = Date.now();
  if (att.expiresAt) {
    const exp = new Date(att.expiresAt).getTime();
    if (!Number.isNaN(exp)) return now >= exp;
  }
  if (att.uploadedAt) {
    const up = new Date(att.uploadedAt).getTime();
    if (!Number.isNaN(up)) return now >= up + ORDER_FILE_TTL_HOURS * 60 * 60 * 1000;
  }
  return false;
}

export function formatRemainingTime(expiresAt?: string): string {
  if (!expiresAt) return '24h';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Expirado (24h)';
  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 60) return `Expira en ${Math.max(1, totalMinutes)}m`;
  const hours = Math.floor(totalMinutes / 60);
  return `Expira en ${hours}h`;
}

export function validateOrderFile(file: File): string | null {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ACCEPTED_ORDER_FILE_EXTENSIONS.includes(ext)) {
    return `Formato no permitido (.${ext || '?'}). Solo se permiten PDF, JPG, PNG o Word (.doc, .docx).`;
  }
  if (file.size > MAX_ORDER_FILE_BYTES) {
    return `El archivo "${file.name}" supera el límite de 15 MB.`;
  }
  return null;
}

export async function uploadOrderFile(
  file: File,
  tenantId: string,
  sessionId: string
): Promise<OrderFileAttachment> {
  const err = validateOrderFile(file);
  if (err) throw new Error(err);

  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase();
  const safeBase = file.name
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48) || 'archivo';

  const cleanSession = (sessionId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || 'anon';
  const storagePath = `${tenantId}/${cleanSession}/${Date.now()}_${safeBase}.${ext}`;

  const rawBuffer = await file.arrayBuffer();
  const blob = new Blob([rawBuffer], { type: file.type || 'application/octet-stream' });

  const { error: uploadError } = await supabase.storage
    .from(ORDER_FILE_BUCKET)
    .upload(storagePath, blob, {
      upsert: false,
      contentType: file.type || 'application/octet-stream',
    });

  if (uploadError) {
    throw new Error(
      uploadError.message?.includes('Bucket not found')
        ? 'El almacén de archivos aún no está activado en Supabase. Ejecuta la migración v70.'
        : `No se pudo subir "${file.name}": ${uploadError.message}`
    );
  }

  const { data: { publicUrl } } = supabase.storage
    .from(ORDER_FILE_BUCKET)
    .getPublicUrl(storagePath);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + ORDER_FILE_TTL_HOURS * 60 * 60 * 1000).toISOString();

  // Register row in order_attachments for 24h auto-purge (non-blocking)
  try {
    await supabase.from('order_attachments').insert({
      tenant_id: tenantId,
      session_id: cleanSession,
      storage_path: storagePath,
      file_name: file.name,
      file_type: file.type || ext,
      file_size: file.size,
      public_url: publicUrl,
      expires_at: expiresAt,
    });
  } catch (regErr) {
    console.warn('Could not register order_attachments metadata:', regErr);
  }

  return {
    name: file.name,
    url: publicUrl,
    path: storagePath,
    size: file.size,
    type: file.type || ext,
    uploadedAt: now.toISOString(),
    expiresAt,
  };
}

export async function linkAttachmentsToAppointment(
  paths: string[],
  appointmentId: string
): Promise<void> {
  if (!paths.length || !appointmentId) return;
  try {
    await supabase
      .from('order_attachments')
      .update({ appointment_id: appointmentId })
      .in('storage_path', paths);
  } catch {
    // Non-blocking
  }
}

/**
 * Purges expired (>24h) uploaded files from Supabase Storage for this tenant.
 * Runs automatically when the business opens its dashboard so files are deleted
 * even on Supabase Free tier without pg_cron.
 */
export async function cleanupExpiredOrderFiles(tenantId: string): Promise<void> {
  if (!tenantId) return;
  try {
    // 1. Try server-side SECURITY DEFINER purge RPC first
    const { error: rpcErr } = await supabase.rpc('purge_expired_order_attachments');
    if (!rpcErr) return;

    // 2. Client-side fallback for this tenant if RPC not yet deployed
    const nowIso = new Date().toISOString();
    const { data: expiredRows } = await supabase
      .from('order_attachments')
      .select('id, storage_path')
      .eq('tenant_id', tenantId)
      .is('deleted_at', null)
      .lte('expires_at', nowIso)
      .limit(50);

    if (!expiredRows || expiredRows.length === 0) return;

    const paths = expiredRows.map((r: any) => r.storage_path).filter(Boolean);
    if (paths.length > 0) {
      await supabase.storage.from(ORDER_FILE_BUCKET).remove(paths);
    }

    const ids = expiredRows.map((r: any) => r.id);
    await supabase
      .from('order_attachments')
      .update({ deleted_at: nowIso })
      .in('id', ids);
  } catch {
    // Silent best-effort background cleanup
  }
}

/**
 * Encodes an uploaded file as a compact token inside chat messages so every chat view
 * (ClientView, BarberDashboard mini-chat, MessagingCenter) renders a clickable card
 * with automatic 24h expiry protection.
 */
export function encodeChatFileToken(att: OrderFileAttachment): string {
  const safeName = att.name.replace(/\|/g, '-').replace(/\]\]/g, '');
  return `[[FILE|${safeName}|${att.url}|${att.expiresAt}|${att.size || 0}]]`;
}

export interface ParsedChatSegment {
  kind: 'text' | 'file' | 'location';
  text?: string;
  file?: {
    name: string;
    url: string;
    expiresAt: string;
    size: number;
  };
  location?: {
    label: string;
    lat: number;
    lng: number;
    reference?: string;
  };
}

export function parseChatMessageSegments(content: string): ParsedChatSegment[] {
  if (!content) return [];
  const regex = /\[\[(FILE|LOC)\|([^\]]+)\]\]/g;
  const segments: ParsedChatSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const textPart = content.slice(lastIndex, match.index).trim();
      if (textPart) segments.push({ kind: 'text', text: textPart });
    }
    const tokenType = match[1];
    const parts = match[2].split('|');

    if (tokenType === 'FILE' && parts.length >= 3) {
      segments.push({
        kind: 'file',
        file: {
          name: parts[0],
          url: parts[1],
          expiresAt: parts[2],
          size: Number(parts[3] || 0),
        },
      });
    } else if (tokenType === 'LOC' && parts.length >= 3) {
      const lat = Number(parts[1]);
      const lng = Number(parts[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        segments.push({
          kind: 'location',
          location: {
            label: parts[0] || 'Ubicación de entrega',
            lat,
            lng,
            reference: parts[3] || '',
          },
        });
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < content.length) {
    const tail = content.slice(lastIndex).trim();
    if (tail) segments.push({ kind: 'text', text: tail });
  }

  return segments.length > 0 ? segments : [{ kind: 'text', text: content }];
}

export function extractFilesFromFormResponses(responses: Record<string, any> | null | undefined): OrderFileAttachment[] {
  if (!responses || typeof responses !== 'object') return [];
  const files: OrderFileAttachment[] = [];
  if (Array.isArray(responses._files)) {
    responses._files.forEach((f: any) => {
      if (f && typeof f === 'object' && f.url && f.name) {
        files.push(f as OrderFileAttachment);
      }
    });
  }
  return files;
}
