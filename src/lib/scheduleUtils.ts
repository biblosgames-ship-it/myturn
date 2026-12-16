export type TimeFormat = '12h' | '24h';

export interface BlockedTimeSlot {
  id: string;
  date?: string; // YYYY-MM-DD (required when !repeatWeekly; optional reference when repeatWeekly)
  allDay: boolean;
  start?: string; // HH:mm (24h)
  end?: string; // HH:mm (24h)
  reason?: string;
  staffId?: string | null; // null/undefined = entire business; UUID = specific professional only
  repeatWeekly?: boolean; // true = repeats every week on dayOfWeek
  dayOfWeek?: number; // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
}

export const WEEKDAY_NAMES_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

export const WEEKDAY_SHORT_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

export const WEEKDAY_ORDER_MON_FIRST: number[] = [1, 2, 3, 4, 5, 6, 0];

export function getDayOfWeekFromDateStr(dateStr?: string | null): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if ([y, m, d].some(Number.isNaN)) return null;
  return new Date(y, m - 1, d).getDay();
}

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

export function resolveAllowMultiBooking(lunchBreak?: any): boolean {
  return Boolean(lunchBreak && typeof lunchBreak === 'object' && lunchBreak.allowMultiBooking === true);
}

/**
 * Returns true when an appointment passed its scheduled time and the client never arrived
 * (or was explicitly moved to 'reschedule_pending'). Such turns must NOT affect timers or
 * active queue wait calculations and should be relocated by the business owner.
 */
export function isAppointmentOverdueNoShow(
  apt: {
    status?: string | null;
    arrived?: boolean | null;
    date_time?: string | null;
    date?: string | null;
    time?: string | null;
  },
  nowMs: number = Date.now()
): boolean {
  const st = (apt.status || '').toLowerCase();
  if (st === 'reschedule_pending') return true;
  if (st !== 'waiting') return false;
  if (apt.arrived) return false;

  let scheduledMs = NaN;
  if (apt.date_time) {
    scheduledMs = new Date(apt.date_time).getTime();
  } else if (apt.date && apt.time) {
    scheduledMs = new Date(`${apt.date}T${apt.time}:00`).getTime();
  }
  if (Number.isNaN(scheduledMs)) return false;

  return scheduledMs < nowMs;
}

export function resolveBlockedSlots(lunchBreak?: any): BlockedTimeSlot[] {
  if (!lunchBreak || typeof lunchBreak !== 'object' || !Array.isArray(lunchBreak.blockedSlots)) {
    return [];
  }
  return lunchBreak.blockedSlots
    .filter((b: any) => {
      if (!b || typeof b !== 'object') return false;
      const isWeekly = Boolean(b.repeatWeekly);
      if (isWeekly) {
        const dow =
          typeof b.dayOfWeek === 'number' && b.dayOfWeek >= 0 && b.dayOfWeek <= 6
            ? b.dayOfWeek
            : getDayOfWeekFromDateStr(b.date);
        return dow !== null;
      }
      return typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date);
    })
    .map((b: any, idx: number) => {
      const isWeekly = Boolean(b.repeatWeekly);
      const validDate =
        typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : undefined;
      const resolvedDow = isWeekly
        ? typeof b.dayOfWeek === 'number' && b.dayOfWeek >= 0 && b.dayOfWeek <= 6
          ? b.dayOfWeek
          : getDayOfWeekFromDateStr(validDate) ?? undefined
        : undefined;
      const normalizedStaffId =
        typeof b.staffId === 'string' && b.staffId.trim() ? b.staffId.trim() : null;
      return {
        id: typeof b.id === 'string' && b.id ? b.id : `blk-${validDate || `w${resolvedDow ?? 0}`}-${idx}`,
        date: validDate,
        allDay: Boolean(b.allDay),
        start: typeof b.start === 'string' ? parseTimeTo24h(b.start) : undefined,
        end: typeof b.end === 'string' ? parseTimeTo24h(b.end) : undefined,
        reason: typeof b.reason === 'string' ? b.reason : '',
        staffId: normalizedStaffId,
        repeatWeekly: isWeekly,
        dayOfWeek: resolvedDow,
      } as BlockedTimeSlot;
    })
    .sort((a: BlockedTimeSlot, b: BlockedTimeSlot) => {
      if (Boolean(a.repeatWeekly) !== Boolean(b.repeatWeekly)) {
        return a.repeatWeekly ? -1 : 1;
      }
      if (a.repeatWeekly && b.repeatWeekly) {
        const ordA = ((a.dayOfWeek ?? 0) + 6) % 7;
        const ordB = ((b.dayOfWeek ?? 0) + 6) % 7;
        if (ordA !== ordB) return ordA - ordB;
        return (a.start || '00:00').localeCompare(b.start || '00:00');
      }
      return `${a.date || ''} ${a.start || '00:00'}`.localeCompare(`${b.date || ''} ${b.start || '00:00'}`);
    });
}

