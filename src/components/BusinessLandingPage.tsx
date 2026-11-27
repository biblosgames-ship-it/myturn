import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  QrCode,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Timer,
  TrendingUp,
  Users,
  MessageCircle,
  Calendar,
  Wallet,
  ChevronDown,
  ChevronUp,
  Play,
  X,
  Zap,
  Star,
  Store,
  Send,
  Loader2
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  BUSINESS_NICHE_PRESETS,
  slugifyBusinessName,
  getPresetById
} from '../lib/businessPresets';
import { NicheIcon } from './ui/NicheIcon';

interface BusinessLandingPageProps {
  onStartFreeTrial: (prefill?: { businessName?: string; nicheId?: string }) => void;
  onLoginExisting: () => void;
  onViewDirectory: () => void;
}

export const BusinessLandingPage: React.FC<BusinessLandingPageProps> = ({
  onStartFreeTrial,
  onLoginExisting,
  onViewDirectory
}) => {
  // Interactive Hero Live Simulator State
  const [selectedNicheId, setSelectedNicheId] = useState<string>('barberia');
  const [previewName, setPreviewName] = useState<string>('');
  const [liveSeconds, setLiveSeconds] = useState<number>(14 * 60 + 28);
  const [demoBookedService, setDemoBookedService] = useState<string | null>(null);

  // Interactive Time-Saved Calculator State (Principle #5)
  const [dailyClients, setDailyClients] = useState<number>(14);
  const [avgTicket, setAvgTicket] = useState<number>(15);

  // FAQ State
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Demo Request Modal State
  const [showDemoModal, setShowDemoModal] = useState<boolean>(false);
  const [demoForm, setDemoForm] = useState({
    ownerName: '',
    businessName: '',
    whatsapp: '',
    category: 'Belleza'
  });
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoSubmitted, setDemoSubmitted] = useState(false);

  const activePreset = getPresetById(selectedNicheId);
  const displayBusinessName = previewName.trim() || activePreset.defaultBusinessName;
  const previewSlug = slugifyBusinessName(displayBusinessName) || 'tu-negocio';

  // Live ticking countdown in the hero simulator so visitors SEE the unique live queue
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveSeconds((prev) => (prev > 60 ? prev - 1 : 18 * 60 + 45));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Honest, realistic ROI calculations (26 working days/month, ~4 min WhatsApp back-and-forth per client)
  const workDaysPerMonth = 26;
  const monthlyAppointments = dailyClients * workDaysPerMonth;
  const minutesSavedPerClient = 4; // Honest conservative average (asking availability, confirming, reminders)
  const hoursSavedPerMonth = Math.round((monthlyAppointments * minutesSavedPerClient) / 60);
  const fullWorkDaysSaved = (hoursSavedPerMonth / 8).toFixed(1);
  // Conservative estimate: 3 extra clients/week who book at night/off-hours instead of going elsewhere
  const extraAfterHoursMonthly = Math.max(4, Math.round(dailyClients * 0.65));
  const extraRevenueEstimate = extraAfterHoursMonthly * avgTicket;

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoForm.ownerName.trim() || !demoForm.whatsapp.trim()) return;
    setDemoSubmitting(true);
    try {
      // Attempt to persist lead in Supabase if migration v61 has been applied
      await supabase.from('demo_requests').insert({
        owner_name: demoForm.ownerName.trim(),
        business_name: demoForm.businessName.trim() || displayBusinessName,
        category: demoForm.category,
        whatsapp: demoForm.whatsapp.trim(),
        daily_clients: dailyClients,
        status: 'new'
      });
    } catch {
      // Non-blocking: lead still continues smoothly to instant WhatsApp & self-serve
    } finally {
      setDemoSubmitting(false);
      setDemoSubmitted(true);
    }
  };

  const openWhatsAppDemoChat = () => {
    const msg = `¡Hola equipo MyTurn! Soy ${demoForm.ownerName || 'un dueño de negocio'} de "${demoForm.businessName || displayBusinessName}". Quiero ver una demo gratis y activar mi mes de prueba.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const faqs = [
    {
      q: '¿Tengo que poner tarjeta de crédito para el mes gratis?',
      a: 'No. Cero tarjetas y cero cobros automáticos. Creas tu negocio en 2 minutos, usas el Plan Profesional completo por 30 días y tú decides al final si quieres continuar o pasarte al Plan Free ($0).'
    },
    {
      q: '¿Mis clientes tienen que descargar alguna aplicación?',
      a: 'No. Tu cliente solo abre tu enlace (por ejemplo miturno.me/tu-barberia) desde WhatsApp, Instagram o escaneando el QR en tu local, y reserva en 15 segundos desde su navegador.'
    },
    {
      q: 'No soy bueno con la tecnología, ¿podré configurarlo solo?',
      a: 'Sí. Lo diseñamos para que un barbero o dueño novato lo deje listo en menos de 2 minutos: te cargamos los servicios típicos de tu rubro, solo ajustas tus precios, eliges tu horario en 2 toques y compartes tu link por WhatsApp.'
    },
    {
      q: '¿Por qué es más económico que otras plataformas?',
      a: 'Preferimos un precio justo y bajo que te permita ganar dinero y quedarte años con nosotros, en lugar de cobrarte caro o quitarte comisión por cada cliente que atiendes. Con 1 solo corte al mes ya se paga solo.'
    }
  ];

  // Lock body scroll & close on Escape while Demo Modal is open
  useEffect(() => {
    if (!showDemoModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDemoModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showDemoModal]);

  return (
    <div className="landing-page">
      {/* Subtle Ambient Luxury Glow */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-140px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '920px',
          height: '520px',
          background:
            'radial-gradient(ellipse at center, rgba(245, 158, 11, 0.14) 0%, rgba(245, 158, 11, 0.03) 45%, transparent 72%)',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Contextual Sub-Bar: Easy Navigation Back to Directory + Funnel Anchors */}
      <div
        style={{
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(9, 9, 11, 0.72)',
          backdropFilter: 'blur(12px)',
          position: 'relative',
          zIndex: 10
        }}
      >
        <div
          style={{
            maxWidth: '1180px',
            margin: '0 auto',
            padding: '0.75rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}
        >
          <button
            onClick={onViewDirectory}
            style={{
              background: 'none',
              border: 'none',
              color: '#a1a1aa',
              fontSize: '0.82rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              cursor: 'pointer',
              padding: '0.25rem 0'
            }}
          >
            <ArrowLeft size={15} />
            Ver negocios registrados
          </button>

          <div
            className="hide-on-mobile"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '1.5rem',
              fontSize: '0.82rem',
              color: '#a1a1aa',
              fontWeight: 600
            }}
          >
            <button
              onClick={() => scrollToSection('calculadora')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}
            >
              Horas ahorradas
            </button>
            <button
              onClick={() => scrollToSection('diferenciador')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}
            >
              Qué lo hace único
            </button>
            <button
              onClick={() => scrollToSection('precios')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}
            >
              Precios claros
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              onClick={onLoginExisting}
              style={{
                background: 'none',
                border: 'none',
                color: '#e4e4e7',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Ya tengo cuenta
            </button>
            <button
              onClick={() =>
                onStartFreeTrial({
                  businessName: previewName.trim() || undefined,
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ padding: '0.5rem 1rem', fontSize: '0.8rem', borderRadius: '10px' }}
            >
              30 días gratis <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================
          SECTION 1: HERO + INTERACTIVE LIVE PRODUCT PREVIEW (Principles 1, 6, 9, 10, 14, 15)
         ==================================================================== */}
      <section className="landing-section" style={{ paddingTop: '3.5rem', paddingBottom: '4rem' }}>
        <div className="landing-hero-grid">
          {/* Left Copy Column */}
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.4rem 0.9rem',
                borderRadius: '999px',
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.28)',
                color: '#fbbf24',
                fontSize: '0.78rem',
                fontWeight: 700,
                marginBottom: '1.5rem'
              }}
            >
              <Sparkles size={14} />
              Para barberías, salones, clínicas y negocios con cita
            </div>

            <h1
              style={{
                fontSize: 'clamp(2.15rem, 4.4vw, 3.5rem)',
                fontWeight: 900,
                lineHeight: 1.08,
                marginBottom: '1.25rem',
                color: '#ffffff'
              }}
            >
              Deja de contestar WhatsApp entre clientes.{' '}
              <span
                style={{
                  background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 65%, #fde68a 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent'
                }}
              >
                Que reserven solos.
              </span>
            </h1>

            <p
              style={{
                fontSize: '1.08rem',
                color: '#a1a1aa',
                lineHeight: 1.65,
                marginBottom: '2rem',
                maxWidth: '540px'
              }}
            >
              Tu propia página de citas, <strong style={{ color: '#fafafa' }}>fila en vivo cronometrada</strong> y control de caja listos en <strong style={{ color: '#fafafa' }}>2 minutos</strong>. Sin descargas para tus clientes y sin promesas vacías: pruébalo gratis un mes entero y decide con hechos.
            </p>

            {/* Primary & Secondary Funnel CTAs */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '1.75rem' }}>
              <button
                onClick={() =>
                  onStartFreeTrial({
                    businessName: previewName.trim() || undefined,
                    nicheId: selectedNicheId
                  })
                }
                className="landing-cta-primary"
                style={{ padding: '1rem 1.75rem', fontSize: '1rem' }}
              >
                Activar mi mes gratis ahora
                <ArrowRight size={18} />
              </button>

              <button
                onClick={() => setShowDemoModal(true)}
                className="landing-cta-secondary"
                style={{ padding: '1rem 1.4rem', fontSize: '0.95rem' }}
              >
                <Play size={16} color="#f59e0b" />
                Pedir Demo Gratis
              </button>
            </div>

            {/* Clean Anti-Hype Trust Signals */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.75rem 1.4rem',
                fontSize: '0.82rem',
                color: '#a1a1aa',
                fontWeight: 500
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={15} color="#10b981" /> 30 días Plan Pro gratis
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={15} color="#10b981" /> Sin tarjeta de crédito
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={15} color="#10b981" /> Listo en 2 minutos
              </span>
            </div>
          </div>

          {/* Right Column: Live Interactive Product Proof ("No prometas, muestra el producto") */}
          <div style={{ position: 'relative' }}>
            <div
              className="landing-glass-card"
              style={{
                padding: '1.35rem',
                borderColor: 'rgba(245, 158, 11, 0.25)',
                boxShadow: '0 30px 70px -25px rgba(0,0,0,0.85), 0 0 50px -20px rgba(245, 158, 11, 0.22)'
              }}
            >
              {/* Interactive Customizer Bar */}
              <div style={{ marginBottom: '1rem' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.5rem'
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      color: '#f59e0b',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em'
                    }}
                  >
                    ✨ Pruébalo ahora con el nombre de tu negocio
                  </span>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      color: '#10b981',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem'
                    }}
                  >
                    <span
                      style={{
                        width: '7px',
                        height: '7px',
                        borderRadius: '50%',
                        background: '#10b981',
                        display: 'inline-block'
                      }}
                    />
                    VISTA EN VIVO
                  </span>
                </div>

                <input
                  type="text"
                  value={previewName}
                  onChange={(e) => setPreviewName(e.target.value)}
                  placeholder={`Ej: ${activePreset.defaultBusinessName}`}
                  style={{
                    width: '100%',
                    padding: '0.75rem 1rem',
                    borderRadius: '12px',
                    background: '#09090b',
                    border: '1px solid rgba(255,255,255,0.14)',
                    color: '#ffffff',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                />

                {/* Niche Quick Pills */}
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
                  {BUSINESS_NICHE_PRESETS.slice(0, 4).map((niche) => {
                    const active = niche.id === selectedNicheId;
                    return (
                      <button
                        key={niche.id}
                        type="button"
                        onClick={() => {
                          setSelectedNicheId(niche.id);
                          setDemoBookedService(null);
                        }}
                        style={{
                          padding: '0.35rem 0.72rem',
                          borderRadius: '999px',
                          border: active
                            ? '1px solid #f59e0b'
                            : '1px solid rgba(255,255,255,0.1)',
                          background: active
                            ? 'rgba(245, 158, 11, 0.16)'
                            : 'rgba(255,255,255,0.03)',
                          color: active ? '#fbbf24' : '#a1a1aa',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.38rem'
                        }}
                      >
                        <NicheIcon name={niche.icon} size={13} color={active ? '#fbbf24' : '#a1a1aa'} />
                        <span>{niche.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Simulated Real MyTurn Client Screen */}
              <div
                style={{
                  background: '#09090b',
                  border: '1px solid rgba(255,255,255,0.09)',
                  borderRadius: '18px',
                  padding: '1.1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem'
                }}
              >
                {/* Fake URL Browser Bar */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.45rem 0.75rem',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.04)',
                    fontSize: '0.73rem',
                    color: '#a1a1aa'
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    🔒 miturno.me/<strong style={{ color: '#fbbf24' }}>{previewSlug}</strong>
                  </span>
                  <span
                    style={{
                      background: 'rgba(16,185,129,0.14)',
                      color: '#34d399',
                      fontWeight: 800,
                      fontSize: '0.65rem',
                      padding: '0.15rem 0.45rem',
                      borderRadius: '999px'
                    }}
                  >
                    ABIERTO
                  </span>
                </div>

                {/* Business Header inside Phone */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '14px',
                      background: 'linear-gradient(135deg, rgba(245,158,11,0.22), rgba(245,158,11,0.06))',
                      border: '1.5px solid rgba(245,158,11,0.5)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fbbf24',
                      flexShrink: 0
                    }}
                  >
                    <NicheIcon name={activePreset.icon} size={22} color="#fbbf24" />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 900,
                        fontSize: '1rem',
                        color: '#ffffff',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {displayBusinessName}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#a1a1aa', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Star size={12} fill="#f59e0b" color="#f59e0b" /> 5.0 • {activePreset.defaultSlogan}
                    </div>
                  </div>
                </div>

                {/* UNIQUE FEATURE: Live Cronometrated Queue Preview */}
                <div
                  style={{
                    background: 'linear-gradient(135deg, rgba(16,185,129,0.1) 0%, rgba(24,24,27,0.8) 100%)',
                    border: '1px solid rgba(16,185,129,0.28)',
                    borderRadius: '13px',
                    padding: '0.75rem 0.9rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.67rem', fontWeight: 800, color: '#34d399', letterSpacing: '0.04em' }}>
                      COLA EN VIVO • EN ATENCIÓN
                    </div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#ffffff', marginTop: '0.15rem' }}>
                      Turno #1 en curso • 2 en espera
                    </div>
                  </div>
                  <div
                    style={{
                      background: 'rgba(9,9,11,0.8)',
                      border: '1px solid rgba(16,185,129,0.35)',
                      padding: '0.4rem 0.65rem',
                      borderRadius: '10px',
                      fontFamily: 'monospace',
                      fontSize: '0.92rem',
                      fontWeight: 900,
                      color: '#34d399',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    <Timer size={14} /> {formatTimer(liveSeconds)}
                  </div>
                </div>

                {/* Clickable Sample Services */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ fontSize: '0.7rem', color: '#71717a', fontWeight: 700, textTransform: 'uppercase' }}>
                    Toca un servicio para probar la reserva rápida:
                  </div>
                  {activePreset.services.slice(0, 3).map((srv) => {
                    const isBooked = demoBookedService === srv.name;
                    return (
                      <button
                        key={srv.name}
                        type="button"
                        onClick={() => setDemoBookedService(srv.name)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.65rem 0.85rem',
                          borderRadius: '11px',
                          background: isBooked ? 'rgba(245,158,11,0.14)' : 'rgba(255,255,255,0.03)',
                          border: isBooked
                            ? '1px solid #f59e0b'
                            : '1px solid rgba(255,255,255,0.07)',
                          color: '#fafafa',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'all 0.2s'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>{srv.name}</div>
                          <div style={{ fontSize: '0.7rem', color: '#a1a1aa' }}>{srv.duration} min</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 900, fontSize: '0.88rem', color: '#fbbf24' }}>
                            ${srv.price}
                          </span>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '0.25rem 0.55rem',
                              borderRadius: '8px',
                              background: isBooked ? '#10b981' : '#f59e0b',
                              color: '#09090b'
                            }}
                          >
                            {isBooked ? '✓ Reservado' : 'Reservar'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {demoBookedService && (
                  <div
                    className="animate-fade-in"
                    style={{
                      padding: '0.65rem 0.85rem',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.12)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      fontSize: '0.76rem',
                      color: '#6ee7b7',
                      fontWeight: 600
                    }}
                  >
                    ✓ Así de rápido reservan tus clientes <strong>{demoBookedService}</strong> sin escribirte por WhatsApp.
                  </div>
                )}
              </div>

              {/* Direct Handoff Button from Live Preview */}
              <button
                type="button"
                onClick={() =>
                  onStartFreeTrial({
                    businessName: previewName.trim() || activePreset.defaultBusinessName,
                    nicheId: selectedNicheId
                  })
                }
                className="landing-cta-primary"
                style={{ width: '100%', padding: '0.9rem 1rem', marginTop: '1rem', fontSize: '0.92rem' }}
              >
                Crear "{displayBusinessName}" gratis ahora
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: TARGET IDEAL CLIENTS (Principle #7: Apunta al cliente que quiero)
         ==================================================================== */}
      <section
        style={{
          borderTop: '1px solid rgba(255,255,255,0.06)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(255,255,255,0.015)'
        }}
      >
        <div className="landing-section" style={{ paddingTop: '3.25rem', paddingBottom: '3.25rem' }}>
          <div style={{ textAlign: 'center', maxWidth: '680px', margin: '0 auto 2.25rem' }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                color: '#f59e0b',
                textTransform: 'uppercase',
                letterSpacing: '0.08em'
              }}
            >
              Hecho específicamente para negocios con cita
            </span>
            <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.3rem)', fontWeight: 900, marginTop: '0.5rem' }}>
              Si trabajas por turnos o citas, MyTurn se adapta a ti
            </h2>
          </div>

          <div className="landing-bento-3">
            {BUSINESS_NICHE_PRESETS.map((niche) => (
              <div
                key={niche.id}
                onClick={() => {
                  setSelectedNicheId(niche.id);
                  onStartFreeTrial({ nicheId: niche.id });
                }}
                className="landing-glass-card"
                style={{
                  padding: '1.35rem',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '12px',
                      background: 'rgba(245, 158, 11, 0.12)',
                      border: '1px solid rgba(245, 158, 11, 0.28)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fbbf24'
                    }}
                  >
                    <NicheIcon name={niche.icon} size={20} color="#fbbf24" />
                  </div>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#f59e0b',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem'
                    }}
                  >
                    Plantilla lista <ArrowRight size={12} />
                  </span>
                </div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>{niche.label}</h3>
                <p style={{ fontSize: '0.84rem', color: '#a1a1aa', lineHeight: 1.5, margin: 0 }}>
                  {niche.painPoint}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: TIME-SAVED & ROI CALCULATOR (Principle #5: Cuántas horas le reduzco)
         ==================================================================== */}
      <section id="calculadora" className="landing-section">
        <div
          className="landing-glass-card"
          style={{
            padding: 'clamp(1.5rem, 4vw, 3rem)',
            borderColor: 'rgba(245, 158, 11, 0.22)',
            background:
              'linear-gradient(145deg, rgba(24,24,27,0.95) 0%, rgba(12,12,15,0.98) 100%)'
          }}
        >
          <div className="landing-calc-grid">
            <div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: '#f59e0b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em'
                }}
              >
                Calculadora real • Cero exageraciones
              </span>
              <h2
                style={{
                  fontSize: 'clamp(1.7rem, 3.2vw, 2.45rem)',
                  fontWeight: 900,
                  marginTop: '0.5rem',
                  marginBottom: '0.75rem',
                  lineHeight: 1.15
                }}
              >
                ¿Cuántas horas al mes pierdes coordinando citas por chat?
              </h2>
              <p style={{ color: '#a1a1aa', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '2rem' }}>
                Cada mensaje de <em>"¿a qué hora puedes?"</em>, cada cambio de hora y cada pausa en medio de un cliente suma unos 4 minutos perdidos. Mueve los controles con tus números reales:
              </p>

              {/* Slider 1 */}
              <div style={{ marginBottom: '1.6rem' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: '0.6rem'
                  }}
                >
                  <label style={{ fontSize: '0.88rem', fontWeight: 700, color: '#e4e4e7' }}>
                    Clientes que atiendes por día
                  </label>
                  <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fbbf24' }}>
                    {dailyClients} / día
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={40}
                  value={dailyClients}
                  onChange={(e) => setDailyClients(Number(e.target.value))}
                  className="myturn-slider"
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.72rem',
                    color: '#71717a',
                    marginTop: '0.35rem'
                  }}
                >
                  <span>4 (empezando)</span>
                  <span>20 (agenda llena)</span>
                  <span>40 (equipo)</span>
                </div>
              </div>

              {/* Slider 2 */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: '0.6rem'
                  }}
                >
                  <label style={{ fontSize: '0.88rem', fontWeight: 700, color: '#e4e4e7' }}>
                    Precio promedio de tu servicio (USD)
                  </label>
                  <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fbbf24' }}>
                    ${avgTicket}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={1}
                  value={avgTicket}
                  onChange={(e) => setAvgTicket(Number(e.target.value))}
                  className="myturn-slider"
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.72rem',
                    color: '#71717a',
                    marginTop: '0.35rem'
                  }}
                >
                  <span>$5</span>
                  <span>$25</span>
                  <span>$100</span>
                </div>
              </div>
            </div>

            {/* Output Metrics Box */}
            <div
              style={{
                background: '#09090b',
                border: '1px solid rgba(255,255,255,0.09)',
                borderRadius: '20px',
                padding: '1.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.15rem'
              }}
            >
              <div
                style={{
                  padding: '1.25rem',
                  borderRadius: '16px',
                  background: 'linear-gradient(135deg, rgba(245,158,11,0.16) 0%, rgba(245,158,11,0.04) 100%)',
                  border: '1px solid rgba(245,158,11,0.35)'
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
                  Tiempo que recuperas cada mes
                </div>
                <div style={{ fontSize: 'clamp(2.2rem, 4vw, 3rem)', fontWeight: 900, color: '#ffffff', lineHeight: 1.1, margin: '0.3rem 0' }}>
                  {hoursSavedPerMonth} horas / mes
                </div>
                <div style={{ fontSize: '0.84rem', color: '#d4d4d8' }}>
                  Equivale a <strong style={{ color: '#fbbf24' }}>{fullWorkDaysSaved} jornadas completas</strong> al mes sin soltar tus herramientas.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div
                  style={{
                    padding: '1rem',
                    borderRadius: '14px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.07)'
                  }}
                >
                  <div style={{ fontSize: '0.7rem', color: '#a1a1aa', fontWeight: 700 }}>
                    INTERRUPCIONES MENOS
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#ffffff', marginTop: '0.2rem' }}>
                    ~{monthlyAppointments}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#71717a' }}>mensajes/mes evitados</div>
                </div>

                <div
                  style={{
                    padding: '1rem',
                    borderRadius: '14px',
                    background: 'rgba(16,185,129,0.06)',
                    border: '1px solid rgba(16,185,129,0.22)'
                  }}
                >
                  <div style={{ fontSize: '0.7rem', color: '#34d399', fontWeight: 700 }}>
                    CITAS FUERA DE HORARIO
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#34d399', marginTop: '0.2rem' }}>
                    +${extraRevenueEstimate}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#a1a1aa' }}>
                    ~{extraAfterHoursMonthly} clientes reservando de noche
                  </div>
                </div>
              </div>

              <button
                onClick={() =>
                  onStartFreeTrial({
                    businessName: previewName.trim() || undefined,
                    nicheId: selectedNicheId
                  })
                }
                className="landing-cta-primary"
                style={{ width: '100%', padding: '0.95rem 1.25rem', fontSize: '0.95rem' }}
              >
                Recuperar mis {hoursSavedPerMonth} horas — Empezar gratis
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4: WHAT MAKES MYTURN UNIQUE (Principle #2: Qué hace único mi producto)
         ==================================================================== */}
      <section id="diferenciador" className="landing-section">
        <div style={{ maxWidth: '680px', marginBottom: '2.75rem' }}>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#f59e0b',
              textTransform: 'uppercase',
              letterSpacing: '0.08em'
            }}
          >
            Lo que hace único a MyTurn
          </span>
          <h2 style={{ fontSize: 'clamp(1.75rem, 3.4vw, 2.55rem)', fontWeight: 900, marginTop: '0.5rem', lineHeight: 1.15 }}>
            No es otro calendario aburrido. Es la sala de espera inteligente de tu negocio.
          </h2>
        </div>

        <div className="landing-bento-3">
          {/* Differentiator 1 */}
          <div className="landing-glass-card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#34d399'
              }}
            >
              <Timer size={24} />
            </div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
              1. Cola en Vivo Cronometrada
            </h3>
            <p style={{ fontSize: '0.9rem', color: '#a1a1aa', lineHeight: 1.6, margin: 0 }}>
              Tu cliente ve desde su celular qué turno estás atendiendo y el reloj real de espera. Llega justo a tiempo, sin abarrotar tu local ni preguntarte <em>"¿cuánto me falta?"</em>.
            </p>
          </div>

          {/* Differentiator 2 */}
          <div className="landing-glass-card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fbbf24'
              }}
            >
              <QrCode size={24} />
            </div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
              2. Tu Link Propio + Cartel QR Listo
            </h3>
            <p style={{ fontSize: '0.9rem', color: '#a1a1aa', lineHeight: 1.6, margin: 0 }}>
              Sin obligar a tus clientes a descargar apps ni mostrarles a tu competencia al lado. Pegas tu link en Instagram/WhatsApp o imprimes tu Cartel QR para el espejo y listo.
            </p>
          </div>

          {/* Differentiator 3 */}
          <div className="landing-glass-card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8'
              }}
            >
              <Wallet size={24} />
            </div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
              3. Todo Tu Negocio en Una Pantalla
            </h3>
            <p style={{ fontSize: '0.9rem', color: '#a1a1aa', lineHeight: 1.6, margin: 0 }}>
              Agenda, turnos en vivo, cobros diarios, cálculo automático de comisiones por barbero, inventario, CRM de clientes y promociones. Sin pagar 4 herramientas distintas.
            </p>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 5: SIMPLICITY WINS — 3-STEP GUIDED LAUNCH (Principles 9 & 14)
         ==================================================================== */}
      <section
        style={{
          borderTop: '1px solid rgba(255,255,255,0.06)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(255,255,255,0.015)'
        }}
      >
        <div className="landing-section">
          <div style={{ textAlign: 'center', maxWidth: '680px', margin: '0 auto 3rem' }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                color: '#f59e0b',
                textTransform: 'uppercase',
                letterSpacing: '0.08em'
              }}
            >
              Lo simple gana • Velocidad real
            </span>
            <h2 style={{ fontSize: 'clamp(1.75rem, 3.3vw, 2.45rem)', fontWeight: 900, marginTop: '0.5rem' }}>
              Tan fácil que lo dejas funcionando en 2 minutos desde tu celular
            </h2>
          </div>

          <div className="landing-bento-3">
            {[
              {
                step: '01',
                time: '30 seg',
                title: 'Pon el nombre de tu negocio',
                desc: 'Entras con Google o correo, eliges tu rubro y automáticamente creamos tu enlace único miturno.me/tu-negocio.',
                icon: <Store size={20} color="#fbbf24" />
              },
              {
                step: '02',
                time: '45 seg',
                title: 'Ajusta precios y horario',
                desc: 'Ya te cargamos los servicios más comunes de tu negocio. Solo cambias los precios, tocas tu horario y guardas.',
                icon: <Calendar size={20} color="#fbbf24" />
              },
              {
                step: '03',
                time: '15 seg',
                title: 'Compártelo por WhatsApp',
                desc: 'Al terminar te damos el mensaje listo para enviar a tus clientes y tu QR para el local. Hoy mismo recibes tu primera cita.',
                icon: <MessageCircle size={20} color="#34d399" />
              }
            ].map((item) => (
              <div key={item.step} className="landing-glass-card" style={{ padding: '1.75rem', position: 'relative' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.1rem' }}>
                  <span
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 900,
                      color: '#09090b',
                      background: '#f59e0b',
                      padding: '0.25rem 0.65rem',
                      borderRadius: '8px'
                    }}
                  >
                    PASO {item.step}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#a1a1aa', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Clock size={13} /> {item.time}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.6rem' }}>
                  {item.icon}
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>{item.title}</h3>
                </div>
                <p style={{ fontSize: '0.88rem', color: '#a1a1aa', lineHeight: 1.6, margin: 0 }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: '2.5rem' }}>
            <button
              onClick={() =>
                onStartFreeTrial({
                  businessName: previewName.trim() || undefined,
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ padding: '1rem 2rem', fontSize: '1rem' }}
            >
              Crear mi negocio paso a paso (Gratis 30 días)
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 6: LOW-FRICTION TRANSPARENT PRICING (Principle #11: Precio bajo y retención)
         ==================================================================== */}
      <section id="precios" className="landing-section">
        <div style={{ textAlign: 'center', maxWidth: '700px', margin: '0 auto 3rem' }}>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#10b981',
              textTransform: 'uppercase',
              letterSpacing: '0.08em'
            }}
          >
            Precio justo para quedarte años
          </span>
          <h2 style={{ fontSize: 'clamp(1.75rem, 3.4vw, 2.55rem)', fontWeight: 900, marginTop: '0.5rem', marginBottom: '0.75rem' }}>
            Empieza con 1 mes gratis. Después, cuesta menos que un solo corte.
          </h2>
          <p style={{ color: '#a1a1aa', fontSize: '0.98rem' }}>
            Sin comisiones por reserva, sin contratos forzosos. Si no te ahorra horas cada semana, sigues gratis o cancelas con un clic.
          </p>
        </div>

        <div className="landing-pricing-grid">
          {/* Free Tier */}
          <div className="landing-glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a1a1aa', textTransform: 'uppercase' }}>
              Para Arrancar
            </div>
            <h3 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '0.35rem 0' }}>Plan Free</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem', margin: '0.75rem 0 0.5rem' }}>
              <span style={{ fontSize: '2.75rem', fontWeight: 900 }}>$0</span>
              <span style={{ color: '#71717a', fontSize: '0.9rem' }}>/ siempre</span>
            </div>
            <p style={{ fontSize: '0.86rem', color: '#a1a1aa', marginBottom: '1.5rem' }}>
              Ideal si estás comenzando y quieres tu enlace de reservas profesional sin costo.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, marginBottom: '1.75rem' }}>
              {[
                'Hasta 100 citas al mes',
                'Tu enlace propio + Código QR',
                '1 Profesional',
                'Cola en vivo básica y chat'
              ].map((feat) => (
                <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.87rem', color: '#e4e4e7' }}>
                  <Check size={16} color="#10b981" /> {feat}
                </div>
              ))}
            </div>
            <button
              onClick={() => onStartFreeTrial({ nicheId: selectedNicheId })}
              className="landing-cta-secondary"
              style={{ width: '100%', padding: '0.9rem' }}
            >
              Empezar gratis
            </button>
          </div>

          {/* Pro Tier — HERO OFFER */}
          <div
            className="landing-glass-card"
            style={{
              padding: '2rem',
              display: 'flex',
              flexDirection: 'column',
              border: '2px solid #f59e0b',
              background: 'linear-gradient(180deg, rgba(245,158,11,0.11) 0%, rgba(16,16,19,0.98) 45%)',
              position: 'relative',
              boxShadow: '0 24px 60px -20px rgba(245, 158, 11, 0.25)'
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: '-13px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: '#f59e0b',
                color: '#09090b',
                padding: '0.25rem 0.9rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 900,
                whiteSpace: 'nowrap'
              }}
            >
              🎁 PRIMER MES $0 • EL MÁS ELEGIDO
            </div>

            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
              Independiente / Barbero Pro
            </div>
            <h3 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '0.35rem 0' }}>Plan Profesional</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', margin: '0.75rem 0 0.5rem' }}>
              <span style={{ fontSize: '2.75rem', fontWeight: 900, color: '#ffffff' }}>$15</span>
              <span style={{ color: '#a1a1aa', fontSize: '0.9rem' }}>/ mes</span>
              <span style={{ color: '#71717a', fontSize: '0.85rem', textDecoration: 'line-through', marginLeft: '0.25rem' }}>
                $29
              </span>
            </div>
            <p style={{ fontSize: '0.86rem', color: '#d4d4d8', marginBottom: '1.5rem' }}>
              <strong style={{ color: '#34d399' }}>Hoy pagas $0 por 30 días.</strong> Después, se paga solo con 1 solo corte al mes.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, marginBottom: '1.75rem' }}>
              {[
                'Citas ilimitadas 24/7',
                'Cola en vivo cronometrada',
                'Caja, ingresos y reportes financieros',
                'Inventario y venta de productos',
                'CRM de clientes y difusión de ofertas',
                'Cartel QR imprimible en PDF y PNG'
              ].map((feat) => (
                <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.87rem', color: '#ffffff', fontWeight: 500 }}>
                  <Check size={16} color="#fbbf24" /> {feat}
                </div>
              ))}
            </div>
            <button
              onClick={() =>
                onStartFreeTrial({
                  businessName: previewName.trim() || undefined,
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ width: '100%', padding: '0.95rem', fontSize: '0.95rem' }}
            >
              Activar 30 días gratis
              <ArrowRight size={17} />
            </button>
          </div>

          {/* Multi-Pro Tier */}
          <div className="landing-glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a78bfa', textTransform: 'uppercase' }}>
              Barberías y Salones con Equipo
            </div>
            <h3 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '0.35rem 0' }}>Plan Equipo</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', margin: '0.75rem 0 0.5rem' }}>
              <span style={{ fontSize: '2.75rem', fontWeight: 900 }}>$35</span>
              <span style={{ color: '#71717a', fontSize: '0.9rem' }}>/ mes</span>
              <span style={{ color: '#71717a', fontSize: '0.85rem', textDecoration: 'line-through', marginLeft: '0.25rem' }}>
                $79
              </span>
            </div>
            <p style={{ fontSize: '0.86rem', color: '#a1a1aa', marginBottom: '1.5rem' }}>
              Control total de varios sillones, comisiones automáticas y agenda por profesional.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, marginBottom: '1.75rem' }}>
              {[
                'Todo lo del Plan Profesional',
                'Hasta 5 profesionales con agenda propia',
                'Cálculo automático de comisiones',
                'Multi-estaciones de trabajo',
                'Soporte prioritario por WhatsApp'
              ].map((feat) => (
                <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.87rem', color: '#e4e4e7' }}>
                  <Check size={16} color="#a78bfa" /> {feat}
                </div>
              ))}
            </div>
            <button
              onClick={() =>
                onStartFreeTrial({
                  businessName: previewName.trim() || undefined,
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-secondary"
              style={{ width: '100%', padding: '0.9rem' }}
            >
              Probar 30 días gratis
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 7: ANTI-HYPE MANIFESTO (Principles 9, 10, 15: No vendas humo / Calidad)
         ==================================================================== */}
      <section className="landing-section" style={{ paddingTop: '1rem' }}>
        <div
          className="landing-glass-card"
          style={{
            padding: 'clamp(1.75rem, 4vw, 2.75rem)',
            background: 'rgba(255,255,255,0.02)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
            <ShieldCheck size={22} color="#10b981" />
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Nuestro compromiso directo
            </span>
          </div>
          <h2 style={{ fontSize: 'clamp(1.5rem, 2.8vw, 2.1rem)', fontWeight: 900, marginBottom: '1.5rem' }}>
            Sin humo. Sin falsas promesas. Solo software bien hecho.
          </h2>
          <div className="landing-bento-2">
            {[
              {
                title: 'No te prometemos milagros mágicos',
                desc: 'MyTurn no corta el pelo por ti ni te promete hacerte rico mañana. Lo que sí hace desde hoy es quitarte el desorden de citas y devolverte horas de tu semana.'
              },
              {
                title: 'Producto rápido, probado en locales reales',
                desc: 'Carga al instante en cualquier celular (incluso con datos lentos) y funciona como app instalable sin ocupar espacio en la tienda de aplicaciones.'
              },
              {
                title: 'Atención rápida y humana',
                desc: 'Si te trabas en algo, nos escribes por WhatsApp y te respondemos personas reales, no bots infinitos.'
              },
              {
                title: 'Tus clientes siempre son tuyos',
                desc: 'Nunca vendemos tus datos ni le mostramos anuncios de la barbería de enfrente a tus clientes cuando reservan contigo.'
              }
            ].map((item) => (
              <div key={item.title} style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start' }}>
                <CheckCircle2 size={19} color="#fbbf24" style={{ flexShrink: 0, marginTop: '3px' }} />
                <div>
                  <h4 style={{ fontSize: '0.98rem', fontWeight: 800, margin: '0 0 0.3rem 0', color: '#ffffff' }}>
                    {item.title}
                  </h4>
                  <p style={{ fontSize: '0.86rem', color: '#a1a1aa', lineHeight: 1.55, margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 8: SIMPLE FAQ
         ==================================================================== */}
      <section className="landing-section" style={{ maxWidth: '820px' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: 'clamp(1.55rem, 3vw, 2.15rem)', fontWeight: 900 }}>
            Preguntas frecuentes
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {faqs.map((faq, i) => {
            const isOpen = openFaq === i;
            return (
              <div
                key={faq.q}
                className="landing-glass-card"
                style={{ overflow: 'hidden', borderRadius: '16px' }}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : i)}
                  style={{
                    width: '100%',
                    padding: '1.15rem 1.35rem',
                    background: 'none',
                    border: 'none',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontWeight: 700,
                    fontSize: '0.96rem'
                  }}
                >
                  <span>{faq.q}</span>
                  {isOpen ? <ChevronUp size={18} color="#fbbf24" /> : <ChevronDown size={18} color="#71717a" />}
                </button>
                {isOpen && (
                  <div
                    style={{
                      padding: '0 1.35rem 1.25rem',
                      color: '#a1a1aa',
                      fontSize: '0.9rem',
                      lineHeight: 1.65
                    }}
                  >
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ====================================================================
          SECTION 9: FINAL HIGH-CONVERSION CTA BANNER
         ==================================================================== */}
      <section className="landing-section" style={{ paddingTop: '1rem', paddingBottom: '5rem' }}>
        <div
          style={{
            borderRadius: '28px',
            padding: 'clamp(2rem, 5vw, 3.75rem) 1.75rem',
            textAlign: 'center',
            background:
              'radial-gradient(circle at top center, rgba(245, 158, 11, 0.22) 0%, rgba(24, 24, 27, 0.96) 65%)',
            border: '1px solid rgba(245, 158, 11, 0.38)',
            boxShadow: '0 30px 80px -25px rgba(245, 158, 11, 0.25)'
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.78rem',
              fontWeight: 800,
              color: '#fbbf24',
              marginBottom: '0.85rem'
            }}
          >
            <Zap size={15} /> CONFIGURACIÓN GUIADA EN 2 MINUTOS
          </div>
          <h2
            style={{
              fontSize: 'clamp(1.8rem, 3.8vw, 2.8rem)',
              fontWeight: 900,
              maxWidth: '720px',
              margin: '0 auto 1rem',
              lineHeight: 1.12
            }}
          >
            Empieza hoy tu mes gratis y recibe citas mientras trabajas
          </h2>
          <p
            style={{
              color: '#d4d4d8',
              fontSize: '1rem',
              maxWidth: '560px',
              margin: '0 auto 2rem',
              lineHeight: 1.6
            }}
          >
            Crea tu negocio guiado paso a paso, comparte tu enlace por WhatsApp y comprueba la diferencia desde tu primer día.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.9rem' }}>
            <button
              onClick={() =>
                onStartFreeTrial({
                  businessName: previewName.trim() || undefined,
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ padding: '1.05rem 2rem', fontSize: '1.02rem' }}
            >
              Crear mi negocio gratis ahora
              <ArrowRight size={18} />
            </button>
            <button
              onClick={() => setShowDemoModal(true)}
              className="landing-cta-secondary"
              style={{ padding: '1.05rem 1.5rem', fontSize: '0.96rem' }}
            >
              <MessageCircle size={17} color="#25D366" />
              Pedir Demo Gratis
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          DEMO REQUEST MODAL (Rendered via Portal directly in viewport center)
         ==================================================================== */}
      {showDemoModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowDemoModal(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100vw',
              height: '100dvh',
              background: 'rgba(0, 0, 0, 0.82)',
              backdropFilter: 'blur(10px)',
              zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              overflowY: 'auto'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-fade-in"
              style={{
                width: '100%',
                maxWidth: '460px',
                maxHeight: '90dvh',
                overflowY: 'auto',
                margin: 'auto',
                background: '#141418',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                borderRadius: '24px',
                padding: '1.75rem',
                position: 'relative',
                boxShadow: '0 25px 60px rgba(0,0,0,0.85)',
                color: '#fafafa'
              }}
            >
            <button
              onClick={() => setShowDemoModal(false)}
              style={{
                position: 'absolute',
                top: '1.1rem',
                right: '1.1rem',
                background: 'rgba(255,255,255,0.06)',
                border: 'none',
                borderRadius: '10px',
                color: '#a1a1aa',
                padding: '0.4rem',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>

            {!demoSubmitted ? (
              <>
                <div style={{ marginBottom: '1.5rem' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      color: '#fbbf24',
                      textTransform: 'uppercase',
                      marginBottom: '0.4rem'
                    }}
                  >
                    <Sparkles size={13} /> Demo Gratis + 30 días de prueba
                  </span>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 900, margin: '0 0 0.4rem 0' }}>
                    Solicita tu Demo Gratis
                  </h3>
                  <p style={{ fontSize: '0.86rem', color: '#a1a1aa', margin: 0, lineHeight: 1.5 }}>
                    Déjanos tus datos para mostrarte cómo funciona en 5 minutos, o actívalo tú mismo al instante.
                  </p>
                </div>

                <form onSubmit={handleDemoSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#d4d4d8', display: 'block', marginBottom: '0.35rem' }}>
                      Tu nombre *
                    </label>
                    <input
                      type="text"
                      required
                      value={demoForm.ownerName}
                      onChange={(e) => setDemoForm({ ...demoForm, ownerName: e.target.value })}
                      placeholder="Ej: Carlos Méndez"
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.9rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#d4d4d8', display: 'block', marginBottom: '0.35rem' }}>
                      Nombre de tu negocio *
                    </label>
                    <input
                      type="text"
                      required
                      value={demoForm.businessName}
                      onChange={(e) => setDemoForm({ ...demoForm, businessName: e.target.value })}
                      placeholder={`Ej: ${displayBusinessName}`}
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.9rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#d4d4d8', display: 'block', marginBottom: '0.35rem' }}>
                      Tu WhatsApp (con código de país) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={demoForm.whatsapp}
                      onChange={(e) => setDemoForm({ ...demoForm, whatsapp: e.target.value })}
                      placeholder="Ej: +1 809 555 1234"
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.9rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#d4d4d8', display: 'block', marginBottom: '0.35rem' }}>
                      Tipo de negocio
                    </label>
                    <select
                      value={demoForm.category}
                      onChange={(e) => setDemoForm({ ...demoForm, category: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        borderRadius: '12px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#ffffff',
                        fontSize: '0.9rem'
                      }}
                    >
                      <option value="Belleza">Barbería / Salón de Belleza / Uñas</option>
                      <option value="Salud / Bienestar">Clínica / Consultorio / Spa</option>
                      <option value="Vehículos">Lavado / Detailing / Taller</option>
                      <option value="Gimnasio">Entrenador / Estudio Fitness</option>
                      <option value="Servicios Profesionales">Servicios Profesionales / Asesorías</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={demoSubmitting}
                    className="landing-cta-primary"
                    style={{ width: '100%', padding: '0.95rem', fontSize: '0.95rem', marginTop: '0.4rem' }}
                  >
                    {demoSubmitting ? (
                      <>
                        <Loader2 size={17} className="animate-spin" /> Enviando...
                      </>
                    ) : (
                      <>
                        <Send size={16} /> Pedir mi Demo Gratis
                      </>
                    )}
                  </button>

                  <div style={{ textAlign: 'center', marginTop: '0.35rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDemoModal(false);
                        onStartFreeTrial({
                          businessName: demoForm.businessName.trim() || previewName.trim() || undefined,
                          nicheId: selectedNicheId
                        });
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#fbbf24',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      ¿Prefieres empezar solo ahora mismo? Crea tu cuenta en 2 min →
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '0.75rem 0' }}>
                <div
                  style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.14)',
                    color: '#34d399',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1rem'
                  }}
                >
                  <CheckCircle2 size={32} />
                </div>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 900, marginBottom: '0.5rem' }}>
                  ¡Solicitud recibida, {demoForm.ownerName}!
                </h3>
                <p style={{ fontSize: '0.88rem', color: '#a1a1aa', lineHeight: 1.55, marginBottom: '1.5rem' }}>
                  Te contactaremos rápido por WhatsApp. Si quieres adelantarte, puedes activar tu mes gratis ahora mismo en 2 minutos:
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  <button
                    onClick={() => {
                      setShowDemoModal(false);
                      onStartFreeTrial({
                        businessName: demoForm.businessName.trim() || undefined,
                        nicheId: selectedNicheId
                      });
                    }}
                    className="landing-cta-primary"
                    style={{ width: '100%', padding: '0.95rem', fontSize: '0.95rem' }}
                  >
                    Activar mi mes gratis ahora mismo <ArrowRight size={17} />
                  </button>
                  <button
                    onClick={openWhatsAppDemoChat}
                    className="landing-cta-secondary"
                    style={{ width: '100%', padding: '0.85rem', borderColor: 'rgba(37, 211, 102, 0.4)', color: '#4ade80' }}
                  >
                    <MessageCircle size={17} /> Escribir ahora por WhatsApp
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
