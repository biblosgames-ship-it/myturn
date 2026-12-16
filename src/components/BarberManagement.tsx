import React, { useState, useEffect, useCallback } from 'react';
import { 
  Scissors, Clock, Plus, Trash2, Save, Calendar, Coffee, Moon, Sun, CheckCircle2, 
  Stethoscope, Palette, Brush, User, Users, Heart, Activity, Car, Smartphone, Zap, Star, 
  Smile, Wind, Droplets, Briefcase, ShoppingBag, Bold, Italic, Underline, Type, 
  Image as ImageIcon, Eye, X, Minus, Sparkles, Cross, Wrench, Shield, Calculator, Building, 
  Book, GraduationCap, PenTool, Home, Hammer, Key, Music, Mic, Ticket, MonitorPlay, Dumbbell, Flame, Timer, Camera,
  Megaphone, Lock, ExternalLink, MapPin, Navigation, Landmark, Copy, Check, MessageCircle, Share2, Repeat
} from 'lucide-react';

import { supabase } from '../lib/supabase';
import { isGlobalAdminEmail } from '../lib/adminConfig';
import { compressImage, formatBytes } from '../lib/imageCompression';
import { BUSINESS_NICHE_PRESETS, getPresetById, resolveNichePresetFromTenant } from '../lib/businessPresets';
import { parseCoordsFromMapUrl, buildGoogleMapsUrl } from '../lib/geoUtils';
import { formatMoneyValue, formatServicePrice, mergeFavoritePrices, normalizeFavoritePrices, setLocalFavoritePrices } from '../lib/priceUtils';
import { findTitularStaffId, sortStaffTitularFirst } from '../lib/staffOrderUtils';
import {
  BlockedTimeSlot,
  TimeFormat,
  WEEKDAY_NAMES_ES,
  WEEKDAY_ORDER_MON_FIRST,
  WEEKDAY_SHORT_ES,
  formatTimeDisplay,
  getDayOfWeekFromDateStr,
  resolveAllowMultiBooking,
  resolveBlockedSlots,
  resolveTimeFormat,
  splitHoursRange,
} from '../lib/scheduleUtils';
import { TimeInputPicker } from './TimeInputPicker';
import {
  ACCOUNT_TYPE_OPTIONS,
  BankAccount,
  POPULAR_BANK_PRESETS,
  copyOrShareText,
  formatBankAccountMessage,
  openWhatsAppWithText,
  resolveBankAccounts,
  saveBankAccountsForTenant,
  setLocalBankAccounts,
} from '../lib/bankAccountsUtils';

const ALL_WEEK_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;
const WEEKDAYS_ONLY: string[] = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
const DAY_SHORT_LABELS: Record<string, string> = {
  Lunes: 'Lun',
  Martes: 'Mar',
  Miércoles: 'Mié',
  Jueves: 'Jue',
  Viernes: 'Vie',
  Sábado: 'Sáb',
  Domingo: 'Dom',
};
const normalizeDayKey = (d: string) =>
  (d || '').toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const resolveNicheIdFromTenant = (category?: string | null, industry?: string | null): string => {
  return resolveNichePresetFromTenant(category, industry).id;
};

export interface CustomPromotion {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  link?: string;
  image_url?: string;
  is_active: boolean;
}

const availableIcons = [
  // Belleza
  { name: 'Scissors', Icon: Scissors }, { name: 'Sparkles', Icon: Sparkles }, { name: 'Smile', Icon: Smile }, { name: 'Palette', Icon: Palette }, { name: 'Brush', Icon: Brush },
  // Salud/Bienestar
  { name: 'Stethoscope', Icon: Stethoscope }, { name: 'Heart', Icon: Heart }, { name: 'Activity', Icon: Activity }, { name: 'Cross', Icon: Cross },
  // Vehículos
  { name: 'Car', Icon: Car }, { name: 'Wrench', Icon: Wrench }, { name: 'Shield', Icon: Shield },
  // Servicios Profesionales
  { name: 'Briefcase', Icon: Briefcase }, { name: 'Calculator', Icon: Calculator }, { name: 'Building', Icon: Building }, { name: 'User', Icon: User }, { name: 'Users', Icon: Users },
  // Educación
  { name: 'Book', Icon: Book }, { name: 'GraduationCap', Icon: GraduationCap }, { name: 'PenTool', Icon: PenTool },
  // Servicios del hogar
  { name: 'Home', Icon: Home }, { name: 'Hammer', Icon: Hammer }, { name: 'Key', Icon: Key }, { name: 'Wind', Icon: Wind }, { name: 'Droplets', Icon: Droplets },
  // Eventos y Otros
  { name: 'Music', Icon: Music }, { name: 'Mic', Icon: Mic }, { name: 'Ticket', Icon: Ticket }, { name: 'MonitorPlay', Icon: MonitorPlay }, { name: 'Coffee', Icon: Coffee },
  // Tecnología y Fitness
  { name: 'Smartphone', Icon: Smartphone }, { name: 'Zap', Icon: Zap }, { name: 'Star', Icon: Star }, { name: 'Dumbbell', Icon: Dumbbell }, { name: 'Flame', Icon: Flame }, { name: 'Timer', Icon: Timer }, { name: 'ShoppingBag', Icon: ShoppingBag }
];

interface Service {
  id?: string;
  name: string;
  price: number;
  priceMax?: number | null;
  favoritePrices?: number[];
  duration: number;
  icon: string;
  capacity: number;
  station_id?: string | null;
}

interface CustomField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'textarea' | 'file' | 'location';
  required: boolean;
}

interface DaySchedule {
  day: string;
  isOpen: boolean;
  hours: string;
  booking_end_time?: string;
}





