import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { 
  Users, Key, BarChart3, Settings, Plus, Copy, CheckCircle, 
  Shield, Building2, CreditCard, LayoutDashboard, Search, 
  Filter, MoreVertical, ExternalLink, AlertCircle, TrendingUp, 
  Briefcase, Heart, Scissors, Stethoscope, ShieldAlert, Clock,
  CheckCircle2, Loader2, LifeBuoy, Send, MessageSquare,
  Download, Printer, Star, Megaphone, Trash2, Edit,
  Link2, UserPlus, Sparkles, MessageCircle, Upload, QrCode, X
} from 'lucide-react';
import { compressImage, formatBytes } from '../lib/imageCompression';
import { BusinessQrPosterModal } from './BusinessQrPosterModal';
import { DEFAULT_PLATFORM_TESTIMONIALS, type PlatformTestimonial } from '../lib/defaultTestimonials';
import { BUSINESS_NICHE_PRESETS, getPresetById, resolveNichePresetFromTenant } from '../lib/businessPresets';

interface SupportTicket {
  id: string;
  tenant_id: string;
  tenant_name?: string;
  account_type: string;
  category: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  created_at: string;
}

interface PlatformAd {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  image_url?: string;
  target_url?: string;
  type: 'cintillo' | 'banner' | 'popup';
  is_active: boolean;
  priority: number;
}

interface Tenant {
  id: string;
  name: string;
  owner: string;
  industry: string;
  category?: string;
  status: 'active' | 'pending' | 'suspended';
  plan: 'Free' | 'Professional' | 'Multi-Professional' | 'Multi-Negocios';
  appointmentsToday: number;
  revenue: number;
  logo: string;
  expiryDate: string;
  isFeatured?: boolean;
  featuredBadge?: string;
  claimToken?: string;
  ownerPhone?: string;
  slug?: string;
  professionalName?: string;
}

export interface SaasPlan {
  id: string; // Add an ID to help with uniquely identifying the plan
  name: string;
  price: string;
  priceAnnual: string;
  features: string[];
  capabilities: {
    advancedFinance: boolean;
    multipleStaff: boolean;
    whiteLabel: boolean;
    maxAppointments: number | 'Unlimited';
    maxStaff: number | 'Unlimited';
  };
}

const GLOBAL_STATS = {
  totalRevenue: 0,
  activeBusinesses: 0,
  totalUsers: 0,
  growthRate: 0
};


export interface InitialServiceItem {
  id: string;
  name: string;
  price: number;
  duration_minutes: number;
}

export const INDUSTRY_SERVICE_PRESETS: Record<string, { name: string; price: number; duration_minutes: number }[]> = {
  'Barbería': [
    { name: 'Corte Clásico', price: 15, duration_minutes: 30 },
    { name: 'Corte y Barba', price: 25, duration_minutes: 45 },
    { name: 'Perfilado de Barba', price: 10, duration_minutes: 20 },
    { name: 'Corte Infantil', price: 12, duration_minutes: 25 },
  ],
  'Salón': [
    { name: 'Corte y Peinado', price: 30, duration_minutes: 45 },
    { name: 'Tinte Completo', price: 50, duration_minutes: 90 },
    { name: 'Manicura Spa', price: 20, duration_minutes: 40 },
    { name: 'Pedicura', price: 25, duration_minutes: 45 },
  ],
  'Salud': [
    { name: 'Consulta General', price: 40, duration_minutes: 30 },
    { name: 'Masaje Terapéutico', price: 50, duration_minutes: 60 },
    { name: 'Limpieza Facial', price: 35, duration_minutes: 45 },
  ],
  'Taller': [
    { name: 'Cambio de Aceite y Filtro', price: 45, duration_minutes: 40 },
    { name: 'Revisión General / Frenos', price: 60, duration_minutes: 60 },
    { name: 'Alineación y Balanceo', price: 35, duration_minutes: 45 },
  ],
  'Otro': [
    { name: 'Servicio Estándar', price: 25, duration_minutes: 30 },
    { name: 'Servicio Premium', price: 50, duration_minutes: 60 },
  ]
};

// No initial mock data anymore
const initialTenants: Tenant[] = [];

const initialSaasPlans: SaasPlan[] = [
  { id: 'Free', name: 'Prueba Gratis', price: 'RD$0', priceAnnual: 'RD$0', features: ['30 días gratis', 'Citas ilimitadas', 'Cola en vivo + QR', 'Caja, tienda y reportes'], capabilities: { advancedFinance: true, multipleStaff: false, whiteLabel: false, maxAppointments: 'Unlimited', maxStaff: 1 } },
  { id: 'Professional', name: 'Plan Profesional', price: 'RD$500', priceAnnual: 'RD$5,500', features: ['1 profesional • Citas ilimitadas', 'Inventario y Finanzas', 'Cartel QR imprimible', 'Reportes y CRM'], capabilities: { advancedFinance: true, multipleStaff: false, whiteLabel: false, maxAppointments: 'Unlimited', maxStaff: 1 } },
  { id: 'Multi-Professional', name: 'Plan Multiusuario', price: 'RD$400/prof', priceAnnual: 'RD$4,400/prof', features: ['2+ profesionales', 'Cola propia por profesional', 'Comisiones automáticas', 'Multi-estaciones'], capabilities: { advancedFinance: true, multipleStaff: true, whiteLabel: false, maxAppointments: 'Unlimited', maxStaff: 'Unlimited' } },
  { id: 'Multi-Negocios', name: 'Multi-Sucursales', price: 'A medida', priceAnnual: 'A medida', features: ['Múltiples sucursales', 'Panel Centralizado', 'Profesionales ilimitados', 'Soporte dedicado'], capabilities: { advancedFinance: true, multipleStaff: true, whiteLabel: true, maxAppointments: 'Unlimited', maxStaff: 'Unlimited' } },
];

