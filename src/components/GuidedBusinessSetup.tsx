import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Chrome,
  Clock,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Plus,
  QrCode,
  Rocket,
  Scissors,
  Share2,
  Sparkles,
  Store,
  Trash2,
  User,
  Phone,
  Coffee,
  MapPin,
  Navigation,
  Palette,
  Camera,
  LogOut
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isGlobalAdminEmail } from '../lib/adminConfig';
import { compressImage, formatBytes } from '../lib/imageCompression';
import { parseCoordsFromMapUrl, buildGoogleMapsUrl } from '../lib/geoUtils';
import {
  BUSINESS_NICHE_PRESETS,
  StarterService,
  getPresetById,
  slugifyBusinessName
} from '../lib/businessPresets';
import { NicheIcon } from './ui/NicheIcon';
import { TimeInputPicker } from './TimeInputPicker';
import { TimeFormat, resolveTimeFormat } from '../lib/scheduleUtils';

type WizardService = StarterService & { priceMax?: number | null };

const BRAND_COLOR_PRESETS = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6', '#ef4444', '#06b6d4', '#f97316'];
const WEEKDAYS_LUNCH_DEFAULT = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
const ALL_WEEK_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

interface GuidedBusinessSetupProps {
  initialBusinessName?: string;
  initialNicheId?: string;
  onComplete: (tenantId: string, slug: string) => void;
  onBackToLanding: () => void;
  onSwitchToLogin: () => void;
}

interface DaySchedule {
  day: string;
  short: string;
  isOpen: boolean;
  hours: string;
}

const DEFAULT_DAYS: DaySchedule[] = [
  { day: 'Lunes', short: 'L', isOpen: true, hours: '09:00 - 19:00' },
  { day: 'Martes', short: 'M', isOpen: true, hours: '09:00 - 19:00' },
  { day: 'Miércoles', short: 'X', isOpen: true, hours: '09:00 - 19:00' },
  { day: 'Jueves', short: 'J', isOpen: true, hours: '09:00 - 19:00' },
  { day: 'Viernes', short: 'V', isOpen: true, hours: '09:00 - 19:00' },
  { day: 'Sábado', short: 'S', isOpen: true, hours: '09:00 - 19:00' },
  { day: 'Domingo', short: 'D', isOpen: false, hours: '09:00 - 15:00' }
];

const PREFILL_STORAGE_KEY = 'myturn_guided_prefill';
const DRAFT_STORAGE_KEY = 'myturn_guided_setup_draft';

