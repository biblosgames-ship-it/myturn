import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { User, LayoutDashboard, Menu, X, Phone, LogOut, Loader2, Sparkles, Rocket } from 'lucide-react';
import { ClientView } from './components/ClientView';
import { ClientAuth } from './components/ClientAuth';
import { BarberAuth } from './components/BarberAuth';
import { PwaInstallBanner, isAppInstalledStandalone } from './components/PwaInstallBanner';
import { supabase } from './lib/supabase';
import { isGlobalAdminEmail } from './lib/adminConfig';

// Code-splitting helper that auto-recovers once if a stale PWA cache requests an outdated chunk hash
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      const isChunkError =
        msg.includes('failed to fetch dynamically imported module') ||
        msg.includes('importing a module script failed') ||
        msg.includes('loading chunk');
      const last = Number(sessionStorage.getItem('myturn_chunk_reload_at') || '0');
      if (isChunkError && Date.now() - last > 15000) {
        sessionStorage.setItem('myturn_chunk_reload_at', String(Date.now()));
        if ('caches' in window) {
          const keys = await caches.keys().catch(() => []);
          await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
        }
        window.location.reload();
      }
      throw err;
    }
  });
}

// Code-splitting: Lazy load heavy admin, landing & guided onboarding views
const BarberDashboard = lazyWithRetry(() => import('./components/BarberDashboard').then(m => ({ default: m.BarberDashboard })));
const SuperAdminDashboard = lazyWithRetry(() => import('./components/SuperAdminDashboard').then(m => ({ default: m.SuperAdminDashboard })));
const PasswordReset = lazyWithRetry(() => import('./components/PasswordReset').then(m => ({ default: m.PasswordReset })));
const BusinessClaimModal = lazyWithRetry(() => import('./components/BusinessClaimModal').then(m => ({ default: m.BusinessClaimModal })));
const BusinessLandingPage = lazyWithRetry(() => import('./components/BusinessLandingPage').then(m => ({ default: m.BusinessLandingPage })));
const GuidedBusinessSetup = lazyWithRetry(() => import('./components/GuidedBusinessSetup').then(m => ({ default: m.GuidedBusinessSetup })));

type AppView =
  | 'landing'
  | 'business_landing'
  | 'guided_setup'
  | 'barber'
  | 'client'
  | 'superadmin'
  | 'barber_login'
  | 'superadmin_login'
  | 'reset_password';

const LANDING_PATHS = ['para-negocios', 'negocios', 'landing', 'demo'];
const SETUP_PATHS = ['empezar', 'crear-negocio'];

