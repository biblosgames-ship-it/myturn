import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronLeft, ChevronRight, Star, Clock, MapPin, Calendar, Bell, ArrowRight, Share2, History, MessageSquare, Award, CheckCircle, CheckCircle2, LayoutGrid, X, Plus, Send, Link2Off, Scissors, Heart, Activity, Coffee, Car, Smartphone, Zap, Smile, Wind, Droplets, Briefcase, ShoppingBag, Sparkles, Cross, Wrench, Shield, Calculator, Building, Book, GraduationCap, PenTool, Home, Hammer, Key, Music, Mic, Ticket, MonitorPlay, Dumbbell, Flame, Timer, Loader2, ExternalLink, Megaphone, Paperclip } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { SmartTimer } from './SmartTimer';
import { BookingFlow } from './BookingFlow';
import { ClientUserHub } from './ClientUserHub';
import { ChatMessageContent } from './ChatMessageContent';
import { TimeFormat, computeTodayAvailability, formatTimeDisplay, getBusinessHoursInfo, resolveAllowMultiBooking, resolveTimeFormat } from '../lib/scheduleUtils';
import { formatServicePrice } from '../lib/priceUtils';
import { findTitularStaffId, sortStaffTitularFirst } from '../lib/staffOrderUtils';
import { ACCEPTED_ORDER_FILE_ACCEPT, encodeChatFileToken, encodeChatLocationToken, uploadOrderFile } from '../lib/orderFilesUtils';
import { subscribeDeviceToPush } from '../lib/pushNotifications';

// Helper to get local date in YYYY-MM-DD format
const getLocalDateStr = (d?: Date) => {
  const dateObj = d || new Date();
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
};

interface BusinessData {
  id: string;
  slug?: string;
  name: string;
  professional: string;
  title: string;
  awards: string[];
  services: { id: string, name: string, price: number, priceMax?: number | null, duration: number, icon: string }[];
  logo: string;
  coverUrl?: string;
  professionalPhoto?: string;
  rating: number;
  reviews: number;
  address: string;
  mapUrl: string;
  showReviews: boolean;
  bookingMode: 'online' | 'manual' | 'hybrid';
  color?: string;
  slogan?: string;
  isOpen: boolean;
  schedule?: any[];
  lunchBreak?: any;
  timeFormat?: TimeFormat;
  allowMultiBooking?: boolean;
  customPromotions?: { id: string; title: string; subtitle?: string; badge?: string; link?: string; image_url?: string; is_active: boolean }[];
  showGlobalAds?: boolean;
  ownerEmail?: string | null;
  ownerRaw?: string | null;
}