export const BarberManagement: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const [activeTab, setActiveTab] = useState<'services' | 'schedule' | 'banks' | 'brand' | 'reviews' | 'form' | 'promotions'>('brand');
  const [favPriceDrafts, setFavPriceDrafts] = useState<Record<string, string>>({});
  const [currentTenantId, setCurrentTenantId] = useState<string | null>(tenantId);
  const [tenantPlan, setTenantPlan] = useState<string>('Free');
  const [customPromotions, setCustomPromotions] = useState<CustomPromotion[]>([]);
  const [showGlobalAds, setShowGlobalAds] = useState(true);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);
  const [newBankAccount, setNewBankAccount] = useState({
    bankName: 'Banreservas',
    accountType: 'Cuenta de Ahorros',
    accountNumber: '',
    holderName: '',
    idDocument: '',
    notes: '',
  });





  const [weeksSchedule, setWeeksSchedule] = useState<DaySchedule[]>([
    { day: 'Lunes', isOpen: true, hours: '09:00 - 18:00' },
    { day: 'Martes', isOpen: true, hours: '09:00 - 18:00' },
    { day: 'Miércoles', isOpen: true, hours: '09:00 - 18:00' },
    { day: 'Jueves', isOpen: true, hours: '09:00 - 18:00' },
    { day: 'Viernes', isOpen: true, hours: '09:00 - 18:00' },
    { day: 'Sábado', isOpen: false, hours: '09:00 - 14:00' },
    { day: 'Domingo', isOpen: false, hours: '09:00 - 14:00' },
  ]);
  const [lunchBreak, setLunchBreak] = useState<{ start: string; end: string; enabled: boolean; days: string[]; timeFormat: TimeFormat; blockedSlots: BlockedTimeSlot[]; allowMultiBooking: boolean }>({
    start: '13:00',
    end: '14:00',
    enabled: true,
    days: [...WEEKDAYS_ONLY],
    timeFormat: '12h',
    blockedSlots: [],
    allowMultiBooking: false,
  });
  const getTodayLocalDateStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [blockDraft, setBlockDraft] = useState<{
    date: string;
    repeatWeekly: boolean;
    dayOfWeek: number;
    staffId: string;
    mode: 'range' | 'morning' | 'afternoon' | 'all_day';
    start: string;
    end: string;
    reason: string;
  }>({
    date: getTodayLocalDateStr(),
    repeatWeekly: false,
    dayOfWeek: new Date().getDay(),
    staffId: '',
    mode: 'all_day',
    start: '12:00',
    end: '18:00',
    reason: '',
  });
  const [serviceStaff, setServiceStaff] = useState<{
    id: string;
    name: string;
    role: string;
    imageUrl?: string;
    isActive: boolean;
    isTitular?: boolean;
  }[]>([]);
  const [isSavingBlock, setIsSavingBlock] = useState(false);
  const [brand, setBrand] = useState({
    name: '',
    professionalName: '',
    professionalTitle: '',
    logo: '',
    coverUrl: '',
    color: '#f59e0b',
    slogan: '',
    showReviews: true,
    bookingMode: 'online' as 'online' | 'manual' | 'hybrid',
    closingTime: '20:00',
    address: '',
    mapUrl: '',
    latitude: null as number | null,
    longitude: null as number | null,
    ratingValue: 5.0,
    reviewsCount: 1,
    category: 'barberia',
    requireConfirmation: false,
    enableCustomForm: false,
    customFormConfig: [] as CustomField[]
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [brandCompressionNotice, setBrandCompressionNotice] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverCompressionNotice, setCoverCompressionNotice] = useState<string | null>(null);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [staffImageFile, setStaffImageFile] = useState<File | null>(null);
  const [mainStaffId, setMainStaffId] = useState<string | null>(null);
  const [staffImageUrl, setStaffImageUrl] = useState<string>('');

  const [services, setServices] = useState<Service[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [showSaved, setShowSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [reviews, setReviews] = useState<any[]>([]);
  const [showAddReview, setShowAddReview] = useState(false);
  const [newReview, setNewReview] = useState({ client_name: '', rating: 5, comment: '' });
  const [activeIconPicker, setActiveIconPicker] = useState<number | null>(null);
  const [isUploadingIcon, setIsUploadingIcon] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 480 : false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setIsMobile(window.innerWidth < 480);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleCustomIconUpload = async (e: React.ChangeEvent<HTMLInputElement>, idx: number) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Check file size (max 500KB)
    if (file.size > 500 * 1024) {
      alert("La imagen es demasiado grande. Por favor, selecciona una de menos de 500KB.");
      return;
    }
    
    setIsUploadingIcon(idx);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${tenantId}_service_${Date.now()}.${fileExt}`;
      
      const { data, error } = await supabase.storage.from('logos').upload(fileName, file);
      
      if (error) throw error;
      
      const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(fileName);
      updateService(idx, 'icon', publicUrl);
      setActiveIconPicker(null);
    } catch (err) {
      console.error("Error subiendo icono personalizado:", err);
      alert("No se pudo subir la imagen. Intenta de nuevo.");
    } finally {
      setIsUploadingIcon(null);
    }
  };

  const loadCatalog = useCallback(async () => {
    // 1. Load Business Branding & Schedule
    if (tenantId) {
      setCurrentTenantId(tenantId);
      const { data: tenant } = await supabase.from('tenants').select('*').eq('id', tenantId).single();

      if (tenant) {
        const parsedFromMap = parseCoordsFromMapUrl(tenant.map_url);
        setBrand({
          name: tenant.name || '',
          professionalName: tenant.professional_name || '',
          professionalTitle: tenant.professional_title || '',
          logo: tenant.logo || tenant.logo_url || '',
          coverUrl: tenant.cover_url || '',
          color: tenant.color || '#f59e0b',
          slogan: tenant.slogan || '',
          showReviews: tenant.show_reviews ?? true,
          bookingMode: (tenant.booking_mode as any) || 'online',
          closingTime: tenant.closing_time || '20:00',
          address: tenant.address || '',
          mapUrl: tenant.map_url || '',
          latitude: typeof tenant.latitude === 'number' ? tenant.latitude : (parsedFromMap?.lat ?? null),
          longitude: typeof tenant.longitude === 'number' ? tenant.longitude : (parsedFromMap?.lng ?? null),
          ratingValue: tenant.rating_value || 5.0,
          reviewsCount: tenant.reviews_count || 1,
          category: resolveNicheIdFromTenant(tenant.category, tenant.industry),
          requireConfirmation: tenant.require_confirmation ?? false,
          enableCustomForm: tenant.enable_custom_form ?? false,
          customFormConfig: tenant.custom_form_config || []
        });
        setTenantPlan(tenant.plan_id || 'Free');
        if (tenant.custom_promotions && Array.isArray(tenant.custom_promotions)) {
          setCustomPromotions(tenant.custom_promotions);
        }
        if (tenant.show_global_ads !== undefined) {
          setShowGlobalAds(tenant.show_global_ads);
        }
        if (tenant.schedule) setWeeksSchedule(tenant.schedule);
        if (tenant.lunch_break) {
          const lb = tenant.lunch_break as any;
          const loadedDays: string[] = Array.isArray(lb.days)
            ? lb.days
            : [...ALL_WEEK_DAYS];
          setLunchBreak({
            start: lb.start || '13:00',
            end: lb.end || '14:00',
            enabled: Boolean(lb.enabled ?? lb.isOpen),
            days: loadedDays,
            timeFormat: resolveTimeFormat(lb),
            blockedSlots: resolveBlockedSlots(lb),
            allowMultiBooking: resolveAllowMultiBooking(lb),
          });
        }
        setBankAccounts(resolveBankAccounts(tenantId, (tenant as any).bank_accounts));
        
        // Fetch Reviews (filtered by tenantId)
        const { data: revs } = await supabase.from('reviews').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false });
        if (revs) setReviews(revs);

        // Fetch Main Staff (Titular) for Professional Profile management
        const { data: stData } = await supabase
          .from('staff_members')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: true });
        if (stData && stData.length > 0) {
          const titularId = findTitularStaffId(stData as any[], tenant as any);
          const titularRow = stData.find((s: any) => s.id === titularId) || stData[0];
          setMainStaffId(titularRow.id);
          setStaffImageUrl(titularRow.image_url || '');
          setBrand(prev => ({ 
            ...prev, 
            professionalName: titularRow.name || '', 
            professionalTitle: titularRow.role || '' 
          }));
          const orderedPros = sortStaffTitularFirst(
            stData.filter((s: any) => s.access_role !== 'receptionist'),
            tenant as any
          ).map((s: any) => ({
            id: s.id,
            name: s.name || 'Profesional',
            role: s.role || 'Profesional',
            imageUrl: s.image_url || '',
            isActive: s.is_active !== false,
            isTitular: Boolean(s.isTitular),
          }));
          setServiceStaff(orderedPros);
        }
      }
    }

    // 2. Load Services from DB (STRICTLY FILTERED by tenantId)
    console.log('Cargando servicios para tenant:', tenantId);
    const { data: dbServices, error: resError } = await supabase
      .from('services')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: true });

    if (resError) {
      console.error('Error cargando servicios:', resError);
      setIsLoading(false);
      return;
    }

    if (dbServices) {
      console.log(`Servicios cargados: ${dbServices.length}`);
      setServices(dbServices.map(s => ({
        id: s.id,
        name: s.name,
        price: s.price,
        priceMax: s.price_max ?? null,
        favoritePrices: mergeFavoritePrices(s.id, s.favorite_prices),
        duration: s.duration_minutes,
        icon: s.icon || 'Scissors',
        capacity: s.capacity || 1,
        station_id: s.station_id || null
      })));
    } else {
      setServices([]);
    }
    setIsLoading(false);

    // 3. Load Work Stations for Enterprise
    const { data: wsData } = await supabase.from('work_stations').select('id, name, is_active').eq('tenant_id', tenantId);
    if (wsData) setStations(wsData.filter((ws: any) => ws.is_active));
  }, [tenantId]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);





  const addService = () => {
    // Generate a temporary UUID for the new service to avoid DB null constraint issues during upsert
    const newId = crypto.randomUUID();
    setServices([...services, { id: newId, name: 'Nuevo Servicio', price: 0, priceMax: null, favoritePrices: [], duration: 30, icon: 'Star', capacity: 1, station_id: null }]);
  };

  const removeService = (index: number) => {
    setServices(services.filter((_, i) => i !== index));
  };

  const updateService = (index: number, field: keyof Service, value: any) => {
    const newServices = [...services];
    newServices[index] = { ...newServices[index], [field]: value };
    setServices(newServices);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (!tenantId) throw new Error('No tenant found');
      const targetTenantId = tenantId;

      let finalLogoUrl = brand.logo && !brand.logo.startsWith('blob:') ? brand.logo : '';
      let finalCoverUrl = brand.coverUrl && !brand.coverUrl.startsWith('blob:') ? brand.coverUrl : '';

      const sanitizeExt = (name?: string, fallback = 'webp') => {
        const raw = (name || '').split('.').pop()?.toLowerCase() || fallback;
        return /^[a-z0-9]{2,5}$/.test(raw) ? raw : fallback;
      };

      // 1. Upload Logo if changed (read bytes into memory so mobile File handles never expire)
      if (logoFile) {
        const fileExt = sanitizeExt(logoFile.name, 'webp');
        const filePath = `${tenantId}.${fileExt}`;
        const logoBytes = new Blob([await logoFile.arrayBuffer()], { type: logoFile.type || 'image/webp' });

        const { error: uploadError } = await supabase.storage
          .from('logos')
          .upload(filePath, logoBytes, { upsert: true, contentType: logoFile.type || 'image/webp' });

        if (uploadError) {
          throw new Error(`No se pudo subir el logo (${uploadError.message}). Revisa tu conexión e intenta de nuevo.`);
        }

        const { data: { publicUrl } } = supabase.storage
          .from('logos')
          .getPublicUrl(filePath);
        
        finalLogoUrl = `${publicUrl}?t=${Date.now()}`;
      }

      // 1b. Upload Cover Photo if changed
      if (coverFile) {
        const coverExt = sanitizeExt(coverFile.name, 'webp');
        const coverPath = `${tenantId}_cover.${coverExt}`;
        const coverBytes = new Blob([await coverFile.arrayBuffer()], { type: coverFile.type || 'image/webp' });

        const { error: coverUploadError } = await supabase.storage
          .from('logos')
          .upload(coverPath, coverBytes, { upsert: true, contentType: coverFile.type || 'image/webp' });

        if (coverUploadError) {
          throw new Error(`No se pudo subir la foto de portada (${coverUploadError.message}). Revisa tu conexión e intenta de nuevo.`);
        }

        const { data: { publicUrl: coverPublicUrl } } = supabase.storage
          .from('logos')
          .getPublicUrl(coverPath);

        finalCoverUrl = `${coverPublicUrl}?t=${Date.now()}`;
      }

      const selectedPreset = getPresetById(brand.category);

      const parsedCoords = parseCoordsFromMapUrl(brand.mapUrl);
      const finalLat = brand.latitude ?? parsedCoords?.lat ?? null;
      const finalLng = brand.longitude ?? parsedCoords?.lng ?? null;

      // 2. Update Tenant Branding & Settings
      const basePayload: any = { 
        name: brand.name,
        professional_name: brand.professionalName,
        professional_title: brand.professionalTitle,
        slogan: brand.slogan,
        color: brand.color,
        show_reviews: brand.showReviews,
        booking_mode: brand.bookingMode,
        closing_time: brand.closingTime,
        address: brand.address,
        map_url: brand.mapUrl,
        latitude: finalLat,
        longitude: finalLng,
        rating_value: brand.ratingValue,
        reviews_count: brand.reviewsCount,
        category: selectedPreset.category,
        industry: selectedPreset.label,
        cover_url: finalCoverUrl || null,
        require_confirmation: brand.requireConfirmation,
        enable_custom_form: brand.enableCustomForm,
        custom_form_config: brand.customFormConfig,
        schedule: weeksSchedule,
        lunch_break: lunchBreak,
        bank_accounts: bankAccounts,
        custom_promotions: customPromotions,
        show_global_ads: showGlobalAds
      };

      setLocalBankAccounts(tenantId, bankAccounts);

      // Try logo_url first (official Supabase schema default)
      let tenantError: any = null;
      const resLogoUrl = await supabase.from('tenants').update({ 
        ...basePayload,
        logo_url: finalLogoUrl 
      }).eq('id', tenantId);

      if (resLogoUrl.error) {
        // Fallback if newer optional columns don't exist yet
        const retryPayload: any = { ...basePayload };
        if (resLogoUrl.error.message?.includes('cover_url')) {
          delete retryPayload.cover_url;
        }
        if (resLogoUrl.error.message?.includes('bank_accounts')) {
          delete retryPayload.bank_accounts;
        }
        if (resLogoUrl.error.message?.includes('latitude') || resLogoUrl.error.message?.includes('longitude')) {
          delete retryPayload.latitude;
          delete retryPayload.longitude;
        }
        if (resLogoUrl.error.message?.includes('logo_url')) {
          retryPayload.logo = finalLogoUrl;
        } else {
          retryPayload.logo_url = finalLogoUrl;
        }
        const resFallback = await supabase.from('tenants').update(retryPayload).eq('id', tenantId);
        tenantError = resFallback.error;
      }

      if (tenantError) {
        console.error("Error updating tenant:", tenantError);
        throw new Error(`Error al actualizar configuración: ${tenantError.message}`);
      }

      // 2. Sync owner display name on own profile (never mutates role or tenant_id from client)
      try {
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (currentUser && (brand.professionalName || brand.name)) {
          await supabase
            .from('users')
            .update({ full_name: brand.professionalName || brand.name })
            .eq('id', currentUser.id);
        }
      } catch (syncErr) {
        console.warn('Pre-service sync notice:', syncErr);
      }

      // 3. Sync Services
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const currentIds = services
        .map(s => s.id)
        .filter((id): id is string => Boolean(id && uuidRegex.test(id)));

      const { data: existing } = await supabase.from('services').select('id').eq('tenant_id', tenantId);
      
      if (existing) {
        const toDelete = existing.filter(e => !currentIds.includes(e.id)).map(e => e.id);
        if (toDelete.length > 0) {
          const { error: delError } = await supabase.from('services').delete().in('id', toDelete).eq('tenant_id', tenantId);
          if (delError) {
            console.error("Error deleting services:", delError);
            throw new Error(`Error al limpiar servicios antiguos: ${delError.message}`);
          }
        }
      }

      const toUpsert = services.map(s => {
        const isValid = s.id && uuidRegex.test(s.id);
        const finalId = isValid ? s.id! : crypto.randomUUID();
        const basePrice = Number(s.price) || 0;
        const parsedMax = s.priceMax !== null && s.priceMax !== undefined && String(s.priceMax).trim() !== '' ? Number(s.priceMax) : null;
        const validMax = parsedMax !== null && Number.isFinite(parsedMax) && parsedMax > basePrice ? parsedMax : null;
        const cleanFavs = normalizeFavoritePrices(s.favoritePrices || []);
        setLocalFavoritePrices(finalId, cleanFavs);
        return {
          id: finalId,
          tenant_id: tenantId,
          name: s.name,
          price: basePrice,
          price_max: validMax,
          favorite_prices: cleanFavs,
          duration_minutes: Number(s.duration) || 30,
          icon: s.icon || 'Scissors',
          capacity: Number(s.capacity) || 1,
          station_id: s.station_id || null
        };
      });

      if (toUpsert.length > 0) {
        console.log('Realizando upsert de servicios:', toUpsert.length);
        let { error: upError } = await supabase.from('services').upsert(toUpsert);
        
        if (upError && (upError.message?.includes('price_max') || upError.message?.includes('favorite_prices'))) {
          // Graceful fallback if migration v68 hasn't been executed yet in Supabase
          const fallbackRows = toUpsert.map(({ price_max, favorite_prices, ...rest }) => rest);
          const retrySchema = await supabase.from('services').upsert(fallbackRows);
          upError = retrySchema.error;
        }

        if (upError && upError.message?.includes('row-level security')) {
          // Re-verify legitimate business membership on the server and retry once
          try {
            await supabase.rpc('sync_my_business_membership');
            const retryUpsert = await supabase.from('services').upsert(toUpsert);
            upError = retryUpsert.error;
          } catch (retryErr) {
            console.warn('RLS retry failed:', retryErr);
          }
        }

        if (upError) {
          console.error("Error upserting services:", upError);
          if (upError.message?.includes('row-level security')) {
            throw new Error(`Error de permisos (RLS): Ejecuta la migración 'supabase_migration_v57.sql' en el SQL Editor de Supabase para autorizar la gestión de servicios.`);
          }
          throw new Error(`Error al guardar catálogo de servicios: ${upError.message}`);
        }
      }

      // 4. Update Staff Profile (Solo business sync)
      let finalStaffUrl = staffImageUrl && !staffImageUrl.startsWith('blob:') ? staffImageUrl : '';
      if (staffImageFile) {
        if (staffImageFile.size > 500 * 1024) throw new Error("La foto del profesional excede los 500KB.");
        
        const sExt = sanitizeExt(staffImageFile.name, 'webp');
        const sName = `${tenantId}_pro_v1.${sExt}`;
        const sPath = `${tenantId}/${sName}`;
        const staffBytes = new Blob([await staffImageFile.arrayBuffer()], { type: staffImageFile.type || 'image/webp' });

        const { error: sUpError } = await supabase.storage
          .from('staff-avatars')
          .upload(sPath, staffBytes, { upsert: true, contentType: staffImageFile.type || 'image/webp' });
        if (sUpError) {
          throw new Error(`No se pudo subir la foto del profesional (${sUpError.message}).`);
        }

        const { data: { publicUrl } } = supabase.storage.from('staff-avatars').getPublicUrl(sPath);
        finalStaffUrl = `${publicUrl}?t=${Date.now()}`;
      }

      if (mainStaffId) {
        const { error: stDbError } = await supabase.from('staff_members').update({
          name: brand.professionalName,
          role: brand.professionalTitle,
          image_url: finalStaffUrl
        }).eq('id', mainStaffId);

        if (stDbError) {
          alert(`Error al actualizar perfil profesional: ${stDbError.message}`);
        }
      } else {
        // Create if doesn't exist
        const { data: newSt, error: stCreateError } = await supabase.from('staff_members').insert({
          tenant_id: tenantId,
          name: brand.professionalName || 'Profesional Principal',
          role: brand.professionalTitle || 'Especialista',
          image_url: finalStaffUrl
        }).select().single();
        
        if (stCreateError) {
          alert(`Error al crear perfil profesional: ${stCreateError.message}`);
        } else if (newSt) {
          setMainStaffId(newSt.id);
        }
      }

      console.log('Guardado exitoso. Refrescando catálogo...');
      document.documentElement.style.setProperty('--primary', brand.color);
      
      // Full refresh to sync all IDs and URLs
      await loadCatalog();
      
      setShowSaved(true);
      setTimeout(() => setShowSaved(false), 3000);
      alert("✅ ¡Configuración guardada correctamente!");
    } catch (err: any) {
      console.error("CRITICAL SAVE ERROR:", err);
      alert(`❌ ${err.message || "Error desconocido al guardar"}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
        <button 
          data-tutorial="subtab-brand"
          onClick={() => setActiveTab('brand')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'brand' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'brand' ? '2px solid var(--primary)' : 'none'
          }}
        >
          Mi Marca
        </button>
        <button 
          data-tutorial="subtab-services"
          onClick={() => setActiveTab('services')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'services' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'services' ? '2px solid var(--primary)' : 'none'
          }}
        >
          Servicios y Precios
        </button>
        <button 
          data-tutorial="subtab-schedule"
          onClick={() => setActiveTab('schedule')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'schedule' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'schedule' ? '2px solid var(--primary)' : 'none'
          }}
        >
          Horarios y Descansos
        </button>
        <button 
          onClick={() => setActiveTab('banks')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'banks' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'banks' ? '2px solid var(--primary)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem'
          }}
        >
          <Landmark size={15} />
          Cuentas de Banco
        </button>
        <button 
          onClick={() => setActiveTab('reviews')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'reviews' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'reviews' ? '2px solid var(--primary)' : 'none'
          }}
        >
          Reseñas y Feedback
        </button>
        <button 
          onClick={() => setActiveTab('form')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'form' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'form' ? '2px solid var(--primary)' : 'none'
          }}
        >
          Formulario de Registro
        </button>
        <button 
          onClick={() => setActiveTab('promotions')}
          style={{ 
            background: 'none', 
            border: 'none', 
            color: activeTab === 'promotions' ? 'var(--primary)' : 'var(--text-muted)',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0.5rem 1rem',
            borderBottom: activeTab === 'promotions' ? '2px solid var(--primary)' : 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem'
          }}
        >
          <Megaphone size={16} />
          Promociones & Sponsors
        </button>


      </div>

      <div className="card">
        {isLoading ? (
          <div style={{ padding: '4rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', color: 'var(--text-muted)' }}>
            <div className="animate-spin" style={{ width: '32px', height: '32px', border: '3px solid var(--border)', borderTopColor: 'var(--primary)', borderRadius: '50%' }} />
            <p style={{ fontSize: '0.875rem', fontWeight: 600 }}>Cargando configuración...</p>
          </div>
        ) : activeTab === 'brand' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Personalización de Marca</h3>
            
            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '1.5rem', alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <div style={{ 
                    width: '120px', 
                    height: '120px', 
                    borderRadius: 'var(--radius-lg)', 
                    background: `url(${brand.logo}) center/cover`,
                    border: '2px solid var(--border)',
                    overflow: 'hidden'
                  }} />
                  <label style={{ 
                    position: 'absolute', 
                    bottom: '-5px', 
                    right: '-5px', 
                    background: 'var(--primary)', 
                    color: 'black',
                    padding: '8px', 
                    borderRadius: '50%', 
                    border: '2px solid var(--surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
                    transition: 'transform 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                  title="Cambiar Logo"
                  >
                    <ImageIcon size={16} />
                    <input 
                      type="file" 
                      accept="image/*" 
                      style={{ display: 'none' }} 
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const compressed = await compressImage(file, { maxWidth: 400, maxHeight: 400, quality: 0.82 });
                            setLogoFile(compressed.file);
                            setBrand({...brand, logo: compressed.previewUrl});
                            setBrandCompressionNotice(`✓ ${formatBytes(compressed.originalSize)} ➔ ${formatBytes(compressed.compressedSize)} (-${compressed.savingsPercent}%)`);
                          } catch (err) {
                            setLogoFile(file);
                            setBrand({...brand, logo: URL.createObjectURL(file)});
                          }
                        }
                      }}
                    />
                  </label>
                </div>
                <label 
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: 'var(--primary)',
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  Subir Foto de Logo
                  <input 
                    type="file" 
                    accept="image/*" 
                    style={{ display: 'none' }} 
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        try {
                          const compressed = await compressImage(file, { maxWidth: 400, maxHeight: 400, quality: 0.82 });
                          setLogoFile(compressed.file);
                          setBrand({...brand, logo: compressed.previewUrl});
                          setBrandCompressionNotice(`✓ ${formatBytes(compressed.originalSize)} ➔ ${formatBytes(compressed.compressedSize)} (-${compressed.savingsPercent}%)`);
                        } catch (err) {
                          const safeFile = new File([await file.arrayBuffer()], file.name, { type: file.type });
                          setLogoFile(safeFile);
                          setBrand({...brand, logo: URL.createObjectURL(safeFile)});
                        }
                      }
                    }}
                  />
                </label>
                {brandCompressionNotice && (
                  <span style={{ fontSize: '0.65rem', color: 'var(--success)', fontWeight: 700, textAlign: 'center' }}>
                    {brandCompressionNotice}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Business Cover Photo Upload + Live Directory Card Preview */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      FOTO DEL LOCAL / PORTADA (DIRECTORIO DE CLIENTES)
                    </label>
                    <label
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        color: '#09090b',
                        background: 'var(--primary)',
                        padding: '0.32rem 0.75rem',
                        borderRadius: '999px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <ImageIcon size={13} />
                      {brand.coverUrl ? 'Cambiar Foto del Local' : 'Subir Foto del Local'}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            try {
                              const compressed = await compressImage(file, { maxWidth: 1200, maxHeight: 720, quality: 0.82 });
                              setCoverFile(compressed.file);
                              setBrand((prev) => ({ ...prev, coverUrl: compressed.previewUrl }));
                              setCoverCompressionNotice(`✓ ${formatBytes(compressed.originalSize)} → ${formatBytes(compressed.compressedSize)} (-${compressed.savingsPercent}%)`);
                            } catch {
                              const safeFile = new File([await file.arrayBuffer()], file.name, { type: file.type });
                              setCoverFile(safeFile);
                              setBrand((prev) => ({ ...prev, coverUrl: URL.createObjectURL(safeFile) }));
                            }
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Live Preview of how Clients see this card in the Directory */}
                  <div
                    style={{
                      position: 'relative',
                      borderRadius: '18px',
                      overflow: 'hidden',
                      height: '155px',
                      border: '1px solid rgba(255,255,255,0.14)',
                      background: brand.coverUrl
                        ? '#09090b'
                        : `radial-gradient(circle at top right, ${brand.color || '#f59e0b'}35, #141418 70%)`,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end'
                    }}
                  >
                    {brand.coverUrl && (
                      <img
                        src={brand.coverUrl}
                        alt="Portada del local"
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )}
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background:
                          'linear-gradient(180deg, rgba(9,9,11,0.12) 0%, rgba(9,9,11,0.38) 45%, rgba(9,9,11,0.95) 100%)'
                      }}
                    />
                    <div
                      style={{
                        position: 'relative',
                        zIndex: 2,
                        padding: '0.85rem 1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.7rem'
                      }}
                    >
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          overflow: 'hidden',
                          border: `1.5px solid ${brand.color || '#f59e0b'}`,
                          background: '#09090b',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {brand.logo ? (
                          <img src={brand.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <Scissors size={15} color={brand.color || '#f59e0b'} />
                        )}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.92rem', fontWeight: 900, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {brand.name || 'Nombre de tu Negocio'}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#d4d4d8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {brand.address || 'Agrega tu ubicación abajo para mostrarla aquí'}
                        </div>
                      </div>
                    </div>
                  </div>
                  {coverCompressionNotice && (
                    <span style={{ fontSize: '0.66rem', color: 'var(--success)', fontWeight: 700 }}>
                      {coverCompressionNotice}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>NOMBRE DEL NEGOCIO</label>
                  <input 
                    type="text" 
                    value={brand.name}
                    onChange={(e) => setBrand({...brand, name: e.target.value})}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontWeight: 600 }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'min-content 1fr', gap: '1.5rem', background: 'rgba(255,255,255,0.02)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  <div style={{ position: 'relative' }}>
                    <div style={{ 
                      width: '80px', 
                      height: '80px', 
                      borderRadius: '50%', 
                      background: staffImageUrl ? `url(${staffImageUrl}) center/cover` : 'var(--background)',
                      border: '2px solid var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden'
                    }}>
                      {!staffImageUrl && <User size={32} color="var(--primary)" />}
                    </div>
                    <label style={{ position: 'absolute', bottom: -5, right: -5, background: 'var(--primary)', padding: '6px', borderRadius: '50%', cursor: 'pointer', border: '2px solid var(--surface)' }}>
                      <Camera size={12} color="black" />
                      <input 
                        type="file" 
                        accept="image/*" 
                        style={{ display: 'none' }} 
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            try {
                              const compressed = await compressImage(file, { maxWidth: 400, maxHeight: 400, quality: 0.82 });
                              setStaffImageFile(compressed.file);
                              setStaffImageUrl(compressed.previewUrl);
                            } catch {
                              if (file.size > 500 * 1024) return alert("Máximo 500KB");
                              const safeFile = new File([await file.arrayBuffer()], file.name, { type: file.type });
                              setStaffImageFile(safeFile);
                              setStaffImageUrl(URL.createObjectURL(safeFile));
                            }
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', flex: 1 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>TU NOMBRE</label>
                        <input 
                          type="text" 
                          value={brand.professionalName}
                          onChange={(e) => setBrand({...brand, professionalName: e.target.value})}
                          style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontSize: '0.875rem' }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>TU ESPECIALIDAD</label>
                        <input 
                          type="text" 
                          value={brand.professionalTitle}
                          onChange={(e) => setBrand({...brand, professionalTitle: e.target.value})}
                          style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontSize: '0.875rem' }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>SLOGAN / FRASE</label>
                    <input 
                      type="text" 
                      value={brand.slogan}
                      onChange={(e) => setBrand({...brand, slogan: e.target.value})}
                      style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontSize: '0.875rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>CATEGORÍA DE NEGOCIO</label>
                    <select 
                      value={brand.category}
                      onChange={(e) => setBrand({...brand, category: e.target.value})}
                      style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontSize: '0.875rem', fontWeight: 600 }}
                    >
                      {BUSINESS_NICHE_PRESETS.map((niche) => (
                        <option key={niche.id} value={niche.id}>
                          {niche.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Color Picker Section */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>COLOR DE MARCA (BOTONES Y ACENTOS)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ position: 'relative', width: '42px', height: '42px' }}>
                      <input 
                        type="color" 
                        value={brand.color}
                        onChange={(e) => setBrand({...brand, color: e.target.value})}
                        style={{ 
                          width: '100%', 
                          height: '100%', 
                          padding: 0, 
                          border: 'none', 
                          borderRadius: '8px', 
                          background: 'none', 
                          cursor: 'pointer',
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          zIndex: 2,
                          opacity: 0
                        }}
                      />
                      <div style={{ 
                        width: '100%', 
                        height: '100%', 
                        background: brand.color, 
                        borderRadius: '8px', 
                        border: '2px solid var(--border)',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                      }} />
                    </div>
                    <input 
                      type="text" 
                      value={brand.color}
                      onChange={(e) => setBrand({...brand, color: e.target.value})}
                      placeholder="#000000"
                      style={{ 
                        flex: 1, 
                        padding: '0.75rem', 
                        background: 'var(--background)', 
                        border: '1px solid var(--border)', 
                        borderRadius: 'var(--radius-md)', 
                        color: 'var(--text)', 
                        fontSize: '0.875rem',
                        fontWeight: 700,
                        textTransform: 'uppercase'
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>


            <div style={{ paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 800, marginBottom: '1rem' }}>📍 Ubicación y Google Maps</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>DIRECCIÓN FÍSICA</label>
                <input 
                  type="text" 
                  placeholder="Ej. Calle Principal #123"
                  value={brand.address}
                  onChange={(e) => setBrand({...brand, address: e.target.value})}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontSize: '0.875rem' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>GOOGLE MAPS URL</label>
                <input 
                  type="text" 
                  placeholder="https://www.google.com/maps/@18.4861,-69.9312..."
                  value={brand.mapUrl}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    const parsed = parseCoordsFromMapUrl(nextUrl);
                    setBrand((prev) => ({
                      ...prev,
                      mapUrl: nextUrl,
                      latitude: parsed ? parsed.lat : prev.latitude,
                      longitude: parsed ? parsed.lng : prev.longitude
                    }));
                  }}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontSize: '0.875rem' }}
                />
              </div>
            </div>

            {/* 1-Tap Business GPS Location Detection for "Cerca de mí" */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
                padding: '0.85rem 1rem',
                borderRadius: 'var(--radius-md)',
                background:
                  brand.latitude && brand.longitude
                    ? 'rgba(16, 185, 129, 0.08)'
                    : 'rgba(245, 158, 11, 0.07)',
                border:
                  brand.latitude && brand.longitude
                    ? '1px solid rgba(16, 185, 129, 0.35)'
                    : '1px dashed rgba(245, 158, 11, 0.4)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: '1 1 200px' }}>
                <MapPin size={18} color={brand.latitude && brand.longitude ? '#34d399' : '#fbbf24'} style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text)' }}>
                    {brand.latitude && brand.longitude
                      ? 'Ubicación GPS activa para "Negocios cerca de mí"'
                      : 'Activa tu ubicación GPS para aparecer en búsquedas por zona'}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {brand.latitude && brand.longitude
                      ? `Coordenadas: ${brand.latitude.toFixed(5)}, ${brand.longitude.toFixed(5)} (recuerda guardar cambios)`
                      : 'Toca el botón estando en tu local o pega tu enlace de Google Maps arriba.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={isDetectingLocation}
                onClick={() => {
                  if (!navigator.geolocation) {
                    alert('Tu navegador no soporta geolocalización. Puedes pegar tu enlace de Google Maps arriba.');
                    return;
                  }
                  setIsDetectingLocation(true);
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      const lat = pos.coords.latitude;
                      const lng = pos.coords.longitude;
                      setBrand((prev) => ({
                        ...prev,
                        latitude: lat,
                        longitude: lng,
                        mapUrl: prev.mapUrl?.trim() ? prev.mapUrl : buildGoogleMapsUrl(lat, lng)
                      }));
                      setIsDetectingLocation(false);
                    },
                    () => {
                      setIsDetectingLocation(false);
                      alert('No pudimos obtener tu ubicación. Revisa los permisos de GPS o pega tu enlace de Google Maps.');
                    },
                    { enableHighAccuracy: true, timeout: 10000 }
                  );
                }}
                className="btn btn-outline"
                style={{
                  padding: '0.5rem 0.9rem',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  borderColor: 'var(--primary)',
                  color: 'var(--primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: isDetectingLocation ? 'wait' : 'pointer'
                }}
              >
                <Navigation size={14} />
                {isDetectingLocation ? 'Detectando...' : 'Usar ubicación actual'}
              </button>
            </div>
            </div>

            <div style={{ padding: '1rem', background: 'rgba(59,130,246,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid #3b82f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: brand.showReviews ? '1rem' : 0 }}>
                <div>
                  <h4 style={{ fontSize: '0.875rem', fontWeight: 800 }}>Habilitar Reseñas Públicas</h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Muestra tu calificación y reseñas en el perfil público.</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={brand.showReviews}
                  onChange={(e) => setBrand({...brand, showReviews: e.target.checked})}
                  style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                />
              </div>
              
              {brand.showReviews && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', paddingTop: '1rem', borderTop: '1px solid rgba(59,130,246,0.2)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)' }}>CALIFICACIÓN (ESTRELLAS)</label>
                    <input 
                      type="number" step="0.1" min="1" max="5"
                      value={brand.ratingValue}
                      onChange={(e) => setBrand({...brand, ratingValue: parseFloat(e.target.value)})}
                      style={{ width: '100%', padding: '0.5rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontWeight: 700 }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)' }}>CANTIDAD DE RESEÑAS</label>
                    <input 
                      type="number"
                      value={brand.reviewsCount}
                      onChange={(e) => setBrand({...brand, reviewsCount: parseInt(e.target.value)})}
                      style={{ width: '100%', padding: '0.5rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontWeight: 700 }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div style={{ padding: '1.25rem', background: 'rgba(16,185,129,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid var(--success)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ fontSize: '0.875rem', fontWeight: 800 }}>Confirmación Manual de Citas</h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem', maxWidth: '350px' }}>Exige tu aprobación antes de que las citas pasen a la cola oficial. Útil para verificar depósitos bancarios.</p>
                </div>
                <input 
                  type="checkbox" 
                  checked={brand.requireConfirmation}
                  onChange={(e) => setBrand({...brand, requireConfirmation: e.target.checked})}
                  style={{ width: '22px', height: '22px', cursor: 'pointer' }}
                />
              </div>
            </div>

            <div style={{ padding: '1.25rem', background: lunchBreak.allowMultiBooking ? 'rgba(99,102,241,0.08)' : 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-md)', border: `1px solid ${lunchBreak.allowMultiBooking ? '#818cf8' : 'var(--border)'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <h4 style={{ fontSize: '0.875rem', fontWeight: 800, margin: 0 }}>Permitir Múltiples Citas y Replicar Días</h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem', marginBottom: 0, maxWidth: '380px', lineHeight: 1.4 }}>
                    Coteja esta opción para que tus clientes puedan agendar más de una cita a futuro y replicar un mismo turno en varios días desde una sola reserva.
                  </p>
                </div>
                <input 
                  type="checkbox" 
                  checked={Boolean(lunchBreak.allowMultiBooking)}
                  onChange={async (e) => {
                    const nextVal = e.target.checked;
                    const nextLunch = { ...lunchBreak, allowMultiBooking: nextVal };
                    setLunchBreak(nextLunch);
                    if (tenantId) {
                      try {
                        await supabase.from('tenants').update({ lunch_break: nextLunch }).eq('id', tenantId);
                      } catch (err) {
                        console.warn('Error saving allowMultiBooking:', err);
                      }
                    }
                  }}
                  style={{ width: '22px', height: '22px', cursor: 'pointer', accentColor: '#818cf8', flexShrink: 0 }}
                />
              </div>
            </div>

            <div style={{ padding: '1.25rem', background: 'rgba(245,158,11,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid var(--primary)' }}>
              <div style={{ marginBottom: '1rem' }}>
                <h4 style={{ fontSize: '0.875rem', fontWeight: 800 }}>Modo de Agendamiento</h4>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Define cómo los clientes pueden interactuar con tu cola.</p>
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                {[
                  { id: 'online', label: '🌐 SOLO ONLINE', desc: 'Solo citas por app' },
                  { id: 'manual', label: '📍 SOLO MANUAL', desc: 'Orden de llegada' },
                  { id: 'hybrid', label: '⚖️ HÍBRIDO', desc: 'Citas + Presencial' }
                ].map(mode => (
                  <button
                    key={mode.id}
                    onClick={() => setBrand({...brand, bookingMode: mode.id as any})}
                    style={{
                      padding: '0.75rem 0.5rem',
                      borderRadius: 'var(--radius-sm)',
                      background: brand.bookingMode === mode.id ? 'var(--primary)' : 'var(--background)',
                      color: brand.bookingMode === mode.id ? 'black' : 'var(--text)',
                      border: brand.bookingMode === mode.id ? 'none' : '1px solid var(--border)',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.25rem'
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>{mode.label}</span>
                    <span style={{ fontSize: '0.6rem', opacity: 0.7 }}>{mode.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ padding: '1.25rem', background: 'rgba(239,68,68,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid #ef4444' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ fontSize: '0.875rem', fontWeight: 800 }}>Cierre Automático</h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>El negocio se pondrá en modo "Cerrado" automáticamente a esta hora.</p>
                </div>
                <input 
                  type="time" 
                  value={brand.closingTime}
                  onChange={(e) => setBrand({...brand, closingTime: e.target.value})}
                  style={{ padding: '0.5rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text)', fontWeight: 700 }}
                />
              </div>
            </div>
          </div>
        ) : activeTab === 'form' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ padding: '1.5rem', background: 'rgba(245,158,11,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid var(--primary)', marginBottom: '0.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>Habilitar Formulario Personalizado</h4>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem', marginBottom: 0 }}>
                    Solicita información adicional, instrucciones o archivos (PDF, JPG, Word) al momento de reservar. Los detalles se abren automáticamente en el chat del pedido.
                  </p>
                </div>
                <input 
                  type="checkbox" 
                  checked={brand.enableCustomForm}
                  onChange={(e) => setBrand({...brand, enableCustomForm: e.target.checked})}
                  style={{ width: '24px', height: '24px', cursor: 'pointer', flexShrink: 0 }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', paddingTop: '0.75rem', borderTop: '1px dashed rgba(245,158,11,0.3)' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  ¿Tienes papelería o impresiones a domicilio? Carga la plantilla lista (archivos PDF/JPG/Word que se borran a las 24h + instrucciones + entrega).
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const printTemplate: CustomField[] = [
                      {
                        id: 'print_files',
                        label: 'Sube tus archivos a imprimir (PDF, JPG o Word)',
                        type: 'file',
                        required: true,
                      },
                      {
                        id: 'print_instructions',
                        label: 'Describe cómo quieres tu impresión (color/B&N, copias, tamaño, anillado...)',
                        type: 'textarea',
                        required: true,
                      },
                      {
                        id: 'delivery_mode',
                        label: '¿Retiro en local o Envío a domicilio?',
                        type: 'text',
                        required: true,
                      },
                      {
                        id: 'delivery_address',
                        label: 'Ubicación de entrega en el mapa (Waze / Google Maps)',
                        type: 'location',
                        required: false,
                      },
                    ];
                    setBrand((prev) => ({
                      ...prev,
                      enableCustomForm: true,
                      customFormConfig: printTemplate,
                    }));
                    // Auto-save immediately to Supabase so clients see file upload & GPS right away
                    if (tenantId) {
                      const { error } = await supabase
                        .from('tenants')
                        .update({
                          enable_custom_form: true,
                          custom_form_config: printTemplate,
                        })
                        .eq('id', tenantId);
                      if (!error) {
                        setShowSaved(true);
                        setTimeout(() => setShowSaved(false), 2600);
                      }
                    }
                  }}
                  style={{
                    padding: '0.55rem 0.95rem',
                    borderRadius: '10px',
                    border: '1px solid rgba(245,158,11,0.55)',
                    background: 'rgba(245,158,11,0.16)',
                    color: 'var(--primary)',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🖨️ Usar Plantilla Papelería / Impresiones
                </button>
              </div>
            </div>

            {brand.enableCustomForm && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 700, margin: 0 }}>Campos del Formulario</h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <button 
                      type="button"
                      className="btn btn-primary" 
                      onClick={() => {
                        const newField: CustomField = { id: crypto.randomUUID(), label: 'Sube tus archivos (PDF, JPG o Word)', type: 'file', required: false };
                        setBrand({...brand, customFormConfig: [...brand.customFormConfig, newField]});
                      }}
                      style={{ padding: '0.45rem 0.75rem', fontSize: '0.76rem', fontWeight: 800 }}
                    >
                      📎 + Subir Archivo
                    </button>
                    <button 
                      type="button"
                      className="btn btn-outline" 
                      onClick={() => {
                        const newField: CustomField = { id: crypto.randomUUID(), label: 'Ubicación de entrega (Waze / Google Maps)', type: 'location', required: false };
                        setBrand({...brand, customFormConfig: [...brand.customFormConfig, newField]});
                      }}
                      style={{ padding: '0.45rem 0.75rem', fontSize: '0.76rem', fontWeight: 800, borderColor: 'rgba(16,185,129,0.5)', color: '#34d399' }}
                    >
                      📍 + Ubicación GPS
                    </button>
                    <button 
                      type="button"
                      className="btn btn-outline" 
                      onClick={() => {
                        const newField: CustomField = { id: crypto.randomUUID(), label: 'Pregunta nueva', type: 'text', required: false };
                        setBrand({...brand, customFormConfig: [...brand.customFormConfig, newField]});
                      }}
                      style={{ padding: '0.45rem 0.75rem', fontSize: '0.76rem', fontWeight: 700 }}
                    >
                      <Plus size={14} /> Texto
                    </button>
                  </div>
                </div>

                {brand.customFormConfig.length === 0 ? (
                  <div style={{ padding: '3rem', textAlign: 'center', background: 'var(--background)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
                    <p>No has añadido ninguna pregunta personalizada aún.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {brand.customFormConfig.map((field, idx) => (
                      <div key={field.id} style={{ padding: '0.9rem 1rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', border: field.type === 'file' ? '1px solid rgba(245,158,11,0.45)' : field.type === 'location' ? '1px solid rgba(16,185,129,0.4)' : '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <input 
                          type="text" 
                          value={field.label}
                          placeholder="Título del campo (ej: Sube tu archivo PDF o Word)"
                          onChange={(e) => {
                            const newCfg = [...brand.customFormConfig];
                            newCfg[idx].label = e.target.value;
                            setBrand({...brand, customFormConfig: newCfg});
                          }}
                          style={{ width: '100%', padding: '0.6rem 0.75rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.88rem', fontWeight: 600 }}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                          <select 
                            value={field.type}
                            onChange={(e) => {
                              const newCfg = [...brand.customFormConfig];
                              newCfg[idx].type = e.target.value as any;
                              setBrand({...brand, customFormConfig: newCfg});
                            }}
                            style={{ flex: '1 1 180px', padding: '0.55rem 0.65rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.8rem', fontWeight: 700 }}
                          >
                            <option value="text">Texto Corto</option>
                            <option value="textarea">Texto Largo</option>
                            <option value="number">Número</option>
                            <option value="file">📎 Archivo (PDF, JPG, Word • 24h)</option>
                            <option value="location">📍 Ubicación GPS (Waze / Google Maps)</option>
                          </select>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                            <input 
                              type="checkbox" 
                              checked={field.required}
                              onChange={(e) => {
                                const newCfg = [...brand.customFormConfig];
                                newCfg[idx].required = e.target.checked;
                                setBrand({...brand, customFormConfig: newCfg});
                              }}
                              style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                            />
                            Oblig.
                          </label>
                          <button 
                            type="button"
                            onClick={() => {
                              const newCfg = brand.customFormConfig.filter((_, i) => i !== idx);
                              setBrand({...brand, customFormConfig: newCfg});
                            }}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.25rem', marginLeft: 'auto' }}
                            title="Eliminar campo"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeTab === 'services' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Catálogo de Servicios</h3>
              <button className="btn btn-primary" onClick={addService} style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
                <Plus size={16} /> Añadir Servicio
              </button>
            </div>
            
            {services.map((s, idx) => (
              <div key={idx} style={{ 
                display: 'flex', 
                flexDirection: 'column',
                gap: '1rem',
                padding: '1.25rem', 
                background: 'var(--background)', 
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)' 
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* ROW 1: ICON AND NAME */}
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', width: '100%' }}>
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                         <div 
                           onClick={() => setActiveIconPicker(activeIconPicker === idx ? null : idx)}
                           style={{ 
                             width: '44px', 
                             height: '44px', 
                             borderRadius: 'var(--radius-sm)', 
                             background: 'var(--surface-hover)', 
                             color: 'var(--primary)',
                             display: 'flex',
                             alignItems: 'center',
                             justifyContent: 'center',
                             border: '1px solid var(--border)',
                             cursor: 'pointer',
                             overflow: 'hidden'
                           }}
                           title="Cambiar Icono"
                         >
                          {s.icon.startsWith('http') ? (
                            <img src={s.icon} alt="Icon" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            React.createElement(availableIcons.find(i => i.name === s.icon)?.Icon || Star, { size: 24 })
                          )}
                        </div>
                    </div>
                    <input 
                      type="text" 
                      value={s.name}
                      onChange={(e) => updateService(idx, 'name', e.target.value)}
                      style={{ 
                        background: 'transparent', 
                        border: 'none', 
                        borderBottom: '2px solid var(--border)', 
                        color: 'var(--text)', 
                        fontWeight: 800, 
                        flex: 1, 
                        fontSize: '1.1rem', 
                        padding: '0.4rem 0'
                      }}
                      placeholder="Nombre del servicio"
                    />
                    <button 
                      onClick={() => removeService(idx)}
                      style={{ background: 'var(--surface)', border: '1px solid var(--border)', padding: '0.5rem', borderRadius: 'var(--radius-sm)', color: 'var(--accent)', cursor: 'pointer', flexShrink: 0 }}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>

                  {/* ROW 2: PRICE, HOURS, MINUTES AND CAPACITY (Tight One-Line Layout with Expanded Squares) */}
                  <div style={{ 
                    display: 'flex', 
                    gap: '0.45rem', 
                    alignItems: 'center', 
                    background: 'var(--surface)', 
                    padding: '0.35rem 0.5rem', 
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    width: '100%',
                    overflowX: 'auto',
                    scrollbarWidth: 'none'
                  }}>
                    {/* PRICE (MIN + OPTIONAL MAX RANGE) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 900, color: 'var(--success)' }}>$</span>
                      <input 
                        type="number" 
                        value={s.price}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          updateService(idx, 'price', isNaN(val) ? 0 : val);
                        }}
                        style={{ 
                          width: '62px', 
                          padding: '0.2rem 0.3rem',
                          background: 'var(--background)', 
                          border: '1px solid var(--border)', 
                          borderRadius: 'var(--radius-sm)',
                          color: 'var(--text)',
                          fontWeight: 700,
                          fontSize: '0.85rem'
                        }}
                      />
                      <span style={{ fontSize: '0.5rem', color: 'var(--text-muted)', fontWeight: 800 }}>
                        {s.priceMax && Number(s.priceMax) > Number(s.price) ? 'DESDE' : 'PRECIO'}
                      </span>

                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 800, marginLeft: '0.15rem' }}>–</span>
                      <input
                        type="number"
                        placeholder="Hasta"
                        value={s.priceMax ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (raw === '') {
                            updateService(idx, 'priceMax', null);
                          } else {
                            const val = parseFloat(raw);
                            updateService(idx, 'priceMax', isNaN(val) ? null : val);
                          }
                        }}
                        title="Opcional: pon un precio máximo para mostrar rango (ej: 400 - 500)"
                        style={{
                          width: '62px',
                          padding: '0.2rem 0.3rem',
                          background: 'var(--background)',
                          border: s.priceMax && Number(s.priceMax) > Number(s.price) ? '1px solid rgba(245,158,11,0.5)' : '1px dashed var(--border)',
                          borderRadius: 'var(--radius-sm)',
                          color: 'var(--text)',
                          fontWeight: 700,
                          fontSize: '0.82rem'
                        }}
                      />
                      <span style={{ fontSize: '0.5rem', color: 'var(--text-muted)', fontWeight: 800 }}>HASTA</span>
                    </div>

                    <div style={{ width: '1px', height: '12px', background: 'var(--border)', flexShrink: 0 }}></div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                      {/* HOURS */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.15rem', border: '1px solid var(--border)', padding: '0.15rem 0.25rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)' }}>
                        <input 
                          type="number" 
                          min="0"
                          max="24"
                          value={Math.floor(s.duration / 60)}
                          onChange={(e) => {
                            const h = parseInt(e.target.value) || 0;
                            const m = s.duration % 60;
                            updateService(idx, 'duration', h * 60 + m);
                          }}
                          style={{ 
                            width: '52px', 
                            background: 'transparent', 
                            border: 'none',
                            color: 'var(--text)',
                            textAlign: 'center',
                            fontWeight: 700,
                            fontSize: '0.85rem',
                            padding: 0
                          }}
                        />
                        <span style={{ fontSize: '0.5rem', fontWeight: 900, color: 'var(--text-muted)' }}>HORA</span>
                      </div>

                      {/* MINUTES */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.15rem', border: '1px solid var(--border)', padding: '0.15rem 0.25rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)' }}>
                        <input 
                          type="number" 
                          min="0"
                          max="59"
                          value={s.duration % 60}
                          onChange={(e) => {
                            const h = Math.floor(s.duration / 60);
                            const m = parseInt(e.target.value) || 0;
                            updateService(idx, 'duration', h * 60 + m);
                          }}
                          style={{ 
                            width: '52px', 
                            background: 'transparent', 
                            border: 'none',
                            color: 'var(--text)',
                            textAlign: 'center',
                            fontWeight: 700,
                            fontSize: '0.85rem',
                            padding: 0
                          }}
                        />
                        <span style={{ fontSize: '0.5rem', fontWeight: 900, color: 'var(--text-muted)' }}>MIN</span>
                      </div>
                    </div>

                    <div style={{ width: '1px', height: '12px', background: 'var(--border)', flexShrink: 0 }}></div>

                    {/* CAPACITY */}
                    <div title="Cupos por turno" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'rgba(59,130,246,0.1)', padding: '0.15rem 0.35rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(59,130,246,0.2)', flexShrink: 0 }}>
                      <Users size={11} style={{ color: '#3b82f6' }} />
                      <input 
                        type="number" 
                        min="1"
                        max="100"
                        value={s.capacity}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          updateService(idx, 'capacity', isNaN(val) ? 1 : Math.max(1, val));
                        }}
                        style={{ 
                          width: '52px', 
                          background: 'transparent', 
                          border: 'none',
                          color: 'var(--text)',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          textAlign: 'center',
                          padding: 0
                        }}
                      />
                      <span style={{ fontSize: '0.5rem', fontWeight: 900, color: 'var(--text-muted)' }}>CUPOS</span>
                    </div>

                    {/* STATION SELECTOR */}
                    {stations.length > 0 && (
                      <div title="Estación de trabajo" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'rgba(139,92,246,0.1)', padding: '0.15rem 0.35rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(139,92,246,0.2)', flexShrink: 0 }}>
                        <select
                          value={s.station_id || ''}
                          onChange={(e) => updateService(idx, 'station_id', e.target.value || null)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: s.station_id ? '#8b5cf6' : 'var(--text-muted)',
                            fontWeight: 700,
                            fontSize: '0.72rem',
                            cursor: 'pointer',
                            padding: '0.15rem 0.2rem'
                          }}
                        >
                          <option value="">Sin estación</option>
                          {stations.map(ws => (
                            <option key={ws.id} value={ws.id}>{ws.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* ROW 3: LIVE RANGE PREVIEW + QUICK FAVORITE PRICES */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.45rem',
                      padding: '0.35rem 0.55rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid rgba(255,255,255,0.06)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                        Cliente ve:
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 900, color: 'var(--primary)', background: 'rgba(245,158,11,0.12)', padding: '0.12rem 0.48rem', borderRadius: '999px' }}>
                        {formatServicePrice(s.price, s.priceMax)}
                      </span>

                      {(s.favoritePrices || []).map((fav) => (
                        <span
                          key={fav}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.22rem',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            color: '#fbbf24',
                            background: 'rgba(245,158,11,0.08)',
                            border: '1px solid rgba(245,158,11,0.28)',
                            padding: '0.1rem 0.42rem',
                            borderRadius: '999px'
                          }}
                        >
                          ★ {formatMoneyValue(fav)}
                          <button
                            type="button"
                            onClick={() => {
                              const nextFavs = (s.favoritePrices || []).filter((p) => p !== fav);
                              updateService(idx, 'favoritePrices', nextFavs);
                            }}
                            style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0, fontSize: '0.75rem', lineHeight: 1 }}
                            title="Quitar precio favorito"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <input
                        type="number"
                        placeholder="+ Fav $"
                        value={favPriceDrafts[s.id || String(idx)] || ''}
                        onChange={(e) => setFavPriceDrafts((prev) => ({ ...prev, [s.id || String(idx)]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const val = parseFloat(favPriceDrafts[s.id || String(idx)] || '');
                            if (Number.isFinite(val) && val > 0) {
                              const nextFavs = normalizeFavoritePrices([...(s.favoritePrices || []), val]);
                              updateService(idx, 'favoritePrices', nextFavs);
                              setFavPriceDrafts((prev) => ({ ...prev, [s.id || String(idx)]: '' }));
                            }
                          }
                        }}
                        style={{
                          width: '68px',
                          padding: '0.18rem 0.35rem',
                          borderRadius: '6px',
                          background: 'var(--background)',
                          border: '1px solid var(--border)',
                          color: 'var(--text)',
                          fontSize: '0.72rem',
                          fontWeight: 700
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = parseFloat(favPriceDrafts[s.id || String(idx)] || '');
                          if (Number.isFinite(val) && val > 0) {
                            const nextFavs = normalizeFavoritePrices([...(s.favoritePrices || []), val]);
                            updateService(idx, 'favoritePrices', nextFavs);
                            setFavPriceDrafts((prev) => ({ ...prev, [s.id || String(idx)]: '' }));
                          }
                        }}
                        style={{
                          padding: '0.2rem 0.48rem',
                          borderRadius: '6px',
                          border: '1px solid rgba(245,158,11,0.4)',
                          background: 'rgba(245,158,11,0.12)',
                          color: '#fbbf24',
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                        title="Guardar precio favorito rápido para cobrar en 1 clic"
                      >
                        ★ Fav
                      </button>
                    </div>
                  </div>
                </div>
                
                
                {/* Ocultando icon picker en un dropdown */}
                <div style={{ position: 'relative', marginTop: '0.5rem' }}>
                  <button
                    onClick={() => setActiveIconPicker(activeIconPicker === idx ? null : idx)}
                    style={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.5rem 1rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      cursor: 'pointer',
                      color: 'var(--text)',
                      fontSize: '0.8rem',
                      fontWeight: 700
                    }}
                  >
                    {s.icon.startsWith('http') ? (
                       <img src={s.icon} alt="Icono" style={{ width: 16, height: 16, objectFit: 'contain', borderRadius: '2px' }} />
                    ) : (
                       (() => {
                         const Found = availableIcons.find(a => a.name === s.icon)?.Icon || availableIcons[0].Icon;
                         return <Found size={16} />;
                       })()
                    )}
                    Cambiar Icono o Imagen
                  </button>

                  {activeIconPicker === idx && (
                    <div style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      marginTop: '0.5rem',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      padding: '1rem',
                      borderRadius: 'var(--radius-md)',
                      width: '320px',
                      zIndex: 50,
                      boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                      maxHeight: '300px',
                      overflowY: 'auto'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800 }}>Elige un icono:</span>
                        <button onClick={() => setActiveIconPicker(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                          <X size={16} />
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.5rem' }}>
                        {availableIcons.map(({ name, Icon }) => (
                          <button
                            key={name}
                            onClick={() => {
                              updateService(idx, 'icon', name);
                              setActiveIconPicker(null);
                            }}
                            title={name}
                            style={{
                              padding: '0.5rem',
                              background: s.icon === name ? 'var(--primary)' : 'rgba(255,255,255,0.05)',
                              color: s.icon === name ? 'black' : 'var(--text)',
                              border: 'none',
                              borderRadius: 'var(--radius-sm)',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.2s'
                            }}
                          >
                            <Icon size={18} />
                          </button>
                        ))}
                      </div>

                      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800, display: 'block', marginBottom: '0.6rem' }}>O sube tu imagen propia:</span>
                        <label style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.5rem',
                          padding: '0.75rem',
                          background: 'rgba(59,130,246,0.1)',
                          border: '1px dashed rgba(59,130,246,0.5)',
                          borderRadius: 'var(--radius-sm)',
                          color: '#3b82f6',
                          cursor: isUploadingIcon === idx ? 'wait' : 'pointer',
                          fontWeight: 700,
                          fontSize: '0.8rem'
                        }}>
                          {isUploadingIcon === idx ? (
                            <span>Subiendo...</span>
                          ) : (
                            <>
                              <ImageIcon size={16} />
                              <span>Subir Imagen (Máx 500KB)</span>
                              <input 
                                type="file" 
                                accept="image/png, image/jpeg, image/webp" 
                                style={{ display: 'none' }}
                                onChange={(e) => handleCustomIconUpload(e, idx)}
                                disabled={isUploadingIcon === idx}
                              />
                            </>
                          )}
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : activeTab === 'reviews' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Moderación de Reseñas</h3>
              <button 
                onClick={() => setShowAddReview(true)}
                className="btn btn-primary" 
                style={{ fontSize: '0.75rem', padding: '0.4rem 1rem' }}
              >
                + Crear Reseña Manual
              </button>
            </div>

            {showAddReview && (
              <div className="card animate-scale-in" style={{ padding: '1.5rem', background: 'var(--surface-hover)', border: '1px solid var(--primary)' }}>
                <h4 style={{ fontSize: '0.875rem', fontWeight: 800, marginBottom: '1rem' }}>Nueva Reseña (Auto-aprobada)</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <input 
                      type="text" placeholder="Nombre del cliente" value={newReview.client_name}
                      onChange={(e) => setNewReview({...newReview, client_name: e.target.value})}
                      style={{ width: '100%', padding: '0.6rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                    />
                    <select 
                      value={newReview.rating}
                      onChange={(e) => setNewReview({...newReview, rating: parseInt(e.target.value)})}
                      style={{ width: '100%', padding: '0.6rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                    >
                      {[5,4,3,2,1].map(v => <option key={v} value={v}>{v} Estrellas</option>)}
                    </select>
                  </div>
                  <textarea 
                    placeholder="Comentario o testimonio..." value={newReview.comment}
                    onChange={(e) => setNewReview({...newReview, comment: e.target.value})}
                    style={{ width: '100%', padding: '0.6rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', resize: 'none' }}
                  />
                  <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowAddReview(false)}>Cancelar</button>
                    <button 
                      className="btn btn-primary" style={{ flex: 2 }}
                      disabled={!newReview.client_name}
                      onClick={async () => {
                         const { data: { user } } = await supabase.auth.getUser();
                         if (!user) return;
                         const { data: userData } = await supabase.from('users').select('tenant_id').eq('id', user.id).single();
                         if (!userData?.tenant_id) return;

                         const { data: rev, error } = await supabase.from('reviews').insert({
                           tenant_id: userData.tenant_id,
                           client_name: newReview.client_name,
                           rating: newReview.rating,
                           comment: newReview.comment,
                           is_approved: true
                         }).select().single();

                         if (!error && rev) {
                           setReviews([rev, ...reviews]);
                           setShowAddReview(false);
                           setNewReview({ client_name: '', rating: 5, comment: '' });
                         }
                      }}
                    >Guardar Reseña</button>
                  </div>
                </div>
              </div>
            )}

            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {reviews.filter(r => !r.is_approved).length} pendientes de aprobación
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {reviews.length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Aún no has recibido reseñas de tus clientes.
                </div>
              ) : (
                reviews.map(r => (
                  <div key={r.id} className="card" style={{ padding: '1.25rem', border: `1px solid ${r.is_approved ? 'var(--border)' : 'var(--primary)'}`, background: r.is_approved ? 'var(--background)' : 'rgba(245,158,11,0.05)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--surface-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.75rem' }}>
                          {r.client_name.charAt(0)}
                        </div>
                        <div>
                          <p style={{ fontWeight: 800, margin: 0, fontSize: '0.875rem' }}>{r.client_name}</p>
                          <div style={{ display: 'flex', gap: '2px' }}>
                            {[1,2,3,4,5].map(star => <Star key={star} size={10} fill={star <= r.rating ? "var(--primary)" : "none"} color={star <= r.rating ? "var(--primary)" : "var(--text-muted)"} />)}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {new Date(r.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <p style={{ fontSize: '0.875rem', margin: '0 0 1rem 0', color: 'var(--text)' }}>"{r.comment || 'Sin comentario'}"</p>
                    <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                      <button 
                        onClick={async () => {
                          const { error } = await supabase.from('reviews').delete().eq('id', r.id);
                          if (!error) setReviews(reviews.filter(rev => rev.id !== r.id));
                        }}
                        className="btn btn-outline" 
                        style={{ fontSize: '0.7rem', padding: '0.4rem 0.8rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.2)' }}
                      >
                        Eliminar
                      </button>
                      <button 
                        onClick={async () => {
                           const { error } = await supabase.from('reviews').update({ is_approved: !r.is_approved }).eq('id', r.id);
                           if (!error) {
                             setReviews(reviews.map(rev => rev.id === r.id ? { ...rev, is_approved: !rev.is_approved } : rev));
                           }
                        }}
                        className="btn btn-primary" 
                        style={{ fontSize: '0.7rem', padding: '0.4rem 0.8rem', background: r.is_approved ? '#ef4444' : 'var(--primary)' }}
                      >
                        {r.is_approved ? 'Desaprobar' : 'Aprobar'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : activeTab === 'schedule' ? (

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Time Format Selector: 12h AM/PM vs 24h */}
            <div style={{
              padding: '1rem',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245,158,11,0.05)',
              border: '1px solid rgba(245,158,11,0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.7rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} color="var(--primary)" />
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>Formato de Hora del Negocio</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Elige cómo verás los horarios aquí y cómo los verán tus clientes al agendar citas.
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <button
                  type="button"
                  onClick={() => setLunchBreak({ ...lunchBreak, timeFormat: '12h' })}
                  style={{
                    padding: '0.7rem 0.75rem',
                    borderRadius: '10px',
                    border: lunchBreak.timeFormat === '12h' ? '2px solid var(--primary)' : '1px solid var(--border)',
                    background: lunchBreak.timeFormat === '12h' ? 'rgba(245,158,11,0.14)' : 'var(--background)',
                    color: lunchBreak.timeFormat === '12h' ? 'var(--text)' : 'var(--text-muted)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 900, fontSize: '0.84rem', color: lunchBreak.timeFormat === '12h' ? 'var(--primary)' : 'var(--text)' }}>
                    ☀️ 12 Horas (AM / PM)
                  </div>
                  <div style={{ fontSize: '0.7rem', marginTop: '0.15rem' }}>Ej: 9:00 AM – 7:00 PM</div>
                </button>
                <button
                  type="button"
                  onClick={() => setLunchBreak({ ...lunchBreak, timeFormat: '24h' })}
                  style={{
                    padding: '0.7rem 0.75rem',
                    borderRadius: '10px',
                    border: lunchBreak.timeFormat === '24h' ? '2px solid var(--primary)' : '1px solid var(--border)',
                    background: lunchBreak.timeFormat === '24h' ? 'rgba(245,158,11,0.14)' : 'var(--background)',
                    color: lunchBreak.timeFormat === '24h' ? 'var(--text)' : 'var(--text-muted)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 900, fontSize: '0.84rem', color: lunchBreak.timeFormat === '24h' ? 'var(--primary)' : 'var(--text)' }}>
                    🕒 24 Horas
                  </div>
                  <div style={{ fontSize: '0.7rem', marginTop: '0.15rem' }}>Ej: 09:00 – 19:00</div>
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 700, margin: 0 }}>Disponibilidad Semanal del Negocio</h3>
                {weeksSchedule.some((d) => !d.isOpen) && (
                  <button
                    type="button"
                    onClick={() => setWeeksSchedule((prev) => prev.map((d) => ({ ...d, isOpen: true })))}
                    style={{
                      padding: '0.35rem 0.7rem',
                      borderRadius: '999px',
                      border: '1px solid rgba(245,158,11,0.45)',
                      background: 'rgba(245,158,11,0.12)',
                      color: 'var(--primary)',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ✓ Abrir Lunes a Domingo
                  </button>
                )}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                Activa todos los días oficiales en que abre el local. Si un profesional tiene un día libre o medio día libre cada semana, configúralo abajo en <strong>Bloqueos y Días Libres</strong>.
              </p>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {weeksSchedule.map((item, idx) => {
                const { start: openVal, end: closeVal } = splitHoursRange(item.hours);
                return (
                <div key={item.day} style={{ 
                  display: 'flex', 
                  flexDirection: 'column',
                  gap: '0.65rem',
                  padding: '0.85rem 1rem', 
                  background: !item.isOpen ? 'rgba(239,68,68,0.05)' : 'var(--background)', 
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  opacity: item.isOpen ? 1 : 0.8
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer' }}>
                      <input 
                        type="checkbox" 
                        checked={item.isOpen} 
                        onChange={(e) => {
                          const newSchedule = [...weeksSchedule];
                          newSchedule[idx].isOpen = e.target.checked;
                          setWeeksSchedule(newSchedule);
                        }}
                        style={{ cursor: 'pointer', width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                      <span style={{ fontWeight: 700 }}>{item.day}</span>
                    </label>
                    {!item.isOpen ? (
                      <span style={{ color: 'var(--accent)', fontSize: '0.82rem', fontWeight: 700 }}>Cerrado</span>
                    ) : (
                      <span style={{ fontSize: '0.74rem', color: 'var(--primary)', fontWeight: 800 }}>
                        {formatTimeDisplay(openVal, lunchBreak.timeFormat)} – {formatTimeDisplay(closeVal, lunchBreak.timeFormat)}
                      </span>
                    )}
                  </div>
                  
                  {item.isOpen && (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.65rem', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>ABRE</label>
                        <TimeInputPicker
                          compact
                          format={lunchBreak.timeFormat}
                          value={openVal}
                          onChange={(nextStart) => {
                            const newSchedule = [...weeksSchedule];
                            newSchedule[idx].hours = `${nextStart} - ${closeVal}`;
                            setWeeksSchedule(newSchedule);
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>CIERRA</label>
                        <TimeInputPicker
                          compact
                          format={lunchBreak.timeFormat}
                          value={closeVal}
                          onChange={(nextEnd) => {
                            const newSchedule = [...weeksSchedule];
                            newSchedule[idx].hours = `${openVal} - ${nextEnd}`;
                            setWeeksSchedule(newSchedule);
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>AGENDA HASTA (OPC.)</label>
                        <TimeInputPicker
                          compact
                          allowEmpty
                          format={lunchBreak.timeFormat}
                          value={item.booking_end_time || ''}
                          onChange={(nextLimit) => {
                            const newSchedule = [...weeksSchedule];
                            newSchedule[idx].booking_end_time = nextLimit;
                            setWeeksSchedule(newSchedule);
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                );
              })}
            </div>

            <div style={{ 
              padding: '1rem', 
              background: lunchBreak.enabled ? 'rgba(245,158,11,0.05)' : 'var(--background)', 
              borderRadius: 'var(--radius-md)', 
              border: `1px solid ${lunchBreak.enabled ? 'var(--primary)' : 'var(--border)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Coffee size={18} color={lunchBreak.enabled ? "var(--primary)" : "var(--text-muted)"} />
                  <span style={{ fontWeight: 700, fontSize: '0.875rem', textTransform: 'uppercase' }}>Descanso Almuerzo</span>
                </div>
                <input 
                  type="checkbox" 
                  checked={lunchBreak.enabled}
                  onChange={(e) => setLunchBreak({...lunchBreak, enabled: e.target.checked})}
                  style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                />
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>INICIO</label>
                  <TimeInputPicker
                    format={lunchBreak.timeFormat}
                    disabled={!lunchBreak.enabled}
                    value={lunchBreak.start}
                    onChange={(val) => setLunchBreak({ ...lunchBreak, start: val })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>FIN</label>
                  <TimeInputPicker
                    format={lunchBreak.timeFormat}
                    disabled={!lunchBreak.enabled}
                    value={lunchBreak.end}
                    onChange={(val) => setLunchBreak({ ...lunchBreak, end: val })}
                  />
                </div>
              </div>

              {(() => {
                const activeLunchDays = Array.isArray(lunchBreak.days) ? lunchBreak.days : [...ALL_WEEK_DAYS];
                const hasLunchOnDay = (day: string) =>
                  activeLunchDays.some((d) => normalizeDayKey(d) === normalizeDayKey(day));
                const toggleLunchDay = (day: string, shouldHaveLunch: boolean) => {
                  const filtered = activeLunchDays.filter((d) => normalizeDayKey(d) !== normalizeDayKey(day));
                  const nextDays = shouldHaveLunch
                    ? ALL_WEEK_DAYS.filter((wd) => wd === day || filtered.some((f) => normalizeDayKey(f) === normalizeDayKey(wd)))
                    : filtered;
                  setLunchBreak({ ...lunchBreak, days: [...nextDays] });
                };

                const excludeSaturday = !hasLunchOnDay('Sábado');
                const excludeSunday = !hasLunchOnDay('Domingo');
                const orderedActiveDays = ALL_WEEK_DAYS.filter((d) => hasLunchOnDay(d));
                const isOnlyMonToFri =
                  orderedActiveDays.length === 5 &&
                  WEEKDAYS_ONLY.every((wd) => orderedActiveDays.includes(wd as any));
                const continuousWeekend: string[] = [];
                if (excludeSaturday) continuousWeekend.push('Sábado');
                if (excludeSunday) continuousWeekend.push('Domingo');

                return (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.55rem',
                        opacity: lunchBreak.enabled ? 1 : 0.45,
                        pointerEvents: lunchBreak.enabled ? 'auto' : 'none',
                        paddingTop: '0.35rem',
                        borderTop: '1px dashed var(--border)',
                      }}
                    >
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        Horario corrido (sin descanso)
                      </span>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.5rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1px solid ${excludeSaturday ? 'var(--primary)' : 'var(--border)'}`,
                            background: excludeSaturday ? 'rgba(245,158,11,0.12)' : 'var(--surface)',
                            color: excludeSaturday ? 'var(--text)' : 'var(--text-muted)',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            flex: '1 1 200px',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={excludeSaturday}
                            disabled={!lunchBreak.enabled}
                            onChange={(e) => toggleLunchDay('Sábado', !e.target.checked)}
                            style={{ cursor: 'pointer', accentColor: 'var(--primary)', width: '16px', height: '16px' }}
                          />
                          <span>Sábados corrido (sin descanso)</span>
                        </label>

                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.5rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1px solid ${excludeSunday ? 'var(--primary)' : 'var(--border)'}`,
                            background: excludeSunday ? 'rgba(245,158,11,0.12)' : 'var(--surface)',
                            color: excludeSunday ? 'var(--text)' : 'var(--text-muted)',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            flex: '1 1 200px',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={excludeSunday}
                            disabled={!lunchBreak.enabled}
                            onChange={(e) => toggleLunchDay('Domingo', !e.target.checked)}
                            style={{ cursor: 'pointer', accentColor: 'var(--primary)', width: '16px', height: '16px' }}
                          />
                          <span>Domingos corrido (sin descanso)</span>
                        </label>
                      </div>

                      <div style={{ marginTop: '0.25rem' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
                          Días en los que SÍ aplica el descanso (toca para activar/quitar):
                        </span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                          {ALL_WEEK_DAYS.map((day) => {
                            const active = hasLunchOnDay(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                disabled={!lunchBreak.enabled}
                                onClick={() => toggleLunchDay(day, !active)}
                                style={{
                                  padding: '0.35rem 0.65rem',
                                  borderRadius: '999px',
                                  border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                                  background: active ? 'rgba(245,158,11,0.18)' : 'var(--background)',
                                  color: active ? 'var(--primary)' : 'var(--text-muted)',
                                  fontSize: '0.75rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  textDecoration: active ? 'none' : 'line-through',
                                }}
                              >
                                {DAY_SHORT_LABELS[day] || day}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
                      {!lunchBreak.enabled
                        ? 'Descanso de almuerzo desactivado.'
                        : orderedActiveDays.length === 0
                          ? 'Ningún día marcado con descanso: todos los días laborables trabajan horario corrido.'
                          : isOnlyMonToFri
                            ? `Bloqueo automático de ${formatTimeDisplay(lunchBreak.start, lunchBreak.timeFormat)} a ${formatTimeDisplay(lunchBreak.end, lunchBreak.timeFormat)} de Lunes a Viernes (Sábado y Domingo horario corrido).`
                            : `Bloqueo automático de ${formatTimeDisplay(lunchBreak.start, lunchBreak.timeFormat)} a ${formatTimeDisplay(lunchBreak.end, lunchBreak.timeFormat)} en: ${orderedActiveDays.join(', ')}${continuousWeekend.length > 0 ? ` (${continuousWeekend.join(' y ')} horario corrido)` : ''}.`}
                    </p>
                  </>
                );
              })()}
            </div>

            {/* Bloqueos Especiales y Días Libres (por negocio o por profesional, puntual o semanal) */}
            <div
              style={{
                padding: '1.1rem',
                background: 'rgba(239,68,68,0.04)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(239,68,68,0.28)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.95rem',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 850, fontSize: '0.92rem', color: '#fca5a5', textTransform: 'uppercase' }}>
                  <Lock size={16} color="#f87171" /> Bloquear Días Feriados, Días Libres o Medio Día
                </div>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: '0.25rem 0 0', lineHeight: 1.4 }}>
                  Aplica un bloqueo a <strong>todo el negocio</strong> (feriados, cierre general) o a un <strong>profesional específico</strong> (día libre o medio día). Elige si es una sola fecha o si se repite todas las semanas.
                </p>
              </div>

              {/* Target Scope: Entire Business vs Specific Professional */}
              {serviceStaff.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>
                    ¿A quién aplica este bloqueo / día libre?
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <button
                      type="button"
                      onClick={() => setBlockDraft({ ...blockDraft, staffId: '' })}
                      style={{
                        padding: '0.45rem 0.75rem',
                        borderRadius: '999px',
                        border: blockDraft.staffId === '' ? '1.5px solid #f87171' : '1px solid var(--border)',
                        background: blockDraft.staffId === '' ? 'rgba(239,68,68,0.16)' : 'var(--surface)',
                        color: blockDraft.staffId === '' ? '#fecaca' : 'var(--text)',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <Building size={13} /> Todo el negocio
                    </button>
                    {serviceStaff.map((pro) => {
                      const active = blockDraft.staffId === pro.id;
                      return (
                        <button
                          key={pro.id}
                          type="button"
                          onClick={() => setBlockDraft({ ...blockDraft, staffId: pro.id })}
                          style={{
                            padding: '0.42rem 0.75rem 0.42rem 0.45rem',
                            borderRadius: '999px',
                            border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                            background: active ? 'rgba(245,158,11,0.16)' : 'var(--surface)',
                            color: active ? 'var(--primary)' : 'var(--text)',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.38rem',
                            opacity: pro.isActive ? 1 : 0.65,
                          }}
                        >
                          {pro.imageUrl ? (
                            <img src={pro.imageUrl} alt={pro.name} style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover' }} />
                          ) : (
                            <span style={{ width: '18px', height: '18px', borderRadius: '50%', background: active ? 'var(--primary)' : 'rgba(255,255,255,0.14)', color: active ? '#000' : 'var(--text)', fontSize: '0.62rem', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                              {pro.name.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span>{pro.name}</span>
                          {pro.isTitular && serviceStaff.length > 1 && <span style={{ fontSize: '0.62rem' }}>★</span>}
                        </button>
                      );
                    })}
                  </div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {blockDraft.staffId === ''
                      ? 'Cerrará las citas para todo el negocio en el horario elegido.'
                      : `Solo bloqueará la agenda de ${serviceStaff.find((s) => s.id === blockDraft.staffId)?.name || 'este profesional'}. Los demás seguirán disponibles.`}
                  </span>
                </div>
              )}

              {/* Frequency Toggle: Recurring Weekly Checkbox vs Single Specific Date */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                  padding: '0.65rem 0.8rem',
                  borderRadius: '10px',
                  border: blockDraft.repeatWeekly ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                  background: blockDraft.repeatWeekly ? 'rgba(245,158,11,0.1)' : 'var(--surface)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={blockDraft.repeatWeekly}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const syncedDow = getDayOfWeekFromDateStr(blockDraft.date) ?? blockDraft.dayOfWeek;
                    setBlockDraft({ ...blockDraft, repeatWeekly: checked, dayOfWeek: syncedDow });
                  }}
                  style={{ marginTop: '2px', width: '17px', height: '17px', accentColor: 'var(--primary)', cursor: 'pointer', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: blockDraft.repeatWeekly ? 'var(--primary)' : 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Repeat size={14} /> Repetir todas las semanas (día libre semanal fijo)
                  </div>
                  <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)', marginTop: '0.12rem' }}>
                    Déjalo sin marcar si es un solo día específico (como un feriado o diligencia puntual).
                  </div>
                </div>
              </label>

              {/* Weekday Selector (when repeatWeekly) OR Specific Date Picker (when single date) */}
              {blockDraft.repeatWeekly ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase' }}>
                    DÍA DE LA SEMANA QUE SE REPITE
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {WEEKDAY_ORDER_MON_FIRST.map((dow) => {
                      const active = blockDraft.dayOfWeek === dow;
                      return (
                        <button
                          key={dow}
                          type="button"
                          onClick={() => setBlockDraft({ ...blockDraft, dayOfWeek: dow })}
                          style={{
                            padding: '0.45rem 0.72rem',
                            borderRadius: '999px',
                            border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                            background: active ? 'rgba(245,158,11,0.18)' : 'var(--surface)',
                            color: active ? 'var(--primary)' : 'var(--text-muted)',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          {WEEKDAY_SHORT_ES[dow]}
                        </button>
                      );
                    })}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 700 }}>
                    🔁 Se aplicará automáticamente todos los {WEEKDAY_NAMES_ES[blockDraft.dayOfWeek]}.
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'flex-end' }}>
                  <div style={{ flex: '1 1 170px' }}>
                    <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>FECHA ESPECÍFICA A BLOQUEAR</label>
                    <input
                      type="date"
                      min={getTodayLocalDateStr()}
                      value={blockDraft.date}
                      onChange={(e) => {
                        const val = e.target.value;
                        const dow = getDayOfWeekFromDateStr(val);
                        setBlockDraft({ ...blockDraft, date: val, ...(dow !== null ? { dayOfWeek: dow } : {}) });
                      }}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.7rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        color: 'var(--text)',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        const t = getTodayLocalDateStr();
                        setBlockDraft({ ...blockDraft, date: t, dayOfWeek: getDayOfWeekFromDateStr(t) ?? blockDraft.dayOfWeek });
                      }}
                      style={{
                        padding: '0.55rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        border: blockDraft.date === getTodayLocalDateStr() ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                        background: blockDraft.date === getTodayLocalDateStr() ? 'rgba(245,158,11,0.14)' : 'var(--surface)',
                        color: blockDraft.date === getTodayLocalDateStr() ? 'var(--primary)' : 'var(--text-muted)',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 1);
                        const tom = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                        setBlockDraft({ ...blockDraft, date: tom, dayOfWeek: d.getDay() });
                      }}
                      style={{
                        padding: '0.55rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                        color: 'var(--text-muted)',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Mañana
                    </button>
                  </div>
                </div>
              )}

              {/* Block Type Presets */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: '0.45rem' }}>
                {[
                  { id: 'all_day' as const, label: '⛔ Día completo', sub: 'Feriado o día libre completo' },
                  { id: 'morning' as const, label: '☀️ Medio día (Mañana)', sub: 'Hasta 12:00 PM' },
                  { id: 'afternoon' as const, label: '🌆 Medio día (Tarde)', sub: 'Desde 12:00 PM' },
                  { id: 'range' as const, label: '🕒 Rango de horas', sub: 'Elegir inicio y fin' },
                ].map((opt) => {
                  const active = blockDraft.mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setBlockDraft({
                          ...blockDraft,
                          mode: opt.id,
                          start: opt.id === 'afternoon' ? '12:00' : opt.id === 'morning' ? '00:00' : blockDraft.start,
                          end: opt.id === 'afternoon' ? '23:59' : opt.id === 'morning' ? '12:00' : blockDraft.end,
                        })
                      }
                      style={{
                        padding: '0.55rem 0.6rem',
                        borderRadius: '10px',
                        border: active ? '1.5px solid #f87171' : '1px solid var(--border)',
                        background: active ? 'rgba(239,68,68,0.14)' : 'var(--surface)',
                        color: active ? '#fecaca' : 'var(--text)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.76rem', fontWeight: 800 }}>{opt.label}</div>
                      <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{opt.sub}</div>
                    </button>
                  );
                })}
              </div>

              {blockDraft.mode === 'range' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>DESDE</label>
                    <TimeInputPicker
                      format={lunchBreak.timeFormat}
                      value={blockDraft.start}
                      onChange={(val) => setBlockDraft({ ...blockDraft, start: val })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>HASTA</label>
                    <TimeInputPicker
                      format={lunchBreak.timeFormat}
                      value={blockDraft.end}
                      onChange={(val) => setBlockDraft({ ...blockDraft, end: val })}
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder={blockDraft.repeatWeekly ? 'Motivo opcional (Ej: Día libre semanal, Medio día libre...)' : 'Motivo opcional (Ej: Día feriado, Remodelación, Diligencia...)'}
                  value={blockDraft.reason}
                  onChange={(e) => setBlockDraft({ ...blockDraft, reason: e.target.value })}
                  style={{
                    flex: '1 1 220px',
                    padding: '0.58rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    fontSize: '0.82rem',
                  }}
                />
                <button
                  type="button"
                  disabled={isSavingBlock || (!blockDraft.repeatWeekly && !blockDraft.date)}
                  onClick={async () => {
                    if (!blockDraft.repeatWeekly && !blockDraft.date) return;
                    const isAllDay = blockDraft.mode === 'all_day';
                    const startVal = blockDraft.mode === 'afternoon' ? '12:00' : blockDraft.mode === 'morning' ? '00:00' : blockDraft.start;
                    const endVal = blockDraft.mode === 'afternoon' ? '23:59' : blockDraft.mode === 'morning' ? '12:00' : blockDraft.end;
                    if (!isAllDay && startVal >= endVal) {
                      alert('La hora "Hasta" debe ser mayor que la hora "Desde".');
                      return;
                    }
                    const newSlot: BlockedTimeSlot = {
                      id: `blk-${Date.now()}`,
                      ...(blockDraft.repeatWeekly
                        ? { repeatWeekly: true, dayOfWeek: blockDraft.dayOfWeek }
                        : { date: blockDraft.date, repeatWeekly: false }),
                      allDay: isAllDay,
                      start: isAllDay ? undefined : startVal,
                      end: isAllDay ? undefined : endVal,
                      reason: blockDraft.reason.trim(),
                      staffId: blockDraft.staffId || null,
                    };
                    const nextBlocked = resolveBlockedSlots({
                      blockedSlots: [...(lunchBreak.blockedSlots || []), newSlot],
                    });
                    const nextLunchBreak = { ...lunchBreak, blockedSlots: nextBlocked };
                    setLunchBreak(nextLunchBreak);
                    setBlockDraft({ ...blockDraft, reason: '' });
                    if (tenantId) {
                      setIsSavingBlock(true);
                      try {
                        await supabase.from('tenants').update({ lunch_break: nextLunchBreak }).eq('id', tenantId);
                      } catch (err) {
                        console.warn('Error saving blocked slot:', err);
                      } finally {
                        setIsSavingBlock(false);
                      }
                    }
                  }}
                  style={{
                    padding: '0.62rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid rgba(239,68,68,0.55)',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '0.8rem',
                    fontWeight: 900,
                    cursor: isSavingBlock ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Plus size={15} /> {isSavingBlock ? 'Guardando...' : 'Guardar Bloqueo'}
                </button>
              </div>

              {/* Active Blocked Slots List */}
              {(() => {
                const todayKey = getTodayLocalDateStr();
                const activeBlocks = (lunchBreak.blockedSlots || []).filter(
                  (b) => b.repeatWeekly || (b.date && b.date >= todayKey)
                );
                if (activeBlocks.length === 0) {
                  return (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', padding: '0.5rem 0.65rem', borderRadius: '8px', background: 'rgba(255,255,255,0.02)', border: '1px dashed var(--border)' }}>
                      No tienes bloqueos ni días libres especiales activos. Todos tus horarios oficiales están abiertos.
                    </div>
                  );
                }
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#fca5a5', textTransform: 'uppercase' }}>
                      Bloqueos y días libres activos ({activeBlocks.length})
                    </div>
                    {activeBlocks.map((blk) => {
                      const isWeekly = Boolean(blk.repeatWeekly);
                      const whenLabel = isWeekly
                        ? `Todos los ${WEEKDAY_NAMES_ES[blk.dayOfWeek ?? 0]}`
                        : (() => {
                            const [by, bm, bd] = (blk.date || todayKey).split('-').map(Number);
                            return new Date(by, bm - 1, bd).toLocaleDateString('es-ES', {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            });
                          })();
                      const rangeLabel = blk.allDay
                        ? 'Día completo'
                        : blk.start === '00:00' && blk.end === '12:00'
                        ? 'Medio día (Mañana)'
                        : blk.start === '12:00' && blk.end === '23:59'
                        ? 'Medio día (Tarde)'
                        : `${formatTimeDisplay(blk.start || '12:00', lunchBreak.timeFormat)} – ${formatTimeDisplay(blk.end || '23:59', lunchBreak.timeFormat)}`;
                      const staffObj = blk.staffId ? serviceStaff.find((s) => s.id === blk.staffId) : null;
                      return (
                        <div
                          key={blk.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.6rem',
                            padding: '0.65rem 0.78rem',
                            borderRadius: '10px',
                            background: 'var(--surface)',
                            border: isWeekly ? '1px solid rgba(245,158,11,0.4)' : '1px solid rgba(239,68,68,0.35)',
                          }}
                        >
                          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontSize: '0.65rem',
                                  fontWeight: 900,
                                  padding: '0.12rem 0.45rem',
                                  borderRadius: '999px',
                                  background: blk.staffId ? 'rgba(245,158,11,0.16)' : 'rgba(239,68,68,0.16)',
                                  color: blk.staffId ? 'var(--primary)' : '#fca5a5',
                                  border: blk.staffId ? '1px solid rgba(245,158,11,0.38)' : '1px solid rgba(239,68,68,0.38)',
                                }}
                              >
                                {blk.staffId ? `👤 ${staffObj?.name || 'Profesional'}` : '🏢 Todo el negocio'}
                              </span>
                              {isWeekly && (
                                <span
                                  style={{
                                    fontSize: '0.63rem',
                                    fontWeight: 900,
                                    padding: '0.12rem 0.45rem',
                                    borderRadius: '999px',
                                    background: 'rgba(99,102,241,0.16)',
                                    color: '#c7d2fe',
                                    border: '1px solid rgba(99,102,241,0.35)',
                                  }}
                                >
                                  🔁 Semanal
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text)', textTransform: isWeekly ? 'none' : 'capitalize' }}>
                              {whenLabel} · <span style={{ color: '#f87171' }}>{rangeLabel}</span>
                            </div>
                            {blk.reason && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {blk.reason}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextBlocked = (lunchBreak.blockedSlots || []).filter((x) => x.id !== blk.id);
                              const nextLunchBreak = { ...lunchBreak, blockedSlots: nextBlocked };
                              setLunchBreak(nextLunchBreak);
                              if (tenantId) {
                                await supabase.from('tenants').update({ lunch_break: nextLunchBreak }).eq('id', tenantId);
                              }
                            }}
                            style={{
                              background: 'rgba(239,68,68,0.1)',
                              border: '1px solid rgba(239,68,68,0.3)',
                              color: '#f87171',
                              borderRadius: '8px',
                              padding: '0.35rem',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                            title="Quitar bloqueo"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        ) : activeTab === 'banks' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 850, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Landmark size={22} color="var(--primary)" /> Cuentas Bancarias para Transferencias
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem', marginBottom: 0 }}>
                Registra las cuentas donde recibes transferencias. Cuando elijas <strong>📲 TRANSF.</strong> al cobrar un servicio o venta, podrás enviarle los datos y el monto exacto al cliente por WhatsApp o copiarlos en 1 toque.
              </p>
            </div>

            {/* Formulario para agregar cuenta */}
            <div
              style={{
                padding: '1.15rem',
                background: 'var(--background)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--primary)', textTransform: 'uppercase' }}>
                + Agregar Cuenta Bancaria
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    BANCO *
                  </label>
                  <input
                    list="miturno-bank-presets-settings"
                    value={newBankAccount.bankName}
                    onChange={(e) => setNewBankAccount({ ...newBankAccount, bankName: e.target.value })}
                    placeholder="Ej: Banreservas, Popular, BHD..."
                    className="input"
                    style={{ width: '100%' }}
                  />
                  <datalist id="miturno-bank-presets-settings">
                    {POPULAR_BANK_PRESETS.map((bank) => (
                      <option key={bank} value={bank} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    TIPO DE CUENTA
                  </label>
                  <select
                    value={newBankAccount.accountType}
                    onChange={(e) => setNewBankAccount({ ...newBankAccount, accountType: e.target.value })}
                    className="input"
                    style={{ width: '100%' }}
                  >
                    {ACCOUNT_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    NÚMERO DE CUENTA *
                  </label>
                  <input
                    type="text"
                    value={newBankAccount.accountNumber}
                    onChange={(e) => setNewBankAccount({ ...newBankAccount, accountNumber: e.target.value })}
                    placeholder="Ej: 960-123456-7"
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    TITULAR DE LA CUENTA
                  </label>
                  <input
                    type="text"
                    value={newBankAccount.holderName}
                    onChange={(e) => setNewBankAccount({ ...newBankAccount, holderName: e.target.value })}
                    placeholder="Nombre del titular o negocio"
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    CÉDULA / RNC (OPCIONAL)
                  </label>
                  <input
                    type="text"
                    value={newBankAccount.idDocument}
                    onChange={(e) => setNewBankAccount({ ...newBankAccount, idDocument: e.target.value })}
                    placeholder="Ej: 001-1234567-8"
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
                    NOTA ADICIONAL (OPCIONAL)
                  </label>
                  <input
                    type="text"
                    value={newBankAccount.notes}
                    onChange={(e) => setNewBankAccount({ ...newBankAccount, notes: e.target.value })}
                    placeholder="Ej: Enviar comprobante por WhatsApp"
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  if (!newBankAccount.bankName.trim() || !newBankAccount.accountNumber.trim()) {
                    alert('Ingresa el nombre del banco y el número de cuenta.');
                    return;
                  }
                  const next: BankAccount[] = [
                    ...bankAccounts,
                    {
                      id: `bank-${Date.now()}`,
                      bankName: newBankAccount.bankName.trim(),
                      accountType: newBankAccount.accountType.trim() || 'Cuenta de Ahorros',
                      accountNumber: newBankAccount.accountNumber.trim(),
                      holderName: newBankAccount.holderName.trim(),
                      idDocument: newBankAccount.idDocument.trim(),
                      notes: newBankAccount.notes.trim(),
                    },
                  ];
                  setBankAccounts(next);
                  await saveBankAccountsForTenant(tenantId, next);
                  setNewBankAccount({
                    bankName: 'Banreservas',
                    accountType: 'Cuenta de Ahorros',
                    accountNumber: '',
                    holderName: '',
                    idDocument: '',
                    notes: '',
                  });
                }}
                style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.1rem', fontWeight: 800 }}
              >
                <Plus size={16} /> Agregar Cuenta
              </button>
            </div>

            {/* Lista de cuentas guardadas */}
            {bankAccounts.length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border)', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Todavía no tienes cuentas registradas. Agrega tu cuenta de Banreservas, Popular, BHD o Qik arriba.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {bankAccounts.map((acc) => {
                  const isCopied = copiedBankId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      style={{
                        padding: '1rem',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border)',
                        background: 'var(--background)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.65rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span>{acc.bankName}</span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '999px', background: 'rgba(245,158,11,0.12)', color: 'var(--primary)' }}>
                              {acc.accountType}
                            </span>
                          </div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--primary)', marginTop: '0.2rem' }}>
                            {acc.accountNumber}
                          </div>
                          {(acc.holderName || acc.idDocument) && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                              {acc.holderName}
                              {acc.holderName && acc.idDocument ? ' • ' : ''}
                              {acc.idDocument ? `Cédula/RNC: ${acc.idDocument}` : ''}
                            </div>
                          )}
                          {acc.notes && (
                            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.15rem', fontStyle: 'italic' }}>
                              Nota: {acc.notes}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`¿Eliminar la cuenta de ${acc.bankName}?`)) return;
                            const next = bankAccounts.filter((b) => b.id !== acc.id);
                            setBankAccounts(next);
                            await saveBankAccountsForTenant(tenantId, next);
                          }}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.25rem' }}
                          title="Eliminar cuenta"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => {
                            const msg = formatBankAccountMessage(acc, { businessName: brand.name });
                            openWhatsAppWithText(msg);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.8rem',
                            borderRadius: '8px',
                            border: '1px solid rgba(34,197,94,0.45)',
                            background: 'rgba(34,197,94,0.12)',
                            color: '#4ade80',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          <MessageCircle size={14} /> Probar por WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const msg = formatBankAccountMessage(acc, { businessName: brand.name });
                            await copyOrShareText(msg, 'copy');
                            setCopiedBankId(acc.id);
                            window.setTimeout(() => setCopiedBankId((p) => (p === acc.id ? null : p)), 2200);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.8rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface)',
                            color: isCopied ? '#10b981' : 'var(--text)',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          {isCopied ? <Check size={14} /> : <Copy size={14} />}
                          {isCopied ? '¡Copiada!' : 'Copiar texto'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const msg = formatBankAccountMessage(acc, { businessName: brand.name });
                            await copyOrShareText(msg, 'share', `Cuenta ${acc.bankName}`);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.8rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface)',
                            color: 'var(--text)',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          <Share2 size={14} /> Compartir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'promotions' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 850, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Megaphone size={22} color="var(--primary)" /> Publicidad & Patrocinadores en Sala de Espera
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                Configura promociones de tu propio negocio o vende espacios publicitarios a comercios aliados para que aparezcan bajo el cronómetro de tus clientes.
              </p>
            </div>

            {tenantPlan === 'Free' ? (
              <div style={{ 
                padding: '2.5rem 1.5rem', 
                background: 'linear-gradient(135deg, rgba(245,158,11,0.08) 0%, rgba(24,24,27,0.6) 100%)', 
                borderRadius: 'var(--radius-lg)', 
                border: '1px solid rgba(245,158,11,0.3)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1rem'
              }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '16px', background: 'rgba(245,158,11,0.15)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lock size={28} />
                </div>
                <div style={{ maxWidth: '480px' }}>
                  <h4 style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: '0.5rem' }}>
                    Módulo de Anuncios y Patrocinadores Locales (Marca Blanca)
                  </h4>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Monetiza el tiempo de espera de tus clientes. Coloca tarjetas promocionales con enlaces a WhatsApp o tiendas de negocios aliados (cafés, gimnasios, locales vecinos) directamente en la pantalla del turno en vivo.
                  </p>
                </div>
                <div style={{ padding: '0.75rem 1.25rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  🔒 Exclusivo para suscriptores de planes <span style={{ color: 'var(--primary)', fontWeight: 800 }}>Professional</span> y <span style={{ color: 'var(--primary)', fontWeight: 800 }}>Multi-Negocios</span>.
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                {/* White-Label: Platform Ads Toggle */}
                <div style={{ 
                  padding: '1.25rem', 
                  background: 'var(--background)', 
                  borderRadius: 'var(--radius-md)', 
                  border: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem'
                }}>
                  <div>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, margin: 0 }}>Anuncios Generales de Mi Turno en Sala de Espera</h4>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0.25rem 0 0' }}>
                      {showGlobalAds 
                        ? 'Actualmente tus clientes pueden ver anuncios o promociones globales si no tienes promociones propias activas.'
                        : 'Marca blanca activada: no se mostrarán anuncios globales de Mi Turno en tu sala de espera.'}
                    </p>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                    <input 
                      type="checkbox"
                      checked={showGlobalAds}
                      onChange={(e) => setShowGlobalAds(e.target.checked)}
                      style={{ width: '20px', height: '20px', accentColor: 'var(--primary)' }}
                    />
                  </label>
                </div>

                {/* Custom Promotions List */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div>
                      <h4 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>Mis Tarjetas Promocionales (Máximo 3)</h4>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                        {customPromotions.length}/3 promociones añadidas
                      </p>
                    </div>
                    {customPromotions.length < 3 && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          const newPromo: CustomPromotion = {
                            id: crypto.randomUUID(),
                            title: '',
                            subtitle: '',
                            badge: 'PROMO LOCAL',
                            link: '',
                            image_url: '',
                            is_active: true
                          };
                          setCustomPromotions([...customPromotions, newPromo]);
                        }}
                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                      >
                        <Plus size={16} /> Añadir Tarjeta
                      </button>
                    )}
                  </div>

                  {customPromotions.length === 0 ? (
                    <div style={{ 
                      padding: '2.5rem 1rem', 
                      textAlign: 'center', 
                      background: 'var(--background)', 
                      borderRadius: 'var(--radius-md)', 
                      border: '1px dashed var(--border)', 
                      color: 'var(--text-muted)' 
                    }}>
                      <Megaphone size={32} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
                      <p style={{ fontWeight: 700, margin: 0 }}>No tienes promociones configuradas</p>
                      <p style={{ fontSize: '0.8rem', margin: '0.25rem 0 1rem' }}>
                        Añade hasta 3 promociones de aliados comerciales o descuentos de tu local para mostrar a tus clientes en cola.
                      </p>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => {
                          const newPromo: CustomPromotion = {
                            id: crypto.randomUUID(),
                            title: '',
                            subtitle: '',
                            badge: 'PROMO LOCAL',
                            link: '',
                            image_url: '',
                            is_active: true
                          };
                          setCustomPromotions([newPromo]);
                        }}
                        style={{ fontSize: '0.8rem' }}
                      >
                        <Plus size={14} /> Crear mi primera promoción
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {customPromotions.map((promo, idx) => (
                        <div 
                          key={promo.id}
                          style={{
                            padding: '1.25rem',
                            background: 'var(--background)',
                            borderRadius: 'var(--radius-md)',
                            border: '1px solid var(--border)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--primary)' }}>
                                Promo #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...customPromotions];
                                  updated[idx].is_active = !updated[idx].is_active;
                                  setCustomPromotions(updated);
                                }}
                                style={{
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '999px',
                                  border: 'none',
                                  cursor: 'pointer',
                                  background: promo.is_active ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.05)',
                                  color: promo.is_active ? '#10b981' : 'var(--text-muted)'
                                }}
                              >
                                {promo.is_active ? '● ACTIVA' : 'PAUSADA'}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomPromotions(customPromotions.filter((_, i) => i !== idx));
                              }}
                              style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                              title="Eliminar Promoción"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '0.75rem' }}>
                            <div>
                              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>TÍTULO DE LA PROMOCIÓN</label>
                              <input
                                type="text"
                                placeholder="Ej: 15% OFF en Café Barista con tu turno"
                                value={promo.title}
                                onChange={(e) => {
                                  const updated = [...customPromotions];
                                  updated[idx].title = e.target.value;
                                  setCustomPromotions(updated);
                                }}
                                style={{ width: '100%', padding: '0.55rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                              />
                            </div>
                            <div>
                              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>BADGE / ETIQUETA</label>
                              <input
                                type="text"
                                placeholder="PROMO, 2x1, SOCIO..."
                                value={promo.badge}
                                onChange={(e) => {
                                  const updated = [...customPromotions];
                                  updated[idx].badge = e.target.value;
                                  setCustomPromotions(updated);
                                }}
                                style={{ width: '100%', padding: '0.55rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                              />
                            </div>
                          </div>

                          <div>
                            <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>SUBTÍTULO / INSTRUCCIONES (OPCIONAL)</label>
                            <input
                              type="text"
                              placeholder="Ej: Muestra tu ticket Mi Turno al ordenar en caja"
                              value={promo.subtitle || ''}
                              onChange={(e) => {
                                const updated = [...customPromotions];
                                updated[idx].subtitle = e.target.value;
                                setCustomPromotions(updated);
                              }}
                              style={{ width: '100%', padding: '0.55rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                            />
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                            <div>
                              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>ENLACE WEB O WHATSAPP</label>
                              <input
                                type="url"
                                placeholder="https://wa.me/... o https://..."
                                value={promo.link || ''}
                                onChange={(e) => {
                                  const updated = [...customPromotions];
                                  updated[idx].link = e.target.value;
                                  setCustomPromotions(updated);
                                }}
                                style={{ width: '100%', padding: '0.55rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                              />
                            </div>
                            <div>
                              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>URL IMAGEN O LOGO DEL PATROCINADOR</label>
                              <input
                                type="url"
                                placeholder="https://..."
                                value={promo.image_url || ''}
                                onChange={(e) => {
                                  const updated = [...customPromotions];
                                  updated[idx].image_url = e.target.value;
                                  setCustomPromotions(updated);
                                }}
                                style={{ width: '100%', padding: '0.55rem', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div style={{ position: 'relative' }}>
        <button 
          className="btn btn-primary" 
          onClick={handleSave}
          disabled={isSaving}
          style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', padding: '1rem', width: '100%', opacity: isSaving ? 0.7 : 1 }}
        >
          <Save size={18} /> {isSaving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
        {showSaved && (
          <div style={{ 
            position: 'absolute', 
            top: '-50px', 
            left: '50%', 
            transform: 'translateX(-50%)',
            background: 'var(--success)',
            color: 'white',
            padding: '0.5rem 1rem',
            borderRadius: 'var(--radius-full)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.875rem',
            fontWeight: 600,
            boxShadow: '0 4px 12px rgba(16,185,129,0.3)',
            animation: 'fade-in-up 0.3s ease-out'
          }}>
            <CheckCircle2 size={16} /> ¡Configuración Guardada!
          </div>
        )}
      </div>
    </div>
  );
};