function App() {
  const [view, setView] = useState<AppView>('landing');
  const viewRef = useRef<AppView>('landing');
  const activeUserIdRef = useRef<string | null>(null);
  const initialRouteDoneRef = useRef<boolean>(false);
  const [tenant, setTenant] = useState<{ id: string, name: string } | null>(null);
  const [setupPrefill, setSetupPrefill] = useState<{ businessName?: string; nicheId?: string }>({});
  const [activeClaimToken, setActiveClaimToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const urlToken = new URLSearchParams(window.location.search).get('claim');
    if (urlToken) return urlToken;
    return localStorage.getItem('myturn_pending_claim_token');
  });
  const [staffInviteEmail, setStaffInviteEmail] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('staff_invite') === '1') {
      const em = (params.get('email') || '').trim().toLowerCase();
      return em || '';
    }
    return null;
  });

  const [loading, setLoading] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<any>(() =>
    typeof window !== 'undefined' ? (window as any).__deferredInstallPrompt || null : null
  );
  const [showInstallBanner, setShowInstallBanner] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean((window as any).__deferredInstallPrompt) : false
  );
  const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);
  const [user, setUser] = useState<any>(null);
  const [showClientAuthModal, setShowClientAuthModal] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [editData, setEditData] = useState({ full_name: '', phone: '' });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [showRetry, setShowRetry] = useState(false);

  useEffect(() => {
    let timer: any;
    if (loading) {
      timer = setTimeout(() => setShowRetry(true), 5000);
    } else {
      setShowRetry(false);
    }
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isSmallScreen = windowWidth < 480;

  // PWA Install prompt capture (supports both early head capture and runtime events)
  useEffect(() => {
    if ((window as any).__deferredInstallPrompt) {
      setInstallPrompt((window as any).__deferredInstallPrompt);
      setShowInstallBanner(true);
    }
    const handler = (e: any) => {
      e.preventDefault();
      (window as any).__deferredInstallPrompt = e;
      setInstallPrompt(e);
      setShowInstallBanner(true);
    };
    const onInstalled = () => {
      (window as any).__deferredInstallPrompt = null;
      setInstallPrompt(null);
      setShowInstallBanner(false);
    };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    const activePrompt = installPrompt || (window as any).__deferredInstallPrompt;
    if (!activePrompt) {
      setShowInstallGuideModal(true);
      setIsMenuOpen(false);
      return;
    }
    activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === 'accepted') {
      (window as any).__deferredInstallPrompt = null;
      setInstallPrompt(null);
      setShowInstallBanner(false);
    }
  };

  const handleSetView = (newView: AppView) => {
    viewRef.current = newView;
    setView(newView);
    if (newView === 'barber' || newView === 'superadmin' || newView === 'client') {
      localStorage.setItem('myturn_last_view', newView);
    }
    if (typeof window !== 'undefined') {
      const currentPath = window.location.pathname.replace(/^\/|\/$/g, '');
      if (newView === 'business_landing' && !LANDING_PATHS.includes(currentPath)) {
        window.history.pushState({}, '', '/para-negocios');
      } else if (newView === 'guided_setup' && !SETUP_PATHS.includes(currentPath)) {
        window.history.pushState({}, '', '/empezar');
      } else if (
        (newView === 'client' ||
          newView === 'landing' ||
          newView === 'barber' ||
          newView === 'superadmin' ||
          newView === 'barber_login' ||
          newView === 'superadmin_login') &&
        (LANDING_PATHS.includes(currentPath) || SETUP_PATHS.includes(currentPath))
      ) {
        window.history.pushState({}, '', '/');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const openGuidedSetup = (prefill?: { businessName?: string; nicheId?: string }) => {
    if (prefill) setSetupPrefill(prefill);
    setIsMenuOpen(false);
    handleSetView('guided_setup');
  };

  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // 1. Initial State from LocalStorage & Popstate Sync
  useEffect(() => {
    const syncRouteFromUrl = () => {
      const path = window.location.pathname.replace(/^\/|\/$/g, '').toLowerCase();
      if (LANDING_PATHS.includes(path)) {
        setView('business_landing');
        return;
      }
      if (SETUP_PATHS.includes(path)) {
        setView('guided_setup');
        return;
      }
      if (!path) {
        setTenant(null);
        setView('client');
      }
    };

    const path = window.location.pathname.replace(/^\/|\/$/g, '').toLowerCase();
    if (LANDING_PATHS.includes(path)) {
      setView('business_landing');
    } else if (SETUP_PATHS.includes(path)) {
      setView('guided_setup');
    } else {
      const savedView = localStorage.getItem('myturn_last_view');
      // Never pre-mount 'superadmin' from localStorage before auth confirms isGlobalAdminEmail
      if (savedView === 'client') {
        setView('client');
      }
    }

    window.addEventListener('popstate', syncRouteFromUrl);
    return () => window.removeEventListener('popstate', syncRouteFromUrl);
  }, []);

  // 2. Real Auth Check & Routing
  useEffect(() => {
    const initialPath = window.location.pathname.replace(/^\/|\/$/g, '');
    const initialLowerPath = initialPath.toLowerCase();
    if (initialLowerPath === 'reset-password') {
      viewRef.current = 'reset_password';
      setView('reset_password');
      setLoading(false);
      return;
    }

    if (LANDING_PATHS.includes(initialLowerPath)) {
      viewRef.current = 'business_landing';
      setView('business_landing');
    } else if (SETUP_PATHS.includes(initialLowerPath)) {
      viewRef.current = 'guided_setup';
      setView('guided_setup');
    } else if (initialPath && initialPath !== '') {
      setTenant({ id: initialPath, name: '' });
      viewRef.current = 'client';
      setView('client');
    }

    const routeSession = async (session: any, event?: string) => {
      // Always read the LIVE URL path (never stale mount closure)
      const currentPath = window.location.pathname.replace(/^\/|\/$/g, '');
      const currentLowerPath = currentPath.toLowerCase();
      const isCurrentLandingRoute = LANDING_PATHS.includes(currentLowerPath);
      const isCurrentSetupRoute = SETUP_PATHS.includes(currentLowerPath);
      const isCurrentReservedRoute = isCurrentLandingRoute || isCurrentSetupRoute;

      if (!session?.user) {
        activeUserIdRef.current = null;
        initialRouteDoneRef.current = true;
        const params = new URLSearchParams(window.location.search);
        const barberId = params.get('barber');
        const isStaffInvite = params.get('staff_invite') === '1';
        if (isStaffInvite) {
          const em = (params.get('email') || '').trim().toLowerCase();
          setStaffInviteEmail(em || '');
          viewRef.current = 'barber_login';
          setView('barber_login');
        } else if (barberId) {
          setTenant({ id: barberId, name: '' });
          viewRef.current = 'client';
          setView('client');
        } else if (isCurrentLandingRoute || viewRef.current === 'business_landing') {
          viewRef.current = 'business_landing';
          setView('business_landing');
        } else if (isCurrentSetupRoute || viewRef.current === 'guided_setup') {
          viewRef.current = 'guided_setup';
          setView('guided_setup');
        } else if (!currentPath && localStorage.getItem('myturn_last_view') === 'landing') {
          viewRef.current = 'landing';
          setView('landing');
        }
        setLoading(false);
        return;
      }

      setUser(session.user);
      setEditData({
        full_name: session.user.user_metadata?.full_name || '',
        phone: session.user.phone || ''
      });

      const userEmail = session.user.email?.toLowerCase().trim() || '';
      const isGlobalAdmin = isGlobalAdminEmail(userEmail);
      const isGuidedSetupPending = localStorage.getItem('myturn_guided_setup_pending') === 'true';
      const isBarberRegistration = localStorage.getItem('myturn_pending_barber_setup') === 'true';
      const savedView = localStorage.getItem('myturn_last_view');

      // Guard: Never hijack the active view on background token refresh, metadata update,
      // or Supabase re-emitting SIGNED_IN/INITIAL_SESSION on tab focus / app switch for the same user.
      const isBackgroundRefreshEvent = event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED';
      const isSameUserRefocus =
        initialRouteDoneRef.current &&
        activeUserIdRef.current === session.user.id &&
        !isGuidedSetupPending &&
        !isBarberRegistration;

      if (isBackgroundRefreshEvent || isSameUserRefocus) {
        activeUserIdRef.current = session.user.id;
        setLoading(false);
        return;
      }

      activeUserIdRef.current = session.user.id;
      initialRouteDoneRef.current = true;

      // 0. Guided Setup Wizard Return or Active Wizard (never kick user out while creating a business)
      if (isGuidedSetupPending || isCurrentSetupRoute || viewRef.current === 'guided_setup') {
        localStorage.removeItem('myturn_pending_barber_setup');
        viewRef.current = 'guided_setup';
        setView('guided_setup');
        setLoading(false);
        return;
      }

      // 0b. Direct Staff Invite Link (?staff_invite=1&email=...)
      const liveParams = new URLSearchParams(window.location.search);
      const isStaffInviteUrl = liveParams.get('staff_invite') === '1';
      const invitedEmailFromUrl = (liveParams.get('email') || '').trim().toLowerCase();
      if (isStaffInviteUrl) {
        if (invitedEmailFromUrl && userEmail && invitedEmailFromUrl !== userEmail) {
          // Signed in with a different account (e.g. owner testing the invite link) — show switch prompt
          setStaffInviteEmail(invitedEmailFromUrl);
          viewRef.current = 'barber_login';
          setView('barber_login');
          setLoading(false);
          return;
        }
        // Matching account or generic staff invite: clean URL and proceed straight into membership sync
        setStaffInviteEmail(null);
        window.history.replaceState({}, '', '/');
      }

      // If user explicitly navigated to /para-negocios (and is NOT actively signing in via barber_login), respect that view
      if (
        (isCurrentReservedRoute || viewRef.current === 'business_landing') &&
        viewRef.current !== 'barber_login' &&
        viewRef.current !== 'barber' &&
        event !== 'SIGNED_IN'
      ) {
        const nextView = isCurrentSetupRoute ? 'guided_setup' : 'business_landing';
        viewRef.current = nextView;
        setView(nextView);
        setLoading(false);
        return;
      }

      // 1. Explicit Barber / Business Registration (Server-verified RPC)
      if (isBarberRegistration) {
        localStorage.removeItem('myturn_pending_barber_setup');
        const rawName = session.user.user_metadata?.full_name 
          ? `Barbería de ${session.user.user_metadata.full_name.split(' ')[0]}`
          : 'Mi Negocio';
        const baseSlug = rawName.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-');

        try {
          const { data: newTenantId } = await supabase.rpc('provision_my_business', {
            p_name: rawName,
            p_slug: baseSlug,
            p_industry: 'General',
            p_category: 'Belleza',
            p_professional_name: session.user.user_metadata?.full_name || 'Propietario',
            p_phone: session.user.phone || null
          });
          if (newTenantId) {
            setTenant({ id: newTenantId as string, name: rawName });
          }
        } catch (err) {
          console.error('Business provisioning error:', err);
        }

        handleSetView('barber');
        setLoading(false);
        return;
      }

      // 2. Global Admin Normal Login (Verified by authorized JWT email)
      if (isGlobalAdmin) {
        if (savedView === 'barber') {
          handleSetView('barber');
        } else {
          handleSetView('superadmin');
        }
        setLoading(false);
        try {
          supabase.rpc('sync_my_business_membership').then();
        } catch (e) {
          console.error('Admin sync error:', e);
        }
        return;
      }

      // 3. Regular users — server-verified membership resolution (never mutates role/tenant from client)
      try {
        let userData: { role?: string | null; tenant_id?: string | null; tenant_name?: string | null; tenant_slug?: string | null } | null = null;

        const { data: synced, error: syncErr } = await supabase.rpc('sync_my_business_membership');
        if (!syncErr && synced) {
          userData = synced as any;
        } else {
          // Graceful fallback if v66 RPC not yet applied
          const { data: fallbackUser } = await supabase
            .from('users')
            .select('role, tenant_id')
            .eq('id', session.user.id)
            .maybeSingle();
          userData = fallbackUser;
        }

        if (userData?.tenant_slug) {
          localStorage.setItem('myturn_active_business_slug', userData.tenant_slug);
        }

        const resolvedRole = (userData?.role || 'client').toLowerCase();
        const hasBusinessRole =
          Boolean(userData?.tenant_id) &&
          ['owner', 'barber', 'staff', 'receptionist'].includes(resolvedRole);

        if (hasBusinessRole) {
          if (userData?.tenant_id && (!currentPath || isCurrentReservedRoute)) {
            setTenant({ id: userData.tenant_id, name: userData.tenant_name || '' });
          }
          if (!currentPath || isCurrentReservedRoute) {
            localStorage.setItem('myturn_last_view', 'barber');
            handleSetView('barber');
          }
        } else {
          const savedSlug = localStorage.getItem('myturn_active_business_slug');
          if (!currentPath && savedView === 'client' && savedSlug) {
            setTenant({ id: savedSlug, name: '' });
            handleSetView('client');
          } else if (!currentPath) {
            handleSetView('landing');
          }
        }
      } catch (err) {
        console.error('Routing processing error:', err);
        if (!currentPath) {
          handleSetView('landing');
        }
      } finally {
        setLoading(false);
      }
    };

    // 1. Initial check
    supabase.auth.getSession().then(({ data: { session } }) => {
      routeSession(session, 'INITIAL_SESSION');
    }).catch((err) => {
      console.error('Session get error:', err);
      setLoading(false);
    });

    // 2. Auth listener for real-time changes and OAuth redirects
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: string, session: any) => {
      if (session?.user) {
        routeSession(session, event);
      } else {
        activeUserIdRef.current = null;
        setUser(null);
        if (event === 'SIGNED_OUT') {
          localStorage.removeItem('myturn_last_view');
          const currentLowerPath = window.location.pathname.replace(/^\/|\/$/g, '').toLowerCase();
          if (!LANDING_PATHS.includes(currentLowerPath) && !SETUP_PATHS.includes(currentLowerPath)) {
            handleSetView('landing');
          }
        }
        setLoading(false);
      }
    });

    const timeoutId = setTimeout(() => {
      setLoading(false);
    }, 8000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timeoutId);
    };
  }, []);

  const handleUpdateProfile = async () => {
    if (!user) return;
    setProfileLoading(true);
    setProfileError('');
    try {
      const { error } = await supabase.from('users').update({
        full_name: editData.full_name,
        phone: editData.phone
      }).eq('id', user.id);

      if (error) throw error;
      
      // Update auth metadata too
      await supabase.auth.updateUser({
        data: { full_name: editData.full_name }
      });

      setShowProfileEditor(false);
      alert('Perfil actualizado correctamente');
    } catch (err: any) {
      setProfileError(err.message || 'Error al actualizar');
    } finally {
      setProfileLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ 
        height: '100vh', 
        display: 'flex', 
        flexDirection: 'column',
        alignItems: 'center', 
        justifyContent: 'center', 
        background: '#000',
        gap: '2rem',
        padding: '2rem',
        textAlign: 'center'
      }}>
        <div style={{ animation: 'logoEntrance 1s cubic-bezier(0.2, 0.8, 0.2, 1) forwards' }}>
          <img 
            src="/logo-inicio-v6.png" 
            alt="Mi Turno" 
            style={{ 
              height: '140px', 
              filter: 'drop-shadow(0 0 20px rgba(245,158,11,0.2))',
              animation: 'pulse 2s infinite ease-in-out',
              display: 'block'
            }} 
          />
        </div>
        {showRetry && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center' }}>
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9rem' }}>La conexión está tardando más de lo habitual...</p>
            <button 
              onClick={() => window.location.reload()}
              className="btn btn-primary"
              style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}
            >
              🔄 REINTENTAR CARGA
            </button>
          </div>
        )}
      </div>
    );
  }

  const renderView = () => {
    switch (view) {
      case 'business_landing':
        return (
          <BusinessLandingPage
            onStartFreeTrial={(prefill) => openGuidedSetup(prefill)}
            onLoginExisting={() => handleSetView('barber_login')}
            onViewDirectory={() => {
              setTenant(null);
              handleSetView('client');
            }}
          />
        );
      case 'guided_setup':
        return (
          <GuidedBusinessSetup
            initialBusinessName={setupPrefill.businessName}
            initialNicheId={setupPrefill.nicheId}
            onComplete={(tid) => {
              if (tid) {
                setTenant({ id: tid, name: '' });
                if (isGlobalAdminEmail(user?.email)) {
                  localStorage.setItem('myturn_superadmin_selected_tenant', tid);
                }
              }
              handleSetView('barber');
            }}
            onBackToLanding={() => handleSetView('business_landing')}
            onSwitchToLogin={() => handleSetView('barber_login')}
          />
        );
      case 'superadmin':
        if (!user || !isGlobalAdminEmail(user.email)) {
          return <BarberAuth isSuperAdmin onSuccess={() => handleSetView('superadmin')} />;
        }
        return <SuperAdminDashboard onSwitchToBarber={(tid) => {
          if (tid) {
            setTenant({ id: tid, name: '' });
          }
          handleSetView('barber');
        }} />;
      case 'superadmin_login':
        return <BarberAuth isSuperAdmin onSuccess={() => handleSetView('superadmin')} />;
      case 'barber_login':
        return (
          <BarberAuth
            staffInviteEmail={staffInviteEmail}
            currentSignedInEmail={user?.email || null}
            onSwitchAccount={async () => {
              await supabase.auth.signOut();
              setUser(null);
            }}
            onSuccess={() => {
              setStaffInviteEmail(null);
              if (typeof window !== 'undefined' && window.location.search.includes('staff_invite')) {
                window.history.replaceState({}, '', '/');
              }
              handleSetView('barber');
            }}
            onStartGuidedSetup={() => openGuidedSetup()}
          />
        );
      case 'barber':
        if (!user) {
          return (
            <BarberAuth
              onSuccess={() => handleSetView('barber')}
              onStartGuidedSetup={() => openGuidedSetup()}
            />
          );
        }
        return (
          <BarberDashboard
            key={tenant?.id || 'default-barber'}
            initialTenantId={tenant?.id || null}
            onSwitchToAdmin={() => handleSetView('superadmin')}
          />
        );
      case 'client': 
        return (
          <ClientView
            initialSlug={tenant?.id}
            onOpenBusinessLanding={() => handleSetView('business_landing')}
          />
        );
      case 'reset_password':
        return <PasswordReset onComplete={() => setView('client')} />;
      default: 
        return (
          <ClientView
            initialSlug={tenant?.id}
            onOpenBusinessLanding={() => handleSetView('business_landing')}
          />
        );
    }
  };

  return (
    <div className="app-container">
       <header className="no-print">
        <div className="logo" onClick={() => { setTenant(null); handleSetView('client'); setIsMenuOpen(false); }} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <img src="/logo-minurno-5.png" alt="Mi Turno Logo" style={{ height: '32px', width: 'auto' }} />
          <span style={{ letterSpacing: '2px', fontWeight: 900 }}>MI TURNO</span>
        </div>
        
        <nav style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {showInstallBanner && (
            <button 
              onClick={handleInstall}
              className="btn btn-primary hide-on-mobile"
              style={{ padding: '0.4rem 0.85rem', fontSize: '0.75rem', fontWeight: 800, gap: '0.4rem', border: 'none' }}
            >
              📲 Instalar App
            </button>
          )}
          <button
            type="button"
            onClick={() => { handleSetView('business_landing'); setIsMenuOpen(false); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: isSmallScreen ? '0.38rem 0.65rem' : '0.42rem 0.85rem',
              borderRadius: 'var(--radius-full)',
              border: view === 'business_landing' ? '1px solid #f59e0b' : '1px solid rgba(245, 158, 11, 0.45)',
              background: view === 'business_landing' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(245, 158, 11, 0.08)',
              color: '#fbbf24',
              fontSize: isSmallScreen ? '0.72rem' : '0.78rem',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            <Sparkles size={13} />
            {isSmallScreen ? 'Negocios' : 'Para Negocios'}
          </button>
          <div 
            className="badge badge-success hide-on-mobile" 
            style={{ cursor: 'pointer', background: 'var(--primary)', color: 'black', fontSize: '0.8rem', padding: '0.42rem 0.75rem' }} 
            onClick={() => { setTenant(null); handleSetView('client'); setIsMenuOpen(false); }}
          >
            Agendar Turno
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                setShowClientAuthModal(true);
              }}
              className="btn btn-primary"
              style={{
                padding: isSmallScreen ? '0.38rem 0.72rem' : '0.42rem 0.95rem',
                fontSize: isSmallScreen ? '0.72rem' : '0.78rem',
                fontWeight: 900,
                borderRadius: 'var(--radius-full)',
                whiteSpace: 'nowrap'
              }}
            >
              Entrar
            </button>
          )}
          <button 
            className="btn btn-outline" 
            style={{ 
              padding: '0.4rem', 
              borderRadius: 'var(--radius-full)', 
              border: isSmallScreen ? 'none' : '1px solid var(--border)',
              zIndex: 10001,
              position: 'relative'
            }} 
            onClick={() => {
              console.log('Toggling menu:', !isMenuOpen);
              setIsMenuOpen(!isMenuOpen);
            }}
          >
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </nav>
      </header>

      {/* Mobile Menu Drawer */}
      {isMenuOpen && (
        <div 
          className="animate-fade-in"
          style={{ 
            position: 'fixed', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, 
            background: 'var(--background)', 
            zIndex: 9999, 
            display: 'flex', 
            flexDirection: 'column', 
            padding: 'calc(4.5rem + env(safe-area-inset-top, 0px)) 2rem calc(2rem + env(safe-area-inset-bottom, 0px))',
            gap: '1rem'
          }}
        >
          {/* Close button inside menu for redundancy */}
          <button 
            style={{ position: 'absolute', top: 'max(1rem, env(safe-area-inset-top, 0px))', right: '1rem', background: 'none', border: 'none', color: 'var(--text)' }}
            onClick={() => setIsMenuOpen(false)}
          >
            <X size={32} />
          </button>

          {/* Primary View Toggles (Visible only in menu on small screens) */}
          {isSmallScreen && (
            <>
              <button className="btn btn-primary" style={{ padding: '1rem', justifyContent: 'center', fontSize: '1rem' }} onClick={() => { setTenant(null); handleSetView('client'); setIsMenuOpen(false); }}>
                📅 VER NEGOCIOS Y AGENDAR
              </button>
              {!isAppInstalledStandalone() && (
                <button className="btn btn-outline" style={{ padding: '1rem', justifyContent: 'center', color: 'var(--primary)', borderColor: 'var(--primary)' }} onClick={handleInstall}>
                  📲 INSTALAR APLICACIÓN
                </button>
              )}
              <hr style={{ border: 'none', borderBottom: '1px solid var(--border)', margin: '0.5rem 0' }} />
            </>
          )}

          {/* High-Converting B2B Option in Menu */}
          <button
            className="btn"
            style={{
              justifyContent: 'flex-start',
              padding: '1.15rem 1.25rem',
              fontSize: '1.05rem',
              fontWeight: 800,
              background: 'linear-gradient(135deg, rgba(245,158,11,0.18), rgba(245,158,11,0.06))',
              border: '1.5px solid rgba(245,158,11,0.5)',
              color: '#fbbf24'
            }}
            onClick={() => { handleSetView('business_landing'); setIsMenuOpen(false); }}
          >
            <Rocket size={20} /> Tengo un Negocio (30 días gratis)
          </button>

          {user && (
            <button className="btn btn-outline" style={{ justifyContent: 'flex-start', padding: '1.25rem', fontSize: '1.1rem', fontWeight: 700, color: 'var(--primary)', borderColor: 'rgba(245,158,11,0.2)' }} onClick={() => { setShowProfileEditor(true); setIsMenuOpen(false); }}>
              <User size={20} /> Mi Perfil
            </button>
          )}
          <button className="btn btn-outline" style={{ justifyContent: 'flex-start', padding: '1.25rem', fontSize: '1.1rem', fontWeight: 700 }} onClick={() => { setTenant(null); handleSetView('client'); setIsMenuOpen(false); }}>
            <User size={20} /> Soy Cliente (Directorio)
          </button>
          <button className="btn btn-outline" style={{ justifyContent: 'flex-start', padding: '1.25rem', fontSize: '1.1rem', fontWeight: 700 }} onClick={() => { handleSetView('barber_login'); setIsMenuOpen(false); }}>
            <LayoutDashboard size={20} /> Soy Profesional (Entrar)
          </button>
          
          <div style={{ marginTop: 'auto', textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            MI TURNO v1.2.5 • SaaS
          </div>
        </div>
      )}

      <Suspense fallback={
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem' }}>
          <Loader2 className="animate-spin" size={36} color="var(--primary)" />
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>Cargando panel...</span>
        </div>
      }>
        {renderView()}
      </Suspense>

      {/* Business Claim / Direct Proposal Link Modal */}
      {activeClaimToken && (
        <Suspense fallback={null}>
          <BusinessClaimModal
            claimToken={activeClaimToken}
            onSuccess={(tenantId) => {
              localStorage.removeItem('myturn_pending_claim_token');
              localStorage.removeItem('myturn_claim_auto_complete');
              localStorage.removeItem('myturn_pending_claim_name');
              setActiveClaimToken(null);
              const url = new URL(window.location.href);
              url.searchParams.delete('claim');
              window.history.replaceState({}, '', url.toString());
              setTenant({ id: tenantId, name: '' });
              handleSetView('barber');
            }}
            onClose={() => {
              localStorage.removeItem('myturn_pending_claim_token');
              localStorage.removeItem('myturn_claim_auto_complete');
              localStorage.removeItem('myturn_pending_claim_name');
              setActiveClaimToken(null);
              const url = new URL(window.location.href);
              url.searchParams.delete('claim');
              window.history.replaceState({}, '', url.toString());
            }}
          />
        </Suspense>
      )}

      <footer className="no-print" style={{ 
        padding: '2rem 1.5rem calc(2rem + env(safe-area-inset-bottom, 0px))', 
        borderTop: '1px solid var(--border)', 
        textAlign: 'center',
        color: 'var(--text-muted)',
        marginTop: 'auto'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ fontSize: '0.875rem' }}>© 2026 Mi Turno • Tecnología Adaptativa</p>
          <button 
            onClick={() => handleSetView('superadmin_login')}
            style={{ 
              background: 'none', 
              border: 'none', 
              color: 'var(--text-muted)', 
              fontSize: '0.75rem', 
              cursor: 'pointer',
              textDecoration: 'underline',
              opacity: 0.5
            }}
          >
            Portal Administrativo (SaaS)
          </button>
        </div>
      </footer>

      {/* Client Login / Signup Modal (triggered from Header "Entrar" button) */}
      {showClientAuthModal && (
        <div
          onClick={() => setShowClientAuthModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10002,
            padding: '1rem'
          }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '420px' }}>
            <ClientAuth
              onSuccess={() => setShowClientAuthModal(false)}
              onClose={() => setShowClientAuthModal(false)}
            />
          </div>
        </div>
      )}

      {/* Profile Editor Modal */}
      {showProfileEditor && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1rem' }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '400px', padding: '2.5rem', background: 'var(--surface)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 900, margin: 0 }}>Editar Perfil</h3>
              <button onClick={() => setShowProfileEditor(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={24} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>NOMBRE COMPLETO</label>
                <div style={{ position: 'relative' }}>
                  <User style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                  <input 
                    type="text" 
                    value={editData.full_name}
                    onChange={(e) => setEditData({...editData, full_name: e.target.value})}
                    style={{ width: '100%', padding: '0.8rem 1rem 0.8rem 2.75rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>TELÉFONO</label>
                <div style={{ position: 'relative' }}>
                  <Phone style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={18} />
                  <input 
                    type="tel" 
                    value={editData.phone}
                    onChange={(e) => setEditData({...editData, phone: e.target.value})}
                    style={{ width: '100%', padding: '0.8rem 1rem 0.8rem 2.75rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  />
                </div>
              </div>
              
              {profileError && (
                <p style={{ color: '#ef4444', fontSize: '0.8rem', textAlign: 'center', margin: 0 }}>{profileError}</p>
              )}

              <button 
                onClick={handleUpdateProfile}
                disabled={profileLoading}
                className="btn btn-primary" 
                style={{ width: '100%', padding: '1rem', fontWeight: 900, marginTop: '1rem' }}
              >
                {profileLoading ? 'Guardando...' : 'GUARDAR CAMBIOS'}
              </button>

              <button 
                onClick={async () => {
                  await supabase.auth.signOut();
                  window.location.href = '/';
                }}
                className="btn btn-outline" 
                style={{ width: '100%', padding: '0.8rem', borderRadius: '12px', color: '#ef4444', borderColor: 'rgba(239,68,68,0.1)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '0.5rem' }}
              >
                <LogOut size={16} />
                <span style={{ fontWeight: 800 }}>CERRAR SESIÓN</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <PwaInstallBanner
        installPrompt={installPrompt}
        onTriggerNativeInstall={handleInstall}
        guideOpenExternal={showInstallGuideModal}
        onCloseGuideExternal={() => setShowInstallGuideModal(false)}
      />
    </div>
  );
}

export default App;
