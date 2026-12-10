import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  Banknote,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Crown,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Send,
  Share2,
  ShoppingBag,
  Smile,
  Sparkles,
  Star,
  TrendingUp,
  User,
  Users,
  Volume2,
  Wallet,
  X,
  Zap
} from 'lucide-react';

interface DemoService {
  id: string;
  name: string;
  price: number;
  duration: number;
  icon: 'Scissors' | 'Sparkles' | 'Crown' | 'Smile';
}

interface DemoAppointment {
  id: string;
  clientName: string;
  service: DemoService;
  dayLabel: string;
  time: string;
  status: 'waiting' | 'attending' | 'finished';
  arrived: boolean;
  acceptsEarlyAdvance?: boolean;
  isUserDemo?: boolean;
  remainingServiceSec: number;
}

interface DemoTransaction {
  id: string;
  clientName: string;
  serviceName: string;
  amount: number;
  method: 'Efectivo' | 'Tarjeta' | 'Transf.' | 'Crédito';
  time: string;
}

interface DemoChatMessage {
  id: string;
  sender: 'client' | 'pro';
  text: string;
  time: string;
}

type ProTab = 'cola' | 'finanzas' | 'clientes' | 'mensajeria' | 'agenda' | 'tienda';

const DEMO_SERVICES: DemoService[] = [
  { id: 'corte', name: 'Corte Clásico / Fade', price: 500, duration: 30, icon: 'Scissors' },
  { id: 'barba', name: 'Corte + Barba', price: 750, duration: 45, icon: 'Sparkles' },
  { id: 'especial', name: 'Corte Especial + Diseño', price: 1000, duration: 60, icon: 'Crown' },
  { id: 'nino', name: 'Corte de Niño', price: 400, duration: 25, icon: 'Smile' }
];

const DEMO_DAYS = [
  {
    id: 'hoy-27',
    shortDay: 'HOY',
    dateNum: '27',
    fullLabel: 'Hoy, 27 Nov',
    closed: false,
    occupiedTimes: ['9:00 AM', '9:30 AM', '10:00 AM'],
    recommendedTime: '10:30 AM'
  },
  {
    id: 'sab-28',
    shortDay: 'SÁB',
    dateNum: '28',
    fullLabel: 'Sábado 28 Nov',
    closed: false,
    occupiedTimes: ['10:00 AM', '11:30 AM', '2:00 PM'],
    recommendedTime: '9:30 AM'
  },
  {
    id: 'dom-29',
    shortDay: 'CERRADO',
    dateNum: '29',
    fullLabel: 'Domingo 29 Nov',
    closed: true,
    occupiedTimes: [],
    recommendedTime: ''
  },
  {
    id: 'lun-30',
    shortDay: 'LUN',
    dateNum: '30',
    fullLabel: 'Lunes 30 Nov',
    closed: false,
    occupiedTimes: ['9:30 AM', '3:00 PM'],
    recommendedTime: '10:00 AM'
  },
  {
    id: 'mar-01',
    shortDay: 'MAR',
    dateNum: '01',
    fullLabel: 'Martes 1 Dic',
    closed: false,
    occupiedTimes: ['11:00 AM'],
    recommendedTime: '9:00 AM'
  }
];

const ALL_TIME_SLOTS = [
  '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM',
  '1:00 PM', '1:30 PM', '2:00 PM', '2:30 PM',
  '3:00 PM', '3:30 PM', '4:00 PM', '4:30 PM',
  '5:00 PM'
];

const INITIAL_QUEUE: DemoAppointment[] = [
  {
    id: 'demo-1',
    clientName: 'Alex Martínez',
    service: DEMO_SERVICES[0], // RD$500, 30 min
    dayLabel: 'Hoy, 27 Nov',
    time: '9:00 AM',
    status: 'waiting',
    arrived: true,
    acceptsEarlyAdvance: true,
    remainingServiceSec: 30 * 60
  },
  {
    id: 'demo-2',
    clientName: 'Luis Gómez',
    service: DEMO_SERVICES[1], // RD$750, 45 min
    dayLabel: 'Hoy, 27 Nov',
    time: '9:30 AM',
    status: 'waiting',
    arrived: false,
    acceptsEarlyAdvance: false,
    remainingServiceSec: 45 * 60
  }
];

const INITIAL_TRANSACTIONS: DemoTransaction[] = [
  {
    id: 'tx-init-1',
    clientName: 'Miguel Díaz',
    serviceName: 'Corte Clásico / Fade',
    amount: 500,
    method: 'Efectivo',
    time: '8:15 AM'
  },
  {
    id: 'tx-init-2',
    clientName: 'Pedro Ruiz',
    serviceName: 'Corte + Barba',
    amount: 750,
    method: 'Tarjeta',
    time: '8:45 AM'
  }
];

const INITIAL_CHATS: Record<string, DemoChatMessage[]> = {
  'Alex Martínez': [
    { id: 'm1', sender: 'client', text: 'Hola Carlos, ya llegué al local 👍', time: '8:56 AM' },
    { id: 'm2', sender: 'pro', text: '¡Perfecto Alex! Te paso en 2 minutos.', time: '8:57 AM' }
  ],
  'Luis Gómez': [
    { id: 'm3', sender: 'client', text: 'Voy en camino, llego justo a las 9:30 AM.', time: '9:05 AM' }
  ]
};

const DEMO_STORE_PRODUCTS = [
  { id: 'p1', name: 'Cera Mate Profesional', stock: 12, price: 350 },
  { id: 'p2', name: 'Aceite para Barba Premium', stock: 8, price: 450 },
  { id: 'p3', name: 'Shampoo Anticaspa Barber', stock: 6, price: 400 }
];

const formatRD = (amount: number) =>
  `RD$${amount.toLocaleString('es-DO', { minimumFractionDigits: 0 })}`;

const formatClockHMS = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const formatClockMS = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const renderServiceIcon = (icon: DemoService['icon'], size = 16, color = '#fbbf24') => {
  switch (icon) {
    case 'Sparkles':
      return <Sparkles size={size} color={color} />;
    case 'Crown':
      return <Crown size={size} color={color} />;
    case 'Smile':
      return <Smile size={size} color={color} />;
    default:
      return <Scissors size={size} color={color} />;
  }
};

const WhatsAppIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 14,
  color = '#25D366'
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
    <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1Zm0 0a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
  </svg>
);

interface InteractiveLiveDemoProps {
  onCreateOwnBusiness: () => void;
}

