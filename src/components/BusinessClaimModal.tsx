import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { ShieldCheck, ArrowRight, Loader2, AlertCircle, Sparkles, Mail, User, KeyRound, CheckCircle2 } from 'lucide-react';

interface BusinessClaimModalProps {
  claimToken: string;
  onSuccess: (tenantId: string) => void;
  onClose: () => void;
}

const GoogleGIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const BusinessClaimModal: React.FC<BusinessClaimModalProps> = ({ claimToken, onSuccess, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [tenant, setTenant] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Current session state (for 1-click claim or Google OAuth return)
  const [existingUser, setExistingUser] = useState<{ id: string; email: string; fullName: string } | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [autoCompletingGoogle, setAutoCompletingGoogle] = useState(false);
  const autoClaimAttemptedRef = useRef(false);

  // Form state (email/password fallback)
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const finalizeClaimRpc = async (ownerNameHint: string, targetTenantId: string) => {
    const { data: claimResult, error: claimRpcErr } = await supabase.rpc('claim_business_by_token', {
      p_claim_token: claimToken,
      p_full_name: ownerNameHint || 'Propietario'
    });

    if (claimRpcErr) {
      throw new Error(claimRpcErr.message || 'No se pudo validar el enlace de vinculación.');
    }

    const claimedTenantId = (claimResult as any)?.tenant_id || targetTenantId;

    localStorage.setItem('myturn_last_view', 'barber');
    localStorage.removeItem('myturn_pending_claim_token');
    localStorage.removeItem('myturn_claim_auto_complete');
    localStorage.removeItem('myturn_pending_claim_name');

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('claim');
      window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''));
    } catch {
      // Fallback
    }

    onSuccess(claimedTenantId);
  };

  useEffect(() => {
    const fetchTenantToClaim = async () => {
      setLoading(true);
      setError(null);
      try {
        // Resolve business strictly via server-side secret claim_token RPC (never accepts arbitrary tenant UUIDs)
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_business_for_claim', {
          p_claim_token: claimToken
        });

        let data: any = rpcData;

        // Legacy fallback only if v66 RPC is not yet deployed on DB
        if (rpcErr && (rpcErr.code === 'PGRST202' || rpcErr.message?.toLowerCase().includes('get_business_for_claim'))) {
          const { data: legacyData, error: fetchErr } = await supabase
            .from('tenants')
            .select('id, name, slug, logo, logo_url, industry, plan_id, professional_name, status')
            .eq('claim_token', claimToken)
            .maybeSingle();
          if (fetchErr) throw fetchErr;
          data = legacyData;
        } else if (rpcErr) {
          throw rpcErr;
        }

        if (!data) {
          localStorage.removeItem('myturn_pending_claim_token');
          localStorage.removeItem('myturn_claim_auto_complete');
          localStorage.removeItem('myturn_pending_claim_name');
          setError('El enlace de vinculación no es válido, ha caducado o el negocio ya fue reclamado.');
        } else {
          setTenant(data);
          if (data.professional_name) {
            setFullName(data.professional_name);
          }
        }
      } catch (err: any) {
        console.error('Error fetching tenant for claim:', err);
        setError('Ocurrió un error al verificar el enlace de vinculación: ' + (err.message || ''));
      } finally {
        setLoading(false);
      }
    };

    if (claimToken) {
      fetchTenantToClaim();
    }
  }, [claimToken]);

  // Detect active session & auto-complete immediately after Google OAuth redirect
  useEffect(() => {
    const handleSession = async (session: any) => {
      if (!session?.user) {
        setExistingUser(null);
        return;
      }
      const userObj = {
        id: session.user.id,
        email: session.user.email || '',
        fullName:
          session.user.user_metadata?.full_name ||
          session.user.user_metadata?.name ||
          localStorage.getItem('myturn_pending_claim_name') ||
          tenant?.professional_name ||
          'Propietario'
      };
      setExistingUser(userObj);

      // If the user just came back from clicking "Vincular con Google", auto-complete immediately!
      const shouldAutoComplete = localStorage.getItem('myturn_claim_auto_complete') === claimToken;
      if (shouldAutoComplete && tenant && !autoClaimAttemptedRef.current) {
        autoClaimAttemptedRef.current = true;
        setAutoCompletingGoogle(true);
        setSubmitError(null);
        try {
          await finalizeClaimRpc(userObj.fullName, tenant.id);
        } catch (err: any) {
          console.error('Google auto-claim error:', err);
          localStorage.removeItem('myturn_claim_auto_complete');
          setSubmitError(err.message || 'No se pudo completar la vinculación con Google.');
          setAutoCompletingGoogle(false);
        }
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    return () => subscription.unsubscribe();
  }, [claimToken, tenant]);

  const handleGoogleClaim = async () => {
    if (!tenant) return;
    setGoogleLoading(true);
    setSubmitError(null);
    try {
      localStorage.setItem('myturn_pending_claim_token', claimToken);
      localStorage.setItem('myturn_claim_auto_complete', claimToken);
      localStorage.setItem('myturn_pending_claim_name', fullName || tenant.professional_name || '');
      localStorage.setItem('myturn_last_view', 'barber');

      const redirectBase =
        window.location.hostname === 'localhost'
          ? window.location.origin
          : 'https://miturno.me';

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${redirectBase}/?claim=${encodeURIComponent(claimToken)}`,
          queryParams: { prompt: 'select_account' }
        }
      });

      if (oauthErr) throw oauthErr;
    } catch (err: any) {
      console.error('Google OAuth claim error:', err);
      localStorage.removeItem('myturn_claim_auto_complete');
      setSubmitError(err.message || 'No se pudo conectar con Google. Intenta con tu correo.');
      setGoogleLoading(false);
    }
  };

  const handleClaimWithCurrentSession = async () => {
    if (!tenant || !existingUser) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await finalizeClaimRpc(existingUser.fullName || fullName || tenant.professional_name || 'Propietario', tenant.id);
    } catch (err: any) {
      console.error('Existing session claim error:', err);
      setSubmitError(err.message || 'Error al vincular el negocio con tu cuenta actual.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setSubmitting(true);
    setSubmitError(null);

    const cleanEmail = email.trim().toLowerCase();

    try {
      let userId: string | null = null;

      if (authMode === 'register') {
        const { data: authData, error: authErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password: password,
          options: {
            data: { full_name: fullName || 'Propietario' }
          }
        });

        if (authErr) {
          if (authErr.message.includes('already registered') || authErr.message.includes('User already registered')) {
            setSubmitError('Este correo ya está registrado en Mi Turno. Cambia a "Ya Tengo Cuenta" para vincular tu negocio.');
            setAuthMode('login');
            setSubmitting(false);
            return;
          }
          throw authErr;
        }

        userId = authData.user?.id || null;
      } else {
        const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: password
        });

        if (authErr) throw authErr;
        userId = authData.user?.id || null;
      }

      if (!userId) {
        throw new Error('No se pudo verificar la sesión de usuario.');
      }

      await finalizeClaimRpc(fullName || tenant.professional_name || 'Propietario', tenant.id);
    } catch (err: any) {
      console.error('Claim submit error:', err);
      setSubmitError(err.message || 'Error al vincular el negocio.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0,0,0,0.88)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 5000,
      padding: '1rem',
      overflowY: 'auto'
    }}>
      <div className="card animate-scale-in" style={{
        width: '100%',
        maxWidth: '480px',
        padding: '1.85rem 1.65rem',
        borderRadius: '24px',
        border: '1.5px solid rgba(245,158,11,0.3)',
        background: 'linear-gradient(180deg, rgba(24,24,27,0.98) 0%, rgba(10,10,10,0.98) 100%)',
        boxShadow: '0 20px 50px rgba(0,0,0,0.6), 0 0 30px rgba(245,158,11,0.1)',
        maxHeight: '92vh',
        overflowY: 'auto'
      }}>
        {loading || autoCompletingGoogle ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <Loader2 className="animate-spin" size={36} color="var(--primary)" style={{ margin: '0 auto 1rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>
              {autoCompletingGoogle ? 'Vinculando con tu cuenta de Google...' : 'Verificando propuesta comercial...'}
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.825rem', marginTop: '0.5rem' }}>
              {autoCompletingGoogle
                ? 'Estamos activando tu acceso como propietario y abriendo tu panel.'
                : 'Cargando la configuración personalizada de tu negocio.'}
            </p>
          </div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '16px', background: 'rgba(239,68,68,0.15)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
              <AlertCircle size={28} />
            </div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: '0.5rem' }}>Enlace no disponible</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
              {error}
            </p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onClose}
              style={{ width: '100%' }}
            >
              Cerrar e ir al inicio
            </button>
          </div>
        ) : tenant ? (
          <div>
            {/* Header: Business Identity */}
            <div style={{ textAlign: 'center', marginBottom: '1.35rem' }}>
              <div style={{ position: 'relative', display: 'inline-block', marginBottom: '0.85rem' }}>
                <img
                  src={tenant.logo_url || tenant.logo || '/logo-myturn.png'}
                  alt={tenant.name}
                  style={{
                    width: '76px',
                    height: '76px',
                    borderRadius: '20px',
                    objectFit: 'cover',
                    border: '2px solid var(--primary)',
                    boxShadow: '0 8px 24px rgba(245,158,11,0.2)'
                  }}
                />
                <div style={{
                  position: 'absolute',
                  bottom: '-6px',
                  right: '-6px',
                  background: 'var(--primary)',
                  color: '#000',
                  borderRadius: '50%',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid #000'
                }}>
                  <Sparkles size={14} />
                </div>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(245,158,11,0.15)', color: 'var(--primary)', padding: '0.2rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 900, marginBottom: '0.45rem' }}>
                <ShieldCheck size={12} /> PROPUESTA PREPARADA
              </div>

              <h2 style={{ fontSize: '1.45rem', fontWeight: 900, margin: 0, color: 'var(--text)' }}>
                {tenant.name}
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '0.3rem', lineHeight: 1.4 }}>
                {tenant.industry || 'Servicios'} • Plan {tenant.plan_id || 'Professional'}
              </p>
            </div>

            {/* Explanatory Message */}
            <div style={{
              padding: '0.8rem 0.95rem',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              marginBottom: '1.15rem',
              textAlign: 'center'
            }}>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text)', fontWeight: 700 }}>
                👋 ¡Tu negocio ya está configurado en Mi Turno!
              </p>
              <p style={{ margin: '0.22rem 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Elige la opción más rápida para tomar el control como propietario.
              </p>
            </div>

            {submitError && (
              <div style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                color: '#ef4444',
                fontSize: '0.8rem',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{submitError}</span>
              </div>
            )}

            {/* FAST TRACK: 1-Click Current Session (if already logged in) + Google OAuth */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.15rem' }}>
              {existingUser && existingUser.email && (
                <button
                  type="button"
                  onClick={handleClaimWithCurrentSession}
                  disabled={submitting || googleLoading}
                  style={{
                    width: '100%',
                    padding: '0.88rem 1rem',
                    borderRadius: '14px',
                    border: '1.5px solid rgba(16,185,129,0.55)',
                    background: 'rgba(16,185,129,0.14)',
                    color: '#34d399',
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    cursor: submitting ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem'
                  }}
                >
                  {submitting ? <Loader2 className="animate-spin" size={17} /> : <CheckCircle2 size={17} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Vincular con {existingUser.email}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleGoogleClaim}
                disabled={googleLoading || submitting}
                style={{
                  width: '100%',
                  padding: '0.9rem 1rem',
                  borderRadius: '14px',
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: '#ffffff',
                  color: '#111827',
                  fontWeight: 800,
                  fontSize: '0.9rem',
                  cursor: googleLoading ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.65rem',
                  boxShadow: '0 8px 22px -12px rgba(255,255,255,0.5)'
                }}
              >
                {googleLoading ? <Loader2 className="animate-spin" size={18} color="#111827" /> : <GoogleGIcon size={18} />}
                <span>{googleLoading ? 'Conectando con Google...' : 'Vincular rápido con Google'}</span>
              </button>
            </div>

            {/* Clean Divider */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                o con correo y contraseña
              </span>
              <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
            </div>

            {/* Auth Mode Toggle */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.35rem',
              padding: '0.25rem',
              background: 'var(--surface)',
              borderRadius: 'var(--radius-md)',
              marginBottom: '1rem',
              border: '1px solid var(--border)'
            }}>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                style={{
                  padding: '0.48rem',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  cursor: 'pointer',
                  background: authMode === 'register' ? 'var(--primary)' : 'transparent',
                  color: authMode === 'register' ? '#000' : 'var(--text-muted)',
                  transition: 'all 0.2s'
                }}
              >
                Crear Mi Cuenta
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                style={{
                  padding: '0.48rem',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  cursor: 'pointer',
                  background: authMode === 'login' ? 'var(--primary)' : 'transparent',
                  color: authMode === 'login' ? '#000' : 'var(--text-muted)',
                  transition: 'all 0.2s'
                }}
              >
                Ya Tengo Cuenta
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              {authMode === 'register' && (
                <div>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.28rem' }}>
                    TU NOMBRE COMPLETO
                  </label>
                  <div style={{ position: 'relative' }}>
                    <User size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      required
                      placeholder="Ej: Pedro Martínez"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.72rem 0.85rem 0.72rem 2.5rem',
                        background: 'var(--background)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--text)',
                        fontSize: '0.86rem'
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.28rem' }}>
                  CORREO ELECTRÓNICO *
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="email"
                    required
                    placeholder="propietario@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.72rem 0.85rem 0.72rem 2.5rem',
                      background: 'var(--background)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text)',
                      fontSize: '0.86rem'
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.28rem' }}>
                  CONTRASEÑA *
                </label>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Mínimo 6 caracteres"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.72rem 0.85rem 0.72rem 2.5rem',
                      background: 'var(--background)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text)',
                      fontSize: '0.86rem'
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '0.85rem',
                  fontSize: '0.88rem',
                  fontWeight: 900,
                  marginTop: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem'
                }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    Vinculando Negocio...
                  </>
                ) : (
                  <>
                    Tomar Control de Mi Negocio <ArrowRight size={18} />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '0.76rem',
                  cursor: 'pointer',
                  marginTop: '0.15rem',
                  textAlign: 'center'
                }}
              >
                Cancelar y salir
              </button>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
};
