import React, { useState, useEffect, Suspense, lazy } from 'react';
import { User, LayoutDashboard, Menu, X, Phone, LogOut, Loader2, Sparkles, Rocket } from 'lucide-react';
import { ClientView } from './components/ClientView';
import { BarberAuth } from './components/BarberAuth';
import { supabase } from './lib/supabase';
import { isGlobalAdminEmail } from './lib/adminConfig';

// Code-splitting: Lazy load heavy admin, landing & guided onboarding views
const BarberDashboard = lazy(() => import('./components/BarberDashboard').then(m => ({ default: m.BarberDashboard })));
const SuperAdminDashboard = lazy(() => import('./components/SuperAdminDashboard').then(m => ({ default: m.SuperAdminDashboard })));
const PasswordReset = lazy(() => import('./components/PasswordReset').then(m => ({ default: m.PasswordReset })));
const BusinessClaimModal = lazy(() => import('./components/BusinessClaimModal').then(m => ({ default: m.BusinessClaimModal })));
const BusinessLandingPage = lazy(() => import('./components/BusinessLandingPage').then(m => ({ default: m.BusinessLandingPage })));
const GuidedBusinessSetup = lazy(() => import('./components/GuidedBusinessSetup').then(m => ({ default: m.GuidedBusinessSetup })));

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
  const [tenant, setTenant] = useState<{ id: string, name: string } | null>(null);
  const [setupPrefill, setSetupPrefill] = useState<{ businessName?: string; nicheId?: string }>({});
  const [activeClaimToken, setActiveClaimToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('claim');
  });

  const [loading, setLoading] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);
  const [user, setUser] = useState<any>(null);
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

  // PWA Install prompt capture
  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
      setShowInstallBanner(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
      setShowInstallBanner(false);
    }
  };

  const handleSetView = (newView: AppView) => {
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
        (newView === 'client' || newView === 'landing' || newView === 'barber') &&
        (LANDING_PATHS.includes(currentPath) || SETUP_PATHS.includes(currentPath))
      ) {
        window.history.pushState({}, '', '/');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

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
      if (savedView === 'barber' || savedView === 'superadmin' || savedView === 'client') {
        setView(savedView as AppView);
      }
    }

    window.addEventListener('popstate', syncRouteFromUrl);
    return () => window.removeEventListener('popstate', syncRouteFromUrl);
  }, []);

  // 2. Real Auth Check & Routing
  useEffect(() => {
    const path = window.location.pathname.replace(/^\/|\/$/g, '');
    const lowerPath = path.toLowerCase();
    if (lowerPath === 'reset-password') {
      setView('reset_password');
      setLoading(false);
      return;
    }

    const isReservedPublicRoute = LANDING_PATHS.includes(lowerPath) || SETUP_PATHS.includes(lowerPath);
    if (LANDING_PATHS.includes(lowerPath)) {
      setView('business_landing');
    } else if (SETUP_PATHS.includes(lowerPath)) {
      setView('guided_setup');
    } else if (path && path !== '') {
      setTenant({ id: path, name: '' });
      setView('client');
    }

    const routeSession = async (session: any) => {
      if (!session?.user) {
        const params = new URLSearchParams(window.location.search);
        const barberId = params.get('barber');
        if (barberId) {
          setTenant({ id: barberId, name: '' });
          setView('client');
        } else if (LANDING_PATHS.includes(lowerPath)) {
          setView('business_landing');
        } else if (SETUP_PATHS.includes(lowerPath)) {
          setView('guided_setup');
        } else if (!path && localStorage.getItem('myturn_last_view') === 'landing') {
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

      // 0. Guided Setup Wizard Return (e.g., right after Google OAuth signup)
      if (isGuidedSetupPending) {
        localStorage.removeItem('myturn_pending_barber_setup');
        setView('guided_setup');
        setLoading(false);
        return;
      }

      // If user explicitly navigated to /para-negocios or /empezar, respect that view
      if (isReservedPublicRoute) {
        setView(LANDING_PATHS.includes(lowerPath) ? 'business_landing' : 'guided_setup');
        setLoading(false);
        return;
      }

      // 1. Explicit Barber / Business Registration (Takes top priority)
      if (isBarberRegistration) {
        localStorage.removeItem('myturn_pending_barber_setup');
        const rawName = session.user.user_metadata?.full_name 
          ? `Barbería de ${session.user.user_metadata.full_name.split(' ')[0]}`
          : 'Mi Negocio';
        const baseSlug = rawName.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-');
        const uniqueSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;

        let newTenantId: string | null = null;
        try {
          const { data: tData, error: tErr } = await supabase.from('tenants').insert({
            name: rawName,
            slug: uniqueSlug,
            industry: 'General',
            plan_id: 'Free',
            expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            owner: session.user.email
          }).select().single();

          if (tData) {
            newTenantId = tData.id;
          } else {
            console.error("Error creating tenant:", tErr);
            const { data: fallbackT } = await supabase.from('tenants').insert({
              name: rawName,
              slug: uniqueSlug,
              plan_id: 'Free',
              expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            }).select().single();
            if (fallbackT) newTenantId = fallbackT.id;
          }
        } catch (err) {
          console.error("Tenant creation error:", err);
        }

        const roleToSet = isGlobalAdmin ? 'superadmin' : 'owner';
        try {
          await supabase.from('users').upsert({
            id: session.user.id,
            role: roleToSet,
            tenant_id: newTenantId,
            full_name: session.user.user_metadata?.full_name || 'Propietario',
            phone: session.user.phone || null
          });
        } catch (err) {
          console.error("User upsert error:", err);
        }

        if (newTenantId) {
          setTenant({ id: newTenantId, name: rawName });
        }
        handleSetView('barber');
        setLoading(false);
        return;
      }

      // 2. Global Admin Normal Login (portal or direct)
      if (isGlobalAdmin) {
        if (savedView === 'barber') {
          handleSetView('barber');
        } else {
          handleSetView('superadmin');
        }
        setLoading(false);
        try {
          supabase.from('users').upsert({
            id: session.user.id,
            role: 'superadmin',
            full_name: session.user.user_metadata?.full_name || 'Super Admin',
            phone: session.user.phone || null
          }).then();
        } catch (e) {
          console.error("Async upsert error:", e);
        }
        return;
      }

      // 3. Regular users
      try {
        let { data: userData, error: fetchError } = await supabase
          .from('users')
          .select('role, tenant_id')
          .eq('id', session.user.id)
          .maybeSingle();

        if (fetchError) console.error('Error fetching user data:', fetchError);

        // Check if there is an unlinked business assigned to this email!
        const cleanUserEmail = (session.user.email || '').toLowerCase().trim();
        if (cleanUserEmail && (!userData || !userData.tenant_id || userData.role === 'client')) {
          try {
            let matchedTenant = null;

            // Attempt 1: check owner_email
            const { data: tEmailData } = await supabase
              .from('tenants')
              .select('id, name, slug')
              .ilike('owner_email', cleanUserEmail)
              .limit(1);

            if (tEmailData && tEmailData.length > 0) {
              matchedTenant = tEmailData[0];
            } else {
              // Attempt 2: check owner
              const { data: tOwnerData } = await supabase
                .from('tenants')
                .select('id, name, slug')
                .ilike('owner', cleanUserEmail)
                .limit(1);
              if (tOwnerData && tOwnerData.length > 0) {
                matchedTenant = tOwnerData[0];
              }
            }

            if (matchedTenant) {
              const { data: linkedUser } = await supabase.from('users').upsert({
                id: session.user.id,
                tenant_id: matchedTenant.id,
                role: 'owner',
                full_name: session.user.user_metadata?.full_name || 'Propietario',
                phone: session.user.phone || null
              }).select().single();

              if (linkedUser) {
                userData = linkedUser;
                setTenant({ id: matchedTenant.id, name: matchedTenant.name });
                if (matchedTenant.slug) localStorage.setItem('myturn_active_business_slug', matchedTenant.slug);
                localStorage.setItem('myturn_last_view', 'barber');
                handleSetView('barber');
                setLoading(false);
                return;
              }
            } else {
              // Attempt 3: check invited staff_members (independent Professional or Receptionist/Secretary)
              const { data: staffMatches } = await supabase
                .from('staff_members')
                .select('id, tenant_id, name, access_role, user_id')
                .ilike('email', cleanUserEmail)
                .limit(1);

              if (staffMatches && staffMatches.length > 0) {
                const matchedStaff = staffMatches[0] as any;
                const assignedRole = matchedStaff.access_role === 'receptionist' ? 'receptionist' : 'staff';

                if (!matchedStaff.user_id) {
                  await supabase
                    .from('staff_members')
                    .update({ user_id: session.user.id })
                    .eq('id', matchedStaff.id);
                }

                const { data: linkedStaffUser } = await supabase
                  .from('users')
                  .upsert({
                    id: session.user.id,
                    tenant_id: matchedStaff.tenant_id,
                    role: assignedRole,
                    full_name: matchedStaff.name || session.user.user_metadata?.full_name || 'Profesional',
                    phone: session.user.phone || null
                  })
                  .select()
                  .single();

                if (linkedStaffUser) {
                  userData = linkedStaffUser;
                  const { data: staffTenant } = await supabase
                    .from('tenants')
                    .select('id, name, slug')
                    .eq('id', matchedStaff.tenant_id)
                    .maybeSingle();

                  setTenant({ id: matchedStaff.tenant_id, name: staffTenant?.name || '' });
                  if (staffTenant?.slug) localStorage.setItem('myturn_active_business_slug', staffTenant.slug);
                  localStorage.setItem('myturn_last_view', 'barber');
                  handleSetView('barber');
                  setLoading(false);
                  return;
                }
              }
            }
          } catch (autoLinkErr) {
            console.warn('Auto-link check notice:', autoLinkErr);
          }
        }

        // If user document is missing and they entered from barber view, auto-provision business
        if (!userData) {
          if (savedView === 'barber') {
            const rawName = `Negocio de ${session.user.user_metadata?.full_name?.split(' ')[0] || 'Propietario'}`;
            const baseSlug = rawName.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-');
            const uniqueSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;
            
            let newTenantId = null;
            const autoTenantPayload: any = {
              name: rawName,
              slug: uniqueSlug,
              industry: 'General',
              plan_id: 'Free',
              expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
              professional_name: session.user.user_metadata?.full_name || 'Propietario'
            };
            let { data: tData, error: tErr } = await supabase.from('tenants').insert({
              ...autoTenantPayload,
              owner: session.user.email,
              owner_email: session.user.email
            }).select().single();

            if (tErr && (tErr.message?.includes("'owner'") || tErr.code === 'PGRST204')) {
              const retry = await supabase.from('tenants').insert(autoTenantPayload).select().single();
              tData = retry.data;
            }

            if (tData) newTenantId = tData.id;

            const { data: newUser } = await supabase.from('users').upsert({
              id: session.user.id,
              role: 'owner',
              tenant_id: newTenantId,
              full_name: session.user.user_metadata?.full_name || 'Propietario',
              phone: session.user.phone || null
            }).select().single();
            userData = newUser;
          } else {
            const { data: newUser } = await supabase.from('users').upsert({
              id: session.user.id,
              role: 'client',
              tenant_id: null,
              full_name: session.user.user_metadata?.full_name || 'Cliente',
              phone: session.user.phone || null
            }).select().single();
            userData = newUser;
          }
        }

        if (userData) {
          if (userData.role === 'superadmin' || userData.role === 'admin') {
            if (savedView === 'barber' && userData.tenant_id) {
              if (!path) handleSetView('barber');
            } else {
              handleSetView('superadmin');
            }
          } else if (
            userData.role === 'owner' ||
            userData.role === 'barber' ||
            userData.role === 'staff' ||
            userData.role === 'receptionist' ||
            savedView === 'barber'
          ) {
            if (!path) handleSetView('barber');
          } else if (userData.role === 'client') {
            const savedSlug = localStorage.getItem('myturn_active_business_slug');
            if (!path && savedView === 'client' && savedSlug) {
              setTenant({ id: savedSlug, name: '' });
              handleSetView('client');
            } else if (!path) {
              handleSetView('landing');
            }
          } else {
            if (!path) handleSetView('barber');
          }

          if (userData.tenant_id && !path) {
            setTenant({ id: userData.tenant_id, name: '' });
          }
        } else {
          if (savedView === 'barber') {
            handleSetView('barber');
          } else {
            handleSetView('landing');
          }
        }
      } catch (err) {
        console.error('Routing processing error:', err);
        if (savedView === 'barber') {
          handleSetView('barber');
        } else {
          handleSetView('landing');
        }
      } finally {
        setLoading(false);
      }
    };

    // 1. Initial check
    supabase.auth.getSession().then(({ data: { session } }) => {
      routeSession(session);
    }).catch((err) => {
      console.error('Session get error:', err);
      setLoading(false);
    });

    // 2. Auth listener for real-time changes and OAuth redirects
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: string, session: any) => {
      if (session?.user) {
        routeSession(session);
      } else {
        setUser(null);
        setView('landing');
        localStorage.removeItem('myturn_last_view');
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
            alt="My Turn" 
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
              if (tid) setTenant({ id: tid, name: '' });
              handleSetView('barber');
            }}
            onBackToLanding={() => handleSetView('business_landing')}
            onSwitchToLogin={() => handleSetView('barber_login')}
          />
        );
      case 'superadmin': 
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
            onSuccess={() => handleSetView('barber')}
            onStartGuidedSetup={() => openGuidedSetup()}
          />
        );
      case 'barber': 
        return <BarberDashboard onSwitchToAdmin={() => handleSetView('superadmin')} />;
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
          <img src="/logo-minurno-5.png" alt="MyTurn Logo" style={{ height: '32px', width: 'auto' }} />
          <span style={{ letterSpacing: '2px', fontWeight: 900 }}>MYTURN</span>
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
              {showInstallBanner && (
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
            MY TURN v1.2.5 • SaaS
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
              setActiveClaimToken(null);
              const url = new URL(window.location.href);
              url.searchParams.delete('claim');
              window.history.replaceState({}, '', url.toString());
              setTenant({ id: tenantId, name: '' });
              handleSetView('barber');
            }}
            onClose={() => {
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
          <p style={{ fontSize: '0.875rem' }}>© 2026 My Turn Inc. • Tecnología Adaptativa</p>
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
    </div>
  );
}

export default App;
