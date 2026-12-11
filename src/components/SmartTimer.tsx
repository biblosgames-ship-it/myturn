import React, { useState, useEffect, useRef } from 'react';
import { Users, Bell, ChevronRight, CheckCircle2 } from 'lucide-react';
import { subscribeDeviceToPush } from '../lib/pushNotifications';

// Chime synthesizer using Web Audio API (native, zero external files)
const playTurnChime = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const now = ctx.currentTime;

    // Note 1: E5 (659.25 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    gain1.gain.setValueAtTime(0.25, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    // Note 2: B5 (987.77 Hz) - brighter energetic bell tone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(987.77, now + 0.15);
    gain2.gain.setValueAtTime(0.3, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.7);
  } catch (e) {
    console.warn('Audio chime could not play:', e);
  }
};

const triggerTurnVibration = () => {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 300]);
    }
  } catch (e) {
    console.warn('Vibration failed:', e);
  }
};

interface SmartTimerProps {
  remainingMinutes?: number;
  remainingClients: number;
  turnNumber: number;
  status: 'waiting' | 'next' | 'in_progress' | 'completed';
  isPaused?: boolean;
  isStalled?: boolean;
  isOpen?: boolean;
  isToday?: boolean;
  targetDateTime?: string | Date | null;
  startedAt?: string | null;
  serviceDuration?: number;
  tenantId?: string;
  sessionId?: string;
  clientName?: string;
  clientPhone?: string;
}

