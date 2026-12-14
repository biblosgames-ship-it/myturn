export type TimeFormat = '12h' | '24h';

export interface ScheduleDayItem {
  day: string;
  isOpen: boolean;
  hours?: string;
}

export function resolveTimeFormat(lunchBreak?: any): TimeFormat {
  if (lunchBreak && typeof lunchBreak === 'object' && lunchBreak.timeFormat === '24h') {
    return '24h';
  }
  return '12h';
}

export function parseTimeTo24h(raw?: string | null): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  const ampmMatch = cleaned.match(/^(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\.?$/i);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = ampmMatch[2];
    const period = ampmMatch[3].toUpperCase();
    if (period === 'P' && h < 12) h += 12;
    if (period === 'A' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const h24Match = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const h = Math.min(23, Math.max(0, parseInt(h24Match[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(h24Match[2], 10)));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return cleaned;
}

export function splitHoursRange(rawHours?: string): { start: string; end: string } {
  if (!rawHours || !rawHours.trim()) return { start: '09:00', end: '18:00' };
  const parts = rawHours.split(/\s*[-–—]\s*/);
  if (parts.length === 2) {
    return {
      start: parseTimeTo24h(parts[0]) || '09:00',
      end: parseTimeTo24h(parts[1]) || '18:00',
    };
  }
  return { start: '09:00', end: '18:00' };
}

export function formatTimeDisplay(raw: string, format: TimeFormat = '12h'): string {
  const canonical = parseTimeTo24h(raw);
  const match = canonical.match(/^(\d{2}):(\d{2})$/);
  if (!match) return raw || '';
  const h24 = parseInt(match[1], 10);
  const mins = match[2];
  if (format === '24h') {
    return `${String(h24).padStart(2, '0')}:${mins}`;
  }
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${suffix}`;
}

export interface NormalizedScheduleDay {
  day: string;
  isOpen: boolean;
  hoursFormatted: string;
  isToday: boolean;
}

export interface BusinessHoursInfo {
  status: 'open' | 'paused' | 'closed';
  label: string;
  dotColor: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  todayLabel: string;
  todayHoursOnly: string;
  hasSchedule: boolean;
  weekRows: NormalizedScheduleDay[];
}

const ORDERED_DAYS = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo'
];

function normalizeDayName(day: string): string {
  return (day || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatHoursRange(rawHours?: string, format: TimeFormat = '12h'): string {
  if (!rawHours || !rawHours.trim()) return format === '24h' ? '09:00 - 18:00' : '9:00 AM - 6:00 PM';
  const parts = rawHours.split(/\s*[-–—]\s*/);
  if (parts.length === 2) {
    return `${formatTimeDisplay(parts[0], format)} - ${formatTimeDisplay(parts[1], format)}`;
  }
  return rawHours.trim();
}

export function getBusinessHoursInfo(
  schedule?: any[] | null,
  isOpenFlag?: boolean | null,
  isPausedFlag?: boolean | null,
  timeFormat: TimeFormat = '12h'
): BusinessHoursInfo {
  const now = new Date();
  // JS getDay(): 0=Domingo, 1=Lunes, ... 6=Sábado
  const jsDay = now.getDay();
  const todayCanonical = jsDay === 0 ? 'Domingo' : ORDERED_DAYS[jsDay - 1];
  const todayNorm = normalizeDayName(todayCanonical);

  const rawList: ScheduleDayItem[] = Array.isArray(schedule)
    ? schedule.filter((item) => item && typeof item.day === 'string')
    : [];

  const hasSchedule = rawList.length > 0;

  const weekRows: NormalizedScheduleDay[] = hasSchedule
    ? ORDERED_DAYS.map((canonicalDay) => {
        const canonicalNorm = normalizeDayName(canonicalDay);
        const found = rawList.find((item) => normalizeDayName(item.day) === canonicalNorm);
        const dayIsOpen = found ? Boolean(found.isOpen) : false;
        return {
          day: canonicalDay,
          isOpen: dayIsOpen,
          hoursFormatted: dayIsOpen ? formatHoursRange(found?.hours, timeFormat) : 'Cerrado',
          isToday: canonicalNorm === todayNorm
        };
      })
    : [];

  const todayRow = weekRows.find((r) => r.isToday);

  let status: 'open' | 'paused' | 'closed' = 'open';
  if (isOpenFlag === false) {
    status = 'closed';
  } else if (isPausedFlag === true) {
    status = 'paused';
  } else if (hasSchedule && todayRow && !todayRow.isOpen && isOpenFlag === undefined) {
    status = 'closed';
  }

  const palette =
    status === 'closed'
      ? {
          label: 'Cerrado',
          dotColor: '#ef4444',
          textColor: '#fca5a5',
          bgColor: 'rgba(239, 68, 68, 0.2)',
          borderColor: 'rgba(239, 68, 68, 0.45)'
        }
      : status === 'paused'
      ? {
          label: 'En pausa',
          dotColor: '#f59e0b',
          textColor: '#fde68a',
          bgColor: 'rgba(245, 158, 11, 0.2)',
          borderColor: 'rgba(245, 158, 11, 0.45)'
        }
      : {
          label: 'Abierto',
          dotColor: '#10b981',
          textColor: '#6ee7b7',
          bgColor: 'rgba(16, 185, 129, 0.2)',
          borderColor: 'rgba(16, 185, 129, 0.45)'
        };

  let todayHoursOnly = 'Ver horario';
  let todayLabel = 'Horario disponible';

  if (hasSchedule && todayRow) {
    if (todayRow.isOpen) {
      todayHoursOnly = todayRow.hoursFormatted;
      todayLabel = `Hoy: ${todayRow.hoursFormatted}`;
    } else {
      todayHoursOnly = 'Cerrado hoy';
      todayLabel = 'Cerrado hoy';
    }
  } else {
    todayHoursOnly = status === 'closed' ? 'Cerrado' : '9:00 AM - 6:00 PM';
    todayLabel = status === 'closed' ? 'Cerrado ahora' : 'Horario estándar';
  }

  return {
    status,
    ...palette,
    todayLabel,
    todayHoursOnly,
    hasSchedule,
    weekRows
  };
}