export const GuidedBusinessSetup: React.FC<GuidedBusinessSetupProps> = ({
  initialBusinessName,
  initialNicheId,
  onComplete,
  onBackToLanding,
  onSwitchToLogin
}) => {
  // Recover prefill if coming back from Google OAuth
  const storedPrefill = (() => {
    try {
      const raw = localStorage.getItem(PREFILL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  // Recover in-progress draft (protects progress if mobile browser reloads when switching apps)
  const storedDraft = (() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const startNicheId = storedDraft?.nicheId || initialNicheId || storedPrefill?.nicheId || 'barberia';
  const startPreset = getPresetById(startNicheId);

  const initialRestoredStep: 1 | 2 | 3 | 4 | 5 =
    storedDraft?.step && storedDraft.step >= 1 && storedDraft.step <= 4 ? storedDraft.step : 1;

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(initialRestoredStep);
  const [initializingSession, setInitializingSession] = useState(true);

  // Step 1: Account State
  const [authUser, setAuthUser] = useState<any>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [existingBusinessName, setExistingBusinessName] = useState<string | null>(null);
  const [ownerFullName, setOwnerFullName] = useState<string>(storedDraft?.ownerFullName || '');
  const [email, setEmail] = useState<string>(storedDraft?.email || '');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  // Step 2: Business Identity & Full Branding State
  const [nicheId, setNicheId] = useState<string>(startNicheId);
  const [businessName, setBusinessName] = useState<string>(
    storedDraft?.businessName || initialBusinessName || storedPrefill?.businessName || ''
  );
  const [customSlug, setCustomSlug] = useState<string>(
    storedDraft?.customSlug || slugifyBusinessName(storedDraft?.businessName || initialBusinessName || storedPrefill?.businessName || '')
  );
  const [slugTouched, setSlugTouched] = useState<boolean>(Boolean(storedDraft?.slugTouched));
  const [professionalTitle, setProfessionalTitle] = useState<string>(
    storedDraft?.professionalTitle || startPreset.defaultProfessionalTitle
  );
  const [slogan, setSlogan] = useState<string>(
    storedDraft?.slogan || startPreset.defaultSlogan
  );
  const [brandColor, setBrandColor] = useState<string>(storedDraft?.brandColor || '#f59e0b');
  const [whatsappPhone, setWhatsappPhone] = useState<string>(storedDraft?.whatsappPhone || '');
  const [address, setAddress] = useState<string>(storedDraft?.address || '');
  const [mapUrl, setMapUrl] = useState<string>(storedDraft?.mapUrl || '');
  const [latitude, setLatitude] = useState<number | null>(storedDraft?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(storedDraft?.longitude ?? null);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>(storedDraft?.logoUrlInput || '');
  const [logoUrlInput, setLogoUrlInput] = useState<string>(storedDraft?.logoUrlInput || '');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>(storedDraft?.coverUrlInput || '');
  const [coverUrlInput, setCoverUrlInput] = useState<string>(storedDraft?.coverUrlInput || '');
  const [coverNotice, setCoverNotice] = useState<string | null>(null);
  const [staffPhotoFile, setStaffPhotoFile] = useState<File | null>(null);
  const [staffPhotoPreview, setStaffPhotoPreview] = useState<string>('');

  // Step 3: Services State
  const [services, setServices] = useState<WizardService[]>(
    Array.isArray(storedDraft?.services) && storedDraft.services.length > 0
      ? storedDraft.services
      : startPreset.services.map((s) => ({ ...s, enabled: true }))
  );

  // Step 4: Schedule & Lunch Break State
  const [openTime, setOpenTime] = useState<string>(storedDraft?.openTime || '09:00');
  const [closeTime, setCloseTime] = useState<string>(storedDraft?.closeTime || '19:00');
  const [scheduleDays, setScheduleDays] = useState<DaySchedule[]>(
    Array.isArray(storedDraft?.scheduleDays) && storedDraft.scheduleDays.length === 7
      ? storedDraft.scheduleDays
      : DEFAULT_DAYS
  );
  const [lunchBreak, setLunchBreak] = useState<{ start: string; end: string; enabled: boolean; days: string[]; timeFormat?: TimeFormat }>(
    storedDraft?.lunchBreak
      ? { ...storedDraft.lunchBreak, timeFormat: resolveTimeFormat(storedDraft.lunchBreak) }
      : {
          start: '13:00',
          end: '14:00',
          enabled: false,
          days: [...WEEKDAYS_LUNCH_DEFAULT],
          timeFormat: '12h'
        }
  );
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Auto-save wizard draft while in steps 1-4 so leaving the tab/app never loses work
  useEffect(() => {
    if (step === 5) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          step,
          nicheId,
          businessName,
          customSlug,
          slugTouched,
          ownerFullName,
          professionalTitle,
          slogan,
          brandColor,
          logoUrlInput,
          coverUrlInput,
          email,
          whatsappPhone,
          address,
          mapUrl,
          latitude,
          longitude,
          services,
          openTime,
          closeTime,
          scheduleDays,
          lunchBreak
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    step,
    nicheId,
    businessName,
    customSlug,
    slugTouched,
    ownerFullName,
    professionalTitle,
    slogan,
    brandColor,
    logoUrlInput,
    coverUrlInput,
    email,
    whatsappPhone,
    address,
    mapUrl,
    latitude,
    longitude,
    services,
    openTime,
    closeTime,
    scheduleDays,
    lunchBreak
  ]);

  // Step 5: Launch & Share State
  const [publishedSlug, setPublishedSlug] = useState('');
  const [messageTone, setMessageTone] = useState<'clasico' | 'promo' | 'cercano'>('clasico');
  const [customShareMessage, setCustomShareMessage] = useState('');
  const [copiedType, setCopiedType] = useState<'msg' | 'link' | null>(null);

  const activePreset = getPresetById(nicheId);
  const finalSlug = (customSlug || slugifyBusinessName(businessName) || 'mi-negocio').toLowerCase();
  const publicUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://miturno.me'}/${publishedSlug || finalSlug}`;

  // Sync slug automatically while untouched
  useEffect(() => {
    if (!slugTouched) {
      setCustomSlug(slugifyBusinessName(businessName));
    }
  }, [businessName, slugTouched]);

  // Build client broadcast message when step 5 or tone changes
  const buildClientMessage = (tone: 'clasico' | 'promo' | 'cercano', bizName: string, url: string) => {
    const cleanName = bizName.trim() || 'nuestro negocio';
    const emoji = activePreset.emoji || '✨';
    if (tone === 'promo') {
      return `¡Hola! ${emoji} Estrenamos sistema de citas online en *${cleanName}* para que no tengas que hacer fila ni esperar respuesta.\n\nReserva tu próximo turno en 15 segundos aquí:\n👉 ${url}\n\n¡Te esperamos con atención puntual y sin esperas! 🙌`;
    }
    if (tone === 'cercano') {
      return `¡Qué tal! 👋 Te aviso que ahora en *${cleanName}* puedes apartar tu cita directo desde tu celular y ver la fila en vivo antes de salir.\n\nGuarda mi enlace de citas aquí:\n👉 ${url}\n\n¡Cuando quieras pasar, reserva ahí mismo y te atiendo a tu hora! ${emoji}`;
    }
    return `¡Hola! 👋 Ya puedes agendar tu cita en *${cleanName}* sin hacer fila ni esperar respuesta por mensaje.\n\nSolo entra aquí, elige tu servicio y reserva tu hora en segundos:\n👉 ${url}\n\n¡Te esperamos! ${emoji}`;
  };

  useEffect(() => {
    if (step === 5) {
      setCustomShareMessage(buildClientMessage(messageTone, businessName, publicUrl));
    }
  }, [step, messageTone, publishedSlug]);

  // Check if user is already logged in (e.g., returning from Google OAuth)
  useEffect(() => {
    const checkSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setAuthUser(session.user);
          const metaName = session.user.user_metadata?.full_name || '';
          if (metaName && !ownerFullName) setOwnerFullName(metaName);
          if (session.user.phone && !whatsappPhone) setWhatsappPhone(session.user.phone);

          // Fetch existing linked tenant only for non-admin accounts.
          // Global Admins ALWAYS create a fresh new business so they never overwrite an existing tenant or inherit its appointments.
          const isAdminSession = isGlobalAdminEmail(session.user.email);
          const { data: userRow } = await supabase
            .from('users')
            .select('tenant_id, full_name, phone')
            .eq('id', session.user.id)
            .maybeSingle();

          if (!isAdminSession) {
            if (userRow?.full_name && !storedDraft?.ownerFullName) setOwnerFullName(userRow.full_name);
            if (userRow?.phone && !storedDraft?.whatsappPhone) setWhatsappPhone(userRow.phone);

            if (userRow?.tenant_id) {
              setTenantId(userRow.tenant_id);
              const { data: existingTenant } = await supabase
                .from('tenants')
                .select('name, slug')
                .eq('id', userRow.tenant_id)
                .maybeSingle();

              if (existingTenant) {
                if (existingTenant.name) {
                  setExistingBusinessName(existingTenant.name);
                }
                // Only prefill from DB if user didn't pass a fresher name or draft
                if (
                  !storedDraft?.businessName &&
                  !initialBusinessName &&
                  !storedPrefill?.businessName &&
                  existingTenant.name &&
                  !existingTenant.name.startsWith('Barbería de ') &&
                  !existingTenant.name.startsWith('Negocio de ')
                ) {
                  setBusinessName(existingTenant.name);
                }
              }
            }
          } else {
            // SuperAdmin creating a new business: ensure tenantId starts clean
            setTenantId(null);
            setExistingBusinessName(null);
          }
          // Skip Step 1 if already authenticated, but preserve restored Step 2/3/4
          setStep((prev) => (prev === 1 ? 2 : prev));
        }
      } catch (err) {
        console.warn('Session check in wizard:', err);
      } finally {
        setInitializingSession(false);
      }
    };
    checkSession();
  }, []);

  // Helper: create initial tenant row with 30-day Professional free trial via hardened server RPC
  const ensureTenantProvisioned = async (userObj: any, fallbackBizName: string): Promise<string> => {
    const baseName = fallbackBizName.trim() || `Negocio de ${ownerFullName.split(' ')[0] || 'Propietario'}`;
    const baseSlug = slugifyBusinessName(customSlug || baseName) || 'mi-negocio';

    // Preferred: server-verified SECURITY DEFINER RPC (safe under v66 RLS & trigger guards)
    const { data: rpcTenantId, error: rpcErr } = await supabase.rpc('provision_my_business', {
      p_name: baseName,
      p_slug: baseSlug,
      p_industry: activePreset.label,
      p_category: activePreset.category,
      p_professional_name: ownerFullName.trim() || userObj.user_metadata?.full_name || 'Propietario',
      p_professional_title: activePreset.defaultProfessionalTitle,
      p_slogan: activePreset.defaultSlogan,
      p_phone: whatsappPhone.trim() || null
    });

    if (!rpcErr && rpcTenantId) {
      return rpcTenantId as string;
    }

    // Fallback only if v66 migration has not yet been applied
    const isMissingRpc =
      rpcErr?.code === 'PGRST202' || rpcErr?.message?.toLowerCase().includes('provision_my_business');
    if (rpcErr && !isMissingRpc) {
      throw rpcErr;
    }

    const { data: existingUser } = await supabase
      .from('users')
      .select('tenant_id')
      .eq('id', userObj.id)
      .maybeSingle();

    if (existingUser?.tenant_id) {
      return existingUser.tenant_id;
    }

    const uniqueSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`;
    const trialExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const corePayload: any = {
      name: baseName,
      slug: uniqueSlug,
      category: activePreset.category,
      industry: activePreset.label,
      plan_id: 'Free',
      expiry_date: trialExpiry,
      professional_name: ownerFullName.trim() || userObj.user_metadata?.full_name || 'Propietario',
      professional_title: activePreset.defaultProfessionalTitle,
      slogan: activePreset.defaultSlogan,
      is_open: true,
      booking_mode: 'online'
    };

    let createdTenant: any = null;
    const attempt1 = await supabase
      .from('tenants')
      .insert({
        ...corePayload,
        owner: userObj.email,
        owner_email: userObj.email
      })
      .select()
      .single();

    if (attempt1.data) {
      createdTenant = attempt1.data;
    } else {
      const attempt2 = await supabase.from('tenants').insert(corePayload).select().single();
      if (attempt2.error) throw attempt2.error;
      createdTenant = attempt2.data;
    }

    const isAdmin = isGlobalAdminEmail(userObj.email);
    const { error: userErr } = await supabase.from('users').upsert({
      id: userObj.id,
      tenant_id: createdTenant.id,
      role: isAdmin ? 'superadmin' : 'owner',
      full_name: ownerFullName.trim() || userObj.user_metadata?.full_name || 'Propietario',
      phone: whatsappPhone.trim() || null
    });
    if (userErr) throw userErr;

    return createdTenant.id;
  };

  // Step 1A: Google 1-click Sign Up
  const handleGoogleStart = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      localStorage.setItem(
        PREFILL_STORAGE_KEY,
        JSON.stringify({
          businessName: businessName.trim(),
          nicheId
        })
      );
      localStorage.setItem('myturn_guided_setup_pending', 'true');
      localStorage.setItem('myturn_pending_barber_setup', 'true');
      localStorage.setItem('myturn_last_view', 'barber');

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo:
            window.location.hostname === 'localhost'
              ? window.location.origin
              : 'https://miturno.me/'
        }
      });
      if (error) throw error;
    } catch (err: any) {
      setAuthError(err.message || 'No pudimos conectar con Google. Intenta con tu correo.');
      setAuthLoading(false);
    }
  };

  // Step 1B: Email + Password Sign Up (zero invite code!)
  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!ownerFullName.trim()) {
      setAuthError('Escribe tu nombre para personalizar tu cuenta.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Tu contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setAuthLoading(true);
    try {
      localStorage.setItem('myturn_guided_setup_pending', 'true');
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: ownerFullName.trim()
          }
        }
      });

      if (signUpError) throw signUpError;

      if (authData.user) {
        setAuthUser(authData.user);
        if (authData.session) {
          const newTid = await ensureTenantProvisioned(authData.user, businessName);
          setTenantId(newTid);
          setStep(2);
        } else {
          // Email confirmation required by Supabase project settings
          setNeedsEmailConfirm(true);
        }
      }
    } catch (err: any) {
      console.error('Guided signup error:', err);
      if (err.message?.toLowerCase().includes('already registered')) {
        setAuthError('Este correo ya tiene una cuenta. Inicia sesión o usa otro correo.');
      } else {
        setAuthError(err.message || 'Ocurrió un error al crear tu cuenta.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  // Step 2: Handle Niche Selection (also loads matching starter services, title & slogan!)
  const handleSelectNiche = (id: string) => {
    const prevPreset = getPresetById(nicheId);
    const preset = getPresetById(id);
    setNicheId(id);
    setServices(preset.services.map((s) => ({ ...s, enabled: true })));
    if (!professionalTitle.trim() || professionalTitle === prevPreset.defaultProfessionalTitle) {
      setProfessionalTitle(preset.defaultProfessionalTitle);
    }
    if (!slogan.trim() || slogan === prevPreset.defaultSlogan) {
      setSlogan(preset.defaultSlogan);
    }
  };

  const handleLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    try {
      const compressed = await compressImage(rawFile, { maxWidth: 512, maxHeight: 512, quality: 0.82 });
      setLogoFile(compressed.file);
      setLogoPreview(compressed.previewUrl);
      setLogoUrlInput('');
    } catch {
      const safeFile = new File([await rawFile.arrayBuffer()], rawFile.name, { type: rawFile.type });
      setLogoFile(safeFile);
      setLogoPreview(URL.createObjectURL(safeFile));
      setLogoUrlInput('');
    }
  };

  const handleCoverPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    try {
      const compressed = await compressImage(rawFile, { maxWidth: 1200, maxHeight: 720, quality: 0.82 });
      setCoverFile(compressed.file);
      setCoverPreview(compressed.previewUrl);
      setCoverUrlInput('');
      setCoverNotice(`✓ ${formatBytes(compressed.originalSize)} → ${formatBytes(compressed.compressedSize)} (-${compressed.savingsPercent}%)`);
    } catch {
      const safeFile = new File([await rawFile.arrayBuffer()], rawFile.name, { type: rawFile.type });
      setCoverFile(safeFile);
      setCoverPreview(URL.createObjectURL(safeFile));
      setCoverUrlInput('');
      setCoverNotice(null);
    }
  };

  const handleStaffPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    try {
      const compressed = await compressImage(rawFile, { maxWidth: 512, maxHeight: 512, quality: 0.82 });
      setStaffPhotoFile(compressed.file);
      setStaffPhotoPreview(compressed.previewUrl);
    } catch {
      const safeFile = new File([await rawFile.arrayBuffer()], rawFile.name, { type: rawFile.type });
      setStaffPhotoFile(safeFile);
      setStaffPhotoPreview(URL.createObjectURL(safeFile));
    }
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta ubicación GPS.');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        setMapUrl(buildGoogleMapsUrl(lat, lng));
        setIsLocatingGps(false);
      },
      () => {
        setIsLocatingGps(false);
        alert('No pudimos obtener tu ubicación GPS. Puedes pegar el enlace de Google Maps manualmente.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Step 4: Quick schedule presets
  const applySchedulePreset = (type: 'lun-sab' | 'lun-vie' | 'todos') => {
    if (type === 'lun-sab') {
      setOpenTime('09:00');
      setCloseTime('19:00');
      setScheduleDays(
        DEFAULT_DAYS.map((d) => ({
          ...d,
          isOpen: d.day !== 'Domingo',
          hours: '09:00 - 19:00'
        }))
      );
    } else if (type === 'lun-vie') {
      setOpenTime('09:00');
      setCloseTime('18:00');
      setScheduleDays(
        DEFAULT_DAYS.map((d) => ({
          ...d,
          isOpen: d.day !== 'Sábado' && d.day !== 'Domingo',
          hours: '09:00 - 18:00'
        }))
      );
    } else {
      setOpenTime('09:00');
      setCloseTime('20:00');
      setScheduleDays(
        DEFAULT_DAYS.map((d) => ({
          ...d,
          isOpen: true,
          hours: '09:00 - 20:00'
        }))
      );
    }
  };

  // Final Save & Publish Business -> Step 5 (Share with Clients!)
  const handlePublishBusiness = async () => {
    setSavingBusiness(true);
    setSaveError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const currentUser = session?.user || authUser;
      if (!currentUser) {
        throw new Error('Tu sesión expiró. Inicia sesión nuevamente para guardar.');
      }

      const activeTenantId = tenantId || (await ensureTenantProvisioned(currentUser, businessName));
      setTenantId(activeTenantId);

      // Update only non-privileged profile fields (role & tenant_id are managed server-side)
      await supabase
        .from('users')
        .update({
          full_name: ownerFullName.trim() || currentUser.user_metadata?.full_name || 'Propietario',
          phone: whatsappPhone.trim() || null
        })
        .eq('id', currentUser.id);

      // Optional logo upload (file or direct URL)
      let uploadedLogoUrl: string | undefined = logoUrlInput.trim() || undefined;
      if (logoFile) {
        try {
          const rawExt = (logoFile.name.split('.').pop() || 'webp').toLowerCase();
          const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'webp';
          const filePath = `${activeTenantId}.${ext}`;
          const logoBytes = new Blob([await logoFile.arrayBuffer()], { type: logoFile.type || 'image/webp' });
          const { error: upErr } = await supabase.storage
            .from('logos')
            .upload(filePath, logoBytes, { upsert: true, contentType: logoFile.type || 'image/webp' });
          if (!upErr) {
            const { data: { publicUrl: logoPublic } } = supabase.storage
              .from('logos')
              .getPublicUrl(filePath);
            uploadedLogoUrl = `${logoPublic}?t=${Date.now()}`;
          }
        } catch (logoErr) {
          console.warn('Logo upload skipped:', logoErr);
        }
      }

      // Optional cover / background photo upload (file or direct URL)
      let uploadedCoverUrl: string | undefined = coverUrlInput.trim() || undefined;
      if (coverFile) {
        try {
          const rawExt = (coverFile.name.split('.').pop() || 'webp').toLowerCase();
          const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'webp';
          const coverPath = `${activeTenantId}_cover.${ext}`;
          const coverBytes = new Blob([await coverFile.arrayBuffer()], { type: coverFile.type || 'image/webp' });
          const { error: covErr } = await supabase.storage
            .from('logos')
            .upload(coverPath, coverBytes, { upsert: true, contentType: coverFile.type || 'image/webp' });
          if (!covErr) {
            const { data: { publicUrl: coverPublic } } = supabase.storage
              .from('logos')
              .getPublicUrl(coverPath);
            uploadedCoverUrl = `${coverPublic}?t=${Date.now()}`;
          }
        } catch (covErr) {
          console.warn('Cover upload skipped:', covErr);
        }
      }

      // Optional titular professional photo upload
      let uploadedStaffPhotoUrl: string | undefined;
      if (staffPhotoFile) {
        try {
          const rawExt = (staffPhotoFile.name.split('.').pop() || 'webp').toLowerCase();
          const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'webp';
          const staffPath = `${activeTenantId}/titular_${Date.now()}.${ext}`;
          const staffBytes = new Blob([await staffPhotoFile.arrayBuffer()], { type: staffPhotoFile.type || 'image/webp' });
          const { error: stUpErr } = await supabase.storage
            .from('staff-avatars')
            .upload(staffPath, staffBytes, { upsert: true, contentType: staffPhotoFile.type || 'image/webp' });
          if (!stUpErr) {
            const { data: { publicUrl: staffPublic } } = supabase.storage
              .from('staff-avatars')
              .getPublicUrl(staffPath);
            uploadedStaffPhotoUrl = `${staffPublic}?t=${Date.now()}`;
          }
        } catch (staffImgErr) {
          console.warn('Staff photo upload skipped:', staffImgErr);
        }
      }

      // Parse coordinates from mapUrl if GPS was not pressed
      const parsedCoords = parseCoordsFromMapUrl(mapUrl);
      const finalLat = latitude ?? parsedCoords?.lat ?? null;
      const finalLng = longitude ?? parsedCoords?.lng ?? null;

      // Normalize schedule using selected openTime / closeTime
      const finalSchedule = scheduleDays.map((d) => ({
        day: d.day,
        isOpen: d.isOpen,
        hours: `${openTime} - ${closeTime}`
      }));

      // Desired slug with collision safety
      const desiredSlug = slugifyBusinessName(customSlug || businessName) || `negocio-${activeTenantId.slice(0, 6)}`;
      let resolvedSlug = desiredSlug;

      const trialExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const tenantPayload: any = {
        name: businessName.trim(),
        slug: resolvedSlug,
        category: activePreset.category,
        industry: activePreset.label,
        professional_name: ownerFullName.trim() || businessName.trim(),
        professional_title: professionalTitle.trim() || activePreset.defaultProfessionalTitle,
        slogan: slogan.trim() || activePreset.defaultSlogan,
        color: brandColor || '#f59e0b',
        address: address.trim() || null,
        map_url: mapUrl.trim() || null,
        latitude: finalLat,
        longitude: finalLng,
        schedule: finalSchedule,
        lunch_break: lunchBreak,
        closing_time: closeTime,
        is_open: true,
        booking_mode: 'online',
        plan_id: 'Free',
        expiry_date: trialExpiry
      };
      if (uploadedLogoUrl) {
        tenantPayload.logo_url = uploadedLogoUrl;
      }
      if (uploadedCoverUrl) {
        tenantPayload.cover_url = uploadedCoverUrl;
      }

      let { error: tErr } = await supabase
        .from('tenants')
        .update(tenantPayload)
        .eq('id', activeTenantId);

      // Handle unique slug collision gracefully
      if (tErr && (tErr.code === '23505' || tErr.message?.toLowerCase().includes('slug'))) {
        resolvedSlug = `${desiredSlug}-${Math.random().toString(36).substring(2, 6)}`;
        const retry = await supabase
          .from('tenants')
          .update({ ...tenantPayload, slug: resolvedSlug })
          .eq('id', activeTenantId);
        tErr = retry.error;
      }

      // Fallback if newer optional columns differ
      if (tErr) {
        const fallbackPayload: any = { ...tenantPayload, slug: resolvedSlug };
        if (tErr.message?.includes('cover_url')) delete fallbackPayload.cover_url;
        if (tErr.message?.includes('latitude') || tErr.message?.includes('longitude')) {
          delete fallbackPayload.latitude;
          delete fallbackPayload.longitude;
        }
        if (tErr.message?.includes('logo_url') && uploadedLogoUrl) {
          delete fallbackPayload.logo_url;
          fallbackPayload.logo = uploadedLogoUrl;
        }
        const retryClean = await supabase
          .from('tenants')
          .update(fallbackPayload)
          .eq('id', activeTenantId);
        tErr = retryClean.error;
      }

      if (tErr) throw tErr;

      // Optionally persist owner_phone if column exists (non-blocking)
      if (whatsappPhone.trim()) {
        try {
          await supabase
            .from('tenants')
            .update({ owner_phone: whatsappPhone.trim() })
            .eq('id', activeTenantId);
        } catch {
          // ignore if column not yet present
        }
      }

      // Save enabled services (including optional price_max range)
      const activeServices = services.filter((s) => s.enabled !== false && s.name.trim());
      if (activeServices.length > 0) {
        await supabase.from('services').delete().eq('tenant_id', activeTenantId);
        const rows = activeServices.map((s) => ({
          id: crypto.randomUUID(),
          tenant_id: activeTenantId,
          name: s.name.trim(),
          price: Number(s.price) || 0,
          price_max: s.priceMax && Number(s.priceMax) > Number(s.price) ? Number(s.priceMax) : null,
          duration_minutes: Number(s.duration) || 30,
          icon: s.icon || 'Scissors',
          capacity: 1
        }));
        const { error: srvErr } = await supabase.from('services').insert(rows);
        if (srvErr && srvErr.message?.includes('price_max')) {
          const rowsWithoutMax = rows.map(({ price_max: _drop, ...rest }) => rest);
          await supabase.from('services').insert(rowsWithoutMax);
        } else if (srvErr) {
          console.warn('Service insert notice:', srvErr);
        }
      }

      // Ensure main staff member (Titular) exists with email & optional photo
      try {
        const { data: existingStaff } = await supabase
          .from('staff_members')
          .select('id')
          .eq('tenant_id', activeTenantId)
          .order('created_at', { ascending: true })
          .limit(1);
        const titularName = ownerFullName.trim() || businessName.trim();
        const titularRole = professionalTitle.trim() || activePreset.defaultProfessionalTitle;
        if (!existingStaff || existingStaff.length === 0) {
          const staffInsert: any = {
            tenant_id: activeTenantId,
            name: titularName,
            role: titularRole,
            commission_rate: 100,
            email: currentUser.email?.toLowerCase().trim() || null,
            user_id: currentUser.id,
            access_role: 'professional',
            is_active: true,
          };
          if (uploadedStaffPhotoUrl) staffInsert.image_url = uploadedStaffPhotoUrl;
          const { error: stInsErr } = await supabase.from('staff_members').insert(staffInsert);
          if (stInsErr) {
            await supabase.from('staff_members').insert({
              tenant_id: activeTenantId,
              name: titularName,
              role: titularRole,
              commission_rate: 100,
              ...(uploadedStaffPhotoUrl ? { image_url: uploadedStaffPhotoUrl } : {})
            });
          }
        } else if (uploadedStaffPhotoUrl) {
          await supabase
            .from('staff_members')
            .update({ name: titularName, role: titularRole, image_url: uploadedStaffPhotoUrl })
            .eq('id', existingStaff[0].id);
        }
      } catch (staffErr) {
        console.warn('Starter staff creation notice:', staffErr);
      }

      // Clear temporary onboarding flags & draft (user already completed guided setup!)
      localStorage.removeItem('myturn_guided_setup_pending');
      localStorage.removeItem('myturn_pending_barber_setup');
      localStorage.removeItem(PREFILL_STORAGE_KEY);
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      localStorage.removeItem('myturn_new_business_onboarding');
      localStorage.setItem('myturn_business_tour_completed', 'true');
      localStorage.setItem('myturn_active_business_slug', resolvedSlug);
      if (isGlobalAdminEmail(currentUser.email)) {
        localStorage.setItem('myturn_superadmin_selected_tenant', activeTenantId);
      }

      setPublishedSlug(resolvedSlug);
      setStep(5);
    } catch (err: any) {
      console.error('Error publishing business:', err);
      const rawMsg = String(err?.message || '');
      if (rawMsg.toLowerCase().includes('failed to fetch') || rawMsg.toLowerCase().includes('load failed')) {
        setSaveError(
          'No se pudo conectar con el servidor de Supabase (Failed to fetch). Verifica tu conexión a internet o que tu proyecto en Supabase esté activo, y vuelve a pulsar Guardar.'
        );
      } else {
        setSaveError(rawMsg || 'No pudimos guardar tu negocio. Intenta de nuevo.');
      }
    } finally {
      setSavingBusiness(false);
    }
  };

  const handleShareWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(customShareMessage)}`, '_blank');
  };

  const handleCopy = async (type: 'msg' | 'link') => {
    const text = type === 'msg' ? customShareMessage : publicUrl;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      alert(text);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Reserva en ${businessName}`,
          text: customShareMessage,
          url: publicUrl
        });
      } catch {
        // user cancelled
      }
    } else {
      handleShareWhatsApp();
    }
  };

  if (initializingSession) {
    return (
      <div style={{ minHeight: '70vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem' }}>
        <Loader2 size={32} color="#f59e0b" className="animate-spin" />
        <p style={{ color: '#a1a1aa', fontSize: '0.9rem' }}>Preparando tu asistente de configuración...</p>
      </div>
    );
  }

  const totalSteps = 5;
  const progressPercent = (step / totalSteps) * 100;

  return (
    <div
      className="wizard-shell animate-fade-in"
      style={{
        minHeight: '85vh',
        padding: '2rem 1rem 4rem',
        background:
          'radial-gradient(ellipse at top center, rgba(245, 158, 11, 0.1) 0%, #09090b 55%)'
      }}
    >
      <div style={{ maxWidth: '620px', margin: '0 auto' }}>
        {/* Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(DRAFT_STORAGE_KEY);
              onBackToLanding();
            }}
            style={{
              background: 'none',
              border: 'none',
              color: '#a1a1aa',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              cursor: 'pointer'
            }}
          >
            <ArrowLeft size={15} /> Volver
          </button>

          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#fbbf24',
              background: 'rgba(245,158,11,0.12)',
              border: '1px solid rgba(245,158,11,0.3)',
              padding: '0.3rem 0.75rem',
              borderRadius: '999px'
            }}
          >
            🎁 Prueba Gratis 30 Días • Paso {step} de {totalSteps}
          </span>
        </div>

        {/* Clean Progress Bar */}
        <div
          style={{
            width: '100%',
            height: '6px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.08)',
            overflow: 'hidden',
            marginBottom: '1.5rem'
          }}
        >
          <div
            style={{
              width: `${progressPercent}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #f59e0b 0%, #10b981 100%)',
              transition: 'width 0.35s cubic-bezier(0.2, 0.8, 0.2, 1)'
            }}
          />
        </div>

        {/* Main Wizard Card */}
        <div
          className="landing-glass-card"
          style={{
            padding: 'clamp(1.5rem, 4vw, 2.35rem)',
            borderColor: 'rgba(255,255,255,0.1)'
          }}
        >
          {/* ================================================================
              STEP 1: CREATE FREE ACCOUNT (ZERO INVITE CODE FRICTION)
             ================================================================ */}
          {step === 1 && (
            <div className="animate-fade-in">
              <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '16px',
                    background: 'rgba(245,158,11,0.12)',
                    border: '1px solid rgba(245,158,11,0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1rem',
                    color: '#fbbf24'
                  }}
                >
                  <Sparkles size={26} />
                </div>
                <h1 style={{ fontSize: '1.7rem', fontWeight: 900, marginBottom: '0.4rem' }}>
                  Activa tu mes gratis en segundos
                </h1>
                <p style={{ color: '#a1a1aa', fontSize: '0.9rem', margin: 0 }}>
                  Sin tarjeta de crédito ni códigos de invitación. Te guiamos paso a paso.
                </p>
              </div>

              {needsEmailConfirm ? (
                <div
                  style={{
                    padding: '1.5rem',
                    borderRadius: '16px',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    textAlign: 'center'
                  }}
                >
                  <CheckCircle2 size={36} color="#34d399" style={{ marginBottom: '0.75rem' }} />
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '0.5rem' }}>
                    ¡Revisa tu correo!
                  </h3>
                  <p style={{ fontSize: '0.88rem', color: '#d4d4d8', lineHeight: 1.55, marginBottom: '1.25rem' }}>
                    Te enviamos un enlace de confirmación a <strong>{email}</strong>. Ábrelo y entrarás directo a terminar la configuración de tu negocio.
                  </p>
                  <button
                    type="button"
                    onClick={onSwitchToLogin}
                    className="landing-cta-primary"
                    style={{ width: '100%', padding: '0.9rem' }}
                  >
                    Ya confirmé mi correo — Entrar
                  </button>
                </div>
              ) : (
                <>
                  {/* 1-Click Google Registration */}
                  <button
                    type="button"
                    onClick={handleGoogleStart}
                    disabled={authLoading}
                    style={{
                      width: '100%',
                      padding: '0.95rem 1.25rem',
                      borderRadius: '14px',
                      background: '#ffffff',
                      color: '#09090b',
                      border: 'none',
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.75rem',
                      cursor: 'pointer',
                      marginBottom: '1.25rem'
                    }}
                  >
                    <Chrome size={20} />
                    Continuar rápido con Google
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.25rem' }}>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#71717a' }}>O CON TU CORREO</span>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }} />
                  </div>

                  {authError && (
                    <div
                      style={{
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        color: '#fca5a5',
                        fontSize: '0.83rem',
                        fontWeight: 600,
                        marginBottom: '1rem'
                      }}
                    >
                      {authError}
                    </div>
                  )}

                  <form onSubmit={handleEmailSignup} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                    <div style={{ position: 'relative' }}>
                      <User size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#71717a' }} />
                      <input
                        type="text"
                        required
                        placeholder="Tu nombre (Ej: Carlos)"
                        value={ownerFullName}
                        onChange={(e) => setOwnerFullName(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.9rem 1rem 0.9rem 2.85rem',
                          borderRadius: '12px',
                          background: '#09090b',
                          border: '1px solid rgba(255,255,255,0.12)',
                          color: '#ffffff',
                          fontSize: '0.92rem'
                        }}
                      />
                    </div>

                    <div style={{ position: 'relative' }}>
                      <Mail size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#71717a' }} />
                      <input
                        type="email"
                        required
                        placeholder="Tu correo electrónico"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.9rem 1rem 0.9rem 2.85rem',
                          borderRadius: '12px',
                          background: '#09090b',
                          border: '1px solid rgba(255,255,255,0.12)',
                          color: '#ffffff',
                          fontSize: '0.92rem'
                        }}
                      />
                    </div>

                    <div style={{ position: 'relative' }}>
                      <Lock size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#71717a' }} />
                      <input
                        type="password"
                        required
                        minLength={6}
                        placeholder="Crea una contraseña (mín. 6 caracteres)"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.9rem 1rem 0.9rem 2.85rem',
                          borderRadius: '12px',
                          background: '#09090b',
                          border: '1px solid rgba(255,255,255,0.12)',
                          color: '#ffffff',
                          fontSize: '0.92rem'
                        }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="landing-cta-primary"
                      style={{ width: '100%', padding: '0.95rem', fontSize: '0.98rem', marginTop: '0.35rem' }}
                    >
                      {authLoading ? (
                        <>
                          <Loader2 size={18} className="animate-spin" /> Creando tu cuenta...
                        </>
                      ) : (
                        <>
                          Siguiente: Configurar mi negocio <ArrowRight size={18} />
                        </>
                      )}
                    </button>
                  </form>

                  <div style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.83rem', color: '#a1a1aa' }}>
                    ¿Ya tienes una cuenta en Mi Turno?{' '}
                    <button
                      type="button"
                      onClick={onSwitchToLogin}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#fbbf24',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      Iniciar sesión
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================================================================
              STEP 2: BUSINESS IDENTITY & NICHE (30 SECONDS)
             ================================================================ */}
          {step === 2 && (
            <div className="animate-fade-in">
              <div style={{ marginBottom: '1.5rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
                  Paso 2 • Tu Negocio y Marca
                </span>
                <h2 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '0.25rem 0 0.35rem' }}>
                  Personaliza tu negocio
                </h2>
                <p style={{ color: '#a1a1aa', fontSize: '0.88rem', margin: 0 }}>
                  Elige tu categoría, sube tu logo e imagen de portada y define tu identidad.
                </p>
              </div>

              {existingBusinessName && (
                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    background: 'rgba(245, 158, 11, 0.1)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    marginBottom: '1.15rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ fontSize: '0.78rem', color: '#fde68a', lineHeight: 1.4, flex: 1 }}>
                    Esta cuenta ya administra <strong>{existingBusinessName}</strong>. Si quieres crear un negocio completamente aparte, cierra sesión y usa otro correo.
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await supabase.auth.signOut();
                      setAuthUser(null);
                      setTenantId(null);
                      setExistingBusinessName(null);
                      setStep(1);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.42rem 0.7rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(245,158,11,0.45)',
                      background: 'rgba(0,0,0,0.35)',
                      color: '#fbbf24',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <LogOut size={13} /> Usar otra cuenta
                  </button>
                </div>
              )}

              {/* Visual Niche Selector */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'block', marginBottom: '0.5rem' }}>
                  1. TIPO DE NEGOCIO
                </label>
                <div className="wizard-niche-grid">
                  {BUSINESS_NICHE_PRESETS.map((niche) => {
                    const selected = niche.id === nicheId;
                    return (
                      <button
                        key={niche.id}
                        type="button"
                        onClick={() => handleSelectNiche(niche.id)}
                        style={{
                          padding: '0.85rem 0.6rem',
                          borderRadius: '14px',
                          background: selected ? 'rgba(245, 158, 11, 0.14)' : '#09090b',
                          border: selected ? '2px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                          color: selected ? '#ffffff' : '#a1a1aa',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '0.5rem',
                          transition: 'all 0.2s'
                        }}
                      >
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '11px',
                            background: selected
                              ? 'rgba(245, 158, 11, 0.22)'
                              : 'rgba(255, 255, 255, 0.04)',
                            border: selected
                              ? '1px solid rgba(245, 158, 11, 0.5)'
                              : '1px solid rgba(255, 255, 255, 0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'all 0.2s'
                          }}
                        >
                          <NicheIcon
                            name={niche.icon}
                            size={20}
                            color={selected ? '#fbbf24' : '#a1a1aa'}
                          />
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>{niche.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Business Name */}
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'block', marginBottom: '0.4rem' }}>
                    2. NOMBRE DE TU NEGOCIO *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Store size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#71717a' }} />
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder={`Ej: ${activePreset.defaultBusinessName}`}
                      style={{
                        width: '100%',
                        padding: '0.9rem 1rem 0.9rem 2.85rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1.5px solid rgba(245,158,11,0.45)',
                        color: '#ffffff',
                        fontSize: '0.96rem',
                        fontWeight: 700
                      }}
                    />
                  </div>
                </div>

                {/* Live Public Link Preview */}
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '12px',
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.25)'
                  }}
                >
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#34d399', marginBottom: '0.3rem' }}>
                    TU ENLACE PÚBLICO PARA CLIENTES:
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.86rem' }}>
                    <span style={{ color: '#a1a1aa' }}>miturno.me/</span>
                    <input
                      type="text"
                      value={customSlug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setCustomSlug(slugifyBusinessName(e.target.value));
                      }}
                      placeholder="tu-negocio"
                      style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        color: '#fbbf24',
                        fontWeight: 800,
                        fontSize: '0.88rem',
                        outline: 'none'
                      }}
                    />
                  </div>
                </div>

                {/* Owner Name & WhatsApp */}
                <div className="landing-bento-2" style={{ gap: '0.85rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'block', marginBottom: '0.4rem' }}>
                      TU NOMBRE (PROFESIONAL)
                    </label>
                    <input
                      type="text"
                      value={ownerFullName}
                      onChange={(e) => setOwnerFullName(e.target.value)}
                      placeholder="Ej: Carlos"
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.88rem'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'block', marginBottom: '0.4rem' }}>
                      WHATSAPP DEL LOCAL (OPCIONAL)
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Phone size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: '#71717a' }} />
                      <input
                        type="tel"
                        value={whatsappPhone}
                        onChange={(e) => setWhatsappPhone(e.target.value)}
                        placeholder="+1 809..."
                        style={{
                          width: '100%',
                          padding: '0.8rem 0.9rem 0.8rem 2.4rem',
                          borderRadius: '12px',
                          background: '#09090b',
                          border: '1px solid rgba(255,255,255,0.12)',
                          color: '#ffffff',
                          fontSize: '0.88rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Professional Title & Slogan */}
                <div className="landing-bento-2" style={{ gap: '0.85rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'block', marginBottom: '0.4rem' }}>
                      TÍTULO / ESPECIALIDAD
                    </label>
                    <input
                      type="text"
                      value={professionalTitle}
                      onChange={(e) => setProfessionalTitle(e.target.value)}
                      placeholder={activePreset.defaultProfessionalTitle}
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.88rem'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'block', marginBottom: '0.4rem' }}>
                      ESLOGAN / DESCRIPCIÓN CORTA
                    </label>
                    <input
                      type="text"
                      value={slogan}
                      onChange={(e) => setSlogan(e.target.value)}
                      placeholder={activePreset.defaultSlogan}
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.88rem'
                      }}
                    />
                  </div>
                </div>

                {/* Brand Color Picker */}
                <div style={{ padding: '0.8rem 0.9rem', borderRadius: '12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.55rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#d4d4d8', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Palette size={14} color={brandColor} /> COLOR PRINCIPAL DE TU MARCA
                    </span>
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      style={{ width: '30px', height: '26px', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
                      title="Elegir color personalizado"
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {BRAND_COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBrandColor(c)}
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          background: c,
                          border: brandColor.toLowerCase() === c ? '2.5px solid #ffffff' : '2px solid transparent',
                          boxShadow: brandColor.toLowerCase() === c ? `0 0 0 2px ${c}` : 'none',
                          cursor: 'pointer',
                        }}
                        title={c}
                      />
                    ))}
                  </div>
                </div>

                {/* Logo Upload (File or URL) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: '0.85rem', borderRadius: '12px', background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.16)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                    <div
                      style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        flexShrink: 0
                      }}
                    >
                      {logoPreview ? (
                        <img src={logoPreview} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <ImageIcon size={20} color="#71717a" />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>Logo de tu negocio (opcional)</div>
                      <div style={{ fontSize: '0.72rem', color: '#71717a' }}>Aparece en tu perfil y al compartir por WhatsApp.</div>
                    </div>
                    <label
                      style={{
                        padding: '0.45rem 0.85rem',
                        borderRadius: '9px',
                        background: 'rgba(255,255,255,0.08)',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {logoPreview ? 'Cambiar' : 'Subir logo'}
                      <input type="file" accept="image/*" onChange={handleLogoPick} style={{ display: 'none' }} />
                    </label>
                  </div>
                  <input
                    type="url"
                    value={logoUrlInput}
                    onChange={(e) => {
                      setLogoUrlInput(e.target.value);
                      setLogoFile(null);
                      setLogoPreview(e.target.value.trim());
                    }}
                    placeholder="O pega un enlace directo del logo (https://...)"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.8rem',
                      borderRadius: '9px',
                      background: '#09090b',
                      border: '1px solid rgba(255,255,255,0.09)',
                      color: '#d4d4d8',
                      fontSize: '0.76rem'
                    }}
                  />
                </div>

                {/* Cover / Background Photo Upload + Live Directory Card Preview */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', padding: '0.85rem', borderRadius: '14px', background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(245,158,11,0.35)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#ffffff' }}>Imagen de Fondo / Portada del Local</div>
                      <div style={{ fontSize: '0.72rem', color: '#a1a1aa' }}>Se muestra en la portada de tu negocio y en el directorio de clientes.</div>
                    </div>
                    <label
                      style={{
                        padding: '0.48rem 0.9rem',
                        borderRadius: '9px',
                        background: 'rgba(245,158,11,0.16)',
                        border: '1px solid rgba(245,158,11,0.45)',
                        color: '#fbbf24',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <Camera size={14} /> {coverPreview ? 'Cambiar portada' : 'Subir portada'}
                      <input type="file" accept="image/*" onChange={handleCoverPick} style={{ display: 'none' }} />
                    </label>
                  </div>

                  {/* Live Card Preview */}
                  <div
                    style={{
                      position: 'relative',
                      height: '132px',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      border: '1px solid rgba(255,255,255,0.12)',
                      background: coverPreview
                        ? '#09090b'
                        : `linear-gradient(135deg, ${brandColor}33 0%, #18181b 65%, #09090b 100%)`,
                      display: 'flex',
                      alignItems: 'flex-end',
                      padding: '0.8rem',
                    }}
                  >
                    {coverPreview && (
                      <img
                        src={coverPreview}
                        alt="Portada del local"
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )}
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(180deg, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0.88) 100%)',
                      }}
                    />
                    <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, width: '100%' }}>
                      <div
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '50%',
                          overflow: 'hidden',
                          background: '#18181b',
                          border: `2px solid ${brandColor}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          fontWeight: 900,
                          color: brandColor,
                        }}
                      >
                        {logoPreview ? (
                          <img src={logoPreview} alt="Logo preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          (businessName || 'M').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 900, fontSize: '0.95rem', color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {businessName.trim() || activePreset.defaultBusinessName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#d4d4d8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {activePreset.label} • {slogan.trim() || activePreset.defaultSlogan}
                        </div>
                      </div>
                    </div>
                  </div>

                  {coverNotice && (
                    <div style={{ fontSize: '0.7rem', color: '#34d399', fontWeight: 700 }}>{coverNotice}</div>
                  )}

                  <input
                    type="url"
                    value={coverUrlInput}
                    onChange={(e) => {
                      setCoverUrlInput(e.target.value);
                      setCoverFile(null);
                      setCoverPreview(e.target.value.trim());
                    }}
                    placeholder="O pega un enlace directo de la imagen de portada (https://...)"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.8rem',
                      borderRadius: '9px',
                      background: '#09090b',
                      border: '1px solid rgba(255,255,255,0.09)',
                      color: '#d4d4d8',
                      fontSize: '0.76rem'
                    }}
                  />
                </div>

                {/* Optional Titular Professional Photo */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', padding: '0.75rem', borderRadius: '12px', background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.14)' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '50%',
                      background: '#09090b',
                      border: '1px solid rgba(255,255,255,0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0
                    }}
                  >
                    {staffPhotoPreview ? (
                      <img src={staffPhotoPreview} alt="Titular" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <User size={20} color="#71717a" />
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>Foto del profesional titular (opcional)</div>
                    <div style={{ fontSize: '0.72rem', color: '#71717a' }}>Aparecerá al elegir profesional y en tu perfil principal.</div>
                  </div>
                  <label
                    style={{
                      padding: '0.45rem 0.85rem',
                      borderRadius: '9px',
                      background: 'rgba(255,255,255,0.08)',
                      color: '#ffffff',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {staffPhotoPreview ? 'Cambiar' : 'Subir foto'}
                    <input type="file" accept="image/*" onChange={handleStaffPhotoPick} style={{ display: 'none' }} />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={!businessName.trim()}
                  onClick={() => setStep(3)}
                  className="landing-cta-primary"
                  style={{
                    width: '100%',
                    padding: '0.95rem',
                    fontSize: '0.96rem',
                    marginTop: '0.5rem',
                    opacity: businessName.trim() ? 1 : 0.45
                  }}
                >
                  Siguiente: Elegir mis servicios <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* ================================================================
              STEP 3: 1-CLICK SERVICES WITH SMART TEMPLATES
             ================================================================ */}
          {step === 3 && (
            <div className="animate-fade-in">
              <div style={{ marginBottom: '1.35rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
                  Paso 3 • Servicios y Precios
                </span>
                <h2 style={{ fontSize: '1.55rem', fontWeight: 900, margin: '0.25rem 0 0.35rem' }}>
                  Ya te cargamos los servicios de {activePreset.label}
                </h2>
                <p style={{ color: '#a1a1aa', fontSize: '0.86rem', margin: 0 }}>
                  Solo ajusta tus precios o borra los que no ofrezcas. Luego podrás agregar más cuando quieras.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
                {services.map((srv, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '14px',
                      background: '#09090b',
                      border: '1px solid rgba(255,255,255,0.1)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.6rem'
                    }}
                  >
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <Scissors size={16} color="#fbbf24" style={{ flexShrink: 0 }} />
                      <input
                        type="text"
                        value={srv.name}
                        onChange={(e) => {
                          const updated = [...services];
                          updated[idx] = { ...updated[idx], name: e.target.value };
                          setServices(updated);
                        }}
                        placeholder="Nombre del servicio"
                        style={{
                          flex: 1,
                          background: 'transparent',
                          border: 'none',
                          borderBottom: '1px solid rgba(255,255,255,0.1)',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                          padding: '0.25rem 0',
                          outline: 'none'
                        }}
                      />
                      {services.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setServices(services.filter((_, i) => i !== idx))}
                          style={{ background: 'none', border: 'none', color: '#71717a', cursor: 'pointer', padding: '0.25rem' }}
                          title="Eliminar servicio"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.55rem' }}>
                      <div>
                        <label style={{ fontSize: '0.64rem', color: '#a1a1aa', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>
                          PRECIO / DESDE
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={srv.price}
                          onChange={(e) => {
                            const updated = [...services];
                            updated[idx] = { ...updated[idx], price: Number(e.target.value) };
                            setServices(updated);
                          }}
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.64rem', color: '#a1a1aa', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>
                          HASTA (OPC.)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Fijo"
                          value={srv.priceMax ?? ''}
                          onChange={(e) => {
                            const updated = [...services];
                            const val = e.target.value.trim();
                            updated[idx] = { ...updated[idx], priceMax: val === '' ? null : Number(val) };
                            setServices(updated);
                          }}
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.64rem', color: '#a1a1aa', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>
                          DURACIÓN (MIN)
                        </label>
                        <input
                          type="number"
                          min={5}
                          step={5}
                          value={srv.duration}
                          onChange={(e) => {
                            const updated = [...services];
                            updated[idx] = { ...updated[idx], duration: Number(e.target.value) };
                            setServices(updated);
                          }}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setServices([
                    ...services,
                    { name: '', price: 15, duration: 30, icon: 'Star', enabled: true }
                  ])
                }
                className="landing-cta-secondary"
                style={{ width: '100%', padding: '0.7rem', fontSize: '0.84rem', marginBottom: '1.25rem' }}
              >
                <Plus size={16} /> Agregar otro servicio
              </button>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="landing-cta-secondary"
                  style={{ padding: '0.9rem 1.25rem' }}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="landing-cta-primary"
                  style={{ flex: 1, padding: '0.95rem', fontSize: '0.96rem' }}
                >
                  Siguiente: Mi horario <ArrowRight size={18} />
                </button>
              </div>
            </div>
          )}

          {/* ================================================================
              STEP 4: 2-TAP SCHEDULE & PUBLISH
             ================================================================ */}
          {step === 4 && (
            <div className="animate-fade-in">
              <div style={{ marginBottom: '1.35rem' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
                  Paso 4 • Horario de Atención
                </span>
                <h2 style={{ fontSize: '1.55rem', fontWeight: 900, margin: '0.25rem 0 0.35rem' }}>
                  ¿Qué días y horas atiendes?
                </h2>
                <p style={{ color: '#a1a1aa', fontSize: '0.86rem', margin: 0 }}>
                  Elige una opción rápida o toca los días en los que abres.
                </p>
              </div>

              {/* Quick One-Tap Presets */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => applySchedulePreset('lun-sab')}
                  style={{
                    padding: '0.5rem 0.85rem',
                    borderRadius: '10px',
                    background: 'rgba(245,158,11,0.14)',
                    border: '1px solid rgba(245,158,11,0.4)',
                    color: '#fbbf24',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Lun–Sáb (9:00–19:00)
                </button>
                <button
                  type="button"
                  onClick={() => applySchedulePreset('lun-vie')}
                  style={{
                    padding: '0.5rem 0.85rem',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#d4d4d8',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Lun–Vie (9:00–18:00)
                </button>
                <button
                  type="button"
                  onClick={() => applySchedulePreset('todos')}
                  style={{
                    padding: '0.5rem 0.85rem',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#d4d4d8',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Todos los días (9:00–20:00)
                </button>
              </div>

              {/* Day Pills */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a1a1aa', display: 'block', marginBottom: '0.5rem' }}>
                  DÍAS QUE ABRES (TOCA PARA ACTIVAR/DESACTIVAR)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.4rem' }}>
                  {scheduleDays.map((d, idx) => (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => {
                        const updated = [...scheduleDays];
                        updated[idx] = { ...updated[idx], isOpen: !updated[idx].isOpen };
                        setScheduleDays(updated);
                      }}
                      style={{
                        padding: '0.75rem 0.25rem',
                        borderRadius: '12px',
                        border: d.isOpen ? '1.5px solid #f59e0b' : '1px solid rgba(255,255,255,0.09)',
                        background: d.isOpen ? 'rgba(245,158,11,0.18)' : '#09090b',
                        color: d.isOpen ? '#fbbf24' : '#71717a',
                        fontWeight: 900,
                        fontSize: '0.88rem',
                        cursor: 'pointer'
                      }}
                    >
                      {d.short}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Format Selector (12h AM/PM vs 24h) */}
              <div style={{ marginBottom: '1.1rem' }}>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a1a1aa', display: 'block', marginBottom: '0.45rem' }}>
                  FORMATO DE HORA PARA TU NEGOCIO Y CLIENTES
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setLunchBreak({ ...lunchBreak, timeFormat: '12h' })}
                    style={{
                      padding: '0.6rem 0.65rem',
                      borderRadius: '11px',
                      border: resolveTimeFormat(lunchBreak) === '12h' ? '1.5px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                      background: resolveTimeFormat(lunchBreak) === '12h' ? 'rgba(245,158,11,0.16)' : '#09090b',
                      color: resolveTimeFormat(lunchBreak) === '12h' ? '#fbbf24' : '#a1a1aa',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      cursor: 'pointer'
                    }}
                  >
                    ☀️ 12 Horas (AM / PM)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLunchBreak({ ...lunchBreak, timeFormat: '24h' })}
                    style={{
                      padding: '0.6rem 0.65rem',
                      borderRadius: '11px',
                      border: resolveTimeFormat(lunchBreak) === '24h' ? '1.5px solid #818cf8' : '1px solid rgba(255,255,255,0.1)',
                      background: resolveTimeFormat(lunchBreak) === '24h' ? 'rgba(99,102,241,0.16)' : '#09090b',
                      color: resolveTimeFormat(lunchBreak) === '24h' ? '#a5b4fc' : '#a1a1aa',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      cursor: 'pointer'
                    }}
                  >
                    🕒 24 Horas (14:00)
                  </button>
                </div>
              </div>

              {/* Open / Close Times */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a1a1aa', display: 'block', marginBottom: '0.4rem' }}>
                    <Clock size={12} style={{ verticalAlign: 'middle', marginRight: '0.25rem' }} />
                    HORA DE APERTURA
                  </label>
                  <TimeInputPicker
                    value={openTime}
                    onChange={setOpenTime}
                    format={resolveTimeFormat(lunchBreak)}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a1a1aa', display: 'block', marginBottom: '0.4rem' }}>
                    <Clock size={12} style={{ verticalAlign: 'middle', marginRight: '0.25rem' }} />
                    HORA DE CIERRE
                  </label>
                  <TimeInputPicker
                    value={closeTime}
                    onChange={setCloseTime}
                    format={resolveTimeFormat(lunchBreak)}
                  />
                </div>
              </div>

              {/* Optional Lunch Break with Saturday/Sunday continuous checkboxes */}
              <div
                style={{
                  padding: '0.9rem',
                  borderRadius: '14px',
                  background: lunchBreak.enabled ? 'rgba(245,158,11,0.07)' : 'rgba(255,255,255,0.02)',
                  border: `1px solid ${lunchBreak.enabled ? 'rgba(245,158,11,0.4)' : 'rgba(255,255,255,0.1)'}`,
                  marginBottom: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem'
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 800, color: lunchBreak.enabled ? '#fbbf24' : '#d4d4d8' }}>
                    <Coffee size={16} /> Descanso / Hora de almuerzo (opcional)
                  </span>
                  <input
                    type="checkbox"
                    checked={lunchBreak.enabled}
                    onChange={(e) => setLunchBreak({ ...lunchBreak, enabled: e.target.checked })}
                    style={{ width: '16px', height: '16px', accentColor: '#f59e0b', cursor: 'pointer' }}
                  />
                </label>

                {lunchBreak.enabled && (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.75rem' }}>
                      <div>
                        <label style={{ fontSize: '0.68rem', color: '#a1a1aa', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>INICIO</label>
                        <TimeInputPicker
                          value={lunchBreak.start}
                          onChange={(val) => setLunchBreak({ ...lunchBreak, start: val })}
                          format={resolveTimeFormat(lunchBreak)}
                          compact
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.68rem', color: '#a1a1aa', fontWeight: 700, display: 'block', marginBottom: '0.2rem' }}>FIN</label>
                        <TimeInputPicker
                          value={lunchBreak.end}
                          onChange={(val) => setLunchBreak({ ...lunchBreak, end: val })}
                          format={resolveTimeFormat(lunchBreak)}
                          compact
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      {(['Sábado', 'Domingo'] as const).map((weekendDay) => {
                        const isContinuous = !lunchBreak.days.includes(weekendDay);
                        return (
                          <label
                            key={weekendDay}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              padding: '0.42rem 0.65rem',
                              borderRadius: '9px',
                              border: `1px solid ${isContinuous ? '#f59e0b' : 'rgba(255,255,255,0.12)'}`,
                              background: isContinuous ? 'rgba(245,158,11,0.12)' : '#09090b',
                              color: isContinuous ? '#ffffff' : '#a1a1aa',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              flex: '1 1 170px'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isContinuous}
                              onChange={(e) => {
                                const nextDays = e.target.checked
                                  ? lunchBreak.days.filter((d) => d !== weekendDay)
                                  : ALL_WEEK_DAYS.filter((d) => d === weekendDay || lunchBreak.days.includes(d));
                                setLunchBreak({ ...lunchBreak, days: nextDays });
                              }}
                              style={{ accentColor: '#f59e0b', cursor: 'pointer' }}
                            />
                            <span>{weekendDay}s corrido (sin descanso)</span>
                          </label>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Optional Address + Google Maps / GPS */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a1a1aa', display: 'block', marginBottom: '0.4rem' }}>
                    <MapPin size={12} style={{ verticalAlign: 'middle', marginRight: '0.25rem' }} />
                    DIRECCIÓN O SECTOR (OPCIONAL)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Ej: Av. Principal #45, Local 2"
                    style={{
                      width: '100%',
                      padding: '0.8rem 1rem',
                      borderRadius: '12px',
                      background: '#09090b',
                      border: '1px solid rgba(255,255,255,0.12)',
                      color: '#ffffff',
                      fontSize: '0.88rem'
                    }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a1a1aa', margin: 0 }}>
                      UBICACIÓN EN GOOGLE MAPS (PARA "CERCA DE MÍ")
                    </label>
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      disabled={isLocatingGps}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.3rem 0.65rem',
                        borderRadius: '999px',
                        border: '1px solid rgba(16,185,129,0.45)',
                        background: 'rgba(16,185,129,0.12)',
                        color: '#34d399',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      <Navigation size={11} /> {isLocatingGps ? 'Ubicando...' : 'Usar mi GPS actual'}
                    </button>
                  </div>
                  <input
                    type="url"
                    value={mapUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMapUrl(val);
                      const coords = parseCoordsFromMapUrl(val);
                      if (coords) {
                        setLatitude(coords.lat);
                        setLongitude(coords.lng);
                      }
                    }}
                    placeholder="https://maps.google.com/..."
                    style={{
                      width: '100%',
                      padding: '0.75rem 1rem',
                      borderRadius: '12px',
                      background: '#09090b',
                      border: '1px solid rgba(255,255,255,0.12)',
                      color: '#ffffff',
                      fontSize: '0.84rem'
                    }}
                  />
                  {latitude !== null && longitude !== null && (
                    <div style={{ fontSize: '0.7rem', color: '#34d399', marginTop: '0.3rem', fontWeight: 700 }}>
                      ✓ Coordenadas guardadas ({latitude}, {longitude}) — aparecerás en "Negocios cerca de mí".
                    </div>
                  )}
                </div>
              </div>

              {saveError && (
                <div
                  style={{
                    padding: '0.8rem 1rem',
                    borderRadius: '12px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#fca5a5',
                    fontSize: '0.83rem',
                    marginBottom: '1rem'
                  }}
                >
                  {saveError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={savingBusiness}
                  className="landing-cta-secondary"
                  style={{ padding: '0.9rem 1.25rem' }}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={handlePublishBusiness}
                  disabled={savingBusiness}
                  className="landing-cta-primary"
                  style={{ flex: 1, padding: '1rem', fontSize: '1rem' }}
                >
                  {savingBusiness ? (
                    <>
                      <Loader2 size={18} className="animate-spin" /> Publicando tu negocio...
                    </>
                  ) : (
                    <>
                      <Rocket size={18} /> Activar mi Negocio Gratis
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ================================================================
              STEP 5: LAUNCH & VIRAL SHARE WITH CLIENTS!
             ================================================================ */}
          {step === 5 && (
            <div className="animate-fade-in">
              <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.16)',
                    border: '2px solid #10b981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1rem',
                    color: '#34d399'
                  }}
                >
                  <CheckCircle2 size={34} />
                </div>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 900,
                    color: '#34d399',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em'
                  }}
                >
                  🎉 ¡TU NEGOCIO YA ESTÁ EN LÍNEA! (30 DÍAS PRO ACTIVOS)
                </span>
                <h2 style={{ fontSize: '1.65rem', fontWeight: 900, margin: '0.35rem 0 0.45rem' }}>
                  Comparte {businessName} con tus clientes ahora
                </h2>
                <p style={{ color: '#a1a1aa', fontSize: '0.88rem', margin: 0, lineHeight: 1.5 }}>
                  El secreto para llenar tu agenda hoy mismo es enviar este mensaje a tus clientes por WhatsApp o subir tu enlace a tu estado e Instagram.
                </p>
              </div>

              {/* Public Link + Mini QR Card */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  padding: '1rem',
                  borderRadius: '16px',
                  background: '#09090b',
                  border: '1px solid rgba(245,158,11,0.35)',
                  marginBottom: '1.25rem',
                  flexWrap: 'wrap'
                }}
              >
                <div
                  style={{
                    width: '74px',
                    height: '74px',
                    borderRadius: '12px',
                    background: '#ffffff',
                    padding: '4px',
                    flexShrink: 0
                  }}
                >
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(publicUrl)}&margin=6`}
                    alt="Código QR de tu negocio"
                    style={{ width: '100%', height: '100%', display: 'block' }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: '180px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#fbbf24', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <QrCode size={13} /> TU PÁGINA DE CITAS EN VIVO
                  </div>
                  <div
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: 800,
                      color: '#ffffff',
                      wordBreak: 'break-all',
                      margin: '0.2rem 0 0.5rem'
                    }}
                  >
                    {publicUrl}
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleCopy('link')}
                      style={{
                        padding: '0.35rem 0.7rem',
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.08)',
                        border: 'none',
                        color: '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      <Copy size={13} /> {copiedType === 'link' ? '¡Copiado!' : 'Copiar enlace'}
                    </button>
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        padding: '0.35rem 0.7rem',
                        borderRadius: '8px',
                        background: 'rgba(245,158,11,0.14)',
                        color: '#fbbf24',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      Ver como cliente <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </div>

              {/* Message Tone Selector + Editable Client Message */}
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#d4d4d8' }}>
                    MENSAJE LISTO PARA TUS CLIENTES (PUEDES EDITARLO)
                  </label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    {[
                      { id: 'clasico', label: 'Clásico' },
                      { id: 'promo', label: 'Estreno' },
                      { id: 'cercano', label: 'Cercano' }
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setMessageTone(t.id as any)}
                        style={{
                          padding: '0.25rem 0.6rem',
                          borderRadius: '999px',
                          border: messageTone === t.id ? '1px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                          background: messageTone === t.id ? 'rgba(245,158,11,0.16)' : 'transparent',
                          color: messageTone === t.id ? '#fbbf24' : '#a1a1aa',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  value={customShareMessage}
                  onChange={(e) => setCustomShareMessage(e.target.value)}
                  rows={5}
                  style={{
                    width: '100%',
                    padding: '0.9rem',
                    borderRadius: '14px',
                    background: '#09090b',
                    border: '1px solid rgba(255,255,255,0.14)',
                    color: '#fafafa',
                    fontSize: '0.86rem',
                    lineHeight: 1.55,
                    fontFamily: 'inherit',
                    resize: 'vertical'
                  }}
                />
              </div>

              {/* Primary Viral Share CTAs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  style={{
                    width: '100%',
                    padding: '1rem 1.25rem',
                    borderRadius: '14px',
                    border: 'none',
                    background: '#25D366',
                    color: '#052e16',
                    fontWeight: 900,
                    fontSize: '1rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.6rem',
                    boxShadow: '0 10px 25px -8px rgba(37, 211, 102, 0.55)'
                  }}
                >
                  <MessageCircle size={20} />
                  Enviar a mis clientes por WhatsApp
                </button>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={() => handleCopy('msg')}
                    className="landing-cta-secondary"
                    style={{ padding: '0.8rem', fontSize: '0.84rem' }}
                  >
                    <Copy size={15} /> {copiedType === 'msg' ? '¡Mensaje copiado!' : 'Copiar mensaje'}
                  </button>
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="landing-cta-secondary"
                    style={{ padding: '0.8rem', fontSize: '0.84rem' }}
                  >
                    <Share2 size={15} /> Más apps
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onComplete(tenantId || '', publishedSlug || finalSlug)}
                  className="landing-cta-primary"
                  style={{ width: '100%', padding: '0.95rem', fontSize: '0.95rem', marginTop: '0.4rem' }}
                >
                  Ir a mi Panel de Control <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
