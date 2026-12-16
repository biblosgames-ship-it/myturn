import { LayoutGrid, Clock, Star, ArrowRight, Search, QrCode, X, CheckCircle2, Loader2, Phone, Camera, Share2, Facebook, MapPin, Navigation, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { ClientAuth } from './ClientAuth';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { BUSINESS_NICHE_PRESETS, resolveNichePresetFromTenant } from '../lib/businessPresets';
import { NicheIcon } from './ui/NicheIcon';
import { parseCoordsFromMapUrl, calculateDistanceKm, formatDistance, type GeoCoords } from '../lib/geoUtils';
import { TimeFormat, getBusinessHoursInfo, resolveTimeFormat } from '../lib/scheduleUtils';
import { DEFAULT_PLATFORM_TESTIMONIALS, type PlatformTestimonial } from '../lib/defaultTestimonials';
import { AnimatedPhoneShowcase } from './AnimatedPhoneShowcase';

interface SavedBusiness {
  id: string;
  realId?: string;
  name: string;
  professional: string;
  title: string;
  logo: string;
  rating: number;
  lastVisit: string;
  isAlreadySaved?: boolean;
  isSaved?: boolean;
  isFavorite?: boolean;
  isFeatured?: boolean;
  featuredBadge?: string;
  category?: string;
  industry?: string;
  coverUrl?: string;
  address?: string;
  brandColor?: string;
  latitude?: number | null;
  longitude?: number | null;
  distanceKm?: number | null;
  isOpen?: boolean;
  isPaused?: boolean;
  schedule?: any[];
  timeFormat?: TimeFormat;
  createdAt?: string;
}

interface BusinessCarouselRowProps {
  title: string;
  icon: React.ReactNode;
  count: number;
  badgeText?: string;
  onViewAll?: () => void;
  children: React.ReactNode;
}

const BusinessCarouselRow: React.FC<BusinessCarouselRowProps> = ({
  title,
  icon,
  count,
  badgeText,
  onViewAll,
  children
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updateScrollArrows = () => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  };

  useEffect(() => {
    updateScrollArrows();
    const timer = setTimeout(updateScrollArrows, 120);
    window.addEventListener('resize', updateScrollArrows);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', updateScrollArrows);
    };
  }, [count]);

  const scrollByAmount = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <section style={{ position: 'relative' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          marginBottom: '0.8rem',
          padding: '0 0.15rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          {icon}
          <h3
            style={{
              fontSize: 'clamp(1.05rem, 1.8vw, 1.32rem)',
              fontWeight: 900,
              color: '#ffffff',
              margin: 0,
              letterSpacing: '-0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {title}
          </h3>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              color: '#a1a1aa',
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
              padding: '0.12rem 0.5rem',
              borderRadius: '999px',
              flexShrink: 0
            }}
          >
            {count}
          </span>
          {badgeText && (
            <span
              className="hide-on-mobile"
              style={{
                fontSize: '0.62rem',
                fontWeight: 900,
                color: '#fbbf24',
                background: 'rgba(245,158,11,0.12)',
                border: '1px solid rgba(245,158,11,0.3)',
                padding: '0.14rem 0.52rem',
                borderRadius: '999px',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                flexShrink: 0
              }}
            >
              {badgeText}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              style={{
                background: 'none',
                border: 'none',
                color: '#fbbf24',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                padding: '0.25rem 0.35rem',
                whiteSpace: 'nowrap'
              }}
            >
              Ver todos <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="hub-carousel-wrap">
        {canScrollLeft && (
          <button
            type="button"
            aria-label={`Anterior en ${title}`}
            className="hub-carousel-btn hub-carousel-btn-left"
            onClick={() => scrollByAmount(-1)}
          >
            <ChevronLeft size={20} strokeWidth={2.75} />
          </button>
        )}

        <div
          ref={trackRef}
          className="hub-carousel-track"
          onScroll={updateScrollArrows}
        >
          {children}
        </div>

        {canScrollRight && (
          <button
            type="button"
            aria-label={`Siguiente en ${title}`}
            className="hub-carousel-btn hub-carousel-btn-right"
            onClick={() => scrollByAmount(1)}
          >
            <ChevronRight size={20} strokeWidth={2.75} />
          </button>
        )}
      </div>
    </section>
  );
};

interface ClientUserHubProps {
  onSelectBusiness: (id: string | null) => void;
  onOpenBusinessLanding?: () => void;
}

export const ClientUserHub: React.FC<ClientUserHubProps> = ({ onSelectBusiness, onOpenBusinessLanding }) => {
  const [savedBusinesses, setSavedBusinesses] = useState<SavedBusiness[]>([]);
  const [user, setUser] = useState<any>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanStep, setScanStep] = useState<'idle' | 'scanning' | 'success'>('idle');
  const [isScanningSimulated, setIsScanningSimulated] = useState(false);
  const [discoverBusinesses, setDiscoverBusinesses] = useState<SavedBusiness[]>([]);
  const [hasMoreBusinesses, setHasMoreBusinesses] = useState(false);
  const [loadingMoreBusinesses, setLoadingMoreBusinesses] = useState(false);
  const [discoverOffset, setDiscoverOffset] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [showShareModal, setShowShareModal] = useState(false);
  const [scheduleModalBusiness, setScheduleModalBusiness] = useState<SavedBusiness | null>(null);

  useEffect(() => {
    if (!showShareModal && !scheduleModalBusiness && !isScanning) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showShareModal, scheduleModalBusiness, isScanning]);
  const [testimonials, setTestimonials] = useState<PlatformTestimonial[]>(DEFAULT_PLATFORM_TESTIMONIALS);
  const [showTestimonialsSection, setShowTestimonialsSection] = useState<boolean>(false);

  // Geolocation ("Cerca de mí") state
  const [userLocation, setUserLocation] = useState<GeoCoords | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [maxRadiusKm, setMaxRadiusKm] = useState<number | null>(15);

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Tu navegador no soporta ubicación GPS.');
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setLocationError('Activa el permiso de ubicación para ver negocios cercanos.');
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 300000 }
    );
  };

  const handleShare = () => {
    setShowShareModal(true);
  };

  const shareMessage = `¡Hola! Te paso un dato que nos conviene a los dos.

Para no interrumpirte cuando estás trabajando (ni yo tener que hacer fila), mira esta app que estoy usando para sacar citas: https://www.miturno.me/

Puedes crear tu perfil gratis en 2 minutos, se ve súper profesional y tus clientes reservan solos.

Pruébala y me avisas para agendar mi próxima cita por ahí.`;

  const handlePlatformShare = (platform: 'whatsapp' | 'gmail' | 'messenger' | 'instagram' | 'copy') => {
    const encodedMessage = encodeURIComponent(shareMessage);
    const url = window.location.origin;

    switch (platform) {
      case 'whatsapp':
        window.open(`https://wa.me/?text=${encodedMessage}`, '_blank');
        break;
      case 'gmail':
        window.open(`mailto:?subject=Invitación a conocer Mi Turno&body=${encodedMessage}`, '_self');
        break;
      case 'messenger':
        // Messenger for mobile web is tricky, this is the most reliable desktop/mobile fallback
        window.open(`https://www.facebook.com/dialog/send?link=${encodeURIComponent(url)}&app_id=2914438852200547&redirect_uri=${encodeURIComponent(url)}`, '_blank');
        break;
      case 'instagram':
        // Instagram doesn't support direct text sharing via URL. We copy to clipboard and open Instagram.
        navigator.clipboard.writeText(shareMessage);
        alert('Mensaje copiado al portapapeles. Ahora abre Instagram y pégalo en un mensaje directo.');
        window.open('https://www.instagram.com/direct/inbox/', '_blank');
        break;
      case 'copy':
        navigator.clipboard.writeText(shareMessage);
        alert('¡Mensaje copiado!');
        break;
    }
    setShowShareModal(false);
  };

  // Resolve each business to ONE exclusive official category so it never duplicates across two category rows.
  const resolveBusinessCategoryId = (biz: SavedBusiness): string => {
    const cleanCat = (biz.category || '').trim();
    const cleanInd = (biz.industry || '').trim();
    const hasExplicitMeta =
      (cleanCat !== '' && cleanCat.toLowerCase() !== 'general') ||
      (cleanInd !== '' && cleanInd.toLowerCase() !== 'general');

    if (hasExplicitMeta) {
      // For shared 'Belleza' category without explicit industry, check name/title to separate Barbería vs Salón
      if (cleanCat.toLowerCase() === 'belleza' && (!cleanInd || cleanInd.toLowerCase() === 'general' || cleanInd.toLowerCase() === 'belleza')) {
        const nameAndTitle = `${biz.name || ''} ${biz.title || ''}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (
          nameAndTitle.includes('salon') ||
          nameAndTitle.includes('una') ||
          nameAndTitle.includes('nail') ||
          nameAndTitle.includes('estetic') ||
          nameAndTitle.includes('peluquer') ||
          nameAndTitle.includes('spa')
        ) {
          return 'salon';
        }
        return 'barberia';
      }
      return resolveNichePresetFromTenant(cleanCat, cleanInd).id;
    }

    // Legacy fallback when neither category nor industry was saved
    return resolveNichePresetFromTenant(biz.name, biz.title).id;
  };

  const matchesCategoryFilter = (biz: SavedBusiness, catId: string) => {
    if (catId === 'Todas') return true;
    return resolveBusinessCategoryId(biz) === catId;
  };

  const getDeviceId = () => {
    let id = localStorage.getItem('myturn_client_device_id');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('myturn_client_device_id', id);
    }
    return id;
  };

  const syncSavedBusinesses = async (userId: string | null) => {
    const deviceId = getDeviceId();
    
    try {
      if (userId) {
        await supabase.from('saved_tenants').update({ user_id: userId }).eq('client_device_id', deviceId).is('user_id', null);
      }

      const query = userId 
        ? supabase.from('saved_tenants').select('tenant_id, is_favorite').eq('user_id', userId)
        : supabase.from('saved_tenants').select('tenant_id, is_favorite').eq('client_device_id', deviceId);
      
      const { data: savedIds, error } = await query;
      
      if (error) throw error;

      if (savedIds && savedIds.length > 0) {
        const ids = savedIds.map(s => s.tenant_id);
        const { data: tenants, error: tError } = await supabase.from('tenants').select('*').in('id', ids);
        if (tError) throw tError;

        if (tenants) {
          setSavedBusinesses(tenants.map(t => {
            const parsedCoords = parseCoordsFromMapUrl(t.map_url);
            return {
              id: t.slug || t.id,
              realId: t.id,
              name: t.name,
              professional: t.professional_name || 'Personal Principal',
              title: t.professional_title || 'Servicios',
              logo: t.logo_url || t.logo || '/logo-myturn.png',
              coverUrl: t.cover_url || undefined,
              address: t.address || undefined,
              brandColor: t.color || '#f59e0b',
              latitude: typeof t.latitude === 'number' ? t.latitude : (parsedCoords?.lat ?? null),
              longitude: typeof t.longitude === 'number' ? t.longitude : (parsedCoords?.lng ?? null),
              isOpen: t.is_open ?? true,
              isPaused: Boolean(t.is_paused),
              schedule: Array.isArray(t.schedule) ? t.schedule : [],
              timeFormat: resolveTimeFormat(t.lunch_break),
              rating: Number(t.rating_value || 5.0),
              lastVisit: 'Guardado',
              category: t.category,
              industry: t.industry,
              isFeatured: Boolean(t.is_featured),
              featuredBadge: t.featured_badge || 'DESTACADO',
              isFavorite: savedIds.find(s => s.tenant_id === t.id)?.is_favorite || false,
              createdAt: t.created_at || ''
            };
          }).sort((a, b) => (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0)));
        }
      } else {
        setSavedBusinesses([]);
      }
    } catch (err) {
      console.warn('Error syncing saved businesses:', err);
      // Fallback: don't block the UI
      setSavedBusinesses([]);
    }
  };

  const toggleFavorite = async (realId: string, currentStatus: boolean, bizSnapshot?: SavedBusiness & { realId?: string }) => {
    const deviceId = getDeviceId();
    const { data: { session } } = await supabase.auth.getSession();
    const newStatus = !currentStatus;

    // Optimistic UI update — works both for already-saved businesses AND directory businesses
    const applyState = (status: boolean) => {
      setSavedBusinesses(prev => {
        const exists = prev.some(b => b.realId === realId);
        let next: SavedBusiness[];
        if (exists) {
          next = prev.map(b => b.realId === realId ? { ...b, isFavorite: status } : b);
        } else if (status) {
          const source = bizSnapshot || discoverBusinesses.find(t => t.realId === realId);
          if (source) {
            next = [...prev, { ...source, isSaved: true, isFavorite: true }];
          } else {
            next = prev;
          }
        } else {
          next = prev;
        }
        return [...next].sort((a, b) => (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0));
      });
    };

    applyState(newStatus);

    try {
      if (session?.user?.id) {
        const { data: existing, error: selErr } = await supabase
          .from('saved_tenants')
          .select('id')
          .eq('tenant_id', realId)
          .eq('user_id', session.user.id)
          .maybeSingle();

        if (selErr) throw selErr;

        if (existing?.id) {
          const { error: updErr } = await supabase
            .from('saved_tenants')
            .update({ is_favorite: newStatus })
            .eq('id', existing.id);
          if (updErr) throw updErr;
        } else {
          const { error: insErr } = await supabase
            .from('saved_tenants')
            .insert({
              tenant_id: realId,
              user_id: session.user.id,
              client_device_id: null,
              is_favorite: newStatus
            });
          if (insErr) throw insErr;
        }
      } else {
        const { data: existing, error: selErr } = await supabase
          .from('saved_tenants')
          .select('id')
          .eq('tenant_id', realId)
          .eq('client_device_id', deviceId)
          .is('user_id', null)
          .maybeSingle();

        if (selErr) throw selErr;

        if (existing?.id) {
          const { error: updErr } = await supabase
            .from('saved_tenants')
            .update({ is_favorite: newStatus })
            .eq('id', existing.id);
          if (updErr) throw updErr;
        } else {
          const { error: insErr } = await supabase
            .from('saved_tenants')
            .insert({
              tenant_id: realId,
              user_id: null,
              client_device_id: deviceId,
              is_favorite: newStatus
            });
          if (insErr) throw insErr;
        }
      }
    } catch (err: any) {
      // Revert optimistic UI update on error
      applyState(currentStatus);
      console.error('Error toggling favorite:', err);
      alert('No se pudo actualizar favoritos: ' + (err.message || 'Intenta nuevamente'));
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (session?.user) {
          setUser(session.user);
          await syncSavedBusinesses(session.user.id);
        } else {
          await syncSavedBusinesses(null);
        }
      } catch (err) {
        console.warn('Auth initialization error:', err);
        // Ensure we still try to sync anonymously
        await syncSavedBusinesses(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        setUser(session.user);
        await syncSavedBusinesses(session.user.id);
        setShowAuth(false);
      } else {
        setUser(null);
        await syncSavedBusinesses(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const DIRECTORY_SELECT_COLUMNS =
    'id, slug, name, professional_name, professional_title, logo_url, logo, cover_url, address, color, latitude, longitude, map_url, is_open, is_paused, schedule, lunch_break, rating_value, category, industry, is_featured, featured_badge, created_at';
  const DIRECTORY_PAGE_SIZE = 60;

  const mapTenantRowToBusiness = (t: any): SavedBusiness => {
    const parsedCoords = parseCoordsFromMapUrl(t.map_url);
    return {
      id: t.slug || t.id,
      realId: t.id,
      name: t.name,
      professional: t.professional_name || 'Personal Principal',
      title: t.professional_title || 'Servicios',
      logo: t.logo_url || t.logo || '/logo-myturn.png',
      coverUrl: t.cover_url || undefined,
      address: t.address || undefined,
      brandColor: t.color || '#f59e0b',
      latitude: typeof t.latitude === 'number' ? t.latitude : (parsedCoords?.lat ?? null),
      longitude: typeof t.longitude === 'number' ? t.longitude : (parsedCoords?.lng ?? null),
      isOpen: t.is_open ?? true,
      isPaused: Boolean(t.is_paused),
      schedule: Array.isArray(t.schedule) ? t.schedule : [],
      timeFormat: resolveTimeFormat(t.lunch_break),
      rating: Number(t.rating_value || 5.0),
      lastVisit: 'Sugerido',
      category: t.category,
      industry: t.industry,
      isFeatured: Boolean(t.is_featured),
      featuredBadge: t.featured_badge || 'DESTACADO',
      createdAt: t.created_at || ''
    };
  };

  const fetchDiscoverBusinesses = async (offset = 0, append = false) => {
    try {
      if (append) setLoadingMoreBusinesses(true);
      let { data, error } = await supabase
        .from('tenants')
        .select(DIRECTORY_SELECT_COLUMNS)
        .order('created_at', { ascending: false })
        .range(offset, offset + DIRECTORY_PAGE_SIZE - 1);

      if (error && String(error.code) === '42703') {
        const retry = await supabase
          .from('tenants')
          .select('*')
          .order('created_at', { ascending: false })
          .range(offset, offset + DIRECTORY_PAGE_SIZE - 1);
        data = retry.data as any;
        error = retry.error;
      }

      if (error) throw error;

      if (data) {
        const mapped = data
          .filter((t: any) => t.name && !String(t.name).startsWith('Invitación:'))
          .map(mapTenantRowToBusiness);

        setHasMoreBusinesses(data.length === DIRECTORY_PAGE_SIZE);
        setDiscoverOffset(offset + data.length);
        setDiscoverBusinesses((prev) => {
          if (!append) return mapped;
          const byId = new Map<string, SavedBusiness>();
          prev.forEach((b) => byId.set(b.realId || b.id, b));
          mapped.forEach((b) => byId.set(b.realId || b.id, b));
          return Array.from(byId.values());
        });
      }
    } catch (err) {
      console.warn('Error fetching discover businesses:', err);
      if (!append) setDiscoverBusinesses([]);
    } finally {
      if (append) setLoadingMoreBusinesses(false);
    }
  };

  // Server-side search so businesses beyond the current page are always discoverable (scales to 5,000+ tenants)
  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const safe = q.replace(/[%_,()]/g, ' ').trim();
        if (!safe) return;
        const orFilter = `name.ilike.%${safe}%,address.ilike.%${safe}%,professional_name.ilike.%${safe}%,category.ilike.%${safe}%,industry.ilike.%${safe}%`;
        let { data, error } = await supabase
          .from('tenants')
          .select(DIRECTORY_SELECT_COLUMNS)
          .or(orFilter)
          .limit(60);

        if (error && String(error.code) === '42703') {
          const retry = await supabase
            .from('tenants')
            .select('*')
            .or(orFilter)
            .limit(60);
          data = retry.data as any;
          error = retry.error;
        }
        if (cancelled || error || !data || data.length === 0) return;

        const mapped = data
          .filter((t: any) => t.name && !String(t.name).startsWith('Invitación:'))
          .map(mapTenantRowToBusiness);

        setDiscoverBusinesses((prev) => {
          const byId = new Map<string, SavedBusiness>();
          prev.forEach((b) => byId.set(b.realId || b.id, b));
          mapped.forEach((b) => byId.set(b.realId || b.id, b));
          return Array.from(byId.values());
        });
      } catch (err) {
        console.warn('Server directory search error:', err);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchTerm]);

  useEffect(() => {
    fetchDiscoverBusinesses();
    const fetchTestimonials = async () => {
      try {
        const { data: settingRow, error: settingErr } = await supabase
          .from('platform_settings')
          .select('value')
          .eq('key', 'show_testimonials')
          .maybeSingle();

        if (!settingErr && settingRow?.value && typeof (settingRow.value as any).enabled === 'boolean') {
          const enabled = Boolean((settingRow.value as any).enabled);
          setShowTestimonialsSection(enabled);
          if (!enabled) return;
        } else {
          const localEnabled = localStorage.getItem('myturn_show_testimonials') === 'true';
          setShowTestimonialsSection(localEnabled);
          if (!localEnabled) return;
        }

        const { data, error } = await supabase
          .from('platform_testimonials')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false })
          .limit(8);
        if (!error && data && data.length > 0) {
          setTestimonials(data as PlatformTestimonial[]);
        }
      } catch {
        setShowTestimonialsSection(localStorage.getItem('myturn_show_testimonials') === 'true');
      }
    };
    fetchTestimonials();
  }, []);

  const allBusinesses = [
    ...savedBusinesses.map(b => ({ ...b, isSaved: true })),
    ...discoverBusinesses.filter(d => !savedBusinesses.some(s => s.realId === d.realId)).map(d => ({ ...d, isSaved: false }))
  ]
    .map((biz) => {
      const distanceKm =
        userLocation && typeof biz.latitude === 'number' && typeof biz.longitude === 'number'
          ? calculateDistanceKm(userLocation.lat, userLocation.lng, biz.latitude, biz.longitude)
          : null;
      return { ...biz, distanceKm };
    })
    .filter(biz => {
      if (!matchesCategoryFilter(biz, selectedCategory)) return false;

      if (userLocation && maxRadiusKm !== null) {
        if (biz.distanceKm === null || biz.distanceKm > maxRadiusKm) return false;
      }

      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase().trim();
      return (
        biz.name.toLowerCase().includes(term) ||
        biz.professional.toLowerCase().includes(term) ||
        biz.title.toLowerCase().includes(term) ||
        (biz.address ? biz.address.toLowerCase().includes(term) : false)
      );
    })
    .sort((a, b) => {
      // When user activates GPS "Cerca de mí", prioritize nearest businesses first
      if (userLocation) {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
      }
      if (a.isFavorite && !b.isFavorite) return -1;
      if (!a.isFavorite && b.isFavorite) return 1;
      if (a.isFeatured && !b.isFeatured) return -1;
      if (!a.isFeatured && b.isFeatured) return 1;
      return 0;
    });

  const featuredBusinesses = allBusinesses.filter(b => b.isFeatured);
  const favoriteBusinesses = allBusinesses.filter(b => b.isFavorite);
  const newestBusinesses = [...allBusinesses]
    .sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    })
    .slice(0, 16);

  const isFilteringView = selectedCategory !== 'Todas' || Boolean(searchTerm.trim()) || Boolean(userLocation);

  const categoryCarousels = (() => {
    const matchedIds = new Set<string>();
    const sections = BUSINESS_NICHE_PRESETS.map((niche) => {
      const items = allBusinesses.filter((biz) => matchesCategoryFilter(biz, niche.id));
      items.forEach((b) => {
        if (b.realId) matchedIds.add(b.realId);
      });
      return {
        id: niche.id,
        label: niche.label,
        iconName: niche.icon,
        items
      };
    }).filter((s) => s.items.length > 0);

    const others = allBusinesses.filter((b) => !b.realId || !matchedIds.has(b.realId));
    if (others.length > 0) {
      sections.push({
        id: 'otros',
        label: 'Más negocios',
        iconName: 'Briefcase' as const,
        items: others
      });
    }
    return sections;
  })();

  const renderBusinessCard = (biz: SavedBusiness, options?: { showNewTag?: boolean; height?: string }) => {
    const accent = biz.brandColor || '#f59e0b';
    const hoursInfo = getBusinessHoursInfo(biz.schedule, biz.isOpen, biz.isPaused, biz.timeFormat);
    return (
      <div
        onClick={() => onSelectBusiness(biz.id)}
        style={{
          position: 'relative',
          width: '100%',
          minWidth: 0,
          height: options?.height || '220px',
          borderRadius: '20px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          cursor: 'pointer',
          transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.25s ease',
          border: biz.isFeatured ? '1px solid rgba(245,158,11,0.45)' : '1px solid rgba(255,255,255,0.1)',
          background: biz.coverUrl
            ? '#09090b'
            : `radial-gradient(circle at top right, ${accent}36 0%, #141418 70%)`,
          boxShadow: '0 14px 30px -18px rgba(0,0,0,0.85)'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-4px)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
        }}
      >
        {/* Full-Bleed Business Image */}
        {biz.coverUrl ? (
          <img
            src={biz.coverUrl}
            alt={biz.name}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <img
            src={biz.logo}
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '-10%',
              width: '120%',
              height: '120%',
              objectFit: 'cover',
              opacity: 0.22,
              filter: 'blur(14px)'
            }}
          />
        )}

        {/* Lower Dark Gradient Overlay */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0.34) 42%, rgba(9,9,11,0.96) 100%)'
          }}
        />

        {/* Top Row: Open/Closed Pill + Badge + Rating + Favorite Star */}
        <div style={{ position: 'relative', zIndex: 5, padding: '0.7rem 0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', minWidth: 0 }}>
            <span
              style={{
                background: 'rgba(9,9,11,0.78)',
                backdropFilter: 'blur(8px)',
                border: `1px solid ${hoursInfo.borderColor}`,
                color: hoursInfo.textColor,
                fontSize: '0.58rem',
                fontWeight: 800,
                padding: '0.18rem 0.5rem',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.26rem',
                whiteSpace: 'nowrap'
              }}
            >
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: hoursInfo.dotColor, boxShadow: `0 0 6px ${hoursInfo.dotColor}` }} />
              {hoursInfo.label}
            </span>

            {options?.showNewTag ? (
              <span
                style={{
                  background: 'rgba(16,185,129,0.2)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(16,185,129,0.5)',
                  color: '#34d399',
                  fontSize: '0.55rem',
                  fontWeight: 900,
                  padding: '0.16rem 0.45rem',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap'
                }}
              >
                NUEVO
              </span>
            ) : biz.isFeatured ? (
              <span
                style={{
                  background: 'rgba(9,9,11,0.72)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(245,158,11,0.45)',
                  color: '#fbbf24',
                  fontSize: '0.55rem',
                  fontWeight: 900,
                  padding: '0.16rem 0.44rem',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.18rem',
                  whiteSpace: 'nowrap'
                }}
              >
                <Star size={8} fill="#fbbf24" color="#fbbf24" /> {biz.featuredBadge || 'DESTACADO'}
              </span>
            ) : null}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0 }}>
            <span
              style={{
                background: 'rgba(9,9,11,0.72)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#ffffff',
                fontSize: '0.64rem',
                fontWeight: 800,
                padding: '0.18rem 0.45rem',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem'
              }}
            >
              <Star size={10} fill="#f59e0b" color="#f59e0b" /> {biz.rating.toFixed(1)}
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (biz.realId) toggleFavorite(biz.realId, !!biz.isFavorite, biz);
              }}
              title={biz.isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                background: biz.isFavorite ? 'rgba(245,158,11,0.22)' : 'rgba(9,9,11,0.72)',
                backdropFilter: 'blur(8px)',
                border: biz.isFavorite ? '1px solid rgba(245,158,11,0.65)' : '1px solid rgba(255,255,255,0.16)',
                color: biz.isFavorite ? '#fbbf24' : '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <Star size={13} fill={biz.isFavorite ? '#fbbf24' : 'none'} />
            </button>
          </div>
        </div>

        {/* Bottom Integrated Overlay: Logo + Name + Location + Hours */}
        <div
          style={{
            position: 'relative',
            zIndex: 5,
            padding: '0.75rem 0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.45rem',
            minWidth: 0,
            width: '100%'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, width: '100%' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                overflow: 'hidden',
                border: `1.5px solid ${accent}`,
                background: '#09090b',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(0,0,0,0.55)'
              }}
            >
              <img src={biz.logo} alt={biz.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>

            <div style={{ minWidth: 0, flex: 1, textAlign: 'left', overflow: 'hidden' }}>
              <h4
                style={{
                  fontSize: '0.96rem',
                  fontWeight: 900,
                  margin: 0,
                  color: '#ffffff',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textShadow: '0 2px 10px rgba(0,0,0,0.75)'
                }}
              >
                {biz.name}
              </h4>
              <p
                style={{
                  fontSize: '0.7rem',
                  color: '#e4e4e7',
                  margin: '0.14rem 0 0',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  minWidth: 0,
                  width: '100%',
                  overflow: 'hidden'
                }}
              >
                <MapPin size={10} color="#fbbf24" style={{ flexShrink: 0 }} />
                {typeof biz.distanceKm === 'number' && (
                  <span style={{ color: '#34d399', fontWeight: 800, flexShrink: 0, whiteSpace: 'nowrap' }}>
                    A {formatDistance(biz.distanceKm)} •
                  </span>
                )}
                <span style={{ minWidth: 0, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                  {biz.address || biz.industry || biz.professional}
                </span>
              </p>
            </div>
          </div>

          {/* Working hours strip + Ver horario button */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', paddingTop: '0.35rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <span
              style={{
                fontSize: '0.68rem',
                color: '#d4d4d8',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              <Clock size={10} color="#fbbf24" style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{hoursInfo.todayLabel}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setScheduleModalBusiness(biz);
              }}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.16)',
                color: '#fafafa',
                borderRadius: '999px',
                padding: '0.15rem 0.55rem',
                fontSize: '0.62rem',
                fontWeight: 800,
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              Horario
            </button>
          </div>
        </div>
      </div>
    );
  };

  const linkBusiness = async (biz: SavedBusiness & { realId?: string }) => {
    try {
      const deviceId = getDeviceId();
      const { data: { session } } = await supabase.auth.getSession();
      
      if (biz.realId) {
        if (session?.user?.id) {
          const { data: existing } = await supabase
            .from('saved_tenants')
            .select('id')
            .eq('tenant_id', biz.realId)
            .eq('user_id', session.user.id)
            .maybeSingle();
          if (!existing?.id) {
            const { error } = await supabase.from('saved_tenants').insert({
              client_device_id: null,
              tenant_id: biz.realId,
              user_id: session.user.id,
              is_favorite: false
            });
            if (error) throw error;
          }
        } else {
          const { data: existing } = await supabase
            .from('saved_tenants')
            .select('id')
            .eq('tenant_id', biz.realId)
            .eq('client_device_id', deviceId)
            .is('user_id', null)
            .maybeSingle();
          if (!existing?.id) {
            const { error } = await supabase.from('saved_tenants').insert({
              client_device_id: deviceId,
              tenant_id: biz.realId,
              user_id: null,
              is_favorite: false
            });
            if (error) throw error;
          }
        }
      }
      
      setSavedBusinesses([...savedBusinesses, { ...biz, isSaved: true }]);
      setSearchTerm('');
    } catch (err) {
      console.error('Error linking business:', err);
      alert('Error al guardar el negocio. Inténtalo de nuevo.');
    }
  };

  const startScan = () => {
    setIsScanning(true);
    setScanStep('scanning');
    setIsScanningSimulated(false);
  };

  useEffect(() => {
    if (isScanning && !isScanningSimulated) {
      const scanner = new Html5QrcodeScanner("reader", { 
        fps: 10, 
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0
      }, false);

      scanner.render(async (decodedText) => {
        let slug = decodedText;
        if (decodedText.includes('/')) {
           const parts = decodedText.split('/');
           slug = parts[parts.length - 1];
        }

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
        const { data } = isUuid
          ? await supabase.from('tenants').select('*').or(`slug.eq.${slug},id.eq.${slug}`).maybeSingle()
          : await supabase.from('tenants').select('*').eq('slug', slug).maybeSingle();
        if (data) {
          scanner.clear();
          const biz = {
            id: data.slug || data.id,
            realId: data.id,
            name: data.name,
            professional: data.professional_name || 'Personal Principal',
            title: data.professional_title || 'Servicios',
            logo: data.logo_url || data.logo || 'https://images.unsplash.com/photo-1593702295974-2510d9ec9a57?w=128&h=128&fit=crop',
            rating: 5.0,
            lastVisit: 'Recién Escaneado'
          };
          await linkBusiness(biz as any);
          setScanStep('success');
          setTimeout(() => {
            setIsScanning(false);
            setScanStep('idle');
          }, 1500);
        }
      }, () => {});

      return () => {
        scanner.clear();
      };
    }
  }, [isScanning]);

  if (loading) {
     return <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="animate-fade-in hub-shell">
      
      {showAuth && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem' }}>
          <ClientAuth onSuccess={() => setShowAuth(false)} onClose={() => setShowAuth(false)} />
        </div>
      )}

      {/* Wide Centered Fresha-Style Marketplace Header (Hero + Search + Categories inside) */}
      <div className="hub-hero">
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ maxWidth: '760px', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ fontSize: 'clamp(1.42rem, 3.2vw, 2.55rem)', fontWeight: 900, margin: 0, lineHeight: 1.12, letterSpacing: '-0.03em' }}>
              No pierdas <span style={{ color: 'var(--primary)' }}>tiempo</span> esperando.{' '}
              <span style={{ color: 'var(--primary)', display: 'inline-block' }}>Haz fila desde tu celular.</span>
            </h2>
            <p style={{ fontSize: 'clamp(0.82rem, 1.2vw, 0.98rem)', color: 'var(--text-muted)', margin: '0.6rem auto 0', maxWidth: '580px', lineHeight: 1.48 }}>
              Descubre negocios cerca de ti, consulta su fila en vivo y agenda tu próxima cita en segundos.
            </p>
          </div>

          <div className="hub-hero-search-row">
            <div style={{ position: 'relative', flex: 1 }}>
              <Search style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={20} />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Busca por nombre, servicio, sector o ciudad..." 
                style={{ width: '100%', padding: '1.1rem 1rem 1.1rem 3rem', borderRadius: '16px', background: 'rgba(15,15,19,0.92)', border: '1px solid rgba(255,255,255,0.14)', color: 'var(--text)', boxShadow: '0 10px 25px -10px rgba(0,0,0,0.6)', fontSize: '0.92rem' }}
              />
            </div>
            <button 
              onClick={startScan}
              title="Escanear código QR del negocio"
              className="btn btn-outline" 
              style={{ width: '56px', height: '56px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '16px', background: 'rgba(15,15,19,0.92)', border: '1px solid rgba(255,255,255,0.14)', flexShrink: 0 }}
            >
              <QrCode size={22} />
            </button>
          </div>

          {/* Centered Geolocation Bar: "Cerca de mí" + Radius Filter */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
            <button
              type="button"
              onClick={() => {
                if (userLocation) {
                  setUserLocation(null);
                  setLocationError(null);
                } else {
                  handleRequestLocation();
                }
              }}
              disabled={isLocating}
              style={{
                padding: '0.42rem 0.85rem',
                borderRadius: '999px',
                border: userLocation ? '1px solid #10b981' : '1px solid rgba(245,158,11,0.45)',
                background: userLocation ? 'rgba(16,185,129,0.16)' : 'rgba(9,9,11,0.55)',
                color: userLocation ? '#34d399' : '#fbbf24',
                fontSize: '0.73rem',
                fontWeight: 800,
                cursor: isLocating ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              {isLocating ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Navigation size={13} />
              )}
              {isLocating ? 'Ubicando...' : userLocation ? 'Cerca de mí activo' : 'Negocios cerca de mí'}
              {userLocation && <X size={12} />}
            </button>

            {userLocation && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                {([5, 15, 30, null] as const).map((rad) => {
                  const active = maxRadiusKm === rad;
                  return (
                    <button
                      key={String(rad)}
                      type="button"
                      onClick={() => setMaxRadiusKm(rad)}
                      style={{
                        padding: '0.35rem 0.65rem',
                        borderRadius: '999px',
                        border: active ? '1px solid var(--primary)' : '1px solid rgba(255,255,255,0.12)',
                        background: active ? 'var(--primary)' : 'rgba(9,9,11,0.55)',
                        color: active ? '#09090b' : '#d4d4d8',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      {rad === null ? 'Todos' : `< ${rad} km`}
                    </button>
                  );
                })}
              </div>
            )}

            {locationError && (
              <span style={{ fontSize: '0.68rem', color: '#fca5a5', fontWeight: 600 }}>
                {locationError}
              </span>
            )}
          </div>

          {/* Centered Category Icons inside the Hero Box */}
          <div className="hub-categories-bar">
            <button
              type="button"
              onClick={() => setSelectedCategory('Todas')}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.35rem',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '0.15rem',
                width: '68px'
              }}
            >
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '14px',
                  background: selectedCategory === 'Todas' ? 'var(--primary)' : 'rgba(9,9,11,0.68)',
                  border:
                    selectedCategory === 'Todas'
                      ? '1.5px solid var(--primary)'
                      : '1px solid rgba(255,255,255,0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow:
                    selectedCategory === 'Todas'
                      ? '0 6px 18px rgba(245,158,11,0.32)'
                      : 'var(--shadow-flat)',
                  transition: 'all 0.2s ease'
                }}
              >
                <LayoutGrid size={19} color={selectedCategory === 'Todas' ? '#09090b' : 'var(--text-muted)'} />
              </div>
              <span
                style={{
                  fontSize: '0.64rem',
                  fontWeight: 800,
                  color: selectedCategory === 'Todas' ? 'var(--primary)' : 'var(--text-muted)',
                  textAlign: 'center',
                  lineHeight: 1.15
                }}
              >
                Todas
              </span>
            </button>

            {BUSINESS_NICHE_PRESETS.map((niche) => {
              const isActive = selectedCategory === niche.id;
              return (
                <button
                  key={niche.id}
                  type="button"
                  onClick={() => setSelectedCategory(isActive ? 'Todas' : niche.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '0.15rem',
                    width: '68px'
                  }}
                >
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '14px',
                      background: isActive ? 'var(--primary)' : 'rgba(9,9,11,0.68)',
                      border: isActive ? '1.5px solid var(--primary)' : '1px solid rgba(255,255,255,0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: isActive
                        ? '0 6px 18px rgba(245,158,11,0.32)'
                        : 'var(--shadow-flat)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <NicheIcon
                      name={niche.icon}
                      size={19}
                      color={isActive ? '#09090b' : '#fbbf24'}
                    />
                  </div>
                  <span
                    style={{
                      fontSize: '0.64rem',
                      fontWeight: 800,
                      color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                      textAlign: 'center',
                      lineHeight: 1.15
                    }}
                  >
                    {niche.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ====================================================================
          DISCOVERY VIEW (Fresha-Style Horizontal Carousels) vs FILTERED GRID
         ==================================================================== */}
      {!isFilteringView ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
          {/* 1. User Favorites Strip */}
          {favoriteBusinesses.length > 0 && (
            <BusinessCarouselRow
              title="Tus Favoritos"
              icon={<Star size={18} fill="#fbbf24" color="#fbbf24" />}
              count={favoriteBusinesses.length}
            >
              {favoriteBusinesses.map((biz) => (
                <div key={"fav-" + biz.realId} className="hub-carousel-item">
                  {renderBusinessCard(biz)}
                </div>
              ))}
            </BusinessCarouselRow>
          )}

          {/* 2. Featured / Sponsored Strip */}
          {featuredBusinesses.length > 0 && (
            <BusinessCarouselRow
              title="Destacados"
              icon={<Star size={18} fill="#f59e0b" color="#f59e0b" />}
              count={featuredBusinesses.length}
              badgeText="Recomendados"
            >
              {featuredBusinesses.map((biz) => (
                <div key={"featured-" + biz.realId} className="hub-carousel-item">
                  {renderBusinessCard(biz)}
                </div>
              ))}
            </BusinessCarouselRow>
          )}

          {/* 3. Newest Businesses Horizontal Strip */}
          {newestBusinesses.length > 0 && (
            <BusinessCarouselRow
              title="Nuevos en Mi Turno"
              icon={<Sparkles size={18} color="#34d399" />}
              count={newestBusinesses.length}
              badgeText="Recién llegados"
            >
              {newestBusinesses.map((biz) => (
                <div key={"new-" + biz.realId} className="hub-carousel-item">
                  {renderBusinessCard(biz, { showNewTag: true })}
                </div>
              ))}
            </BusinessCarouselRow>
          )}

          {/* 4. Category Horizontal Carousels */}
          {categoryCarousels.map((cat) => (
            <BusinessCarouselRow
              key={"cat-row-" + cat.id}
              title={cat.label}
              icon={<NicheIcon name={cat.iconName} size={18} color="#fbbf24" />}
              count={cat.items.length}
              onViewAll={cat.id !== "otros" ? () => setSelectedCategory(cat.id) : undefined}
            >
              {cat.items.map((biz) => (
                <div key={`cat-${cat.id}-${biz.realId}`} className="hub-carousel-item">
                  {renderBusinessCard(biz)}
                </div>
              ))}
            </BusinessCarouselRow>
          ))}

          {allBusinesses.length === 0 && (
            <div style={{ padding: "3rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
              <Search size={40} style={{ opacity: 0.2, marginBottom: "1rem" }} />
              <p style={{ fontWeight: 700 }}>Aún no hay negocios publicados</p>
            </div>
          )}
        </div>
      ) : (
        /* Filtered Grid View (Category selected, Search active, or GPS Nearby active) */
        <section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1.1rem", padding: "0 0.15rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
              <h3 style={{ fontSize: "clamp(1.08rem, 1.8vw, 1.35rem)", fontWeight: 900, color: "white", margin: 0 }}>
                {searchTerm
                  ? `Resultados para "${searchTerm}"`
                  : selectedCategory !== "Todas"
                  ? BUSINESS_NICHE_PRESETS.find((n) => n.id === selectedCategory)?.label || "Categoría"
                  : "Negocios cerca de ti"}
              </h3>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 800,
                  color: "#a1a1aa",
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  padding: "0.14rem 0.55rem",
                  borderRadius: "999px"
                }}
              >
                {allBusinesses.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("Todas");
                setSearchTerm("");
                setUserLocation(null);
              }}
              style={{
                background: "rgba(245,158,11,0.12)",
                border: "1px solid rgba(245,158,11,0.35)",
                borderRadius: "999px",
                padding: "0.35rem 0.85rem",
                fontSize: "0.76rem",
                color: "#fbbf24",
                fontWeight: 800,
                cursor: "pointer"
              }}
            >
              Ver todas las categorías
            </button>
          </div>

          {allBusinesses.length === 0 ? (
            <div style={{ padding: "3rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
              <Search size={40} style={{ opacity: 0.2, marginBottom: "1rem" }} />
              <p style={{ fontWeight: 700 }}>
                {userLocation && maxRadiusKm !== null
                  ? `No hay negocios con GPS registrado a menos de ${maxRadiusKm} km`
                  : "No encontramos lo que buscas"}
              </p>
              <p style={{ fontSize: "0.8rem", marginBottom: "1rem" }}>
                {userLocation && maxRadiusKm !== null
                  ? "Amplía el radio o mira todos los negocios disponibles"
                  : "Prueba con otra palabra o categoría"}
              </p>
              {userLocation && maxRadiusKm !== null && (
                <button
                  type="button"
                  onClick={() => setMaxRadiusKm(null)}
                  className="btn btn-primary"
                  style={{ padding: "0.55rem 1.1rem", fontSize: "0.78rem", fontWeight: 800 }}
                >
                  Ver todos los negocios
                </button>
              )}
            </div>
          ) : (
            <div className="hub-grid">
              {allBusinesses.map((biz) => (
                <div key={"grid-" + biz.realId}>
                  {renderBusinessCard(biz)}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {hasMoreBusinesses && (
        <div style={{ display: 'flex', justifyContent: 'center', margin: '0.35rem 0 0.75rem' }}>
          <button
            type="button"
            onClick={() => fetchDiscoverBusinesses(discoverOffset, true)}
            disabled={loadingMoreBusinesses}
            style={{
              padding: '0.7rem 1.45rem',
              borderRadius: '999px',
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#f4f4f5',
              fontSize: '0.84rem',
              fontWeight: 800,
              cursor: loadingMoreBusinesses ? 'wait' : 'pointer',
              opacity: loadingMoreBusinesses ? 0.65 : 1
            }}
          >
            {loadingMoreBusinesses ? 'Cargando más negocios...' : 'Cargar más negocios'}
          </button>
        </div>
      )}

      {/* Animated Hand-Holding-iPhone Live Chronometer Recommendation Banner */}
      <AnimatedPhoneShowcase
        onShare={handleShare}
        onOpenBusinessLanding={onOpenBusinessLanding}
      />

      {/* Compact User & Business Testimonials (República Dominicana) */}
      {showTestimonialsSection && testimonials.length > 0 && (
        <section style={{ marginTop: '0.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', padding: '0 0.15rem' }}>
            <h3 style={{ fontSize: 'clamp(0.98rem, 1.5vw, 1.15rem)', fontWeight: 900, color: '#ffffff', margin: 0, letterSpacing: '-0.01em' }}>
              Lo que opinan nuestros usuarios
            </h3>
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#a1a1aa', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <Star size={12} fill="#fbbf24" color="#fbbf24" /> 5.0
            </span>
          </div>

          <div className="hub-testimonials-grid">
            {testimonials.slice(0, 4).map((t) => {
              const ratingCount = Math.min(5, Math.max(1, Number(t.rating) || 5));
              const initials = (t.author_name || 'MT')
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() || '')
                .join('');

              return (
                <article key={t.id} className="hub-testimonial-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.18rem' }} aria-label={`${ratingCount} de 5 estrellas`}>
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        size={12}
                        fill={idx < ratingCount ? '#fbbf24' : 'transparent'}
                        color={idx < ratingCount ? '#fbbf24' : 'rgba(255,255,255,0.2)'}
                      />
                    ))}
                  </div>

                  <h4
                    style={{
                      fontSize: '0.86rem',
                      fontWeight: 800,
                      color: '#ffffff',
                      margin: 0,
                      lineHeight: 1.25
                    }}
                  >
                    {t.title}
                  </h4>

                  <p
                    style={{
                      fontSize: '0.76rem',
                      color: '#a1a1aa',
                      margin: 0,
                      lineHeight: 1.45,
                      display: '-webkit-box',
                      WebkitLineClamp: 4,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden'
                    }}
                  >
                    {t.comment}
                  </p>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: '0.5rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.55rem'
                    }}
                  >
                    {t.author_photo_url ? (
                      <img
                        src={t.author_photo_url}
                        alt={t.author_name}
                        loading="lazy"
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '999px',
                          objectFit: 'cover',
                          border: '1px solid rgba(255,255,255,0.16)',
                          flexShrink: 0
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '999px',
                          background: 'rgba(245,158,11,0.16)',
                          border: '1px solid rgba(245,158,11,0.35)',
                          color: '#fbbf24',
                          fontSize: '0.7rem',
                          fontWeight: 900,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        {initials}
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.77rem',
                          fontWeight: 800,
                          color: '#f4f4f5',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {t.author_name}
                      </div>
                      <div
                        style={{
                          fontSize: '0.67rem',
                          color: '#71717a',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        {t.author_location}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Unified Visual Recommendation Banner (Barbershop Showcase) */}
      <section
        style={{
          position: 'relative',
          borderRadius: '24px',
          overflow: 'hidden',
          minHeight: '215px',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          boxShadow: '0 18px 45px -20px rgba(0, 0, 0, 0.85), 0 0 28px -15px rgba(245, 158, 11, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          transition: 'transform 0.2s ease'
        }}
      >
        <img
          src="/myturn-local-showcase.jpg"
          alt="Mi Turno en pantalla dentro del local"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '56% center'
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(9,9,11,0.14) 0%, rgba(9,9,11,0.42) 45%, rgba(9,9,11,0.95) 100%)'
          }}
        />
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '1.25rem 1.35rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem'
          }}
        >
          <div>
            <h4
              style={{
                fontSize: '1.08rem',
                fontWeight: 900,
                margin: '0 0 0.25rem 0',
                color: '#ffffff',
                lineHeight: 1.22,
                textShadow: '0 2px 12px rgba(0,0,0,0.65)'
              }}
            >
              Recomienda <span style={{ color: '#fbbf24' }}>Mi Turno</span> a esos negocios donde tienes que esperar...
            </h4>
            <p style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.82)', margin: 0, fontWeight: 600, lineHeight: 1.4 }}>
              y olvídate de hacer fila.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleShare}
              title="Compartir Mi Turno"
              style={{
                background: 'var(--primary)',
                padding: '0.52rem 1rem',
                borderRadius: '999px',
                border: 'none',
                color: '#09090b',
                fontWeight: 900,
                fontSize: '0.78rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                cursor: 'pointer',
                flexShrink: 0,
                boxShadow: '0 6px 18px rgba(245, 158, 11, 0.35)'
              }}
            >
              <Share2 size={15} strokeWidth={2.75} />
              Compartir
            </button>

            {onOpenBusinessLanding && (
              <button
                type="button"
                onClick={onOpenBusinessLanding}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  color: '#fbbf24',
                  padding: '0.5rem 0.95rem',
                  borderRadius: '999px',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer'
                }}
              >
                Conocer más <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* QR Scanning Modal (Portal to body so it always centers in viewport) */}
      {isScanning && typeof document !== 'undefined' && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.95)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2rem', backdropFilter: 'blur(10px)' }}>
          <button onClick={() => setIsScanning(false)} style={{ position: 'absolute', top: '2rem', right: '2rem', background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}><X size={32} /></button>
          <div style={{ position: 'relative', width: '300px', height: '300px' }}>
            <div id="reader" style={{ width: '100%', height: '100%', border: '4px solid rgba(245,158,11,0.3)', borderRadius: '32px', overflow: 'hidden', background: '#000' }}></div>
            <div style={{ position: 'absolute', top: 20, left: 20, width: 50, height: 50, borderLeft: '6px solid var(--primary)', borderTop: '6px solid var(--primary)', borderRadius: '12px 0 0 0' }} />
            <div style={{ position: 'absolute', top: 20, right: 20, width: 50, height: 50, borderRight: '6px solid var(--primary)', borderTop: '6px solid var(--primary)', borderRadius: '0 12px 0 0' }} />
            <div style={{ position: 'absolute', bottom: 20, left: 20, width: 50, height: 50, borderLeft: '6px solid var(--primary)', borderBottom: '6px solid var(--primary)', borderRadius: '0 0 0 12px' }} />
            <div style={{ position: 'absolute', bottom: 20, right: 20, width: 50, height: 50, borderRight: '6px solid var(--primary)', borderBottom: '6px solid var(--primary)', borderRadius: '0 0 12px 0' }} />
          </div>
          <p style={{ color: 'white', fontWeight: 800, letterSpacing: '1px' }}>ESCANEA EL CÓDIGO QR</p>
        </div>,
        document.body
      )}
      {/* Share Options Modal (Portal to body so it always centers in visible viewport without scrolling) */}
      {showShareModal && typeof document !== 'undefined' && createPortal(
        <div 
          style={{ 
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.84)', zIndex: 9999, 
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(6px)',
            overflowY: 'auto'
          }}
          onClick={() => setShowShareModal(false)}
        >
          <div 
            style={{ 
              background: '#0a0a0a', borderRadius: '24px', width: '100%', maxWidth: '340px', 
              padding: '1.75rem', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', gap: '1.25rem',
              animation: 'slideUp 0.25s ease-out',
              margin: 'auto',
              boxShadow: '0 24px 60px rgba(0,0,0,0.75)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ textAlign: 'center' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: '0.4rem', color: '#fff' }}>Recomendar Mi Turno</h3>
              <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)', margin: 0 }}>Selecciona dónde quieres recomendar Mi Turno</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
              <button 
                onClick={() => handlePlatformShare('whatsapp')}
                style={{ background: 'rgba(37, 211, 102, 0.1)', border: '1.5px solid rgba(255,255,255,0.45)', padding: '0.95rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: '#fff' }}
              >
                <div style={{ color: '#25D366' }}>
                  <Phone size={24} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>WhatsApp</span>
              </button>

              <button 
                onClick={() => handlePlatformShare('instagram')}
                style={{ background: 'rgba(225, 48, 108, 0.1)', border: '1.5px solid rgba(255,255,255,0.45)', padding: '0.95rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: '#fff' }}
              >
                <div style={{ color: '#E1306C' }}>
                  <Camera size={24} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>Instagram</span>
              </button>

              <button 
                onClick={() => handlePlatformShare('messenger')}
                style={{ background: 'rgba(59, 89, 152, 0.1)', border: '1.5px solid rgba(255,255,255,0.45)', padding: '0.95rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: '#fff' }}
              >
                <div>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 2C6.477 2 2 6.145 2 11.258C2 14.17 3.433 16.738 5.659 18.326V22L9.154 20.081C10.065 20.334 11.026 20.472 12.022 20.472C17.545 20.472 22 16.327 22 11.214C22 6.101 17.545 2 12.022 2H12Z" fill="#00B2FF"/>
                    <path d="M7 13.5L10.5 9.5L13.5 13L17 9.5L13.5 13.5L10.5 10L7 13.5Z" fill="white"/>
                  </svg>
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>Messenger</span>
              </button>

              <button 
                onClick={() => handlePlatformShare('gmail')}
                style={{ background: 'rgba(234, 67, 53, 0.1)', border: '1.5px solid rgba(255,255,255,0.45)', padding: '0.95rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: '#fff' }}
              >
                <div>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M2 4.5L2 18.5C2 19.3284 2.67157 20 3.5 20H5.5V8.5L12 13L18.5 8.5V20H20.5C21.3284 20 22 19.3284 22 18.5V4.5L12 11.5L2 4.5Z" fill="#EA4335"/>
                  </svg>
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>Gmail</span>
              </button>
            </div>

            <button 
              onClick={() => handlePlatformShare('copy')}
              style={{ width: '100%', background: '#27272a', border: '1px solid rgba(255,255,255,0.1)', padding: '0.75rem', borderRadius: '12px', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', color: '#fff' }}
            >
              Copiar Mensaje Completo
            </button>
            
            <button 
              onClick={() => setShowShareModal(false)}
              style={{ width: '100%', background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}
            >
              Cancelar
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Business Working Hours Modal (Portal to body) */}
      {scheduleModalBusiness && typeof document !== 'undefined' && createPortal((() => {
        const info = getBusinessHoursInfo(
          scheduleModalBusiness.schedule,
          scheduleModalBusiness.isOpen,
          scheduleModalBusiness.isPaused,
          scheduleModalBusiness.timeFormat
        );
        return (
          <div
            onClick={() => setScheduleModalBusiness(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.82)',
              backdropFilter: 'blur(8px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.25rem',
              overflowY: 'auto'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="card animate-scale-in"
              style={{
                width: '100%',
                maxWidth: '380px',
                padding: '1.4rem',
                borderRadius: '22px',
                background: '#121216',
                border: '1px solid rgba(255,255,255,0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
                margin: 'auto'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                  <img
                    src={scheduleModalBusiness.logo}
                    alt={scheduleModalBusiness.name}
                    style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--primary)', flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 900, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {scheduleModalBusiness.name}
                    </h4>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        marginTop: '0.2rem',
                        padding: '0.12rem 0.5rem',
                        borderRadius: '999px',
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        background: info.bgColor,
                        color: info.textColor,
                        border: `1px solid ${info.borderColor}`
                      }}
                    >
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: info.dotColor }} />
                      {info.label}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScheduleModalBusiness(null)}
                  style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: '#fff', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Clock size={12} color="var(--primary)" /> Horarios de trabajo
                </div>

                {info.hasSchedule ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginTop: '0.15rem' }}>
                    {info.weekRows.map((row) => (
                      <div
                        key={row.day}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '0.48rem 0.7rem',
                          borderRadius: '10px',
                          background: row.isToday ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.03)',
                          border: row.isToday ? '1px solid rgba(245,158,11,0.4)' : '1px solid rgba(255,255,255,0.05)'
                        }}
                      >
                        <span style={{ fontSize: '0.8rem', fontWeight: row.isToday ? 900 : 600, color: row.isToday ? '#fbbf24' : '#e4e4e7' }}>
                          {row.day} {row.isToday ? '(Hoy)' : ''}
                        </span>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: row.isOpen ? '#fafafa' : '#f87171' }}>
                          {row.hoursFormatted}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: '0.85rem', borderRadius: '12px', background: 'rgba(255,255,255,0.04)', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                    Este negocio aún no ha detallado sus días de apertura. Estado actual: <strong style={{ color: info.textColor }}>{info.label}</strong>.
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const targetId = scheduleModalBusiness.id;
                  setScheduleModalBusiness(null);
                  onSelectBusiness(targetId);
                }}
                style={{ width: '100%', padding: '0.75rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
              >
                Entrar al negocio <ArrowRight size={15} />
              </button>
            </div>
          </div>
        );
      })(), document.body)}
    </div>
  );
};
