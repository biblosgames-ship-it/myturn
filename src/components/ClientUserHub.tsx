import { LayoutGrid, Clock, Star, ArrowRight, Search, Plus, QrCode, X, CheckCircle2, Loader2, User, LogOut, Edit3, Phone, Mail, Settings, Scissors, Heart, Sparkles, Footprints, Camera, Share2, Facebook, Car, Briefcase, Book, Home, Dumbbell, Ticket, Megaphone, MapPin, Navigation } from 'lucide-react';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { ClientAuth } from './ClientAuth';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { BUSINESS_NICHE_PRESETS } from '../lib/businessPresets';
import { NicheIcon } from './ui/NicheIcon';
import { parseCoordsFromMapUrl, calculateDistanceKm, formatDistance, type GeoCoords } from '../lib/geoUtils';
import { getBusinessHoursInfo } from '../lib/scheduleUtils';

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
}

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
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [showShareModal, setShowShareModal] = useState(false);
  const [scheduleModalBusiness, setScheduleModalBusiness] = useState<SavedBusiness | null>(null);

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

  const shareMessage = `¡Hola! 😃
Quería contarte sobre Mi Turno, es una aplicación que uso para agendar mis citas sin necesidad de hacer fila, si la implementas en tu negocio, me ayudarías a aprovechar mejor mi tiempo. 

Te dejo el link para que la pruebes: ${window.location.origin}/

Estoy seguro de que te va a encantar y te ahorrará muchísimo tiempo y llevara tu negocio a otro nivel. 

Solo tienes que accede como profesional y crear una cuenta free. Configurala con tu marca, logo, colores, ubicación, horarios, servicios y demás en la sección ⚙️ Local. 

Comparte tu negocio con tus otros clientes e invitalos a agendar su próxima cita descargando la webapp desde su navegador agregándola a la pantalla principal. 

Listo, ya tienes una página web profesional de tu negocio que a la vez es; 
       a. agenda
       b. gestor de turnos en vivo cronometrado. 
       c. comunicación con tus clientes. 
       d. gestor de cobros y finanzas. 
       e. generador de reportes estadísticos. 
       f. canal de difusión y promoción. 
       g. inventario inteligente. 
       h. y asistente personal. 

¡Cuéntame qué tal te va! Espero agendar mi proxima cita por Mi Turno.`;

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

  const matchesCategoryFilter = (biz: SavedBusiness, catId: string) => {
    if (catId === 'Todas') return true;
    const haystack = `${biz.category || ''} ${biz.industry || ''} ${biz.name || ''} ${biz.title || ''}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    switch (catId) {
      case 'barberia':
        return (
          haystack.includes('barber') ||
          (biz.category === 'Belleza' &&
            !haystack.includes('salon') &&
            !haystack.includes('una') &&
            !haystack.includes('nail') &&
            !haystack.includes('estetic'))
        );
      case 'salon':
        return (
          haystack.includes('salon') ||
          haystack.includes('una') ||
          haystack.includes('nail') ||
          haystack.includes('estetic') ||
          haystack.includes('peluquer') ||
          haystack.includes('spa')
        );
      case 'clinica':
        return (
          biz.category === 'Salud / Bienestar' ||
          haystack.includes('clinic') ||
          haystack.includes('salud') ||
          haystack.includes('dental') ||
          haystack.includes('medic') ||
          haystack.includes('consultor') ||
          haystack.includes('bienestar')
        );
      case 'vehiculos':
        return (
          biz.category === 'Vehículos' ||
          haystack.includes('vehic') ||
          haystack.includes('auto') ||
          haystack.includes('taller') ||
          haystack.includes('lavado') ||
          haystack.includes('detailing')
        );
      case 'fitness':
        return (
          biz.category === 'Gimnasio' ||
          haystack.includes('gimnasio') ||
          haystack.includes('gym') ||
          haystack.includes('fitness') ||
          haystack.includes('entrenador') ||
          haystack.includes('training')
        );
      case 'profesional':
        return (
          biz.category === 'Servicios Profesionales' ||
          haystack.includes('profesional') ||
          haystack.includes('asesor') ||
          haystack.includes('consultor') ||
          haystack.includes('estudio')
        );
      default:
        return true;
    }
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
              rating: Number(t.rating_value || 5.0),
              lastVisit: 'Guardado',
              category: t.category,
              industry: t.industry,
              isFeatured: Boolean(t.is_featured),
              featuredBadge: t.featured_badge || 'DESTACADO',
              isFavorite: savedIds.find(s => s.tenant_id === t.id)?.is_favorite || false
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

  const fetchDiscoverBusinesses = async () => {
    try {
      const { data, error } = await supabase
        .from('tenants')
        .select('*')
        .order('is_featured', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(40);

      if (error) throw error;
      
      if (data) {
        setDiscoverBusinesses(data.map(t => {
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
            rating: Number(t.rating_value || 5.0),
            lastVisit: 'Sugerido',
            category: t.category,
            industry: t.industry,
            isFeatured: Boolean(t.is_featured),
            featuredBadge: t.featured_badge || 'DESTACADO'
          };
        }));
      }
    } catch (err) {
      console.warn('Error fetching discover businesses:', err);
      // No businesses found? Keep it empty but don't crash
      setDiscoverBusinesses([]);
    }
  };

  useEffect(() => {
    fetchDiscoverBusinesses();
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
    <div className="animate-fade-in" style={{ width: '100%', maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '0.5rem 0.5rem 2rem', overflowX: 'hidden' }}>
      
      {showAuth && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem' }}>
          <ClientAuth onSuccess={() => setShowAuth(false)} onClose={() => setShowAuth(false)} />
        </div>
      )}

      {/* Marketplace Header (Hero) */}
      <div style={{ 
        padding: '1.5rem 1rem', 
        borderRadius: 'var(--radius-lg)', 
        background: 'linear-gradient(135deg, rgba(245,158,11,0.15) 0%, rgba(24,24,27,0.4) 100%)',
        border: '1px solid rgba(245,158,11,0.1)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{ position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 900, margin: 0, lineHeight: 1.2 }}>
                No pierdas <span style={{ fontSize: '1.4rem', color: 'var(--primary)', verticalAlign: 'middle' }}>tiempo</span> esperando. <br />
                <span style={{ color: 'var(--primary)' }}>Haz fila desde tu celular.</span>
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem', maxWidth: '80%' }}>
                Descubre cientos de negocios cerca de ti y agenda tu proxima cita.
              </p>
            </div>
            {!user && (
              <button 
                onClick={() => setShowAuth(true)}
                className="btn btn-primary" 
                style={{ padding: '0.5rem 1rem', fontSize: '0.7rem', fontWeight: 900, borderRadius: 'var(--radius-full)' }}
              >
                ENTRAR
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={20} />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Busca por nombre, sector o ciudad..." 
                style={{ width: '100%', padding: '1.25rem 1rem 1.25rem 3rem', borderRadius: 'var(--radius-lg)', background: 'var(--surface)', border: 'none', color: 'var(--text)', boxShadow: 'var(--shadow-flat)', fontSize: '0.9rem' }}
              />
            </div>
            <button 
              onClick={startScan}
              className="btn btn-outline" 
              style={{ width: '60px', height: '60px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-lg)', background: 'var(--surface)', border: 'none', boxShadow: 'var(--shadow-flat)' }}
            >
              <QrCode size={24} />
            </button>
          </div>

          {/* Geolocation Bar: "Cerca de mí" + Radius Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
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
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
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
        </div>
      </div>

      {/* Always-Visible Centered Category Icons (6 Landing Business Groups + Todas) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '0.65rem 0.55rem',
          padding: '0.35rem 0.25rem 0.25rem',
          width: '100%',
          maxWidth: '560px',
          margin: '0 auto'
        }}
      >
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
              background: selectedCategory === 'Todas' ? 'var(--primary)' : 'var(--surface)',
              border:
                selectedCategory === 'Todas'
                  ? '1.5px solid var(--primary)'
                  : '1px solid var(--border)',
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
                  background: isActive ? 'var(--primary)' : 'var(--surface)',
                  border: isActive ? '1.5px solid var(--primary)' : '1px solid var(--border)',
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

      {/* Featured / Sponsored Businesses Section */}
      {featuredBusinesses.length > 0 && !searchTerm && (
        <section style={{ marginBottom: '0.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', padding: '0 0.5rem' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 900, color: 'white', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Star size={16} fill="#f59e0b" color="#f59e0b" /> Destacados
            </h3>
            <span style={{ fontSize: '0.65rem', color: '#f59e0b', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              DESTACADO
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.85rem', overflowX: 'auto', paddingBottom: '0.5rem', scrollbarWidth: 'none' }}>
            {featuredBusinesses.map(biz => {
              const accent = biz.brandColor || '#f59e0b';
              const hoursInfo = getBusinessHoursInfo(biz.schedule, biz.isOpen, biz.isPaused);
              return (
                <div
                  key={'featured-' + biz.realId}
                  onClick={() => onSelectBusiness(biz.id)}
                  style={{
                    minWidth: '256px',
                    maxWidth: '278px',
                    height: '198px',
                    borderRadius: '20px',
                    overflow: 'hidden',
                    position: 'relative',
                    flexShrink: 0,
                    cursor: 'pointer',
                    border: '1px solid rgba(245,158,11,0.42)',
                    background: biz.coverUrl
                      ? '#09090b'
                      : `radial-gradient(circle at top right, ${accent}38 0%, #16161b 70%)`,
                    boxShadow: '0 14px 32px -16px rgba(0,0,0,0.85)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'transform 0.2s ease'
                  }}
                >
                  {/* Full-bleed Business Cover Image (or subtle blurred logo backdrop if no cover yet) */}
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

                  {/* Lower Dark Vignette for Crisp Readability */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(180deg, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0.34) 40%, rgba(9,9,11,0.96) 100%)'
                    }}
                  />

                  {/* Top Row: Featured + Open/Closed Status + Rating */}
                  <div style={{ position: 'relative', zIndex: 2, padding: '0.68rem 0.72rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                      <span
                        style={{
                          background: 'rgba(9,9,11,0.72)',
                          backdropFilter: 'blur(8px)',
                          border: '1px solid rgba(245,158,11,0.45)',
                          color: '#fbbf24',
                          fontSize: '0.56rem',
                          fontWeight: 900,
                          padding: '0.18rem 0.48rem',
                          borderRadius: '999px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <Star size={9} fill="#fbbf24" color="#fbbf24" /> {biz.featuredBadge || 'DESTACADO'}
                      </span>

                      <span
                        style={{
                          background: 'rgba(9,9,11,0.76)',
                          backdropFilter: 'blur(8px)',
                          border: `1px solid ${hoursInfo.borderColor}`,
                          color: hoursInfo.textColor,
                          fontSize: '0.58rem',
                          fontWeight: 800,
                          padding: '0.18rem 0.48rem',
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
                    </div>

                    <span
                      style={{
                        background: 'rgba(9,9,11,0.72)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        color: '#ffffff',
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '0.18rem 0.48rem',
                        borderRadius: '999px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        flexShrink: 0
                      }}
                    >
                      <Star size={10} fill="#f59e0b" color="#f59e0b" /> {biz.rating.toFixed(1)}
                    </span>
                  </div>

                  {/* Bottom Integrated Overlay: Small Logo + Name + Location + Hours */}
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      padding: '0.72rem 0.82rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.42rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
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
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h4
                          style={{
                            fontSize: '0.93rem',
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
                            fontSize: '0.68rem',
                            color: '#e4e4e7',
                            margin: '0.12rem 0 0',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.24rem',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          <MapPin size={10} color="#fbbf24" style={{ flexShrink: 0 }} />
                          {typeof biz.distanceKm === 'number' && (
                            <span style={{ color: '#34d399', fontWeight: 800, flexShrink: 0 }}>
                              A {formatDistance(biz.distanceKm)} •
                            </span>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {biz.address || biz.industry || biz.professional}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Working hours strip + Ver horario button */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', paddingTop: '0.32rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                      <span
                        style={{
                          fontSize: '0.66rem',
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
                          padding: '0.14rem 0.5rem',
                          fontSize: '0.6rem',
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
            })}
          </div>
        </section>
      )}

      {/* Main Business Feed */}
      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', padding: '0 0.5rem' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 900, color: 'white' }}>
            {searchTerm ? 'Resultados de búsqueda' : 'Directorio de Negocios'}
          </h3>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('Todas');
              setSearchTerm('');
            }}
            style={{ background: 'none', border: 'none', fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 800, cursor: 'pointer' }}
          >
            Ver todos
          </button>
        </div>

        <div 
          className="marketplace-grid"
          style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', 
            gap: '0.85rem', 
            width: '100%',
            overflow: 'visible'
          }}
        >
          {allBusinesses.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Search size={40} style={{ opacity: 0.2, marginBottom: '1rem' }} />
              <p style={{ fontWeight: 700 }}>
                {userLocation && maxRadiusKm !== null
                  ? `No hay negocios con GPS registrado a menos de ${maxRadiusKm} km`
                  : 'No encontramos lo que buscas'}
              </p>
              <p style={{ fontSize: '0.8rem', marginBottom: '1rem' }}>
                {userLocation && maxRadiusKm !== null
                  ? 'Amplía el radio o mira todos los negocios disponibles'
                  : 'Prueba con otra palabra o categoría'}
              </p>
              {userLocation && maxRadiusKm !== null && (
                <button
                  type="button"
                  onClick={() => setMaxRadiusKm(null)}
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.1rem', fontSize: '0.78rem', fontWeight: 800 }}
                >
                  Ver todos los negocios
                </button>
              )}
            </div>
          ) : (
            allBusinesses.map(biz => {
              const accent = biz.brandColor || '#f59e0b';
              const hoursInfo = getBusinessHoursInfo(biz.schedule, biz.isOpen, biz.isPaused);
              return (
                <div 
                  key={biz.realId}
                  onClick={() => onSelectBusiness(biz.id)}
                  style={{ 
                    position: 'relative', 
                    height: '212px',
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
                      : `radial-gradient(circle at top right, ${accent}34 0%, #141418 70%)`, 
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
                        opacity: 0.2,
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
                        'linear-gradient(180deg, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0.34) 40%, rgba(9,9,11,0.96) 100%)'
                    }}
                  />

                  {/* Top Row: Open/Closed Pill + Rating + Favorite */}
                  <div style={{ position: 'relative', zIndex: 5, padding: '0.68rem 0.72rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', minWidth: 0 }}>
                      <span
                        style={{
                          background: 'rgba(9,9,11,0.76)',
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

                      {biz.isFeatured && (
                        <span
                          style={{
                            background: 'rgba(9,9,11,0.72)',
                            backdropFilter: 'blur(8px)',
                            border: '1px solid rgba(245,158,11,0.45)',
                            color: '#fbbf24',
                            fontSize: '0.55rem',
                            fontWeight: 900,
                            padding: '0.18rem 0.45rem',
                            borderRadius: '999px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.2rem',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <Star size={8} fill="#fbbf24" color="#fbbf24" /> {biz.featuredBadge || 'DESTACADO'}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0 }}>
                      <span
                        style={{
                          background: 'rgba(9,9,11,0.72)',
                          backdropFilter: 'blur(8px)',
                          border: '1px solid rgba(255,255,255,0.12)',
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
                          background: biz.isFavorite ? 'rgba(245,158,11,0.2)' : 'rgba(9,9,11,0.72)',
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

                  {/* Bottom Integrated Overlay: Small Logo + Name + Location + Hours */}
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 5,
                      padding: '0.72rem 0.82rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.42rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.62rem' }}>
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <div
                          style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '50%',
                            overflow: 'hidden',
                            border: `1.5px solid ${accent}`,
                            background: '#09090b',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.55)'
                          }}
                        >
                          <img src={biz.logo} alt={biz.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      </div>

                      <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                        <h4
                          style={{
                            fontSize: '0.95rem',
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
                            fontSize: '0.69rem',
                            color: '#e4e4e7',
                            margin: '0.14rem 0 0',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          <MapPin size={10} color="#fbbf24" style={{ flexShrink: 0 }} />
                          {typeof biz.distanceKm === 'number' && (
                            <span style={{ color: '#34d399', fontWeight: 800, flexShrink: 0 }}>
                              A {formatDistance(biz.distanceKm)} •
                            </span>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {biz.address || biz.professional}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Working hours strip + Ver horario button */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', paddingTop: '0.34rem', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                      <span
                        style={{
                          fontSize: '0.67rem',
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
                          padding: '0.14rem 0.52rem',
                          fontSize: '0.6rem',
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
            })
          )}
        </div>
      </section>

      {/* Visual Showcase Banner (Links to Business Landing Page) */}
      <section
        onClick={onOpenBusinessLanding}
        style={{
          position: 'relative',
          borderRadius: '24px',
          overflow: 'hidden',
          minHeight: '210px',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          boxShadow: '0 18px 45px -20px rgba(0, 0, 0, 0.85), 0 0 28px -15px rgba(245, 158, 11, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          cursor: onOpenBusinessLanding ? 'pointer' : 'default',
          transition: 'transform 0.2s ease'
        }}
        onMouseOver={(e) => {
          if (onOpenBusinessLanding) e.currentTarget.style.transform = 'translateY(-2px)';
        }}
        onMouseOut={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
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
            objectPosition: 'center'
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(9,9,11,0.12) 0%, rgba(9,9,11,0.38) 45%, rgba(9,9,11,0.94) 100%)'
          }}
        />
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '1.25rem 1.35rem',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '0.9rem',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ flex: '1 1 220px' }}>
            <h4
              style={{
                fontSize: '1.08rem',
                fontWeight: 900,
                margin: '0 0 0.3rem 0',
                color: '#ffffff',
                lineHeight: 1.2,
                textShadow: '0 2px 12px rgba(0,0,0,0.65)'
              }}
            >
              Tus manos en tu cliente.{' '}
              <span style={{ color: '#fbbf24' }}>Tu agenda en piloto automático.</span>
            </h4>
            <p style={{ fontSize: '0.76rem', color: '#e4e4e7', margin: 0, lineHeight: 1.45 }}>
              Úsalo desde tu celular, tablet o pantalla en tu local — sin cuadernos ni interrupciones.
            </p>
          </div>
          {onOpenBusinessLanding && (
            <span
              style={{
                background: '#f59e0b',
                color: '#09090b',
                padding: '0.58rem 0.95rem',
                borderRadius: '12px',
                fontWeight: 900,
                fontSize: '0.76rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              Conocer más <ArrowRight size={14} />
            </span>
          )}
        </div>
      </section>

      {/* Promo banner */}
      <section 
        className="card" 
        onClick={handleShare}
        style={{ 
          padding: '1.5rem', 
          background: '#0a0a0a', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          border: '1px solid #1a1a1a', 
          boxShadow: 'var(--shadow-flat)', 
          borderRadius: '24px',
          cursor: 'pointer',
          transition: 'transform 0.2s'
        }}
        onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.01)'}
        onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
      >
        <div style={{ color: '#fff' }}>
          <h4 style={{ fontSize: '1rem', fontWeight: 900, marginBottom: '0.25rem', lineHeight: 1.2, color: '#fff' }}>
            Recomienda <span style={{ color: 'var(--primary)', fontSize: '1.15rem', verticalAlign: 'middle' }}>Mi Turno</span> a esos negocios donde tienes que esperar...
          </h4>
          <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)', fontWeight: 600 }}>
            y olvídate de hacer fila.
          </p>
        </div>
        <div style={{ background: 'var(--primary)', padding: '0.75rem', borderRadius: '12px', color: 'black', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Share2 size={20} strokeWidth={3} />
        </div>
      </section>

      {/* QR Scanning Modal */}
      {isScanning && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.95)', zIndex: 1000, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2rem', backdropFilter: 'blur(10px)' }}>
          <button onClick={() => setIsScanning(false)} style={{ position: 'absolute', top: '2rem', right: '2rem', background: 'none', border: 'none', color: 'white' }}><X size={32} /></button>
          <div style={{ position: 'relative', width: '300px', height: '300px' }}>
            <div id="reader" style={{ width: '100%', height: '100%', border: '4px solid rgba(245,158,11,0.3)', borderRadius: '32px', overflow: 'hidden', background: '#000' }}></div>
            <div style={{ position: 'absolute', top: 20, left: 20, width: 50, height: 50, borderLeft: '6px solid var(--primary)', borderTop: '6px solid var(--primary)', borderRadius: '12px 0 0 0' }} />
            <div style={{ position: 'absolute', top: 20, right: 20, width: 50, height: 50, borderRight: '6px solid var(--primary)', borderTop: '6px solid var(--primary)', borderRadius: '0 12px 0 0' }} />
            <div style={{ position: 'absolute', bottom: 20, left: 20, width: 50, height: 50, borderLeft: '6px solid var(--primary)', borderBottom: '6px solid var(--primary)', borderRadius: '0 0 0 12px' }} />
            <div style={{ position: 'absolute', bottom: 20, right: 20, width: 50, height: 50, borderRight: '6px solid var(--primary)', borderBottom: '6px solid var(--primary)', borderRadius: '0 0 12px 0' }} />
          </div>
          <p style={{ color: 'white', fontWeight: 800, letterSpacing: '1px' }}>ESCANEA EL CÓDIGO QR</p>
        </div>
      )}
      {/* Share Options Modal */}
      {showShareModal && (
        <div 
          style={{ 
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1100, 
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', backdropFilter: 'blur(5px)' 
          }}
          onClick={() => setShowShareModal(false)}
        >
          <div 
            style={{ 
              background: '#0a0a0a', borderRadius: '24px', width: '100%', maxWidth: '320px', 
              padding: '2rem', border: '1px solid #1a1a1a', display: 'flex', flexDirection: 'column', gap: '1.5rem',
              animation: 'slideUp 0.3s ease-out'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ textAlign: 'center' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: '0.5rem', color: '#fff' }}>Recomendar Mi Turno</h3>
              <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)' }}>Selecciona donde quieres recomendar Mi Turno</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
              <button 
                onClick={() => handlePlatformShare('whatsapp')}
                style={{ background: 'rgba(37, 211, 102, 0.1)', border: '1.5px solid rgba(255,255,255,0.5)', padding: '1rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: '#fff' }}
              >
                <div style={{ color: '#25D366' }}>
                  <Phone size={24} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>WhatsApp</span>
              </button>

              <button 
                onClick={() => handlePlatformShare('instagram')}
                style={{ background: 'rgba(225, 48, 108, 0.1)', border: '1.5px solid rgba(255,255,255,0.5)', padding: '1rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: '#fff' }}
              >
                <div style={{ color: '#E1306C' }}>
                  <Camera size={24} />
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>Instagram</span>
              </button>

              <button 
                onClick={() => handlePlatformShare('messenger')}
                style={{ background: 'rgba(59, 89, 152, 0.1)', border: '1.5px solid rgba(255,255,255,0.5)', padding: '1rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: '#fff' }}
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
                style={{ background: 'rgba(234, 67, 53, 0.1)', border: '1.5px solid rgba(255,255,255,0.5)', padding: '1rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: '#fff' }}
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
              style={{ width: '100%', background: '#333', border: 'none', padding: '0.75rem', borderRadius: '12px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', color: '#fff' }}
            >
              Copiar Mensaje Completo
            </button>
            
            <button 
              onClick={() => setShowShareModal(false)}
              style={{ width: '100%', background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer' }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Business Working Hours Modal */}
      {scheduleModalBusiness && (() => {
        const info = getBusinessHoursInfo(
          scheduleModalBusiness.schedule,
          scheduleModalBusiness.isOpen,
          scheduleModalBusiness.isPaused
        );
        return (
          <div
            onClick={() => setScheduleModalBusiness(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.82)',
              backdropFilter: 'blur(8px)',
              zIndex: 2100,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.25rem'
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
                gap: '1rem'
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
      })()}
    </div>
  );
};
