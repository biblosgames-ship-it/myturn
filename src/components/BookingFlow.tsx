import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Calendar, CheckCircle2, X, Scissors, Stethoscope, Palette, Brush, User, Heart, Activity, Coffee, Car, Smartphone, Zap, Star, Smile, Wind, Droplets, Briefcase, ShoppingBag, Sparkles, Cross, Wrench, Shield, Calculator, Building, Book, GraduationCap, PenTool, Home, Hammer, Key, Music, Mic, Ticket, MonitorPlay, Dumbbell, Flame, Timer, Upload, MessageCircle, FileText, Trash2, Bell, MapPin, Navigation, Repeat, Plus, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatServicePrice } from '../lib/priceUtils';
import { sortStaffTitularFirst } from '../lib/staffOrderUtils';
import { subscribeDeviceToPush } from '../lib/pushNotifications';
import { parseCoordsFromMapUrl } from '../lib/geoUtils';
import {
  TimeFormat,
  computeTodayAvailability,
  formatTimeDisplay,
  getBlockedSlotsForDate,
  isDateFullyBlocked,
  isTimeSlotBlocked,
  resolveAllowMultiBooking,
  resolveTimeFormat,
  splitHoursRange,
} from '../lib/scheduleUtils';
import {
  ACCEPTED_ORDER_FILE_ACCEPT,
  OrderFileAttachment,
  OrderLocationPin,
  buildOpenStreetMapEmbedUrl,
  encodeChatFileToken,
  encodeChatLocationToken,
  formatFileSize,
  getFileBadgeInfo,
  linkAttachmentsToAppointment,
  uploadOrderFile,
} from '../lib/orderFilesUtils';

interface Service {
  id: string;
  name: string;
  price: number;
  priceMax?: number | null;
  duration: number;
  capacity: number;
  icon?: string;
  station_id?: string | null;
}

const getTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const BookingFlow: React.FC<{ 
  onClose: () => void, 
  onSuccess: () => void,
  onOpenChat?: () => void,
  tenantId: string, 
  sessionId: string,
  queueInfo: { wait: number, clients: number, nextTurn: number } 
}> = ({ onClose, onSuccess, onOpenChat, tenantId, sessionId, queueInfo }) => {
  const [step, setStep] = useState(1);
  const [isTransitioning, setIsTransitioning] = useState(false);
  
  const handleStepChange = (newStep: number) => {
    setIsTransitioning(true);
    setStep(newStep);
    setTimeout(() => setIsTransitioning(false), 400);
  };
  const [dbServices, setDbServices] = useState<Service[]>([]);
  const [dbStaff, setDbStaff] = useState<any[]>([]);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedPro, setSelectedPro] = useState<{id: string, name: string} | null>(null);
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [showRepeatPanel, setShowRepeatPanel] = useState(false);
  const [extraDatesStatus, setExtraDatesStatus] = useState<Record<string, 'checking' | 'available' | 'busy' | 'closed' | 'blocked'>>({});
  const [confirmedDates, setConfirmedDates] = useState<string[]>([]);
  const [timePreference, setTimePreference] = useState<'exact' | 'flexible'>('flexible');
  const [clientName, setClientName] = useState('');
  const [dayAppointments, setDayAppointments] = useState<any[]>([]);
  const [todayActiveAppointments, setTodayActiveAppointments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [businessSchedule, setBusinessSchedule] = useState<any[]>([]);
  const [lunchBreak, setLunchBreak] = useState<any>(null);
  const [requireConfirmation, setRequireConfirmation] = useState(false);
  const [stationsMap, setStationsMap] = useState<Record<string, number>>({});
  const [enableCustomForm, setEnableCustomForm] = useState(false);
  const [customFormConfig, setCustomFormConfig] = useState<any[]>([]);
  const [formResponses, setFormResponses] = useState<Record<string, string>>({});
  const [uploadedFilesByField, setUploadedFilesByField] = useState<Record<string, OrderFileAttachment[]>>({});
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null);
  const [fileUploadError, setFileUploadError] = useState<string | null>(null);
  const [locationsByField, setLocationsByField] = useState<Record<string, OrderLocationPin>>({});
  const [locatingFieldId, setLocatingFieldId] = useState<string | null>(null);
  const [locationPasteDrafts, setLocationPasteDrafts] = useState<Record<string, string>>({});
  const [orderChatStarted, setOrderChatStarted] = useState(false);

  const handleCaptureFieldLocation = (fieldId: string, fieldLabel: string) => {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta ubicación GPS. Puedes pegar tu enlace de Google Maps abajo.');
      return;
    }
    setLocatingFieldId(fieldId);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocationsByField((prev) => ({
          ...prev,
          [fieldId]: {
            fieldId,
            label: fieldLabel,
            lat,
            lng,
            reference: prev[fieldId]?.reference || '',
          },
        }));
        setLocatingFieldId(null);
      },
      () => {
        setLocatingFieldId(null);
        alert('No pudimos leer tu GPS. Asegúrate de dar permiso de ubicación o pega un enlace de Google Maps.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [subscribingPush, setSubscribingPush] = useState(false);
  const [businessInfo, setBusinessInfo] = useState<{ name: string; address: string }>({ name: 'Mi Turno', address: '' });

  const handleUploadFieldFiles = async (fieldId: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadingFieldId(fieldId);
    setFileUploadError(null);
    try {
      const newlyUploaded: OrderFileAttachment[] = [];
      for (const file of Array.from(fileList)) {
        const uploaded = await uploadOrderFile(file, tenantId, sessionId);
        newlyUploaded.push(uploaded);
      }
      setUploadedFilesByField((prev) => ({
        ...prev,
        [fieldId]: [...(prev[fieldId] || []), ...newlyUploaded],
      }));
    } catch (err: any) {
      setFileUploadError(err?.message || 'Error al subir archivo.');
    } finally {
      setUploadingFieldId(null);
    }
  };

  const handleRemoveFieldFile = (fieldId: string, path: string) => {
    setUploadedFilesByField((prev) => ({
      ...prev,
      [fieldId]: (prev[fieldId] || []).filter((f) => f.path !== path),
    }));
  };

  // Compute slot interval dynamically from average service duration.
  // Falls back to 30 min if no services loaded yet.

  // We compute the slot interval dynamically in Step 3 based on selected service or average.


  const generateTimeSlots = (intervalMinutes: number, dateStr: string, schedule: any[], lunch: any, staffId?: string | null) => {
    if (!schedule || schedule.length === 0) return [];
    if (isDateFullyBlocked(lunch, dateStr, staffId)) return [];
    const stepMinutes = Math.max(5, intervalMinutes || 30);
    const normalizeDay = (s: string) =>
      (s || '').toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    const date = new Date(dateStr + 'T00:00:00');
    const dayNameRaw = date.toLocaleDateString('es-ES', { weekday: 'long' });
    const dayName = dayNameRaw.charAt(0).toUpperCase() + dayNameRaw.slice(1);
    const normalizedTargetDay = normalizeDay(dayName);
    const daySched = schedule.find((s) => normalizeDay(s.day) === normalizedTargetDay);
    
    if (!daySched || !daySched.isOpen || !daySched.hours) return [];

    const { start: startHStr, end: endHStr } = splitHoursRange(daySched.hours);
    const [startH, startM] = startHStr.split(':').map(Number);
    const [endH, endM] = endHStr.split(':').map(Number);
    if (Number.isNaN(startH) || Number.isNaN(startM) || Number.isNaN(endH) || Number.isNaN(endM)) return [];

    const slots = [];
    let currentTotalMinutes = startH * 60 + startM;
    
    // 3. BOOKING CUTOFF LOGIC
    // Use booking_end_time if defined per day, otherwise fallback to working_end_time.
    let endTotalMinutes = endH * 60 + endM;
    if (daySched.booking_end_time) {
      const [limitH, limitM] = daySched.booking_end_time.split(':').map(Number);
      const cutoffTotalMinutes = limitH * 60 + limitM;
      endTotalMinutes = Math.min(endTotalMinutes, cutoffTotalMinutes);
    }

    // Parse lunch break (supports both `enabled` and legacy `isOpen`, plus per-day `days`)
    let lunchStart = -1;
    let lunchEnd = -1;
    const isLunchEnabled = Boolean(lunch && (lunch.enabled ?? lunch.isOpen));
    const lunchAppliesToday =
      isLunchEnabled &&
      (!Array.isArray(lunch.days)
        ? true
        : lunch.days.some((d: string) => normalizeDay(d) === normalizedTargetDay));

    if (lunchAppliesToday && lunch.start && lunch.end) {
      const [lsH, lsM] = lunch.start.split(':').map(Number);
      const [leH, leM] = lunch.end.split(':').map(Number);
      if (!Number.isNaN(lsH) && !Number.isNaN(lsM) && !Number.isNaN(leH) && !Number.isNaN(leM)) {
        lunchStart = lsH * 60 + lsM;
        lunchEnd = leH * 60 + leM;
      }
    }

    while (currentTotalMinutes + stepMinutes <= endTotalMinutes) {
      // Check if slot overlaps with lunch break (only when lunch applies on this day)
      const slotEndMinutes = currentTotalMinutes + stepMinutes;
      const isLunch =
        lunchStart >= 0 &&
        lunchEnd > lunchStart &&
        currentTotalMinutes < lunchEnd &&
        slotEndMinutes > lunchStart;
      
      if (isLunch) {
        currentTotalMinutes = lunchEnd > currentTotalMinutes ? lunchEnd : currentTotalMinutes + stepMinutes;
        continue;
      }

      // Check owner-defined blocked ranges for this specific date / professional
      const manualBlock = isTimeSlotBlocked(lunch, dateStr, currentTotalMinutes, slotEndMinutes, staffId);
      if (manualBlock) {
        if (manualBlock.end) {
          const [beH, beM] = manualBlock.end.split(':').map(Number);
          const blockEndMin = !Number.isNaN(beH) && !Number.isNaN(beM) ? beH * 60 + beM : currentTotalMinutes + stepMinutes;
          currentTotalMinutes = blockEndMin > currentTotalMinutes ? blockEndMin : currentTotalMinutes + stepMinutes;
        } else {
          currentTotalMinutes += stepMinutes;
        }
        continue;
      }

      const h = String(Math.floor(currentTotalMinutes / 60)).padStart(2, '0');
      const m = String(currentTotalMinutes % 60).padStart(2, '0');
      slots.push(`${h}:${m}`);
      currentTotalMinutes += stepMinutes;
    }
    return slots;
  };

  const effectiveIntervalMinutes = React.useMemo(() => {
    if (selectedService?.duration) return selectedService.duration;
    if (dbServices.length === 0) return 30;
    
    const avg = dbServices.reduce((sum, s) => sum + (s.duration || 30), 0) / dbServices.length;
    const sensible = [10, 15, 20, 25, 30, 45, 60];
    return sensible.reduce((prev, curr) => Math.abs(curr - avg) < Math.abs(prev - avg) ? curr : prev);
  }, [selectedService, dbServices]);

  const timeSlots = React.useMemo(() => 
    generateTimeSlots(effectiveIntervalMinutes, selectedDate, businessSchedule, lunchBreak, selectedPro?.id),
  [effectiveIntervalMinutes, selectedDate, businessSchedule, lunchBreak, selectedPro?.id]);

  const currentDayCutoff = React.useMemo(() => {
    if (!businessSchedule || !selectedDate) return null;
    const date = new Date(selectedDate + 'T00:00:00');
    // Normalize day name for comparison
    const normalize = (s: string) => (s || "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const dayNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const todayInSpanish = dayNames[date.getDay()];
    const todayNormalized = normalize(todayInSpanish);
    
    const dayNamesEng = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const todayNormalizedEng = dayNamesEng[date.getDay()];

    const daySched = businessSchedule.find((s: any) => {
      const schedDay = normalize(s.day);
      return schedDay === todayNormalized || schedDay === todayNormalizedEng;
    });
    return (daySched?.isOpen && daySched?.booking_end_time) ? daySched.booking_end_time : null;
  }, [businessSchedule, selectedDate]);

  React.useEffect(() => {
    const loadCatalog = async () => {
      // 1. Fetch Services
      const { data: sData } = await supabase.from('services').select('*').eq('tenant_id', tenantId);
      if (sData) {
        setDbServices(sData.map(s => ({
          id: s.id,
          name: s.name,
          price: s.price,
          priceMax: s.price_max ?? null,
          duration: s.duration_minutes,
          icon: s.icon,
          capacity: s.capacity || 1,
          station_id: s.station_id || null
        })));
      }

      // 1c. Fetch Work Stations capacity
      const { data: wsData } = await supabase.from('work_stations').select('id, capacity, is_active').eq('tenant_id', tenantId);
      if (wsData) {
        const map: Record<string, number> = {};
        wsData.filter((w: any) => w.is_active).forEach((w: any) => { map[w.id] = w.capacity; });
        setStationsMap(map);
      }

      // 1b. Fetch Schedule, Lunch Break & Owner Metadata
      const { data: tData } = await supabase.from('tenants').select('*').eq('id', tenantId).single();
      const tenantMeta = (tData || {}) as any;
      if (tData) {
        if (tenantMeta.name) setBusinessInfo({ name: tenantMeta.name, address: tenantMeta.address || '' });
        if (tenantMeta.schedule) setBusinessSchedule(tenantMeta.schedule);
        if (tenantMeta.lunch_break) setLunchBreak(tenantMeta.lunch_break);
        if (tenantMeta.require_confirmation) setRequireConfirmation(tenantMeta.require_confirmation);
        if (tenantMeta.enable_custom_form) setEnableCustomForm(tenantMeta.enable_custom_form);
        if (tenantMeta.custom_form_config) setCustomFormConfig(tenantMeta.custom_form_config);
      }

      // 2. Fetch Staff (exclude receptionists/secretaries who only manage front desk)
      // Also fetch today's active queue to show real-time "Libre ahora" vs "Atendiendo" badges in Step 2
      const startOfTodayLocal = new Date();
      startOfTodayLocal.setHours(0, 0, 0, 0);
      const endOfTodayLocal = new Date();
      endOfTodayLocal.setHours(23, 59, 59, 999);
      const [{ data: stData }, { data: todayActiveApts }] = await Promise.all([
        supabase.from('staff_members').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: true }),
        supabase
          .from('appointments')
          .select('staff_id, status, date_time')
          .eq('tenant_id', tenantId)
          .in('status', ['waiting', 'arrived', 'attending'])
          .gte('date_time', startOfTodayLocal.toISOString())
          .lte('date_time', endOfTodayLocal.toISOString())
      ]);

      if (todayActiveApts) {
        setTodayActiveAppointments(todayActiveApts);
      }

      if (stData) {
        const liveQueueByPro: Record<string, { attending: boolean; count: number }> = {};
        (todayActiveApts || []).forEach((a: any) => {
          if (!a.staff_id) return;
          if (!liveQueueByPro[a.staff_id]) {
            liveQueueByPro[a.staff_id] = { attending: false, count: 0 };
          }
          liveQueueByPro[a.staff_id].count += 1;
          if (a.status === 'attending') liveQueueByPro[a.staff_id].attending = true;
        });

        const sortedServiceStaff = sortStaffTitularFirst(
          stData.filter((st: any) => st.access_role !== 'receptionist'),
          tenantMeta
        ).map((st: any) => {
          const isActive = st.is_active !== false;
          const stats = liveQueueByPro[st.id] || { attending: false, count: 0 };
          return {
            id: st.id,
            name: st.name,
            role: st.role || 'Profesional',
            imageUrl: st.image_url,
            isActive,
            isTitular: st.isTitular,
            isAttendingNow: stats.attending,
            queueCountToday: stats.count,
            isFreeNow: isActive && stats.count === 0,
          };
        });

        const activeOnly = sortedServiceStaff.filter((s: any) => s.isActive);
        const inactiveOnly = sortedServiceStaff.filter((s: any) => !s.isActive);

        // Always require choosing a real professional (never "Alguien disponible")
        setDbStaff([...activeOnly, ...inactiveOnly]);
        if (activeOnly.length === 1) {
          setSelectedPro(activeOnly[0]);
        }
      }
      setIsCatalogLoading(false);
    };
    loadCatalog();
  }, [tenantId]);

  React.useEffect(() => {
    const fetchExisting = async () => {
      const [year, month, day] = selectedDate.split('-').map(Number);
      const startOfDay = new Date(year, month - 1, day, 0, 0, 0);
      const endOfDay = new Date(year, month - 1, day, 23, 59, 59);

      const { data } = await supabase
        .from('appointments')
        .select('date_time, status, staff_id, station_id, services(duration_minutes, capacity)')
        .eq('tenant_id', tenantId)
        .in('status', ['pending', 'waiting', 'attending', 'arrived'])
        .gte('date_time', startOfDay.toISOString())
        .lte('date_time', endOfDay.toISOString());
      
      if (data) {
        setDayAppointments(data);
      }
    };
    fetchExisting();
  }, [tenantId, selectedDate]);

  React.useEffect(() => {
    const prefillUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const { data: profile } = await supabase.from('users').select('full_name').eq('id', session.user.id).single();
        if (profile?.full_name) {
          setClientName(profile.full_name);
        }
      }
    };
    prefillUser();
  }, []);

  const timeFormat: TimeFormat = resolveTimeFormat(lunchBreak);
  const allowMultiBooking = resolveAllowMultiBooking(lunchBreak);

  const formatSlotTime = (rawTime?: string | null) => {
    if (!rawTime) return '';
    return formatTimeDisplay(rawTime, timeFormat);
  };

  const normalizeDayKey = (s: string) =>
    (s || '').toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const isDateOpenInSchedule = (dateStr: string) => {
    if (!dateStr) return false;
    if (isDateFullyBlocked(lunchBreak, dateStr, selectedPro?.id)) return false;
    if (!businessSchedule || businessSchedule.length === 0) return true;
    const d = new Date(`${dateStr}T00:00:00`);
    const dayNameRaw = d.toLocaleDateString('es-ES', { weekday: 'long' });
    const daySched = businessSchedule.find((s) => normalizeDayKey(s.day) === normalizeDayKey(dayNameRaw));
    return Boolean(!daySched || daySched.isOpen);
  };

  // Keep extraDates free of the primary selectedDate
  React.useEffect(() => {
    setExtraDates((prev) => prev.filter((d) => d !== selectedDate));
  }, [selectedDate]);

  // Evaluate availability of all selected extra dates for the chosen time/service/pro
  React.useEffect(() => {
    if (!selectedTime || !selectedService || extraDates.length === 0) {
      setExtraDatesStatus({});
      return;
    }

    let cancelled = false;
    const evaluateExtraDates = async () => {
      const initial: Record<string, 'checking' | 'available' | 'busy' | 'closed' | 'blocked'> = {};
      extraDates.forEach((d) => { initial[d] = 'checking'; });
      setExtraDatesStatus(initial);

      const sorted = [...extraDates].sort();
      const [minY, minM, minD] = sorted[0].split('-').map(Number);
      const [maxY, maxM, maxD] = sorted[sorted.length - 1].split('-').map(Number);
      const rangeStart = new Date(minY, minM - 1, minD, 0, 0, 0).toISOString();
      const rangeEnd = new Date(maxY, maxM - 1, maxD, 23, 59, 59).toISOString();

      const { data: rangeApts } = await supabase
        .from('appointments')
        .select('date_time, staff_id, station_id, services(duration_minutes, capacity)')
        .eq('tenant_id', tenantId)
        .in('status', ['pending', 'waiting', 'attending', 'arrived'])
        .gte('date_time', rangeStart)
        .lte('date_time', rangeEnd);

      if (cancelled) return;

      const [slotH, slotM] = selectedTime.split(':').map(Number);
      const slotStartMin = slotH * 60 + slotM;
      const slotEndMin = slotStartMin + (selectedService.duration || 30);
      const activeProsCount = Math.max(1, dbStaff.filter((p) => p.id !== 'any' && p.isActive !== false).length);
      const baseCapacity = selectedService.capacity || 1;
      const maxCapacity = selectedPro?.id === 'any' ? baseCapacity * activeProsCount : baseCapacity;

      const nextStatus: Record<string, 'checking' | 'available' | 'busy' | 'closed' | 'blocked'> = {};

      for (const dStr of sorted) {
        if (
          isDateFullyBlocked(lunchBreak, dStr, selectedPro?.id) ||
          isTimeSlotBlocked(lunchBreak, dStr, slotStartMin, slotEndMin, selectedPro?.id)
        ) {
          nextStatus[dStr] = 'blocked';
          continue;
        }
        const slotsForDay = generateTimeSlots(effectiveIntervalMinutes, dStr, businessSchedule, lunchBreak, selectedPro?.id);
        if (!slotsForDay.includes(selectedTime)) {
          nextStatus[dStr] = 'closed';
          continue;
        }

        const aptsForDay = (rangeApts || []).filter((apt: any) => {
          const ad = new Date(apt.date_time);
          const adStr = `${ad.getFullYear()}-${String(ad.getMonth() + 1).padStart(2, '0')}-${String(ad.getDate()).padStart(2, '0')}`;
          return adStr === dStr;
        });

        const overlapping = aptsForDay.filter((apt: any) => {
          const ad = new Date(apt.date_time);
          const aptStart = ad.getHours() * 60 + ad.getMinutes();
          const aptEnd = aptStart + (apt.services?.duration_minutes || 30);
          const proMatch = selectedPro?.id === 'any' || !apt.staff_id || apt.staff_id === selectedPro?.id;
          return proMatch && aptStart < slotEndMin && aptEnd > slotStartMin;
        });

        let stationFull = false;
        const svcStationId = selectedService.station_id;
        if (svcStationId && stationsMap[svcStationId] !== undefined) {
          const stationOverlaps = aptsForDay.filter((apt: any) => {
            if (apt.station_id !== svcStationId) return false;
            const ad = new Date(apt.date_time);
            const aptStart = ad.getHours() * 60 + ad.getMinutes();
            const aptEnd = aptStart + (apt.services?.duration_minutes || 30);
            return aptStart < slotEndMin && aptEnd > slotStartMin;
          });
          stationFull = stationOverlaps.length >= stationsMap[svcStationId];
        }

        nextStatus[dStr] = overlapping.length >= maxCapacity || stationFull ? 'busy' : 'available';
      }

      if (!cancelled) {
        setExtraDatesStatus(nextStatus);
      }
    };

    evaluateExtraDates();
    return () => { cancelled = true; };
  }, [extraDates, selectedTime, selectedService, selectedPro, businessSchedule, lunchBreak, tenantId, dbStaff, stationsMap, effectiveIntervalMinutes]);

  const toggleExtraDate = (dateStr: string) => {
    if (!dateStr || dateStr === selectedDate) return;
    setExtraDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr].sort()
    );
  };

  const addRepeatPreset = (preset: 'next_3_open' | 'rest_of_week' | 'weekly_3') => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const base = new Date(y, m - 1, d);
    const toDateStr = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const candidates: string[] = [];

    if (preset === 'next_3_open') {
      const cur = new Date(base);
      let guard = 0;
      while (candidates.length < 3 && guard < 21) {
        cur.setDate(cur.getDate() + 1);
        guard++;
        const ds = toDateStr(cur);
        if (isDateOpenInSchedule(ds)) candidates.push(ds);
      }
    } else if (preset === 'rest_of_week') {
      const cur = new Date(base);
      // Remaining open days up to Sunday of the current week (max 6 days ahead)
      for (let i = 1; i <= 6; i++) {
        cur.setDate(cur.getDate() + 1);
        const ds = toDateStr(cur);
        if (isDateOpenInSchedule(ds)) candidates.push(ds);
        if (cur.getDay() === 0) break;
      }
    } else if (preset === 'weekly_3') {
      for (let w = 1; w <= 3; w++) {
        const cur = new Date(base);
        cur.setDate(cur.getDate() + w * 7);
        const ds = toDateStr(cur);
        if (isDateOpenInSchedule(ds)) candidates.push(ds);
      }
    }

    if (candidates.length > 0) {
      setShowRepeatPanel(true);
      setExtraDates((prev) => Array.from(new Set([...prev, ...candidates])).filter((x) => x !== selectedDate).sort());
    }
  };

  const validExtraDates = allowMultiBooking ? extraDates.filter((d) => extraDatesStatus[d] === 'available') : [];
  const totalBookingsToCreate = 1 + validExtraDates.length;

  const handleConfirm = async () => {
    console.log("INTENTO DE CONFIRMACIÓN - Step:", step, "Time:", selectedTime, "IsTransitioning:", isTransitioning);
    if (isTransitioning || step !== 5) {
      console.warn("BLOQUEADO: Intento de confirmación fuera de paso o durante transición.");
      return;
    }
    if (!clientName.trim()) {
      alert("Por favor, ingresa tu nombre para reservar.");
      return;
    }
    
    // Check required custom fields (including uploaded files and GPS locations)
    if (enableCustomForm) {
      for (const field of customFormConfig) {
        if (field.type === 'file') {
          const filesForField = uploadedFilesByField[field.id] || [];
          if (field.required && filesForField.length === 0) {
            alert(`Por favor, sube al menos un archivo en: ${field.label}`);
            return;
          }
        } else if (field.type === 'location') {
          if (field.required && !locationsByField[field.id]) {
            alert(`Por favor, marca tu ubicación en el mapa para: ${field.label}`);
            return;
          }
        } else if (field.required && !formResponses[field.id]?.trim()) {
          alert(`Por favor, completa el campo: ${field.label}`);
          return;
        }
      }
    }

    if (!selectedPro || selectedPro.id === 'any') {
      alert("Por favor, selecciona un profesional específico para tu cita.");
      setStep(2);
      return;
    }

    if (!selectedTime) {
      alert("Por favor, selecciona un horario válido.");
      setStep(3);
      return;
    }

    const [selH, selM] = selectedTime.split(':').map(Number);
    const selStartMin = selH * 60 + selM;
    const selEndMin = selStartMin + (selectedService?.duration || 30);
    if (
      isDateFullyBlocked(lunchBreak, selectedDate, selectedPro?.id) ||
      isTimeSlotBlocked(lunchBreak, selectedDate, selStartMin, selEndMin, selectedPro?.id)
    ) {
      alert(`El horario seleccionado no está disponible para ${selectedPro?.name || 'este profesional'}. Por favor elige otra fecha u hora.`);
      setSelectedTime(null);
      setStep(3);
      return;
    }
    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();

      const datesToBook = allowMultiBooking
        ? Array.from(new Set([selectedDate, ...validExtraDates])).sort()
        : [selectedDate];

      // Check existing active appointments for this client
      if (session?.user) {
        const { data: existingApps } = await supabase
          .from('appointments')
          .select('id, date_time, status')
          .eq('tenant_id', tenantId)
          .eq('client_user_id', session.user.id)
          .in('status', ['pending', 'waiting', 'attending', 'arrived']);

        const activeApps = existingApps || [];

        if (activeApps.length > 0) {
          if (!allowMultiBooking) {
            const aptDateObj = new Date(`${selectedDate}T${selectedTime}:00`);
            const now = new Date();
            const msIn7Days = 7 * 24 * 60 * 60 * 1000;
            const isAttemptingShortTerm = (aptDateObj.getTime() - now.getTime()) <= msIn7Days;
            let hasShortTerm = false;
            let hasLongTerm = false;
            for (const a of activeApps) {
              const exDate = new Date(a.date_time);
              if ((exDate.getTime() - now.getTime()) <= msIn7Days) hasShortTerm = true;
              else hasLongTerm = true;
            }
            if (isAttemptingShortTerm && hasShortTerm) {
              alert("Ya tienes un turno programado para esta semana. Este negocio solo permite 1 cita activa de corto plazo a la vez.");
              setIsLoading(false);
              return;
            }
            if (!isAttemptingShortTerm && hasLongTerm) {
              alert("Ya tienes una cita programada a futuro. Este negocio no tiene habilitadas las múltiples citas futuras.");
              setIsLoading(false);
              return;
            }
          } else {
            const existingKeys = new Set(
              activeApps.map((a) => {
                const d = new Date(a.date_time);
                return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              })
            );
            const duplicateDates = datesToBook.filter((dStr) => existingKeys.has(`${dStr}T${selectedTime}`));
            if (duplicateDates.length === datesToBook.length) {
              alert("Ya tienes una cita agendada exactamente en esa misma fecha y hora.");
              setIsLoading(false);
              return;
            }
          }
        }
      }

      if (selectedService && selectedTime) {
        const allUploadedFiles: OrderFileAttachment[] = Object.values(uploadedFilesByField).flat();
        const allSharedLocations: OrderLocationPin[] = Object.values(locationsByField);
        const fieldLabelsMap: Record<string, string> = {};
        customFormConfig.forEach((f) => {
          fieldLabelsMap[f.id] = f.label;
        });

        const baseCustomResponses = {
          ...formResponses,
          _time_mode: timePreference,
          _field_labels: fieldLabelsMap,
          ...(allUploadedFiles.length > 0 ? { _files: allUploadedFiles } : {}),
          ...(allSharedLocations.length > 0 ? { _locations: allSharedLocations } : {}),
          ...(datesToBook.length > 1 ? { _replicated_group_size: datesToBook.length } : {}),
        };

        const rowsToInsert = datesToBook.map((dStr) => {
          const aptDate = new Date(`${dStr}T${selectedTime}:00`);
          return {
            tenant_id: tenantId,
            client_name: `${clientName} (${selectedService.name})`,
            service_id: selectedService.id,
            date_time: aptDate.toISOString(),
            status: requireConfirmation ? 'pending' : 'waiting',
            staff_id: selectedPro?.id !== 'any' ? selectedPro?.id : null,
            client_user_id: session?.user?.id || null,
            session_id: sessionId,
            station_id: selectedService.station_id || null,
            custom_form_responses: baseCustomResponses,
          };
        });

        const { data: insertedRows, error } = await supabase
          .from('appointments')
          .insert(rowsToInsert)
          .select('id, date_time');

        if (error) throw error;

        if (insertedRows && insertedRows.length > 0) {
          const sortedInserted = [...insertedRows].sort(
            (a, b) => new Date(a.date_time).getTime() - new Date(b.date_time).getTime()
          );
          const primaryApt = sortedInserted[0];
          console.log("CITA(S) CREADA(S) EXITOSAMENTE - Total:", sortedInserted.length, "Primary ID:", primaryApt.id);

          // Only overwrite the active live-queue ID if none is stored or the newly created one is today/sooner
          const existingActiveId = localStorage.getItem(`myturn_active_appointment_id_${tenantId}`);
          if (!existingActiveId || datesToBook.includes(getTodayStr())) {
            localStorage.setItem(`myturn_active_appointment_id_${tenantId}`, primaryApt.id);
          }

          // Link uploaded temporary files (24h TTL) to the primary appointment
          if (allUploadedFiles.length > 0) {
            await linkAttachmentsToAppointment(
              allUploadedFiles.map((f) => f.path),
              primaryApt.id
            );
          }

          // Auto-start order conversation in live chat if client filled instructions, files, or GPS location
          const filledTextLines = customFormConfig
            .filter((f) => f.type !== 'file' && f.type !== 'location' && formResponses[f.id]?.trim())
            .map((f) => `• ${f.label}: ${formResponses[f.id].trim()}`);

          if (filledTextLines.length > 0 || allUploadedFiles.length > 0 || allSharedLocations.length > 0) {
            const datesSummary =
              datesToBook.length > 1
                ? `${datesToBook.length} días (${datesToBook.join(', ')}) a las ${formatSlotTime(selectedTime)}`
                : `${selectedDate} ${formatSlotTime(selectedTime)}`;
            const chatParts: string[] = [
              `📋 Nuevo pedido: ${selectedService.name} (${datesSummary})`,
              ...filledTextLines,
              ...allSharedLocations.map((loc) => encodeChatLocationToken(loc)),
              ...allUploadedFiles.map((att) => encodeChatFileToken(att)),
            ];
            try {
              await supabase.from('messages').insert({
                tenant_id: tenantId,
                session_id: sessionId,
                customer_name: clientName.trim() || 'Cliente',
                content: chatParts.join('\n'),
                is_from_client: true,
                is_read: false,
              });
              setOrderChatStarted(true);
            } catch (chatErr) {
              console.warn('No se pudo iniciar el chat del pedido:', chatErr);
            }
          }

          setConfirmedDates(datesToBook);
          setStep(6);
        } else {
          throw new Error("No se pudo generar el turno.");
        }
      } else {
        alert("Faltan datos para confirmar la reserva.");
        setStep(3);
      }
    } catch (err) {
      console.error(err);
      alert("Hubo un error al guardar tu cita.");
    } finally {
      setIsLoading(false);
    }
  };

  const createGoogleCalendarUrl = () => {
    if (!selectedTime || !selectedService) return '#';
    try {
      const [startH, startM] = selectedTime.split(':').map(Number);
      const [year, month, day] = selectedDate.split('-').map(Number);
      const start = new Date(year, month - 1, day, startH, startM, 0);
      const durationMin = selectedService.duration || 30;
      const end = new Date(start.getTime() + durationMin * 60000);

      const pad = (n: number) => String(n).padStart(2, '0');
      const formatGCal = (d: Date) => 
        `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

      const title = encodeURIComponent(`Cita: ${selectedService.name} - ${businessInfo.name}`);
      const details = encodeURIComponent(`Servicio: ${selectedService.name}\nProfesional: ${selectedPro?.name || 'Asignado'}\nCliente: ${clientName || 'Cliente'}\nPrecio: ${formatServicePrice(selectedService.price, selectedService.priceMax)}\n\nGestionado a través de Mi Turno.`);
      const location = encodeURIComponent(businessInfo.address || '');
      const dates = `${formatGCal(start)}/${formatGCal(end)}`;

      return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${details}&location=${location}`;
    } catch {
      return '#';
    }
  };

  const downloadIcsFile = () => {
    if (!selectedTime || !selectedService) return;
    try {
      const [startH, startM] = selectedTime.split(':').map(Number);
      const durationMin = selectedService.duration || 30;
      const datesForIcs = confirmedDates.length > 0 ? confirmedDates : [selectedDate];

      const pad = (n: number) => String(n).padStart(2, '0');
      const formatIcs = (d: Date) => 
        `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;

      const eventBlocks = datesForIcs.flatMap((dStr, idx) => {
        const [year, month, day] = dStr.split('-').map(Number);
        const start = new Date(year, month - 1, day, startH, startM, 0);
        const end = new Date(start.getTime() + durationMin * 60000);
        return [
          'BEGIN:VEVENT',
          `UID:myturn-${Date.now()}-${idx}@myturn.app`,
          `DTSTAMP:${formatIcs(new Date())}`,
          `DTSTART:${formatIcs(start)}`,
          `DTEND:${formatIcs(end)}`,
          `SUMMARY:Cita: ${selectedService.name} - ${businessInfo.name}`,
          `DESCRIPTION:Cita confirmada para ${selectedService.name}. Profesional: ${selectedPro?.name || 'Asignado'}. Precio: ${formatServicePrice(selectedService.price, selectedService.priceMax)}`,
          `LOCATION:${businessInfo.address || ''}`,
          'STATUS:CONFIRMED',
          'END:VEVENT',
        ];
      });

      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Mi Turno//Cita//ES',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        ...eventBlocks,
        'END:VCALENDAR'
      ].join('\r\n');

      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `cita-${selectedService.name.toLowerCase().replace(/[^\w-]/g, '-')}.ics`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Error generating .ics file:', e);
    }
  };

  return (
    <div className="animate-fade-in" style={{ 
      position: 'fixed', 
      top: 0, 
      left: 0, 
      right: 0, 
      bottom: 0, 
      background: 'rgba(0,0,0,0.8)', 
      backdropFilter: 'blur(8px)',
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center',
      zIndex: 1000,
      padding: '1rem'
    }}>
      <div style={{ 
        width: '100%', 
        maxWidth: '480px', 
        background: 'var(--surface)', 
        borderRadius: 'var(--radius-lg)', 
        border: '1px solid var(--border)',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{ padding: '1.35rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
            {step > 1 && step < 6 && (
              <button
                type="button"
                onClick={() => handleStepChange(step - 1)}
                aria-label="Paso anterior"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <ChevronLeft size={18} />
              </button>
            )}
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '0.2rem', marginTop: 0 }}>
                {step === 6 ? 'Confirmación' : `Paso ${step} de 5`}
              </p>
              <h3 style={{ fontSize: '1.18rem', fontWeight: 800, margin: 0 }}>
                {step === 1 && 'Selecciona un Servicio'}
                {step === 2 && 'Elige tu Profesional'}
                {step === 3 && 'Elige Fecha y Horario'}
                {step === 4 && 'Preferencia de Horario'}
                {step === 5 && 'Confirmar Reserva'}
                {step === 6 && '¡Cita Confirmada!'}
              </h3>
            </div>
          </div>
          <button onClick={step === 6 ? onSuccess : onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0 }}>
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '1.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
          {isCatalogLoading ? (
            <div style={{ textAlign: 'center', padding: '2rem' }}>Cargando catálogo...</div>
          ) : step === 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {dbServices.map((s: Service) => (
                <div 
                  key={s.id} 
                  onClick={() => { 
                    if (!isTransitioning) { 
                      setSelectedService(s); 
                      setSelectedTime(null); 
                      handleStepChange(2); 
                    } 
                  }}
                  style={{ 
                    padding: '1rem', 
                    background: selectedService?.id === s.id ? 'rgba(245,158,11,0.1)' : 'var(--surface)',
                    border: `1px solid ${selectedService?.id === s.id ? 'var(--primary)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-md)',
                    cursor: isTransitioning ? 'wait' : 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    transition: 'all 0.2s',
                    opacity: isTransitioning ? 0.6 : 1,
                    pointerEvents: isTransitioning ? 'none' : 'auto'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)', padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {(() => {
                        if (s.icon?.startsWith('http')) {
                          return <img src={s.icon} alt={s.name} style={{ width: 24, height: 24, objectFit: 'contain', borderRadius: '4px' }} />;
                        } else {
                          const IconMap: Record<string, any> = { Scissors, Stethoscope, Palette, Brush, User, Heart, Activity, Coffee, Car, Smartphone, Zap, Star, Smile, Wind, Droplets, Briefcase, ShoppingBag, Sparkles, Cross, Wrench, Shield, Calculator, Building, Book, GraduationCap, PenTool, Home, Hammer, Key, Music, Mic, Ticket, MonitorPlay, Dumbbell, Flame, Timer };
                          const FoundIcon = IconMap[s.icon || 'Scissors'] || Scissors;
                          return <FoundIcon size={24} style={{ color: 'var(--text-muted)' }} />;
                        }
                      })()}
                    </div>
                    <div>
                      <p style={{ fontWeight: 600 }}>{s.name}</p>
                      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                        {s.duration >= 60 ? `${Math.floor(s.duration / 60)} h ${s.duration % 60 > 0 ? `${s.duration % 60} min` : ''}` : `${s.duration} min`}
                      </p>
                    </div>
                  </div>
                  <p style={{ fontWeight: 700, color: 'var(--primary)', whiteSpace: 'nowrap' }}>{formatServicePrice(s.price, s.priceMax)}</p>
                </div>
              ))}
            </div>
          ) : null}

          {step === 2 && !isCatalogLoading && (
             <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {dbStaff.map((p: any) => {
                const isInactive = p.isActive === false;
                const proAvail = !isInactive
                  ? computeTodayAvailability({
                      schedule: businessSchedule,
                      lunchBreak,
                      services: dbServices,
                      staff: dbStaff,
                      todayAppointments: todayActiveAppointments,
                      staffId: p.id,
                    })
                  : null;
                const isFullyBlockedToday = Boolean(proAvail?.isFullyBlockedToday);
                const isClosedToday = Boolean(proAvail?.isClosedToday);
                const hasSlotsToday = Boolean(proAvail && proAvail.availableCount > 0);
                const isNoMoreHoursToday = Boolean(
                  proAvail && !isFullyBlockedToday && !isClosedToday && !hasSlotsToday && !proAvail.hasRemainingScheduleSlots
                );
                const isCurrentlyBlocked = Boolean(proAvail?.isCurrentlyBlockedNow);
                const isFreeNow = !isInactive && hasSlotsToday && !isCurrentlyBlocked && Boolean(p.isFreeNow);
                return (
                <div 
                  key={p.id} 
                  onClick={() => {
                    if (isInactive || isTransitioning) return;
                    setSelectedPro(p);
                    setSelectedTime(null);
                    handleStepChange(3);
                  }}
                  style={{ 
                    padding: '1.1rem 1rem', 
                    background: isInactive
                      ? 'rgba(239,68,68,0.03)'
                      : selectedPro?.id === p.id
                      ? 'rgba(245,158,11,0.1)'
                      : 'var(--surface)',
                    border: isInactive
                      ? '1px dashed rgba(239,68,68,0.35)'
                      : `1px solid ${selectedPro?.id === p.id ? 'var(--primary)' : isFreeNow ? 'rgba(16,185,129,0.4)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-md)',
                    cursor: isInactive ? 'not-allowed' : isTransitioning ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.85rem',
                    transition: 'all 0.2s',
                    opacity: isInactive ? 0.58 : isTransitioning ? 0.6 : 1,
                    pointerEvents: isTransitioning ? 'none' : 'auto'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', minWidth: 0 }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: isInactive ? '#52525b' : p.id === 'any' ? 'var(--surface-hover)' : 'var(--primary)', color: 'black', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.25rem', overflow: 'hidden', flexShrink: 0 }}>
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (p.id === 'any' ? '?' : (p.name || 'P').charAt(0).toUpperCase())}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <p style={{ fontWeight: 800, margin: 0 }}>{p.name || 'Profesional'}</p>
                        {p.isTitular && dbStaff.filter((x: any) => x.id !== 'any').length > 1 && (
                          <span
                            style={{
                              fontSize: '0.62rem',
                              fontWeight: 900,
                              padding: '0.1rem 0.45rem',
                              borderRadius: '999px',
                              background: 'rgba(245,158,11,0.16)',
                              border: '1px solid rgba(245,158,11,0.4)',
                              color: 'var(--primary)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.03em',
                            }}
                          >
                            ★ Titular
                          </span>
                        )}
                      </div>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, marginTop: '0.2rem' }}>{p.role}</p>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '0.22rem 0.6rem',
                      borderRadius: '999px',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      background: isInactive || isFullyBlockedToday || isClosedToday
                        ? 'rgba(239,68,68,0.16)'
                        : isFreeNow
                        ? 'rgba(16,185,129,0.18)'
                        : isNoMoreHoursToday
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(245,158,11,0.15)',
                      color: isInactive || isFullyBlockedToday || isClosedToday
                        ? '#f87171'
                        : isFreeNow
                        ? '#34d399'
                        : isNoMoreHoursToday
                        ? 'var(--text-muted)'
                        : 'var(--primary)'
                    }}
                  >
                    {isInactive
                      ? '⛔ No disponible'
                      : isFullyBlockedToday
                      ? '📅 No labora hoy'
                      : isClosedToday
                      ? 'Cerrado hoy'
                      : isNoMoreHoursToday
                      ? isCurrentlyBlocked
                        ? '🔒 Sin horario hoy'
                        : '🕒 Finalizó hoy'
                      : !hasSlotsToday
                      ? 'Lleno hoy'
                      : isCurrentlyBlocked
                      ? '🔒 Disponible más tarde'
                      : isFreeNow
                      ? '● Libre ahora'
                      : p.isAttendingNow
                      ? `● Atendiendo (${p.queueCountToday})`
                      : `${p.queueCountToday} en fila`}
                  </span>
                </div>
                );
              })}
             </div>
          )}

          {step === 3 && !isCatalogLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {/* Date Selector */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', margin: 0, textTransform: 'uppercase' }}>Selecciona el día</p>
                  <div style={{ position: 'relative' }}>
                    <input 
                      type="date" 
                      min={getTodayStr()} 
                      value={selectedDate}
                      onChange={(e) => { if (e.target.value) { setSelectedDate(e.target.value); setSelectedTime(null); } }}
                      style={{ opacity: 0, position: 'absolute', right: 0, top: 0, width: '100%', height: '100%', cursor: 'pointer', zIndex: 10 }}
                    />
                    <button className="btn btn-outline" style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Calendar size={14} /> Ver Todo el Año
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: '0.5rem' }}>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((offset) => {
                    const date = new Date();
                    date.setDate(date.getDate() + offset);
                    const y = date.getFullYear(); const m = String(date.getMonth() + 1).padStart(2, '0'); const dStr = String(date.getDate()).padStart(2, '0');
                    const dateStr = `${y}-${m}-${dStr}`;
                    const isSelected = selectedDate === dateStr;
                    
                    // CHECK IF DAY IS CLOSED IN SCHEDULE OR BLOCKED (FOR BUSINESS OR SELECTED PRO)
                    const dayNameRaw = date.toLocaleDateString('es-ES', { weekday: 'long' });
                    const scheduleDay = businessSchedule.find(s => normalizeDayKey(s.day) === normalizeDayKey(dayNameRaw));
                    const fullBlockObj = isDateFullyBlocked(lunchBreak, dateStr, selectedPro?.id);
                    const isDayBlocked = Boolean(fullBlockObj);
                    const isClosed = (scheduleDay && !scheduleDay.isOpen) || isDayBlocked;

                    return (
                      <button
                        key={dateStr}
                        onClick={() => { if (!isClosed) { setSelectedDate(dateStr); setSelectedTime(null); } }}
                        disabled={isClosed}
                        style={{
                          minWidth: '60px',
                          padding: '0.5rem',
                          borderRadius: 'var(--radius-md)',
                          background: isSelected ? 'var(--primary)' : isClosed ? 'rgba(239,68,68,0.05)' : 'var(--background)',
                          color: isSelected ? 'black' : isClosed ? '#ef4444' : 'var(--text)',
                          border: isSelected ? 'none' : `1px solid ${isClosed ? '#ef4444' : 'var(--border)'}`,
                          cursor: isClosed ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          transition: 'all 0.2s',
                          opacity: isClosed ? 0.6 : 1
                        }}
                      >
                        <span style={{ fontSize: '0.6rem', fontWeight: 800 }}>
                          {isDayBlocked
                            ? fullBlockObj?.staffId
                              ? 'NO DISP.'
                              : 'BLOQ.'
                            : isClosed
                            ? 'CERRADO'
                            : offset === 0
                            ? 'HOY'
                            : date.toLocaleDateString('es-ES', { weekday: 'short' }).toUpperCase()}
                        </span>
                        <span style={{ fontSize: '1rem', fontWeight: 800 }}>{date.getDate()}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Slots separated by Morning (AM) & Afternoon/Evening (PM) */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', gap: '0.5rem' }}>
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', margin: 0, textTransform: 'uppercase' }}>
                    Horarios disponibles
                  </p>
                  <span style={{
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    padding: '0.18rem 0.5rem',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-muted)',
                  }}>
                    {timeFormat === '12h' ? 'Formato 12h (AM / PM)' : 'Formato 24h'}
                  </span>
                </div>

                {(() => {
                  const fullDayBlock = isDateFullyBlocked(lunchBreak, selectedDate, selectedPro?.id);
                  if (fullDayBlock) {
                    const isProSpecific = Boolean(fullDayBlock.staffId);
                    const hasOtherActivePros = dbStaff.filter((p) => p.isActive !== false && p.id !== selectedPro?.id).length > 0;
                    return (
                      <div style={{
                        padding: '1.25rem',
                        background: 'rgba(239,68,68,0.07)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid rgba(239,68,68,0.3)',
                        textAlign: 'center',
                        fontSize: '0.82rem',
                        color: '#fca5a5',
                      }}>
                        <div style={{ fontWeight: 900, marginBottom: '0.25rem', color: '#f87171' }}>
                          {isProSpecific
                            ? `⛔ ${selectedPro?.name || 'Este profesional'} no labora este día`
                            : '⛔ Día bloqueado por el negocio'}
                        </div>
                        <div>
                          {fullDayBlock.reason
                            ? `Motivo: ${fullDayBlock.reason}. `
                            : isProSpecific
                            ? 'Tiene el día libre en esta fecha. '
                            : 'No se reciben citas este día. '}
                          {isProSpecific && hasOtherActivePros
                            ? 'Selecciona otra fecha arriba o vuelve atrás para elegir otro profesional.'
                            : 'Prueba seleccionando otra fecha arriba.'}
                        </div>
                      </div>
                    );
                  }
                  const partialBlocks = getBlockedSlotsForDate(lunchBreak, selectedDate, selectedPro?.id).filter((b) => !b.allDay && b.start && b.end);
                  const hasProPartial = partialBlocks.some((b) => Boolean(b.staffId));
                  return partialBlocks.length > 0 ? (
                    <div style={{
                      marginBottom: '0.7rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '10px',
                      background: 'rgba(245,158,11,0.08)',
                      border: '1px solid rgba(245,158,11,0.32)',
                      fontSize: '0.73rem',
                      color: '#fde68a',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.45rem',
                    }}>
                      <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--primary)' }} />
                      <span>
                        <strong>
                          {hasProPartial
                            ? `Horario restringido para ${selectedPro?.name || 'este profesional'}:`
                            : selectedDate === getTodayStr()
                            ? 'Horario restringido hoy:'
                            : 'Horario restringido en esta fecha:'}
                        </strong>{' '}
                        bloqueado{' '}
                        {partialBlocks
                          .map((b) => {
                            const desc =
                              b.start === '00:00' && b.end === '12:00'
                                ? `en la mañana (hasta ${formatSlotTime('12:00')})`
                                : b.start === '12:00' && b.end === '23:59'
                                ? `en la tarde (desde ${formatSlotTime('12:00')})`
                                : `de ${formatSlotTime(b.start)} a ${formatSlotTime(b.end)}`;
                            return `${desc}${b.reason ? ` (${b.reason})` : ''}`;
                          })
                          .join(' · ')}
                      </span>
                    </div>
                  ) : null;
                })()}

                {isDateFullyBlocked(lunchBreak, selectedDate, selectedPro?.id) ? null : timeSlots.length === 0 && currentDayCutoff ? (
                  <div className="animate-scale-in" style={{ 
                    padding: '1.5rem', 
                    background: 'rgba(239,68,68,0.05)', 
                    borderRadius: 'var(--radius-md)', 
                    border: '1px solid rgba(239,68,68,0.2)',
                    textAlign: 'center'
                  }}>
                    <div style={{ color: '#ef4444', marginBottom: '0.75rem' }}>
                      <Clock size={32} style={{ margin: '0 auto' }} />
                    </div>
                    <p style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text)', marginBottom: '0.4rem' }}>
                      ¡Límite de Agenda Alcanzado!
                    </p>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                      Lo sentimos, el horario máximo para agendar hoy finalizó a las <span style={{ fontWeight: 800, color: 'var(--text)' }}>{formatSlotTime(currentDayCutoff)}</span>. 
                      <br /><br />
                      Te invitamos a seleccionar el <strong style={{ color: 'var(--primary)' }}>día de mañana</strong> para ver nuevos turnos disponibles.
                    </p>
                  </div>
                ) : timeSlots.length === 0 ? (
                  <div style={{
                    padding: '1.25rem',
                    background: 'rgba(255,255,255,0.03)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    textAlign: 'center',
                    fontSize: '0.82rem',
                    color: 'var(--text-muted)'
                  }}>
                    No hay horarios disponibles para este día. Prueba seleccionando otra fecha arriba.
                  </div>
                ) : (() => {
                  const morningSlots = timeSlots.filter((t: string) => Number(t.split(':')[0]) < 12);
                  const afternoonSlots = timeSlots.filter((t: string) => Number(t.split(':')[0]) >= 12);
                  const allTodaySlotsPassed =
                    selectedDate === getTodayStr() &&
                    timeSlots.length > 0 &&
                    timeSlots.every((t: string) => {
                      const [h, m] = t.split(':').map(Number);
                      const now = new Date();
                      const slotDt = new Date();
                      slotDt.setHours(h, m, 0, 0);
                      return slotDt < now;
                    });

                  const renderSlotButton = (t: string, period: 'AM' | 'PM') => {
                    const [slotH, slotM] = t.split(':').map(Number);
                    const slotStartMin = slotH * 60 + slotM;
                    const slotEndMin = slotStartMin + (selectedService?.duration || 30);

                    const overlappingApps = dayAppointments.filter(apt => {
                      const aptDate = new Date(apt.date_time);
                      const aptStartMin = aptDate.getHours() * 60 + aptDate.getMinutes();
                      const aptDuration = apt.services?.duration_minutes || 30;
                      const aptEndMin = aptStartMin + aptDuration;

                      const proMatch = selectedPro?.id ? apt.staff_id === selectedPro.id : true;
                      if (!proMatch) return false;

                      return aptStartMin < slotEndMin && aptEndMin > slotStartMin;
                    });

                    const currentCount = overlappingApps.length;
                    const baseCapacity = selectedService?.capacity || 1;
                    const activeProsCount = Math.max(1, dbStaff.filter(p => p.id !== 'any' && p.isActive !== false).length);
                    const maxCapacity = selectedPro?.id === 'any' ? baseCapacity * activeProsCount : baseCapacity;
                    const isFull = currentCount >= maxCapacity;

                    const isPast = selectedDate === getTodayStr() && (() => {
                      const now = new Date();
                      const slotTime = new Date();
                      slotTime.setHours(slotH, slotM, 0, 0);
                      return slotTime < now;
                    })();

                    const isDisabled = isFull || isPast;

                    let stationFull = false;
                    const svcStationId = selectedService?.station_id;
                    if (svcStationId && stationsMap[svcStationId] !== undefined) {
                      const stationCap = stationsMap[svcStationId];
                      const stationOverlaps = dayAppointments.filter(apt => {
                        if (apt.station_id !== svcStationId) return false;
                        const aptDate = new Date(apt.date_time);
                        const aptStartMin = aptDate.getHours() * 60 + aptDate.getMinutes();
                        const aptDuration = apt.services?.duration_minutes || 30;
                        const aptEndMin = aptStartMin + aptDuration;
                        return aptStartMin < slotEndMin && aptEndMin > slotStartMin;
                      });
                      stationFull = stationOverlaps.length >= stationCap;
                    }

                    const finalDisabled = isDisabled || stationFull;
                    const isSelected = selectedTime === t;
                    const isMorning = period === 'AM';
                    const mainDigits = timeFormat === '12h'
                      ? `${slotH % 12 === 0 ? 12 : slotH % 12}:${String(slotM).padStart(2, '0')}`
                      : t;

                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => { if (!finalDisabled && !isTransitioning) { setSelectedTime(t); handleStepChange(4); } }}
                        disabled={finalDisabled}
                        style={{
                          padding: '0.55rem 0.35rem',
                          background: isSelected
                            ? 'var(--primary)'
                            : finalDisabled
                            ? 'rgba(255,255,255,0.03)'
                            : isMorning
                            ? 'rgba(251,191,36,0.09)'
                            : 'rgba(99,102,241,0.11)',
                          color: isSelected
                            ? 'var(--background-alt)'
                            : finalDisabled
                            ? 'var(--text-muted)'
                            : 'var(--text)',
                          border: isSelected
                            ? '1.5px solid var(--primary)'
                            : finalDisabled
                            ? '1px solid rgba(255,255,255,0.08)'
                            : isMorning
                            ? '1px solid rgba(251,191,36,0.34)'
                            : '1px solid rgba(129,140,248,0.36)',
                          borderRadius: '10px',
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          cursor: finalDisabled ? 'not-allowed' : 'pointer',
                          opacity: finalDisabled ? 0.42 : 1,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.15rem',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: '0.24rem', lineHeight: 1.1 }}>
                          <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>{mainDigits}</span>
                          <span style={{
                            fontSize: '0.62rem',
                            fontWeight: 900,
                            letterSpacing: '0.03em',
                            padding: '0.08rem 0.28rem',
                            borderRadius: '5px',
                            background: isSelected
                              ? 'rgba(0,0,0,0.22)'
                              : finalDisabled
                              ? 'rgba(255,255,255,0.06)'
                              : isMorning
                              ? 'rgba(251,191,36,0.22)'
                              : 'rgba(129,140,248,0.24)',
                            color: isSelected
                              ? 'var(--background-alt)'
                              : finalDisabled
                              ? 'var(--text-muted)'
                              : isMorning
                              ? '#fbbf24'
                              : '#a5b4fc',
                          }}>
                            {period}
                          </span>
                        </span>
                        {maxCapacity > 1 && (
                          <div style={{ fontSize: '0.6rem', opacity: 0.85, fontWeight: 600 }}>
                            {isFull || stationFull ? 'Lleno' : `${maxCapacity - currentCount} cupos`}
                          </div>
                        )}
                      </button>
                    );
                  };

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                      {allTodaySlotsPassed && (
                        <div style={{
                          padding: '0.75rem 0.9rem',
                          borderRadius: '12px',
                          background: 'rgba(245,158,11,0.09)',
                          border: '1px solid rgba(245,158,11,0.35)',
                          color: '#fde68a',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          lineHeight: 1.4,
                        }}>
                          <Clock size={16} color="var(--primary)" style={{ flexShrink: 0 }} />
                          <span>
                            Ya no quedan horarios disponibles para hoy{selectedPro?.name ? ` con ${selectedPro.name}` : ''}. Selecciona <strong>mañana</strong> u otra fecha arriba para agendar.
                          </span>
                        </div>
                      )}
                      {morningSlots.length > 0 && (
                        <div style={{
                          padding: '0.8rem',
                          borderRadius: '14px',
                          background: 'linear-gradient(135deg, rgba(251,191,36,0.08) 0%, rgba(245,158,11,0.03) 100%)',
                          border: '1px solid rgba(251,191,36,0.28)',
                        }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '0.65rem',
                            gap: '0.5rem',
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span style={{ fontSize: '1rem', lineHeight: 1 }}>☀️</span>
                              <span style={{ fontSize: '0.82rem', fontWeight: 900, color: '#fde68a', letterSpacing: '0.02em' }}>
                                Mañana
                              </span>
                            </div>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 900,
                              padding: '0.16rem 0.55rem',
                              borderRadius: '999px',
                              background: 'rgba(251,191,36,0.2)',
                              color: '#fbbf24',
                              border: '1px solid rgba(251,191,36,0.45)',
                              letterSpacing: '0.06em',
                            }}>
                              AM
                            </span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.45rem' }}>
                            {morningSlots.map((t: string) => renderSlotButton(t, 'AM'))}
                          </div>
                        </div>
                      )}

                      {afternoonSlots.length > 0 && (
                        <div style={{
                          padding: '0.8rem',
                          borderRadius: '14px',
                          background: 'linear-gradient(135deg, rgba(99,102,241,0.11) 0%, rgba(139,92,246,0.04) 100%)',
                          border: '1px solid rgba(129,140,248,0.32)',
                        }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '0.65rem',
                            gap: '0.5rem',
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span style={{ fontSize: '1rem', lineHeight: 1 }}>🌆</span>
                              <span style={{ fontSize: '0.82rem', fontWeight: 900, color: '#c7d2fe', letterSpacing: '0.02em' }}>
                                Tarde / Noche
                              </span>
                            </div>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 900,
                              padding: '0.16rem 0.55rem',
                              borderRadius: '999px',
                              background: 'rgba(99,102,241,0.24)',
                              color: '#a5b4fc',
                              border: '1px solid rgba(129,140,248,0.48)',
                              letterSpacing: '0.06em',
                            }}>
                              PM
                            </span>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.45rem' }}>
                            {afternoonSlots.map((t: string) => renderSlotButton(t, 'PM'))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {step === 4 && selectedService && selectedPro && selectedTime && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', margin: '0 0 0.25rem', lineHeight: 1.45 }}>
                Tu cita elegida es a las <strong style={{ color: 'var(--text)' }}>{formatSlotTime(selectedTime)}</strong>. ¿Qué prefieres si el profesional termina antes?
              </p>

              {/* Option 1: Flexible / Adjust if slot frees up */}
              <button
                type="button"
                onClick={() => {
                  if (!isTransitioning) {
                    setTimePreference('flexible');
                    handleStepChange(5);
                  }
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '1.15rem 1.1rem',
                  borderRadius: '16px',
                  background: timePreference === 'flexible' ? 'rgba(16,185,129,0.1)' : 'var(--background)',
                  border: timePreference === 'flexible' ? '1.5px solid #10b981' : '1px solid var(--border)',
                  cursor: isTransitioning ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                <div
                  style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: '14px',
                    background: 'rgba(16,185,129,0.16)',
                    color: '#34d399',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Zap size={22} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                    <span style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text)' }}>
                      Ajustar si se libera espacio
                    </span>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 900,
                        textTransform: 'uppercase',
                        padding: '0.14rem 0.45rem',
                        borderRadius: '999px',
                        background: 'rgba(16,185,129,0.2)',
                        color: '#34d399'
                      }}
                    >
                      Más rápido
                    </span>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                    Si queda un hueco antes, tu reloj se ajusta solo y te avisamos para pasar más temprano.
                  </p>
                </div>
                <ChevronRight size={18} color="#34d399" style={{ flexShrink: 0 }} />
              </button>

              {/* Option 2: Exact Time */}
              <button
                type="button"
                onClick={() => {
                  if (!isTransitioning) {
                    setTimePreference('exact');
                    handleStepChange(5);
                  }
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '1.15rem 1.1rem',
                  borderRadius: '16px',
                  background: timePreference === 'exact' ? 'rgba(245,158,11,0.1)' : 'var(--background)',
                  border: timePreference === 'exact' ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                  cursor: isTransitioning ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.95rem',
                  transition: 'all 0.2s'
                }}
              >
                <div
                  style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: '14px',
                    background: 'rgba(245,158,11,0.14)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Clock size={22} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                    <span style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text)' }}>
                      Hora Exacta
                    </span>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        padding: '0.14rem 0.45rem',
                        borderRadius: '999px',
                        background: 'rgba(255,255,255,0.08)',
                        color: 'var(--text-muted)'
                      }}
                    >
                      Horario fijo
                    </span>
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                    Mantener mi turno fijo a las {formatSlotTime(selectedTime)} aunque el profesional termine antes.
                  </p>
                </div>
                <ChevronRight size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
              </button>
            </div>
          )}

          {step === 5 && selectedService && selectedPro && selectedTime && (
            <div style={{ textAlign: 'center' }} className="animate-fade-in">
              <div style={{ 
                width: '64px', 
                height: '64px', 
                borderRadius: 'var(--radius-full)', 
                background: 'rgba(16,185,129,0.1)', 
                color: 'var(--success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.5rem'
              }}>
                <Clock size={32} />
              </div>
              <h4 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '0.5rem' }}>Resumen de la Cita</h4>
              <div style={{ padding: '1rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', marginBottom: '1.5rem', textAlign: 'left' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Servicio</span>
                  <span style={{ fontWeight: 600 }}>{selectedService.name}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Precio</span>
                  <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{formatServicePrice(selectedService.price, selectedService.priceMax)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Profesional</span>
                  <span style={{ fontWeight: 600 }}>{selectedPro.name}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Fecha</span>
                  <span style={{ fontWeight: 600 }}>{(() => {
                    const [y, m, d] = selectedDate.split('-').map(Number);
                    return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
                  })()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Hora</span>
                  <span style={{ fontWeight: 600 }}>{formatSlotTime(selectedTime)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Modalidad</span>
                  <button
                    type="button"
                    onClick={() => setTimePreference(prev => (prev === 'flexible' ? 'exact' : 'flexible'))}
                    style={{
                      background: timePreference === 'flexible' ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.12)',
                      border: `1px solid ${timePreference === 'flexible' ? 'rgba(16,185,129,0.45)' : 'rgba(245,158,11,0.4)'}`,
                      color: timePreference === 'flexible' ? '#34d399' : 'var(--primary)',
                      padding: '0.24rem 0.6rem',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      cursor: 'pointer'
                    }}
                    title="Toca para cambiar entre Hora Exacta o Ajustar si hay espacio"
                  >
                    {timePreference === 'flexible' ? <Zap size={12} /> : <Clock size={12} />}
                    {timePreference === 'flexible' ? 'Ajustar si hay espacio' : 'Hora Exacta'}
                  </button>
                </div>
              </div>

              {/* Replicate turn across multiple days (only when enabled by business owner) */}
              {allowMultiBooking && (
              <div
                style={{
                  textAlign: 'left',
                  marginBottom: '1.25rem',
                  padding: '0.95rem',
                  borderRadius: 'var(--radius-md)',
                  background: extraDates.length > 0 ? 'rgba(245,158,11,0.07)' : 'rgba(255,255,255,0.025)',
                  border: extraDates.length > 0 ? '1px solid rgba(245,158,11,0.45)' : '1px solid var(--border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowRepeatPanel((v) => !v)}
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.6rem',
                    color: 'var(--text)',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '10px',
                        background: 'rgba(245,158,11,0.16)',
                        color: 'var(--primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Repeat size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 800 }}>
                        Replicar este turno en más días
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {validExtraDates.length > 0
                          ? `Se agendarán ${totalBookingsToCreate} citas a las ${formatSlotTime(selectedTime)}`
                          : 'Agenda el mismo horario varios días de una sola vez'}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 900,
                      padding: '0.24rem 0.6rem',
                      borderRadius: '999px',
                      background: extraDates.length > 0 ? 'var(--primary)' : 'rgba(255,255,255,0.08)',
                      color: extraDates.length > 0 ? '#000' : 'var(--text)',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {extraDates.length > 0 ? `+${extraDates.length} día${extraDates.length > 1 ? 's' : ''}` : showRepeatPanel ? 'Ocultar' : '+ Agregar'}
                  </span>
                </button>

                {showRepeatPanel && (
                  <div style={{ marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px dashed var(--border)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {/* Quick Presets */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <button
                        type="button"
                        onClick={() => addRepeatPreset('next_3_open')}
                        style={{
                          padding: '0.32rem 0.6rem',
                          borderRadius: '999px',
                          border: '1px solid rgba(245,158,11,0.4)',
                          background: 'rgba(245,158,11,0.1)',
                          color: 'var(--primary)',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        + 3 días seguidos
                      </button>
                      <button
                        type="button"
                        onClick={() => addRepeatPreset('rest_of_week')}
                        style={{
                          padding: '0.32rem 0.6rem',
                          borderRadius: '999px',
                          border: '1px solid rgba(245,158,11,0.4)',
                          background: 'rgba(245,158,11,0.1)',
                          color: 'var(--primary)',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        + Resto de semana
                      </button>
                      <button
                        type="button"
                        onClick={() => addRepeatPreset('weekly_3')}
                        style={{
                          padding: '0.32rem 0.6rem',
                          borderRadius: '999px',
                          border: '1px solid rgba(16,185,129,0.4)',
                          background: 'rgba(16,185,129,0.1)',
                          color: '#34d399',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        + Mismo día (3 semanas)
                      </button>
                      {extraDates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExtraDates([])}
                          style={{
                            padding: '0.32rem 0.6rem',
                            borderRadius: '999px',
                            border: '1px solid rgba(239,68,68,0.35)',
                            background: 'rgba(239,68,68,0.08)',
                            color: '#f87171',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Limpiar
                        </button>
                      )}
                    </div>

                    {/* Multi-day quick picker (next 21 days) */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                          Toca los días adicionales
                        </span>
                        <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', fontWeight: 800, color: 'var(--primary)', cursor: 'pointer' }}>
                          <Plus size={12} /> Otra fecha
                          <input
                            type="date"
                            min={getTodayStr()}
                            value=""
                            onChange={(e) => {
                              if (e.target.value && e.target.value !== selectedDate) {
                                toggleExtraDate(e.target.value);
                              }
                            }}
                            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                          />
                        </label>
                      </div>
                      <div style={{ display: 'flex', gap: '0.38rem', overflowX: 'auto', paddingBottom: '0.35rem', scrollbarWidth: 'none' }}>
                        {Array.from({ length: 21 }, (_, idx) => idx + 1).map((offset) => {
                          const [by, bm, bd] = selectedDate.split('-').map(Number);
                          const dt = new Date(by, bm - 1, bd + offset);
                          const ds = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
                          const open = isDateOpenInSchedule(ds);
                          const picked = extraDates.includes(ds);
                          return (
                            <button
                              key={ds}
                              type="button"
                              disabled={!open}
                              onClick={() => toggleExtraDate(ds)}
                              style={{
                                minWidth: '50px',
                                padding: '0.38rem 0.25rem',
                                borderRadius: '10px',
                                border: picked ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                                background: picked ? 'var(--primary)' : open ? 'var(--background)' : 'rgba(239,68,68,0.05)',
                                color: picked ? '#000' : open ? 'var(--text)' : '#ef4444',
                                opacity: open ? 1 : 0.45,
                                cursor: open ? 'pointer' : 'not-allowed',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <span style={{ fontSize: '0.56rem', fontWeight: 800, textTransform: 'uppercase' }}>
                                {dt.toLocaleDateString('es-ES', { weekday: 'short' })}
                              </span>
                              <span style={{ fontSize: '0.88rem', fontWeight: 900 }}>{dt.getDate()}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected extra dates with live availability status */}
                    {extraDates.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {extraDates.map((dStr) => {
                          const st = extraDatesStatus[dStr] || 'checking';
                          const [dy, dm, dd] = dStr.split('-').map(Number);
                          const label = new Date(dy, dm - 1, dd).toLocaleDateString('es-ES', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                          });
                          const isOk = st === 'available';
                          const statusLabel =
                            st === 'checking'
                              ? 'Verificando...'
                              : st === 'available'
                              ? `✓ Disponible (${formatSlotTime(selectedTime)})`
                              : st === 'busy'
                              ? '⚠ Ocupado a esa hora (no se agendará)'
                              : st === 'blocked'
                              ? '⛔ Bloqueado (no se agendará)'
                              : 'Cerrado (no se agendará)';
                          return (
                            <div
                              key={dStr}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.5rem',
                                padding: '0.45rem 0.65rem',
                                borderRadius: '9px',
                                background: isOk ? 'rgba(16,185,129,0.09)' : st === 'checking' ? 'rgba(255,255,255,0.04)' : 'rgba(239,68,68,0.09)',
                                border: `1px solid ${isOk ? 'rgba(16,185,129,0.35)' : st === 'checking' ? 'var(--border)' : 'rgba(239,68,68,0.35)'}`,
                                fontSize: '0.74rem',
                              }}
                            >
                              <div>
                                <span style={{ fontWeight: 800, textTransform: 'capitalize', color: 'var(--text)' }}>{label}</span>
                                <span style={{ marginLeft: '0.45rem', fontWeight: 700, color: isOk ? '#34d399' : st === 'checking' ? 'var(--text-muted)' : '#fca5a5', fontSize: '0.68rem' }}>
                                  {statusLabel}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleExtraDate(dStr)}
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.1rem' }}
                                title="Quitar día"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}
              <div style={{ textAlign: 'left', marginBottom: '1.5rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem', textTransform: 'uppercase' }}>TU NOMBRE</label>
                <input 
                  type="text" 
                  placeholder="Ej: Laura Pérez"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '1rem' }}
                />
              </div>

              {enableCustomForm && customFormConfig.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'left', marginBottom: '1.5rem' }}>
                  {fileUploadError && (
                    <div style={{ padding: '0.65rem 0.85rem', borderRadius: '10px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', fontSize: '0.78rem', fontWeight: 700 }}>
                      {fileUploadError}
                    </div>
                  )}
                  {customFormConfig.map((field) => {
                    if (field.type === 'file') {
                      const filesForField = uploadedFilesByField[field.id] || [];
                      const isUploadingThis = uploadingFieldId === field.id;
                      return (
                        <div key={field.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                            {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
                          </label>
                          <label
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.45rem',
                              padding: '1.1rem 0.9rem',
                              borderRadius: 'var(--radius-md)',
                              border: '1.5px dashed rgba(245,158,11,0.45)',
                              background: 'rgba(245,158,11,0.05)',
                              cursor: isUploadingThis ? 'wait' : 'pointer',
                              textAlign: 'center',
                            }}
                          >
                            <Upload size={22} color="var(--primary)" />
                            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text)' }}>
                              {isUploadingThis ? 'Subiendo archivo...' : 'Toca aquí para subir PDF, JPG, PNG o Word'}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              Máx. 15 MB por archivo • Puedes seleccionar varios archivos
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#34d399', fontWeight: 700, background: 'rgba(16,185,129,0.12)', padding: '0.18rem 0.55rem', borderRadius: '999px' }}>
                              🔒 Se borran automáticamente a las 24 horas
                            </div>
                            <input
                              type="file"
                              multiple
                              accept={ACCEPTED_ORDER_FILE_ACCEPT}
                              disabled={isUploadingThis}
                              onChange={(e) => {
                                handleUploadFieldFiles(field.id, e.target.files);
                                e.target.value = '';
                              }}
                              style={{ display: 'none' }}
                            />
                          </label>

                          {filesForField.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              {filesForField.map((att) => {
                                const badge = getFileBadgeInfo(att.name);
                                return (
                                  <div
                                    key={att.path}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '0.5rem',
                                      padding: '0.5rem 0.7rem',
                                      borderRadius: '10px',
                                      background: 'var(--background)',
                                      border: '1px solid var(--border)',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
                                      <span style={{ fontSize: '0.62rem', fontWeight: 900, padding: '0.18rem 0.4rem', borderRadius: '6px', background: badge.bg, color: badge.color, flexShrink: 0 }}>
                                        {badge.label}
                                      </span>
                                      <div style={{ minWidth: 0, flex: 1 }}>
                                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                          {att.name}
                                        </div>
                                        <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                                          {formatFileSize(att.size)} • Disponible 24h
                                        </div>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFieldFile(field.id, att.path)}
                                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.2rem' }}
                                      title="Quitar archivo"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (field.type === 'location') {
                      const loc = locationsByField[field.id];
                      const isLocating = locatingFieldId === field.id;
                      return (
                        <div key={field.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', textTransform: 'uppercase' }}>
                            {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
                          </label>

                          <div
                            style={{
                              padding: '0.85rem',
                              borderRadius: 'var(--radius-md)',
                              background: loc ? 'rgba(16,185,129,0.06)' : 'rgba(255,255,255,0.02)',
                              border: loc ? '1px solid rgba(16,185,129,0.4)' : '1px dashed rgba(255,255,255,0.18)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.6rem',
                            }}
                          >
                            <button
                              type="button"
                              disabled={isLocating}
                              onClick={() => handleCaptureFieldLocation(field.id, field.label)}
                              className="btn btn-primary"
                              style={{
                                width: '100%',
                                padding: '0.75rem',
                                fontSize: '0.84rem',
                                fontWeight: 900,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.45rem',
                              }}
                            >
                              <Navigation size={16} />
                              {isLocating
                                ? 'Obteniendo tu ubicación GPS...'
                                : loc
                                ? 'Actualizar mi ubicación GPS'
                                : 'Marcar mi ubicación actual (GPS)'}
                            </button>

                            {loc ? (
                              <>
                                <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid rgba(16,185,129,0.35)', height: '165px', background: '#09090b' }}>
                                  <iframe
                                    title="Mapa de ubicación"
                                    src={buildOpenStreetMapEmbedUrl(loc.lat, loc.lng)}
                                    style={{ width: '100%', height: '100%', border: 0 }}
                                    loading="lazy"
                                  />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: '#34d399', fontWeight: 700 }}>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                    <MapPin size={13} /> Ubicación marcada ({loc.lat.toFixed(5)}, {loc.lng.toFixed(5)})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLocationsByField((prev) => {
                                        const next = { ...prev };
                                        delete next[field.id];
                                        return next;
                                      });
                                    }}
                                    style={{ background: 'none', border: 'none', color: '#f87171', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    Quitar
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={loc.reference || ''}
                                  onChange={(e) =>
                                    setLocationsByField((prev) => ({
                                      ...prev,
                                      [field.id]: { ...prev[field.id], reference: e.target.value },
                                    }))
                                  }
                                  placeholder="Referencia adicional (Ej: Casa azul, portón negro, apto 2B...)"
                                  style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '9px', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.84rem' }}
                                />
                              </>
                            ) : (
                              <input
                                type="url"
                                value={locationPasteDrafts[field.id] || ''}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setLocationPasteDrafts((prev) => ({ ...prev, [field.id]: raw }));
                                  const coords = parseCoordsFromMapUrl(raw);
                                  if (coords) {
                                    setLocationsByField((prev) => ({
                                      ...prev,
                                      [field.id]: {
                                        fieldId: field.id,
                                        label: field.label,
                                        lat: Number(coords.lat.toFixed(6)),
                                        lng: Number(coords.lng.toFixed(6)),
                                        reference: '',
                                      },
                                    }));
                                  }
                                }}
                                placeholder="O pega un enlace de Google Maps (https://maps.google.com/...)"
                                style={{ width: '100%', padding: '0.62rem 0.8rem', borderRadius: '9px', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.78rem' }}
                              />
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={field.id}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                          {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
                        </label>
                        {field.type === 'textarea' ? (
                          <textarea 
                            value={formResponses[field.id] || ''}
                            onChange={(e) => setFormResponses({...formResponses, [field.id]: e.target.value})}
                            placeholder="Describe los detalles (también podrás aclararlo por chat)..."
                            style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.95rem', minHeight: '85px', resize: 'vertical' }}
                          />
                        ) : (
                          <input 
                            type={field.type === 'number' ? 'number' : 'text'}
                            value={formResponses[field.id] || ''}
                            onChange={(e) => setFormResponses({...formResponses, [field.id]: e.target.value})}
                            placeholder={field.type === 'number' ? '0' : 'Escribe aquí...'}
                            style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.95rem' }}
                          />
                        )}
                      </div>
                    );
                  })}
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(255,255,255,0.03)', padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <MessageCircle size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
                    <span>Tus detalles y archivos se enviarán al <strong>chat directo del negocio</strong> por si necesitan confirmar algo contigo.</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div style={{ textAlign: 'center' }} className="animate-bounce-in">
              <div style={{ 
                width: '80px', 
                height: '80px', 
                borderRadius: 'var(--radius-full)', 
                background: 'var(--success)', 
                color: 'black',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.5rem',
                boxShadow: '0 0 20px rgba(16,185,129,0.4)'
              }}>
                <CheckCircle2 size={40} />
              </div>
              <h4 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '0.5rem' }}>
                {confirmedDates.length > 1 ? `¡${confirmedDates.length} Turnos Confirmados!` : '¡Turno Confirmado!'}
              </h4>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                {confirmedDates.length > 1
                  ? 'Todas tus citas replicadas fueron registradas exitosamente.'
                  : 'Tu cita ha sido registrada exitosamente.'}
              </p>
              
              <div style={{ padding: '1.5rem', background: 'var(--background)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--success)', display: 'inline-block', width: '100%' }}>
                {confirmedDates.length > 1 ? (
                  <>
                    <p style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
                      {confirmedDates.length} Citas Programadas · {formatSlotTime(selectedTime)}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', justifyContent: 'center' }}>
                      {confirmedDates.map((dStr) => {
                        const [y, m, d] = dStr.split('-').map(Number);
                        const lbl = new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
                        return (
                          <span
                            key={dStr}
                            style={{
                              padding: '0.32rem 0.65rem',
                              borderRadius: '999px',
                              background: 'rgba(16,185,129,0.14)',
                              border: '1px solid rgba(16,185,129,0.4)',
                              color: '#34d399',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              textTransform: 'capitalize',
                            }}
                          >
                            ✓ {lbl}
                          </span>
                        );
                      })}
                    </div>
                  </>
                ) : selectedDate === getTodayStr() ? (
                  <>
                    <p style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Tu Posición en Cola</p>
                    <p style={{ fontSize: '3rem', fontWeight: 900, color: 'var(--text)', margin: 0 }}>#{queueInfo.nextTurn}</p>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>Tiempo estimado: <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{queueInfo.wait} min</span></p>
                  </>
                ) : (
                  <>
                    <p style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Cita Programada para</p>
                    <p style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--text)', margin: 0 }}>
                      {(() => {
                        const [y, m, d] = selectedDate.split('-').map(Number);
                        return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).toUpperCase();
                      })()}
                    </p>
                    <p style={{ fontSize: '1.25rem', color: 'var(--primary)', fontWeight: 800, marginTop: '0.25rem', marginBottom: 0 }}>{formatSlotTime(selectedTime)}</p>
                  </>
                )}
              </div>

              {/* Add to Calendar Options */}
              <div style={{ marginTop: '1rem', padding: '0.85rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', textAlign: 'left' }}>
                <p style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.5px' }}>
                  📅 Guardar en tu Calendario
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <a 
                    href={createGoogleCalendarUrl()} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="btn btn-outline"
                    style={{ padding: '0.6rem 0.5rem', fontSize: '0.75rem', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', borderColor: 'var(--border)' }}
                  >
                    <span>🗓️</span> Google Calendar
                  </a>
                  <button 
                    type="button"
                    onClick={downloadIcsFile}
                    className="btn btn-outline"
                    style={{ padding: '0.6rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', borderColor: 'var(--border)' }}
                  >
                    <span>🍏</span> Apple / Outlook
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 5 && selectedTime && requireConfirmation && (
            <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(245,158,11,0.1)', borderRadius: 'var(--radius-md)', border: '1px solid var(--primary)', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 800, color: 'var(--primary)' }}>⚠️ Este negocio requiere confirmación de cita.</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>Tu cita pasará a un estado de revisión. Te notificaremos una vez que sea aprobada.</p>
            </div>
          )}
        </div>

        <div style={{ padding: '1.5rem', borderTop: '1px solid var(--border)' }}>
          {step === 5 && selectedTime ? (
            <button 
              className="btn btn-primary" 
              style={{ width: '100%', padding: '1rem', opacity: isLoading ? 0.7 : 1 }}
              onClick={handleConfirm}
              disabled={isLoading}
            >
              {isLoading
                ? 'Confirmando...'
                : totalBookingsToCreate > 1
                ? `Confirmar ${totalBookingsToCreate} Reservaciones`
                : 'Confirmar Reservación'}
            </button>
          ) : step === 3 && selectedTime ? (
             <button 
              className="btn btn-primary" 
              style={{ width: '100%', padding: '1rem', opacity: isTransitioning ? 0.5 : 1, pointerEvents: isTransitioning ? 'none' : 'auto' }}
              onClick={() => { if (!isTransitioning) handleStepChange(4); }}
              disabled={isTransitioning}
            >
              Continuar
            </button>
          ) : step === 6 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <button
                type="button"
                disabled={subscribingPush || pushSubscribed}
                onClick={async () => {
                  setSubscribingPush(true);
                  const res = await subscribeDeviceToPush({
                    tenantId,
                    sessionId,
                    clientName: clientName.trim() || undefined,
                  });
                  setSubscribingPush(false);
                  if (res.ok) setPushSubscribed(true);
                  alert(res.message);
                }}
                className="btn btn-outline"
                style={{
                  width: '100%',
                  padding: '0.82rem',
                  fontWeight: 800,
                  borderColor: pushSubscribed ? '#10b981' : 'rgba(245,158,11,0.5)',
                  color: pushSubscribed ? '#34d399' : 'var(--primary)',
                  background: pushSubscribed ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                }}
              >
                <Bell size={17} />
                {pushSubscribed
                  ? '✓ Recordatorios automáticos activados'
                  : subscribingPush
                  ? 'Activando...'
                  : 'Activar recordatorio en este celular'}
              </button>
              {onOpenChat && orderChatStarted && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '0.9rem', fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
                  onClick={() => {
                    onSuccess();
                    onOpenChat();
                  }}
                >
                  <MessageCircle size={18} /> Abrir Chat del Pedido (Aclarar / Enviar archivos)
                </button>
              )}
              <button 
                className="btn btn-success" 
                style={{ width: '100%', padding: '1rem', fontWeight: 800 }}
                onClick={onSuccess}
              >
                {selectedDate === getTodayStr() ? 'Ver mi Turno en Vivo' : 'Ir a mis Reservas'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