export function doesBlockMatchDate(block: BlockedTimeSlot, dateStr: string): boolean {
  if (!dateStr) return false;
  if (block.repeatWeekly) {
    const targetDow = getDayOfWeekFromDateStr(dateStr);
    const blockDow =
      typeof block.dayOfWeek === 'number' ? block.dayOfWeek : getDayOfWeekFromDateStr(block.date);
    return targetDow !== null && blockDow !== null && targetDow === blockDow;
  }
  return block.date === dateStr;
}

export function doesBlockMatchStaff(block: BlockedTimeSlot, staffId?: string | null): boolean {
  // Global block (no staffId) always applies to everyone
  if (!block.staffId) return true;
  // Specific-staff block only applies when checking that exact professional
  if (!staffId || staffId === 'any' || staffId === 'all') return false;
  return block.staffId === staffId;
}

export function getBlockedSlotsForDate(
  lunchBreak: any,
  dateStr: string,
  staffId?: string | null,
  options?: { includeAllStaff?: boolean }
): BlockedTimeSlot[] {
  if (!dateStr) return [];
  return resolveBlockedSlots(lunchBreak).filter((b) => {
    if (!doesBlockMatchDate(b, dateStr)) return false;
    if (options?.includeAllStaff) return true;
    return doesBlockMatchStaff(b, staffId);
  });
}

export function isDateFullyBlocked(
  lunchBreak: any,
  dateStr: string,
  staffId?: string | null
): BlockedTimeSlot | null {
  const blocks = getBlockedSlotsForDate(lunchBreak, dateStr, staffId);
  return blocks.find((b) => b.allDay) || null;
}