const QueueItem: React.FC<{ item: any; isGlobalPaused: boolean; displayPos?: number; showStaffBadge?: boolean }> = ({ item, isGlobalPaused, displayPos, showStaffBadge }) => {
  const [localTimer, setLocalTimer] = useState(() => {
    const defaultDuration = (item.duration || 30) * 60;
    if (item.active && item.started_at) {
      const elapsedSeconds = Math.floor((new Date().getTime() - new Date(item.started_at).getTime()) / 1000);
      const remaining = defaultDuration - elapsedSeconds;
      return remaining > 0 ? remaining : 0;
    }
    return defaultDuration;
  });

  React.useEffect(() => {
    if (item.active && item.started_at) {
      const defaultDuration = (item.duration || 30) * 60;
      const elapsedSeconds = Math.floor((new Date().getTime() - new Date(item.started_at).getTime()) / 1000);
      const remaining = defaultDuration - elapsedSeconds;
      setLocalTimer(remaining > 0 ? remaining : 0);
    }
  }, [item.active, item.started_at, item.duration]);

  React.useEffect(() => {
    if (item.active && !isGlobalPaused && !item.isStalled) {
      const interval = setInterval(() => {
        setLocalTimer(prev => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isGlobalPaused, item.active, item.isStalled]);

  const fmt = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div 
      style={{ 
        display: 'flex', 
        alignItems: 'center', 
        gap: '1rem', 
        padding: '0.75rem', 
        background: item.isUser ? 'rgba(245,158,11,0.08)' : item.active ? 'rgba(255,255,255,0.03)' : 'transparent',
        borderRadius: 'var(--radius-md)',
        border: item.isUser ? '1px solid var(--primary)' : '1px solid var(--border)',
        transition: 'all 0.2s'
      }}
    >
      <div style={{ 
        width: '36px', 
        height: '36px', 
        borderRadius: '50%', 
        background: item.isUser ? 'var(--primary)' : item.active ? 'var(--success)' : item.arrived ? 'var(--surface)' : 'var(--border)',
        color: (item.isUser || item.active) ? 'black' : 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.85rem',
        fontWeight: 900
      }}>
        {item.arrived && !item.active && !item.isUser ? <MapPin size={14} /> : (displayPos ?? item.pos)}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <p style={{ fontSize: '0.875rem', fontWeight: 800, color: item.isUser ? 'var(--primary)' : 'var(--text)', margin: 0 }}>
            {item.isUser ? item.label : `Cliente #${displayPos ?? item.pos}`}
          </p>
          {showStaffBadge && item.staffName && (
            <span style={{ fontSize: '0.65rem', fontWeight: 700, background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border)', color: 'var(--text-muted)', padding: '0.1rem 0.45rem', borderRadius: '999px' }}>
              {item.staffName}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <p style={{ fontSize: '0.75rem', color: (item.active || item.isStalled) ? 'var(--success)' : item.arrived ? 'var(--primary)' : 'var(--text-muted)', fontWeight: (item.active || item.arrived || item.isStalled) ? 700 : 400, margin: 0 }}>
            {item.isStalled ? `Esperando... 🕒 ${fmt(localTimer)}` : item.active ? `Atendiendo... ⏳ ${fmt(localTimer)}` : item.status}
          </p>
          {item.isStalled && <span className="blinking-timer" style={{ fontSize: '0.65rem', background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 900 }}>RETRASADO</span>}
          {item.arrived && !item.active && !item.isStalled && <span style={{ fontSize: '0.65rem', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 800 }}>LLEGÓ</span>}
          {item.source === 'walkin' && !item.isUser && <span style={{ fontSize: '0.65rem', background: 'rgba(99,102,241,0.12)', color: '#818cf8', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 800 }}>📍 REFERIDO</span>}
        </div>
      </div>
      {item.active && !isGlobalPaused && <div className="pulse-success" style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--success)' }} />}
      {isGlobalPaused && <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444' }} />}
    </div>
  );
};

export const ClientView: React.FC<{ initialSlug?: string; onOpenBusinessLanding?: () => void }> = ({ initialSlug, onOpenBusinessLanding }) => {
  const [selectedBusinessSlug, setSelectedBusinessSlug] = useState<string | null>(initialSlug || null);
  const [dbBusiness, setDbBusiness] = useState<BusinessData | null>(null);
  const [platformAd, setPlatformAd] = useState<{ id: string; title: string; subtitle?: string; badge?: string; link?: string; image_url?: string; target_url?: string } | null>(null);
  const [showBooking, setShowBooking] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkData, setLinkData] = useState({ 
    name: localStorage.getItem('myturn_client_name') || '', 
    contact: localStorage.getItem('myturn_client_contact') || '' 
  });
  const [hasAppointment, setHasAppointment] = useState(false);
  const [isRegisteredUser, setIsRegisteredUser] = useState(false);
  const [futureAppointments, setFutureAppointments] = useState<any[]>([]);
  const [isGlobalPaused, setIsGlobalPaused] = useState(false);
  const [rawQueueItems, setRawQueueItems] = useState<any[]>([]);
  const [myBookedAptFallback, setMyBookedAptFallback] = useState<any | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [waitlistAlert, setWaitlistAlert] = useState<{ date: string; staffId: string | null; expiresAt: string } | null>(null);
  const [isActivatingWaitlist, setIsActivatingWaitlist] = useState(false);
  const [spotFreedBanner, setSpotFreedBanner] = useState<{ count: number; nextTime: string | null } | null>(null);
  const prevAvailableCountRef = React.useRef<number | null>(null);
  const [businessStaff, setBusinessStaff] = useState<{ id: string; name: string; role: string; imageUrl?: string; isActive: boolean; isTitular?: boolean }[]>([]);
  const [selectedQueueStaffId, setSelectedQueueStaffId] = useState<string>('all');
  const [notFound, setNotFound] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewData, setReviewData] = useState({ name: '', rating: 5, comment: '' });
  const [approvedReviews, setApprovedReviews] = useState<any[]>([]);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isUploadingChatFile, setIsUploadingChatFile] = useState(false);
  const [isSharingChatLocation, setIsSharingChatLocation] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sessionId] = useState(() => {
    let id = localStorage.getItem('myturn_chat_session_id');
    if (!id) {
      id = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      localStorage.setItem('myturn_chat_session_id', id);
    }
    return id;
  });

  // Sync linkData to localStorage for chat persistence
  useEffect(() => {
    if (linkData.name) localStorage.setItem('myturn_client_name', linkData.name);
    if (linkData.contact) localStorage.setItem('myturn_client_contact', linkData.contact);
  }, [linkData]);

  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favFeedback, setFavFeedback] = useState<string | null>(null);
  const [isSwitchingBusiness, setIsSwitchingBusiness] = useState(false);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isSmallScreen = windowWidth < 480;

  const business = dbBusiness;
  const businessHoursInfo = getBusinessHoursInfo(business?.schedule, business?.isOpen, isGlobalPaused, business?.timeFormat);

  const fetchApprovedReviews = useCallback(async () => {
    if (!dbBusiness?.id) return;
    const { data } = await supabase
      .from('reviews')
      .select('*')
      .eq('tenant_id', dbBusiness.id)
      .eq('is_approved', true)
      .order('created_at', { ascending: false });
    if (data) setApprovedReviews(data);
  }, [dbBusiness?.id]);

  const showChatRef = useRef(showChat);
  useEffect(() => {
    showChatRef.current = showChat;
    if (showChat) setUnreadCount(0);
  }, [showChat]);

  const fetchChatMessages = useCallback(async () => {
    if (!dbBusiness?.id) return;
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('tenant_id', dbBusiness.id)
      .or(`session_id.eq.${sessionId},is_broadcast.eq.true`)
      .order('created_at', { ascending: true })
      .limit(100);
    if (data) {
      setChatMessages(data);
      const lastSeen = localStorage.getItem('myturn_chat_last_seen') || '1970-01-01';
      const unread = data.filter(m => !m.is_from_client && m.created_at > lastSeen).length;
      setUnreadCount(showChatRef.current ? 0 : unread);
    }
  }, [dbBusiness?.id, sessionId]);

  const sendMessage = async () => {
    if (!chatInput.trim() || !dbBusiness?.id) return;
    const msg = chatInput;
    setChatInput('');
    const { error } = await supabase.from('messages').insert({
      tenant_id: dbBusiness.id,
      session_id: sessionId,
      customer_name: (linkData.name || 'Cliente').split(' (')[0],
      content: msg,
      is_from_client: true
    });
    if (error) {
      console.error('Send message error:', error);
      alert('Error enviando mensaje: ' + error.message);
      setChatInput(msg);
    }
  };

  const handleChatFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !dbBusiness?.id) return;
    setIsUploadingChatFile(true);
    try {
      const uploaded = await uploadOrderFile(file, dbBusiness.id, sessionId);
      const token = encodeChatFileToken(uploaded);
      const caption = chatInput.trim();
      const content = caption ? `${caption}\n${token}` : `📎 Archivo adjunto (se borra en 24h):\n${token}`;
      setChatInput('');
      const { error } = await supabase.from('messages').insert({
        tenant_id: dbBusiness.id,
        session_id: sessionId,
        customer_name: (linkData.name || 'Cliente').split(' (')[0],
        content,
        is_from_client: true,
      });
      if (error) throw error;
    } catch (err: any) {
      alert(err?.message || 'No se pudo subir el archivo.');
    } finally {
      setIsUploadingChatFile(false);
    }
  };

  const handleShareChatLocation = () => {
    if (!dbBusiness?.id) return;
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta ubicación GPS.');
      return;
    }
    setIsSharingChatLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const token = encodeChatLocationToken({
            label: 'Mi ubicación de entrega',
            lat,
            lng,
            reference: chatInput.trim() || '',
          });
          setChatInput('');
          await supabase.from('messages').insert({
            tenant_id: dbBusiness.id,
            session_id: sessionId,
            customer_name: (linkData.name || 'Cliente').split(' (')[0],
            content: `📍 Compartí mi ubicación:\n${token}`,
            is_from_client: true,
          });
        } catch (err: any) {
          alert(err?.message || 'No se pudo enviar tu ubicación.');
        } finally {
          setIsSharingChatLocation(false);
        }
      },
      () => {
        setIsSharingChatLocation(false);
        alert('No pudimos obtener tu GPS. Verifica los permisos de ubicación.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };


  // Fetch active platform ad if available
  useEffect(() => {
    const fetchPlatformAd = async () => {
      try {
        const { data } = await supabase
          .from('platform_ads')
          .select('*')
          .eq('is_active', true)
          .order('priority', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (data) setPlatformAd(data);
      } catch (e) {
        console.warn('Could not fetch platform ad:', e);
      }
    };
    fetchPlatformAd();
  }, []);

  const [isLinked, setIsLinked] = useState(false);

  // Profile & Appointment Sync
  useEffect(() => {
    const fetchProfileAndAppointment = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const deviceId = localStorage.getItem('myturn_client_device_id') || '';

      // 1. Check if linked & favorite status
      if (dbBusiness?.id) {
        const query = session?.user?.id
          ? supabase.from('saved_tenants').select('id, is_favorite').eq('tenant_id', dbBusiness.id).eq('user_id', session.user.id).maybeSingle()
          : supabase.from('saved_tenants').select('id, is_favorite').eq('tenant_id', dbBusiness.id).eq('client_device_id', deviceId).is('user_id', null).maybeSingle();
        
        const { data: link } = await query;
        if (link) {
          setIsLinked(true);
          setIsFavorite(Boolean((link as any).is_favorite));
        } else {
          setIsLinked(false);
          setIsFavorite(false);
        }
      }

      if (session?.user) {
        // 2. Fetch Profile
        const { data: profile } = await supabase
          .from('users')
          .select('full_name, phone')
          .eq('id', session.user.id)
          .maybeSingle();
        
        if (profile) {
          setLinkData({
            name: profile.full_name || '',
            contact: profile.phone || ''
          });
        }

        // 3. Fetch All Appointments for registered users
        if (dbBusiness?.id) {
          const startOfTodayIso = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
          const { data: allApts } = await supabase
            .from('appointments')
            .select('id, date_time, service_id, status, client_name')
            .eq('tenant_id', dbBusiness.id)
            .eq('client_user_id', session.user.id)
            .in('status', ['pending', 'waiting', 'attending', 'scheduled'])
            .gte('date_time', startOfTodayIso)
            .order('date_time', { ascending: true });

          if (allApts && allApts.length > 0) {
            const now = new Date();
            const cutoff = new Date();
            cutoff.setDate(now.getDate() + 7);
            cutoff.setHours(23, 59, 59, 999);

            const shortTermApt = allApts.find(a => new Date(a.date_time) <= cutoff);

            if (shortTermApt) {
              localStorage.setItem(`myturn_active_appointment_id_${dbBusiness.id}`, shortTermApt.id);
              setHasAppointment(true);
            } else {
              setHasAppointment(false);
            }

            const { data: svcs } = await supabase.from('services').select('id, name').eq('tenant_id', dbBusiness.id);
            const svcMap: Record<string, string> = {};
            (svcs || []).forEach((s: any) => { svcMap[s.id] = s.name; });

            setFutureAppointments(allApts.map(a => ({
              ...a,
              serviceName: svcMap[a.service_id] || 'Servicio'
            })));
          } else {
            localStorage.removeItem(`myturn_active_appointment_id_${dbBusiness.id}`);
            setHasAppointment(false);
            setFutureAppointments([]);
          }
        }
        setIsRegisteredUser(true);
      } else if (dbBusiness?.id && sessionId) {
        // Guest session: also load all active/replicated appointments created from this device
        const startOfTodayIso = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
        const { data: guestApts } = await supabase
          .from('appointments')
          .select('id, date_time, service_id, status, client_name')
          .eq('tenant_id', dbBusiness.id)
          .eq('session_id', sessionId)
          .in('status', ['pending', 'waiting', 'attending', 'scheduled'])
          .gte('date_time', startOfTodayIso)
          .order('date_time', { ascending: true });

        if (guestApts && guestApts.length > 0) {
          const cutoff = new Date();
          cutoff.setDate(cutoff.getDate() + 7);
          cutoff.setHours(23, 59, 59, 999);
          const shortTermApt = guestApts.find(a => new Date(a.date_time) <= cutoff);
          if (shortTermApt) {
            localStorage.setItem(`myturn_active_appointment_id_${dbBusiness.id}`, shortTermApt.id);
            setHasAppointment(true);
          }
          const { data: svcs } = await supabase.from('services').select('id, name').eq('tenant_id', dbBusiness.id);
          const svcMap: Record<string, string> = {};
          (svcs || []).forEach((s: any) => { svcMap[s.id] = s.name; });
          setFutureAppointments(guestApts.map(a => ({
            ...a,
            serviceName: svcMap[a.service_id] || 'Servicio'
          })));
        }
      }
    };
    fetchProfileAndAppointment();
  }, [dbBusiness?.id]);

  const handleToggleFavorite = async () => {
    if (!dbBusiness?.id) return;
    const prevFav = isFavorite;
    const nextFav = !prevFav;
    setIsFavorite(nextFav);
    if (nextFav) setIsLinked(true);

    let deviceId = localStorage.getItem('myturn_client_device_id');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      localStorage.setItem('myturn_client_device_id', deviceId);
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (session?.user?.id) {
        const { data: existing, error: selErr } = await supabase
          .from('saved_tenants')
          .select('id')
          .eq('tenant_id', dbBusiness.id)
          .eq('user_id', session.user.id)
          .maybeSingle();
        if (selErr) throw selErr;

        if (existing?.id) {
          const { error: updErr } = await supabase
            .from('saved_tenants')
            .update({ is_favorite: nextFav })
            .eq('id', existing.id);
          if (updErr) throw updErr;
        } else {
          const { error: insErr } = await supabase
            .from('saved_tenants')
            .insert({
              tenant_id: dbBusiness.id,
              user_id: session.user.id,
              client_device_id: null,
              is_favorite: nextFav
            });
          if (insErr) throw insErr;
        }
      } else {
        const { data: existing, error: selErr } = await supabase
          .from('saved_tenants')
          .select('id')
          .eq('tenant_id', dbBusiness.id)
          .eq('client_device_id', deviceId)
          .is('user_id', null)
          .maybeSingle();
        if (selErr) throw selErr;

        if (existing?.id) {
          const { error: updErr } = await supabase
            .from('saved_tenants')
            .update({ is_favorite: nextFav })
            .eq('id', existing.id);
          if (updErr) throw updErr;
        } else {
          const { error: insErr } = await supabase
            .from('saved_tenants')
            .insert({
              tenant_id: dbBusiness.id,
              user_id: null,
              client_device_id: deviceId,
              is_favorite: nextFav
            });
          if (insErr) throw insErr;
        }
      }

      setFavFeedback(nextFav ? '★ Guardado en tus favoritos' : 'Quitado de favoritos');
      setTimeout(() => setFavFeedback(null), 2200);
    } catch (err: any) {
      setIsFavorite(prevFav);
      console.error('Error toggling favorite inside business:', err);
      alert('No se pudo actualizar favoritos: ' + (err.message || 'Intenta nuevamente'));
    }
  };

  const handleUnlink = async () => {
    if (!dbBusiness?.id) return;
    const { data: { session } } = await supabase.auth.getSession();
    const deviceId = localStorage.getItem('myturn_client_device_id') || '';

    const query = session?.user?.id
      ? supabase.from('saved_tenants').delete().eq('tenant_id', dbBusiness.id).eq('user_id', session.user.id)
      : supabase.from('saved_tenants').delete().eq('tenant_id', dbBusiness.id).eq('client_device_id', deviceId);
    
    const { error } = await query;
    if (!error) {
      setIsLinked(false);
    }
  };

  useEffect(() => {
    if (!selectedBusinessSlug) {
      setDbBusiness(null);
      return;
    }

    setIsSwitchingBusiness(true);
    // Dynamic SaaS fetch by Slug
    const fetchSaaSInfo = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
        setNotFound(true);
        console.error('Business fetch timed out');
      }, 7000);

      try {
        // Search by slug OR by ID
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(selectedBusinessSlug);
        const query = isUuid 
          ? supabase.from('tenants').select('*').eq('id', selectedBusinessSlug).single()
          : supabase.from('tenants').select('*').eq('slug', selectedBusinessSlug).single();
        
        const { data: tenant, error } = await query;
        clearTimeout(timeoutId);
        
        if (tenant && !error) {
          const { data: sData, error: sError } = await supabase.from('services').select('*').eq('tenant_id', tenant.id);
          if (sError) console.warn('Error fetching services:', sError);
          
          const serviceList = sData ? sData.map(s => ({
            id: s.id,
            name: s.name,
            price: s.price || 0,
            priceMax: s.price_max ?? null,
            duration: s.duration_minutes || 30,
            icon: s.icon || 'Scissors'
          })) : [];

          // Fetch Titular Professional Photo (always prefer business owner/titular, not newest employee)
          const { data: stData } = await supabase.from('staff_members')
            .select('*')
            .eq('tenant_id', tenant.id)
            .order('created_at', { ascending: true });
          const titularStaffId = stData && stData.length > 0 ? findTitularStaffId(stData as any[], tenant as any) : null;
          const titularStaffRow = stData?.find((s: any) => s.id === titularStaffId) || stData?.[0];
          const profPhoto = titularStaffRow ? titularStaffRow.image_url : null;

          setDbBusiness({
            id: tenant.id,
            name: tenant.name,
            professional: tenant.professional_name || tenant.owner || 'Profesional Principal',
            title: tenant.professional_title || tenant.industry || 'Servicios Profesionales',
            awards: [],
            services: serviceList,
            logo: tenant.logo || tenant.logo_url || '/logo-myturn.png',
            coverUrl: tenant.cover_url || undefined,
            professionalPhoto: profPhoto,
            rating: tenant.rating_value || 5.0,
            reviews: tenant.reviews_count || 1,
            address: tenant.address || 'Ubicación local',
            mapUrl: tenant.map_url || '#',
            showReviews: tenant.show_reviews ?? false,
            bookingMode: (tenant.booking_mode as any) || 'online',
            color: tenant.color || '#f59e0b',
            slogan: tenant.slogan || '',
            isOpen: tenant.is_open ?? true,
            schedule: tenant.schedule || [],
            lunchBreak: tenant.lunch_break || null,
            timeFormat: resolveTimeFormat(tenant.lunch_break),
            allowMultiBooking: resolveAllowMultiBooking(tenant.lunch_break),
            customPromotions: tenant.custom_promotions || [],
            showGlobalAds: tenant.show_global_ads ?? true,
            ownerEmail: tenant.owner_email || null,
            ownerRaw: tenant.owner || null
          });
          if (tenant.is_paused !== undefined) {
            setIsGlobalPaused(Boolean(tenant.is_paused));
          }
          if (tenant.color) {
            document.documentElement.style.setProperty('--primary', tenant.color);
          }
          // Dynamic Meta Tags (OG, Twitter, WhatsApp)
          const setMeta = (name: string, content: string, isProperty = true) => {
            const attr = isProperty ? 'property' : 'name';
            let el = document.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
            if (!el) {
              el = document.createElement('meta');
              el.setAttribute(attr, name);
              document.head.appendChild(el);
            }
            el.setAttribute('content', content);
          };

          const rawBusinessLogo = tenant.logo_url || tenant.logo || tenant.cover_url || '/logo-minurno-5.png';
          const businessLogo = rawBusinessLogo.startsWith('/')
            ? `${window.location.origin}${rawBusinessLogo}`
            : rawBusinessLogo;
          const businessSlogan = tenant.slogan || `Reserva tu turno en ${tenant.name}`;
          
          document.title = `${tenant.name} | Mi Turno`;
          
          // Open Graph (Facebook, WhatsApp, LinkedIn)
          setMeta('og:title', tenant.name);
          setMeta('og:description', businessSlogan);
          setMeta('og:image', businessLogo);
          setMeta('og:url', window.location.href);
          setMeta('og:type', 'website');
          setMeta('og:site_name', 'Mi Turno');

          // Twitter
          setMeta('twitter:card', 'summary_large_image', false);
          setMeta('twitter:title', tenant.name, false);
          setMeta('twitter:description', businessSlogan, false);
          setMeta('twitter:image', businessLogo, false);

          // WhatsApp / General
          setMeta('description', businessSlogan, false);
          
          localStorage.setItem('myturn_last_view', 'client');
          localStorage.setItem('myturn_active_business_slug', selectedBusinessSlug);
          setNotFound(false);
        } else {
          console.error('Tenant not found or error:', error);
          setDbBusiness(null);
          setNotFound(true);
        }
      } catch (err) {
        console.error('Error fetching SaaS info:', err);
        setNotFound(true);
      } finally {
        clearTimeout(timeoutId);
        setIsSwitchingBusiness(false);
      }
    };
    fetchSaaSInfo();
  }, [selectedBusinessSlug]);

  useEffect(() => {
    if (!dbBusiness) return;

    const fetchQueue = async () => {
      // Fetch appointments AND services to get durations
      const { data: appts } = await supabase
        .from('appointments')
        .select('*')
        .eq('tenant_id', dbBusiness.id)
        .in('status', ['pending', 'waiting', 'arrived', 'attending', 'reschedule_pending'])
        .order('date_time', { ascending: true });

      const { data: svcs } = await supabase
        .from('services')
        .select('id, duration_minutes')
        .eq('tenant_id', dbBusiness.id);

      const { data: staffRows } = await supabase
        .from('staff_members')
        .select('*')
        .eq('tenant_id', dbBusiness.id)
        .order('created_at', { ascending: true });

      const activePros = sortStaffTitularFirst(
        (staffRows || []).filter((s: any) => s.access_role !== 'receptionist'),
        {
          owner_email: dbBusiness.ownerEmail,
          owner: dbBusiness.ownerRaw,
          professional_name: dbBusiness.professional,
        }
      ).map((s: any) => ({
        id: s.id,
        name: s.name,
        role: s.role || 'Profesional',
        imageUrl: s.image_url || undefined,
        isActive: s.is_active !== false,
        isTitular: s.isTitular,
      }));
      setBusinessStaff(activePros);

      if (appts) {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);

        // "La Cola" strictly shows TODAY's appointments ONLY (never future days!)
        const currentQueue = appts.filter(a => {
          const aptDate = new Date(a.date_time);
          return aptDate >= startOfToday && aptDate <= endOfToday;
        });

        const myId = localStorage.getItem(`myturn_active_appointment_id_${dbBusiness.id}`);

        // Keep track of user's own booked appointment even if it is for a future day (without showing future days in today's live queue)
        if (myId) {
          const matchedInAll = appts.find((a) => a.id === myId);
          if (matchedInAll) {
            const isAttending = matchedInAll.status === 'attending';
            const isArrived = matchedInAll.status === 'arrived' || Boolean(matchedInAll.arrived);
            const matchedPro = activePros.find((p) => p.id === matchedInAll.staff_id);
            setMyBookedAptFallback({
              id: matchedInAll.id,
              pos: 1,
              rawStatus: matchedInAll.status,
              label: `Tú (${matchedInAll.client_name.split(' (')[0]})`,
              time: new Date(matchedInAll.date_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
              status: matchedInAll.status === 'pending' ? 'Por confirmar' : isAttending ? 'Siguiendo Turno...' : isArrived ? 'En sala de espera' : 'En espera',
              active: isAttending,
              arrived: isArrived || isAttending,
              isUser: true,
              service_id: matchedInAll.service_id,
              staff_id: matchedInAll.staff_id || null,
              staffName: matchedPro?.name || null,
              staffAvatar: matchedPro?.imageUrl || null,
              date_time: matchedInAll.date_time,
              started_at: matchedInAll.started_at,
              duration: svcs?.find(s => s.id === matchedInAll.service_id)?.duration_minutes || 30,
              source: matchedInAll.source || 'online',
              acceptsEarlyAdvance: matchedInAll.custom_form_responses?._time_mode === 'flexible'
            });
          } else {
            setMyBookedAptFallback(null);
            const { data: myAptData } = await supabase
              .from('appointments')
              .select('id, status')
              .eq('id', myId)
              .maybeSingle();

            if (!myAptData || myAptData.status === 'finished' || myAptData.status === 'cancelled') {
              localStorage.removeItem(`myturn_active_appointment_id_${dbBusiness.id}`);
              setHasAppointment(false);
              if (myAptData?.status === 'finished') {
                setShowReviewModal(true);
              }
            }
          }
        } else {
          setMyBookedAptFallback(null);
        }

        const mappedQueue = currentQueue.map((d, index) => {
          const isAttending = d.status === 'attending';
          const isArrived = d.status === 'arrived' || Boolean(d.arrived);
          const isMyApt = d.id === myId;
          const matchedPro = activePros.find((p) => p.id === d.staff_id);
          
          return {
            id: d.id,
            pos: index + 1,
            rawStatus: d.status,
            label: isMyApt 
              ? `Tú (${d.client_name.split(' (')[0]})` 
              : `Cliente #${index + 1}`,
            time: new Date(d.date_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
            status: d.status === 'pending' ? 'Por confirmar' : isAttending ? 'Siguiendo Turno...' : isArrived ? 'En sala de espera' : 'En espera',
            active: isAttending,
            arrived: isArrived || isAttending,
            isUser: isMyApt,
            service_id: d.service_id,
            staff_id: d.staff_id || null,
            staffName: matchedPro?.name || null,
            staffAvatar: matchedPro?.imageUrl || null,
            date_time: d.date_time,
            started_at: d.started_at,
            duration: svcs?.find(s => s.id === d.service_id)?.duration_minutes || 30,
            source: d.source || 'online',
            acceptsEarlyAdvance: d.custom_form_responses?._time_mode === 'flexible'
          };
        });

        setRawQueueItems(mappedQueue);

        // If the client has an active turn with a specific professional in a multi-pro business, auto-focus that pro's lane
        const myMapped = mappedQueue.find((q) => q.isUser);
        if (myMapped?.staff_id && activePros.length > 1) {
          setSelectedQueueStaffId((prev) => (prev === 'all' ? myMapped.staff_id : prev));
        }
      }
    };

    fetchQueue();
    fetchApprovedReviews();
    fetchChatMessages();

    if (!dbBusiness?.id) return;

    const businessId = dbBusiness.id;
    let queueDebounce: ReturnType<typeof setTimeout> | null = null;
    let chatDebounce: ReturnType<typeof setTimeout> | null = null;
    let bgPauseTimer: ReturnType<typeof setTimeout> | null = null;
    let liveChannel: ReturnType<typeof supabase.channel> | null = null;

    const scheduleQueueRefresh = () => {
      if (queueDebounce) clearTimeout(queueDebounce);
      queueDebounce = setTimeout(fetchQueue, 250);
    };

    const scheduleChatRefresh = () => {
      if (chatDebounce) clearTimeout(chatDebounce);
      chatDebounce = setTimeout(fetchChatMessages, 300);
    };

    const connectRealtime = () => {
      if (liveChannel) return;
      // Single multiplexed channel per business (replaces 5 separate channels; reviews stay on-demand)
      liveChannel = supabase
        .channel(`realtime:client:${businessId}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'appointments',
          filter: `tenant_id=eq.${businessId}`
        }, scheduleQueueRefresh)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'tenants',
          filter: `id=eq.${businessId}`
        }, (payload) => {
          if (payload.new) {
            const updated = payload.new as any;
            setDbBusiness(prev => prev ? ({
              ...prev,
              isOpen: updated.is_open ?? true,
              schedule: updated.schedule ?? prev.schedule,
              lunchBreak: updated.lunch_break ?? prev.lunchBreak,
              timeFormat: updated.lunch_break !== undefined ? resolveTimeFormat(updated.lunch_break) : prev.timeFormat,
              allowMultiBooking: updated.lunch_break !== undefined ? resolveAllowMultiBooking(updated.lunch_break) : prev.allowMultiBooking,
            }) : null);
            if (updated.is_paused !== undefined) setIsGlobalPaused(updated.is_paused);
          }
        })
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'staff_members',
          filter: `tenant_id=eq.${businessId}`
        }, scheduleQueueRefresh)
        .on('postgres_changes', {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `tenant_id=eq.${businessId}`
        }, scheduleChatRefresh)
        .subscribe();
    };

    const disconnectRealtime = () => {
      if (!liveChannel) return;
      supabase.removeChannel(liveChannel);
      liveChannel = null;
    };

    connectRealtime();

    // Free idle background sockets after 45s hidden; immediately reconnect & resync SmartTimer on return
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (bgPauseTimer) clearTimeout(bgPauseTimer);
        bgPauseTimer = setTimeout(() => {
          disconnectRealtime();
        }, 45000);
      } else {
        if (bgPauseTimer) {
          clearTimeout(bgPauseTimer);
          bgPauseTimer = null;
        }
        const wasDisconnected = !liveChannel;
        connectRealtime();
        setNowTick(Date.now());
        if (wasDisconnected) {
          fetchQueue();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (queueDebounce) clearTimeout(queueDebounce);
      if (chatDebounce) clearTimeout(chatDebounce);
      if (bgPauseTimer) clearTimeout(bgPauseTimer);
      disconnectRealtime();
    };
  }, [dbBusiness?.id, fetchChatMessages]);

  // Refresh clock every 15s so overdue unarrived turns drop out of active timers automatically
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Load same-day waitlist alert (auto-expires as soon as the calendar day ends)
  useEffect(() => {
    if (!dbBusiness?.id) {
      setWaitlistAlert(null);
      return;
    }
    const todayKey = getLocalDateStr();
    const storageKey = `myturn_waitlist_alert_${dbBusiness.id}`;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setWaitlistAlert(null);
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === todayKey && (!parsed.expiresAt || new Date(parsed.expiresAt).getTime() > Date.now())) {
        setWaitlistAlert(parsed);
      } else {
        // Expired at end of previous day — purge cleanly
        localStorage.removeItem(storageKey);
        setWaitlistAlert(null);
      }
    } catch {
      localStorage.removeItem(storageKey);
      setWaitlistAlert(null);
    }
  }, [dbBusiness?.id, nowTick]);

  // Compute REAL remaining availability strictly for TODAY
  const todayAvailability = React.useMemo(() => {
    return computeTodayAvailability({
      schedule: dbBusiness?.schedule,
      lunchBreak: dbBusiness?.lunchBreak,
      services: dbBusiness?.services,
      staff: businessStaff,
      todayAppointments: rawQueueItems,
      nowDate: new Date(nowTick),
      staffId: selectedQueueStaffId !== 'all' ? selectedQueueStaffId : null,
    });
  }, [dbBusiness?.schedule, dbBusiness?.lunchBreak, dbBusiness?.services, businessStaff, rawQueueItems, nowTick, selectedQueueStaffId]);

  // Detect live spot freed TODAY when client has an active same-day waitlist alert
  useEffect(() => {
    const curCount = todayAvailability.availableCount;
    const prevCount = prevAvailableCountRef.current;
    prevAvailableCountRef.current = curCount;

    if (
      waitlistAlert &&
      waitlistAlert.date === getLocalDateStr() &&
      prevCount !== null &&
      prevCount === 0 &&
      curCount > 0
    ) {
      setSpotFreedBanner({ count: curCount, nextTime: todayAvailability.nextAvailableTime });
      try {
        if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(`🎉 ¡Se liberó un espacio hoy en ${dbBusiness?.name || 'Mi Turno'}!`, {
            body: `Hay ${curCount} turno${curCount > 1 ? 's' : ''} disponible${curCount > 1 ? 's' : ''} hoy${todayAvailability.nextAvailableTime ? ` (desde las ${formatTimeDisplay(todayAvailability.nextAvailableTime, dbBusiness?.timeFormat || '12h')})` : ''}. ¡Agenda ahora!`,
            icon: '/pwa-192x192.png',
          });
        }
      } catch {
        // ignore notification API errors
      }
    }
  }, [todayAvailability.availableCount, todayAvailability.nextAvailableTime, waitlistAlert, dbBusiness?.name, dbBusiness?.timeFormat]);

  const handleToggleTodayWaitlist = async () => {
    if (!dbBusiness?.id) return;
    const todayKey = getLocalDateStr();
    const storageKey = `myturn_waitlist_alert_${dbBusiness.id}`;

    if (waitlistAlert && waitlistAlert.date === todayKey) {
      localStorage.removeItem(storageKey);
      setWaitlistAlert(null);
      setSpotFreedBanner(null);
      try {
        await supabase
          .from('waitlist_alerts')
          .delete()
          .eq('tenant_id', dbBusiness.id)
          .eq('session_id', sessionId)
          .eq('alert_date', todayKey);
      } catch {
        // graceful fallback if migration v73 not yet applied
      }
      return;
    }

    setIsActivatingWaitlist(true);
    try {
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      const expiresAt = endOfToday.toISOString();
      const targetStaff = selectedQueueStaffId !== 'all' ? selectedQueueStaffId : null;

      // Subscribe device to Web Push so they get alerted even if they close the tab
      await subscribeDeviceToPush({
        tenantId: dbBusiness.id,
        sessionId,
        clientName: linkData.name || undefined,
        clientPhone: linkData.contact || undefined,
      }).catch(() => null);

      const alertRecord = { date: todayKey, staffId: targetStaff, expiresAt };
      localStorage.setItem(storageKey, JSON.stringify(alertRecord));
      setWaitlistAlert(alertRecord);

      try {
        await supabase.from('waitlist_alerts').upsert(
          {
            tenant_id: dbBusiness.id,
            staff_id: targetStaff,
            session_id: sessionId,
            client_name: linkData.name || null,
            alert_date: todayKey,
            expires_at: expiresAt,
            notified: false,
          },
          { onConflict: 'tenant_id,session_id,alert_date' }
        );
      } catch {
        // graceful fallback if migration v73 hasn't been executed yet
      }
    } finally {
      setIsActivatingWaitlist(false);
    }
  };

  // Active queue for today (owner manually removes no-shows from the dashboard)
  const queueItems = React.useMemo(() => {
    return rawQueueItems.map((item, idx) => ({
      ...item,
      pos: idx + 1,
      label: item.isUser ? item.label : `Cliente #${idx + 1}`,
    }));
  }, [rawQueueItems]);

  const getMyQueueInfo = () => {
    // For this prototype, we assume the user is NOT yet in the queue unless we have a 'local session' 
    // but we can calculate the general wait time
    const totalWait = queueItems.reduce((acc, item) => {
      let waitTime = item.duration || 30;
      if (item.active && item.started_at) {
        const elapsedMinutes = Math.floor((nowTick - new Date(item.started_at).getTime()) / 60000);
        waitTime = Math.max(0, waitTime - elapsedMinutes);
      }
      return acc + waitTime;
    }, 0);
    return {
      wait: totalWait,
      clients: queueItems.length,
      nextTurn: (queueItems[queueItems.length - 1]?.pos || 0) + 1
    };
  };

  const queueInfo = getMyQueueInfo();
  
  const myId = typeof window !== 'undefined' && dbBusiness?.id ? localStorage.getItem(`myturn_active_appointment_id_${dbBusiness.id}`) : null;
  const myActiveItem = queueItems.find(q => q.id === myId) || (myBookedAptFallback && myBookedAptFallback.id === myId ? myBookedAptFallback : undefined);
  const targetItemForStall = myActiveItem || queueItems[0];
  const isQueueStalled = !!(targetItemForStall && !targetItemForStall.active && nowTick > new Date(targetItemForStall.date_time).getTime());

  const handleSaveToHub = async () => {
    if (!dbBusiness || !linkData.name) return;
    setIsLinking(true);
    const deviceId = localStorage.getItem('myturn_client_device_id') || crypto.randomUUID();
    localStorage.setItem('myturn_client_device_id', deviceId);
    
    const { data: { session } } = await supabase.auth.getSession();
    
    await supabase.from('saved_tenants').upsert({
      client_device_id: deviceId,
      tenant_id: dbBusiness.id,
      client_name: linkData.name,
      client_contact: linkData.contact,
      user_id: session?.user?.id || null
    });

    // Update central users table if logged in
    if (session?.user) {
      await supabase.from('users').update({
        full_name: linkData.name,
        phone: linkData.contact
      }).eq('id', session.user.id);
    }
    
    setIsLinking(false);
    setShowLinkModal(false);
    setIsLinked(true);
    alert('¡Negocio guardado en tu panel personal!');
  };






  if (isSwitchingBusiness) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: '1rem' }}>
        <Loader2 className="animate-spin" size={48} color="var(--primary)" />
        <p style={{ fontWeight: 800, color: 'var(--text-muted)' }}>Cargando negocio...</p>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="animate-fade-in card" style={{ maxWidth: '400px', margin: '4rem auto', textAlign: 'center', padding: '3rem' }}>
        <X size={48} color="var(--accent)" style={{ marginBottom: '1.5rem' }} />
        <h2 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '1rem' }}>Negocio no encontrado</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>El enlace que seguiste podría estar roto o el negocio ha cambiado su dirección.</p>
        <button className="btn btn-primary" onClick={() => setSelectedBusinessSlug(null)}>
          Ver Directorio de Negocios
        </button>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="animate-fade-in" style={{ width: '100%', paddingBottom: '2rem' }}>
        <ClientUserHub onSelectBusiness={setSelectedBusinessSlug} onOpenBusinessLanding={onOpenBusinessLanding} />
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ 
      width: '100%',
      maxWidth: '600px', 
      margin: '0 auto', 
      display: 'flex', 
      flexDirection: 'column', 
      gap: isSmallScreen ? '1rem' : '1.5rem', 
      padding: isSmallScreen ? '0 0.25rem 2rem' : '0 0 2rem' 
    }}>
      {showBooking && (
        <BookingFlow 
          tenantId={business.id}
          sessionId={sessionId}
          queueInfo={queueInfo}
          onClose={() => setShowBooking(false)} 
          onOpenChat={() => {
            setShowBooking(false);
            setShowChat(true);
            setUnreadCount(0);
            localStorage.setItem('myturn_chat_last_seen', new Date().toISOString());
          }}
          onSuccess={async () => {
            setShowBooking(false);
            setHasAppointment(true);
            // Re-fetch all active appointments (registered user or guest session) so all new/replicated dates appear in "Mis Citas"
            if (dbBusiness?.id) {
              const { data: { session } } = await supabase.auth.getSession();
              const startOfTodayIso = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
              const baseQuery = supabase
                .from('appointments')
                .select('id, date_time, service_id, status, client_name')
                .eq('tenant_id', dbBusiness.id)
                .in('status', ['pending', 'waiting', 'attending', 'scheduled'])
                .gte('date_time', startOfTodayIso)
                .order('date_time', { ascending: true });
              const { data: allApts } = session?.user
                ? await baseQuery.eq('client_user_id', session.user.id)
                : await baseQuery.eq('session_id', sessionId);
              if (allApts) {
                const { data: svcs } = await supabase.from('services').select('id, name').eq('tenant_id', dbBusiness.id);
                const svcMap: Record<string, string> = {};
                (svcs || []).forEach((s: any) => { svcMap[s.id] = s.name; });
                setFutureAppointments(allApts.map(a => ({ ...a, serviceName: svcMap[a.service_id] || 'Servicio' })));
              }
            }
          }}
        />
      )}

      {showShareModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '380px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>Compartir {business?.name || 'Negocio'}</h3>
              <button className="btn btn-outline" style={{ padding: '0.3rem', borderRadius: '50%' }} onClick={() => setShowShareModal(false)}><X size={18} /></button>
            </div>

            {/* QR Code */}
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem', fontWeight: 600 }}>ESCANEA PARA ABRIR EN OTRO TELÉFONO</p>
              <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`)}&margin=10`} 
                alt="QR Code" 
                style={{ width: '160px', height: '160px', borderRadius: 'var(--radius-md)', border: '4px solid white', background: 'white' }}
              />
              <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.5rem', wordBreak: 'break-all' }}>{`${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`}</p>
            </div>

            {/* Social Links */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {[
                { label: 'WhatsApp', color: '#25D366', emoji: '📱', href: `https://wa.me/?text=${encodeURIComponent(`¡Visita ${business?.name || 'este negocio'} y reserva tu turno en línea!`)}%20${encodeURIComponent(`${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`)}` },
                { label: 'Facebook', color: '#1877F2', emoji: '👥', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`)}` },
                { label: 'Twitter / X', color: '#000', emoji: '🐦', href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`¡Visita ${business?.name || 'este negocio'} y reserva tu turno en línea!`)}&url=${encodeURIComponent(`${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`)}` },
                { label: 'Correo', color: '#EA4335', emoji: '✉️', href: `mailto:?subject=${encodeURIComponent('Reserva en ' + (business?.name || 'el negocio'))}&body=${encodeURIComponent(`¡Visita ${business?.name || 'este negocio'} y reserva tu turno en línea!`)}%20${encodeURIComponent(`${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`)}` },
              ].map(l => (
                <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: l.color, color: '#fff', fontWeight: 700, fontSize: '0.9rem', textDecoration: 'none' }}
                >
                  <span style={{ fontSize: '1.2rem' }}>{l.emoji}</span>
                  {l.label}
                </a>
              ))}
              <button
                className="btn btn-outline"
                style={{ width: '100%', marginTop: '0.25rem' }}
                onClick={() => { 
                  const businessUrl = `${window.location.origin}/${business?.slug || selectedBusinessSlug || dbBusiness?.id}`;
                  navigator.clipboard.writeText(businessUrl); 
                  alert('¡Enlace copiado!'); 
                  setShowShareModal(false); 
                }}
              >
                📋 Copiar enlace
              </button>
            </div>
          </div>
        </div>
      )}

      {showLinkModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '380px', padding: '2rem' }}>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '1rem', textAlign: 'center' }}>Vincular Negocio 🔗</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem', textAlign: 'center' }}>
              Guarda este negocio en tu panel para agendar más rápido.
            </p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>TU NOMBRE</label>
                <input 
                  type="text" 
                  value={linkData.name} 
                  onChange={(e) => setLinkData({ ...linkData, name: e.target.value })}
                  placeholder="Ej: Carlos Ruiz"
                  style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>TÉLEFONO O CORREO</label>
                <input 
                  type="text" 
                  value={linkData.contact} 
                  onChange={(e) => setLinkData({ ...linkData, contact: e.target.value })}
                  placeholder="Para identificarte con el negocio"
                  style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <button className="btn btn-outline" onClick={() => setShowLinkModal(false)} style={{ flex: 1 }}>Cerrar</button>
              <button 
                className="btn btn-primary" 
                onClick={handleSaveToHub}
                disabled={!linkData.name || isLinking}
                style={{ flex: 2, fontWeight: 900 }}
              >
                {isLinking ? 'Vinculando...' : 'GUARDAR NEGOCIO'}
              </button>
            </div>
          </div>
        </div>
      )}

      {favFeedback && (
        <div
          className="animate-fade-in"
          style={{
            position: 'fixed',
            top: 'max(4.5rem, env(safe-area-inset-top, 4.5rem))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            background: '#18181b',
            color: '#fbbf24',
            border: '1px solid rgba(245, 158, 11, 0.5)',
            padding: '0.55rem 1.1rem',
            borderRadius: '999px',
            fontSize: '0.82rem',
            fontWeight: 800,
            boxShadow: '0 10px 30px rgba(0,0,0,0.6)',
            whiteSpace: 'nowrap'
          }}
        >
          {favFeedback}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="btn btn-outline" style={{ padding: '0.4rem', borderRadius: '50%' }} onClick={() => {
          localStorage.removeItem('myturn_active_business_slug');
          localStorage.setItem('myturn_last_view', 'landing');
          setSelectedBusinessSlug(null);
        }}>
          <ChevronLeft size={24} />
        </button>
        
        <div style={{ 
          display: 'flex', 
          gap: isSmallScreen ? '0.5rem' : '1rem', 
          alignItems: 'center',
          justifyContent: 'flex-end',
          marginRight: '0.25rem'
        }}>
          <button 
            className="btn btn-outline" 
            style={{
              padding: '0.4rem',
              borderRadius: '50%',
              background: isFavorite ? 'rgba(245, 158, 11, 0.16)' : undefined,
              borderColor: isFavorite ? 'rgba(245, 158, 11, 0.65)' : undefined,
              color: isFavorite ? '#fbbf24' : undefined
            }} 
            onClick={handleToggleFavorite} 
            title={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
          >
            <Star size={isSmallScreen ? 20 : 18} fill={isFavorite ? '#fbbf24' : 'none'} />
          </button>
          
          <button 
            className="btn btn-outline" 
            style={{ padding: '0.4rem', borderRadius: '50%' }} 
            title="Compartir este negocio"
            onClick={() => setShowShareModal(true)}
          >
            <Share2 size={isSmallScreen ? 20 : 18} />
          </button>
          
          <button 
            className="btn btn-outline" 
            style={{ padding: '0.4rem', borderRadius: '50%' }} 
            title="Activar alertas y recordatorios automáticos"
            onClick={async () => {
              const res = await subscribeDeviceToPush({
                tenantId: business.id,
                sessionId,
                clientName: linkData.name || undefined,
                clientPhone: linkData.contact || undefined,
              });
              alert(res.message);
            }}
          >
            <Bell size={isSmallScreen ? 20 : 18} />
          </button>

          <div style={{ position: 'relative' }}>
            <button 
              className="btn btn-outline" 
              style={{ padding: '0.4rem', borderRadius: '50%' }} 
              title="Chat con el negocio"
              onClick={() => {
                setShowChat(!showChat);
                if (!showChat) {
                  localStorage.setItem('myturn_chat_last_seen', new Date().toISOString());
                  setUnreadCount(0);
                }
              }}
            >
              <MessageSquare size={isSmallScreen ? 20 : 18} />
              {unreadCount > 0 && (
                <span style={{ 
                  position: 'absolute', 
                  top: '-4px', 
                  right: '-4px', 
                  background: '#ff3b30', 
                  color: 'white', 
                  borderRadius: '50%', 
                  width: '18px', 
                  height: '18px', 
                  fontSize: '10px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  fontWeight: 900,
                  border: '2px solid var(--background)',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                }}>
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Chat Dropdown Window */}
            {showChat && (
              <div className="card animate-scale-in" style={{ 
                position: 'absolute', 
                top: 'calc(100% + 4px)', 
                right: '0', 
                width: 'min(350px, calc(100vw - 32px))', 
                height: 'min(450px, 70vh)', 
                display: 'flex', 
                flexDirection: 'column', 
                overflow: 'hidden', 
                boxShadow: '0 20px 40px rgba(0,0,0,0.4)', 
                borderRadius: '1.5rem', 
                border: '1px solid var(--border)', 
                background: 'var(--surface)',
                zIndex: 1300
              }}>
                <div style={{ padding: '1rem 1.25rem', background: 'var(--surface)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--success)' }} />
                    <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>Chat de Atención</span>
                  </div>
                  <button onClick={() => setShowChat(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                    <X size={20} />
                  </button>
                </div>
                
                <div style={{ flex: 1, padding: '1rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem', background: 'var(--background)' }}>
                  {(!linkData.name || linkData.name === 'Cliente') && (
                    <div style={{ padding: '0.75rem', background: 'rgba(245,158,11,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', marginBottom: '0.5rem' }}>
                      <p style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: 800, marginBottom: '0.4rem', textAlign: 'center' }}>IDENTIFICATE PARA EL BARBERO</p>
                      <input 
                        type="text" 
                        placeholder="Tu nombre aquí..."
                        value={linkData.name}
                        onChange={(e) => setLinkData({ ...linkData, name: e.target.value })}
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.8rem' }}
                      />
                    </div>
                  )}
                  {chatMessages.length === 0 ? (
                    <div style={{ textAlign: 'center', marginTop: '1rem', color: 'var(--text-muted)' }}>
                      <p style={{ fontSize: '0.8rem', fontWeight: 600 }}>¿Alguna duda sobre tu turno?</p>
                    </div>
                  ) : (
                    chatMessages.map((m, idx) => (
                      <div key={m.id || idx} style={{ alignSelf: m.is_from_client ? 'flex-end' : 'flex-start', maxWidth: '90%' }}>
                        <div style={{ 
                          padding: '0.6rem 0.9rem', 
                          borderRadius: m.is_from_client ? '1rem 1rem 0 1rem' : '1rem 1rem 1rem 0', 
                          background: m.is_broadcast ? 'rgba(245,158,11,0.15)' : m.is_from_client ? 'var(--primary)' : 'var(--surface)',
                          color: m.is_broadcast ? 'var(--primary)' : m.is_from_client ? 'black' : 'var(--text)',
                          border: m.is_broadcast ? '1px solid var(--primary)' : 'none',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          boxShadow: 'var(--shadow-sm)',
                          direction: 'ltr',
                          textAlign: 'left'
                        }}>
                          {m.image_url && (
                            <img 
                              src={m.image_url} 
                              alt="Ad" 
                              style={{ width: '100%', borderRadius: '0.5rem', marginBottom: '0.5rem', display: 'block' }} 
                              onLoad={(e) => {
                                 const target = e.target as any;
                                 target.parentNode.scrollIntoView({ behavior: 'smooth' });
                              }}
                            />
                          )}
                          {m.is_broadcast ? (
                            <div className="rich-content" dangerouslySetInnerHTML={{ __html: m.content }} />
                          ) : (
                            <ChatMessageContent content={m.content} isOnPrimaryBg={Boolean(m.is_from_client)} />
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div style={{ padding: '0.75rem', borderTop: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                  <label
                    title="Adjuntar PDF, JPG, PNG o Word (se borra automáticamente en 24h)"
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: 'var(--background)',
                      border: '1px solid var(--border)',
                      color: isUploadingChatFile ? 'var(--primary)' : 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: isUploadingChatFile ? 'wait' : 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {isUploadingChatFile ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={16} />}
                    <input
                      type="file"
                      accept={ACCEPTED_ORDER_FILE_ACCEPT}
                      disabled={isUploadingChatFile}
                      onChange={handleChatFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleShareChatLocation}
                    disabled={isSharingChatLocation}
                    title="Compartir mi ubicación GPS (Waze / Google Maps)"
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: 'var(--background)',
                      border: '1px solid var(--border)',
                      color: isSharingChatLocation ? '#34d399' : 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: isSharingChatLocation ? 'wait' : 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    {isSharingChatLocation ? <Loader2 size={15} className="animate-spin" /> : <MapPin size={16} />}
                  </button>
                  <input 
                    type="text" 
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder={isUploadingChatFile ? 'Subiendo archivo...' : 'Escribe o adjunta PDF/Word/JPG...'}
                    style={{ flex: 1, minWidth: 0, padding: '0.6rem 0.9rem', borderRadius: 'var(--radius-full)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.84rem' }}
                  />
                  <button 
                    onClick={sendMessage}
                    disabled={!chatInput.trim() || isUploadingChatFile}
                    style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--primary)', color: 'black', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Header Profile — Minimalist & Elegant */}
      <div
        className="card"
        onClick={() => setShowScheduleModal(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setShowScheduleModal(true);
          }
        }}
        title="Ver horarios del negocio"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '20px',
          padding: isSmallScreen ? '1rem 1rem' : '1.25rem 1.4rem',
          background: '#16151a',
          border: '1px solid rgba(255,255,255,0.09)',
          cursor: 'pointer',
          boxShadow: '0 12px 28px -18px rgba(0,0,0,0.85)'
        }}
      >
        {/* Soft Cover Photo Fading from Right (crisp dark left side for text) */}
        {business?.coverUrl ? (
          <img
            src={business.coverUrl}
            alt={business.name}
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              width: '62%',
              height: '100%',
              objectFit: 'cover'
            }}
          />
        ) : business?.logo ? (
          <img
            src={business.logo}
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '-10%',
              right: '-6%',
              width: '65%',
              height: '120%',
              objectFit: 'cover',
              opacity: 0.24,
              filter: 'blur(18px)'
            }}
          />
        ) : null}

        {/* Smooth Horizontal Dark Mask Overlay */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: business?.coverUrl
              ? 'linear-gradient(90deg, #16151a 0%, #16151a 38%, rgba(22,21,26,0.78) 56%, rgba(22,21,26,0.28) 84%, rgba(22,21,26,0.45) 100%)'
              : `linear-gradient(90deg, #16151a 0%, #16151a 48%, ${(business?.color || '#f59e0b')}22 100%)`
          }}
        />

        <div style={{ position: 'relative', zIndex: 2, width: '100%', display: 'flex', gap: isSmallScreen ? '0.9rem' : '1.15rem', alignItems: 'center' }}>
          {/* Circular Business Logo */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <img
              src={business?.logo}
              alt={business?.name}
              style={{
                width: isSmallScreen ? '62px' : '74px',
                height: isSmallScreen ? '62px' : '74px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid rgba(255,255,255,0.16)',
                boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
                background: '#09090b',
                display: 'block'
              }}
            />
            {business?.professionalPhoto && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '-2px',
                  right: '-2px',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  border: '2px solid #16151a',
                  overflow: 'hidden',
                  background: '#09090b'
                }}
              >
                <img src={business.professionalPhoto} alt="Pro" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
          </div>

          {/* 3 Clean Lines */}
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2
              style={{
                fontSize: isSmallScreen ? '1.12rem' : '1.3rem',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                margin: 0,
                color: '#ffffff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                textShadow: '0 1px 10px rgba(0,0,0,0.55)'
              }}
              title={business?.name}
            >
              {business?.name}
            </h2>

            <p
              style={{
                fontSize: '0.82rem',
                color: 'rgba(255,255,255,0.7)',
                fontWeight: 500,
                margin: '0.18rem 0 0',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              {business?.title || business?.professional}
            </p>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.42rem',
                fontSize: '0.78rem',
                flexWrap: 'wrap'
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  color: businessHoursInfo.textColor,
                  fontWeight: 700
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: businessHoursInfo.dotColor,
                    boxShadow: `0 0 8px ${businessHoursInfo.dotColor}`
                  }}
                />
                {businessHoursInfo.label}
              </span>

              <span style={{ color: 'rgba(255,255,255,0.22)' }}>|</span>

              {business?.showReviews ? (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    document.getElementById('testimonios-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.28rem',
                    color: 'rgba(255,255,255,0.72)',
                    cursor: 'pointer'
                  }}
                >
                  <Star size={12} color="var(--primary)" fill="var(--primary)" />
                  <strong style={{ color: '#ffffff', fontWeight: 800 }}>
                    {approvedReviews.length > 0
                      ? (approvedReviews.reduce((acc, r) => acc + r.rating, 0) / approvedReviews.length).toFixed(1)
                      : Number(business?.rating || 5.0).toFixed(1)}
                  </strong>
                  <span style={{ fontSize: '0.74rem' }}>
                    ({approvedReviews.length} {approvedReviews.length === 1 ? 'reseña' : 'reseñas'})
                  </span>
                </span>
              ) : (
                <span style={{ color: 'rgba(255,255,255,0.68)', fontWeight: 600, fontSize: '0.74rem' }}>
                  {businessHoursInfo.todayLabel}
                </span>
              )}
            </div>
          </div>

          {/* Subtle Right Chevron to View Schedule */}
          <ChevronRight size={18} color="rgba(255,255,255,0.72)" style={{ flexShrink: 0 }} />
        </div>
      </div>

      {/* Booking Status / Smart Timer */}
      {hasAppointment ? (
        <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {isGlobalPaused && (
            <div className="card animate-pulse" style={{ background: 'rgba(239,68,68,0.1)', borderColor: '#ef4444', padding: isSmallScreen ? '0.75rem' : '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="pulse-danger" style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
              <p style={{ fontSize: '0.85rem', fontWeight: 800, color: '#ef4444', margin: 0, lineHeight: 1.2 }}>EL PROFESIONAL HIZO UNA PAUSA Y REINICIA EN BREVE</p>
            </div>
          )}

          {/* Minimalist "TU PRÓXIMA CITA" Card */}
          {(() => {
            const apt = myActiveItem;
            const aptDate = apt?.date_time ? new Date(apt.date_time) : new Date();
            const isValidDate = !isNaN(aptDate.getTime());
            const dayNum = isValidDate ? aptDate.getDate() : '';
            const rawMonth = isValidDate ? aptDate.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '') : '';
            const shortMonth = rawMonth ? rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1) + '.' : '';
            const rawWeekday = isValidDate ? aptDate.toLocaleDateString('es-ES', { weekday: 'long' }) : '';
            const weekdayLabel = rawWeekday ? rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1) : 'Hoy';

            const formatAptTime = (rawTime?: string, d?: Date) => {
              let h = d && !isNaN(d.getTime()) ? d.getHours() : 8;
              let m = d && !isNaN(d.getTime()) ? d.getMinutes() : 0;
              if (rawTime && rawTime.includes(':')) {
                const [hh, mm] = rawTime.split(':').map(Number);
                if (!isNaN(hh) && !isNaN(mm)) {
                  h = hh;
                  m = mm;
                }
              }
              const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
              return formatTimeDisplay(hhmm, business?.timeFormat || '12h');
            };

            const timeDisplay = formatAptTime(apt?.time, aptDate);
            const isInService = Boolean(apt?.active);

            return (
              <div style={{ position: 'relative', paddingTop: '0.85rem' }}>
                {/* Centered Floating Pill */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 3,
                    background: isInService ? '#10b981' : 'var(--primary)',
                    color: '#09090b',
                    padding: '0.32rem 1.05rem',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 900,
                    letterSpacing: '0.04em',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 6px 18px rgba(0,0,0,0.45)'
                  }}
                >
                  <Calendar size={13} strokeWidth={2.5} />
                  {isInService ? 'EN ATENCIÓN AHORA' : 'TU PRÓXIMA CITA'}
                </div>

                {/* Card Body */}
                <div
                  className="card"
                  style={{
                    borderRadius: '20px',
                    padding: '1.65rem 1.15rem 1.15rem',
                    background: 'linear-gradient(180deg, rgba(28,27,34,0.96) 0%, rgba(18,17,23,0.99) 100%)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    boxShadow: '0 14px 32px -18px rgba(0,0,0,0.85)'
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr', alignItems: 'center', gap: '0.5rem', textAlign: 'center' }}>
                    {/* Date Column */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <Calendar size={17} color="var(--primary)" style={{ marginBottom: '0.15rem' }} />
                      <span style={{ fontSize: '1.28rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.15 }}>
                        {dayNum} {shortMonth}
                      </span>
                      <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)', fontWeight: 500 }}>
                        {weekdayLabel}
                      </span>
                    </div>

                    {/* Vertical Hairline Divider */}
                    <div style={{ width: '1px', height: '54px', background: 'rgba(255,255,255,0.14)' }} />

                    {/* Time Column */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                      <Clock size={17} color="var(--primary)" style={{ marginBottom: '0.15rem' }} />
                      <span style={{ fontSize: '1.28rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.15 }}>
                        {timeDisplay}
                      </span>
                    </div>
                  </div>

                  {/* Confirmation Pill */}
                  <div
                    style={{
                      marginTop: '1.1rem',
                      padding: '0.58rem 1rem',
                      borderRadius: '999px',
                      border: '1px solid rgba(16,185,129,0.55)',
                      background: 'rgba(16,185,129,0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.48rem'
                    }}
                  >
                    <CheckCircle2 size={17} color="#34d399" />
                    <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#34d399' }}>
                      {isInService ? 'Servicio en curso' : 'Reserva confirmada'}
                    </span>
                  </div>

                  {!isInService && (
                    <div
                      style={{
                        marginTop: '0.6rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        color: apt?.acceptsEarlyAdvance ? '#34d399' : 'rgba(255,255,255,0.55)'
                      }}
                    >
                      {apt?.acceptsEarlyAdvance ? (
                        <>
                          <Zap size={12} color="#34d399" />
                          <span>Se ajusta si se libera espacio antes</span>
                        </>
                      ) : (
                        <>
                          <Clock size={12} color="rgba(255,255,255,0.55)" />
                          <span>Hora exacta respetada</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
          <SmartTimer 
            tenantId={dbBusiness.id}
            sessionId={sessionId}
            clientName={linkData.name || undefined}
            clientPhone={linkData.contact || undefined}
            targetDateTime={(() => {
              const apt = myActiveItem;
              if (!apt) return null;
              if (apt.active) {
                const startTime = apt.started_at ? new Date(apt.started_at).getTime() : Date.now();
                return new Date(startTime + (apt.duration || 30) * 60000);
              }
              const scheduledMs = apt.date_time ? new Date(apt.date_time).getTime() : NaN;
              const isTodayApt = apt.date_time ? getLocalDateStr(new Date(apt.date_time)) === getLocalDateStr() : false;

              if (apt.acceptsEarlyAdvance && isTodayApt && !isNaN(scheduledMs)) {
                const scopedQueue = apt.staff_id
                  ? queueItems.filter(q => !q.staff_id || q.staff_id === apt.staff_id)
                  : queueItems;
                const scopedIdx = scopedQueue.findIndex(q => q.id === myId);
                const myDateStr = getLocalDateStr(new Date(apt.date_time));
                const queueWaitMs = (scopedIdx > 0 ? scopedQueue.slice(0, scopedIdx) : []).reduce((acc, item) => {
                  const itemDateStr = item.date_time ? getLocalDateStr(new Date(item.date_time)) : getLocalDateStr();
                  if (itemDateStr !== myDateStr) return acc;
                  const baseMs = (item.duration || 30) * 60000;
                  if (item.active && item.started_at) {
                    const elapsedMs = Date.now() - new Date(item.started_at).getTime();
                    return acc + Math.max(0, baseMs - elapsedMs);
                  }
                  return acc + baseMs;
                }, 0);
                const earlyTargetMs = Date.now() + queueWaitMs;
                return new Date(Math.min(scheduledMs, earlyTargetMs));
              }

              return apt.date_time || null;
            })()}
            startedAt={myActiveItem?.started_at || null}
            serviceDuration={myActiveItem?.duration || 30}
            remainingMinutes={(() => {
              const apt = myActiveItem;
              if (apt) {
                if (apt.active) {
                  const elapsedMinutes = apt.started_at 
                    ? Math.floor((new Date().getTime() - new Date(apt.started_at).getTime()) / 60000) 
                    : 0;
                  return Math.max(0, (apt.duration || 30) - elapsedMinutes);
                }

                // Scope queue strictly to the client's assigned professional when multi-staff is active
                const scopedQueue = apt.staff_id
                  ? queueItems.filter(q => !q.staff_id || q.staff_id === apt.staff_id)
                  : queueItems;
                const scopedIdx = scopedQueue.findIndex(q => q.id === myId);

                // 1. Wait based on people ahead on the same day for the same professional
                const myDateStr = getLocalDateStr(new Date(apt.date_time));
                const queueWait = (scopedIdx > 0 ? scopedQueue.slice(0, scopedIdx) : []).reduce((acc, item) => {
                    const itemDateStr = item.date_time ? getLocalDateStr(new Date(item.date_time)) : getLocalDateStr();
                    if (itemDateStr !== myDateStr) return acc;

                    const baseDuration = item.duration || 30;
                    if (item.active && item.started_at) {
                      const elapsedMinutes = Math.floor((new Date().getTime() - new Date(item.started_at).getTime()) / 60000);
                      const remaining = baseDuration - elapsedMinutes;
                      return acc + Math.max(0, remaining); 
                    }
                    return acc + baseDuration;
                  }, 0);
                const adjustedQueueWait = Math.max(0, queueWait);
                
                const scheduledDate = new Date(apt.date_time);
                const now = new Date();
                const timeUntilScheduled = Math.max(0, Math.floor((scheduledDate.getTime() - now.getTime()) / 60000));
                const isTodayApt = getLocalDateStr(scheduledDate) === getLocalDateStr();

                if (apt.acceptsEarlyAdvance && isTodayApt) {
                  return Math.min(adjustedQueueWait, timeUntilScheduled);
                }
                
                return Math.max(adjustedQueueWait, timeUntilScheduled);
              }
              return queueInfo.wait;
            })()} 
            remainingClients={(() => {
              const myApt = myActiveItem;
              if (!myApt) return queueInfo.clients;
              if (myApt.active) return 0;
              const scopedQueue = myApt.staff_id
                ? queueItems.filter(q => !q.staff_id || q.staff_id === myApt.staff_id)
                : queueItems;
              const scopedIdx = scopedQueue.findIndex(q => q.id === myId);
              if (scopedIdx === -1) return 0;
              const myDateStr = myApt.date_time ? getLocalDateStr(new Date(myApt.date_time)) : getLocalDateStr();
              return scopedQueue.slice(0, scopedIdx).filter(item => {
                const itemDateStr = item.date_time ? getLocalDateStr(new Date(item.date_time)) : getLocalDateStr();
                return itemDateStr === myDateStr && !item.active;
              }).length;
            })()} 
            turnNumber={(() => {
              const myApt = myActiveItem;
              if (!myApt) return queueInfo.nextTurn;
              const scopedQueue = myApt.staff_id
                ? queueItems.filter(q => !q.staff_id || q.staff_id === myApt.staff_id)
                : queueItems;
              const scopedIdx = scopedQueue.findIndex(q => q.id === myId);
              return scopedIdx >= 0 ? scopedIdx + 1 : myApt.pos;
            })()} 
            status={(() => {
              const item = myActiveItem;
              if (item?.active) return 'in_progress';
              const scopedQueue = item?.staff_id
                ? queueItems.filter(q => !q.staff_id || q.staff_id === item.staff_id)
                : queueItems;
              const scopedIdx = scopedQueue.findIndex(q => q.id === myId);
              if (scopedIdx === 0) return 'next';
              return 'waiting';
            })()}
            isPaused={isGlobalPaused}
            isStalled={isQueueStalled}
            isOpen={dbBusiness.isOpen}
            isToday={(() => {
              const item = myActiveItem;
              if (!item?.date_time) return true; 
              return getLocalDateStr(new Date(item.date_time)) === getLocalDateStr();
            })()}
          />

          {/* Allow booking another appointment or replicating more days ONLY when enabled by business owner */}
          {business.bookingMode !== 'manual' && business.allowMultiBooking && (
            <button
              type="button"
              onClick={() => setShowBooking(true)}
              className="btn btn-outline"
              style={{
                width: '100%',
                padding: '0.85rem 1rem',
                borderRadius: '14px',
                borderColor: 'rgba(245,158,11,0.45)',
                background: 'rgba(245,158,11,0.08)',
                color: 'var(--primary)',
                fontWeight: 800,
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
              }}
            >
              <Plus size={17} /> Agendar otra cita o replicar en más días
            </button>
          )}

          {/* Waiting Room Promotions & Sponsors Banner */}
          {(() => {
            const activePromos = (dbBusiness.customPromotions || []).filter(p => p.is_active);
            const adsToShow = activePromos.length > 0 
              ? activePromos.map(p => ({
                  id: p.id,
                  title: p.title,
                  subtitle: p.subtitle,
                  badge: p.badge || 'PROMO EXCLUSIVA',
                  link: p.link,
                  image_url: p.image_url,
                  isSponsor: false
                }))
              : (dbBusiness.showGlobalAds !== false && platformAd) 
                ? [{
                    id: platformAd.id,
                    title: platformAd.title,
                    subtitle: platformAd.subtitle,
                    badge: platformAd.badge || 'PATROCINADOR DESTACADO',
                    link: platformAd.target_url || platformAd.link,
                    image_url: platformAd.image_url,
                    isSponsor: true
                  }]
                : [];

            if (adsToShow.length === 0) return null;

            return (
              <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {adsToShow.map(ad => (
                  <div
                    key={ad.id}
                    onClick={() => ad.link && window.open(ad.link, '_blank')}
                    className="card-ad-animated"
                    style={{
                      position: 'relative',
                      overflow: 'hidden',
                      borderRadius: '16px',
                      padding: '1.1rem',
                      background: 'linear-gradient(135deg, #111827 0%, #1e1b4b 50%, #0f172a 100%)',
                      border: '1.5px solid rgba(245, 158, 11, 0.45)',
                      boxShadow: '0 8px 25px -4px rgba(245, 158, 11, 0.25), 0 4px 10px rgba(0,0,0,0.5)',
                      cursor: ad.link ? 'pointer' : 'default',
                      transition: 'all 0.25s ease',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem'
                    }}
                  >
                    {/* Top Sponsor Ribbon */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b', boxShadow: '0 0 10px #f59e0b', display: 'inline-block' }} />
                        <span style={{ fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.6px', color: '#f59e0b', textTransform: 'uppercase' }}>
                          {ad.isSponsor ? '✨ ANUNCIO PATROCINADO' : '🔥 PROMOCIÓN ESPECIAL'}
                        </span>
                      </div>
                      <span style={{ 
                        fontSize: '0.625rem', 
                        fontWeight: 900, 
                        background: 'linear-gradient(135deg, #f59e0b, #ea580c)', 
                        color: '#000', 
                        padding: '0.15rem 0.55rem', 
                        borderRadius: '999px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        boxShadow: '0 2px 8px rgba(245,158,11,0.3)'
                      }}>
                        {ad.badge}
                      </span>
                    </div>

                    {/* Content Row: Image + Text */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                      {ad.image_url ? (
                        <div style={{ position: 'relative', width: '64px', height: '64px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0, border: '1.5px solid rgba(255,255,255,0.18)', boxShadow: '0 4px 14px rgba(0,0,0,0.5)' }}>
                          <img 
                            src={ad.image_url} 
                            alt="" 
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                          />
                        </div>
                      ) : (
                        <div style={{ width: '64px', height: '64px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(245,158,11,0.25) 0%, rgba(234,88,12,0.2) 100%)', border: '1.5px solid rgba(245,158,11,0.4)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 0 16px rgba(245,158,11,0.25)' }}>
                          <Megaphone size={28} />
                        </div>
                      )}

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h4 style={{ fontSize: '0.95rem', fontWeight: 900, margin: '0 0 0.25rem 0', color: '#ffffff', lineHeight: 1.25, letterSpacing: '-0.2px' }}>
                          {ad.title}
                        </h4>
                        {ad.subtitle && (
                          <p style={{ fontSize: '0.775rem', color: '#cbd5e1', margin: 0, lineHeight: 1.35 }}>
                            {ad.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Bar */}
                    {ad.link && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: '0.2rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                        <button
                          type="button"
                          className="btn"
                          style={{
                            background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
                            color: '#000000',
                            fontWeight: 900,
                            fontSize: '0.775rem',
                            padding: '0.45rem 1rem',
                            borderRadius: '8px',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            boxShadow: '0 4px 12px rgba(245,158,11,0.35)'
                          }}
                        >
                          Aprovechar Oferta <ExternalLink size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      ) : isRegisteredUser ? (
        /* Registered user with no appointments yet — show book button inline */
        <div className="card" style={{ padding: isSmallScreen ? '1rem' : '1.5rem', textAlign: 'center' }}>
          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '1rem', fontWeight: 800, opacity: business.bookingMode === 'manual' ? 0.5 : 1, cursor: business.bookingMode === 'manual' ? 'not-allowed' : 'pointer' }}
            onClick={() => business.bookingMode !== 'manual' && setShowBooking(true)}
            disabled={business.bookingMode === 'manual'}
          >
            {business.bookingMode === 'manual' ? 'Agendamiento Online no disponible' : 'Agendar Cita'} <ArrowRight size={20} style={{ marginLeft: '0.5rem' }} />
          </button>
        </div>
      ) : (
        <div className="card" style={{ padding: isSmallScreen ? '1rem' : '1.5rem', textAlign: 'center' }}>
          <h3 style={{ fontSize: '1.125rem', fontWeight: 800, marginBottom: '0.5rem' }}>
            {business.bookingMode === 'manual' ? '📍 Orden de Llegada' : '¿Listo para tu cita?'}
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
            {business.bookingMode === 'manual' 
              ? 'Este negocio solo atiende por orden de llegada. ¡Ven directamente al establecimiento!' 
              : 'Reserva ahora y sigue tu turno en tiempo real.'}
          </p>
          <button 
            className="btn btn-primary" 
            style={{ width: '100%', padding: '1rem', fontWeight: 800, opacity: business.bookingMode === 'manual' ? 0.5 : 1, cursor: business.bookingMode === 'manual' ? 'not-allowed' : 'pointer' }}
            onClick={() => business.bookingMode !== 'manual' && setShowBooking(true)}
            disabled={business.bookingMode === 'manual'}
          >
            {business.bookingMode === 'manual' ? 'Agendamiento Online no disponible' : 'Agendar Turno Ahora'} <ArrowRight size={20} style={{ marginLeft: '0.5rem' }} />
          </button>
        </div>
      )}

      {/* Live Queue & Today Availability Section (STRICTLY TODAY ONLY — no future dates) */}
      <section className="card" style={{ padding: isSmallScreen ? '1rem' : '1.5rem', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
              <LayoutGrid size={20} color="var(--primary)" /> Disponibilidad y Fila de Hoy
            </h3>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.32rem', fontSize: '0.76rem', fontWeight: 700, color: 'var(--primary)' }}>
              <Calendar size={13} />
              <span>Hoy · {todayAvailability.todayFormatted}</span>
            </div>
          </div>
          <span style={{ 
            fontSize: '0.75rem', 
            background: !dbBusiness?.isOpen ? 'rgba(239,68,68,0.1)' : (isGlobalPaused ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)'), 
            color: !dbBusiness?.isOpen ? '#ef4444' : (isGlobalPaused ? 'var(--primary)' : 'var(--success)'), 
            padding: '0.2rem 0.6rem', 
            borderRadius: 'var(--radius-full)', 
            fontWeight: 800 
          }}>
            {!dbBusiness?.isOpen ? 'Cerrado' : (isGlobalPaused ? 'En Pausa' : 'Abierto')}
          </span>
        </div>

        {/* Live Alert Banner when a spot just freed up today! */}
        {spotFreedBanner && (
          <div
            className="animate-fade-in"
            style={{
              marginBottom: '0.9rem',
              padding: '0.85rem 1rem',
              borderRadius: '14px',
              background: 'rgba(16,185,129,0.16)',
              border: '1.5px solid #10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#6ee7b7', lineHeight: 1.35 }}>
              🎉 ¡Se liberó un espacio hoy! ({spotFreedBanner.count} disponible{spotFreedBanner.count > 1 ? 's' : ''}
              {spotFreedBanner.nextTime ? ` desde las ${formatTimeDisplay(spotFreedBanner.nextTime, business?.timeFormat || '12h')}` : ''})
            </div>
            {business.bookingMode !== 'manual' && (
              <button
                type="button"
                onClick={() => {
                  setSpotFreedBanner(null);
                  setShowBooking(true);
                }}
                className="btn btn-primary"
                style={{ padding: '0.45rem 0.9rem', fontSize: '0.76rem', fontWeight: 900 }}
              >
                Agendar ahora →
              </button>
            )}
          </div>
        )}

        {/* Today's Availability Summary Card (replaces fear of full queue with clear today openings + same-day waitlist) */}
        {business.bookingMode !== 'manual' && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.9rem 1rem',
              borderRadius: '14px',
              background:
                todayAvailability.availableCount > 0
                  ? 'linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(16,185,129,0.04) 100%)'
                  : 'linear-gradient(135deg, rgba(245,158,11,0.1) 0%, rgba(239,68,68,0.05) 100%)',
              border:
                todayAvailability.availableCount > 0
                  ? '1px solid rgba(16,185,129,0.42)'
                  : '1px solid rgba(245,158,11,0.42)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
            }}
          >
            {todayAvailability.availableCount > 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 900, color: '#34d399', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span>●</span>
                    <span>
                      {todayAvailability.availableCount}{' '}
                      {todayAvailability.availableCount === 1 ? 'turno disponible hoy' : 'turnos disponibles hoy'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                    {todayAvailability.nextAvailableTime
                      ? `Próximo espacio libre hoy: ${formatTimeDisplay(todayAvailability.nextAvailableTime, business?.timeFormat || '12h')}`
                      : 'Espacios disponibles para agendar hoy mismo.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBooking(true)}
                  className="btn btn-primary"
                  style={{ padding: '0.52rem 0.95rem', fontSize: '0.78rem', fontWeight: 900, whiteSpace: 'nowrap' }}
                >
                  Agendar hoy →
                </button>
              </div>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#fbbf24' }}>
                    {todayAvailability.isFullyBlockedToday
                      ? '⛔ Hoy no hay citas disponibles'
                      : todayAvailability.isClosedToday
                      ? 'Cerrado hoy'
                      : 'Sin turnos disponibles para hoy'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.18rem', lineHeight: 1.4 }}>
                    {todayAvailability.blockedReason
                      ? `${todayAvailability.blockedReason}. Puedes agendar para mañana o activar un aviso si se libera un espacio hoy.`
                      : 'Todos los espacios de hoy están cubiertos o el horario finalizó. Puedes activar un aviso para hoy (se borra automáticamente al terminar el día).'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={isActivatingWaitlist}
                    onClick={handleToggleTodayWaitlist}
                    style={{
                      flex: '1 1 210px',
                      padding: '0.62rem 0.85rem',
                      borderRadius: '10px',
                      border: waitlistAlert ? '1.5px solid #10b981' : '1.5px solid var(--primary)',
                      background: waitlistAlert ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)',
                      color: waitlistAlert ? '#34d399' : '#fbbf24',
                      fontSize: '0.78rem',
                      fontWeight: 900,
                      cursor: isActivatingWaitlist ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <Bell size={15} />
                    {isActivatingWaitlist
                      ? 'Activando aviso...'
                      : waitlistAlert
                      ? '✓ Alerta activa solo por hoy (toca para quitar)'
                      : 'Notificarme si se libera espacio hoy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBooking(true)}
                    className="btn btn-outline"
                    style={{
                      padding: '0.62rem 0.85rem',
                      borderRadius: '10px',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Ver otros días →
                  </button>
                </div>
                {waitlistAlert && (
                  <div style={{ fontSize: '0.68rem', color: '#6ee7b7', fontWeight: 600 }}>
                    ⏰ Aviso activo para hoy ({todayAvailability.todayFormatted}). Se desactiva automáticamente al finalizar el día (11:59 PM).
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Multi-Professional Queue Selector Tabs */}
        {businessStaff.length > 1 && (
          <div style={{ display: 'flex', gap: '0.45rem', overflowX: 'auto', paddingBottom: '0.75rem', marginBottom: '0.5rem', scrollbarWidth: 'none' }}>
            <button
              type="button"
              onClick={() => setSelectedQueueStaffId('all')}
              style={{
                padding: '0.4rem 0.75rem',
                borderRadius: '999px',
                border: selectedQueueStaffId === 'all' ? '1px solid var(--primary)' : '1px solid var(--border)',
                background: selectedQueueStaffId === 'all' ? 'var(--primary)' : 'var(--surface-hover)',
                color: selectedQueueStaffId === 'all' ? '#000' : 'var(--text)',
                fontSize: '0.75rem',
                fontWeight: 800,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              Todos ({queueItems.length})
            </button>
            {businessStaff.map((pro) => {
              const proCount = queueItems.filter((q) => q.staff_id === pro.id).length;
              const isSelected = selectedQueueStaffId === pro.id;
              const isProActive = pro.isActive !== false;
              return (
                <button
                  key={pro.id}
                  type="button"
                  onClick={() => setSelectedQueueStaffId(pro.id)}
                  style={{
                    padding: '0.35rem 0.75rem 0.35rem 0.45rem',
                    borderRadius: '999px',
                    border: isSelected ? '1px solid var(--primary)' : '1px solid var(--border)',
                    background: isSelected ? 'rgba(245,158,11,0.16)' : 'var(--surface-hover)',
                    color: isSelected ? 'var(--primary)' : 'var(--text)',
                    opacity: isProActive ? 1 : 0.6,
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    flexShrink: 0
                  }}
                >
                  {pro.imageUrl ? (
                    <img src={pro.imageUrl} alt={pro.name} style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ width: '20px', height: '20px', borderRadius: '50%', background: isProActive ? 'var(--primary)' : '#52525b', color: '#000', fontSize: '0.65rem', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                      {pro.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span>{pro.name}</span>
                  {(() => {
                    const pillAvail = computeTodayAvailability({
                      schedule: dbBusiness?.schedule,
                      lunchBreak: dbBusiness?.lunchBreak,
                      services: dbBusiness?.services,
                      staff: businessStaff,
                      todayAppointments: rawQueueItems,
                      nowDate: new Date(nowTick),
                      staffId: pro.id,
                    });
                    const isNoMoreHours =
                      !pillAvail.isFullyBlockedToday &&
                      !pillAvail.isClosedToday &&
                      pillAvail.availableCount === 0 &&
                      !pillAvail.hasRemainingScheduleSlots;
                    const isTrulyFreeNow =
                      isProActive &&
                      !pillAvail.isFullyBlockedToday &&
                      !pillAvail.isClosedToday &&
                      pillAvail.availableCount > 0 &&
                      !pillAvail.isCurrentlyBlockedNow &&
                      proCount === 0;
                    const pillLabel = !isProActive
                      ? 'No disp.'
                      : pillAvail.isFullyBlockedToday
                      ? 'Día libre'
                      : pillAvail.isClosedToday
                      ? 'Cerrado'
                      : isNoMoreHours
                      ? pillAvail.isCurrentlyBlockedNow
                        ? 'Sin horas'
                        : 'Finalizó'
                      : pillAvail.availableCount === 0
                      ? proCount > 0
                        ? proCount
                        : 'Lleno'
                      : isTrulyFreeNow
                      ? '● Libre'
                      : pillAvail.isCurrentlyBlockedNow && proCount === 0
                      ? 'Más tarde'
                      : proCount;
                    const isRedBadge = !isProActive || pillAvail.isFullyBlockedToday || pillAvail.isClosedToday;
                    const isMutedBadge = isNoMoreHours || (pillAvail.availableCount === 0 && proCount === 0) || (pillAvail.isCurrentlyBlockedNow && proCount === 0);
                    return (
                      <span
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 900,
                          padding: '0.08rem 0.4rem',
                          borderRadius: '999px',
                          background: isRedBadge
                            ? 'rgba(239,68,68,0.16)'
                            : isTrulyFreeNow
                            ? 'rgba(16,185,129,0.18)'
                            : isMutedBadge
                            ? 'rgba(245,158,11,0.14)'
                            : 'rgba(255,255,255,0.08)',
                          color: isRedBadge
                            ? '#f87171'
                            : isTrulyFreeNow
                            ? '#34d399'
                            : isMutedBadge
                            ? '#fbbf24'
                            : isSelected
                            ? 'var(--primary)'
                            : 'var(--text-muted)'
                        }}
                      >
                        {pillLabel}
                      </span>
                    );
                  })()}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {(() => {
            if (businessStaff.length > 1 && selectedQueueStaffId === 'all') {
              const unassignedItems = queueItems.filter((q) => !q.staff_id);

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {businessStaff.map((pro) => {
                    const proItems = queueItems.filter((q) => q.staff_id === pro.id);
                    const isAttendingNow = proItems.some((q) => q.active);
                    const isProActive = pro.isActive !== false;
                    const proAvail = computeTodayAvailability({
                      schedule: dbBusiness?.schedule,
                      lunchBreak: dbBusiness?.lunchBreak,
                      services: dbBusiness?.services,
                      staff: businessStaff,
                      todayAppointments: rawQueueItems,
                      nowDate: new Date(nowTick),
                      staffId: pro.id,
                    });
                    const hasSlotsToday = proAvail.availableCount > 0;
                    const isNoMoreHoursToday =
                      !proAvail.isFullyBlockedToday &&
                      !proAvail.isClosedToday &&
                      !hasSlotsToday &&
                      !proAvail.hasRemainingScheduleSlots;
                    const isTrulyFreeNow =
                      isProActive &&
                      hasSlotsToday &&
                      !proAvail.isCurrentlyBlockedNow &&
                      proItems.length === 0;
                    return (
                      <div
                        key={pro.id}
                        style={{
                          borderRadius: '16px',
                          background: !isProActive || proAvail.isFullyBlockedToday ? 'rgba(239,68,68,0.03)' : 'rgba(255,255,255,0.02)',
                          border: !isProActive || proAvail.isFullyBlockedToday
                            ? '1px dashed rgba(239,68,68,0.35)'
                            : isAttendingNow
                            ? '1px solid rgba(245,158,11,0.38)'
                            : isTrulyFreeNow
                            ? '1px solid rgba(16,185,129,0.38)'
                            : '1px solid var(--border)',
                          opacity: isProActive ? 1 : 0.7,
                          padding: '0.8rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.6rem'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                            {pro.imageUrl ? (
                              <img
                                src={pro.imageUrl}
                                alt={pro.name}
                                style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', border: `1.5px solid ${isProActive ? 'var(--primary)' : '#71717a'}`, flexShrink: 0 }}
                              />
                            ) : (
                              <span
                                style={{
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '50%',
                                  background: isProActive ? 'var(--primary)' : '#52525b',
                                  color: '#000',
                                  fontSize: '0.78rem',
                                  fontWeight: 900,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0
                                }}
                              >
                                {pro.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {pro.name}
                                </span>
                                {pro.isTitular && (
                                  <span style={{ fontSize: '0.58rem', fontWeight: 900, padding: '0.08rem 0.38rem', borderRadius: '999px', background: 'rgba(245,158,11,0.16)', color: 'var(--primary)', textTransform: 'uppercase' }}>
                                    ★ Titular
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                {pro.role}
                              </div>
                            </div>
                          </div>

                          <span
                            style={{
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              padding: '0.18rem 0.55rem',
                              borderRadius: '999px',
                              whiteSpace: 'nowrap',
                              background: !isProActive || proAvail.isFullyBlockedToday || proAvail.isClosedToday
                                ? 'rgba(239,68,68,0.14)'
                                : hasSlotsToday
                                ? 'rgba(16,185,129,0.18)'
                                : isNoMoreHoursToday
                                ? 'rgba(255,255,255,0.08)'
                                : 'rgba(245,158,11,0.16)',
                              color: !isProActive || proAvail.isFullyBlockedToday || proAvail.isClosedToday
                                ? '#f87171'
                                : hasSlotsToday
                                ? '#34d399'
                                : isNoMoreHoursToday
                                ? 'var(--text-muted)'
                                : 'var(--primary)'
                            }}
                          >
                            {!isProActive
                              ? '⛔ No disponible'
                              : proAvail.isFullyBlockedToday
                              ? '📅 Día libre hoy'
                              : proAvail.isClosedToday
                              ? 'Cerrado hoy'
                              : hasSlotsToday
                              ? `● ${proAvail.availableCount} disp. hoy`
                              : isNoMoreHoursToday
                              ? proAvail.isCurrentlyBlockedNow
                                ? '🔒 Sin horario hoy'
                                : '🕒 Horario finalizado'
                              : isAttendingNow
                              ? 'Sin cupos hoy'
                              : 'Lleno hoy'}
                          </span>
                        </div>

                        {proItems.length === 0 ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', padding: '0.25rem 0.2rem' }}>
                            <span
                              style={{
                                fontSize: '0.75rem',
                                color:
                                  !isProActive || proAvail.isFullyBlockedToday
                                    ? '#f87171'
                                    : isTrulyFreeNow
                                    ? '#34d399'
                                    : hasSlotsToday
                                    ? '#fbbf24'
                                    : 'var(--text-muted)',
                                fontWeight: 700,
                              }}
                            >
                              {!isProActive
                                ? 'No disponible en este momento.'
                                : proAvail.isFullyBlockedToday
                                ? `Hoy tiene el día libre${proAvail.blockedReason ? ` (${proAvail.blockedReason})` : ''}. Puedes agendar para otro día.`
                                : proAvail.isClosedToday
                                ? 'Cerrado hoy. Puedes agendar para otro día.'
                                : isNoMoreHoursToday
                                ? proAvail.isCurrentlyBlockedNow
                                  ? `No labora el resto de hoy${proAvail.blockedReason ? ` (${proAvail.blockedReason})` : ''}. Puedes agendar para otro día.`
                                  : 'Su horario de hoy ya finalizó. Puedes agendar para otro día.'
                                : !hasSlotsToday
                                ? 'Sin espacios disponibles para hoy. Puedes agendar para otro día.'
                                : proAvail.isCurrentlyBlockedNow
                                ? `Disponible más tarde hoy${proAvail.nextAvailableTime ? ` (desde ${formatTimeDisplay(proAvail.nextAvailableTime, business?.timeFormat || '12h')})` : ''}.`
                                : 'Disponible y libre ahora — sin clientes en espera.'}
                            </span>
                            {isProActive && business.bookingMode !== 'manual' && (
                              <button
                                type="button"
                                onClick={() => setShowBooking(true)}
                                style={{
                                  padding: '0.32rem 0.7rem',
                                  borderRadius: '999px',
                                  border: hasSlotsToday ? '1px solid rgba(16,185,129,0.45)' : '1px solid var(--border)',
                                  background: hasSlotsToday ? 'rgba(16,185,129,0.14)' : 'rgba(255,255,255,0.05)',
                                  color: hasSlotsToday ? '#34d399' : 'var(--text)',
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {hasSlotsToday ? 'Agendar ahora →' : 'Agendar otro día →'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {proItems.map((item, idx) => (
                              <QueueItem
                                key={item.id || item.pos}
                                item={item}
                                isGlobalPaused={isGlobalPaused}
                                displayPos={idx + 1}
                                showStaffBadge={false}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {unassignedItems.length > 0 && (
                    <div
                      style={{
                        borderRadius: '16px',
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px dashed var(--border)',
                        padding: '0.8rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem'
                      }}
                    >
                      <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                        Por asignar / Primer profesional disponible ({unassignedItems.length})
                      </div>
                      {unassignedItems.map((item, idx) => (
                        <QueueItem
                          key={item.id || item.pos}
                          item={item}
                          isGlobalPaused={isGlobalPaused}
                          displayPos={idx + 1}
                          showStaffBadge={false}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            const visibleQueue =
              selectedQueueStaffId === 'all' || businessStaff.length <= 1
                ? queueItems
                : queueItems.filter((q) => !q.staff_id || q.staff_id === selectedQueueStaffId);

            if (visibleQueue.length === 0) {
              const focusPro =
                selectedQueueStaffId !== 'all'
                  ? businessStaff.find((p) => p.id === selectedQueueStaffId)
                  : businessStaff.length === 1
                  ? businessStaff[0]
                  : null;
              const isFocusActive = focusPro ? focusPro.isActive !== false : true;
              const focusHasSlotsToday = todayAvailability.availableCount > 0;
              const focusNoMoreHours =
                !todayAvailability.isFullyBlockedToday &&
                !todayAvailability.isClosedToday &&
                !focusHasSlotsToday &&
                !todayAvailability.hasRemainingScheduleSlots;
              const focusIsTrulyFreeNow =
                isFocusActive &&
                focusHasSlotsToday &&
                !todayAvailability.isCurrentlyBlockedNow;
              const isFocusRed = !isFocusActive || todayAvailability.isFullyBlockedToday || todayAvailability.isClosedToday;
              return (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '1.5rem 1.25rem',
                    borderRadius: '16px',
                    border: focusIsTrulyFreeNow
                      ? '1px solid rgba(16,185,129,0.3)'
                      : isFocusRed
                      ? '1px dashed rgba(239,68,68,0.35)'
                      : '1px solid var(--border)',
                    background: focusIsTrulyFreeNow
                      ? 'rgba(16,185,129,0.06)'
                      : isFocusRed
                      ? 'rgba(239,68,68,0.04)'
                      : 'rgba(255,255,255,0.02)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.55rem'
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 900,
                      padding: '0.22rem 0.7rem',
                      borderRadius: '999px',
                      background: isFocusRed
                        ? 'rgba(239,68,68,0.16)'
                        : focusIsTrulyFreeNow
                        ? 'rgba(16,185,129,0.18)'
                        : 'rgba(245,158,11,0.16)',
                      color: isFocusRed
                        ? '#f87171'
                        : focusIsTrulyFreeNow
                        ? '#34d399'
                        : '#fbbf24',
                    }}
                  >
                    {!isFocusActive
                      ? '⛔ No disponible'
                      : todayAvailability.isFullyBlockedToday
                      ? '📅 Día libre hoy'
                      : todayAvailability.isClosedToday
                      ? 'Cerrado hoy'
                      : focusNoMoreHours
                      ? todayAvailability.isCurrentlyBlockedNow
                        ? '🔒 Sin horario hoy'
                        : '🕒 Horario finalizado'
                      : !focusHasSlotsToday
                      ? 'Sin cupos hoy'
                      : todayAvailability.isCurrentlyBlockedNow
                      ? '🔒 Disponible más tarde'
                      : '● Libre ahora'}
                  </span>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text)', fontWeight: 700 }}>
                    {!isFocusActive
                      ? `${focusPro ? focusPro.name : 'Este profesional'} no está disponible en este momento.`
                      : todayAvailability.isFullyBlockedToday
                      ? `${focusPro ? `${focusPro.name} tiene` : 'Hoy tienen'} el día libre${todayAvailability.blockedReason ? ` (${todayAvailability.blockedReason})` : ''}.`
                      : todayAvailability.isClosedToday
                      ? 'El horario está cerrado por hoy. Puedes agendar para otro día.'
                      : focusNoMoreHours
                      ? todayAvailability.isCurrentlyBlockedNow
                        ? `${focusPro ? `${focusPro.name} no labora` : 'No hay atención'} el resto de hoy${todayAvailability.blockedReason ? ` (${todayAvailability.blockedReason})` : ''}.`
                        : `${focusPro ? `El horario de hoy de ${focusPro.name}` : 'El horario de hoy'} ya finalizó.`
                      : !focusHasSlotsToday
                      ? 'No quedan cupos disponibles para hoy.'
                      : todayAvailability.isCurrentlyBlockedNow
                      ? `Disponible más tarde hoy${todayAvailability.nextAvailableTime ? ` (desde ${formatTimeDisplay(todayAvailability.nextAvailableTime, business?.timeFormat || '12h')})` : ''}.`
                      : focusPro
                      ? `${focusPro.name} está libre y disponible en este momento.`
                      : 'Sin fila de espera — disponible ahora.'}
                  </div>
                  {isFocusActive && business.bookingMode !== 'manual' && (
                    <button
                      type="button"
                      onClick={() => setShowBooking(true)}
                      className={focusHasSlotsToday ? 'btn btn-primary' : 'btn btn-outline'}
                      style={{ marginTop: '0.25rem', padding: '0.5rem 1.1rem', fontSize: '0.8rem', fontWeight: 800 }}
                    >
                      {focusHasSlotsToday ? 'Agendar ahora' : 'Agendar otro día →'}
                    </button>
                  )}
                </div>
              );
            }
            return visibleQueue.map((item, idx) => (
              <QueueItem
                key={item.id || item.pos}
                item={item}
                isGlobalPaused={isGlobalPaused}
                displayPos={idx + 1}
                showStaffBadge={false}
              />
            ));
          })()}
        </div>
      </section>

      {/* Mis Citas Agendadas (Múltiples / Replicadas / Futuras) */}
      {futureAppointments.length > 0 && (
        <section className="card" style={{ padding: isSmallScreen ? '1rem' : '1.5rem', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.125rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
              <Calendar size={20} color="var(--primary)" /> Mis Citas ({futureAppointments.length})
            </h3>
            {business.bookingMode !== 'manual' && business.allowMultiBooking && (
              <button
                onClick={() => setShowBooking(true)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', background: 'var(--primary)', border: 'none', borderRadius: 'var(--radius-md)', padding: '0.4rem 0.8rem', fontWeight: 800, fontSize: '0.78rem', color: '#000', cursor: 'pointer' }}
              >
                <Plus size={14} /> Agendar otra
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {futureAppointments.map(apt => {
              const aptDate = new Date(apt.date_time);
              const now = new Date();
              const diffMs = aptDate.getTime() - now.getTime();
              const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
              const diffHrs = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
              const isToday = getLocalDateStr(aptDate) === getLocalDateStr();
              const isPast = diffMs < 0;
              const raw24 = aptDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
              const timeStr = formatTimeDisplay(raw24, business?.timeFormat || '12h');
              const dateLabel = aptDate.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
              const countdownText = isPast ? 'Pasada' : isToday ? `Hoy a las ${timeStr}` : diffDays === 0 ? `En ${diffHrs}h` : diffDays === 1 ? 'Mañana' : `En ${diffDays} días`;
              const countdownColor = isPast ? '#6b7280' : isToday ? 'var(--success)' : diffDays <= 3 ? 'var(--primary)' : 'var(--text)';
              return (
                <div key={apt.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', background: isToday ? 'rgba(245,158,11,0.06)' : 'var(--surface-hover)', borderRadius: 'var(--radius-md)', border: `1px solid ${isToday ? 'var(--primary)' : 'var(--border)'}` }}>
                  <div style={{ width: '44px', height: '44px', borderRadius: 'var(--radius-md)', background: isToday ? 'var(--primary)' : 'var(--surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '0.6rem', fontWeight: 800, color: isToday ? '#000' : 'var(--text-muted)', textTransform: 'uppercase' }}>{aptDate.toLocaleDateString('es-ES', { month: 'short' })}</span>
                    <span style={{ fontSize: '1.1rem', fontWeight: 900, color: isToday ? '#000' : 'var(--text)', lineHeight: 1 }}>{aptDate.getDate()}</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 800, color: 'var(--text)' }}>{apt.serviceName}</p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{dateLabel} · {timeStr}</p>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 900, color: countdownColor, background: isToday ? 'rgba(245,158,11,0.12)' : 'transparent', padding: isToday ? '0.2rem 0.5rem' : '0', borderRadius: '6px' }}>{countdownText}</span>
                    {!isPast && (
                      <button
                        onClick={async () => {
                          if (!confirm('¿Cancelar esta cita?')) return;
                          await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', apt.id);
                          setFutureAppointments(prev => prev.filter(a => a.id !== apt.id));
                        }}
                        style={{ display: 'block', marginTop: '0.2rem', background: 'transparent', border: 'none', color: '#ef4444', fontSize: '0.65rem', cursor: 'pointer', fontWeight: 700 }}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Services List Tagged */}
      <div className="card" style={{ padding: '1.25rem' }}>
        <h3 style={{ fontSize: '0.8rem', fontWeight: 800, marginBottom: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>Servicios del Professional</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '1rem' }}>
          {business?.services.map(s => (
            <div key={s.id} style={{ padding: '0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ flexShrink: 0, width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', background: 'rgba(255,255,255,0.03)', borderRadius: '4px' }}>
                {s.icon?.startsWith('http') ? (
                  <img src={s.icon} alt={s.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (() => {
                  const IconMap: Record<string, any> = { 
                    Scissors, Star, Heart, Activity, Coffee, Car, Smartphone, Zap, Smile, Wind, Droplets, Briefcase, ShoppingBag, Sparkles, Cross, Wrench, Shield, Calculator, Building, Book, GraduationCap, PenTool, Home, Hammer, Key, Music, Mic, Ticket, MonitorPlay, Dumbbell, Flame, Timer
                  };
                  const FoundIcon = IconMap[s.icon] || Star;
                  return <FoundIcon size={14} />;
                })()}
              </div>
              <div style={{ flex: 1 }}>
                <div>{s.name}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  <span style={{ color: 'var(--primary)', fontWeight: 800 }}>{formatServicePrice(s.price, s.priceMax)}</span> • {s.duration} min
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reviews Section */}
      <div id="testimonios-section" className="card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>Testimonios de Clientes</h3>
          <button 
            onClick={() => setShowReviewModal(true)}
            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.75rem', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}
          >
            Escribir Reseña
          </button>
        </div>
        
        {approvedReviews.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            {approvedReviews.slice(0, showAllReviews ? undefined : 3).map(r => (
              <div key={r.id} style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span style={{ fontWeight: 800, fontSize: '0.85rem' }}>{r.client_name}</span>
                  <div style={{ display: 'flex', gap: '2px' }}>
                    {[1,2,3,4,5].map(star => <Star key={star} size={10} fill={star <= r.rating ? "var(--primary)" : "none"} color={star <= r.rating ? "var(--primary)" : "var(--text-muted)"} />)}
                  </div>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, fontStyle: 'italic' }}>"{r.comment}"</p>
              </div>
            ))}
            
            {approvedReviews.length > 3 && (
              <button 
                onClick={() => setShowAllReviews(!showAllReviews)}
                style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', padding: '0.5rem 0' }}
              >
                {showAllReviews ? 'Ver menos ↑' : `Ver todas (${approvedReviews.length}) ↓`}
              </button>
            )}
          </div>
        ) : (
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>Aún no hay reseñas aprobadas. ¡Sé el primero en opinar!</p>
        )}
      </div>

      {/* Info & Support */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <a 
          href={business?.mapUrl} 
          target="_blank" 
          rel="noopener noreferrer" 
          className="card" 
          style={{ padding: '1rem', textDecoration: 'none', color: 'inherit', border: '1px solid var(--border)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
            <MapPin size={16} color="var(--primary)" />
            <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--primary)' }}>Ubicación</span>
          </div>
          <p style={{ fontSize: '0.75rem', fontWeight: 600, margin: 0 }}>{business?.address}</p>
        </a>
        <button
          type="button"
          onClick={() => setShowScheduleModal(true)}
          className="card"
          style={{ padding: '1rem', textAlign: 'left', cursor: 'pointer', width: '100%' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginBottom: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Calendar size={16} color="var(--primary)" />
              <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Horario</span>
            </div>
            <span style={{ fontSize: '0.62rem', fontWeight: 800, color: businessHoursInfo.textColor }}>
              {businessHoursInfo.label}
            </span>
          </div>
          <p style={{ fontSize: '0.75rem', fontWeight: 700, margin: 0, color: 'var(--text)' }}>
            {businessHoursInfo.todayHoursOnly}
          </p>
          <span style={{ fontSize: '0.65rem', color: 'var(--primary)', fontWeight: 700, display: 'inline-block', marginTop: '0.25rem' }}>
            Ver horario completo →
          </span>
        </button>
      </div>

      {hasAppointment && (
        <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
          <button 
            className="btn btn-outline" 
            style={{ flex: 1, padding: '1rem', borderColor: '#ef4444', color: '#ef4444' }} 
            onClick={async () => { 
                const myId = localStorage.getItem(`myturn_active_appointment_id_${dbBusiness.id}`);
                if (myId) {
                    await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', myId);
                }
                localStorage.removeItem(`myturn_active_appointment_id_${dbBusiness.id}`); 
                setHasAppointment(false); 
            }}
          >
            Cancelar Turno
          </button>
        </div>
      )}

      {showReviewModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '380px', padding: '2rem' }}>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '0.5rem', textAlign: 'center' }}>Tu Opinión Vale ⭐</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem', textAlign: 'center' }}>
                Cuéntanas cómo fue tu experiencia en {business?.name}.
            </p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                {[1, 2, 3, 4, 5].map(star => (
                   <button 
                    key={star}
                    onClick={() => setReviewData({...reviewData, rating: star})}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem' }}
                   >
                     <Star 
                        size={28} 
                        fill={star <= reviewData.rating ? "var(--primary)" : "none"} 
                        color={star <= reviewData.rating ? "var(--primary)" : "var(--text-muted)"} 
                     />
                   </button>
                ))}
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>TU NOMBRE</label>
                <input 
                  type="text" 
                  value={reviewData.name} 
                  onChange={(e) => setReviewData({ ...reviewData, name: e.target.value })}
                  placeholder="Ej: Carlos Ruiz"
                  style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>COMENTARIO</label>
                <textarea 
                  rows={3}
                  value={reviewData.comment} 
                  onChange={(e) => setReviewData({ ...reviewData, comment: e.target.value })}
                  placeholder="¿Qué tal estuvo el servicio?"
                  style={{ width: '100%', padding: '0.8rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', resize: 'none' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <button className="btn btn-outline" onClick={() => setShowReviewModal(false)} style={{ flex: 1 }}>Cancelar</button>
              <button 
                className="btn btn-primary" 
                disabled={!reviewData.name || isSubmittingReview}
                onClick={async () => {
                   if (!dbBusiness) return;
                   setIsSubmittingReview(true);
                   const { error } = await supabase.from('reviews').insert({
                     tenant_id: dbBusiness.id,
                     client_name: reviewData.name,
                     rating: reviewData.rating,
                     comment: reviewData.comment,
                     is_approved: false
                   });
                   setIsSubmittingReview(false);
                   if (!error) {
                     alert('¡Gracias! Tu reseña ha sido enviada y será visible una vez que el administrador la apruebe.');
                     setShowReviewModal(false);
                     setReviewData({ name: '', rating: 5, comment: '' });
                   } else {
                     alert('Error al enviar la reseña. Inténtalo de nuevo.');
                   }
                }}
                style={{ flex: 2, fontWeight: 900 }}
              >
                  {isSubmittingReview ? 'Enviando...' : 'ENVIAR RESEÑA'}
                </button>
              </div>
          </div>
        </div>
      )}

      {/* Bottom Unlink Action */}
      {isLinked && (
        <div style={{ 
          marginTop: '2rem', 
          padding: '2rem 1rem', 
          borderTop: '1px solid var(--border)', 
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1rem'
        }}>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            ¿Ya no frecuentas este negocio?
          </p>
          <button 
            onClick={() => {
              if (window.confirm('¿Estás seguro de que quieres desvincularte de este negocio? Ya no aparecerá en tu panel personal.')) {
                handleUnlink();
              }
            }}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: '#ef4444', 
              fontSize: '0.9rem', 
              fontWeight: 800, 
              textDecoration: 'underline',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            <Link2Off size={16} /> Desvincularme de este negocio
          </button>
        </div>
      )}

      {/* Business Working Hours Modal */}
      {showScheduleModal && business && (
        <div
          onClick={() => setShowScheduleModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.82)',
            backdropFilter: 'blur(8px)',
            zIndex: 2500,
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
              maxWidth: '390px',
              padding: '1.45rem',
              borderRadius: '22px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                <img
                  src={business.logo}
                  alt={business.name}
                  style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--primary)', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0 }}>
                  <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {business.name}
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
                      background: businessHoursInfo.bgColor,
                      color: businessHoursInfo.textColor,
                      border: `1px solid ${businessHoursInfo.borderColor}`
                    }}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: businessHoursInfo.dotColor }} />
                    {businessHoursInfo.label}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: 'var(--text)', width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Clock size={12} color="var(--primary)" /> Horarios de trabajo
              </div>

              {businessHoursInfo.hasSchedule ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginTop: '0.15rem' }}>
                  {businessHoursInfo.weekRows.map((row) => (
                    <div
                      key={row.day}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.5rem 0.72rem',
                        borderRadius: '10px',
                        background: row.isToday ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.03)',
                        border: row.isToday ? '1px solid rgba(245,158,11,0.4)' : '1px solid rgba(255,255,255,0.06)'
                      }}
                    >
                      <span style={{ fontSize: '0.82rem', fontWeight: row.isToday ? 900 : 600, color: row.isToday ? '#fbbf24' : 'var(--text)' }}>
                        {row.day} {row.isToday ? '(Hoy)' : ''}
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: row.isOpen ? 'var(--text)' : '#f87171' }}>
                        {row.hoursFormatted}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '0.9rem', borderRadius: '12px', background: 'rgba(255,255,255,0.04)', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                  Este negocio aún no ha configurado sus días de apertura. Estado actual: <strong style={{ color: businessHoursInfo.textColor }}>{businessHoursInfo.label}</strong>.
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowScheduleModal(false)}
              style={{ width: '100%', padding: '0.7rem', fontWeight: 700 }}
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