interface SuperAdminDashboardProps {
  onSwitchToBarber?: (tenantId?: string) => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({ onSwitchToBarber }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'businesses' | 'plans' | 'tickets' | 'ads' | 'testimonials' | 'settings'>('overview');
  const [businessListFilter, setBusinessListFilter] = useState<'paid' | 'free' | 'invites' | 'all'>('paid');
  const [searchTerm, setSearchTerm] = useState('');

  const handleEnterTenant = (t: Tenant) => {
    localStorage.setItem('myturn_superadmin_selected_tenant', t.id);
    if (t.slug) localStorage.setItem('myturn_active_business_slug', t.slug);
    if (onSwitchToBarber) {
      onSwitchToBarber(t.id);
    }
  };
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [lastInviteCode, setLastInviteCode] = useState<string | null>(null);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [userTenantId, setUserTenantId] = useState<string | null>(null);

  // Platform Ads & Sponsorships state
  const [platformAds, setPlatformAds] = useState<PlatformAd[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [showNewAdModal, setShowNewAdModal] = useState(false);
  const [editingAd, setEditingAd] = useState<PlatformAd | null>(null);
  const [newAd, setNewAd] = useState({
    title: '',
    subtitle: '',
    badge: 'PROMO',
    target_url: '',
    image_url: '',
    type: 'cintillo' as 'cintillo' | 'banner' | 'popup',
    priority: 10
  });

  // Platform Testimonials (Opiniones en Home) state
  const [platformTestimonials, setPlatformTestimonials] = useState<PlatformTestimonial[]>([]);
  const [testimonialsLoading, setTestimonialsLoading] = useState(false);
  const [testimonialsTableMissing, setTestimonialsTableMissing] = useState(false);
  const [showTestimonialsPublic, setShowTestimonialsPublic] = useState<boolean>(() => {
    return typeof window !== 'undefined' && localStorage.getItem('myturn_show_testimonials') === 'true';
  });
  const [togglingTestimonialsVisibility, setTogglingTestimonialsVisibility] = useState(false);
  const [showTestimonialModal, setShowTestimonialModal] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<PlatformTestimonial | null>(null);
  const [isUploadingTestimonialPhoto, setIsUploadingTestimonialPhoto] = useState(false);
  const [savingTestimonial, setSavingTestimonial] = useState(false);
  const [testimonialForm, setTestimonialForm] = useState({
    title: '',
    comment: '',
    author_name: '',
    author_location: 'Santo Domingo, Rep. Dom.',
    author_photo_url: '',
    rating: 5,
    sort_order: 1
  });

  const handleOpenNewTestimonial = () => {
    setEditingTestimonial(null);
    setTestimonialForm({
      title: '',
      comment: '',
      author_name: '',
      author_location: 'Santo Domingo, Rep. Dom.',
      author_photo_url: '',
      rating: 5,
      sort_order: platformTestimonials.length + 1
    });
    setShowTestimonialModal(true);
  };

  const handleOpenEditTestimonial = (item: PlatformTestimonial) => {
    setEditingTestimonial(item);
    setTestimonialForm({
      title: item.title,
      comment: item.comment,
      author_name: item.author_name,
      author_location: item.author_location || 'Santo Domingo, Rep. Dom.',
      author_photo_url: item.author_photo_url || '',
      rating: Number(item.rating) || 5,
      sort_order: Number(item.sort_order) || 1
    });
    setShowTestimonialModal(true);
  };

  const handleOpenEditAd = (ad: PlatformAd) => {
    setEditingAd(ad);
    setNewAd({
      title: ad.title,
      subtitle: ad.subtitle || '',
      badge: ad.badge || 'PROMO',
      target_url: ad.target_url || '',
      image_url: ad.image_url || '',
      type: ad.type,
      priority: ad.priority
    });
    setShowNewAdModal(true);
  };

  // Proposal & Claim state
  const [showCreateTenantModal, setShowCreateTenantModal] = useState(false);
  const [claimModalTenant, setClaimModalTenant] = useState<Tenant | null>(null);
  const [qrPosterTenant, setQrPosterTenant] = useState<Tenant | null>(null);
  const [copiedClaimLink, setCopiedClaimLink] = useState(false);
  const [creatingTenant, setCreatingTenant] = useState(false);
  const [newProposalTenant, setNewProposalTenant] = useState<{
    name: string;
    slug: string;
    industry: string;
    plan_id: 'Free' | 'Professional' | 'Multi-Professional' | 'Multi-Negocios';
    professionalName: string;
    ownerEmail: string;
    ownerPhone: string;
    logoUrl: string;
    slogan: string;
    services: InitialServiceItem[];
  }>({
    name: '',
    slug: '',
    industry: BUSINESS_NICHE_PRESETS[0].id,
    plan_id: 'Professional',
    professionalName: '',
    ownerEmail: '',
    ownerPhone: '',
    logoUrl: 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=200&h=200&fit=crop',
    slogan: 'Tu mejor experiencia en cada turno',
    services: BUSINESS_NICHE_PRESETS[0].services.map((s, idx) => ({
      id: `svc_${idx + 1}`,
      name: s.name,
      price: s.price,
      duration_minutes: s.duration
    }))
  });

  const handleAddProposalService = () => {
    setNewProposalTenant(prev => ({
      ...prev,
      services: [
        ...prev.services,
        {
          id: `svc_${Date.now()}`,
          name: '',
          price: 15,
          duration_minutes: 30
        }
      ]
    }));
  };

  const handleRemoveProposalService = (id: string) => {
    setNewProposalTenant(prev => ({
      ...prev,
      services: prev.services.filter(s => s.id !== id)
    }));
  };

  const handleUpdateProposalService = (id: string, field: keyof InitialServiceItem, value: any) => {
    setNewProposalTenant(prev => ({
      ...prev,
      services: prev.services.map(s => s.id === id ? { ...s, [field]: value } : s)
    }));
  };

  const handleSelectIndustryAndPresets = (nicheId: string) => {
    const preset = getPresetById(nicheId);
    setNewProposalTenant(prev => ({
      ...prev,
      industry: preset.id,
      services: preset.services.map((s, idx) => ({
        id: `svc_${Date.now()}_${idx}`,
        name: s.name,
        price: s.price,
        duration_minutes: s.duration
      }))
    }));
  };

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [uploadCompressionStats, setUploadCompressionStats] = useState<{
    originalSize: string;
    compressedSize: string;
    savingsPercent: number;
  } | null>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingLogo(true);
      setUploadCompressionStats(null);

      // Client-side high performance compression to WebP (max 400x400)
      const compressed = await compressImage(file, {
        maxWidth: 400,
        maxHeight: 400,
        quality: 0.82,
        mimeType: 'image/webp'
      });

      setUploadCompressionStats({
        originalSize: formatBytes(compressed.originalSize),
        compressedSize: formatBytes(compressed.compressedSize),
        savingsPercent: compressed.savingsPercent
      });

      // Upload directly to Supabase storage
      const fileName = `tenant_logo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.webp`;
      const { data, error: uploadErr } = await supabase.storage
        .from('logos')
        .upload(fileName, compressed.file, {
          contentType: 'image/webp',
          upsert: true
        });

      if (uploadErr) {
        console.warn('Storage upload notice:', uploadErr);
        // Fallback: use previewUrl or throw
        throw uploadErr;
      }

      const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(fileName);
      setNewProposalTenant(prev => ({ ...prev, logoUrl: publicUrl }));
    } catch (err: any) {
      console.error('Error al subir logo:', err);
      alert('Error al subir el logo: ' + (err.message || 'Verifica la conexión'));
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleCreateProposalTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProposalTenant.name) return;
    setCreatingTenant(true);
    try {
      const baseSlug = (newProposalTenant.slug || newProposalTenant.name)
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const uniqueSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`;
      const token = `claim_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
      const cleanEmail = newProposalTenant.ownerEmail?.toLowerCase().trim() || null;

      const selectedPreset = getPresetById(newProposalTenant.industry);

      // Base tenant payload without relying on unmigrated columns
      const basePayload: any = {
        name: newProposalTenant.name,
        slug: uniqueSlug,
        industry: selectedPreset.label,
        category: selectedPreset.category,
        plan_id: newProposalTenant.plan_id,
        logo_url: newProposalTenant.logoUrl,
        logo: newProposalTenant.logoUrl,
        professional_name: newProposalTenant.professionalName || 'Personal Principal',
        slogan: newProposalTenant.slogan,
        owner_phone: newProposalTenant.ownerPhone || null,
        claim_token: token,
        status: 'active',
        expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      };

      // Attempt 1: try including owner and owner_email (if migration v56 ran)
      let createdTenant: any = null;
      let insertErr: any = null;

      const attempt1 = await supabase.from('tenants').insert({
        ...basePayload,
        owner: cleanEmail || 'Pendiente de vinculación',
        owner_email: cleanEmail
      }).select().single();

      if (attempt1.error) {
        // If owner or owner_email doesn't exist in Supabase schema yet, fallback gracefully
        if (
          attempt1.error.message?.includes("'owner'") || 
          attempt1.error.message?.includes("'owner_email'") ||
          attempt1.error.code === 'PGRST204'
        ) {
          const attempt2 = await supabase.from('tenants').insert(basePayload).select().single();
          createdTenant = attempt2.data;
          insertErr = attempt2.error;
        } else {
          insertErr = attempt1.error;
        }
      } else {
        createdTenant = attempt1.data;
      }

      if (insertErr) throw insertErr;

      if (createdTenant) {
        // If owner email was provided, check if a user with that email already exists to link immediately!
        if (cleanEmail) {
          try {
            const { data: existingUser } = await supabase
              .from('users')
              .select('id, tenant_id')
              .eq('email', cleanEmail)
              .maybeSingle();

            if (existingUser?.id) {
              await supabase.from('users').update({
                tenant_id: createdTenant.id,
                role: 'owner',
                full_name: newProposalTenant.professionalName || createdTenant.name
              }).eq('id', existingUser.id);
            }
          } catch (preLinkErr) {
            console.warn('Pre-link attempt notice:', preLinkErr);
          }
        }

        // Create starter services and staff member so the proposal is ready
        const validServices = newProposalTenant.services.filter(s => s.name && s.name.trim().length > 0);
        const servicesPayload = validServices.length > 0
          ? validServices.map(s => ({
              tenant_id: createdTenant.id,
              name: s.name.trim(),
              price: Number(s.price) || 0,
              duration_minutes: Number(s.duration_minutes) || 30,
              icon: 'Scissors'
            }))
          : [
              {
                tenant_id: createdTenant.id,
                name: 'Servicio Principal',
                price: 15,
                duration_minutes: 30,
                icon: 'Star'
              }
            ];

        await supabase.from('services').insert(servicesPayload);

        await supabase.from('staff_members').insert({
          tenant_id: createdTenant.id,
          name: newProposalTenant.professionalName || 'Profesional Principal',
          role: 'Titular'
        });

        setShowCreateTenantModal(false);
        setNewProposalTenant({
          name: '',
          slug: '',
          industry: BUSINESS_NICHE_PRESETS[0].id,
          plan_id: 'Professional',
          professionalName: '',
          ownerEmail: '',
          ownerPhone: '',
          logoUrl: 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=200&h=200&fit=crop',
          slogan: 'Tu mejor experiencia en cada turno',
          services: BUSINESS_NICHE_PRESETS[0].services.map((s, idx) => ({
            id: `svc_${idx + 1}`,
            name: s.name,
            price: s.price,
            duration_minutes: s.duration
          }))
        });
        setUploadCompressionStats(null);

        await fetchTenants();

        // Immediately open claim modal with the newly generated link
        setClaimModalTenant({
          id: createdTenant.id,
          name: createdTenant.name,
          owner: cleanEmail || createdTenant.owner || createdTenant.professional_name || 'Pendiente de vinculación',
          industry: createdTenant.industry,
          status: 'active',
          plan: createdTenant.plan_id,
          appointmentsToday: 0,
          revenue: 0,
          logo: createdTenant.logo_url || createdTenant.logo,
          expiryDate: createdTenant.expiry_date,
          claimToken: token,
          slug: createdTenant.slug,
          ownerPhone: newProposalTenant.ownerPhone,
          professionalName: newProposalTenant.professionalName
        });
      }
    } catch (err: any) {
      console.error('Error creating proposal tenant:', err);
      alert('Error creando negocio: ' + (err.message || ''));
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleRegenerateClaimToken = async (tenantId: string) => {
    const newToken = `claim_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
    const { error } = await supabase.from('tenants').update({ claim_token: newToken }).eq('id', tenantId);
    if (!error) {
      setClaimModalTenant(prev => prev ? { ...prev, claimToken: newToken } : null);
      setTenants(prev => prev.map(t => t.id === tenantId ? { ...t, claimToken: newToken } : t));
    }
  };

  const fetchPlatformAds = async () => {
    setAdsLoading(true);
    try {
      const { data, error } = await supabase.from('platform_ads').select('*').order('priority', { ascending: false });
      if (data && !error) setPlatformAds(data);
    } catch (e) {
      console.warn("Could not fetch platform ads:", e);
    } finally {
      setAdsLoading(false);
    }
  };

  const handleToggleAdStatus = async (id: string, currentActive: boolean) => {
    const { error } = await supabase.from('platform_ads').update({ is_active: !currentActive }).eq('id', id);
    if (!error) {
      setPlatformAds(prev => prev.map(ad => ad.id === id ? { ...ad, is_active: !currentActive } : ad));
    }
  };

  const handleDeleteAd = async (id: string) => {
    if (!confirm("¿Seguro que deseas eliminar este anuncio?")) return;
    const { error } = await supabase.from('platform_ads').delete().eq('id', id);
    if (!error) {
      setPlatformAds(prev => prev.filter(ad => ad.id !== id));
    }
  };

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAd.title) return;
    try {
      if (editingAd) {
        const { data, error } = await supabase.from('platform_ads').update({
          title: newAd.title,
          subtitle: newAd.subtitle || null,
          badge: newAd.badge || 'PROMO',
          target_url: newAd.target_url || '/',
          image_url: newAd.image_url || null,
          type: newAd.type,
          priority: Number(newAd.priority) || 10
        }).eq('id', editingAd.id).select().single();

        if (error) throw error;
        if (data) {
          setPlatformAds(prev => prev.map(a => a.id === editingAd.id ? data : a));
        }
      } else {
        const { data, error } = await supabase.from('platform_ads').insert({
          title: newAd.title,
          subtitle: newAd.subtitle || null,
          badge: newAd.badge || 'PROMO',
          target_url: newAd.target_url || '/',
          image_url: newAd.image_url || null,
          type: newAd.type,
          priority: Number(newAd.priority) || 10,
          is_active: true
        }).select().single();

        if (error) throw error;
        if (data) {
          setPlatformAds([data, ...platformAds]);
        }
      }

      setShowNewAdModal(false);
      setEditingAd(null);
      setNewAd({ title: '', subtitle: '', badge: 'PROMO', target_url: '', image_url: '', type: 'cintillo', priority: 10 });
    } catch (err: any) {
      alert("Error al guardar anuncio: " + (err?.message || 'Verifica la tabla platform_ads'));
    }
  };

  const fetchPlatformTestimonials = async () => {
    setTestimonialsLoading(true);
    try {
      const [{ data, error }, { data: settingRow, error: settingErr }] = await Promise.all([
        supabase
          .from('platform_testimonials')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false }),
        supabase
          .from('platform_settings')
          .select('value')
          .eq('key', 'show_testimonials')
          .maybeSingle()
      ]);

      if (!settingErr && settingRow?.value && typeof (settingRow.value as any).enabled === 'boolean') {
        const enabled = Boolean((settingRow.value as any).enabled);
        setShowTestimonialsPublic(enabled);
        localStorage.setItem('myturn_show_testimonials', String(enabled));
      }

      if (error) {
        if (error.code === '42P01' || error.message?.toLowerCase().includes('platform_testimonials')) {
          setTestimonialsTableMissing(true);
        }
        return;
      }
      setTestimonialsTableMissing(false);
      setPlatformTestimonials((data || []) as PlatformTestimonial[]);
    } catch (e) {
      console.warn('Could not fetch platform testimonials:', e);
    } finally {
      setTestimonialsLoading(false);
    }
  };

  const handleToggleTestimonialsPublic = async () => {
    const nextEnabled = !showTestimonialsPublic;
    setTogglingTestimonialsVisibility(true);
    try {
      const { error } = await supabase
        .from('platform_settings')
        .upsert(
          {
            key: 'show_testimonials',
            value: { enabled: nextEnabled },
            updated_at: new Date().toISOString()
          },
          { onConflict: 'key' }
        );
      if (error) {
        if (error.code === '42P01' || error.message?.toLowerCase().includes('platform_settings')) {
          setTestimonialsTableMissing(true);
          // Still update local preview state
          setShowTestimonialsPublic(nextEnabled);
          localStorage.setItem('myturn_show_testimonials', String(nextEnabled));
          alert('Se cambió en tu vista local. Ejecuta la migración v67 en Supabase para que aplique a todos los usuarios.');
          return;
        }
        throw error;
      }
      setShowTestimonialsPublic(nextEnabled);
      localStorage.setItem('myturn_show_testimonials', String(nextEnabled));
    } catch (err: any) {
      alert('No se pudo actualizar la visibilidad: ' + (err?.message || ''));
    } finally {
      setTogglingTestimonialsVisibility(false);
    }
  };

  const handleUploadTestimonialPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingTestimonialPhoto(true);
    try {
      const compressed = await compressImage(file, {
        maxWidth: 280,
        maxHeight: 280,
        quality: 0.84,
        mimeType: 'image/webp'
      });
      const fileName = `testimonial_avatar_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.webp`;
      const { error: uploadErr } = await supabase.storage
        .from('logos')
        .upload(fileName, compressed.file, {
          contentType: 'image/webp',
          upsert: true
        });
      if (uploadErr) throw uploadErr;
      const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(fileName);
      setTestimonialForm(prev => ({ ...prev, author_photo_url: publicUrl }));
    } catch (err: any) {
      console.error('Error uploading testimonial photo:', err);
      alert('Error al subir la foto del autor: ' + (err?.message || 'Verifica tu conexión'));
    } finally {
      setIsUploadingTestimonialPhoto(false);
    }
  };

  const handleSubmitTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testimonialForm.title.trim() || !testimonialForm.comment.trim() || !testimonialForm.author_name.trim()) return;
    setSavingTestimonial(true);
    try {
      const payload = {
        title: testimonialForm.title.trim(),
        comment: testimonialForm.comment.trim(),
        author_name: testimonialForm.author_name.trim(),
        author_location: testimonialForm.author_location.trim() || 'Santo Domingo, Rep. Dom.',
        author_photo_url: testimonialForm.author_photo_url.trim() || null,
        rating: Math.min(5, Math.max(1, Number(testimonialForm.rating) || 5)),
        sort_order: Number(testimonialForm.sort_order) || 1
      };

      if (editingTestimonial) {
        const { data, error } = await supabase
          .from('platform_testimonials')
          .update(payload)
          .eq('id', editingTestimonial.id)
          .select()
          .single();
        if (error) throw error;
        if (data) {
          setPlatformTestimonials(prev =>
            prev.map(item => (item.id === editingTestimonial.id ? (data as PlatformTestimonial) : item))
              .sort((a, b) => a.sort_order - b.sort_order)
          );
        }
      } else {
        const { data, error } = await supabase
          .from('platform_testimonials')
          .insert({ ...payload, is_active: true })
          .select()
          .single();
        if (error) throw error;
        if (data) {
          setPlatformTestimonials(prev => [...prev, data as PlatformTestimonial].sort((a, b) => a.sort_order - b.sort_order));
        }
      }

      setTestimonialsTableMissing(false);
      setShowTestimonialModal(false);
      setEditingTestimonial(null);
    } catch (err: any) {
      alert('Error al guardar testimonio: ' + (err?.message || 'Ejecuta la migración v67 en Supabase primero'));
    } finally {
      setSavingTestimonial(false);
    }
  };

  const handleToggleTestimonialStatus = async (id: string, currentActive: boolean) => {
    const { error } = await supabase
      .from('platform_testimonials')
      .update({ is_active: !currentActive })
      .eq('id', id);
    if (!error) {
      setPlatformTestimonials(prev =>
        prev.map(item => (item.id === id ? { ...item, is_active: !currentActive } : item))
      );
    }
  };

  const handleDeleteTestimonial = async (id: string) => {
    if (!confirm('¿Seguro que deseas eliminar este comentario?')) return;
    const { error } = await supabase.from('platform_testimonials').delete().eq('id', id);
    if (!error) {
      setPlatformTestimonials(prev => prev.filter(item => item.id !== id));
    }
  };

  const handleSeedDefaultTestimonials = async () => {
    setTestimonialsLoading(true);
    try {
      const rows = DEFAULT_PLATFORM_TESTIMONIALS.map(({ title, comment, author_name, author_location, author_photo_url, rating, sort_order }) => ({
        title,
        comment,
        author_name,
        author_location,
        author_photo_url: author_photo_url || null,
        rating,
        is_active: true,
        sort_order
      }));
      const { data, error } = await supabase.from('platform_testimonials').insert(rows).select();
      if (error) throw error;
      if (data) {
        setTestimonialsTableMissing(false);
        setPlatformTestimonials((data as PlatformTestimonial[]).sort((a, b) => a.sort_order - b.sort_order));
      }
    } catch (err: any) {
      alert('No se pudieron cargar las muestras: ' + (err?.message || 'Verifica la migración v67 en Supabase'));
    } finally {
      setTestimonialsLoading(false);
    }
  };

  const handleToggleFeatured = async (tenantId: string, currentFeatured: boolean) => {
    try {
      const newFeatured = !currentFeatured;
      const { error } = await supabase.from('tenants').update({ is_featured: newFeatured }).eq('id', tenantId);
      if (error) throw error;
      setTenants(prev => prev.map(t => t.id === tenantId ? { ...t, isFeatured: newFeatured } : t));
    } catch (err: any) {
      console.error('Error toggling featured:', err);
      alert('Error al actualizar estado destacado: ' + (err.message || ''));
    }
  };

  const fetchSupportTickets = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('support_tickets')
        .select(`
          *,
          tenants (
            name
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSupportTickets(data.map(t => ({
        ...t,
        tenant_name: t.tenants?.name || 'Desconocido'
      })));
    } catch (err) {
      console.error('Error fetching tickets:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTicketStatus = async (id: string, newStatus: string) => {
    try {
      const { error } = await supabase
        .from('support_tickets')
        .update({ status: newStatus })
        .eq('id', id);
      if (error) throw error;
      fetchSupportTickets();
    } catch (err) {
      alert('Error al actualizar ticket');
    }
  };


  // Fetch real tenants from Supabase
  const fetchTenants = async () => {
    try {
      setLoading(true);
      
      // Fetch current user tenant_id
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: userData } = await supabase.from('users').select('tenant_id').eq('id', user.id).single();
        if (userData?.tenant_id) setUserTenantId(userData.tenant_id);
      }

      const { data: tData, error } = await supabase.from('tenants').select('*').order('created_at', { ascending: false });
      
      if (error) throw error;

      // Load private claim tokens (vaulted out of public tenants table in v66)
      const claimTokenMap = new Map<string, string>();
      try {
        const { data: tokenRows } = await supabase.rpc('superadmin_get_claim_tokens');
        if (Array.isArray(tokenRows)) {
          tokenRows.forEach((r: any) => {
            if (r?.tenant_id && r?.token) claimTokenMap.set(r.tenant_id, r.token);
          });
        }
      } catch {
        // Fallback to t.claim_token if v66 is not yet applied
      }

      if (tData) {
        setTenants(tData.map(t => {
          const resolvedPreset = resolveNichePresetFromTenant(t.category, t.industry);
          return {
            id: t.id || Math.random().toString(),
            name: t.name || 'Sin Nombre',
            owner: t.owner || t.owner_email || 'SaaS Business',
            industry: resolvedPreset.label,
            category: resolvedPreset.category,
            status: (t.status === 'suspended' || t.plan_id === 'Suspended') ? 'suspended' : 'active',
            plan: (t.plan_id as any) || 'Free',
            appointmentsToday: 0,
            revenue: 0,
            logo: t.logo || t.logo_url || 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=100&h=100&fit=crop',
            expiryDate: (t.expiry_date || new Date(new Date().getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()).split('T')[0],
            isFeatured: Boolean(t.is_featured),
            featuredBadge: t.featured_badge || 'DESTACADO',
            claimToken: claimTokenMap.get(t.id) || t.claim_token,
            ownerPhone: t.owner_phone,
            slug: t.slug,
            professionalName: t.professional_name
          };
        }));
      }
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTenants();
    fetchSupportTickets();
    fetchPlatformAds();
    fetchPlatformTestimonials();
  }, []);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [selectedTenantForPayment, setSelectedTenantForPayment] = useState<Tenant | null>(null);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [deletingTenant, setDeletingTenant] = useState<Tenant | null>(null);
  const [isDeletingTenant, setIsDeletingTenant] = useState(false);
  
  // New state for SaaS Plans with LocalStorage Persistence
  const [saasPlans, setSaasPlans] = useState<SaasPlan[]>(initialSaasPlans);
  const [editingPlan, setEditingPlan] = useState<SaasPlan | null>(null);
  const [manualPaymentData, setManualPaymentData] = useState({
    amount: 500,
    method: 'Transferencia',
    expiryDate: '',
    plan: 'Professional' as 'Free' | 'Professional' | 'Multi-Professional' | 'Multi-Negocios',
    status: 'active' as 'active' | 'pending' | 'suspended',
  });
  // New state for password update in Advanced Settings
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isUploadingEditLogo, setIsUploadingEditLogo] = useState(false);
  const [editLogoCompressionStats, setEditLogoCompressionStats] = useState<{
    originalSize: string;
    compressedSize: string;
    savingsPercent: number;
  } | null>(null);

  const handleEditLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingTenant) return;

    try {
      setIsUploadingEditLogo(true);
      setEditLogoCompressionStats(null);

      // Client-side high performance compression to WebP (max 400x400)
      const compressed = await compressImage(file, {
        maxWidth: 400,
        maxHeight: 400,
        quality: 0.82,
        mimeType: 'image/webp'
      });

      setEditLogoCompressionStats({
        originalSize: formatBytes(compressed.originalSize),
        compressedSize: formatBytes(compressed.compressedSize),
        savingsPercent: compressed.savingsPercent
      });

      // Upload directly to Supabase storage
      const fileName = `tenant_logo_${editingTenant.id || 'edit'}_${Date.now()}.webp`;
      const { data, error: uploadErr } = await supabase.storage
        .from('logos')
        .upload(fileName, compressed.file, {
          contentType: 'image/webp',
          upsert: true
        });

      if (uploadErr) throw uploadErr;

      const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(fileName);
      setEditingTenant({ ...editingTenant, logo: publicUrl });
    } catch (err: any) {
      console.error('Error al subir logo de negocio:', err);
      alert('Error al subir el logo: ' + (err.message || 'Verifica la conexión'));
    } finally {
      setIsUploadingEditLogo(false);
    }
  };