export function isTimeSlotBlocked(
  lunchBreak: any,
  dateStr: string,
  slotStartMin: number,
  slotEndMin: number,
  staffId?: string | null
): BlockedTimeSlot | null {
  const blocks = getBlockedSlotsForDate(lunchBreak, dateStr, staffId);
  for (const b of blocks) {
    if (b.allDay) return b;
    if (b.start && b.end) {
      const [bsH, bsM] = b.start.split(':').map(Number);
      const [beH, beM] = b.end.split(':').map(Number);
      if (!Number.isNaN(bsH) && !Number.isNaN(bsM) && !Number.isNaN(beH) && !Number.isNaN(beM)) {
        const blockStart = bsH * 60 + bsM;
        const blockEnd = beH * 60 + beM;
        if (blockEnd > blockStart && slotStartMin < blockEnd && slotEndMin > blockStart) {
          return b;
        }
      }
    }
  }
  return null;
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

export interface TodayAvailabilityResult {
  todayDateStr: string;
  todayFormatted: string;
  availableCount: number;
  nextAvailableTime: string | null;
  isClosedToday: boolean;
  isFullyBlockedToday: boolean;
  hasRemainingScheduleSlots?: boolean;
  isCurrentlyBlockedNow?: boolean;
  blockedReason?: string;
}

/**
 * Computes the REAL remaining available booking slots strictly for TODAY,
 * respecting open schedule, booking_end_time cutoff, lunch break, owner blocked slots,
 * active staff count/assignment, and today's active non-overdue appointments.
 */
export function computeTodayAvailability(params: {
  schedule?: any[] | null;
  lunchBreak?: any;
  services?: { duration?: number; duration_minutes?: number; capacity?: number }[];
  staff?: { id: string; isActive?: boolean; accessRole?: string }[];
  todayAppointments?: { date_time: string; staff_id?: string | null; duration?: number; rawStatus?: string; status?: string; arrived?: boolean }[];
  nowDate?: Date;
  staffId?: string | null;
}): TodayAvailabilityResult {
  const now = params.nowDate || new Date();
  const nowMs = now.getTime();
  const todayDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const rawFormatted = now.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const todayFormatted = rawFormatted.charAt(0).toUpperCase() + rawFormatted.slice(1);

  const fullBlock = isDateFullyBlocked(params.lunchBreak, todayDateStr, params.staffId || null);
  if (fullBlock) {
    return {
      todayDateStr,
      todayFormatted,
      availableCount: 0,
      nextAvailableTime: null,
      isClosedToday: false,
      isFullyBlockedToday: true,
      hasRemainingScheduleSlots: false,
      isCurrentlyBlockedNow: true,
      blockedReason: fullBlock.reason || undefined,
    };
  }

  const schedule = Array.isArray(params.schedule) ? params.schedule : [];
  if (schedule.length === 0) {
    return {
      todayDateStr,
      todayFormatted,
      availableCount: 0,
      nextAvailableTime: null,
      isClosedToday: false,
      isFullyBlockedToday: false,
      hasRemainingScheduleSlots: false,
      isCurrentlyBlockedNow: false,
    };
  }

  const dayNameRaw = now.toLocaleDateString('es-ES', { weekday: 'long' });
  const targetDayNorm = normalizeDayName(dayNameRaw);
  const daySched = schedule.find((s: any) => normalizeDayName(s?.day || '') === targetDayNorm);

  if (!daySched || !daySched.isOpen || !daySched.hours) {
    return {
      todayDateStr,
      todayFormatted,
      availableCount: 0,
      nextAvailableTime: null,
      isClosedToday: true,
      isFullyBlockedToday: false,
      hasRemainingScheduleSlots: false,
      isCurrentlyBlockedNow: false,
    };
  }

  // Determine slot duration step consistently with BookingFlow
  const svcs = Array.isArray(params.services) ? params.services : [];
  let stepMinutes = 30;
  if (svcs.length > 0) {
    const avg = svcs.reduce((sum, s) => sum + (s.duration || s.duration_minutes || 30), 0) / svcs.length;
    const sensible = [10, 15, 20, 25, 30, 45, 60];
    stepMinutes = sensible.reduce((prev, curr) => (Math.abs(curr - avg) < Math.abs(prev - avg) ? curr : prev));
  }

  const { start: startHStr, end: endHStr } = splitHoursRange(daySched.hours);
  const [startH, startM] = startHStr.split(':').map(Number);
  const [endH, endM] = endHStr.split(':').map(Number);
  if ([startH, startM, endH, endM].some(Number.isNaN)) {
    return {
      todayDateStr,
      todayFormatted,
      availableCount: 0,
      nextAvailableTime: null,
      isClosedToday: true,
      isFullyBlockedToday: false,
    };
  }

  let endTotalMinutes = endH * 60 + endM;
  if (daySched.booking_end_time) {
    const [lh, lm] = String(daySched.booking_end_time).split(':').map(Number);
    if (!Number.isNaN(lh) && !Number.isNaN(lm)) {
      endTotalMinutes = Math.min(endTotalMinutes, lh * 60 + lm);
    }
  }

  // Lunch break check
  let lunchStart = -1;
  let lunchEnd = -1;
  const lunch = params.lunchBreak;
  const isLunchEnabled = Boolean(lunch && (lunch.enabled ?? lunch.isOpen));
  const lunchAppliesToday =
    isLunchEnabled &&
    (!Array.isArray(lunch.days) || lunch.days.some((d: string) => normalizeDayName(d) === targetDayNorm));
  if (lunchAppliesToday && lunch.start && lunch.end) {
    const [lsH, lsM] = String(lunch.start).split(':').map(Number);
    const [leH, leM] = String(lunch.end).split(':').map(Number);
    if (![lsH, lsM, leH, leM].some(Number.isNaN)) {
      lunchStart = lsH * 60 + lsM;
      lunchEnd = leH * 60 + leM;
    }
  }

  const nowTotalMin = now.getHours() * 60 + now.getMinutes();

  // Active professionals to check
  const allActivePros = (params.staff || []).filter((s) => s.isActive !== false && s.accessRole !== 'receptionist');
  const prosToCheck = params.staffId
    ? allActivePros.filter((s) => s.id === params.staffId)
    : allActivePros.length > 0
    ? allActivePros
    : [{ id: '__default__', isActive: true }];

  if (prosToCheck.length === 0) {
    return {
      todayDateStr,
      todayFormatted,
      availableCount: 0,
      nextAvailableTime: null,
      isClosedToday: false,
      isFullyBlockedToday: false,
    };
  }

  // If every active professional to check has a full-day block today, report fully blocked
  const fullBlockChecks = prosToCheck.map((pro) =>
    isDateFullyBlocked(lunch, todayDateStr, pro.id === '__default__' ? null : pro.id)
  );
  if (fullBlockChecks.every((b) => Boolean(b))) {
    return {
      todayDateStr,
      todayFormatted,
      availableCount: 0,
      nextAvailableTime: null,
      isClosedToday: false,
      isFullyBlockedToday: true,
      hasRemainingScheduleSlots: false,
      isCurrentlyBlockedNow: true,
      blockedReason: fullBlockChecks[0]?.reason || undefined,
    };
  }

  // Active appointments strictly for TODAY
  const activeTodayApts = (params.todayAppointments || []).filter((a) => {
    const d = new Date(a.date_time);
    const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (dStr !== todayDateStr) return false;
    const st = a.rawStatus || a.status || 'waiting';
    if (st === 'cancelled' || st === 'finished') return false;
    return true;
  });

  let availableCount = 0;
  let earliestMin: number | null = null;
  let totalCandidateSlots = 0;
  let currentlyBlockedCount = 0;
  let activeNowBlockReason: string | undefined = undefined;

  for (let i = 0; i < prosToCheck.length; i++) {
    const pro = prosToCheck[i];
    if (fullBlockChecks[i]) {
      currentlyBlockedCount += 1;
      if (!activeNowBlockReason && fullBlockChecks[i]?.reason) {
        activeNowBlockReason = fullBlockChecks[i]?.reason;
      }
      continue;
    }
    const effectiveProId = pro.id === '__default__' ? null : pro.id;
    const nowBlock = isTimeSlotBlocked(lunch, todayDateStr, nowTotalMin, nowTotalMin + stepMinutes, effectiveProId);
    if (nowBlock) {
      currentlyBlockedCount += 1;
      if (!activeNowBlockReason && nowBlock.reason) {
        activeNowBlockReason = nowBlock.reason;
      }
    }

    // Generate candidate slots tailored to this professional's blocks
    const candidateSlots: number[] = [];
    let cur = startH * 60 + startM;
    while (cur + stepMinutes <= endTotalMinutes) {
      const slotEnd = cur + stepMinutes;
      if (lunchStart >= 0 && lunchEnd > lunchStart && cur < lunchEnd && slotEnd > lunchStart) {
        cur = lunchEnd > cur ? lunchEnd : cur + stepMinutes;
        continue;
      }
      const manualBlock = isTimeSlotBlocked(lunch, todayDateStr, cur, slotEnd, effectiveProId);
      if (manualBlock) {
        if (manualBlock.end) {
          const [beH, beM] = manualBlock.end.split(':').map(Number);
          const blockEndMin = !Number.isNaN(beH) && !Number.isNaN(beM) ? beH * 60 + beM : cur + stepMinutes;
          cur = blockEndMin > cur ? blockEndMin : cur + stepMinutes;
        } else {
          cur += stepMinutes;
        }
        continue;
      }
      if (cur > nowTotalMin) {
        candidateSlots.push(cur);
      }
      cur += stepMinutes;
    }

    totalCandidateSlots += candidateSlots.length;
    if (candidateSlots.length === 0) continue;

    const proApts = activeTodayApts.filter((a) =>
      pro.id === '__default__' ? true : !a.staff_id || a.staff_id === pro.id
    );
    for (const slotStart of candidateSlots) {
      const slotEnd = slotStart + stepMinutes;
      const busy = proApts.some((a) => {
        const ad = new Date(a.date_time);
        const aStart = ad.getHours() * 60 + ad.getMinutes();
        const aEnd = aStart + (a.duration || 30);
        return aStart < slotEnd && aEnd > slotStart;
      });
      if (!busy) {
        availableCount += 1;
        if (earliestMin === null || slotStart < earliestMin) {
          earliestMin = slotStart;
        }
      }
    }
  }

  const nextAvailableTime =
    earliestMin !== null
      ? `${String(Math.floor(earliestMin / 60)).padStart(2, '0')}:${String(earliestMin % 60).padStart(2, '0')}`
      : null;
  const isCurrentlyBlockedNow = currentlyBlockedCount === prosToCheck.length;

  return {
    todayDateStr,
    todayFormatted,
    availableCount,
    nextAvailableTime,
    isClosedToday: false,
    isFullyBlockedToday: false,
    hasRemainingScheduleSlots: totalCandidateSlots > 0,
    isCurrentlyBlockedNow,
    blockedReason: availableCount === 0 && isCurrentlyBlockedNow ? activeNowBlockReason : undefined,
  };
}
