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
  Timer,
  MessageCircle,
  Calendar,
  Wallet,
  ChevronDown,
  ChevronUp,
  Play,
  X,
  Zap,
  Store,
  Send,
  Loader2
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  BUSINESS_NICHE_PRESETS,
  getPresetById
} from '../lib/businessPresets';
import { NicheIcon } from './ui/NicheIcon';
import { InteractiveLiveDemo } from './InteractiveLiveDemo';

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
  // Niche state
  const [selectedNicheId, setSelectedNicheId] = useState<string>('barberia');

  // Interactive Time-Saved Calculator State (Principle #5 — Dominican Pesos RD$)
  const [dailyClients, setDailyClients] = useState<number>(14);
  const [avgTicket, setAvgTicket] = useState<number>(500);

  // FAQ & Pricing Billing Cycle State
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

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
  const displayBusinessName = activePreset.defaultBusinessName;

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
    const msg = `¡Hola equipo Mi Turno! Soy ${demoForm.ownerName || 'un dueño de negocio'} de "${demoForm.businessName || displayBusinessName}". Quiero ver una demo gratis y activar mi mes de prueba.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const faqs = [
    {
      q: '¿Tengo que poner tarjeta para el mes gratis?',
      a: 'No. Cero tarjetas ni cobros automáticos. Disfrutas 30 días gratis con citas ilimitadas y luego decides si sigues con el Plan Profesional (RD$500/mes) o Multiusuario (RD$400/mes por profesional).'
    },
    {
      q: '¿Mis clientes tienen que descargar una app?',
      a: 'No. Solo abren tu enlace (miturno.me/tu-negocio) desde WhatsApp, Instagram o tu QR en el local y reservan en 15 segundos desde su navegador.'
    },
    {
      q: '¿Es difícil de configurar?',
      a: 'Para nada. Ya te cargamos los servicios de tu rubro: solo ajustas precios, eliges tu horario y compartes tu link. Queda listo en 2 minutos.'
    },
    {
      q: '¿Por qué es más económico que otras plataformas?',
      a: 'Preferimos un precio justo sin comisiones por cita para que te quedes años con nosotros. Con una sola cita al mes ya se paga solo.'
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

      {/* Contextual Sub-Bar: Single-row compact navigation */}
      <div
        style={{
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(9, 9, 11, 0.72)',
          backdropFilter: 'blur(12px)',
          position: 'relative',
          zIndex: 10
        }}
      >
        <div className="landing-subbar-inner">
          <button
            onClick={onViewDirectory}
            style={{
              background: 'none',
              border: 'none',
              color: '#a1a1aa',
              fontSize: '0.8rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              cursor: 'pointer',
              padding: '0.25rem 0',
              whiteSpace: 'nowrap'
            }}
          >
            <ArrowLeft size={15} />
            <span className="landing-desktop-only">Ver negocios registrados</span>
            <span className="landing-mobile-only">Negocios</span>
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
              onClick={() => scrollToSection('demo-en-vivo')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}
            >
              Demo en vivo
            </button>
            <button
              onClick={() => scrollToSection('calculadora')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}
            >
              Horas ahorradas
            </button>
            <button
              onClick={() => scrollToSection('precios')}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 600 }}
            >
              Precios
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
            <button
              onClick={onLoginExisting}
              style={{
                background: 'none',
                border: 'none',
                color: '#e4e4e7',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <span className="landing-desktop-only">Ya tengo cuenta</span>
              <span className="landing-mobile-only">Entrar</span>
            </button>
            <button
              onClick={() =>
                onStartFreeTrial({
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ padding: '0.45rem 0.85rem', fontSize: '0.78rem', borderRadius: '10px', whiteSpace: 'nowrap' }}
            >
              30 días gratis <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ====================================================================
          SECTION 1: TOP CINEMATIC BARBERSHOP HERO (Visual First on Mobile & Desktop)
         ==================================================================== */}
      <section className="landing-section landing-hero-section">
        <div className="landing-hero-showcase">
          <div className="landing-hero-media">
            <img
              src="/myturn-local-showcase.jpg"
              alt="Mi Turno funcionando en pantalla dentro del local mientras el profesional atiende a su cliente"
              className="landing-hero-img"
            />
            <div aria-hidden="true" className="landing-hero-overlay" />
            <div className="landing-hero-pill-wrap">
              <span className="landing-hero-pill">
                <Sparkles size={12} /> Celular • Tablet • Pantalla en tu local
              </span>
            </div>
          </div>

          <div className="landing-hero-body">
            <div className="landing-hero-copy">
              <h1 className="landing-hero-title">
                Tus manos en tu cliente.{' '}
                <span className="landing-gold-text">Tu agenda en piloto automático.</span>
              </h1>
              <p className="landing-hero-subtitle">
                Citas 24/7, <strong style={{ color: '#fafafa' }}>fila en vivo</strong> y{' '}
                <strong style={{ color: '#fafafa' }}>caja y tienda</strong> listos en 2 minutos.
              </p>
              <div className="landing-hero-trust landing-desktop-only">
                <span>
                  <CheckCircle2 size={14} color="#10b981" /> 30 días gratis
                </span>
                <span>
                  <CheckCircle2 size={14} color="#10b981" /> Sin tarjeta
                </span>
                <span>
                  <CheckCircle2 size={14} color="#10b981" /> Sin descargar apps
                </span>
              </div>
            </div>

            <div className="landing-hero-actions">
              <button
                type="button"
                onClick={() =>
                  onStartFreeTrial({
                    nicheId: selectedNicheId
                  })
                }
                className="landing-cta-primary landing-hero-btn-primary"
              >
                Activar 30 días gratis
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                onClick={() => setShowDemoModal(true)}
                className="landing-cta-secondary landing-hero-btn-secondary"
              >
                <Play size={15} color="#f59e0b" />
                Pedir Demo Gratis
              </button>
              <div className="landing-hero-trust landing-mobile-only-flex">
                <span>
                  <CheckCircle2 size={13} color="#10b981" /> Sin tarjeta
                </span>
                <span>
                  <CheckCircle2 size={13} color="#10b981" /> Sin apps
                </span>
                <span>
                  <CheckCircle2 size={13} color="#10b981" /> Listo en 2 min
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: INTERACTIVE LIVE PRODUCT PREVIEW (Compact & Direct)
         ==================================================================== */}
      <section id="demo-en-vivo" className="landing-section landing-demo-section">
        <div className="landing-hero-grid">
          {/* Left Copy Column — concise on desktop, ultra-clean heading on mobile */}
          <div>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#f59e0b',
                textTransform: 'uppercase',
                letterSpacing: '0.08em'
              }}
            >
              Pruébalo tú mismo
            </span>
            <h2
              style={{
                fontSize: 'clamp(1.65rem, 3.4vw, 2.65rem)',
                fontWeight: 900,
                lineHeight: 1.1,
                letterSpacing: '-0.025em',
                margin: '0.45rem 0 0.7rem 0',
                color: '#ffffff'
              }}
            >
              Tus clientes reservan.{' '}
              <span className="landing-gold-text" style={{ display: 'inline-block' }}>
                Tú atiendes.
              </span>
            </h2>
            <p
              style={{
                fontSize: '0.94rem',
                color: '#a1a1aa',
                lineHeight: 1.55,
                margin: '0 0 1.25rem 0',
                maxWidth: '460px'
              }}
            >
              Alterna entre la vista de tu cliente y tu panel profesional en tiempo real.
            </p>

            {/* Concise highlights shown on desktop to balance the 2-column demo layout */}
            <div
              className="landing-desktop-only"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
                marginBottom: '1.65rem'
              }}
            >
              {[
                'Tus clientes reservan en 15 seg desde WhatsApp o Instagram',
                'Fila en vivo cronometrada sin preguntas por chat',
                'Control de caja, tienda y comisiones en un toque'
              ].map((item) => (
                <div
                  key={item}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    fontSize: '0.9rem',
                    color: '#e4e4e7',
                    fontWeight: 500
                  }}
                >
                  <CheckCircle2 size={16} color="#10b981" style={{ flexShrink: 0 }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="landing-desktop-only">
              <button
                onClick={() =>
                  onStartFreeTrial({
                    nicheId: selectedNicheId
                  })
                }
                className="landing-cta-primary"
                style={{ padding: '0.9rem 1.55rem', fontSize: '0.94rem' }}
              >
                Crear mi página en 2 min
                <ArrowRight size={17} />
              </button>
            </div>
          </div>

          {/* Right Column: Dual-Mode Interactive Real Case Simulator (Soy Cliente / Soy Profesional) */}
          <InteractiveLiveDemo
            onCreateOwnBusiness={() =>
              onStartFreeTrial({
                nicheId: selectedNicheId
              })
            }
          />
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: TARGET IDEAL CLIENTS (2-column compact tiles on mobile)
         ==================================================================== */}
      <section
        style={{
          borderTop: '1px solid rgba(255,255,255,0.06)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(255,255,255,0.015)'
        }}
      >
        <div className="landing-section">
          <div style={{ textAlign: 'center', maxWidth: '620px', margin: '0 auto 1.65rem' }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#f59e0b',
                textTransform: 'uppercase',
                letterSpacing: '0.08em'
              }}
            >
              Plantillas listas por rubro
            </span>
            <h2 style={{ fontSize: 'clamp(1.45rem, 2.8vw, 2.15rem)', fontWeight: 900, marginTop: '0.4rem' }}>
              Hecho para negocios con cita
            </h2>
          </div>

          <div className="landing-niches-grid">
            {BUSINESS_NICHE_PRESETS.map((niche) => (
              <div
                key={niche.id}
                onClick={() => {
                  setSelectedNicheId(niche.id);
                  onStartFreeTrial({ nicheId: niche.id });
                }}
                className="landing-glass-card landing-niche-card"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '11px',
                      background: 'rgba(245, 158, 11, 0.12)',
                      border: '1px solid rgba(245, 158, 11, 0.28)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fbbf24'
                    }}
                  >
                    <NicheIcon name={niche.icon} size={18} color="#fbbf24" />
                  </div>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: '#f59e0b',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem'
                    }}
                  >
                    <span className="landing-desktop-only">Plantilla lista</span>
                    <ArrowRight size={13} />
                  </span>
                </div>
                <h3 style={{ fontSize: '0.96rem', fontWeight: 800, margin: 0 }}>{niche.label}</h3>
                <p className="landing-niche-desc">{niche.painPoint}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4: TIME-SAVED & ROI CALCULATOR
         ==================================================================== */}
      <section id="calculadora" className="landing-section">
        <div
          className="landing-glass-card"
          style={{
            padding: 'clamp(1.25rem, 3.5vw, 2.75rem)',
            borderColor: 'rgba(245, 158, 11, 0.22)',
            background:
              'linear-gradient(145deg, rgba(24,24,27,0.95) 0%, rgba(12,12,15,0.98) 100%)'
          }}
        >
          <div className="landing-calc-grid">
            <div>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: '#f59e0b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em'
                }}
              >
                Calculadora real
              </span>
              <h2
                style={{
                  fontSize: 'clamp(1.45rem, 3vw, 2.3rem)',
                  fontWeight: 900,
                  marginTop: '0.4rem',
                  marginBottom: '0.5rem',
                  lineHeight: 1.15
                }}
              >
                ¿Cuánto tiempo pierdes en WhatsApp?
              </h2>
              <p style={{ color: '#a1a1aa', fontSize: '0.9rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
                Ajusta tus números reales y calcula las horas que recuperas cada mes:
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
                  <span>22 (agenda llena)</span>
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
                    Precio promedio de tu servicio (RD$)
                  </label>
                  <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fbbf24' }}>
                    RD${avgTicket.toLocaleString('es-DO')}
                  </span>
                </div>
                <input
                  type="range"
                  min={250}
                  max={2000}
                  step={50}
                  value={avgTicket}
                  onChange={(e) => setAvgTicket(Number(e.target.value))}
                  className="myturn-slider"
                />
                <div
                  style={{
                    position: 'relative',
                    height: '1.25rem',
                    fontSize: '0.72rem',
                    color: '#71717a',
                    marginTop: '0.35rem'
                  }}
                >
                  {[250, 500, 1000, 1500, 2000].map((tick) => {
                    const ratio = (tick - 250) / (2000 - 250);
                    const isFirst = tick === 250;
                    const isLast = tick === 2000;
                    const isCurrent = avgTicket === tick;
                    return (
                      <button
                        key={tick}
                        type="button"
                        onClick={() => setAvgTicket(tick)}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: isFirst
                            ? 0
                            : isLast
                            ? undefined
                            : `calc(12px + (100% - 24px) * ${ratio})`,
                          right: isLast ? 0 : undefined,
                          transform: isFirst || isLast ? 'none' : 'translateX(-50%)',
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: 'inherit',
                          fontWeight: isCurrent ? 800 : 500,
                          color: isCurrent ? '#fbbf24' : '#71717a',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        RD${tick.toLocaleString('es-DO')}
                      </button>
                    );
                  })}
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
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#34d399', marginTop: '0.2rem' }}>
                    +RD${extraRevenueEstimate.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#a1a1aa' }}>
                    ~{extraAfterHoursMonthly} clientes reservando de noche
                  </div>
                </div>
              </div>

              <button
                onClick={() =>
                  onStartFreeTrial({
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
          SECTION 5: WHAT MAKES MYTURN UNIQUE (Crisp & Scannable)
         ==================================================================== */}
      <section id="diferenciador" className="landing-section">
        <div style={{ maxWidth: '620px', marginBottom: '1.75rem' }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              color: '#f59e0b',
              textTransform: 'uppercase',
              letterSpacing: '0.08em'
            }}
          >
            ¿Por qué Mi Turno?
          </span>
          <h2 style={{ fontSize: 'clamp(1.5rem, 3.2vw, 2.35rem)', fontWeight: 900, marginTop: '0.4rem', lineHeight: 1.15 }}>
            Todo tu negocio en una sola pantalla
          </h2>
        </div>

        <div className="landing-bento-3">
          {/* Differentiator 1 */}
          <div className="landing-glass-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '13px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#34d399'
              }}
            >
              <Timer size={22} />
            </div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, margin: 0 }}>
              1. Fila en vivo cronometrada
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#a1a1aa', lineHeight: 1.5, margin: 0 }}>
              Tu cliente ve el turno actual en su celular y llega justo a tiempo, sin preguntar cuánto falta.
            </p>
          </div>

          {/* Differentiator 2 */}
          <div className="landing-glass-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '13px',
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fbbf24'
              }}
            >
              <QrCode size={22} />
            </div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, margin: 0 }}>
              2. Link propio + Cartel QR
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#a1a1aa', lineHeight: 1.5, margin: 0 }}>
              Sin descargar apps ni mostrar competencia. Comparte en WhatsApp, Instagram o en tu local.
            </p>
          </div>

          {/* Differentiator 3 */}
          <div className="landing-glass-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '13px',
                background: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8'
              }}
            >
              <Wallet size={22} />
            </div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, margin: 0 }}>
              3. Caja, tienda y comisiones
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#a1a1aa', lineHeight: 1.5, margin: 0 }}>
              Agenda, cobros diarios, inventario, comisiones de equipo y CRM sin pagar 4 herramientas.
            </p>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 6: 3-STEP GUIDED LAUNCH (Concise)
         ==================================================================== */}
      <section
        style={{
          borderTop: '1px solid rgba(255,255,255,0.06)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(255,255,255,0.015)'
        }}
      >
        <div className="landing-section">
          <div style={{ textAlign: 'center', maxWidth: '620px', margin: '0 auto 1.85rem' }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#f59e0b',
                textTransform: 'uppercase',
                letterSpacing: '0.08em'
              }}
            >
              Rápido y sin complicaciones
            </span>
            <h2 style={{ fontSize: 'clamp(1.5rem, 3.1vw, 2.3rem)', fontWeight: 900, marginTop: '0.4rem' }}>
              Listo en 2 minutos desde tu celular
            </h2>
          </div>

          <div className="landing-bento-3">
            {[
              {
                step: '01',
                time: '30 seg',
                title: 'Crea tu perfil',
                desc: 'Sube tu logo y obtén al instante tu enlace miturno.me/tu-negocio.',
                icon: <Store size={19} color="#fbbf24" />
              },
              {
                step: '02',
                time: '45 seg',
                title: 'Ajusta precios y horario',
                desc: 'Servicios de tu rubro precargados. Solo editas precios y guardas.',
                icon: <Calendar size={19} color="#fbbf24" />
              },
              {
                step: '03',
                time: '15 seg',
                title: 'Comparte por WhatsApp',
                desc: 'Envía tu enlace o imprime tu QR y recibe tu primera cita hoy.',
                icon: <MessageCircle size={19} color="#34d399" />
              }
            ].map((item) => (
              <div key={item.step} className="landing-glass-card" style={{ padding: '1.35rem', position: 'relative' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 900,
                      color: '#09090b',
                      background: '#f59e0b',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '8px'
                    }}
                  >
                    PASO {item.step}
                  </span>
                  <span style={{ fontSize: '0.73rem', color: '#a1a1aa', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Clock size={12} /> {item.time}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.45rem' }}>
                  {item.icon}
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>{item.title}</h3>
                </div>
                <p style={{ fontSize: '0.86rem', color: '#a1a1aa', lineHeight: 1.5, margin: 0 }}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: '1.85rem' }}>
            <button
              onClick={() =>
                onStartFreeTrial({
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ padding: '0.95rem 1.75rem', fontSize: '0.95rem' }}
            >
              Crear mi negocio gratis (30 días)
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 7: LOW-FRICTION TRANSPARENT PRICING (RD$)
         ==================================================================== */}
      <section id="precios" className="landing-section">
        <div style={{ textAlign: 'center', maxWidth: '660px', margin: '0 auto 1.85rem' }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              color: '#10b981',
              textTransform: 'uppercase',
              letterSpacing: '0.08em'
            }}
          >
            Precios claros • Pesos Dominicanos (RD$)
          </span>
          <h2 style={{ fontSize: 'clamp(1.5rem, 3.2vw, 2.35rem)', fontWeight: 900, marginTop: '0.4rem', marginBottom: '0.55rem' }}>
            1 mes gratis. Luego, menos que una cita.
          </h2>
          <p style={{ color: '#a1a1aa', fontSize: '0.92rem', marginBottom: '1.25rem' }}>
            Sin comisiones ni contratos. Pago anual incluye 1 mes gratis.
          </p>

          {/* Mensual / Anual (1 mes gratis) Switcher */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.35rem',
              borderRadius: '999px',
              background: '#141418',
              border: '1px solid rgba(255,255,255,0.1)'
            }}
          >
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              style={{
                padding: '0.55rem 1.2rem',
                borderRadius: '999px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.84rem',
                fontWeight: 800,
                background: billingCycle === 'monthly' ? '#f59e0b' : 'transparent',
                color: billingCycle === 'monthly' ? '#09090b' : '#a1a1aa',
                transition: 'all 0.2s ease'
              }}
            >
              Pago Mensual
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              style={{
                padding: '0.55rem 1.2rem',
                borderRadius: '999px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.84rem',
                fontWeight: 800,
                background: billingCycle === 'annual' ? '#f59e0b' : 'transparent',
                color: billingCycle === 'annual' ? '#09090b' : '#e4e4e7',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.2s ease'
              }}
            >
              Pago Anual
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 900,
                  padding: '0.15rem 0.5rem',
                  borderRadius: '999px',
                  background: billingCycle === 'annual' ? '#09090b' : 'rgba(16,185,129,0.18)',
                  color: billingCycle === 'annual' ? '#34d399' : '#34d399'
                }}
              >
                1 MES GRATIS
              </span>
            </button>
          </div>
        </div>

        <div className="landing-pricing-grid">
          {/* Free 30-Day Full Trial Tier (Option A) */}
          <div className="landing-glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase' }}>
              Para Comprobarlo Sin Riesgo
            </div>
            <h3 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '0.35rem 0' }}>Prueba Gratis</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', margin: '0.75rem 0 0.5rem' }}>
              <span style={{ fontSize: '2.55rem', fontWeight: 900 }}>RD$0</span>
              <span style={{ color: '#a1a1aa', fontSize: '0.9rem', fontWeight: 600 }}>/ 30 días</span>
            </div>
            <p style={{ fontSize: '0.86rem', color: '#a1a1aa', marginBottom: '1.5rem' }}>
              Un mes completo real sin límite de citas ni tarjeta de crédito. Al terminar, decides si continúas.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, marginBottom: '1.75rem' }}>
              {[
                'Citas ilimitadas durante los 30 días',
                'Tu enlace propio + Cartel QR imprimible',
                'Cola en vivo cronometrada y chat',
                'Control de caja, tienda y reportes',
                'Sin tarjeta ni cobros automáticos'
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
              Activar mi mes gratis
            </button>
          </div>

          {/* Pro Tier — HERO OFFER (RD$500/mes or RD$5,500/año) */}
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
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <Sparkles size={12} /> PRIMER MES RD$0 • EL MÁS ELEGIDO
            </div>

            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase' }}>
              Profesional Independiente
            </div>
            <h3 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '0.35rem 0' }}>Plan Profesional</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', flexWrap: 'wrap', margin: '0.75rem 0 0.35rem' }}>
              <span style={{ fontSize: '2.55rem', fontWeight: 900, color: '#ffffff' }}>
                {billingCycle === 'annual' ? 'RD$5,500' : 'RD$500'}
              </span>
              <span style={{ color: '#a1a1aa', fontSize: '0.9rem', fontWeight: 600 }}>
                {billingCycle === 'annual' ? '/ año' : '/ mes'}
              </span>
              {billingCycle === 'annual' && (
                <span style={{ color: '#71717a', fontSize: '0.84rem', textDecoration: 'line-through' }}>
                  RD$6,000
                </span>
              )}
            </div>
            {billingCycle === 'annual' ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignSelf: 'flex-start',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: '#34d399',
                  background: 'rgba(16,185,129,0.14)',
                  border: '1px solid rgba(16,185,129,0.35)',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '999px',
                  marginBottom: '0.75rem'
                }}
              >
                Pagas 11 meses, disfrutas 12 • Ahorras RD$500
              </div>
            ) : (
              <div style={{ fontSize: '0.74rem', color: '#a1a1aa', marginBottom: '0.75rem' }}>
                O <strong style={{ color: '#34d399' }}>RD$5,500/año</strong> (1 mes gratis)
              </div>
            )}
            <p style={{ fontSize: '0.86rem', color: '#d4d4d8', marginBottom: '1.5rem' }}>
              <strong style={{ color: '#34d399' }}>Hoy pagas RD$0 por 30 días.</strong> Después, se paga solo con 1 sola cita al mes.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, marginBottom: '1.75rem' }}>
              {[
                '1 Profesional • Citas ilimitadas 24/7',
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

          {/* Multi-Pro Tier (RD$400/mes por profesional or RD$4,400/año por profesional) */}
          <div className="landing-glass-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#a78bfa', textTransform: 'uppercase' }}>
              Negocios y Locales con Equipo
            </div>
            <h3 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '0.35rem 0' }}>Plan Multiusuario</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', flexWrap: 'wrap', margin: '0.75rem 0 0.35rem' }}>
              <span style={{ fontSize: '2.55rem', fontWeight: 900 }}>
                {billingCycle === 'annual' ? 'RD$4,400' : 'RD$400'}
              </span>
              <span style={{ color: '#a1a1aa', fontSize: '0.85rem', fontWeight: 600 }}>
                {billingCycle === 'annual' ? '/ año por profesional' : '/ mes por profesional'}
              </span>
              {billingCycle === 'annual' && (
                <span style={{ color: '#71717a', fontSize: '0.82rem', textDecoration: 'line-through' }}>
                  RD$4,800
                </span>
              )}
            </div>
            {billingCycle === 'annual' ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignSelf: 'flex-start',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: '#34d399',
                  background: 'rgba(16,185,129,0.14)',
                  border: '1px solid rgba(16,185,129,0.35)',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '999px',
                  marginBottom: '0.75rem'
                }}
              >
                1 mes gratis • Ahorras RD$400 por profesional
              </div>
            ) : (
              <div style={{ fontSize: '0.74rem', color: '#a1a1aa', marginBottom: '0.75rem' }}>
                O <strong style={{ color: '#34d399' }}>RD$4,400/año c/u</strong> (1 mes gratis)
              </div>
            )}
            <p style={{ fontSize: '0.86rem', color: '#a1a1aa', marginBottom: '1.5rem' }}>
              Desde 2 profesionales en adelante. Control de puestos, comisiones automáticas y agenda propia por profesional.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', flex: 1, marginBottom: '1.75rem' }}>
              {[
                'Todo lo del Plan Profesional',
                'Agenda y cola independiente por profesional',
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
          SECTION 8: ANTI-HYPE MANIFESTO (Crisp 1-liners)
         ==================================================================== */}
      <section className="landing-section" style={{ paddingTop: '0.5rem' }}>
        <div
          className="landing-glass-card"
          style={{
            padding: 'clamp(1.35rem, 3.5vw, 2.4rem)',
            background: 'rgba(255,255,255,0.02)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
            <ShieldCheck size={20} color="#10b981" />
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Sin letra pequeña
            </span>
          </div>
          <h2 style={{ fontSize: 'clamp(1.35rem, 2.6vw, 1.95rem)', fontWeight: 900, marginBottom: '1.25rem' }}>
            Sin humo. Software que funciona.
          </h2>
          <div className="landing-bento-2">
            {[
              {
                title: 'Resultados desde el día uno',
                desc: 'Ordena tu agenda y recupera horas cada semana sin interrupciones.'
              },
              {
                title: 'Rápido en cualquier celular',
                desc: 'Carga al instante, incluso con datos lentos y sin ocupar espacio.'
              },
              {
                title: 'Soporte humano por WhatsApp',
                desc: 'Si necesitas ayuda, te respondemos personas reales.'
              },
              {
                title: 'Tus clientes siempre son tuyos',
                desc: 'Nunca vendemos tus datos ni mostramos anuncios de tu competencia.'
              }
            ].map((item) => (
              <div key={item.title} style={{ display: 'flex', gap: '0.7rem', alignItems: 'flex-start' }}>
                <CheckCircle2 size={17} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <h4 style={{ fontSize: '0.94rem', fontWeight: 800, margin: '0 0 0.2rem 0', color: '#ffffff' }}>
                    {item.title}
                  </h4>
                  <p style={{ fontSize: '0.84rem', color: '#a1a1aa', lineHeight: 1.45, margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 9: SIMPLE FAQ
         ==================================================================== */}
      <section className="landing-section" style={{ maxWidth: '820px' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: 'clamp(1.45rem, 2.8vw, 2rem)', fontWeight: 900 }}>
            Preguntas frecuentes
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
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
                    padding: '1rem 1.15rem',
                    background: 'none',
                    border: 'none',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.85rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontWeight: 700,
                    fontSize: '0.92rem'
                  }}
                >
                  <span>{faq.q}</span>
                  {isOpen ? <ChevronUp size={18} color="#fbbf24" /> : <ChevronDown size={18} color="#71717a" />}
                </button>
                {isOpen && (
                  <div
                    style={{
                      padding: '0 1.15rem 1.05rem',
                      color: '#a1a1aa',
                      fontSize: '0.86rem',
                      lineHeight: 1.55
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
          SECTION 10: FINAL HIGH-CONVERSION CTA BANNER
         ==================================================================== */}
      <section className="landing-section" style={{ paddingTop: '0.5rem', paddingBottom: '4rem' }}>
        <div
          style={{
            borderRadius: '24px',
            padding: 'clamp(1.65rem, 4.5vw, 3.25rem) 1.35rem',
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
              fontSize: '0.72rem',
              fontWeight: 800,
              color: '#fbbf24',
              marginBottom: '0.65rem'
            }}
          >
            <Zap size={14} /> LISTO EN 2 MINUTOS
          </div>
          <h2
            style={{
              fontSize: 'clamp(1.55rem, 3.5vw, 2.5rem)',
              fontWeight: 900,
              maxWidth: '640px',
              margin: '0 auto 0.7rem',
              lineHeight: 1.12
            }}
          >
            Empieza hoy tu mes gratis
          </h2>
          <p
            style={{
              color: '#d4d4d8',
              fontSize: '0.92rem',
              maxWidth: '460px',
              margin: '0 auto 1.5rem',
              lineHeight: 1.5
            }}
          >
            Sin tarjeta. Comparte tu link por WhatsApp y recibe citas mientras trabajas.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <button
              onClick={() =>
                onStartFreeTrial({
                  nicheId: selectedNicheId
                })
              }
              className="landing-cta-primary"
              style={{ padding: '0.95rem 1.75rem', fontSize: '0.96rem' }}
            >
              Crear mi negocio gratis
              <ArrowRight size={17} />
            </button>
            <button
              onClick={() => setShowDemoModal(true)}
              className="landing-cta-secondary"
              style={{ padding: '0.95rem 1.35rem', fontSize: '0.92rem' }}
            >
              <MessageCircle size={16} color="#25D366" />
              Pedir Demo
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
                          businessName: demoForm.businessName.trim() || undefined,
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