  const handleOpenPaymentModal = (tenant: Tenant) => {
    setSelectedTenantForPayment(tenant);
    const currentExpiry = new Date(tenant.expiryDate);
    const isValidDate = !isNaN(currentExpiry.getTime());
    const nextExpiry = new Date(isValidDate && currentExpiry > new Date() ? currentExpiry : new Date());
    nextExpiry.setDate(nextExpiry.getDate() + 30);
    
    // If upgrading from Free, pre-select Professional so converting to Paid is 1 click
    const suggestedPlan = (!tenant.plan || String(tenant.plan).toLowerCase() === 'free')
      ? 'Professional'
      : (tenant.plan as 'Free' | 'Professional' | 'Multi-Professional' | 'Multi-Negocios');

    let price = 0;
    if (suggestedPlan === 'Professional') price = 500;
    else if (suggestedPlan === 'Multi-Professional') price = 400;
    else if (suggestedPlan === 'Multi-Negocios') price = 1500;

    setManualPaymentData({
      amount: price,
      method: 'Transferencia',
      expiryDate: nextExpiry.toISOString().split('T')[0],
      plan: suggestedPlan,
      status: tenant.status === 'suspended' ? 'active' : tenant.status
    });
  };

  const handleSaveManualPayment = async () => {
    if (!selectedTenantForPayment) return;
    
    try {
      const { error } = await supabase.from('tenants').update({
        expiry_date: manualPaymentData.expiryDate,
        plan_id: manualPaymentData.plan,
        status: (manualPaymentData.status === 'suspended' ? 'suspended' : 'active')
      }).eq('id', selectedTenantForPayment.id);

      if (error) throw error;

      await fetchTenants(); // Re-fetch to sync
      setSelectedTenantForPayment(null);
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);
    } catch (err: any) {
      console.error('Payment save error:', err);
      alert('Error al guardar pago: ' + err.message);
    }
  };


  const handleDeleteTenant = async () => {
    if (!deletingTenant || isDeletingTenant) return;
    const targetId = deletingTenant.id;
    setIsDeletingTenant(true);

    try {
      // 1. Prefer the SECURITY DEFINER RPC (detaches users safely + bypasses missing DELETE RLS)
      const { error: rpcError } = await supabase.rpc('superadmin_delete_tenant', {
        p_tenant_id: targetId
      });

      if (rpcError) {
        const rpcMissing =
          rpcError.code === '42883' ||
          rpcError.code === 'PGRST202' ||
          rpcError.message?.toLowerCase().includes('could not find the function') ||
          rpcError.message?.toLowerCase().includes('does not exist');

        if (!rpcMissing) {
          throw rpcError;
        }

        // 2. Fallback if migration v65 hasn't been executed yet
        try {
          await supabase.from('users').update({ tenant_id: null }).eq('tenant_id', targetId);
        } catch (detachErr) {
          console.warn('Could not detach users before delete:', detachErr);
        }

        const { data: deletedRows, error: delError } = await supabase
          .from('tenants')
          .delete()
          .eq('id', targetId)
          .select('id');

        if (delError) throw delError;

        if (!deletedRows || deletedRows.length === 0) {
          throw new Error(
            'Supabase bloqueó el borrado por permisos RLS (0 filas eliminadas). Ejecuta el archivo supabase_migration_v65.sql en el SQL Editor de Supabase y vuelve a intentarlo.'
          );
        }
      }

      if (localStorage.getItem('myturn_superadmin_selected_tenant') === targetId) {
        localStorage.removeItem('myturn_superadmin_selected_tenant');
      }

      setTenants(prev => prev.filter(t => t.id !== targetId));
      setDeletingTenant(null);
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);
      await fetchTenants();
    } catch (err: any) {
      console.error('Delete error:', err);
      alert('Error al borrar: ' + (err?.message || 'Verifica los permisos en Supabase.'));
    } finally {
      setIsDeletingTenant(false);
    }
  };

  const handleUpdateTenant = async (updatedTenant: Tenant) => {
    try {
      const resolvedPreset = resolveNichePresetFromTenant(updatedTenant.category, updatedTenant.industry);
      const basePayload: any = {
        name: updatedTenant.name,
        professional_name: updatedTenant.owner,
        industry: resolvedPreset.label,
        category: resolvedPreset.category,
        logo_url: updatedTenant.logo,
        logo: updatedTenant.logo
      };

      // Try with owner field, fallback without if column is missing
      let { error } = await supabase.from('tenants').update({
        ...basePayload,
        owner: updatedTenant.owner
      }).eq('id', updatedTenant.id);

      if (error && (error.message.includes("'owner'") || error.code === 'PGRST204')) {
        const retry = await supabase.from('tenants').update(basePayload).eq('id', updatedTenant.id);
        error = retry.error;
      }

      if (error) throw error;

      await fetchTenants();
      setEditingTenant(null);
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);
    } catch (err: any) {
      console.error('Update error:', err);
      alert('Error al actualizar: ' + err.message);
    }
  };

  const handleUpdatePlan = (updatedPlan: SaasPlan) => {
    const newPlans = saasPlans.map(p => p.id === updatedPlan.id ? updatedPlan : p);
    setSaasPlans(newPlans);
    localStorage.setItem('myturn_saas_plans', JSON.stringify(newPlans));
    setEditingPlan(null);
    setShowSuccessToast(true);
    setTimeout(() => setShowSuccessToast(false), 3000);
  };

  const isInvitationTenant = (t: Tenant) =>
    Boolean(
      (t.name && t.name.startsWith('Invitación:')) ||
      (t.slug && t.slug.startsWith('invite-'))
    );

  const isFreePlanTenant = (t: Tenant) => {
    if (isInvitationTenant(t)) return false;
    const p = String(t.plan || 'Free').toLowerCase().trim();
    return p === '' || p === 'free' || p === 'gratis' || p === 'trial' || p === 'prueba gratis';
  };

  const isPaidPlanTenant = (t: Tenant) => !isInvitationTenant(t) && !isFreePlanTenant(t);

  const paidTenants = tenants.filter(isPaidPlanTenant);
  const freeTenants = tenants.filter(isFreePlanTenant);
  const inviteTenants = tenants.filter(isInvitationTenant);

  const listScopedTenants =
    businessListFilter === 'paid'
      ? paidTenants
      : businessListFilter === 'free'
      ? freeTenants
      : businessListFilter === 'invites'
      ? inviteTenants
      : tenants;

  const filteredTenants = listScopedTenants.filter(t => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      (t.name || '').toLowerCase().includes(q) ||
      (t.owner || '').toLowerCase().includes(q) ||
      (t.industry || '').toLowerCase().includes(q) ||
      (t.plan || '').toLowerCase().includes(q)
    );
  });

  const handleDownloadCSV = () => {
    const headers = ['Nombre', 'Dueño', 'Plan', 'Expiración', 'Ingresos'];
    const rows = filteredTenants.map(t => [
      `"${t.name}"`,
      `"${t.owner}"`,
      `"${t.plan}"`,
      `"${t.expiryDate}"`,
      t.revenue
    ]);
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const listLabel =
      businessListFilter === 'paid'
        ? 'de_pago'
        : businessListFilter === 'free'
        ? 'plan_gratis'
        : businessListFilter === 'invites'
        ? 'invitaciones'
        : 'todos';
    link.setAttribute("download", `reporte_${listLabel}_myturn_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };


  return (
    <div className="superadmin-layout animate-fade-in">
      {/* Sidebar Navigation */}
      <aside className="superadmin-sidebar no-print">
        <div className="superadmin-brand-row" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0 1rem' }}>
          <div style={{ 
            width: '36px', 
            height: '36px', 
            background: 'var(--primary)', 
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'black',
            flexShrink: 0
          }}>
            <Shield size={20} />
          </div>
          <span style={{ fontWeight: 900, fontSize: '1.1rem', letterSpacing: '-0.5px' }}>SUPERADMIN</span>
        </div>

        <nav className="superadmin-nav">
          {[
            { id: 'overview', label: 'Resumen Global', icon: LayoutDashboard },
            { id: 'businesses', label: 'Gestión Negocios', icon: Building2 },
            { id: 'plans', label: 'Planes SaaS', icon: CreditCard },
            { id: 'ads', label: 'Publicidad & Promos', icon: Megaphone },
            { id: 'testimonials', label: 'Testimonios App', icon: MessageSquare },
            { id: 'tickets', label: 'Soporte Técnico', icon: LifeBuoy },
            { id: 'settings', label: 'Configuración', icon: Settings },
          ].map(item => (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id as any);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.875rem 1rem',
                borderRadius: 'var(--radius-md)',
                background: activeTab === item.id ? 'rgba(245,158,11,0.1)' : 'transparent',
                color: activeTab === item.id ? 'var(--primary)' : 'var(--text-muted)',
                border: 'none',
                cursor: 'pointer',
                textAlign: 'left',
                fontWeight: activeTab === item.id ? 700 : 500,
                transition: 'all 0.2s'
              }}
            >
              <item.icon size={20} />
              {item.label}
            </button>
          ))}

          {onSwitchToBarber && (
            <button
              onClick={() => {
                const targetId = userTenantId || (tenants.length > 0 ? tenants[0].id : null);
                if (targetId) {
                  localStorage.setItem('myturn_superadmin_selected_tenant', targetId);
                  const matchingTenant = tenants.find(t => t.id === targetId);
                  if (matchingTenant?.slug) {
                    localStorage.setItem('myturn_active_business_slug', matchingTenant.slug);
                  }
                }
                onSwitchToBarber(targetId || undefined);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.875rem 1rem',
                marginTop: '1rem',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(59,130,246,0.1)',
                color: '#3b82f6',
                border: '1px solid rgba(59,130,246,0.2)',
                cursor: 'pointer',
                textAlign: 'left',
                fontWeight: 700,
                transition: 'all 0.2s'
              }}
              title="Abrir el panel de gestión de barbería"
            >
              <Scissors size={20} />
              Ir a Panel Negocio
            </button>
          )}
        </nav>

        <div className="superadmin-session-card" style={{ marginTop: 'auto', padding: '1rem', background: 'var(--background)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>SESIÓN SEGURA</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--success)' }} />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Admin Principal</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="superadmin-main">
        {loading && (
          <div style={{ 
            position: 'absolute', 
            top: 0, left: 0, right: 0, bottom: 0, 
            background: 'rgba(9,9,11,0.8)', 
            zIndex: 50, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}>
            <Loader2 className="animate-spin" size={48} color="var(--primary)" />
          </div>
        )}
        
        {activeTab === 'overview' && (
          <div className="animate-fade-in">
            <header style={{ marginBottom: '2.5rem' }}>
              <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>Impacto Global SaaS</h1>
              <p style={{ color: 'var(--text-muted)' }}>Bienvenido, aquí está el rendimiento de Mi Turno hoy.</p>
            </header>

                {/* Stats Grid */}
                <div className="saas-grid-4" style={{ marginBottom: '2rem' }}>
                  {[
                    {
                      label: 'Negocios de Pago',
                      val: paidTenants.length,
                      trend: 'Ver lista de pago →',
                      icon: CreditCard,
                      color: 'var(--primary)',
                      targetFilter: 'paid' as const
                    },
                    {
                      label: 'En Plan Gratis (Prueba)',
                      val: freeTenants.length,
                      trend: 'Ver lista gratis →',
                      icon: Sparkles,
                      color: '#10b981',
                      targetFilter: 'free' as const
                    },
                    {
                      label: 'Invitaciones Pendientes',
                      val: inviteTenants.length,
                      trend: 'Gestionar códigos →',
                      icon: Key,
                      color: '#3b82f6',
                      targetFilter: 'invites' as const
                    },
                    {
                      label: 'Total Negocios Activos',
                      val: paidTenants.length + freeTenants.length,
                      trend: 'Ver todos →',
                      icon: Building2,
                      color: '#8b5cf6',
                      targetFilter: 'all' as const
                    },
                  ].map((stat, i) => (
                <button
                  key={i}
                  type="button"
                  className="card"
                  onClick={() => {
                    setBusinessListFilter(stat.targetFilter);
                    setActiveTab('businesses');
                  }}
                  style={{
                    padding: '1.5rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%' }}>
                    <div style={{ padding: '0.5rem', background: `rgba(255,255,255,0.05)`, borderRadius: '10px', color: stat.color }}>
                      <stat.icon size={24} />
                    </div>
                    <span style={{ fontSize: '0.75rem', color: stat.color, fontWeight: 700 }}>{stat.trend}</span>
                  </div>
                  <div>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', fontWeight: 600, margin: 0 }}>{stat.label}</p>
                    <h3 style={{ fontSize: '1.75rem', fontWeight: 900, margin: 0 }}>{stat.val}</h3>
                  </div>
                </button>
              ))}
            </div>

            <div className="saas-grid-2-1">
              <div className="card" style={{ padding: '1.5rem' }}>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800, marginBottom: '1.5rem' }}>Actividad de Crecimiento (Mock)</h3>
                <div style={{ height: '240px', background: 'var(--background)', borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', padding: '1rem' }}>
                  {[40, 60, 45, 80, 55, 90, 75].map((h, i) => (
                    <div key={i} style={{ width: '40px', height: `${h}%`, background: 'var(--primary)', borderRadius: '6px 6px 0 0', opacity: 0.3 + (i * 0.1) }} />
                  ))}
                </div>
              </div>
              <div className="card" style={{ padding: '1.5rem' }}>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800, marginBottom: '1rem' }}>Alertas del Sistema</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px', borderLeft: '4px solid #ef4444' }}>
                    <p style={{ fontSize: '0.8125rem', fontWeight: 700, margin: 0 }}>3 Negocios Pendientes</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>Requieren revisión manual.</p>
                  </div>
                  <div style={{ padding: '0.75rem', background: 'rgba(245,158,11,0.1)', borderRadius: '8px', borderLeft: '4px solid var(--primary)' }}>
                    <p style={{ fontSize: '0.8125rem', fontWeight: 700, margin: 0 }}>Actualización de Términos</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>Programada para este domingo.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'businesses' && (
          <div className="animate-fade-in">
            <header className="no-print" style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              flexWrap: 'wrap', 
              gap: '1rem', 
              marginBottom: '1.5rem' 
            }}>
              <div>
                <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Gestión de Negocios</h1>
                <p style={{ color: 'var(--text-muted)' }}>Supervisa y modera las cuentas profesionales.</p>
              </div>
              <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap', width: '100%' }}>
                <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: '280px' }}>
                  <Search style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                  <input 
                    type="text" 
                    placeholder="Buscar negocio..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ padding: '0.7rem 0.9rem 0.7rem 2.4rem', borderRadius: 'var(--radius-md)', background: 'var(--surface)', border: '1px solid var(--border)', width: '100%', color: 'var(--text)' }}
                  />
                </div>
                
                <div style={{ display: 'flex', gap: '0.5rem', borderRight: '1px solid var(--border)', paddingRight: '1rem' }}>
                  <button className="btn btn-outline" onClick={handleDownloadCSV} title="Descargar Excel/CSV" style={{ padding: '0.75rem' }}>
                    <Download size={18} />
                  </button>
                  <button className="btn btn-outline" onClick={handlePrint} title="Imprimir Listado" style={{ padding: '0.75rem' }}>
                    <Printer size={18} />
                  </button>
                </div>

                <button 
                  className="btn btn-primary"
                  onClick={() => setShowCreateTenantModal(true)}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <Building2 size={18} /> + Crear Negocio / Propuesta
                </button>

                <button 
                  className="btn btn-outline"
                  disabled={loading}
                  onClick={async () => {
                    try {
                      setInviteError(null);
                      setLastInviteCode(null);
                      const code = `MYTURN-${Math.random().toString(36).substring(7).toUpperCase()}-2026`;
                      const slug = `invite-${code.toLowerCase()}`;
                      
                      const invitePayload: any = {
                        name: `Invitación: ${code}`,
                        slug: slug,
                        industry: 'SaaS',
                        plan_id: 'Suspended',
                        professional_name: 'Pendiente',
                        logo: 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=100&h=100&fit=crop'
                      };
                      let { data, error } = await supabase.from('tenants').insert({
                        ...invitePayload,
                        owner: 'Pendiente'
                      }).select().single();

                      if (error && (error.message?.includes("'owner'") || error.code === 'PGRST204')) {
                        const retry = await supabase.from('tenants').insert(invitePayload).select().single();
                        data = retry.data;
                        error = retry.error;
                      }
                      
                      if (error) {
                        setInviteError(error.message);
                        console.error('Database Error:', error);
                        return;
                      }

                      if (data) {
                        setLastInviteCode(code);
                        setBusinessListFilter('invites');
                        try {
                           await navigator.clipboard.writeText(code);
                        } catch (clipErr) {
                           console.warn('Clipboard failed');
                        }
                        setShowSuccessToast(true);
                        setTimeout(() => setShowSuccessToast(false), 3000);
                        fetchTenants();
                      }
                    } catch (err: any) {
                      setInviteError(err.message || 'Error desconocido');
                      console.error('Runtime error:', err);
                    }
                  }}
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />} Invitación Rápida
                </button>
              </div>
            </header>

            {/* Separate Lists Switcher: Paid vs Free vs Invitations */}
            <div className="no-print" style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: '0.75rem',
              marginBottom: '1.25rem'
            }}>
              {[
                {
                  id: 'paid' as const,
                  label: 'Negocios de Pago',
                  subtitle: 'Profesional / Multiusuario',
                  count: paidTenants.length,
                  icon: CreditCard,
                  accent: '#f59e0b',
                  bgActive: 'rgba(245,158,11,0.14)',
                  borderActive: 'rgba(245,158,11,0.55)'
                },
                {
                  id: 'free' as const,
                  label: 'Plan Gratis (Prueba)',
                  subtitle: 'Registros en 30 días gratis',
                  count: freeTenants.length,
                  icon: Sparkles,
                  accent: '#10b981',
                  bgActive: 'rgba(16,185,129,0.14)',
                  borderActive: 'rgba(16,185,129,0.55)'
                },
                {
                  id: 'invites' as const,
                  label: 'Invitaciones',
                  subtitle: 'Códigos pendientes de uso',
                  count: inviteTenants.length,
                  icon: Key,
                  accent: '#3b82f6',
                  bgActive: 'rgba(59,130,246,0.14)',
                  borderActive: 'rgba(59,130,246,0.55)'
                },
                {
                  id: 'all' as const,
                  label: 'Todos',
                  subtitle: 'Vista combinada',
                  count: tenants.length,
                  icon: Building2,
                  accent: '#a1a1aa',
                  bgActive: 'rgba(255,255,255,0.08)',
                  borderActive: 'rgba(255,255,255,0.3)'
                }
              ].map(tab => {
                const isActive = businessListFilter === tab.id;
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBusinessListFilter(tab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      padding: '0.9rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      background: isActive ? tab.bgActive : 'var(--surface)',
                      border: `1.5px solid ${isActive ? tab.borderActive : 'var(--border)'}`,
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                      <div style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '10px',
                        background: isActive ? tab.accent : 'rgba(255,255,255,0.05)',
                        color: isActive ? '#09090b' : tab.accent,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        <TabIcon size={17} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tab.label}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tab.subtitle}
                        </div>
                      </div>
                    </div>
                    <span style={{
                      minWidth: '28px',
                      height: '26px',
                      padding: '0 0.45rem',
                      borderRadius: '999px',
                      background: isActive ? tab.accent : 'rgba(255,255,255,0.07)',
                      color: isActive ? '#09090b' : 'var(--text)',
                      fontSize: '0.8rem',
                      fontWeight: 900,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Print Header (Visible only when printing) */}
            <div className="print-only" style={{ display: 'none', marginBottom: '2rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                <img src="/logo-minurno-5.png" alt="Logo" style={{ height: '40px' }} />
                <h1 style={{ fontSize: '1.5rem', fontWeight: 900, color: 'black' }}>Reporte de Cuentas Vinculadas - Mi Turno SaaS</h1>
              </div>
              <p style={{ color: '#666', fontSize: '0.875rem' }}>Fecha del reporte: {new Date().toLocaleDateString()}</p>
            </div>

            <div className="saas-table-card">
              {inviteError && (
                <div className="animate-fade-in no-print" style={{ margin: '1rem', padding: '1rem', background: 'rgba(239,68,68,0.1)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', fontSize: '0.875rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <ShieldAlert size={18} /> Error de Sistema: {inviteError}
                </div>
              )}
              {lastInviteCode && (
                <div className="animate-fade-in no-print" style={{ margin: '1rem', padding: '1rem', background: 'rgba(16,185,129,0.1)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16,185,129,0.2)', color: 'var(--success)', fontSize: '0.875rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <CheckCircle2 size={18} /> ¡Invitación Generada!: <code style={{ background: 'var(--surface)', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border)', marginLeft: '0.5rem' }}>{lastInviteCode}</code>
                </div>
              )}

              <div className="saas-table-scroll">
                <table style={{ width: '100%', minWidth: '980px', borderCollapse: 'collapse', textAlign: 'left', background: 'transparent' }}>
                  <thead style={{ background: 'var(--surface-hover)', borderBottom: '1px solid var(--border)' }}>
                    <tr>
                      <th style={{ padding: '1rem 1.25rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', minWidth: '220px', whiteSpace: 'nowrap' }}>NEGOCIO</th>
                      <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', minWidth: '130px', whiteSpace: 'nowrap' }}>INDUSTRIA</th>
                      <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', minWidth: '150px', whiteSpace: 'nowrap' }}>PLAN / VIGENCIA</th>
                      <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', minWidth: '110px', whiteSpace: 'nowrap' }}>ESTADO</th>
                      <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', minWidth: '100px', whiteSpace: 'nowrap' }}>RECAUDO</th>
                      <th style={{ 
                        padding: '1rem 1.25rem', 
                        fontSize: '0.75rem', 
                        fontWeight: 800, 
                        color: 'var(--text-muted)', 
                        minWidth: '280px', 
                        whiteSpace: 'nowrap', 
                        textAlign: 'right', 
                        position: 'sticky', 
                        right: 0, 
                        background: 'var(--surface-hover)', 
                        zIndex: 3, 
                        boxShadow: '-6px 0 12px rgba(0,0,0,0.2)' 
                      }} className="no-print saas-sticky-actions">ACCIONES</th>
                    </tr>
                  </thead>
                <tbody>
                  {filteredTenants.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '3rem 1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                        <p style={{ fontWeight: 800, fontSize: '0.95rem', margin: '0 0 0.35rem 0', color: 'var(--text)' }}>
                          {businessListFilter === 'paid'
                            ? 'No hay negocios en planes de pago todavía'
                            : businessListFilter === 'free'
                            ? 'No hay negocios registrados en Plan Gratis todavía'
                            : businessListFilter === 'invites'
                            ? 'No hay invitaciones pendientes'
                            : 'No se encontraron registros'}
                        </p>
                        <p style={{ fontSize: '0.8rem', margin: 0 }}>
                          {searchTerm
                            ? 'Prueba limpiando el texto de búsqueda o cambiando de lista arriba.'
                            : businessListFilter === 'paid'
                            ? 'Cuando conviertas un negocio del Plan Gratis a Profesional o Multiusuario (botón de tarjeta), aparecerá aquí.'
                            : businessListFilter === 'free'
                            ? 'Los nuevos negocios que se registren en prueba gratuita de 30 días aparecerán automáticamente en esta lista.'
                            : 'Puedes crear una invitación rápida con el botón superior.'}
                        </p>
                      </td>
                    </tr>
                  ) : filteredTenants.map(t => {
                    const isInvite = isInvitationTenant(t);
                    const isFree = isFreePlanTenant(t);
                    const inviteCode = isInvite ? (t.name || '').replace('Invitación:', '').trim() : '';

                    return (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '1rem 1.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          {isInvite ? (
                            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(59,130,246,0.1)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                               <Key size={20} />
                            </div>
                          ) : (
                            <img src={t.logo || 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=100&h=100&fit=crop'} style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover' }} alt="" />
                          )}
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <p style={{ fontWeight: 800, fontSize: '0.875rem', margin: 0 }}>{isInvite ? 'Invitación' : (t.name || 'Sin Nombre')}</p>
                              {t.isFeatured && (
                                <span style={{ 
                                  fontSize: '0.625rem', 
                                  fontWeight: 900, 
                                  background: 'rgba(245,158,11,0.2)', 
                                  color: '#f59e0b', 
                                  padding: '0.1rem 0.4rem', 
                                  borderRadius: '999px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.2rem'
                                }}>
                                  <Star size={10} fill="#f59e0b" /> {t.featuredBadge || 'TOP'}
                                </span>
                              )}
                            </div>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text)', fontWeight: 600, margin: 0 }}>{isInvite ? inviteCode : (t.owner || 'Negocio Registrado')}</p>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{isInvite ? 'Esperando Registro' : t.industry}</span>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {isInvite ? (
                          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Pendiente de uso</span>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              {isFree ? (
                                <span style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '999px',
                                  background: 'rgba(16,185,129,0.14)',
                                  color: '#34d399',
                                  border: '1px solid rgba(16,185,129,0.35)'
                                }}>
                                  Plan Gratis
                                </span>
                              ) : (
                                <>
                                  <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--primary)' }} />
                                  <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text)' }}>{t.plan}</span>
                                </>
                              )}
                            </div>
                            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                              <Clock size={10} /> Exp: {t.expiryDate}
                            </p>
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        {isInvite ? (
                          <span className="badge badge-warning">ESPERANDO</span>
                        ) : (() => {
                          if (t.status === 'suspended') return <span className="badge badge-danger">SUSPENDIDO</span>;
                          const today = new Date();
                          const expiry = new Date(t.expiryDate);
                          const diff = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                          
                          if (diff <= -5) return <span className="badge badge-danger">SUSPENDIDO</span>;
                          if (diff <= 0) return <span className="badge badge-warning">PRÓRROGA</span>;
                          return <span className="badge badge-success">ACTIVO</span>;
                        })()}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.875rem' }}>RD${isInvite ? '0' : t.revenue.toLocaleString()}</span>
                      </td>
                      <td className="saas-sticky-actions" style={{ 
                        padding: '1rem 1.25rem', 
                        position: 'sticky', 
                        right: 0, 
                        background: 'var(--surface)', 
                        zIndex: 2, 
                        boxShadow: '-6px 0 12px rgba(0,0,0,0.2)' 
                      }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'nowrap' }}>
                          {isInvite ? (
                            <button className="btn btn-outline" style={{ padding: '0.4rem', color: '#3b82f6', borderColor: 'rgba(59,130,246,0.3)' }} onClick={() => { navigator.clipboard.writeText(inviteCode); alert('Copiado'); }} title="Copiar Código">
                              <Copy size={16} />
                            </button>
                          ) : (
                            <>
                              <button 
                                className="btn btn-outline" 
                                onClick={() => handleOpenPaymentModal(t)}
                                style={{ 
                                  padding: '0.4rem', 
                                  border: isFree ? '1.5px solid #10b981' : '1px solid var(--border)',
                                  background: isFree ? 'rgba(16,185,129,0.12)' : 'transparent',
                                  color: isFree ? '#34d399' : 'currentColor'
                                }} 
                                title={isFree ? "Pasar a Plan de Pago / Registrar Pago" : "Registrar Pago / Cambiar Plan"}
                              >
                                <CreditCard size={14} />
                              </button>
                              <button 
                                className="btn btn-outline" 
                                style={{ 
                                  padding: '0.4rem', 
                                  color: t.isFeatured ? '#f59e0b' : 'var(--text-muted)',
                                  borderColor: t.isFeatured ? 'rgba(245,158,11,0.5)' : 'var(--border)',
                                  background: t.isFeatured ? 'rgba(245,158,11,0.1)' : 'transparent'
                                }} 
                                onClick={() => handleToggleFeatured(t.id, Boolean(t.isFeatured))}
                                title={t.isFeatured ? "Quitar de destacados en la app" : "Destacar negocio en App"}
                              >
                                <Star size={14} fill={t.isFeatured ? '#f59e0b' : 'none'} />
                              </button>
                              <button 
                                className="btn btn-outline" 
                                style={{ 
                                  padding: '0.4rem', 
                                  color: '#3b82f6', 
                                  borderColor: 'rgba(59,130,246,0.4)',
                                  background: 'rgba(59,130,246,0.08)'
                                }} 
                                onClick={() => setClaimModalTenant(t)}
                                title="Generar Enlace de Vinculación / Traspaso al Dueño"
                              >
                                <Link2 size={14} />
                              </button>
                              <button 
                                className="btn btn-outline" 
                                style={{ 
                                  padding: '0.4rem', 
                                  color: '#8b5cf6', 
                                  borderColor: 'rgba(139,92,246,0.4)',
                                  background: 'rgba(139,92,246,0.08)'
                                }} 
                                onClick={() => setQrPosterTenant(t)}
                                title="Generar e Imprimir Cartel con Código QR"
                              >
                                <QrCode size={14} />
                              </button>
                            </>
                          )}
                          {!isInvite && (
                            <>
                              <button 
                                className="btn btn-outline" 
                                style={{ 
                                  padding: '0.4rem', 
                                  color: '#10b981', 
                                  borderColor: 'rgba(16,185,129,0.4)', 
                                  background: 'rgba(16,185,129,0.08)' 
                                }} 
                                onClick={() => handleEnterTenant(t)}
                                title="Entrar al Panel Operativo de este Negocio"
                              >
                                <Scissors size={14} />
                              </button>
                              <button 
                                className="btn btn-outline" 
                                style={{ 
                                  padding: '0.4rem', 
                                  color: '#6366f1', 
                                  borderColor: 'rgba(99,102,241,0.4)', 
                                  background: 'rgba(99,102,241,0.08)' 
                                }} 
                                onClick={() => window.open(`/${t.slug || t.id}`, '_blank')}
                                title="Ver Portal Web Público del Negocio"
                              >
                                <ExternalLink size={14} />
                              </button>
                              <button className="btn btn-outline" style={{ padding: '0.4rem' }} onClick={() => setEditingTenant(t)} title="Configuración Avanzada">
                                <Settings size={14} />
                              </button>
                            </>
                          )}
                          <button
                            className="btn btn-outline"
                            style={{ padding: '0.4rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.08)' }}
                            onClick={() => setDeletingTenant(t)}
                            title={isInvite ? "Eliminar invitación definitivamente" : "Eliminar negocio definitivamente"}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'plans' && (
          <div className="animate-fade-in">
            <header style={{ marginBottom: '2.5rem' }}>
              <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>Planes y Suscripciones SaaS</h1>
              <p style={{ color: 'var(--text-muted)' }}>Configura los niveles de servicio y precios para profesionales.</p>
            </header>

            <div className="saas-grid-3">
              {saasPlans.map((plan, i) => (
                <div key={i} className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', border: plan.name.includes('Professional') ? '2px solid var(--primary)' : '1px solid var(--border)' }}>
                  {plan.name.includes('Professional') && (
                    <span style={{ background: 'var(--primary)', color: 'black', padding: '0.2rem 0.6rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 900, alignSelf: 'flex-start' }}>MÁS POPULAR</span>
                  )}
                  <div>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>{plan.name}</h3>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginTop: '0.5rem' }}>
                      <span style={{ fontSize: '2rem', fontWeight: 900 }}>{plan.price}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>/ mensual</span>
                    </div>
                    {plan.priceAnnual !== '$0' && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--success)', fontWeight: 800, marginTop: '-0.2rem' }}>
                        o {plan.priceAnnual} / año
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {plan.features.map((f, j) => (
                      <div key={j} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                        <CheckCircle size={14} color="var(--success)" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                  <button 
                    onClick={() => setEditingPlan(plan)}
                    className={`btn ${plan.name.includes('Professional') ? 'btn-primary' : 'btn-outline'}`} 
                    style={{ width: '100%', marginTop: 'auto' }}
                  >
                    Editar Beneficios
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Support Tickets View */}
        {activeTab === 'tickets' && (
          <div className="animate-fade-in">
            <header style={{ marginBottom: '2.5rem' }}>
              <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem' }}>Centro de Soporte Mi Turno</h1>
              <p style={{ color: 'var(--text-muted)' }}>Gestiona los reportes y averías de clientes Professional y Enterprise.</p>
            </header>

            <div className="saas-grid-4" style={{ marginBottom: '2rem' }}>
              {[
                { label: 'Tickets Abiertos', val: supportTickets.filter(t => t.status === 'open').length, color: '#f59e0b' },
                { label: 'En Proceso', val: supportTickets.filter(t => t.status === 'in_progress').length, color: '#3b82f6' },
                { label: 'Resueltos', val: supportTickets.filter(t => t.status === 'resolved').length, color: '#10b981' },
                { label: 'Total Histórico', val: supportTickets.length, color: 'var(--text-muted)' },
              ].map((s, i) => (
                <div key={i} className="card" style={{ padding: '1.5rem' }}>
                  <p style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>{s.label}</p>
                  <h3 style={{ fontSize: '1.75rem', fontWeight: 900, color: s.color }}>{s.val}</h3>
                </div>
              ))}
            </div>

            <div className="saas-table-card">
              <div className="saas-table-scroll">
                <table style={{ width: '100%', minWidth: '850px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead style={{ background: 'var(--surface-hover)', borderBottom: '1px solid var(--border)' }}>
                  <tr>
                    <th style={{ padding: '1rem 1.5rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>NEGOCIO / PLAN</th>
                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>CATEGORÍA</th>
                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>MENSAJE</th>
                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>FECHA</th>
                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ESTADO</th>
                    <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {supportTickets.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                        No hay tickets de soporte registrados aún.
                      </td>
                    </tr>
                  ) : supportTickets.map(ticket => (
                    <tr key={ticket.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '1rem 1.5rem' }}>
                        <p style={{ fontWeight: 800, fontSize: '0.875rem', margin: 0 }}>{ticket.tenant_name}</p>
                        <span style={{ 
                          fontSize: '0.65rem', 
                          fontWeight: 900, 
                          padding: '0.1rem 0.4rem', 
                          borderRadius: '4px', 
                          background: ticket.account_type === 'Enterprise' ? 'rgba(245,158,11,0.2)' : 'rgba(59,130,246,0.2)',
                          color: ticket.account_type === 'Enterprise' ? 'var(--primary)' : '#3b82f6'
                        }}>
                          {ticket.account_type ? ticket.account_type.toUpperCase() : 'FREE'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <span style={{ 
                          fontSize: '0.75rem', 
                          fontWeight: 700,
                          color: ticket.category === 'Avería' ? '#ef4444' : ticket.category === 'Sugerencia' ? '#10b981' : 'inherit'
                        }}>
                          {ticket.category}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', maxWidth: '300px' }}>
                        <p style={{ fontSize: '0.8125rem', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ticket.message}>
                          {ticket.message}
                        </p>
                      </td>
                      <td style={{ padding: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {new Date(ticket.created_at).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <span style={{ 
                          fontSize: '0.65rem', 
                          fontWeight: 900, 
                          padding: '0.2rem 0.6rem', 
                          borderRadius: 'var(--radius-full)',
                          background: 
                            ticket.status === 'open' ? 'rgba(245,158,11,0.1)' : 
                            ticket.status === 'in_progress' ? 'rgba(59,130,246,0.1)' : 
                            ticket.status === 'resolved' ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.05)',
                          color: 
                            ticket.status === 'open' ? '#f59e0b' : 
                            ticket.status === 'in_progress' ? '#3b82f6' : 
                            ticket.status === 'resolved' ? '#10b981' : 'var(--text-muted)',
                          border: `1px solid ${
                            ticket.status === 'open' ? '#f59e0b' : 
                            ticket.status === 'in_progress' ? '#3b82f6' : 
                            ticket.status === 'resolved' ? '#10b981' : 'var(--border)'
                          }`
                        }}>
                          {ticket.status === 'open' ? 'ABIERTO' : 
                           ticket.status === 'in_progress' ? 'EN PROCESO' : 
                           ticket.status === 'resolved' ? 'RESUELTO' : 'CERRADO'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem' }}>
                        <select 
                          value={ticket.status}
                          onChange={(e) => handleUpdateTicketStatus(ticket.id, e.target.value)}
                          style={{ padding: '0.25rem 0.5rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px', fontSize: '0.75rem', color: 'var(--text)', cursor: 'pointer' }}
                        >
                          <option value="open">Abierto</option>
                          <option value="in_progress">En Proceso</option>
                          <option value="resolved">Resuelto</option>
                          <option value="closed">Cerrado</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'ads' && (
          <div className="animate-fade-in">
            <header style={{ marginBottom: '2.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <Megaphone size={28} color="var(--primary)" /> Publicidad & Cintillos Patrocinados
                </h1>
                <p style={{ color: 'var(--text-muted)' }}>
                  Monetiza Mi Turno gestionando cintillos de anuncios globales y posicionando negocios patrocinados en el directorio.
                </p>
              </div>
              <button 
                className="btn btn-primary"
                onClick={() => setShowNewAdModal(true)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <Plus size={18} />
                Nuevo Anuncio / Cintillo
              </button>
            </header>

            {/* Platform Ads Section */}
            <div style={{ marginBottom: '3rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Cintillos y Banners de Plataforma</h2>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {platformAds.length} anuncios registrados
                </span>
              </div>

              {adsLoading ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <Loader2 className="animate-spin" size={32} style={{ margin: '0 auto', color: 'var(--primary)' }} />
                </div>
              ) : platformAds.length === 0 ? (
                <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
                  <Megaphone size={40} style={{ margin: '0 auto 1rem', color: 'var(--text-muted)' }} />
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '0.5rem' }}>No hay anuncios activos</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
                    Crea un cintillo para promocionar eventos, ofertas de socios locales o funciones de Mi Turno.
                  </p>
                  <button className="btn btn-primary" onClick={() => setShowNewAdModal(true)}>
                    <Plus size={16} /> Crear Primer Anuncio
                  </button>
                </div>
              ) : (
                <div className="saas-table-card">
                  <div className="saas-table-scroll">
                    <table style={{ width: '100%', minWidth: '800px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)', background: 'rgba(255,255,255,0.02)' }}>
                        <th style={{ padding: '1rem 1.5rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ANUNCIO</th>
                        <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>TIPO & BADGE</th>
                        <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>PRIORIDAD</th>
                        <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ENLACE / DESTINO</th>
                        <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ESTADO</th>
                        <th style={{ padding: '1rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ACCIONES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {platformAds.map(ad => (
                        <tr key={ad.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '1rem 1.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              {ad.image_url ? (
                                <img src={ad.image_url} alt="" style={{ width: '42px', height: '42px', borderRadius: '8px', objectFit: 'cover' }} />
                              ) : (
                                <div style={{ width: '42px', height: '42px', borderRadius: '8px', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Megaphone size={20} />
                                </div>
                              )}
                              <div>
                                <p style={{ fontWeight: 800, fontSize: '0.875rem', margin: 0 }}>{ad.title}</p>
                                {ad.subtitle && <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>{ad.subtitle}</p>}
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '1rem' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase' }}>{ad.type}</span>
                              {ad.badge && (
                                <span style={{ fontSize: '0.625rem', fontWeight: 800, background: 'rgba(245,158,11,0.2)', color: '#f59e0b', padding: '0.1rem 0.4rem', borderRadius: '4px', width: 'fit-content' }}>
                                  {ad.badge}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '1rem' }}>
                            <span style={{ fontSize: '0.875rem', fontWeight: 700 }}>{ad.priority}</span>
                          </td>
                          <td style={{ padding: '1rem' }}>
                            <a 
                              href={ad.target_url || '#'} 
                              target="_blank" 
                              rel="noreferrer" 
                              style={{ fontSize: '0.8125rem', color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '0.25rem', textDecoration: 'none' }}
                            >
                              <ExternalLink size={12} /> {ad.target_url ? (ad.target_url.length > 25 ? ad.target_url.slice(0, 25) + '...' : ad.target_url) : 'Sin enlace'}
                            </a>
                          </td>
                          <td style={{ padding: '1rem' }}>
                            <button
                              onClick={() => handleToggleAdStatus(ad.id, ad.is_active)}
                              style={{
                                padding: '0.25rem 0.6rem',
                                borderRadius: '999px',
                                fontSize: '0.75rem',
                                fontWeight: 800,
                                border: 'none',
                                cursor: 'pointer',
                                background: ad.is_active ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.05)',
                                color: ad.is_active ? '#10b981' : 'var(--text-muted)'
                              }}
                            >
                              {ad.is_active ? '● ACTIVO' : 'PAUSADO'}
                            </button>
                          </td>
                          <td style={{ padding: '1rem' }}>
                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                              <button
                                className="btn btn-outline"
                                onClick={() => handleOpenEditAd(ad)}
                                style={{ padding: '0.4rem', color: '#3b82f6', borderColor: 'rgba(59,130,246,0.3)', background: 'rgba(59,130,246,0.06)' }}
                                title="Editar Anuncio / Banner"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                className="btn btn-outline"
                                onClick={() => handleDeleteAd(ad.id)}
                                style={{ padding: '0.4rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)' }}
                                title="Eliminar Anuncio"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              )}
            </div>

            {/* Sponsored Businesses Positioning Directory Section */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Star size={20} fill="#f59e0b" color="#f59e0b" /> Negocios con Posicionamiento Destacado (⭐ VIP)
                  </h2>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
                    Los negocios destacados aparecen en el carrusel principal y en el tope del directorio público para los clientes.
                  </p>
                </div>
                <span className="badge badge-warning">
                  {tenants.filter(t => t.isFeatured).length} Destacados
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {tenants.map(t => {
                  const isFeatured = Boolean(t.isFeatured);
                  return (
                    <div 
                      key={t.id} 
                      className="card" 
                      style={{ 
                        padding: '1.25rem', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        border: isFeatured ? '1.5px solid #f59e0b' : '1px solid var(--border)',
                        background: isFeatured ? 'rgba(245,158,11,0.03)' : 'var(--surface)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <img 
                          src={t.logo || 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=100&h=100&fit=crop'} 
                          alt="" 
                          style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover' }} 
                        />
                        <div>
                          <p style={{ fontWeight: 800, fontSize: '0.875rem', margin: 0 }}>{t.name}</p>
                          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>{t.industry} • {t.plan}</p>
                        </div>
                      </div>
                      <button
                        className={`btn ${isFeatured ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => handleToggleFeatured(t.id, isFeatured)}
                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Star size={14} fill={isFeatured ? '#000' : 'none'} />
                        {isFeatured ? 'Destacado' : 'Destacar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'testimonials' && (
          <div className="animate-fade-in">
            <header style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <MessageSquare size={28} color="var(--primary)" /> Testimonios de la App
                </h1>
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>
                  Administra los comentarios de clientes y dueños de negocios que aparecen al final de la página principal (se muestran hasta 4 activos).
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                {platformTestimonials.length === 0 && !testimonialsTableMissing && (
                  <button
                    className="btn btn-outline"
                    onClick={handleSeedDefaultTestimonials}
                    disabled={testimonialsLoading}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
                  >
                    <Sparkles size={16} />
                    Cargar 4 muestras RD
                  </button>
                )}
                <button
                  className="btn btn-primary"
                  onClick={handleOpenNewTestimonial}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <Plus size={18} />
                  Nuevo Comentario
                </button>
              </div>
            </header>

            {/* Master Visibility Toggle Card */}
            <div
              className="card"
              style={{
                padding: '1.1rem 1.3rem',
                marginBottom: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
                border: showTestimonialsPublic
                  ? '1.5px solid rgba(16,185,129,0.45)'
                  : '1px solid rgba(255,255,255,0.12)',
                background: showTestimonialsPublic
                  ? 'rgba(16,185,129,0.06)'
                  : 'rgba(255,255,255,0.02)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '999px',
                    background: showTestimonialsPublic ? '#10b981' : '#71717a',
                    boxShadow: showTestimonialsPublic ? '0 0 12px rgba(16,185,129,0.65)' : 'none',
                    flexShrink: 0
                  }}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 900, fontSize: '0.95rem', color: '#fff' }}>
                      Sección de Comentarios en Página Principal
                    </span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '0.18rem 0.55rem',
                        borderRadius: '999px',
                        background: showTestimonialsPublic ? 'rgba(16,185,129,0.16)' : 'rgba(113,113,122,0.2)',
                        color: showTestimonialsPublic ? '#34d399' : '#d4d4d8'
                      }}
                    >
                      {showTestimonialsPublic ? 'VISIBLE' : 'OCULTA'}
                    </span>
                  </div>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {showTestimonialsPublic
                      ? 'Los visitantes pueden ver los comentarios activos debajo de la imagen final.'
                      : 'Oculta para los visitantes mientras recopilas comentarios reales.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className={`btn ${showTestimonialsPublic ? 'btn-outline' : 'btn-primary'}`}
                onClick={handleToggleTestimonialsPublic}
                disabled={togglingTestimonialsVisibility}
                style={{
                  padding: '0.55rem 1.1rem',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  borderColor: showTestimonialsPublic ? 'rgba(239,68,68,0.45)' : undefined,
                  color: showTestimonialsPublic ? '#fca5a5' : undefined
                }}
              >
                {togglingTestimonialsVisibility && <Loader2 size={14} className="animate-spin" />}
                {showTestimonialsPublic ? 'Ocultar de la página' : 'Mostrar en la página'}
              </button>
            </div>

            {testimonialsTableMissing && (
              <div
                className="card"
                style={{
                  padding: '1.15rem 1.25rem',
                  marginBottom: '1.5rem',
                  border: '1px solid rgba(245,158,11,0.45)',
                  background: 'rgba(245,158,11,0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem'
                }}
              >
                <AlertCircle size={22} color="#fbbf24" style={{ flexShrink: 0 }} />
                <div style={{ fontSize: '0.85rem', color: '#fde68a', lineHeight: 1.45 }}>
                  <strong>Falta crear la tabla en Supabase:</strong> ejecuta el archivo{' '}
                  <code>supabase_migration_v67_platform_testimonials.sql</code> en el SQL Editor para guardar y editar comentarios reales. Mientras tanto, la página pública muestra las 4 muestras de República Dominicana automáticamente.
                </div>
              </div>
            )}

            {testimonialsLoading ? (
              <div style={{ textAlign: 'center', padding: '3rem' }}>
                <Loader2 className="animate-spin" size={32} style={{ margin: '0 auto', color: 'var(--primary)' }} />
              </div>
            ) : platformTestimonials.length === 0 ? (
              <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
                <MessageSquare size={38} style={{ margin: '0 auto 0.85rem', color: 'var(--text-muted)' }} />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.45rem' }}>
                  Aún no hay comentarios guardados en la base de datos
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem', maxWidth: '480px', marginInline: 'auto' }}>
                  Mientras agregas los testimonios reales, la app muestra automáticamente 4 comentarios de ejemplo de República Dominicana.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <button className="btn btn-primary" onClick={handleOpenNewTestimonial}>
                    <Plus size={16} /> Crear Primer Comentario
                  </button>
                  {!testimonialsTableMissing && (
                    <button className="btn btn-outline" onClick={handleSeedDefaultTestimonials}>
                      <Sparkles size={16} /> Cargar 4 muestras RD para editar
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '1rem' }}>
                {platformTestimonials.map((item) => (
                  <div
                    key={item.id}
                    className="card"
                    style={{
                      padding: '1.15rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.7rem',
                      border: item.is_active ? '1px solid rgba(245,158,11,0.35)' : '1px solid var(--border)',
                      opacity: item.is_active ? 1 : 0.65
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            size={13}
                            fill={idx < (Number(item.rating) || 5) ? '#fbbf24' : 'transparent'}
                            color={idx < (Number(item.rating) || 5) ? '#fbbf24' : 'rgba(255,255,255,0.2)'}
                          />
                        ))}
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '0.35rem', fontWeight: 700 }}>
                          #{item.sort_order}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleTestimonialStatus(item.id, item.is_active)}
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          border: 'none',
                          cursor: 'pointer',
                          background: item.is_active ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.06)',
                          color: item.is_active ? '#34d399' : 'var(--text-muted)'
                        }}
                      >
                        {item.is_active ? '● ACTIVO' : 'OCULTO'}
                      </button>
                    </div>

                    <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: 0, color: '#fff' }}>
                      {item.title}
                    </h3>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
                      {item.comment}
                    </p>

                    <div style={{ marginTop: 'auto', paddingTop: '0.65rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                        {item.author_photo_url ? (
                          <img
                            src={item.author_photo_url}
                            alt={item.author_name}
                            style={{ width: '36px', height: '36px', borderRadius: '999px', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.18)', flexShrink: 0 }}
                          />
                        ) : (
                          <div style={{ width: '36px', height: '36px', borderRadius: '999px', background: 'rgba(245,158,11,0.15)', color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '0.78rem', flexShrink: 0 }}>
                            {(item.author_name || 'M').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.author_name}
                          </p>
                          <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.author_location}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => handleOpenEditTestimonial(item)}
                          style={{ padding: '0.38rem', color: '#3b82f6', borderColor: 'rgba(59,130,246,0.3)' }}
                          title="Editar comentario"
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => handleDeleteTestimonial(item.id)}
                          style={{ padding: '0.38rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)' }}
                          title="Eliminar comentario"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="animate-fade-in">
            <header style={{ marginBottom: '2.5rem' }}>
              <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Configuración Global del Sistema</h1>
              <p style={{ color: 'var(--text-muted)' }}>Ajustes maestros para toda la infraestructura de Mi Turno.</p>
            </header>

            <div className="saas-grid-2">
              <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800 }}>Mantenimiento y Alertas</h3>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <p style={{ fontWeight: 700, margin: 0 }}>Modo Mantenimiento</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>Bloquea el acceso temporalmente a todos los negocios.</p>
                  </div>
                  <input type="checkbox" style={{ width: '20px', height: '20px' }} />
                </div>
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'block' }}>BANNER PROMOCIONAL GLOBAL</label>
                  <textarea 
                    placeholder="Escribe el mensaje que verán todos los profesionales..."
                    style={{ width: '100%', minHeight: '100px', padding: '1rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)' }}
                  />
                  <button className="btn btn-primary" style={{ marginTop: '1rem' }}>Lanzar Notificación Global</button>
                </div>
              </div>

              <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800 }}>Seguridad y API</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>CLAVE SECRETA DE PLATAFORMA</label>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <input 
                        type="password" 
                        value="••••••••••••••••" 
                        readOnly
                        style={{ flex: 1, padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }} 
                      />
                      <button className="btn btn-outline"><Copy size={18} /></button>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1.5rem', marginTop: '1rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'block' }}>CAMBIAR CONTRASEÑA DE ADMINISTRADOR</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <input 
                        type="password" 
                        placeholder="Nueva Contraseña"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)' }} 
                      />
                      <input 
                        type="password" 
                        placeholder="Confirmar Nueva Contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)' }} 
                      />
                      <button 
                        className="btn btn-primary" 
                        style={{ width: '100%' }}
                        onClick={async () => {
                          if (!newPassword || newPassword !== confirmPassword) {
                            alert('Las contraseñas no coinciden o están vacías.');
                            return;
                          }
                          const { error } = await supabase.auth.updateUser({ password: newPassword });
                          if (error) {
                            alert('Error al actualizar: ' + error.message);
                          } else {
                            alert('¡Contraseña actualizada con éxito!');
                            setNewPassword('');
                            setConfirmPassword('');
                          }
                        }}
                      >
                        Actualizar Credenciales
                      </button>
                    </div>
                  </div>
                  <div style={{ padding: '1rem', background: 'rgba(59,130,246,0.05)', borderRadius: '8px', border: '1px solid #3b82f6' }}>
                    <p style={{ fontSize: '0.8125rem', color: '#3b82f6', fontWeight: 700, margin: 0 }}>Modo Desarrollador Activo</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>Logs de errores y auditoría activados.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Manual Payment Registration Modal */}
      {selectedTenantForPayment && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4000,
          backdropFilter: 'blur(8px)',
          padding: '1rem',
          overflowY: 'auto'
        }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', position: 'relative' }}>
            <header style={{ textAlign: 'center', position: 'relative' }}>
              <button
                type="button"
                onClick={() => setSelectedTenantForPayment(null)}
                className="btn btn-outline"
                style={{ position: 'absolute', top: 0, right: 0, padding: '0.45rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Cerrar modal"
              >
                <X size={18} />
              </button>
              <div style={{ width: '60px', height: '60px', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                <CreditCard size={30} />
              </div>
              <h3 style={{ fontSize: '1.4rem', fontWeight: 900, margin: 0 }}>Gestión de Cuenta SaaS</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.35rem' }}>Configuración para: <span style={{ fontWeight: 800, color: 'var(--text)' }}>{selectedTenantForPayment.name}</span></p>
            </header>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="saas-modal-grid-2">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>PLAN ACTUAL</label>
                  <select 
                    value={manualPaymentData.plan}
                    onChange={(e) => {
                      const newPlan = e.target.value as any;
                      const newAmount =
                        newPlan === 'Professional'
                          ? 500
                          : newPlan === 'Multi-Professional'
                          ? 400
                          : newPlan === 'Multi-Negocios'
                          ? 1500
                          : 0;
                      setManualPaymentData({...manualPaymentData, plan: newPlan, amount: newAmount});
                    }}
                    style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontWeight: 700 }}
                  >
                    <option value="Free">Plan Gratis (Prueba 30 días)</option>
                    <option value="Professional">Plan Profesional (RD$500/mes)</option>
                    <option value="Multi-Professional">Plan Multiusuario (RD$400/prof)</option>
                    <option value="Multi-Negocios">Plan Multi-Sucursales</option>
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>ESTADO DE CUENTA</label>
                  <select 
                    value={manualPaymentData.status}
                    onChange={(e) => setManualPaymentData({...manualPaymentData, status: e.target.value as any})}
                    style={{ 
                      padding: '0.75rem', 
                      background: manualPaymentData.status === 'suspended' ? 'rgba(239,68,68,0.1)' : 'var(--background)', 
                      border: manualPaymentData.status === 'suspended' ? '1px solid #ef4444' : '1px solid var(--border)', 
                      borderRadius: 'var(--radius-sm)', 
                      color: manualPaymentData.status === 'suspended' ? '#ef4444' : 'var(--text)',
                      fontWeight: 700
                    }}
                  >
                    <option value="active">ACTIVA</option>
                    <option value="suspended">SUSPENDIDA / CANCELADA</option>
                  </select>
                </div>
              </div>

              <div style={{ padding: '1.25rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h4 style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', margin: 0 }}>REGISTRO DE PAGO (OPCIONAL)</h4>
                <div className="saas-modal-grid-2">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)' }}>MONTO</label>
                    <input 
                      type="number" 
                      value={manualPaymentData.amount}
                      onChange={(e) => setManualPaymentData({...manualPaymentData, amount: parseFloat(e.target.value)})}
                      style={{ padding: '0.5rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text)', fontSize: '0.875rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)' }}>MÉTODO</label>
                    <select 
                      value={manualPaymentData.method}
                      onChange={(e) => setManualPaymentData({...manualPaymentData, method: e.target.value})}
                      style={{ padding: '0.5rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text)', fontSize: '0.875rem' }}
                    >
                      <option value="Transferencia">Transferencia</option>
                      <option value="Efectivo">Efectivo</option>
                      <option value="Depósito">Depósito</option>
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>VENCIMIENTO DEL SERVICIO</label>
                <div style={{ position: 'relative' }}>
                  <input 
                    type="date" 
                    value={manualPaymentData.expiryDate}
                    onChange={(e) => setManualPaymentData({...manualPaymentData, expiryDate: e.target.value})}
                    style={{ width: '100%', padding: '0.875rem', background: 'var(--background)', border: manualPaymentData.status === 'suspended' ? '1px solid var(--border)' : '2.5px solid var(--primary)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontWeight: 800, fontSize: '1rem', opacity: manualPaymentData.status === 'suspended' ? 0.5 : 1 }}
                    disabled={manualPaymentData.status === 'suspended'}
                  />
                  {!manualPaymentData.status.includes('suspended') && <ShieldAlert size={18} color="var(--primary)" style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)' }} />}
                </div>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {manualPaymentData.status === 'suspended' 
                    ? 'La fecha de vencimiento se ignora si la cuenta está suspendida.'
                    : 'Esta fecha activa el bloqueo automático tras el periodo de gracia.'}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
              <button onClick={() => setSelectedTenantForPayment(null)} className="btn btn-outline" style={{ flex: 1, padding: '1rem' }}>Cancelar</button>
              <button onClick={handleSaveManualPayment} className="btn btn-primary" style={{ flex: 2, padding: '1rem' }}>Guardar Cambios</button>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Settings Modal (Gear) */}
      {editingTenant && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4000,
          backdropFilter: 'blur(8px)',
          padding: '1rem',
          overflowY: 'auto'
        }}>
          <div className="card animate-scale-in" style={{
            width: '100%',
            maxWidth: '520px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
            overflow: 'hidden',
            padding: 0
          }}>
            {/* Header: Always visible with Title and Close X */}
            <div style={{
              padding: '1.25rem 1.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border)',
              background: 'var(--surface)',
              flexShrink: 0
            }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Settings size={20} color="var(--primary)" /> Configuración de Negocio (Maestra)
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', margin: '0.2rem 0 0 0' }}>
                  Ajustes principales, identidad de marca y accesos de seguridad
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTenant(null);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="btn btn-outline"
                style={{ padding: '0.45rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Cerrar modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div style={{
              padding: '1.5rem',
              overflowY: 'auto',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '1.1rem'
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>NOMBRE DEL ESTABLECIMIENTO</label>
                <input 
                  type="text" 
                  value={editingTenant.name}
                  onChange={(e) => setEditingTenant({...editingTenant, name: e.target.value})}
                  style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>PROPIETARIO RESPONSABLE</label>
                <input 
                  type="text" 
                  value={editingTenant.owner}
                  onChange={(e) => setEditingTenant({...editingTenant, owner: e.target.value})}
                  style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                  LOGO DEL NEGOCIO (SUBIDA DIRECTA CON COMPRESIÓN)
                </label>
                
                <div style={{ display: 'flex', gap: '0.875rem', alignItems: 'center', background: 'var(--background)', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  <img
                    src={editingTenant.logo || 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=200&h=200&fit=crop'}
                    alt="Logo Preview"
                    style={{
                      width: '56px',
                      height: '56px',
                      borderRadius: '12px',
                      objectFit: 'cover',
                      border: '2px solid var(--primary)',
                      background: '#0f172a',
                      flexShrink: 0
                    }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=200&h=200&fit=crop';
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <label 
                        className={`btn ${isUploadingEditLogo ? 'btn-outline' : 'btn-primary'}`} 
                        style={{ 
                          fontSize: '0.75rem', 
                          padding: '0.4rem 0.8rem', 
                          cursor: isUploadingEditLogo ? 'wait' : 'pointer', 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: '0.4rem' 
                        }}
                      >
                        {isUploadingEditLogo ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            Comprimiendo y Subiendo...
                          </>
                        ) : (
                          <>
                            <Upload size={14} />
                            Subir Archivo de Logo
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingEditLogo}
                          onChange={handleEditLogoUpload}
                          style={{ display: 'none' }}
                        />
                      </label>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        Auto WebP (Máx 400x400)
                      </span>
                    </div>

                    {editLogoCompressionStats && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}>
                        <CheckCircle2 size={13} />
                        Optimizado: {editLogoCompressionStats.originalSize} ➔ {editLogoCompressionStats.compressedSize} ({editLogoCompressionStats.savingsPercent}% menos peso)
                      </div>
                    )}

                    <input 
                      type="url" 
                      placeholder="o pega URL de imagen..."
                      value={editingTenant.logo}
                      onChange={(e) => setEditingTenant({...editingTenant, logo: e.target.value})}
                      style={{ padding: '0.4rem 0.6rem', background: 'transparent', border: '1px dashed var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontSize: '0.75rem', width: '100%' }}
                    />
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>CATEGORÍA DEL NEGOCIO</label>
                <select 
                  value={resolveNichePresetFromTenant(editingTenant.category, editingTenant.industry).id}
                  onChange={(e) => {
                    const preset = getPresetById(e.target.value);
                    setEditingTenant({ ...editingTenant, industry: preset.label, category: preset.category });
                  }}
                  style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                >
                  {BUSINESS_NICHE_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.25rem', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--primary)' }}>
                  <ShieldAlert size={20} />
                  <h4 style={{ fontSize: '0.875rem', fontWeight: 800, margin: 0 }}>Seguridad y Acceso</h4>
                </div>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4', margin: 0 }}>
                  Por seguridad, las contraseñas están encriptadas por Supabase. No se pueden cambiar directamente desde aquí, pero puedes enviar un enlace de recuperación al dueño.
                </p>
                <button 
                  type="button"
                  onClick={async () => {
                    if (!editingTenant.owner) return alert('No hay un correo de usuario vinculado.');
                    setLoading(true);
                    const { error } = await supabase.auth.resetPasswordForEmail(editingTenant.owner, {
                      redirectTo: `${window.location.origin}/reset-password`
                    });
                    setLoading(false);
                    if (error) alert('Error: ' + error.message);
                    else alert('¡Enlace de recuperación enviado con éxito a: ' + editingTenant.owner);
                  }}
                  className="btn btn-outline"
                  style={{ fontSize: '0.8rem', padding: '0.6rem', color: 'var(--primary)', borderColor: 'var(--primary)' }}
                >
                  📩 Enviar Enlace de Recuperación
                </button>
              </div>
            </div>

            {/* Footer: Always visible with Cancel and Save buttons */}
            <div style={{
              padding: '1rem 1.5rem',
              borderTop: '1px solid var(--border)',
              background: 'var(--surface)',
              display: 'flex',
              gap: '0.75rem',
              justifyContent: 'flex-end',
              flexShrink: 0
            }}>
              <button
                type="button"
                onClick={() => {
                  setEditingTenant(null);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="btn btn-outline"
                style={{ minWidth: '100px' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  handleUpdateTenant(editingTenant);
                }}
                className="btn btn-primary"
                style={{ minWidth: '160px', fontWeight: 800 }}
              >
                Guardar Datos Básicos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTenant && (() => {
        const deletingIsInvite = isInvitationTenant(deletingTenant);
        return (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4000,
          backdropFilter: 'blur(8px)',
          padding: '1rem'
        }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '420px', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
            <div style={{ width: '64px', height: '64px', background: 'rgba(239,68,68,0.1)', color: '#ef4444', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
              <Trash2 size={30} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>
                {deletingIsInvite ? 'Eliminar Invitación' : 'Eliminar Negocio Permanente'}
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                Estás a punto de <strong style={{ color: '#ef4444' }}>BORRAR DEFINITIVAMENTE</strong> {deletingIsInvite ? 'la invitación' : 'a'}{' '}
                <span style={{ fontWeight: 800, color: 'var(--text)' }}>{deletingTenant.name}</span>.
              </p>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <button 
                  type="button"
                  disabled={isDeletingTenant}
                  onClick={() => handleDeleteTenant()}
                  className="btn" 
                  style={{ width: '100%', padding: '1rem', background: '#ef4444', color: 'white', border: 'none', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', opacity: isDeletingTenant ? 0.7 : 1 }}
                >
                  {isDeletingTenant ? (
                    <>
                      <Loader2 className="animate-spin" size={18} />
                      ELIMINANDO...
                    </>
                  ) : (
                    'BORRAR DEFINITIVAMENTE'
                  )}
                </button>
                <div style={{ padding: '0.75rem', background: 'rgba(239,68,68,0.1)', borderRadius: '8px', fontSize: '0.75rem', color: '#ef4444', fontWeight: 700 }}>
                  {deletingIsInvite
                    ? 'ADVERTENCIA: Este código de invitación dejará de existir y no podrá ser usado.'
                    : 'ADVERTENCIA: Esta acción es irreversible. Se eliminarán los servicios, citas y datos del negocio (las cuentas de usuario no se borran).'}
                </div>
            </div>

            <button
              type="button"
              disabled={isDeletingTenant}
              onClick={() => setDeletingTenant(null)}
              className="btn btn-outline"
              style={{ width: '100%' }}
            >
              Cancelar
            </button>
          </div>
        </div>
        );
      })()}

      {/* Success Toast */}
      {showSuccessToast && (
        <div style={{
          position: 'fixed',
          bottom: '2rem',
          right: '2rem',
          background: 'var(--success)',
          color: 'white',
          padding: '1rem 1.5rem',
          borderRadius: 'var(--radius-md)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          boxShadow: '0 10px 25px rgba(16,185,129,0.3)',
          animation: 'fade-in-up 0.3s ease-out',
          zIndex: 5000
        }}>
          <CheckCircle2 size={20} />
          <span style={{ fontWeight: 700 }}>Acción realizada con éxito</span>
        </div>
      )}

      {/* Edit SaaS Plan Modal */}
      {editingPlan && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4000,
          backdropFilter: 'blur(8px)'
        }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '500px', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>Editar {editingPlan.name}</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>NOMBRE DEL PLAN</label>
                <input 
                  type="text" 
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({...editingPlan, name: e.target.value})}
                  style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>PRECIO MENSUAL</label>
                  <input 
                    type="text" 
                    value={editingPlan.price}
                    onChange={(e) => setEditingPlan({...editingPlan, price: e.target.value})}
                    style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>PRECIO ANUAL</label>
                  <input 
                    type="text" 
                    value={editingPlan.priceAnnual}
                    onChange={(e) => setEditingPlan({...editingPlan, priceAnnual: e.target.value})}
                    style={{ padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  CARACTERÍSTICAS / BENEFICIOS
                  <button 
                    onClick={() => setEditingPlan({...editingPlan, features: [...editingPlan.features, 'Nueva Característica']})}
                    style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                  >
                    <Plus size={12} /> Añadir
                  </button>
                </label>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {editingPlan.features.map((feature, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '0.5rem' }}>
                      <input 
                        type="text" 
                        value={feature}
                        onChange={(e) => {
                          const newFeatures = [...editingPlan.features];
                          newFeatures[idx] = e.target.value;
                          setEditingPlan({...editingPlan, features: newFeatures});
                        }}
                        style={{ flex: 1, padding: '0.5rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontSize: '0.875rem' }}
                      />
                      <button 
                        onClick={() => {
                          const newFeatures = editingPlan.features.filter((_, i) => i !== idx);
                          setEditingPlan({...editingPlan, features: newFeatures});
                        }}
                        style={{ background: 'rgba(239,68,68,0.1)', border: 'none', color: '#ef4444', borderRadius: 'var(--radius-sm)', padding: '0 0.5rem', cursor: 'pointer' }}
                      >
                        X
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>PERMISOS Y CAPACIDADES (NÚCLEO)</label>
                
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--surface)', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Cuentas Claras y Finanzas Avanzadas</span>
                  <input type="checkbox" checked={editingPlan.capabilities.advancedFinance} onChange={(e) => setEditingPlan({...editingPlan, capabilities: {...editingPlan.capabilities, advancedFinance: e.target.checked}})} style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }} />
                </label>
                
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--surface)', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Múltiples Profesionales (Personal / Equipo)</span>
                  <input type="checkbox" checked={editingPlan.capabilities.multipleStaff} onChange={(e) => setEditingPlan({...editingPlan, capabilities: {...editingPlan.capabilities, multipleStaff: e.target.checked}})} style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }} />
                </label>

                 <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--surface)', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>Marca, Logo y Directorio</span>
                  <input type="checkbox" checked={editingPlan.capabilities.whiteLabel} onChange={(e) => setEditingPlan({...editingPlan, capabilities: {...editingPlan.capabilities, whiteLabel: e.target.checked}})} style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }} />
                </label>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>LÍMITE DE CITAS / MES</label>
                  <input 
                    type="text" 
                    value={editingPlan.capabilities.maxAppointments}
                    onChange={(e) => {
                      const val = e.target.value === 'Unlimited' ? 'Unlimited' : (isNaN(Number(e.target.value)) ? editingPlan.capabilities.maxAppointments : Number(e.target.value));
                      setEditingPlan({...editingPlan, capabilities: {...editingPlan.capabilities, maxAppointments: val}});
                    }}
                    style={{ padding: '0.75rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)' }}>LÍMITE DE PROFESIONALES</label>
                  <input 
                    type="text" 
                    value={editingPlan.capabilities.maxStaff}
                    onChange={(e) => {
                      const val = e.target.value === 'Unlimited' ? 'Unlimited' : (isNaN(Number(e.target.value)) ? editingPlan.capabilities.maxStaff : Number(e.target.value));
                      setEditingPlan({...editingPlan, capabilities: {...editingPlan.capabilities, maxStaff: val}});
                    }}
                    style={{ padding: '0.75rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
              <button 
                onClick={() => setEditingPlan(null)} 
                className="btn btn-outline" 
                style={{ flex: 1 }}
              >
                Cancelar
              </button>
              <button 
                onClick={() => handleUpdatePlan(editingPlan)} 
                className="btn btn-primary" 
                style={{ flex: 1 }}
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Platform Testimonial Create / Edit Modal */}
      {showTestimonialModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 4050,
            backdropFilter: 'blur(8px)',
            padding: '1rem'
          }}
        >
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ width: '42px', height: '42px', background: 'rgba(245,158,11,0.12)', color: 'var(--primary)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MessageSquare size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.18rem', fontWeight: 900, margin: 0 }}>
                    {editingTestimonial ? 'Editar Comentario' : 'Nuevo Comentario'}
                  </h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
                    Se mostrará debajo de la imagen final en la página principal
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setShowTestimonialModal(false);
                  setEditingTestimonial(null);
                }}
                style={{ padding: '0.4rem', borderRadius: '50%' }}
              >
                <X size={18} />
              </button>
            </header>

            <form onSubmit={handleSubmitTestimonial} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              {/* Author Photo Upload + Preview */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.85rem', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}>
                {testimonialForm.author_photo_url ? (
                  <img
                    src={testimonialForm.author_photo_url}
                    alt="Autor"
                    style={{ width: '56px', height: '56px', borderRadius: '999px', objectFit: 'cover', border: '2px solid var(--primary)', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '56px', height: '56px', borderRadius: '999px', background: 'rgba(245,158,11,0.14)', color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1rem', flexShrink: 0 }}>
                    {(testimonialForm.author_name || 'AU').slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <label
                      className="btn btn-outline"
                      style={{ padding: '0.42rem 0.8rem', fontSize: '0.75rem', cursor: isUploadingTestimonialPhoto ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                    >
                      {isUploadingTestimonialPhoto ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                      {isUploadingTestimonialPhoto ? 'Subiendo...' : 'Subir foto del autor'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadTestimonialPhoto}
                        disabled={isUploadingTestimonialPhoto}
                        style={{ display: 'none' }}
                      />
                    </label>
                    {testimonialForm.author_photo_url && (
                      <button
                        type="button"
                        onClick={() => setTestimonialForm(prev => ({ ...prev, author_photo_url: '' }))}
                        style={{ background: 'none', border: 'none', color: '#f87171', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Quitar foto
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    className="input"
                    placeholder="O pega URL directa de la foto (opcional)"
                    value={testimonialForm.author_photo_url}
                    onChange={(e) => setTestimonialForm(prev => ({ ...prev, author_photo_url: e.target.value }))}
                    style={{ fontSize: '0.76rem', padding: '0.45rem 0.65rem' }}
                  />
                </div>
              </div>

              <div>
                <label className="label" style={{ fontSize: '0.75rem', fontWeight: 800 }}>TÍTULO BREVE *</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="Ej: La mejor plataforma de reservas"
                  value={testimonialForm.title}
                  onChange={(e) => setTestimonialForm(prev => ({ ...prev, title: e.target.value }))}
                />
              </div>

              <div>
                <label className="label" style={{ fontSize: '0.75rem', fontWeight: 800 }}>COMENTARIO *</label>
                <textarea
                  required
                  rows={3}
                  className="input"
                  placeholder="Escribe un comentario corto y real sobre Mi Turno..."
                  value={testimonialForm.comment}
                  onChange={(e) => setTestimonialForm(prev => ({ ...prev, comment: e.target.value }))}
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="label" style={{ fontSize: '0.75rem', fontWeight: 800 }}>NOMBRE DEL AUTOR *</label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="Ej: Carla M."
                    value={testimonialForm.author_name}
                    onChange={(e) => setTestimonialForm(prev => ({ ...prev, author_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" style={{ fontSize: '0.75rem', fontWeight: 800 }}>CIUDAD / UBICACIÓN *</label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="Ej: Santo Domingo, Rep. Dom."
                    value={testimonialForm.author_location}
                    onChange={(e) => setTestimonialForm(prev => ({ ...prev, author_location: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '0.75rem', alignItems: 'end' }}>
                <div>
                  <label className="label" style={{ fontSize: '0.75rem', fontWeight: 800 }}>VALORACIÓN</label>
                  <div style={{ display: 'flex', gap: '0.35rem', padding: '0.45rem 0' }}>
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => setTestimonialForm(prev => ({ ...prev, rating: starVal }))}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '0.15rem'
                        }}
                        title={`${starVal} estrellas`}
                      >
                        <Star
                          size={22}
                          fill={starVal <= testimonialForm.rating ? '#fbbf24' : 'transparent'}
                          color={starVal <= testimonialForm.rating ? '#fbbf24' : 'rgba(255,255,255,0.25)'}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label" style={{ fontSize: '0.75rem', fontWeight: 800 }}>ORDEN</label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    className="input"
                    value={testimonialForm.sort_order}
                    onChange={(e) => setTestimonialForm(prev => ({ ...prev, sort_order: Number(e.target.value) || 1 }))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.35rem' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setShowTestimonialModal(false);
                    setEditingTestimonial(null);
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingTestimonial || isUploadingTestimonialPhoto}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
                >
                  {savingTestimonial && <Loader2 size={15} className="animate-spin" />}
                  {editingTestimonial ? 'Guardar Cambios' : 'Publicar Comentario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Platform Ad Modal */}
      {showNewAdModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4000,
          backdropFilter: 'blur(8px)',
          padding: '1rem'
        }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1 }}>
                <div style={{ width: '44px', height: '44px', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {editingAd ? <Edit size={24} /> : <Megaphone size={24} />}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 900, margin: 0 }}>
                    {editingAd ? 'Editar Anuncio o Cintillo' : 'Crear Anuncio o Cintillo'}
                  </h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', margin: 0 }}>
                    {editingAd ? 'Modifica los textos, enlaces, imágenes o prioridad del anuncio.' : 'Se mostrará a clientes en la app y salas de espera.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNewAdModal(false);
                  setEditingAd(null);
                }}
                className="btn btn-outline"
                style={{ padding: '0.45rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                title="Cerrar modal"
              >
                <X size={18} />
              </button>
            </header>

            <form onSubmit={handleSubmitAd} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>TIPO DE ANUNCIO</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                  {[
                    { id: 'cintillo', label: 'Cintillo Superior' },
                    { id: 'banner', label: 'Banner Tarjeta' },
                    { id: 'popup', label: 'Alerta / Modal' }
                  ].map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setNewAd({ ...newAd, type: t.id as any })}
                      style={{
                        padding: '0.6rem 0.5rem',
                        fontSize: '0.8125rem',
                        fontWeight: 700,
                        borderRadius: 'var(--radius-sm)',
                        border: newAd.type === t.id ? '2px solid var(--primary)' : '1px solid var(--border)',
                        background: newAd.type === t.id ? 'rgba(245,158,11,0.1)' : 'var(--surface)',
                        color: newAd.type === t.id ? 'var(--primary)' : 'var(--text)',
                        cursor: 'pointer'
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>TÍTULO DEL ANUNCIO *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: 🔥 20% OFF en Café Central con tu turno Mi Turno"
                  value={newAd.title}
                  onChange={(e) => setNewAd({ ...newAd, title: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>SUBTÍTULO / DETALLE (OPCIONAL)</label>
                <input
                  type="text"
                  placeholder="Ej: Muestra tu ticket activo al pagar para canjear la promo"
                  value={newAd.subtitle}
                  onChange={(e) => setNewAd({ ...newAd, subtitle: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>

              <div className="saas-modal-grid-2">
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>BADGE / ETIQUETA</label>
                  <input
                    type="text"
                    placeholder="PROMO, SPONSOR, NUEVO..."
                    value={newAd.badge}
                    onChange={(e) => setNewAd({ ...newAd, badge: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>PRIORIDAD (1-100)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={newAd.priority}
                    onChange={(e) => setNewAd({ ...newAd, priority: Number(e.target.value) || 10 })}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>ENLACE DE DESTINO / WHATSAPP</label>
                <input
                  type="url"
                  placeholder="https://... o https://wa.me/..."
                  value={newAd.target_url}
                  onChange={(e) => setNewAd({ ...newAd, target_url: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>URL IMAGEN / BANNER (OPCIONAL)</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={newAd.image_url}
                  onChange={(e) => setNewAd({ ...newAd, image_url: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>

              {/* Live Preview */}
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
                  VISTA PREVIA EN VIVO
                </label>
                {newAd.type === 'cintillo' && (
                  <div style={{
                    padding: '0.625rem 0.875rem',
                    background: 'linear-gradient(90deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)',
                    borderRadius: '10px',
                    border: '1px solid rgba(129, 140, 248, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.625rem',
                    boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)'
                  }}>
                    <span style={{
                      fontSize: '0.65rem',
                      fontWeight: 900,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                      color: '#ffffff',
                      letterSpacing: '0.05em'
                    }}>
                      {newAd.badge || 'PROMO'}
                    </span>
                    <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#f8fafc' }}>
                        {newAd.title || 'Título del anuncio aquí...'}
                      </span>
                      {newAd.subtitle && (
                        <span style={{ fontSize: '0.75rem', color: '#cbd5e1', marginLeft: '0.5rem' }}>
                          — {newAd.subtitle}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#fbbf24', flexShrink: 0 }}>
                      Ver más ↗
                    </span>
                  </div>
                )}

                {newAd.type === 'banner' && (
                  <div className="card-ad-animated" style={{
                    padding: '0.875rem 1rem',
                    background: 'linear-gradient(145deg, #111827 0%, #1e1b4b 60%, #0f172a 100%)',
                    borderRadius: '12px',
                    border: '1.5px solid rgba(245, 158, 11, 0.45)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.625rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#fbbf24', boxShadow: '0 0 8px #fbbf24' }} />
                        <span style={{ fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.08em', color: '#fbbf24', textTransform: 'uppercase' }}>
                          ✨ ANUNCIO PATROCINADO
                        </span>
                      </div>
                      <span style={{
                        fontSize: '0.65rem',
                        fontWeight: 900,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                        color: '#ffffff'
                      }}>
                        {newAd.badge || 'PROMO'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                      {newAd.image_url ? (
                        <img
                          src={newAd.image_url}
                          alt="Preview"
                          style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '10px',
                            objectFit: 'cover',
                            border: '1.5px solid rgba(255,255,255,0.15)',
                            flexShrink: 0
                          }}
                          onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                        />
                      ) : (
                        <div style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '10px',
                          background: 'linear-gradient(135deg, rgba(245,158,11,0.2), rgba(99,102,241,0.2))',
                          border: '1px solid rgba(245,158,11,0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          color: '#fbbf24'
                        }}>
                          <Megaphone size={20} />
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.875rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.25 }}>
                          {newAd.title || 'Título llamativo del anuncio...'}
                        </div>
                        {newAd.subtitle && (
                          <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '0.2rem', lineHeight: 1.3 }}>
                            {newAd.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{
                      alignSelf: 'flex-end',
                      padding: '0.3rem 0.65rem',
                      borderRadius: '6px',
                      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                      color: '#111827',
                      fontSize: '0.72rem',
                      fontWeight: 900,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem'
                    }}>
                      Aprovechar Oferta ↗
                    </div>
                  </div>
                )}

                {newAd.type === 'popup' && (
                  <div style={{
                    padding: '0.875rem 1rem',
                    background: 'var(--surface)',
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.65rem', fontWeight: 900, padding: '2px 8px', borderRadius: '999px', background: 'var(--primary)', color: '#000' }}>
                        {newAd.badge || 'MODAL'}
                      </span>
                      <strong style={{ fontSize: '0.875rem' }}>{newAd.title || 'Título de la Alerta/Modal'}</strong>
                    </div>
                    {newAd.subtitle && <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>{newAd.subtitle}</p>}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewAdModal(false);
                    setEditingAd(null);
                  }}
                  className="btn btn-outline"
                  style={{ flex: 1 }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                >
                  {editingAd ? 'Guardar Cambios' : 'Publicar Anuncio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Proposal / New Business Modal */}
      {showCreateTenantModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 4000,
          backdropFilter: 'blur(8px)',
          padding: '1rem'
        }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '540px', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1 }}>
                <div style={{ width: '48px', height: '48px', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Building2 size={26} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 900, margin: 0 }}>Crear Negocio / Propuesta</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', margin: 0 }}>Configura la marca del cliente para enviarle el enlace de traspaso.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateTenantModal(false)}
                className="btn btn-outline"
                style={{ padding: '0.45rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                title="Cerrar modal"
              >
                <X size={18} />
              </button>
            </header>

            <form onSubmit={handleCreateProposalTenant} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="saas-modal-grid-2">
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>NOMBRE DEL NEGOCIO *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Barbería Don Pedro"
                    value={newProposalTenant.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      const autoSlug = name.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-');
                      setNewProposalTenant({ ...newProposalTenant, name, slug: autoSlug });
                    }}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>URL / SLUG AMIGABLE</label>
                  <input
                    type="text"
                    placeholder="ej: barberia-don-pedro"
                    value={newProposalTenant.slug}
                    onChange={(e) => setNewProposalTenant({ ...newProposalTenant, slug: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
              </div>

              <div className="saas-modal-grid-2">
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>CATEGORÍA DEL NEGOCIO</label>
                  <select
                    value={getPresetById(newProposalTenant.industry).id}
                    onChange={(e) => handleSelectIndustryAndPresets(e.target.value)}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  >
                    {BUSINESS_NICHE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>PLAN SAAS INICIAL</label>
                  <select
                    value={newProposalTenant.plan_id}
                    onChange={(e) => setNewProposalTenant({ ...newProposalTenant, plan_id: e.target.value as any })}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  >
                    <option value="Free">Free ($0)</option>
                    <option value="Professional">Professional ($29/m)</option>
                    <option value="Multi-Professional">Multi-Professional ($79/m)</option>
                    <option value="Multi-Negocios">Multi-Negocios ($149/m)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                  CORREO DEL DUEÑO (VINCULACIÓN AUTOMÁTICA)
                </label>
                <input
                  type="email"
                  placeholder="ej: dueño@gmail.com"
                  value={newProposalTenant.ownerEmail}
                  onChange={(e) => setNewProposalTenant({ ...newProposalTenant, ownerEmail: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
                <span style={{ fontSize: '0.7rem', color: 'var(--primary)', marginTop: '0.25rem', display: 'block', fontWeight: 600 }}>
                  ✨ Al iniciar sesión o registrarse con este correo, el negocio quedará vinculado automáticamente.
                </span>
              </div>

              <div className="saas-modal-grid-2">
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>PROFESIONAL PRINCIPAL</label>
                  <input
                    type="text"
                    placeholder="Ej: Pedro Martínez"
                    value={newProposalTenant.professionalName}
                    onChange={(e) => setNewProposalTenant({ ...newProposalTenant, professionalName: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>WHATSAPP DEL DUEÑO (OPCIONAL)</label>
                  <input
                    type="tel"
                    placeholder="Ej: +34 600 000 000"
                    value={newProposalTenant.ownerPhone}
                    onChange={(e) => setNewProposalTenant({ ...newProposalTenant, ownerPhone: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                  />
                </div>
              </div>

              {/* LOGO UPLOAD AREA */}
              <div style={{
                background: 'rgba(245, 158, 11, 0.03)',
                border: '1.5px dashed var(--primary)',
                borderRadius: 'var(--radius-md)',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 900, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}>
                    <Upload size={16} /> LOGO DEL NEGOCIO (SUBIDA DIRECTA)
                  </label>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    Compresión auto WebP (Máx 400x400)
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <div style={{ position: 'relative' }}>
                    <img
                      src={newProposalTenant.logoUrl || 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=200&h=200&fit=crop'}
                      alt="Logo Preview"
                      style={{
                        width: '72px',
                        height: '72px',
                        borderRadius: '14px',
                        objectFit: 'cover',
                        border: '2px solid var(--primary)',
                        background: '#0f172a',
                        flexShrink: 0
                      }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=200&h=200&fit=crop';
                      }}
                    />
                  </div>

                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label 
                      className={`btn ${isUploadingLogo ? 'btn-outline' : 'btn-primary'}`} 
                      style={{ 
                        fontSize: '0.85rem', 
                        fontWeight: 800,
                        padding: '0.65rem 1.25rem', 
                        cursor: isUploadingLogo ? 'wait' : 'pointer', 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        justifyContent: 'center',
                        gap: '0.5rem',
                        boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)'
                      }}
                    >
                      {isUploadingLogo ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Comprimiendo y subiendo imagen...
                        </>
                      ) : (
                        <>
                          <Upload size={16} />
                          Seleccionar Archivo de Logo
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingLogo}
                        onChange={handleLogoUpload}
                        style={{ display: 'none' }}
                      />
                    </label>

                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0 }}>
                      ⚡ No carga la base de datos: se comprime en el navegador y se aloja en almacenamiento CDN.
                    </p>
                  </div>
                </div>

                {uploadCompressionStats && (
                  <div style={{ 
                    fontSize: '0.75rem', 
                    color: 'var(--success)', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '0.4rem', 
                    fontWeight: 800,
                    background: 'rgba(16, 185, 129, 0.1)',
                    padding: '0.5rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid rgba(16, 185, 129, 0.2)'
                  }}>
                    <CheckCircle2 size={15} />
                    ¡Comprimido con éxito! De {uploadCompressionStats.originalSize} a solo {uploadCompressionStats.compressedSize} (-{uploadCompressionStats.savingsPercent}% de peso).
                  </div>
                )}

                <div style={{ marginTop: '0.25rem' }}>
                  <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                    O si prefieres, pega un enlace directo de internet:
                  </label>
                  <input
                    type="url"
                    placeholder="https://images.unsplash.com/..."
                    value={newProposalTenant.logoUrl}
                    onChange={(e) => setNewProposalTenant({ ...newProposalTenant, logoUrl: e.target.value })}
                    style={{ 
                      fontSize: '0.75rem', 
                      padding: '0.5rem 0.75rem', 
                      background: 'var(--background)', 
                      border: '1px solid var(--border)', 
                      borderRadius: 'var(--radius-sm)', 
                      color: 'var(--text)',
                      width: '100%'
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>ESLOGAN / DESCRIPCIÓN CORTA</label>
                <input
                  type="text"
                  placeholder="Ej: Tu mejor estilo en cada turno"
                  value={newProposalTenant.slogan}
                  onChange={(e) => setNewProposalTenant({ ...newProposalTenant, slogan: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                />
              </div>

              {/* SERVICIOS INICIALES / PROPUESTA */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 900, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}>
                      <Scissors size={15} style={{ color: 'var(--primary)' }} /> CATÁLOGO DE SERVICIOS INICIALES ({newProposalTenant.services.length})
                    </label>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      Configura los servicios y precios para la propuesta del cliente.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddProposalService}
                    className="btn btn-outline"
                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Plus size={14} /> Agregar Servicio
                  </button>
                </div>

                {/* Preajustes rápidos según categoría oficial */}
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center', background: 'var(--background)', padding: '0.5rem', borderRadius: 'var(--radius-sm)' }}>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>Cargar preset:</span>
                  {BUSINESS_NICHE_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectIndustryAndPresets(preset.id)}
                      style={{
                        fontSize: '0.68rem',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '999px',
                        border: '1px solid',
                        borderColor: getPresetById(newProposalTenant.industry).id === preset.id ? 'var(--primary)' : 'var(--border)',
                        background: getPresetById(newProposalTenant.industry).id === preset.id ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                        color: getPresetById(newProposalTenant.industry).id === preset.id ? 'var(--primary)' : 'var(--text-muted)',
                        cursor: 'pointer',
                        fontWeight: getPresetById(newProposalTenant.industry).id === preset.id ? 700 : 500
                      }}
                    >
                      {preset.shortLabel}
                    </button>
                  ))}
                </div>

                {/* Lista de servicios */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '220px', overflowY: 'auto', paddingRight: '0.25rem' }}>
                  {newProposalTenant.services.map((svc, idx) => (
                    <div 
                      key={svc.id || idx} 
                      style={{ 
                        display: 'grid', 
                        gridTemplateColumns: '1fr 90px 85px 32px', 
                        gap: '0.5rem', 
                        alignItems: 'center',
                        background: 'var(--background)',
                        padding: '0.4rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid rgba(255,255,255,0.05)'
                      }}
                    >
                      <div>
                        <input
                          type="text"
                          required
                          placeholder="Nombre del servicio"
                          value={svc.name}
                          onChange={(e) => handleUpdateProposalService(svc.id, 'name', e.target.value)}
                          style={{
                            width: '100%',
                            fontSize: '0.78rem',
                            padding: '0.4rem 0.5rem',
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text)'
                          }}
                        />
                      </div>
                      <div style={{ position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '0.4rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>$</span>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="Precio"
                          value={svc.price}
                          onChange={(e) => handleUpdateProposalService(svc.id, 'price', parseFloat(e.target.value) || 0)}
                          style={{
                            width: '100%',
                            fontSize: '0.78rem',
                            padding: '0.4rem 0.5rem 0.4rem 1rem',
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text)'
                          }}
                        />
                      </div>
                      <div style={{ position: 'relative' }}>
                        <input
                          type="number"
                          min="5"
                          step="5"
                          placeholder="Min"
                          value={svc.duration_minutes}
                          onChange={(e) => handleUpdateProposalService(svc.id, 'duration_minutes', parseInt(e.target.value, 10) || 15)}
                          style={{
                            width: '100%',
                            fontSize: '0.78rem',
                            padding: '0.4rem 0.5rem',
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text)'
                          }}
                        />
                        <span style={{ position: 'absolute', right: '0.4rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.65rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>m</span>
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => handleRemoveProposalService(svc.id)}
                          disabled={newProposalTenant.services.length <= 1}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: newProposalTenant.services.length <= 1 ? 'var(--text-muted)' : '#ef4444',
                            cursor: newProposalTenant.services.length <= 1 ? 'not-allowed' : 'pointer',
                            padding: '0.25rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity: newProposalTenant.services.length <= 1 ? 0.4 : 1
                          }}
                          title="Eliminar servicio"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateTenantModal(false)}
                  className="btn btn-outline"
                  style={{ flex: 1 }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingTenant}
                  className="btn btn-primary"
                  style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                >
                  {creatingTenant ? (
                    <>
                      <Loader2 className="animate-spin" size={16} /> Creando...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> Crear y Generar Enlace
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Claim / Owner Onboarding Modal */}
      {claimModalTenant && (() => {
        const claimUrl = `${window.location.origin}/?claim=${claimModalTenant.claimToken || claimModalTenant.id}`;
        const previewUrl = `${window.location.origin}/${claimModalTenant.slug || claimModalTenant.id}`;
        const isAlreadyClaimed = Boolean(
          claimModalTenant.owner && 
          claimModalTenant.owner !== 'Pendiente de vinculación' && 
          claimModalTenant.owner !== 'Pendiente' && 
          !claimModalTenant.owner.startsWith('Invitación')
        );

        const cleanPhone = (claimModalTenant.ownerPhone || '').replace(/[^\d+]/g, '');
        const whatsappMsg = `¡Hola! 👋 Te he preparado una propuesta personalizada para *${claimModalTenant.name}* en Mi Turno.

Puedes ver cómo luce la página de tu negocio aquí:
${previewUrl}

Para tomar el control como dueño y empezar a gestionar tus turnos y agenda en vivo, ingresa a este enlace para vincular tu correo:
${claimUrl}`;

        return (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 4000,
            backdropFilter: 'blur(8px)',
            padding: '1rem',
            overflowY: 'auto'
          }}>
            <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: 0 }}>
                  <img 
                    src={claimModalTenant.logo || 'https://images.unsplash.com/photo-1512690196162-7c97262c5a95?w=100&h=100&fit=crop'} 
                    alt="" 
                    style={{ width: '52px', height: '52px', borderRadius: '12px', objectFit: 'cover', border: '1.5px solid var(--primary)', flexShrink: 0 }} 
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <h3 style={{ fontSize: '1.25rem', fontWeight: 900, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {claimModalTenant.name}
                      </h3>
                      <span className="badge badge-warning" style={{ fontSize: '0.65rem' }}>
                        {claimModalTenant.plan}
                      </span>
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', margin: 0 }}>
                      {isAlreadyClaimed ? `Vinculado con: ${claimModalTenant.owner}` : 'Propuesta lista para vincular al propietario'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setClaimModalTenant(null)}
                  className="btn btn-outline"
                  style={{ padding: '0.45rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                  title="Cerrar modal"
                >
                  <X size={18} />
                </button>
              </header>

              {/* Status Banner */}
              <div style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-md)',
                background: isAlreadyClaimed ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                border: `1px solid ${isAlreadyClaimed ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem'
              }}>
                {isAlreadyClaimed ? (
                  <>
                    <CheckCircle2 size={18} color="#10b981" />
                    <div>
                      <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700, color: '#10b981' }}>Propietario Activo</p>
                      <p style={{ margin: 0, fontSize: '0.725rem', color: 'var(--text-muted)' }}>{claimModalTenant.owner}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <Sparkles size={18} color="var(--primary)" />
                    <div>
                      <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)' }}>Esperando Vinculación</p>
                      <p style={{ margin: 0, fontSize: '0.725rem', color: 'var(--text-muted)' }}>El cliente aún no se ha vinculado con su correo.</p>
                    </div>
                  </>
                )}
              </div>

              {/* Claim Link Input */}
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>
                  ENLACE DIRECTO DE VINCULACIÓN
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    readOnly
                    value={claimUrl}
                    style={{ flex: 1, padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)', fontSize: '0.825rem' }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(claimUrl);
                        setCopiedClaimLink(true);
                        setTimeout(() => setCopiedClaimLink(false), 2500);
                      } catch (e) {
                        alert('Copia el texto del campo directamente.');
                      }
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0 1rem' }}
                  >
                    {copiedClaimLink ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                    {copiedClaimLink ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>

              {/* Action Buttons: WhatsApp & Preview */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <a
                  href={`https://wa.me/${cleanPhone.replace('+', '')}?text=${encodeURIComponent(whatsappMsg)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn"
                  style={{
                    background: '#25D366',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.75rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  <MessageCircle size={18} /> Enviar Propuesta por WhatsApp
                </a>

                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-outline"
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      padding: '0.6rem',
                      fontSize: '0.8rem',
                      textDecoration: 'none'
                    }}
                  >
                    <ExternalLink size={14} /> Ver Propuesta Pública
                  </a>

                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => handleRegenerateClaimToken(claimModalTenant.id)}
                    style={{
                      fontSize: '0.8rem',
                      padding: '0.6rem 0.8rem'
                    }}
                    title="Generar un nuevo token si el anterior fue compartido por error"
                  >
                    Regenerar Token
                  </button>
                </div>

                {/* Open QR Poster for Physical Handout / Print */}
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setQrPosterTenant(claimModalTenant)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.75rem',
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    background: 'rgba(139, 92, 246, 0.1)',
                    color: '#c4b5fd',
                    borderColor: 'rgba(139, 92, 246, 0.4)',
                    borderRadius: 'var(--radius-sm)'
                  }}
                >
                  <QrCode size={18} /> 🖨️ Imprimir Cartel con Código QR del Local
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem', borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setClaimModalTenant(null)}
                  className="btn btn-outline"
                  style={{ minWidth: '100px' }}
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Printable QR Code Poster Modal */}
      {qrPosterTenant && (
        <BusinessQrPosterModal
          tenant={qrPosterTenant}
          onClose={() => setQrPosterTenant(null)}
        />
      )}
    </div>
  );
};
