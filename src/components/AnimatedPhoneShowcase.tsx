import React, { useEffect, useState } from 'react';
import { ArrowRight, Bell, Calendar, CheckCircle2, Clock, Scissors, Share2, Sparkles, Star, Users } from 'lucide-react';

interface AnimatedPhoneShowcaseProps {
  onShare: () => void;
  onOpenBusinessLanding?: () => void;
}

export const AnimatedPhoneShowcase: React.FC<AnimatedPhoneShowcaseProps> = ({
  onShare,
  onOpenBusinessLanding
}) => {
  // Starts at 28:46 (1,726s) and ticks down live every second
  const [secondsLeft, setSecondsLeft] = useState<number>(28 * 60 + 46);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 28 * 60 + 46));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section className="hub-phone-showcase" aria-label="Recomienda Mi Turno">
      <div className="hub-phone-showcase-grid">
        {/* Left: Hand Holding iPhone with Real Live-Ticking Mi Turno Screen */}
        <div className="hub-phone-stage">
          <div className="hub-phone-frame">
            <img
              src="/hand-phone-mockup.jpg"
              alt="Mano sosteniendo un teléfono con el cronómetro en vivo de Mi Turno"
              loading="lazy"
              className="hub-phone-photo"
            />

            {/* Soft Edge Vignette blending the dark photo into the card */}
            <div className="hub-phone-vignette" aria-hidden="true" />

            {/* Pixel-Matched Interactive Live Screen Inside the iPhone Bezel */}
            <div className="hub-phone-screen" aria-hidden="true">
              {/* Realistic iPhone Top Notch */}
              <div className="hub-phone-notch" />

              {/* Mini App UI matching Mi Estilo Barber Shop (Gold Theme + 28:46 live timer) */}
              <div className="hub-mini-ui">
                {/* Top App Bar */}
                <div className="hub-mini-topbar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3cqw' }}>
                    <img
                      src="/logo-myturn.png"
                      alt=""
                      style={{
                        width: '7.5cqw',
                        height: '7.5cqw',
                        borderRadius: '50%',
                        objectFit: 'cover'
                      }}
                    />
                    <span style={{ fontSize: '6.2cqw', fontWeight: 900, letterSpacing: '0.04em', color: '#f59e0b' }}>
                      MI TURNO
                    </span>
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '2cqw',
                      fontSize: '4.1cqw',
                      fontWeight: 800,
                      color: '#34d399',
                      background: 'rgba(16,185,129,0.12)',
                      border: '1px solid rgba(16,185,129,0.35)',
                      padding: '1cqw 3.2cqw',
                      borderRadius: '999px'
                    }}
                  >
                    <span className="hub-mini-live-dot" /> EN VIVO
                  </span>
                </div>

                {/* Mini Business Header Card (Mi Estilo Barber Shop with soft barbershop cover) */}
                <div
                  className="hub-mini-card"
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    padding: '4.5cqw 5cqw',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4.5cqw'
                  }}
                >
                  <img
                    src="/myturn-local-showcase.jpg"
                    alt=""
                    style={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      bottom: 0,
                      width: '60%',
                      height: '100%',
                      objectFit: 'cover',
                      opacity: 0.45
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(90deg, #17161d 0%, #17161d 42%, rgba(23,22,29,0.62) 72%, rgba(23,22,29,0.35) 100%)'
                    }}
                  />
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      width: '18cqw',
                      height: '18cqw',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, #fef3c7, #f59e0b)',
                      color: '#18181b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      border: '1.5px solid rgba(255,255,255,0.28)'
                    }}
                  >
                    <Scissors style={{ width: '8cqw', height: '8cqw' }} strokeWidth={2.4} />
                  </div>
                  <div style={{ position: 'relative', zIndex: 2, minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '5.5cqw', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      Mi Estilo Barber Shop
                    </div>
                    <div style={{ fontSize: '4.3cqw', color: 'rgba(255,255,255,0.68)', marginTop: '0.8cqw' }}>
                      Especialista
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2.5cqw', marginTop: '1.8cqw', fontSize: '4.1cqw' }}>
                      <span style={{ color: '#34d399', fontWeight: 700 }}>● Abierto</span>
                      <span style={{ color: 'rgba(255,255,255,0.25)' }}>|</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1.2cqw', color: '#ffffff', fontWeight: 700 }}>
                        <Star style={{ width: '4.2cqw', height: '4.2cqw' }} color="#f59e0b" fill="#f59e0b" /> 5.0
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mini "TU PRÓXIMA CITA" Card */}
                <div style={{ position: 'relative', paddingTop: '4.5cqw' }}>
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      background: '#f59e0b',
                      color: '#09090b',
                      padding: '1.4cqw 5cqw',
                      borderRadius: '999px',
                      fontSize: '4.1cqw',
                      fontWeight: 900,
                      letterSpacing: '0.03em',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '1.8cqw',
                      whiteSpace: 'nowrap',
                      zIndex: 2
                    }}
                  >
                    <Calendar style={{ width: '4.2cqw', height: '4.2cqw' }} /> TU PRÓXIMA CITA
                  </div>
                  <div className="hub-mini-card" style={{ padding: '7.5cqw 4.5cqw 4.5cqw' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr', alignItems: 'center', textAlign: 'center', gap: '2cqw' }}>
                      <div>
                        <div style={{ fontSize: '6.2cqw', fontWeight: 800, color: '#fff' }}>10 Dic.</div>
                        <div style={{ fontSize: '4cqw', color: 'rgba(255,255,255,0.55)' }}>Jueves</div>
                      </div>
                      <div style={{ height: '12cqw', background: 'rgba(255,255,255,0.14)' }} />
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1cqw' }}>
                        <Clock style={{ width: '4.6cqw', height: '4.6cqw' }} color="#f59e0b" />
                        <div style={{ fontSize: '5.5cqw', fontWeight: 800, color: '#fff' }}>10:00 a. m.</div>
                      </div>
                    </div>
                    <div
                      style={{
                        marginTop: '4.5cqw',
                        padding: '2.2cqw 4cqw',
                        borderRadius: '999px',
                        border: '1px solid rgba(16,185,129,0.55)',
                        background: 'rgba(16,185,129,0.08)',
                        color: '#34d399',
                        fontSize: '4.3cqw',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2cqw'
                      }}
                    >
                      <CheckCircle2 style={{ width: '4.6cqw', height: '4.6cqw' }} /> Reserva confirmada
                    </div>
                  </div>
                </div>

                {/* Mini Live Animated "MI TURNO" Card */}
                <div
                  className="hub-mini-card"
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    padding: '5.5cqw 4.5cqw 7.5cqw',
                    textAlign: 'center',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3cqw' }}>
                    <span style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.14)' }} />
                    <span style={{ fontSize: '4.1cqw', fontWeight: 700, letterSpacing: '0.14em', color: 'rgba(255,255,255,0.62)' }}>
                      MI TURNO
                    </span>
                    <span style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.14)' }} />
                  </div>

                  <div style={{ fontSize: '12cqw', fontWeight: 900, color: '#f59e0b', lineHeight: 1.05, marginTop: '2cqw' }}>
                    #01
                  </div>

                  {/* Real Live Ticking Chronometer (MM:SS) */}
                  <div className="hub-mini-timer">
                    <span>{mins}</span>
                    <span className="hub-mini-colon">:</span>
                    <span>{secs}</span>
                  </div>

                  <div style={{ fontSize: '4.2cqw', color: 'rgba(255,255,255,0.6)', marginTop: '1cqw' }}>
                    Tiempo estimado para tu cita
                  </div>

                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', margin: '4cqw 0 3.5cqw' }} />

                  <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '2.2cqw', fontSize: '4.3cqw', color: 'rgba(255,255,255,0.75)' }}>
                    <Users style={{ width: '4.6cqw', height: '4.6cqw' }} />
                    <span>
                      <strong style={{ color: '#fff' }}>0</strong> clientes antes que tú
                    </span>
                  </div>

                  <svg
                    viewBox="0 0 400 26"
                    preserveAspectRatio="none"
                    style={{ position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: '6.5cqw' }}
                  >
                    <path d="M0,26 L400,26 L400,4 C315,18 225,24 120,26 Z" fill="#f59e0b" fillOpacity="0.88" />
                  </svg>
                </div>

                {/* Mini Bottom Notification Pill */}
                <div
                  style={{
                    padding: '3cqw 4.5cqw',
                    borderRadius: '999px',
                    border: '1px solid rgba(245,158,11,0.75)',
                    background: 'rgba(24,23,30,0.9)',
                    color: '#fff',
                    fontSize: '4.3cqw',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '2.2cqw'
                  }}
                >
                  <Bell style={{ width: '4.5cqw', height: '4.5cqw' }} color="#f59e0b" /> Activar notificaciones
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Bold Editorial Headline + Share & Learn More CTAs */}
        <div className="hub-phone-copy">
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.32rem 0.8rem',
              borderRadius: '999px',
              background: 'rgba(245,158,11,0.12)',
              border: '1px solid rgba(245,158,11,0.32)',
              color: '#fbbf24',
              fontSize: '0.72rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              width: 'fit-content'
            }}
          >
            <Sparkles size={13} /> Fila en vivo cronometrada
          </span>

          <h3 className="hub-phone-headline">
            Aprovecha <span style={{ color: '#fbbf24' }}>cada segundo</span> de tu tiempo
          </h3>

          <p className="hub-phone-subcopy">
            Comparte <strong style={{ color: '#ffffff' }}>Mi Turno</strong> con ese establecimiento en el que tienes que hacer fila y olvídate de esperar.
          </p>

          <div className="hub-phone-actions">
            <button
              type="button"
              onClick={onShare}
              title="Compartir Mi Turno"
              style={{
                background: 'var(--primary)',
                padding: '0.75rem 1.35rem',
                borderRadius: '999px',
                border: 'none',
                color: '#09090b',
                fontWeight: 900,
                fontSize: '0.88rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
                boxShadow: '0 8px 24px rgba(245, 158, 11, 0.35)'
              }}
            >
              <Share2 size={16} strokeWidth={2.75} />
              Compartir Mi Turno
            </button>

            {onOpenBusinessLanding && (
              <button
                type="button"
                onClick={onOpenBusinessLanding}
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(245, 158, 11, 0.42)',
                  color: '#fbbf24',
                  padding: '0.72rem 1.25rem',
                  borderRadius: '999px',
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                Conocer más <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