export const InteractiveLiveDemo: React.FC<InteractiveLiveDemoProps> = ({
  onCreateOwnBusiness
}) => {
  const [roleView, setRoleView] = useState<'client' | 'pro'>('client');
  const [queue, setQueue] = useState<DemoAppointment[]>(INITIAL_QUEUE);

  // Client Booking Flow States (Cliente 1 -> Cliente 7)
  const [clientStage, setClientStage] = useState<
    'home' | 'step1' | 'step2' | 'step3' | 'step3b' | 'step4' | 'confirmed' | 'live_timer'
  >('home');
  const [selectedService, setSelectedService] = useState<DemoService>(DEMO_SERVICES[0]);
  const [selectedDayId, setSelectedDayId] = useState<string>('hoy-27');
  const [selectedTime, setSelectedTime] = useState<string>('10:30 AM');
  const [clientNameInput, setClientNameInput] = useState<string>('Juan (Tú)');
  const [acceptsEarlyAdvance, setAcceptsEarlyAdvance] = useState<boolean>(false);
  const [scheduledWaitSec, setScheduledWaitSec] = useState<number>(75 * 60);
  const [alertPinged, setAlertPinged] = useState<boolean>(false);
  const [autoAlarmNotice, setAutoAlarmNotice] = useState<string | null>(null);
  const lastAlarmBucketRef = useRef<number | null>(null);

  // Professional Navigation, Status & Interactive Modules
  const [proTab, setProTab] = useState<ProTab>('cola');
  const [isShopOpen, setIsShopOpen] = useState<boolean>(true);
  const [isQueuePaused, setIsQueuePaused] = useState<boolean>(false);
  const [transactions, setTransactions] = useState<DemoTransaction[]>(INITIAL_TRANSACTIONS);
  const [chatMessages, setChatMessages] = useState<Record<string, DemoChatMessage[]>>(INITIAL_CHATS);
  const [activeChatClient, setActiveChatClient] = useState<string>('Alex Martínez');
  const [chatDraft, setChatDraft] = useState<string>('');

  // Professional Checkout & Receipt States (Prefecional 1 -> Prefecional 4)
  const [checkoutApt, setCheckoutApt] = useState<DemoAppointment | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'Efectivo' | 'Tarjeta' | 'Transf.' | 'Crédito'>('Efectivo');
  const [receiptData, setReceiptData] = useState<{
    clientName: string;
    serviceName: string;
    amount: number;
    method: string;
    txId: string;
  } | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [proCompletedCount, setProCompletedCount] = useState<number>(0);

  const selectedDay = DEMO_DAYS.find((d) => d.id === selectedDayId) || DEMO_DAYS[0];

  // Tick every second: counts down any actively attended client AND the client's live wait clock
  // Respects the Pro "PAUSAR ON/OFF" toggle!
  useEffect(() => {
    if (isQueuePaused) return;
    const interval = setInterval(() => {
      setQueue((prev) => {
        const hasAttending = prev.some((item) => item.status === 'attending');
        if (hasAttending) {
          return prev.map((item) => {
            if (item.status === 'attending' && item.remainingServiceSec > 0) {
              return { ...item, remainingServiceSec: item.remainingServiceSec - 1 };
            }
            return item;
          });
        }

        // Once the visitor has booked their turn, keep the live wait countdown ticking
        // second by second even before the barber taps "ATENDER" in the Pro view.
        const hasUserBooking = prev.some((item) => item.isUserDemo && item.status === 'waiting');
        if (!hasUserBooking) return prev;

        const firstWaitingAheadIdx = prev.findIndex(
          (item) => item.status === 'waiting' && !item.isUserDemo && item.remainingServiceSec > 1
        );
        if (firstWaitingAheadIdx === -1) return prev;

        return prev.map((item, idx) =>
          idx === firstWaitingAheadIdx
            ? { ...item, remainingServiceSec: item.remainingServiceSec - 1 }
            : item
        );
      });

      // Natural 1-sec tick toward the client's original scheduled time (used when "Hora exacta" is active)
      setScheduledWaitSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isQueuePaused]);

  const activeQueue = queue.filter((a) => a.status !== 'finished');
  const userAptIndex = activeQueue.findIndex((a) => a.isUserDemo);
  const userApt = queue.find((a) => a.isUserDemo) || null;
  const clientsAhead = userAptIndex >= 0 ? userAptIndex : 0;

  // Dynamic queue wait (drops immediately when barber finishes someone early)
  const queueWaitSeconds =
    userAptIndex > 0
      ? activeQueue
          .slice(0, userAptIndex)
          .reduce((sum, item) => sum + item.remainingServiceSec, 0)
      : 0;

  // Client controls their own schedule rule:
  // - acceptsEarlyAdvance ON  -> clock automatically updates to queueWaitSeconds
  // - acceptsEarlyAdvance OFF -> clock respects their scheduled time (never pulls them earlier!)
  const userAcceptsAdvance = userApt ? Boolean(userApt.acceptsEarlyAdvance) : acceptsEarlyAdvance;
  const userWaitSeconds = userAcceptsAdvance
    ? queueWaitSeconds
    : Math.max(scheduledWaitSec, queueWaitSeconds);
  const userWaitMinutes = Math.ceil(userWaitSeconds / 60);

  const handlePlayAlertPing = () => {
    setAlertPinged(true);
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1175, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch {
      // Audio blocked by browser policy; visual feedback still plays
    }
    setTimeout(() => setAlertPinged(false), 1800);
  };

  // Automatic smart alarm in the last 15 minutes (every 5 minutes: 15, 10, 5, 0 min)
  useEffect(() => {
    if (!userApt || userApt.status !== 'waiting') return;
    if (userWaitSeconds > 15 * 60) {
      lastAlarmBucketRef.current = null;
      return;
    }
    // Buckets: 15 (11-15 min), 10 (6-10 min), 5 (1-5 min), 0 (0 min)
    const bucket = userWaitSeconds === 0 ? 0 : Math.ceil(userWaitSeconds / 300) * 5;
    if (lastAlarmBucketRef.current !== bucket) {
      lastAlarmBucketRef.current = bucket;
      handlePlayAlertPing();
      setAutoAlarmNotice(
        bucket === 0
          ? 'Alarma automática: ¡Es tu turno ahora! Pasa a la silla.'
          : `Alarma automática (${bucket} min): Tu turno está cerca — suena cada 5 min en los últimos 15 min.`
      );
    }
  }, [userWaitSeconds, userApt]);

  const handleToggleClientEarlyAdvance = () => {
    const next = !userAcceptsAdvance;
    setAcceptsEarlyAdvance(next);
    setQueue((prev) =>
      prev.map((item) =>
        item.isUserDemo ? { ...item, acceptsEarlyAdvance: next } : item
      )
    );
  };

  const handleConfirmClientBooking = () => {
    const cleanName = clientNameInput.trim() || 'Juan (Tú)';
    const initialQueueWait = activeQueue
      .filter((a) => !a.isUserDemo)
      .reduce((sum, item) => sum + item.remainingServiceSec, 0);
    setScheduledWaitSec(initialQueueWait);
    lastAlarmBucketRef.current = null;
    setAutoAlarmNotice(null);

    const newApt: DemoAppointment = {
      id: `demo-user-${Date.now()}`,
      clientName: cleanName,
      service: selectedService,
      dayLabel: selectedDay.fullLabel,
      time: selectedTime,
      status: 'waiting',
      arrived: false,
      acceptsEarlyAdvance,
      isUserDemo: true,
      remainingServiceSec: selectedService.duration * 60
    };
    setQueue((prev) => [...prev.filter((a) => !a.isUserDemo), newApt]);
    setChatMessages((prev) => ({
      ...prev,
      [cleanName]: prev[cleanName] || [
        {
          id: `welcome-${Date.now()}`,
          sender: 'client',
          text: `Hola, acabo de reservar ${selectedService.name} para ${selectedDay.fullLabel} a las ${selectedTime}.`,
          time: 'Ahora'
        }
      ]
    }));
    setClientStage('confirmed');
  };

  const handleOpenAppChatForClient = (clientName: string) => {
    setActiveChatClient(clientName);
    setChatMessages((prev) => ({
      ...prev,
      [clientName]: prev[clientName] || [
        {
          id: `init-${Date.now()}`,
          sender: 'pro',
          text: `¡Hola ${clientName}! Cualquier consulta sobre tu turno estamos por aquí.`,
          time: 'Ahora'
        }
      ]
    }));
    setCheckoutApt(null);
    setReceiptData(null);
    setProTab('mensajeria');
  };

  const handleSendWhatsAppPreview = (clientName: string) => {
    setSyncNotice(
      `WhatsApp listo para ${clientName}: "Hola ${clientName}, tu turno en Mi Estilo Barber Shop está próximo."`
    );
  };

  const handleSendChatReply = (customText?: string) => {
    const text = (customText ?? chatDraft).trim();
    if (!text) return;
    setChatMessages((prev) => ({
      ...prev,
      [activeChatClient]: [
        ...(prev[activeChatClient] || []),
        { id: `msg-${Date.now()}`, sender: 'pro', text, time: 'Ahora' }
      ]
    }));
    if (!customText) setChatDraft('');
  };

  const handleProAttend = (aptId: string) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id === aptId) {
          return { ...item, status: 'attending', arrived: true };
        }
        return item;
      })
    );
    const target = queue.find((i) => i.id === aptId);
    if (target && !target.isUserDemo) {
      setSyncNotice(
        `Atendiendo a ${target.clientName}. Toca "LISTO" para cobrar y liberar el espacio.`
      );
    } else if (target?.isUserDemo) {
      setSyncNotice(
        `¡Estás atendiendo a ${target.clientName}! Toca "Soy Cliente" arriba para ver su pantalla en vivo.`
      );
    }
  };

  const handleProToggleArrived = (aptId: string) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === aptId ? { ...item, arrived: !item.arrived } : item))
    );
  };

  const handleProRegisterPayment = () => {
    if (!checkoutApt) return;
    const finished = checkoutApt;
    const txId = `#TX-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    setQueue((prev) =>
      prev.map((item) => (item.id === finished.id ? { ...item, status: 'finished' } : item))
    );
    setTransactions((prev) => [
      {
        id: txId,
        clientName: finished.clientName,
        serviceName: finished.service.name,
        amount: finished.service.price,
        method: paymentMethod,
        time: finished.time
      },
      ...prev
    ]);
    setProCompletedCount((c) => c + 1);
    setReceiptData({
      clientName: finished.clientName,
      serviceName: finished.service.name,
      amount: finished.service.price,
      method: paymentMethod,
      txId
    });
    setCheckoutApt(null);

    if (!finished.isUserDemo) {
      const remainingBeforeUser = activeQueue.filter(
        (a, idx) => a.id !== finished.id && (userAptIndex === -1 || idx < userAptIndex) && !a.isUserDemo
      );
      const newMinutes = remainingBeforeUser.reduce((acc, a) => acc + Math.ceil(a.remainingServiceSec / 60), 0);
      setSyncNotice(
        userApt
          ? userApt.acceptsEarlyAdvance
            ? `¡Reloj de ${userApt.clientName} actualizado automáticamente! Bajó a ${newMinutes} min (alarma cada 5 min en los últimos 15 min).`
            : `Pago registrado. ${userApt.clientName} eligió Hora fija (${userApt.time}), su reloj respetó su horario sin adelantarse.`
          : `¡Pago de ${formatRD(finished.service.price)} registrado! La fila avanzó en tiempo real.`
      );
    } else {
      setSyncNotice(`¡Turno de ${finished.clientName} completado y cobrado (${formatRD(finished.service.price)})!`);
    }
  };

  const handleResetDemo = () => {
    setQueue(INITIAL_QUEUE.map((q) => ({ ...q })));
    setClientStage('home');
    setSelectedService(DEMO_SERVICES[0]);
    setSelectedDayId('hoy-27');
    setSelectedTime('10:30 AM');
    setAcceptsEarlyAdvance(false);
    setScheduledWaitSec(75 * 60);
    setAutoAlarmNotice(null);
    lastAlarmBucketRef.current = null;
    setProTab('cola');
    setIsShopOpen(true);
    setIsQueuePaused(false);
    setTransactions(INITIAL_TRANSACTIONS);
    setChatMessages(INITIAL_CHATS);
    setActiveChatClient('Alex Martínez');
    setChatDraft('');
    setCheckoutApt(null);
    setReceiptData(null);
    setSyncNotice(null);
    setProCompletedCount(0);
    setRoleView('client');
  };

  // Decide which top role button should pulse to guide the visitor!
  const shouldPulseProTab =
    roleView === 'client' && clientStage === 'live_timer' && userApt?.status === 'waiting' && clientsAhead > 0;
  const shouldPulseClientTab =
    roleView === 'pro' && proCompletedCount > 0 && Boolean(userApt) && !checkoutApt && !receiptData;

  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: '470px', minWidth: 0, margin: '0 auto' }}>
      <div
        className="landing-glass-card"
        style={{
          width: '100%',
          minWidth: 0,
          padding: 'clamp(0.75rem, 3vw, 1.15rem)',
          borderColor:
            roleView === 'pro'
              ? 'rgba(59, 130, 246, 0.45)'
              : 'rgba(245, 158, 11, 0.32)',
          boxShadow:
            roleView === 'pro'
              ? '0 30px 70px -25px rgba(0,0,0,0.9), 0 0 45px -18px rgba(59, 130, 246, 0.28)'
              : '0 30px 70px -25px rgba(0,0,0,0.9), 0 0 45px -18px rgba(245, 158, 11, 0.24)',
          transition: 'border-color 0.3s ease, box-shadow 0.3s ease'
        }}
      >
        {/* Top Label + Live Indicator + Reset */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            marginBottom: '0.75rem',
            gap: '0.45rem'
          }}
        >
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              color: roleView === 'pro' ? '#60a5fa' : '#fbbf24',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem'
            }}
          >
            <Sparkles size={13} />
            Demo Interactiva • Caso Real
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={handleResetDemo}
              title="Reiniciar simulación"
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '999px',
                color: '#a1a1aa',
                fontSize: '0.66rem',
                fontWeight: 700,
                padding: '0.2rem 0.55rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={11} /> Reiniciar
            </button>
            <span
              style={{
                fontSize: '0.68rem',
                color: '#34d399',
                fontWeight: 800,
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
              EN VIVO
            </span>
          </div>
        </div>

        {/* DUAL ROLE SWITCHER: SOY CLIENTE | SOY PROFESIONAL */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
            gap: '0.4rem',
            padding: '0.28rem',
            borderRadius: '14px',
            background: '#09090b',
            border: '1px solid rgba(255,255,255,0.09)',
            marginBottom: '0.85rem'
          }}
        >
          <button
            type="button"
            onClick={() => setRoleView('client')}
            className={shouldPulseClientTab ? 'demo-pulse-gold' : undefined}
            style={{
              padding: '0.62rem 0.45rem',
              borderRadius: '11px',
              border:
                roleView === 'client'
                  ? '1px solid #f59e0b'
                  : shouldPulseClientTab
                  ? '1px solid rgba(245, 158, 11, 0.7)'
                  : '1px solid transparent',
              background:
                roleView === 'client'
                  ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                  : 'transparent',
              color: roleView === 'client' ? '#09090b' : '#e4e4e7',
              fontWeight: 900,
              fontSize: 'clamp(0.73rem, 3.2vw, 0.82rem)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s'
            }}
          >
            <User size={14} />
            Soy Cliente
            {userApt && roleView === 'pro' && (
              <span
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 900,
                  background: '#f59e0b',
                  color: '#09090b',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '999px'
                }}
              >
                {userWaitMinutes}m
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setRoleView('pro')}
            className={shouldPulseProTab ? 'demo-pulse-blue' : undefined}
            style={{
              padding: '0.62rem 0.45rem',
              borderRadius: '11px',
              border:
                roleView === 'pro'
                  ? '1px solid #3b82f6'
                  : shouldPulseProTab
                  ? '1px solid rgba(59, 130, 246, 0.8)'
                  : '1px solid transparent',
              background:
                roleView === 'pro'
                  ? 'linear-gradient(135deg, #3b82f6, #2563eb)'
                  : 'transparent',
              color: roleView === 'pro' ? '#ffffff' : '#e4e4e7',
              fontWeight: 900,
              fontSize: 'clamp(0.73rem, 3.2vw, 0.82rem)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s',
              position: 'relative'
            }}
          >
            <Scissors size={14} />
            Soy Profesional
            {userApt && roleView === 'client' && (
              <span
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 900,
                  background: '#ef4444',
                  color: '#ffffff',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '999px'
                }}
              >
                +1
              </span>
            )}
          </button>
        </div>

        {/* ====================================================================
            SIMULATED PHONE FRAME (CLIENT OR PROFESSIONAL VIEW)
           ==================================================================== */}
        <div
          style={{
            background: '#09090b',
            border: '1px solid rgba(255,255,255,0.09)',
            borderRadius: '20px',
            padding: 'clamp(0.7rem, 2.8vw, 1rem)',
            width: '100%',
            minWidth: 0,
            minHeight: '475px',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.8rem',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          {/* Mini App Top Bar inside Simulator */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.4rem',
              paddingBottom: '0.6rem',
              borderBottom: '1px solid rgba(255,255,255,0.07)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <img src="/logo-minurno-5.png" alt="Mi Turno" style={{ height: '20px', width: 'auto' }} />
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 900,
                  letterSpacing: '1.5px',
                  color: roleView === 'pro' ? '#60a5fa' : '#f59e0b'
                }}
              >
                MI TURNO
              </span>
            </div>
            <span
              style={{
                fontSize: '0.68rem',
                color: '#a1a1aa',
                background: 'rgba(255,255,255,0.04)',
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.08)'
              }}
            >
              miturno.me/<strong style={{ color: '#fbbf24' }}>mi-estilo</strong>
            </span>
          </div>

          {/* ==================================================================
              VIEW A: SOY CLIENTE (Screens Cliente 1 -> Cliente 7)
             ================================================================== */}
          {roleView === 'client' && (
            <>
              {/* Business Profile Header (Minimalist Luxury Format matching production ClientView) */}
              {(clientStage === 'home' || clientStage === 'live_timer') && (
                <div
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    background: '#16151a',
                    border: '1px solid rgba(255,255,255,0.09)',
                    borderRadius: '18px',
                    padding: '0.85rem 0.9rem',
                    boxShadow: '0 10px 24px -16px rgba(0,0,0,0.85)'
                  }}
                >
                  {/* Soft Barbershop Cover Fading from Right */}
                  <img
                    src="/myturn-local-showcase.jpg"
                    alt=""
                    aria-hidden="true"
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
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(90deg, #16151a 0%, #16151a 38%, rgba(22,21,26,0.78) 56%, rgba(22,21,26,0.28) 84%, rgba(22,21,26,0.45) 100%)'
                    }}
                  />

                  <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                    <div style={{ position: 'relative', width: '54px', height: '54px', flexShrink: 0 }}>
                      <img
                        src="/demo-mi-estilo-logo.png"
                        alt="Mi Estilo Barber Shop"
                        style={{
                          width: '54px',
                          height: '54px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '2px solid rgba(255,255,255,0.18)',
                          boxShadow: '0 6px 16px rgba(0,0,0,0.45)',
                          background: '#ffffff',
                          display: 'block'
                        }}
                      />
                      <img
                        src="/demo-barber-avatar.png"
                        alt="Carlos Santana"
                        style={{
                          width: '22px',
                          height: '22px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          position: 'absolute',
                          bottom: '-2px',
                          right: '-2px',
                          border: '2px solid #16151a'
                        }}
                      />
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: '0.98rem',
                          fontWeight: 800,
                          color: '#ffffff',
                          letterSpacing: '-0.02em',
                          lineHeight: 1.2,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          textShadow: '0 1px 8px rgba(0,0,0,0.6)'
                        }}
                      >
                        Mi Estilo Barber Shop
                      </div>
                      <div style={{ fontSize: '0.73rem', fontWeight: 500, color: 'rgba(255,255,255,0.7)', marginTop: '0.12rem' }}>
                        Especialista
                      </div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          marginTop: '0.3rem',
                          flexWrap: 'wrap'
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.28rem',
                            color: isShopOpen ? '#34d399' : '#f87171',
                            fontWeight: 700
                          }}
                        >
                          <span
                            style={{
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              background: isShopOpen ? '#10b981' : '#ef4444',
                              boxShadow: isShopOpen ? '0 0 6px #10b981' : '0 0 6px #ef4444'
                            }}
                          />
                          {isShopOpen ? 'Abierto' : 'Cerrado'}
                        </span>
                        <span style={{ color: 'rgba(255,255,255,0.22)' }}>|</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', color: 'rgba(255,255,255,0.75)' }}>
                          <Star size={11} fill="#f59e0b" color="#f59e0b" />
                          <strong style={{ color: '#ffffff', fontWeight: 800 }}>5.0</strong>
                          <span style={{ fontSize: '0.68rem' }}>(48 reseñas)</span>
                        </span>
                      </div>
                    </div>

                    <ChevronRight size={16} color="rgba(255,255,255,0.7)" style={{ flexShrink: 0 }} />
                  </div>
                </div>
              )}

              {/* CLIENTE 1: HOME SCREEN */}
              {clientStage === 'home' && (
                <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {/* Guided Hint */}
                  <div
                    style={{
                      background: '#141418',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '16px',
                      padding: '1rem',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: '0.98rem', fontWeight: 900, color: '#ffffff', marginBottom: '0.2rem' }}>
                      ¿Listo para tu cita?
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#a1a1aa', marginBottom: '0.85rem' }}>
                      Reserva ahora y sigue tu turno en tiempo real.
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientStage('step1')}
                      className="demo-pulse-gold"
                      style={{
                        width: '100%',
                        padding: '0.85rem 1rem',
                        borderRadius: '12px',
                        border: 'none',
                        background: '#f59e0b',
                        color: '#09090b',
                        fontWeight: 900,
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem'
                      }}
                    >
                      Agendar Turno Ahora <ArrowRight size={16} />
                    </button>
                  </div>

                  {/* En Vivo: La Cola (Occupied by Alex & Luis) */}
                  <div
                    style={{
                      background: '#141418',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '16px',
                      padding: '0.85rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#ffffff', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <LayoutGrid size={14} color="#f59e0b" /> En Vivo: La Cola ({activeQueue.length})
                      </span>
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          color: !isShopOpen ? '#f87171' : isQueuePaused ? '#fbbf24' : '#34d399',
                          background: !isShopOpen
                            ? 'rgba(239,68,68,0.14)'
                            : isQueuePaused
                            ? 'rgba(245,158,11,0.14)'
                            : 'rgba(16,185,129,0.14)',
                          padding: '0.18rem 0.55rem',
                          borderRadius: '999px'
                        }}
                      >
                        {!isShopOpen ? 'Cerrado' : isQueuePaused ? 'En Pausa' : 'Abierto'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {activeQueue.map((item, idx) => (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.45rem 0.6rem',
                            borderRadius: '10px',
                            background: item.status === 'attending' ? 'rgba(16,185,129,0.09)' : 'rgba(255,255,255,0.025)',
                            border: item.status === 'attending' ? '1px solid rgba(16,185,129,0.35)' : '1px solid rgba(255,255,255,0.06)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span
                              style={{
                                width: '22px',
                                height: '22px',
                                borderRadius: '50%',
                                background: item.status === 'attending' ? '#10b981' : '#27272a',
                                color: item.status === 'attending' ? '#09090b' : '#a1a1aa',
                                fontSize: '0.7rem',
                                fontWeight: 900,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              {idx + 1}
                            </span>
                            <div>
                              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#fafafa' }}>
                                {item.clientName}
                              </div>
                              <div style={{ fontSize: '0.66rem', color: '#a1a1aa' }}>
                                {item.service.name} • {item.time}
                              </div>
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              color: item.status === 'attending' ? '#34d399' : '#fbbf24'
                            }}
                          >
                            {item.status === 'attending'
                              ? `Atendiendo ${formatClockMS(item.remainingServiceSec)}`
                              : 'En espera'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Services Preview */}
                  <div
                    style={{
                      background: '#141418',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '16px',
                      padding: '0.8rem'
                    }}
                  >
                    <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#a1a1aa', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>
                      SERVICIOS DEL PROFESIONAL (RD$)
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.45rem' }}>
                      {DEMO_SERVICES.map((srv) => (
                        <div
                          key={srv.id}
                          onClick={() => {
                            setSelectedService(srv);
                            setClientStage('step2');
                          }}
                          style={{
                            padding: '0.5rem 0.6rem',
                            borderRadius: '10px',
                            background: '#09090b',
                            border: '1px solid rgba(255,255,255,0.07)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            cursor: 'pointer'
                          }}
                        >
                          <div style={{ flexShrink: 0 }}>{renderServiceIcon(srv.icon, 14, '#fbbf24')}</div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fafafa', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {srv.name}
                            </div>
                            <div style={{ fontSize: '0.66rem', color: '#a1a1aa' }}>
                              <strong style={{ color: '#fbbf24' }}>{formatRD(srv.price)}</strong> • {srv.duration}m
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* CLIENTE 2: PASO 1 DE 4 — SELECCIONA UN SERVICIO */}
              {clientStage === 'step1' && (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '18px',
                    padding: '1.1rem',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.85rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#f59e0b' }}>PASO 1 DE 5</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffffff' }}>Selecciona un Servicio</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientStage('home')}
                      style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    {DEMO_SERVICES.map((srv, idx) => (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => {
                          setSelectedService(srv);
                          setClientStage('step2');
                        }}
                        className={idx === 0 ? 'demo-pulse-gold' : undefined}
                        style={{
                          width: '100%',
                          padding: '0.8rem 0.9rem',
                          borderRadius: '13px',
                          background: '#09090b',
                          border: idx === 0 ? '1.5px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                          color: '#fafafa',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '10px',
                              background: 'rgba(245,158,11,0.12)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            {renderServiceIcon(srv.icon, 17, '#fbbf24')}
                          </div>
                          <div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>{srv.name}</div>
                            <div style={{ fontSize: '0.72rem', color: '#a1a1aa' }}>{srv.duration} min</div>
                          </div>
                        </div>
                        <div style={{ fontSize: '0.96rem', fontWeight: 900, color: '#fbbf24' }}>
                          {formatRD(srv.price)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* CLIENTE 3: PASO 2 DE 4 — ELIGE TU PROFESIONAL */}
              {clientStage === 'step2' && (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '18px',
                    padding: '1.1rem',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#f59e0b' }}>PASO 2 DE 5</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffffff' }}>Elige tu Profesional</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientStage('step1')}
                      style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setClientStage('step3')}
                    className="demo-pulse-gold"
                    style={{
                      width: '100%',
                      padding: '1rem',
                      borderRadius: '14px',
                      background: 'rgba(245, 158, 11, 0.1)',
                      border: '1.5px solid #f59e0b',
                      color: '#fafafa',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.9rem',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <img
                      src="/demo-barber-avatar.png"
                      alt="Carlos Santana"
                      style={{
                        width: '50px',
                        height: '50px',
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '2px solid #f59e0b'
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.98rem', fontWeight: 900 }}>Carlos Santana</div>
                      <div style={{ fontSize: '0.76rem', color: '#a1a1aa' }}>Barbero Especialista • ★ 5.0</div>
                    </div>
                    <ArrowRight size={18} color="#fbbf24" />
                  </button>

                  <div style={{ fontSize: '0.75rem', color: '#71717a', textAlign: 'center', marginTop: 'auto' }}>
                    Servicio elegido: <strong style={{ color: '#fbbf24' }}>{selectedService.name} ({formatRD(selectedService.price)})</strong>
                  </div>
                </div>
              )}

              {/* CLIENTE 4: PASO 3 DE 4 — ELIGE FECHA Y HORARIO */}
              {clientStage === 'step3' && (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '18px',
                    padding: '1.1rem',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.85rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#f59e0b' }}>PASO 3 DE 5</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffffff' }}>Elige Fecha y Horario</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientStage('step2')}
                      style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Interactive Multi-Day Strip */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, color: '#a1a1aa' }}>
                        SELECCIONA EL DÍA
                      </span>
                      <span style={{ fontSize: '0.64rem', color: '#fbbf24', fontWeight: 700 }}>
                        {selectedDay.fullLabel}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.28rem' }}>
                      {DEMO_DAYS.map((day) => {
                        const isSelected = day.id === selectedDayId;
                        return (
                          <button
                            key={day.id}
                            type="button"
                            disabled={day.closed}
                            onClick={() => {
                              setSelectedDayId(day.id);
                              if (day.recommendedTime) setSelectedTime(day.recommendedTime);
                            }}
                            style={{
                              padding: '0.45rem 0.2rem',
                              borderRadius: '10px',
                              background: day.closed
                                ? 'rgba(239,68,68,0.07)'
                                : isSelected
                                ? '#f59e0b'
                                : '#09090b',
                              border: day.closed
                                ? '1px solid rgba(239,68,68,0.28)'
                                : isSelected
                                ? '1px solid #f59e0b'
                                : '1px solid rgba(255,255,255,0.1)',
                              color: day.closed ? '#f87171' : isSelected ? '#09090b' : '#e4e4e7',
                              textAlign: 'center',
                              fontWeight: isSelected ? 900 : 700,
                              cursor: day.closed ? 'not-allowed' : 'pointer',
                              transition: 'all 0.18s ease'
                            }}
                          >
                            <div style={{ fontSize: day.closed ? '0.5rem' : '0.58rem', letterSpacing: '0.02em' }}>
                              {day.shortDay}
                            </div>
                            <div style={{ fontSize: '0.94rem', fontWeight: 900 }}>{day.dateNum}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Available vs Occupied Time Slots (9:00 AM - 5:00 PM) */}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, color: '#a1a1aa' }}>
                        HORARIOS (9:00 AM – 5:00 PM)
                      </span>
                      <span style={{ fontSize: '0.62rem', color: '#f87171', fontWeight: 700 }}>
                        {selectedDay.occupiedTimes.length} ocupados
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: '0.38rem',
                        maxHeight: '225px',
                        overflowY: 'auto',
                        paddingRight: '2px'
                      }}
                    >
                      {ALL_TIME_SLOTS.map((timeLabel) => {
                        const occupied = selectedDay.occupiedTimes.includes(timeLabel);
                        const recommended = !occupied && selectedDay.recommendedTime === timeLabel;
                        return (
                          <button
                            key={timeLabel}
                            type="button"
                            disabled={occupied}
                            onClick={() => {
                              setSelectedTime(timeLabel);
                              setClientStage('step3b');
                            }}
                            className={recommended ? 'demo-pulse-gold' : undefined}
                            style={{
                              padding: '0.5rem 0.25rem',
                              borderRadius: '9px',
                              background: occupied
                                ? 'rgba(255,255,255,0.02)'
                                : recommended
                                ? 'rgba(245, 158, 11, 0.16)'
                                : '#09090b',
                              border: occupied
                                ? '1px dashed rgba(239,68,68,0.28)'
                                : recommended
                                ? '1.5px solid #f59e0b'
                                : '1px solid rgba(255,255,255,0.1)',
                              color: occupied ? '#52525b' : recommended ? '#fbbf24' : '#fafafa',
                              fontWeight: 800,
                              fontSize: '0.73rem',
                              cursor: occupied ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: '0.08rem'
                            }}
                          >
                            <span style={{ textDecoration: occupied ? 'line-through' : 'none' }}>
                              {timeLabel}
                            </span>
                            {occupied && (
                              <span style={{ fontSize: '0.52rem', color: '#ef4444', fontWeight: 800 }}>
                                OCUPADO
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* PASO 4 DE 5 — PREFERENCIA DE HORARIO (Hora Exacta vs Ajustar si se libera espacio) */}
              {clientStage === 'step3b' && (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '18px',
                    padding: '1.1rem',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#f59e0b' }}>PASO 4 DE 5</div>
                      <div style={{ fontSize: '1.12rem', fontWeight: 900, color: '#ffffff' }}>Preferencia de Horario</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientStage('step3')}
                      style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <p style={{ fontSize: '0.76rem', color: '#a1a1aa', margin: 0, lineHeight: 1.4 }}>
                    Elegiste <strong style={{ color: '#fff' }}>{selectedTime}</strong>. ¿Qué prefieres si el profesional termina antes?
                  </p>

                  {/* Option 1: Flexible */}
                  <button
                    type="button"
                    onClick={() => {
                      setAcceptsEarlyAdvance(true);
                      setClientStage('step4');
                    }}
                    className="demo-pulse-gold"
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.88rem 0.85rem',
                      borderRadius: '14px',
                      background: acceptsEarlyAdvance ? 'rgba(16,185,129,0.12)' : '#09090b',
                      border: acceptsEarlyAdvance ? '1.5px solid #10b981' : '1px solid rgba(16,185,129,0.4)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem'
                    }}
                  >
                    <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'rgba(16,185,129,0.16)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Zap size={18} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#ffffff' }}>Ajustar si se libera espacio</span>
                        <span style={{ fontSize: '0.56rem', fontWeight: 900, padding: '0.1rem 0.4rem', borderRadius: '999px', background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>MÁS RÁPIDO</span>
                      </div>
                      <p style={{ fontSize: '0.68rem', color: '#a1a1aa', margin: '0.18rem 0 0', lineHeight: 1.35 }}>
                        Tu reloj se adelanta solo y te avisamos para pasar antes.
                      </p>
                    </div>
                    <ChevronRight size={16} color="#34d399" style={{ flexShrink: 0 }} />
                  </button>

                  {/* Option 2: Exact */}
                  <button
                    type="button"
                    onClick={() => {
                      setAcceptsEarlyAdvance(false);
                      setClientStage('step4');
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.88rem 0.85rem',
                      borderRadius: '14px',
                      background: !acceptsEarlyAdvance ? 'rgba(245,158,11,0.1)' : '#09090b',
                      border: !acceptsEarlyAdvance ? '1.5px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem'
                    }}
                  >
                    <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'rgba(245,158,11,0.14)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Clock size={18} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#ffffff' }}>Hora Exacta</span>
                        <span style={{ fontSize: '0.56rem', fontWeight: 800, padding: '0.1rem 0.4rem', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', color: '#a1a1aa' }}>FIJO</span>
                      </div>
                      <p style={{ fontSize: '0.68rem', color: '#a1a1aa', margin: '0.18rem 0 0', lineHeight: 1.35 }}>
                        Mantener mi cita fija a las {selectedTime} aunque se desocupe antes.
                      </p>
                    </div>
                    <ChevronRight size={16} color="#a1a1aa" style={{ flexShrink: 0 }} />
                  </button>
                </div>
              )}

              {/* CLIENTE 5: PASO 5 DE 5 — CONFIRMAR RESERVA */}
              {clientStage === 'step4' && (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '18px',
                    padding: '1.1rem',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.85rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#f59e0b' }}>PASO 5 DE 5</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffffff' }}>Confirmar Reserva</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setClientStage('step3b')}
                      style={{ background: 'none', border: 'none', color: '#a1a1aa', cursor: 'pointer' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div style={{ textAlign: 'center' }}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '50%',
                        background: 'rgba(16,185,129,0.14)',
                        color: '#34d399',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '0.35rem'
                      }}
                    >
                      <Clock size={22} />
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800 }}>Resumen de la Cita</div>
                  </div>

                  <div
                    style={{
                      background: '#09090b',
                      borderRadius: '13px',
                      padding: '0.85rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                      fontSize: '0.8rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#a1a1aa' }}>Servicio</span>
                      <strong>{selectedService.name}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#a1a1aa' }}>Precio</span>
                      <strong style={{ color: '#fbbf24' }}>{formatRD(selectedService.price)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#a1a1aa' }}>Profesional</span>
                      <strong>Carlos Santana</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#a1a1aa' }}>Fecha y Hora</span>
                      <strong>{selectedDay.fullLabel} • {selectedTime}</strong>
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.68rem', fontWeight: 800, color: '#a1a1aa', display: 'block', marginBottom: '0.3rem' }}>
                      TU NOMBRE (PUEDES EDITARLO)
                    </label>
                    <input
                      type="text"
                      value={clientNameInput}
                      onChange={(e) => setClientNameInput(e.target.value)}
                      placeholder="Ej: Juan Pérez"
                      style={{
                        width: '100%',
                        padding: '0.62rem 0.8rem',
                        borderRadius: '10px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.14)',
                        color: '#ffffff',
                        fontSize: '0.84rem',
                        fontWeight: 700
                      }}
                    />
                  </div>

                  {/* Client-Controlled Early Advance Preference Toggle */}
                  <button
                    type="button"
                    onClick={() => setAcceptsEarlyAdvance((v) => !v)}
                    style={{
                      width: '100%',
                      padding: '0.62rem 0.72rem',
                      borderRadius: '12px',
                      background: acceptsEarlyAdvance
                        ? 'rgba(16,185,129,0.1)'
                        : 'rgba(255,255,255,0.03)',
                      border: acceptsEarlyAdvance
                        ? '1px solid rgba(16,185,129,0.45)'
                        : '1px solid rgba(255,255,255,0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: 800,
                          color: acceptsEarlyAdvance ? '#34d399' : '#fafafa',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.32rem'
                        }}
                      >
                        <Zap size={12} color={acceptsEarlyAdvance ? '#34d399' : '#fbbf24'} />
                        {acceptsEarlyAdvance
                          ? 'Adelanto automático activado'
                          : '¿Puedes llegar antes si se desocupa?'}
                      </div>
                      <div style={{ fontSize: '0.64rem', color: '#a1a1aa', marginTop: '0.12rem', lineHeight: 1.35 }}>
                        {acceptsEarlyAdvance
                          ? 'Tu reloj se ajustará solo y sonará alarma cada 5 min en los últimos 15 min.'
                          : `Hora fija (${selectedTime}): tu reloj no se adelantará aunque el barbero termine antes.`}
                      </div>
                    </div>
                    <div
                      style={{
                        width: '36px',
                        height: '20px',
                        borderRadius: '999px',
                        background: acceptsEarlyAdvance ? '#10b981' : '#27272a',
                        padding: '2px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: acceptsEarlyAdvance ? 'flex-end' : 'flex-start',
                        flexShrink: 0,
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <span
                        style={{
                          width: '16px',
                          height: '16px',
                          borderRadius: '50%',
                          background: '#ffffff',
                          display: 'block'
                        }}
                      />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleConfirmClientBooking}
                    className="demo-pulse-gold"
                    style={{
                      width: '100%',
                      padding: '0.85rem',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#f59e0b',
                      color: '#09090b',
                      fontWeight: 900,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                      marginTop: 'auto'
                    }}
                  >
                    Confirmar Reservación
                  </button>
                </div>
              )}

              {/* CLIENTE 6: ¡CITA CONFIRMADA! */}
              {clientStage === 'confirmed' && (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '18px',
                    padding: '1.15rem',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    textAlign: 'center',
                    gap: '0.85rem'
                  }}
                >
                  <div
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '50%',
                      background: '#10b981',
                      color: '#052e16',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 0 24px rgba(16,185,129,0.45)'
                    }}
                  >
                    <CheckCircle2 size={28} />
                  </div>
                  <div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>¡Turno Confirmado!</div>
                    <div style={{ fontSize: '0.78rem', color: '#a1a1aa' }}>
                      Tu cita en Mi Estilo Barber Shop ha sido registrada.
                    </div>
                  </div>

                  <div
                    style={{
                      width: '100%',
                      padding: '1rem',
                      borderRadius: '16px',
                      background: '#09090b',
                      border: '1px solid rgba(16,185,129,0.4)'
                    }}
                  >
                    <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#34d399' }}>
                      TU POSICIÓN EN COLA
                    </div>
                    <div style={{ fontSize: '2.35rem', fontWeight: 900, color: '#ffffff', lineHeight: 1.1, margin: '0.2rem 0' }}>
                      #{userAptIndex >= 0 ? userAptIndex + 1 : 3}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#a1a1aa' }}>
                      Tiempo estimado:{' '}
                      <strong style={{ color: '#fbbf24' }}>{userWaitMinutes} min</strong>
                    </div>
                  </div>

                  <div
                    style={{
                      width: '100%',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '0.5rem',
                      fontSize: '0.72rem',
                      color: '#d4d4d8'
                    }}
                  >
                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: '#09090b', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                      <Calendar size={13} color="#fbbf24" /> Google Calendar
                    </div>
                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: '#09090b', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                      <Calendar size={13} color="#34d399" /> Apple / Outlook
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setClientStage('live_timer')}
                    className="demo-pulse-white"
                    style={{
                      width: '100%',
                      padding: '0.88rem',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#ffffff',
                      color: '#09090b',
                      fontWeight: 900,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                      marginTop: 'auto'
                    }}
                  >
                    Ver mi Turno en Vivo
                  </button>
                </div>
              )}

              {/* CLIENTE 7: MINIMALIST LIVE COUNTDOWN CLOCK (Synced with Pro Actions!) */}
              {clientStage === 'live_timer' && (() => {
                const rawDayLabel = userApt?.dayLabel || selectedDay.fullLabel;
                const dayParts = rawDayLabel.split(',');
                const topDateDisplay = dayParts.length > 1 ? dayParts[1].trim() : rawDayLabel;
                const subWeekdayDisplay = dayParts.length > 1 ? dayParts[0].trim() : 'Confirmado';
                const formattedTurn = `#${String(userAptIndex >= 0 ? userAptIndex + 1 : 1).padStart(2, '0')}`;
                const displaySeconds =
                  userApt?.status === 'finished'
                    ? 0
                    : userApt?.status === 'attending'
                    ? userApt.remainingServiceSec
                    : userWaitSeconds;
                const displayClock =
                  displaySeconds >= 3600 ? formatClockHMS(displaySeconds) : formatClockMS(displaySeconds);
                const isAttending = userApt?.status === 'attending';
                const isFinished = userApt?.status === 'finished';

                return (
                  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', flex: 1 }}>
                    {/* Minimalist "TU PRÓXIMA CITA" Card with Floating Pill */}
                    <div style={{ position: 'relative', paddingTop: '0.72rem' }}>
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          zIndex: 3,
                          background: isAttending || isFinished ? '#10b981' : '#f59e0b',
                          color: '#09090b',
                          padding: '0.26rem 0.9rem',
                          borderRadius: '999px',
                          fontSize: '0.67rem',
                          fontWeight: 900,
                          letterSpacing: '0.04em',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          whiteSpace: 'nowrap',
                          boxShadow: '0 6px 16px rgba(0,0,0,0.45)'
                        }}
                      >
                        <Calendar size={12} strokeWidth={2.5} />
                        {isFinished ? 'CITA COMPLETADA' : isAttending ? 'EN ATENCIÓN AHORA' : 'TU PRÓXIMA CITA'}
                      </div>

                      <div
                        style={{
                          borderRadius: '18px',
                          padding: '1.35rem 0.95rem 0.95rem',
                          background: 'linear-gradient(180deg, rgba(28,27,34,0.96) 0%, rgba(18,17,23,0.99) 100%)',
                          border: '1px solid rgba(255,255,255,0.1)'
                        }}
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr', alignItems: 'center', gap: '0.45rem', textAlign: 'center' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15rem' }}>
                            <Calendar size={15} color="#f59e0b" />
                            <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.15 }}>
                              {topDateDisplay}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.6)', fontWeight: 500 }}>
                              {subWeekdayDisplay}
                            </span>
                          </div>

                          <div style={{ width: '1px', height: '46px', background: 'rgba(255,255,255,0.14)' }} />

                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                            <Clock size={15} color="#f59e0b" />
                            <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.15 }}>
                              {(userApt?.time || selectedTime).replace('AM', 'a. m.').replace('PM', 'p. m.')}
                            </span>
                          </div>
                        </div>

                        <div
                          style={{
                            marginTop: '0.85rem',
                            padding: '0.46rem 0.85rem',
                            borderRadius: '999px',
                            border: '1px solid rgba(16,185,129,0.55)',
                            background: 'rgba(16,185,129,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.4rem'
                          }}
                        >
                          <CheckCircle2 size={14} color="#34d399" />
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#34d399' }}>
                            {isFinished
                              ? '¡Corte completado! Gracias'
                              : isAttending
                              ? 'Servicio en curso con Carlos'
                              : 'Reserva confirmada'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Minimalist "MI TURNO" Card with Pure-White Countdown & Curved Accent */}
                    <div
                      style={{
                        position: 'relative',
                        overflow: 'hidden',
                        borderRadius: '18px',
                        padding: '1.1rem 1rem 1.35rem',
                        textAlign: 'center',
                        background: 'linear-gradient(180deg, rgba(28,27,34,0.96) 0%, rgba(18,17,23,0.99) 100%)',
                        border: '1px solid rgba(255,255,255,0.1)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.65rem', marginBottom: '0.25rem' }}>
                        <span style={{ flex: 1, maxWidth: '54px', height: '1px', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.18))' }} />
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.62)' }}>
                          MI TURNO
                        </span>
                        <span style={{ flex: 1, maxWidth: '54px', height: '1px', background: 'linear-gradient(270deg, transparent, rgba(255,255,255,0.18))' }} />
                      </div>

                      <div
                        style={{
                          fontSize: '1.85rem',
                          fontWeight: 900,
                          lineHeight: 1.05,
                          color: isAttending || isFinished ? '#34d399' : '#f59e0b'
                        }}
                      >
                        {formattedTurn}
                      </div>

                      <div
                        style={{
                          fontSize: 'clamp(2.35rem, 6vw, 2.9rem)',
                          fontWeight: 800,
                          color: isQueuePaused ? '#71717a' : '#ffffff',
                          fontVariantNumeric: 'tabular-nums',
                          letterSpacing: '0.02em',
                          lineHeight: 1.08,
                          margin: '0.25rem 0 0.35rem'
                        }}
                      >
                        {isQueuePaused ? '--:--' : displayClock}
                      </div>

                      <p
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: isAttending || isQueuePaused ? 700 : 500,
                          color: isQueuePaused
                            ? '#f87171'
                            : isAttending || isFinished
                            ? '#34d399'
                            : 'rgba(255,255,255,0.62)',
                          margin: 0
                        }}
                      >
                        {isQueuePaused
                          ? 'El profesional hizo una pausa breve'
                          : isFinished
                          ? 'Turno finalizado con éxito'
                          : isAttending
                          ? 'Tu turno está en atención ahora'
                          : 'Tiempo estimado para tu cita'}
                      </p>

                      <div style={{ height: '1px', background: 'rgba(255,255,255,0.08)', margin: '0.85rem 0 0.72rem' }} />

                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', position: 'relative', zIndex: 2 }}>
                        <Users size={14} color="rgba(255,255,255,0.7)" />
                        <span style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.72)', fontWeight: 500 }}>
                          {isAttending ? (
                            <strong style={{ color: '#34d399', fontWeight: 800 }}>En la estación de atención</strong>
                          ) : (
                            <>
                              <strong style={{ color: '#ffffff', fontWeight: 800 }}>{clientsAhead}</strong>{' '}
                              {clientsAhead === 1 ? 'cliente antes que tú' : 'clientes antes que tú'}
                            </>
                          )}
                        </span>
                      </div>

                      {/* Subtle Gold Bottom-Right Curved Accent */}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 400 26"
                        preserveAspectRatio="none"
                        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: '16px', pointerEvents: 'none', display: 'block' }}
                      >
                        <path
                          d="M0,26 L400,26 L400,4 C315,18 225,24 120,26 Z"
                          fill={isAttending || isFinished ? '#10b981' : '#f59e0b'}
                          fillOpacity="0.85"
                        />
                      </svg>
                    </div>

                    {/* Clean Full-Width Notification Pill */}
                    <button
                      type="button"
                      onClick={handlePlayAlertPing}
                      style={{
                        width: '100%',
                        padding: '0.72rem 1rem',
                        borderRadius: '999px',
                        border: '1.5px solid #f59e0b',
                        background: 'rgba(24,23,30,0.9)',
                        color: '#ffffff',
                        display: 'grid',
                        gridTemplateColumns: '16px 1fr 16px',
                        alignItems: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <span aria-hidden="true" />
                      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 700 }}>
                        {alertPinged ? <CheckCircle2 size={15} color="#34d399" /> : <Bell size={15} color="#f59e0b" />}
                        {alertPinged ? '¡Alerta sonando!' : 'Activar notificaciones'}
                      </span>
                      <ChevronRight size={15} color="rgba(255,255,255,0.65)" style={{ justifySelf: 'end' }} />
                    </button>

                    {/* Client-Only Schedule Control (Compact interactive toggle for B2B Demo) */}
                    {userApt?.status === 'waiting' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={handleToggleClientEarlyAdvance}
                          style={{
                            width: '100%',
                            padding: '0.48rem 0.7rem',
                            borderRadius: '11px',
                            background: userAcceptsAdvance ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.03)',
                            border: userAcceptsAdvance ? '1px solid rgba(16,185,129,0.4)' : '1px solid rgba(255,255,255,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.5rem',
                            cursor: 'pointer'
                          }}
                        >
                          <span style={{ fontSize: '0.67rem', fontWeight: 800, color: userAcceptsAdvance ? '#34d399' : '#d4d4d8', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                            <Zap size={12} color={userAcceptsAdvance ? '#34d399' : '#a1a1aa'} />
                            {userAcceptsAdvance ? 'Adelanto automático: ACTIVADO' : `Hora fija (${userApt?.time || selectedTime}): no adelantar`}
                          </span>
                          <span style={{ fontSize: '0.62rem', fontWeight: 900, color: userAcceptsAdvance ? '#09090b' : '#fbbf24', background: userAcceptsAdvance ? '#34d399' : 'rgba(245,158,11,0.14)', padding: '0.14rem 0.45rem', borderRadius: '6px' }}>
                            {userAcceptsAdvance ? 'ON' : 'ACTIVAR'}
                          </span>
                        </button>

                        {autoAlarmNotice && (
                          <div
                            className="animate-fade-in"
                            style={{
                              padding: '0.45rem 0.65rem',
                              borderRadius: '10px',
                              background: 'rgba(245,158,11,0.14)',
                              border: '1px solid rgba(245,158,11,0.45)',
                              color: '#fde68a',
                              fontSize: '0.67rem',
                              fontWeight: 800,
                              textAlign: 'left'
                            }}
                          >
                            {autoAlarmNotice}
                          </div>
                        )}
                      </div>
                    )}

                  {/* Interactive Prompt to Switch to Professional View */}
                  {userApt?.status !== 'finished' && (
                    <button
                      type="button"
                      onClick={() => setRoleView('pro')}
                      className="demo-pulse-blue"
                      style={{
                        width: '100%',
                        padding: '0.78rem 0.9rem',
                        borderRadius: '13px',
                        background: 'rgba(59, 130, 246, 0.14)',
                        border: '1.5px solid #3b82f6',
                        color: '#93c5fd',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        textAlign: 'left',
                        marginTop: 'auto'
                      }}
                    >
                      <span>
                        <strong style={{ color: '#ffffff' }}>Paso siguiente:</strong> Entra a <strong>Soy Profesional</strong> y atiende la cola para ver bajar este reloj en vivo
                      </span>
                      <ArrowRight size={16} color="#60a5fa" style={{ flexShrink: 0 }} />
                    </button>
                  )}
                </div>
                );
              })()}
            </>
          )}

          {/* ==================================================================
              VIEW B: SOY PROFESIONAL (Screens Prefecional 1 -> Prefecional 4)
             ================================================================== */}
          {roleView === 'pro' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.62rem', flex: 1 }}>
              {/* Top Business Status Controls: PAUSAR OFF/ON + ABIERTO/CERRADO */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isQueuePaused;
                    setIsQueuePaused(next);
                    setSyncNotice(
                      next
                        ? 'Cola en pausa (PAUSAR ON): el reloj del cliente se detuvo temporalmente.'
                        : 'Cola reanudada (PAUSAR OFF): el reloj volvió a correr en tiempo real.'
                    );
                  }}
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 900,
                    color: isQueuePaused ? '#fbbf24' : '#e4e4e7',
                    border: isQueuePaused
                      ? '1px solid #f59e0b'
                      : '1px solid rgba(59,130,246,0.5)',
                    background: isQueuePaused ? 'rgba(245,158,11,0.16)' : '#0f1014',
                    padding: '0.32rem 0.68rem',
                    borderRadius: '999px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {isQueuePaused ? (
                    <>
                      <Pause size={11} color="#fbbf24" /> PAUSAR ON
                    </>
                  ) : (
                    <>
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          border: '1.5px solid #a1a1aa',
                          display: 'inline-block'
                        }}
                      />
                      PAUSAR OFF
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !isShopOpen;
                    setIsShopOpen(next);
                    setSyncNotice(
                      next
                        ? 'Local ABIERTO: tus clientes ya pueden reservar desde tu enlace.'
                        : 'Local CERRADO: el estado se actualizó al instante en Vista Cliente.'
                    );
                  }}
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 900,
                    color: isShopOpen ? '#34d399' : '#f87171',
                    border: isShopOpen
                      ? '1px solid rgba(16,185,129,0.55)'
                      : '1px solid rgba(239,68,68,0.55)',
                    background: isShopOpen ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                    padding: '0.32rem 0.72rem',
                    borderRadius: '999px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    boxShadow: isShopOpen ? '0 0 12px rgba(16,185,129,0.18)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: isShopOpen ? '#10b981' : '#ef4444',
                      display: 'inline-block'
                    }}
                  />
                  {isShopOpen ? 'ABIERTO' : 'CERRADO'}
                </button>
              </div>

              {/* Interactive Pro Navigation Tabs: Cola, Finanzas, Clientes, Mensajería, Agenda, Tienda */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.32rem' }}>
                {(
                  [
                    { id: 'cola', label: `Cola (${activeQueue.length})`, icon: LayoutGrid },
                    { id: 'finanzas', label: 'Finanzas', icon: Wallet },
                    { id: 'clientes', label: 'Clientes', icon: Users },
                    { id: 'mensajeria', label: 'Mensajería', icon: MessageSquare },
                    { id: 'agenda', label: 'Agenda', icon: Calendar },
                    { id: 'tienda', label: 'Tienda', icon: ShoppingBag }
                  ] as const
                ).map((tab) => {
                  const active = proTab === tab.id && !checkoutApt && !receiptData;
                  const IconComp = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setCheckoutApt(null);
                        setReceiptData(null);
                        setProTab(tab.id);
                      }}
                      style={{
                        padding: '0.38rem 0.35rem',
                        borderRadius: '10px',
                        background: active ? '#3b82f6' : '#18181b',
                        border: active ? '1px solid #60a5fa' : '1px solid rgba(255,255,255,0.06)',
                        color: active ? '#ffffff' : '#a1a1aa',
                        fontSize: '0.69rem',
                        fontWeight: active ? 900 : 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.28rem',
                        transition: 'all 0.16s ease'
                      }}
                    >
                      <IconComp size={12} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact Dismissible Action Feedback Pill (Only when triggered) */}
              {syncNotice && (
                <div
                  className="animate-fade-in"
                  style={{
                    padding: '0.45rem 0.65rem',
                    borderRadius: '10px',
                    background: 'rgba(59, 130, 246, 0.14)',
                    border: '1px solid rgba(59, 130, 246, 0.35)',
                    color: '#dbeafe',
                    fontSize: '0.69rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                    lineHeight: 1.35
                  }}
                >
                  <span>{syncNotice}</span>
                  <button
                    type="button"
                    onClick={() => setSyncNotice(null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#93c5fd',
                      cursor: 'pointer',
                      padding: '0.1rem',
                      flexShrink: 0
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {/* PREFECIONAL 3: FINALIZAR SERVICIO (CHECKOUT) */}
              {checkoutApt ? (
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#141418',
                    border: '1px solid rgba(59,130,246,0.4)',
                    borderRadius: '16px',
                    padding: '0.95rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                    flex: 1
                  }}
                >
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#ffffff' }}>
                      Finalizar Servicio
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#a1a1aa' }}>
                      Registra el pago para <strong style={{ color: '#fafafa' }}>{checkoutApt.clientName}</strong>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#a1a1aa', marginBottom: '0.35rem' }}>
                      FORMATO DE PAGO
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                      {(['Efectivo', 'Tarjeta', 'Transf.', 'Crédito'] as const).map((method) => {
                        const active = paymentMethod === method;
                        return (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPaymentMethod(method)}
                            style={{
                              padding: '0.52rem',
                              borderRadius: '10px',
                              background: active ? 'rgba(59,130,246,0.16)' : '#09090b',
                              border: active ? '1.5px solid #3b82f6' : '1px solid rgba(255,255,255,0.1)',
                              color: active ? '#60a5fa' : '#e4e4e7',
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <CreditCard size={13} /> {method.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '0.75rem',
                      borderRadius: '12px',
                      background: '#09090b',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#a1a1aa' }}>
                      <span>Servicio:</span>
                      <strong style={{ color: '#ffffff' }}>{checkoutApt.service.name}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '0.2rem' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 800 }}>Total a Cobrar:</span>
                      <span style={{ fontSize: '1.3rem', fontWeight: 900, color: '#60a5fa' }}>
                        {formatRD(checkoutApt.service.price)}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.6fr', gap: '0.5rem', marginTop: 'auto' }}>
                    <button
                      type="button"
                      onClick={() => setCheckoutApt(null)}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '11px',
                        background: '#09090b',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#e4e4e7',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: 'pointer'
                      }}
                    >
                      Cerrar
                    </button>
                    <button
                      type="button"
                      onClick={handleProRegisterPayment}
                      className="demo-pulse-blue"
                      style={{
                        padding: '0.75rem',
                        borderRadius: '11px',
                        background: '#3b82f6',
                        border: 'none',
                        color: '#ffffff',
                        fontWeight: 900,
                        fontSize: '0.82rem',
                        cursor: 'pointer'
                      }}
                    >
                      REGISTRAR PAGO
                    </button>
                  </div>
                </div>
              ) : receiptData ? (
                /* PREFECIONAL 4: COMPROBANTE DE PAGO (RECEIPT) */
                <div
                  className="animate-fade-in"
                  style={{
                    background: '#ffffff',
                    color: '#09090b',
                    borderRadius: '16px',
                    padding: '1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.55rem',
                    flex: 1
                  }}
                >
                  <img
                    src="/demo-mi-estilo-logo.png"
                    alt="Mi Estilo Barber Shop"
                    style={{ width: '44px', height: '44px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div style={{ fontSize: '0.95rem', fontWeight: 900 }}>Mi Estilo Barber Shop</div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, borderTop: '1px solid #e4e4e7', borderBottom: '1px solid #e4e4e7', width: '100%', textAlign: 'center', padding: '0.28rem 0' }}>
                    COMPROBANTE DE PAGO
                  </div>

                  <div style={{ width: '100%', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#52525b' }}>CLIENTE:</span>
                      <strong>{receiptData.clientName}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#52525b' }}>SERVICIO:</span>
                      <strong>{receiptData.serviceName}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#52525b' }}>PAGO:</span>
                      <strong>{receiptData.method}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #a1a1aa', paddingTop: '0.35rem', marginTop: '0.2rem', fontSize: '0.98rem', fontWeight: 900 }}>
                      <span>TOTAL:</span>
                      <span>{formatRD(receiptData.amount)}</span>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.68rem', color: '#52525b' }}>
                    ¡Gracias por visitarnos! • {receiptData.txId}
                  </div>

                  <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', marginTop: 'auto' }}>
                    <button
                      type="button"
                      onClick={() => setReceiptData(null)}
                      className="demo-pulse-gold"
                      style={{
                        padding: '0.6rem',
                        borderRadius: '10px',
                        background: '#09090b',
                        color: '#ffffff',
                        border: 'none',
                        fontWeight: 900,
                        fontSize: '0.75rem',
                        cursor: 'pointer'
                      }}
                    >
                      CERRAR Y SEGUIR
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptData(null)}
                      style={{
                        padding: '0.6rem',
                        borderRadius: '10px',
                        background: '#25D366',
                        color: '#ffffff',
                        border: 'none',
                        fontWeight: 800,
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      <Share2 size={13} /> WhatsApp
                    </button>
                  </div>
                </div>
              ) : proTab === 'finanzas' ? (
                /* PRO TAB: FINANZAS (Live synced with registered demo payments!) */
                (() => {
                  const totalHoy = transactions.reduce((sum, tx) => sum + tx.amount, 0);
                  const totalEfectivo = transactions
                    .filter((t) => t.method === 'Efectivo')
                    .reduce((s, t) => s + t.amount, 0);
                  const totalTarjeta = transactions
                    .filter((t) => t.method === 'Tarjeta')
                    .reduce((s, t) => s + t.amount, 0);
                  const totalTransf = transactions
                    .filter((t) => t.method === 'Transf.' || t.method === 'Crédito')
                    .reduce((s, t) => s + t.amount, 0);

                  return (
                    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', flex: 1 }}>
                      <div
                        style={{
                          padding: '0.85rem',
                          borderRadius: '14px',
                          background: 'linear-gradient(135deg, rgba(16,185,129,0.16) 0%, #141418 100%)',
                          border: '1px solid rgba(16,185,129,0.35)'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#34d399', letterSpacing: '0.05em' }}>
                            CAJA DE HOY • EN VIVO
                          </span>
                          <TrendingUp size={15} color="#34d399" />
                        </div>
                        <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#ffffff', margin: '0.15rem 0' }}>
                          {formatRD(totalHoy)}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#a1a1aa' }}>
                          {transactions.length} servicios cobrados hoy • Se suma al instante al cobrar en Cola
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.38rem' }}>
                        {[
                          { label: 'Efectivo', val: totalEfectivo, icon: Banknote, color: '#34d399' },
                          { label: 'Tarjeta', val: totalTarjeta, icon: CreditCard, color: '#60a5fa' },
                          { label: 'Otros', val: totalTransf, icon: Wallet, color: '#fbbf24' }
                        ].map((m) => (
                          <div
                            key={m.label}
                            style={{
                              padding: '0.5rem 0.4rem',
                              borderRadius: '11px',
                              background: '#141418',
                              border: '1px solid rgba(255,255,255,0.07)',
                              textAlign: 'center'
                            }}
                          >
                            <div style={{ fontSize: '0.62rem', color: '#a1a1aa', fontWeight: 700 }}>{m.label}</div>
                            <div style={{ fontSize: '0.78rem', fontWeight: 900, color: m.color, marginTop: '0.15rem' }}>
                              {formatRD(m.val)}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem', overflowY: 'auto', maxHeight: '195px' }}>
                        <div style={{ fontSize: '0.64rem', fontWeight: 800, color: '#71717a', letterSpacing: '0.05em' }}>
                          ÚLTIMOS COBROS
                        </div>
                        {transactions.map((tx) => (
                          <div
                            key={tx.id}
                            style={{
                              padding: '0.52rem 0.65rem',
                              borderRadius: '11px',
                              background: '#141418',
                              border: '1px solid rgba(255,255,255,0.06)',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '0.5rem'
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#ffffff' }}>
                                {tx.clientName}
                              </div>
                              <div style={{ fontSize: '0.66rem', color: '#a1a1aa' }}>
                                {tx.serviceName} • {tx.method}
                              </div>
                            </div>
                            <strong style={{ fontSize: '0.8rem', color: '#34d399', flexShrink: 0 }}>
                              +{formatRD(tx.amount)}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()
              ) : proTab === 'clientes' ? (
                /* PRO TAB: CLIENTES (CRM Directory with direct App Chat & WhatsApp icons) */
                (() => {
                  const crmClients = [
                    ...(userApt
                      ? [
                          {
                            name: userApt.clientName,
                            visits: 1,
                            lastService: userApt.service.name,
                            badge: 'NUEVO'
                          }
                        ]
                      : []),
                    { name: 'Alex Martínez', visits: 12, lastService: 'Corte Clásico / Fade', badge: 'VIP' },
                    { name: 'Luis Gómez', visits: 8, lastService: 'Corte + Barba', badge: 'FRECUENTE' },
                    { name: 'Miguel Díaz', visits: 6, lastService: 'Corte Clásico / Fade', badge: 'ACTIVO' },
                    { name: 'Pedro Ruiz', visits: 4, lastService: 'Corte + Barba', badge: 'ACTIVO' }
                  ];

                  return (
                    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#a1a1aa' }}>
                          BASE DE CLIENTES ({crmClients.length})
                        </span>
                        <span style={{ fontSize: '0.64rem', color: '#60a5fa', fontWeight: 700 }}>
                          Historial automático
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', overflowY: 'auto', maxHeight: '305px' }}>
                        {crmClients.map((client) => (
                          <div
                            key={client.name}
                            style={{
                              padding: '0.65rem 0.72rem',
                              borderRadius: '13px',
                              background: '#141418',
                              border: '1px solid rgba(255,255,255,0.08)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.5rem'
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#ffffff' }}>
                                  {client.name}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.56rem',
                                    fontWeight: 900,
                                    padding: '0.1rem 0.35rem',
                                    borderRadius: '5px',
                                    background:
                                      client.badge === 'VIP'
                                        ? 'rgba(245,158,11,0.18)'
                                        : client.badge === 'NUEVO'
                                        ? 'rgba(16,185,129,0.18)'
                                        : 'rgba(59,130,246,0.16)',
                                    color:
                                      client.badge === 'VIP'
                                        ? '#fbbf24'
                                        : client.badge === 'NUEVO'
                                        ? '#34d399'
                                        : '#93c5fd'
                                  }}
                                >
                                  {client.badge}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.67rem', color: '#a1a1aa', marginTop: '0.12rem' }}>
                                {client.visits} {client.visits === 1 ? 'visita' : 'visitas'} • {client.lastService}
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0 }}>
                              <button
                                type="button"
                                title={`WhatsApp a ${client.name}`}
                                onClick={() => handleSendWhatsAppPreview(client.name)}
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '9px',
                                  background: 'rgba(37,211,102,0.12)',
                                  border: '1px solid rgba(37,211,102,0.5)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer'
                                }}
                              >
                                <WhatsAppIcon size={14} color="#25D366" />
                              </button>
                              <button
                                type="button"
                                title={`Chat en app con ${client.name}`}
                                onClick={() => handleOpenAppChatForClient(client.name)}
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '9px',
                                  background: '#09090b',
                                  border: '1px solid rgba(255,255,255,0.16)',
                                  color: '#e4e4e7',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer'
                                }}
                              >
                                <MessageSquare size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()
              ) : proTab === 'mensajeria' ? (
                /* PRO TAB: MENSAJERÍA (In-App Live Client Chat) */
                (() => {
                  const chatClients = Array.from(
                    new Set([
                      ...Object.keys(chatMessages),
                      ...activeQueue.map((q) => q.clientName)
                    ])
                  );
                  const currentThread = chatMessages[activeChatClient] || [];

                  return (
                    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                      {/* Client Thread Selector */}
                      <div style={{ display: 'flex', gap: '0.32rem', overflowX: 'auto', paddingBottom: '2px' }}>
                        {chatClients.map((name) => {
                          const active = activeChatClient === name;
                          return (
                            <button
                              key={name}
                              type="button"
                              onClick={() => setActiveChatClient(name)}
                              style={{
                                padding: '0.3rem 0.6rem',
                                borderRadius: '999px',
                                background: active ? 'rgba(59,130,246,0.22)' : '#141418',
                                border: active ? '1px solid #3b82f6' : '1px solid rgba(255,255,255,0.08)',
                                color: active ? '#93c5fd' : '#a1a1aa',
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                whiteSpace: 'nowrap',
                                cursor: 'pointer'
                              }}
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>

                      {/* Messages Box */}
                      <div
                        style={{
                          flex: 1,
                          minHeight: '165px',
                          maxHeight: '200px',
                          overflowY: 'auto',
                          background: '#0d0d11',
                          border: '1px solid rgba(255,255,255,0.07)',
                          borderRadius: '13px',
                          padding: '0.65rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.45rem'
                        }}
                      >
                        {currentThread.map((msg) => (
                          <div
                            key={msg.id}
                            style={{
                              alignSelf: msg.sender === 'pro' ? 'flex-end' : 'flex-start',
                              maxWidth: '85%',
                              padding: '0.48rem 0.68rem',
                              borderRadius: '12px',
                              background: msg.sender === 'pro' ? '#3b82f6' : '#1f1f26',
                              color: '#ffffff',
                              fontSize: '0.73rem',
                              lineHeight: 1.35
                            }}
                          >
                            <div>{msg.text}</div>
                            <div style={{ fontSize: '0.58rem', opacity: 0.72, marginTop: '0.15rem', textAlign: 'right' }}>
                              {msg.time}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Quick Reply Chip */}
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => handleSendChatReply('¡Tu turno está listo en 5 minutos, te esperamos!')}
                          style={{
                            padding: '0.26rem 0.52rem',
                            borderRadius: '999px',
                            background: 'rgba(59,130,246,0.12)',
                            border: '1px solid rgba(59,130,246,0.35)',
                            color: '#93c5fd',
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          + "Tu turno está listo en 5 min"
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendWhatsAppPreview(activeChatClient)}
                          style={{
                            padding: '0.26rem 0.52rem',
                            borderRadius: '999px',
                            background: 'rgba(37,211,102,0.12)',
                            border: '1px solid rgba(37,211,102,0.45)',
                            color: '#4ade80',
                            fontSize: '0.64rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem'
                          }}
                        >
                          <WhatsAppIcon size={11} color="#25D366" /> Enviar WhatsApp
                        </button>
                      </div>

                      {/* Message Composer */}
                      <div style={{ display: 'flex', gap: '0.38rem' }}>
                        <input
                          type="text"
                          value={chatDraft}
                          onChange={(e) => setChatDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSendChatReply();
                          }}
                          placeholder={`Escribir a ${activeChatClient}...`}
                          style={{
                            flex: 1,
                            padding: '0.52rem 0.7rem',
                            borderRadius: '10px',
                            background: '#09090b',
                            border: '1px solid rgba(255,255,255,0.12)',
                            color: '#ffffff',
                            fontSize: '0.75rem'
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleSendChatReply()}
                          style={{
                            padding: '0.52rem 0.72rem',
                            borderRadius: '10px',
                            background: '#3b82f6',
                            border: 'none',
                            color: '#ffffff',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Send size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : proTab === 'agenda' ? (
                /* PRO TAB: AGENDA */
                <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#a1a1aa' }}>
                    CITAS PROGRAMADAS • HOY HASTA 5:00 PM
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.42rem' }}>
                    {activeQueue.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          padding: '0.6rem 0.72rem',
                          borderRadius: '12px',
                          background: '#141418',
                          border: '1px solid rgba(255,255,255,0.08)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#ffffff' }}>
                            {item.time} • {item.clientName}
                          </div>
                          <div style={{ fontSize: '0.67rem', color: '#a1a1aa' }}>
                            {item.dayLabel} • {item.service.name}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 900, color: '#60a5fa' }}>
                          {formatRD(item.service.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : proTab === 'tienda' ? (
                /* PRO TAB: TIENDA / STOCK */
                <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#a1a1aa' }}>
                    INVENTARIO Y PRODUCTOS (RD$)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {DEMO_STORE_PRODUCTS.map((prod) => (
                      <div
                        key={prod.id}
                        style={{
                          padding: '0.65rem 0.75rem',
                          borderRadius: '12px',
                          background: '#141418',
                          border: '1px solid rgba(255,255,255,0.08)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.79rem', fontWeight: 800, color: '#ffffff' }}>{prod.name}</div>
                          <div style={{ fontSize: '0.67rem', color: '#34d399' }}>{prod.stock} disponibles</div>
                        </div>
                        <strong style={{ fontSize: '0.82rem', color: '#fbbf24' }}>{formatRD(prod.price)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* PREFECIONAL 1 & 2: LIVE QUEUE CONTROL CARDS */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', flex: 1 }}>
                  {activeQueue.length === 0 ? (
                    <div
                      style={{
                        background: '#141418',
                        borderRadius: '14px',
                        padding: '1.5rem 1rem',
                        textAlign: 'center',
                        color: '#a1a1aa',
                        fontSize: '0.82rem'
                      }}
                    >
                      <CheckCircle2 size={28} color="#34d399" style={{ marginBottom: '0.4rem' }} />
                      <div style={{ fontWeight: 800, color: '#ffffff' }}>¡Cola completada!</div>
                      <p style={{ margin: '0.25rem 0 0.75rem', fontSize: '0.75rem' }}>
                        Atendiste y cobraste todos los turnos de hoy. Revisa <strong>Finanzas</strong> para ver tu caja.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetDemo}
                        style={{
                          padding: '0.55rem 1rem',
                          borderRadius: '10px',
                          background: '#f59e0b',
                          color: '#09090b',
                          border: 'none',
                          fontWeight: 900,
                          fontSize: '0.76rem',
                          cursor: 'pointer'
                        }}
                      >
                        Reiniciar simulación
                      </button>
                    </div>
                  ) : (
                    activeQueue.map((item, idx) => {
                      const isFirstWaiting = idx === 0 && item.status === 'waiting';
                      const isAttending = item.status === 'attending';
                      return (
                        <div
                          key={item.id}
                          style={{
                            padding: '0.72rem',
                            borderRadius: '14px',
                            background: '#141418',
                            border: isAttending
                              ? '1.5px solid #3b82f6'
                              : item.isUserDemo
                              ? '1.5px solid rgba(245,158,11,0.55)'
                              : '1px solid rgba(255,255,255,0.08)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.58rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                              <span
                                style={{
                                  width: '26px',
                                  height: '26px',
                                  borderRadius: '50%',
                                  background: isAttending ? '#3b82f6' : item.isUserDemo ? '#f59e0b' : '#27272a',
                                  color: isAttending ? '#ffffff' : item.isUserDemo ? '#09090b' : '#fafafa',
                                  fontWeight: 900,
                                  fontSize: '0.76rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0
                                }}
                              >
                                {idx + 1}
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '0.84rem', fontWeight: 900, color: '#ffffff' }}>
                                    {item.clientName}
                                  </span>
                                  {item.isUserDemo && (
                                    <span style={{ fontSize: '0.58rem', fontWeight: 900, background: '#f59e0b', color: '#09090b', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>
                                      NUEVO
                                    </span>
                                  )}
                                  {isAttending && (
                                    <span style={{ fontSize: '0.58rem', fontWeight: 900, background: '#3b82f6', color: '#ffffff', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>
                                      ATENDIENDO
                                    </span>
                                  )}
                                  {!isAttending && (
                                    <span
                                      style={{
                                        fontSize: '0.56rem',
                                        fontWeight: 800,
                                        background: item.acceptsEarlyAdvance
                                          ? 'rgba(16,185,129,0.14)'
                                          : 'rgba(255,255,255,0.06)',
                                        color: item.acceptsEarlyAdvance ? '#34d399' : '#a1a1aa',
                                        border: item.acceptsEarlyAdvance
                                          ? '1px solid rgba(16,185,129,0.35)'
                                          : '1px solid rgba(255,255,255,0.1)',
                                        padding: '0.08rem 0.35rem',
                                        borderRadius: '5px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.18rem'
                                      }}
                                    >
                                      {item.acceptsEarlyAdvance ? (
                                        <>
                                          <Zap size={9} /> Acepta adelanto
                                        </>
                                      ) : (
                                        <>
                                          <Clock size={9} /> Hora fija
                                        </>
                                      )}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.7rem', color: '#a1a1aa' }}>
                                  {item.service.name} ({formatRD(item.service.price)}) •{' '}
                                  <strong style={{ color: '#60a5fa' }}>{item.time}</strong>
                                  {isAttending && (
                                    <span style={{ color: '#34d399', fontWeight: 900, marginLeft: '0.4rem', fontFamily: 'monospace' }}>
                                      {formatClockMS(item.remainingServiceSec)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Card Actions: LLEGADA/LLEGÓ + ATENDER/LISTO + WhatsApp (Green) + App Chat */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.36rem' }}>
                            <button
                              type="button"
                              onClick={() => handleProToggleArrived(item.id)}
                              style={{
                                flex: 0.85,
                                padding: '0.48rem 0.35rem',
                                borderRadius: '10px',
                                background: item.arrived ? 'rgba(16,185,129,0.12)' : '#09090b',
                                border: item.arrived ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                                color: item.arrived ? '#34d399' : '#a1a1aa',
                                fontWeight: 800,
                                fontSize: '0.68rem',
                                cursor: 'pointer'
                              }}
                            >
                              {item.arrived ? 'LLEGÓ' : 'LLEGADA'}
                            </button>

                            {isAttending ? (
                              <button
                                type="button"
                                onClick={() => setCheckoutApt(item)}
                                className="demo-pulse-white"
                                style={{
                                  flex: 1.35,
                                  padding: '0.48rem 0.45rem',
                                  borderRadius: '10px',
                                  background: '#ffffff',
                                  border: 'none',
                                  color: '#09090b',
                                  fontWeight: 900,
                                  fontSize: '0.72rem',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '0.3rem'
                                }}
                              >
                                <Check size={13} /> LISTO
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleProAttend(item.id)}
                                className={isFirstWaiting ? 'demo-pulse-blue' : undefined}
                                style={{
                                  flex: 1.35,
                                  padding: '0.48rem 0.45rem',
                                  borderRadius: '10px',
                                  background: '#3b82f6',
                                  border: 'none',
                                  color: '#ffffff',
                                  fontWeight: 900,
                                  fontSize: '0.72rem',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '0.3rem'
                                }}
                              >
                                <Play size={12} fill="#ffffff" /> ATENDER
                              </button>
                            )}

                            {/* Green WhatsApp Icon Button */}
                            <button
                              type="button"
                              title={`Enviar WhatsApp a ${item.clientName}`}
                              onClick={() => handleSendWhatsAppPreview(item.clientName)}
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '10px',
                                background: 'rgba(37, 211, 102, 0.12)',
                                border: '1px solid rgba(37, 211, 102, 0.55)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                flexShrink: 0
                              }}
                            >
                              <WhatsAppIcon size={15} color="#25D366" />
                            </button>

                            {/* In-App Chat Icon Button */}
                            <button
                              type="button"
                              title={`Mensaje interno de la app a ${item.clientName}`}
                              onClick={() => handleOpenAppChatForClient(item.clientName)}
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '10px',
                                background: '#09090b',
                                border: '1px solid rgba(255,255,255,0.16)',
                                color: '#e4e4e7',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                flexShrink: 0
                              }}
                            >
                              <MessageSquare size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Quick Switch Back to Verify Client Clock Drop */}
                  {proCompletedCount > 0 && userApt && (
                    <button
                      type="button"
                      onClick={() => {
                        setClientStage('live_timer');
                        setRoleView('client');
                      }}
                      className="demo-pulse-gold"
                      style={{
                        width: '100%',
                        padding: '0.75rem 0.9rem',
                        borderRadius: '12px',
                        background: 'rgba(245, 158, 11, 0.14)',
                        border: '1.5px solid #f59e0b',
                        color: '#fbbf24',
                        fontWeight: 800,
                        fontSize: '0.77rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 'auto'
                      }}
                    >
                      <span>
                        {userAcceptsAdvance
                          ? `Ver cómo bajó el reloj del cliente (${userWaitMinutes} min)`
                          : `Ver reloj del cliente (Hora fija: ${userWaitMinutes} min)`}
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Conversion CTA below Simulator */}
        <button
          type="button"
          onClick={onCreateOwnBusiness}
          className="landing-cta-primary"
          style={{ width: '100%', padding: '0.9rem 1rem', marginTop: '0.9rem', fontSize: '0.92rem' }}
        >
          Quiero esto para mi negocio (30 días gratis)
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
};