export const SmartTimer: React.FC<SmartTimerProps> = ({
  remainingMinutes: initialMinutes = 30,
  remainingClients,
  turnNumber,
  status,
  isPaused = false,
  isStalled = false,
  targetDateTime = null,
  startedAt = null,
  serviceDuration = 30,
  tenantId,
  sessionId,
  clientName,
  clientPhone
}) => {
  const prevStatusRef = useRef(status);
  const [alertFeedback, setAlertFeedback] = useState<'idle' | 'active' | 'tested'>('idle');
  const [notifGranted, setNotifGranted] = useState<boolean>(() => {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  });

  // Precise calculation of remaining seconds
  const calculateRemainingSeconds = () => {
    if (status === 'completed') return 0;

    // In-service attention chair
    if (status === 'in_progress') {
      const durSec = (serviceDuration || 30) * 60;
      if (startedAt) {
        const startedMs = new Date(startedAt).getTime();
        if (!isNaN(startedMs)) {
          const elapsedSec = Math.floor((Date.now() - startedMs) / 1000);
          return Math.max(0, durSec - elapsedSec);
        }
      }
      return durSec;
    }

    // Exact appointment / queue target timestamp
    if (targetDateTime) {
      const diffSec = Math.floor((new Date(targetDateTime).getTime() - Date.now()) / 1000);
      return Math.max(0, diffSec);
    }

    return Math.max(0, Math.round(initialMinutes * 60));
  };

  const [timeLeft, setTimeLeft] = useState<number>(calculateRemainingSeconds);

  // Sync immediately when targetDateTime, status or startedAt changes
  useEffect(() => {
    setTimeLeft(calculateRemainingSeconds());
  }, [targetDateTime, status, startedAt, serviceDuration, initialMinutes]);

  // Alert with Sound + Vibration + Notification when status becomes 'next' or 'in_progress'
  useEffect(() => {
    const prev = prevStatusRef.current;
    if (prev !== status) {
      if ((status === 'next' || status === 'in_progress') && prev !== 'completed') {
        playTurnChime();
        triggerTurnVibration();

        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(status === 'in_progress' ? '¡Tu Turno ha Comenzado!' : '¡Eres el Siguiente en la Fila!', {
            body:
              status === 'in_progress'
                ? 'Por favor dirígete a la estación de atención.'
                : 'Prepárate, tu turno está a punto de comenzar.',
            icon: '/logo-myturn.png'
          });
        }
      }
      prevStatusRef.current = status;
    }
  }, [status]);

  // Real-time second-by-second ticker
  useEffect(() => {
    if (status === 'completed' || isPaused) return;

    const tick = () => {
      setTimeLeft(calculateRemainingSeconds());
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [targetDateTime, status, isPaused, startedAt, serviceDuration]);

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formattedTurnNumber = `#${String(Math.max(1, turnNumber || 1)).padStart(2, '0')}`;

  const getSubtitle = () => {
    if (status === 'in_progress') {
      return { text: 'Tu turno está en atención ahora', color: '#34d399', pulse: true };
    }
    if (isPaused) {
      return { text: 'El profesional hizo una pausa breve', color: '#f87171', pulse: true };
    }
    if (timeLeft === 0) {
      return { text: '¡Es tu hora! Te llamarán en breve', color: 'var(--primary)', pulse: true };
    }
    if (isStalled) {
      return { text: 'Esperando ser llamado', color: '#f87171', pulse: true };
    }
    return { text: 'Tiempo estimado para tu cita', color: 'rgba(255,255,255,0.62)', pulse: false };
  };

  const subtitle = getSubtitle();

  const handleActivateNotifications = async () => {
    playTurnChime();
    triggerTurnVibration();
    try {
      if (tenantId) {
        const res = await subscribeDeviceToPush({
          tenantId,
          sessionId,
          clientName,
          clientPhone,
        });
        if (res.ok && res.permission === 'granted') {
          setNotifGranted(true);
          setAlertFeedback('active');
          setTimeout(() => setAlertFeedback('idle'), 2800);
          return;
        }
      } else if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
        const res = await Notification.requestPermission();
        if (res === 'granted') {
          setNotifGranted(true);
          setAlertFeedback('active');
          setTimeout(() => setAlertFeedback('idle'), 2600);
          return;
        }
      }
    } catch {
      // Ignore permission prompt errors on unsupported browsers
    }
    setAlertFeedback('tested');
    setTimeout(() => setAlertFeedback('idle'), 2200);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <style>{`
        @keyframes blink-soft {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
        .blinking-timer {
          animation: blink-soft 1.1s infinite;
        }
      `}</style>

      {/* Minimalist Turn Card */}
      <div
        className="card"
        style={{
          textAlign: 'center',
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '20px',
          padding: '1.35rem 1.25rem 1.65rem',
          background: 'linear-gradient(180deg, rgba(28,27,34,0.96) 0%, rgba(18,17,23,0.99) 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 14px 32px -18px rgba(0,0,0,0.85)'
        }}
      >
        {/* Header with subtle side lines */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.85rem', marginBottom: '0.35rem' }}>
          <span style={{ flex: 1, maxWidth: '64px', height: '1px', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.18))' }} />
          <span style={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.16em', color: 'rgba(255,255,255,0.62)', textTransform: 'uppercase' }}>
            MI TURNO
          </span>
          <span style={{ flex: 1, maxWidth: '64px', height: '1px', background: 'linear-gradient(270deg, transparent, rgba(255,255,255,0.18))' }} />
        </div>

        {/* Turn Number */}
        <div
          style={{
            fontSize: '2.3rem',
            fontWeight: 900,
            lineHeight: 1.05,
            letterSpacing: '-0.02em',
            color: status === 'in_progress' ? '#34d399' : 'var(--primary)',
            marginTop: '0.15rem'
          }}
        >
          {formattedTurnNumber}
        </div>

        {/* Clean Pure-White Countdown */}
        <div
          className={isStalled || (timeLeft === 0 && status !== 'completed') ? 'blinking-timer' : ''}
          style={{
            fontSize: 'clamp(2.85rem, 11vw, 3.85rem)',
            fontWeight: 800,
            margin: '0.35rem 0 0.45rem',
            lineHeight: 1.05,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '0.02em',
            color: isPaused ? 'var(--text-muted)' : isStalled ? '#ef4444' : '#ffffff'
          }}
        >
          {isPaused ? '--:--' : formatTime(timeLeft)}
        </div>

        {/* Single Clean Subtitle */}
        <p
          className={subtitle.pulse ? 'animate-pulse' : ''}
          style={{
            fontSize: '0.84rem',
            fontWeight: subtitle.pulse ? 700 : 500,
            color: subtitle.color,
            margin: 0
          }}
        >
          {subtitle.text}
        </p>

        {/* Subtle Divider */}
        <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', margin: '1.05rem 0 0.9rem' }} />

        {/* Single Bottom Stat */}
        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', position: 'relative', zIndex: 2 }}>
          <Users size={16} color="rgba(255,255,255,0.72)" />
          <span style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.72)', fontWeight: 500 }}>
            {status === 'in_progress' ? (
              <strong style={{ color: '#34d399', fontWeight: 800 }}>En atención en estación</strong>
            ) : (
              <>
                <strong style={{ color: '#ffffff', fontWeight: 800 }}>{remainingClients}</strong>{' '}
                {remainingClients === 1 ? 'cliente antes que tú' : 'clientes antes que tú'}
              </>
            )}
          </span>
        </div>

        {/* Subtle Brand-Color Bottom-Right Curved Accent */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 26"
          preserveAspectRatio="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '20px',
            pointerEvents: 'none',
            display: 'block'
          }}
        >
          <path
            d="M0,26 L400,26 L400,4 C315,18 225,24 120,26 Z"
            fill="var(--primary)"
            fillOpacity="0.82"
          />
        </svg>
      </div>

      {/* Clean Full-Width Notification Pill Button */}
      <button
        type="button"
        onClick={handleActivateNotifications}
        style={{
          width: '100%',
          padding: '0.88rem 1.2rem',
          borderRadius: '999px',
          border: '1.5px solid var(--primary)',
          background: 'rgba(24, 23, 30, 0.9)',
          color: '#ffffff',
          display: 'grid',
          gridTemplateColumns: '20px 1fr 20px',
          alignItems: 'center',
          cursor: 'pointer',
          boxShadow: '0 8px 24px -14px rgba(0,0,0,0.8)',
          transition: 'transform 0.15s ease, background 0.2s ease'
        }}
      >
        <span aria-hidden="true" />
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.55rem', fontSize: '0.92rem', fontWeight: 700 }}>
          {alertFeedback !== 'idle' || notifGranted ? (
            <CheckCircle2 size={18} color="var(--primary)" />
          ) : (
            <Bell size={18} color="var(--primary)" />
          )}
          {alertFeedback === 'active'
            ? '¡Notificaciones activadas!'
            : alertFeedback === 'tested'
            ? '¡Alerta lista!'
            : notifGranted
            ? 'Notificaciones activas'
            : 'Activar notificaciones'}
        </span>
        <ChevronRight size={18} color="rgba(255,255,255,0.65)" style={{ justifySelf: 'end' }} />
      </button>
    </div>
  );
};
