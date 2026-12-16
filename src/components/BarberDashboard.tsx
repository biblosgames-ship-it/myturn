import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { isGlobalAdminEmail } from '../lib/adminConfig';
import { BarberManagement } from './BarberManagement';
import { InventoryManagement } from './InventoryManagement';
import { FinanceManagement, Transaction, StaffMember } from './FinanceManagement';
import { StaffManagement } from './StaffManagement';
import { WorkStations } from './WorkStations';
import { MessagingCenter } from './MessagingCenter';
import { CustomerRetentionCRM } from './CustomerRetentionCRM';
import { BusinessOnboardingTour } from './BusinessOnboardingTour';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { AnalyticChart } from './ui/AnalyticChart';
import { PricingPlans } from './PricingPlans';
import { BankAccountsSharePanel } from './BankAccountsSharePanel';
import { ChatMessageContent } from './ChatMessageContent';
import { TimeInputPicker } from './TimeInputPicker';
import { BlockedTimeSlot, TimeFormat, WEEKDAY_NAMES_ES, formatTimeDisplay, getBlockedSlotsForDate, getDayOfWeekFromDateStr, isDateFullyBlocked, isTimeSlotBlocked, resolveBlockedSlots, resolveTimeFormat, splitHoursRange } from '../lib/scheduleUtils';
import { BankAccount, resolveBankAccounts } from '../lib/bankAccountsUtils';
import { sortStaffTitularFirst } from '../lib/staffOrderUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildWazeNavigationUrl,
  cleanupExpiredOrderFiles,
  extractFilesFromFormResponses,
  extractLocationsFromFormResponses,
  formatFileSize,
  formatRemainingTime,
  getFileBadgeInfo,
  isAttachmentExpired,
} from '../lib/orderFilesUtils';
import { formatMoneyValue, formatServicePrice, mergeFavoritePrices, normalizeFavoritePrices, setLocalFavoritePrices } from '../lib/priceUtils';
import { MessageCircle, Play, Check, X, TrendingUp, LayoutDashboard, Settings, Share2, Copy, QrCode, Plus, Calendar, Package, Wallet, Users, Clock, Scissors, ChevronRight, Search, CheckCircle2, Pause, AlertCircle, LogOut, Printer, HelpCircle, MoreVertical, CreditCard, Shield, ShieldAlert, Lock, User, BarChart2, FileText, Download, Edit, Trash2, LifeBuoy, Send, Building, Layers, Bell, BellOff, Rocket, Star, Crown, Zap, Sparkles, ShoppingBag, Phone, Repeat } from 'lucide-react';


interface Appointment {
  id: string;
  clientName: string;
  service: string;
  time: string;
  date: string; // YYYY-MM-DD
  status: 'pending' | 'waiting' | 'attending' | 'finished' | 'cancelled';
  arrived?: boolean;
  staffId?: string;
  sessionId?: string;
  adminNotes?: string;
  customFormResponses?: Record<string, any>;
  startedAt?: string | null;
  durationMinutes?: number;
}

interface Subscription {
  plan: 'Free' | 'Professional' | 'Enterprise';
  expiryDate: string; // ISO yyyy-mm-dd
  status: 'active' | 'grace' | 'suspended';
}

const getTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const MOTIVATIONAL_QUOTES = [
  "¡Buen día! Hoy es un excelente día para llenar tu agenda y hacer crecer tu negocio.",
  "¡Hola! La excelencia no es un acto, es un hábito. ¡Vamos con todo hoy!",
  "Un nuevo día, una nueva oportunidad de ofrecer el mejor servicio.",
  "¡A darle! El éxito de hoy empieza con el primer cliente.",
  "Buenos días. Tu talento hace la diferencia. ¡Que tengas una jornada productiva!",
  "Grandes resultados requieren gran dedicación. ¡Que sea un excelente día!",
  "¡Buen día! Cada cliente que atiendes, es un cliente que puedes fidelizar.",
  "Detrás de un gran servicio, hay un profesional como tú. ¡A triunfar hoy!",
  "Hoy es el día ideal para que tu trabajo hable por ti. ¡Mucho éxito!",
  "¡Buenos días! Un cliente feliz es la mejor publicidad. ¡A transformar estilos!",
  "¡Hola! Prende las máquinas, afila las herramientas, y que sea un gran día.",
  "¡Bienvenido! Sistema listo, agenda preparada... ¡A trabajar se ha dicho!",
  "Un café, buena energía y a empezar la jornada. ¡Éxitos hoy!",
  "¡Excelente día! Todo listo por aquí para que gestiones tus citas fácilmente.",
  "Tú pones el talento, la plataforma se encarga del resto. ¡A romperla hoy!"
];

// All appointments are now strictly database-driven.

const AgendaCalendarView: React.FC<{ 
  appointments: Appointment[], 
  staff: any[], 
  allStaff?: any[],
  activeStaffId?: string | null,
  onRemove: (id: string) => void, 
  onEdit: (apt: Appointment) => void, 
  onWhatsAppAlert?: (apt: Appointment) => void, 
  initialTargetDate?: string | null,
  onScheduleNew?: (date?: string) => void,
  timeFormat?: TimeFormat,
  lunchBreak?: any,
  canManageBlocks?: boolean,
  onAddBlockedSlot?: (slot: BlockedTimeSlot) => Promise<void>,
  onRemoveBlockedSlot?: (blockId: string) => Promise<void>
}> = ({
  appointments,
  staff,
  allStaff,
  activeStaffId = null,
  onRemove,
  onEdit,
  onWhatsAppAlert,
  initialTargetDate,
  onScheduleNew,
  timeFormat = '12h',
  lunchBreak,
  canManageBlocks = false,
  onAddBlockedSlot,
  onRemoveBlockedSlot
}) => {
  const [currentMonth, setCurrentMonth] = useState(initialTargetDate ? new Date(initialTargetDate + 'T00:00:00') : new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(initialTargetDate || getTodayStr());
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockMode, setBlockMode] = useState<'all_day' | 'morning' | 'afternoon' | 'range'>('all_day');
  const [blockTargetStaffId, setBlockTargetStaffId] = useState<string>('');
  const [blockRepeatWeekly, setBlockRepeatWeekly] = useState<boolean>(false);
  const [blockStart, setBlockStart] = useState('12:00');
  const [blockEnd, setBlockEnd] = useState('18:00');
  const [blockReason, setBlockReason] = useState('');
  const [isSavingBlock, setIsSavingBlock] = useState(false);

  const blockStaffOptions = (allStaff && allStaff.length > 0 ? allStaff : staff) || [];
  const resolveStaffName = (staffId?: string | null) => {
    if (!staffId) return 'Todo el negocio';
    const found = blockStaffOptions.find((s: any) => s.id === staffId) || staff.find((s: any) => s.id === staffId);
    return found?.name || 'Profesional';
  };

  // Si cambia la fecha desde el exterior, actualizamos
  useEffect(() => {
    if (initialTargetDate) {
      setCurrentMonth(new Date(initialTargetDate + 'T00:00:00'));
      setSelectedDay(initialTargetDate);
    }
  }, [initialTargetDate]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let firstDay = new Date(year, month, 1).getDay();
  firstDay = firstDay === 0 ? 6 : firstDay - 1; // Adaptar a Lunes = 0

  const handlePrev = () => setCurrentMonth(new Date(year, month - 1, 1));
  const handleNext = () => setCurrentMonth(new Date(year, month + 1, 1));

  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const blanks = Array.from({ length: firstDay }, (_, i) => i);

  const monthName = currentMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

  const getAppointmentsForDay = (d: number) => {
    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return appointments.filter(a => a.date === dStr && a.status !== 'cancelled' && a.status !== 'finished');
  };

  const selectedAppointments = selectedDay ? appointments.filter(a => a.date === selectedDay && a.status !== 'cancelled' && a.status !== 'finished').sort((a,b) => a.time.localeCompare(b.time)) : [];
  const selectedDayBlocks = selectedDay
    ? (canManageBlocks
        ? getBlockedSlotsForDate(lunchBreak, selectedDay, activeStaffId, { includeAllStaff: true })
        : getBlockedSlotsForDate(lunchBreak, selectedDay, activeStaffId))
    : [];
  const selectedDayOfWeek = selectedDay ? getDayOfWeekFromDateStr(selectedDay) : null;
  const selectedWeekdayName = selectedDayOfWeek !== null ? WEEKDAY_NAMES_ES[selectedDayOfWeek] : '';
  const affectedAppointmentsCount = selectedAppointments.filter(
    (apt) => !blockTargetStaffId || apt.staffId === blockTargetStaffId
  ).length;

  const handleSaveDayBlock = async () => {
    if (!selectedDay || !onAddBlockedSlot) return;
    const isAllDay = blockMode === 'all_day';
    const startVal = blockMode === 'afternoon' ? '12:00' : blockMode === 'morning' ? '00:00' : blockStart;
    const endVal = blockMode === 'afternoon' ? '23:59' : blockMode === 'morning' ? '12:00' : blockEnd;
    if (!isAllDay && startVal >= endVal) {
      alert('La hora "Hasta" debe ser mayor que la hora "Desde".');
      return;
    }
    const dow = getDayOfWeekFromDateStr(selectedDay);
    const newSlot: BlockedTimeSlot = {
      id: `blk-${Date.now()}`,
      ...(blockRepeatWeekly && dow !== null
        ? { repeatWeekly: true, dayOfWeek: dow }
        : { date: selectedDay, repeatWeekly: false }),
      allDay: isAllDay,
      start: isAllDay ? undefined : startVal,
      end: isAllDay ? undefined : endVal,
      reason: blockReason.trim(),
      staffId: blockTargetStaffId || null,
    };
    setIsSavingBlock(true);
    try {
      await onAddBlockedSlot(newSlot);
      setBlockReason('');
      setBlockRepeatWeekly(false);
      setShowBlockForm(false);
    } finally {
      setIsSavingBlock(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'rgba(16,185,129,0.1)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--success)', flex: 1, minWidth: '280px' }}>
          <Calendar size={24} color="var(--success)" />
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--success)' }}>Agenda a Largo Plazo</h3>
            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text)' }}>Visualiza, programa citas futuras o bloquea días feriados, medio día y rangos de horas.</p>
          </div>
        </div>
        {onScheduleNew && (
          <button 
            onClick={() => onScheduleNew(selectedDay || getTodayStr())}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.25rem', fontWeight: 900, whiteSpace: 'nowrap' }}
          >
            <Plus size={18} /> Agendar Cita en Calendario
          </button>
        )}
      </div>

      <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <button onClick={handlePrev} className="btn btn-outline" style={{ padding: '0.5rem 1rem' }}>Ant</button>
          <h3 style={{ margin: 0, textTransform: 'capitalize', fontWeight: 900, fontSize: '1.25rem' }}>{monthName}</h3>
          <button onClick={handleNext} className="btn btn-outline" style={{ padding: '0.5rem 1rem' }}>Sig</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.5rem', textAlign: 'center', marginBottom: '0.5rem' }}>
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => (
            <div key={d} style={{ fontWeight: 800, color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.5rem' }}>{d}</div>
          ))}
          {blanks.map(b => <div key={`b-${b}`} />)}
          {days.map(d => {
            const apts = getAppointmentsForDay(d);
            const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const isSelected = selectedDay === dStr;
            const dayBlocks = activeStaffId
              ? getBlockedSlotsForDate(lunchBreak, dStr, activeStaffId)
              : getBlockedSlotsForDate(lunchBreak, dStr, null, { includeAllStaff: true });
            const isFullBlocked = activeStaffId
              ? dayBlocks.some((b) => b.allDay)
              : dayBlocks.some((b) => b.allDay && !b.staffId);
            const hasPartialBlock = !isFullBlocked && dayBlocks.length > 0;
            return (
              <div 
                key={d} 
                onClick={() => { setSelectedDay(dStr); setShowBlockForm(false); }}
                style={{
                  padding: '0.75rem 0.25rem',
                  borderRadius: 'var(--radius-md)',
                  background: isSelected
                    ? 'var(--primary)'
                    : isFullBlocked
                    ? 'rgba(239,68,68,0.14)'
                    : hasPartialBlock
                    ? 'rgba(239,68,68,0.06)'
                    : apts.length > 0
                    ? 'rgba(245,158,11,0.1)'
                    : 'var(--background)',
                  border: isSelected
                    ? '1px solid var(--primary)'
                    : isFullBlocked
                    ? '1px solid rgba(239,68,68,0.55)'
                    : hasPartialBlock
                    ? '1px solid rgba(239,68,68,0.32)'
                    : '1px solid var(--border)',
                  color: isSelected ? 'black' : isFullBlocked ? '#fca5a5' : 'var(--text)',
                  cursor: 'pointer',
                  fontWeight: isSelected ? 900 : 600,
                  transition: 'all 0.2s',
                  position: 'relative'
                }}
              >
                <div style={{ fontSize: '1.125rem' }}>{d}</div>
                {isFullBlocked && (
                  <div style={{
                    fontSize: '0.52rem',
                    marginTop: '0.18rem',
                    color: isSelected ? '#7f1d1d' : '#f87171',
                    fontWeight: 900,
                    textTransform: 'uppercase'
                  }}>
                    ⛔ BLOQ.
                  </div>
                )}
                {hasPartialBlock && (
                  <div style={{
                    fontSize: '0.52rem',
                    marginTop: '0.18rem',
                    color: isSelected ? '#7f1d1d' : '#fca5a5',
                    fontWeight: 900,
                    textTransform: 'uppercase'
                  }}>
                    🔒 PARCIAL
                  </div>
                )}
                {apts.length > 0 && (
                  <div style={{ 
                    fontSize: '0.55rem', 
                    marginTop: '0.15rem', 
                    color: isSelected ? 'black' : 'var(--primary)', 
                    fontWeight: 900,
                    textTransform: 'uppercase'
                  }}>
                    {apts.length} citas
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {selectedDay && (
        <div className="card" style={{ padding: '1.5rem', background: 'var(--surface)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h4 style={{ margin: 0, fontWeight: 900 }}>
              Listado del {new Date(`${selectedDay}T00:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
            </h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {canManageBlocks && onAddBlockedSlot && (
                <button
                  type="button"
                  onClick={() => {
                    setShowBlockForm((v) => {
                      const next = !v;
                      if (next) {
                        setBlockTargetStaffId(blockStaffOptions.length > 1 && activeStaffId ? activeStaffId : '');
                        setBlockRepeatWeekly(false);
                      }
                      return next;
                    });
                  }}
                  className="btn btn-outline"
                  style={{
                    padding: '0.4rem 0.85rem',
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontWeight: 800,
                    borderColor: showBlockForm ? '#ef4444' : 'rgba(239,68,68,0.45)',
                    background: showBlockForm ? 'rgba(239,68,68,0.18)' : 'rgba(239,68,68,0.08)',
                    color: '#fca5a5',
                  }}
                >
                  <Lock size={14} /> {showBlockForm ? 'Cerrar bloqueo' : 'Bloquear día / horario'}
                </button>
              )}
              {onScheduleNew && (
                <button 
                  onClick={() => onScheduleNew(selectedDay)}
                  className="btn btn-primary"
                  style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800 }}
                >
                  <Plus size={14} /> Agendar en este día
                </button>
              )}
            </div>
          </div>

          {/* Active Blocks Banner for Selected Day */}
          {selectedDayBlocks.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1rem' }}>
              {selectedDayBlocks.map((blk) => {
                const rangeLabel = blk.allDay
                  ? '⛔ Día completo bloqueado (sin citas)'
                  : blk.start === '00:00' && blk.end === '12:00'
                  ? '☀️ Medio día libre (Mañana · hasta 12:00 PM)'
                  : blk.start === '12:00' && blk.end === '23:59'
                  ? '🌆 Medio día libre (Tarde · desde 12:00 PM)'
                  : `🔒 Bloqueado de ${formatTimeDisplay(blk.start || '12:00', timeFormat)} a ${formatTimeDisplay(blk.end || '23:59', timeFormat)}`;
                const isForOtherPro = Boolean(activeStaffId && blk.staffId && blk.staffId !== activeStaffId);
                return (
                  <div
                    key={blk.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '10px',
                      background: isForOtherPro ? 'rgba(255,255,255,0.03)' : 'rgba(239,68,68,0.1)',
                      border: isForOtherPro ? '1px dashed rgba(245,158,11,0.35)' : '1px solid rgba(239,68,68,0.38)',
                      opacity: isForOtherPro ? 0.82 : 1,
                    }}
                  >
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 900,
                            padding: '0.1rem 0.45rem',
                            borderRadius: '999px',
                            background: blk.staffId ? 'rgba(245,158,11,0.18)' : 'rgba(239,68,68,0.18)',
                            color: blk.staffId ? 'var(--primary)' : '#fecaca',
                            border: blk.staffId ? '1px solid rgba(245,158,11,0.4)' : '1px solid rgba(239,68,68,0.4)',
                          }}
                        >
                          {blk.staffId ? `👤 ${resolveStaffName(blk.staffId)}` : '🏢 Todo el negocio'}
                        </span>
                        {blk.repeatWeekly && (
                          <span
                            style={{
                              fontSize: '0.62rem',
                              fontWeight: 900,
                              padding: '0.1rem 0.45rem',
                              borderRadius: '999px',
                              background: 'rgba(99,102,241,0.18)',
                              color: '#c7d2fe',
                              border: '1px solid rgba(99,102,241,0.38)',
                            }}
                          >
                            🔁 Todos los {WEEKDAY_NAMES_ES[blk.dayOfWeek ?? 0]}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, color: isForOtherPro ? 'var(--text)' : '#fecaca' }}>{rangeLabel}</div>
                      {blk.reason && (
                        <div style={{ fontSize: '0.74rem', color: isForOtherPro ? 'var(--text-muted)' : '#fca5a5' }}>
                          Motivo: {blk.reason}
                        </div>
                      )}
                    </div>
                    {canManageBlocks && onRemoveBlockedSlot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBlockedSlot(blk.id)}
                        style={{
                          padding: '0.35rem 0.65rem',
                          borderRadius: '8px',
                          border: '1px solid rgba(239,68,68,0.45)',
                          background: 'rgba(239,68,68,0.15)',
                          color: '#fecaca',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          flexShrink: 0,
                        }}
                        title={blk.repeatWeekly ? 'Quitar bloqueo semanal' : 'Quitar bloqueo'}
                      >
                        <Trash2 size={13} /> Quitar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Inline Block Configuration Panel for Selected Day */}
          {showBlockForm && canManageBlocks && onAddBlockedSlot && (
            <div
              className="animate-fade-in"
              style={{
                marginBottom: '1.25rem',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(239,68,68,0.05)',
                border: '1px solid rgba(239,68,68,0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.85rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 900, color: '#fca5a5', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Lock size={15} color="#f87171" /> Configurar bloqueo / día libre
                </div>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Elige si aplica a todo el negocio o a un profesional específico, y si es solo por esta fecha o todas las semanas.
                </p>
              </div>

              {/* Target Professional Selector */}
              {blockStaffOptions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                  <label style={{ fontSize: '0.67rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    ¿A quién aplica?
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => setBlockTargetStaffId('')}
                      style={{
                        padding: '0.4rem 0.72rem',
                        borderRadius: '999px',
                        border: blockTargetStaffId === '' ? '1.5px solid #f87171' : '1px solid var(--border)',
                        background: blockTargetStaffId === '' ? 'rgba(239,68,68,0.16)' : 'var(--background)',
                        color: blockTargetStaffId === '' ? '#fecaca' : 'var(--text)',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.32rem',
                      }}
                    >
                      <Building size={13} /> Todo el negocio
                    </button>
                    {blockStaffOptions.map((pro: any) => {
                      const active = blockTargetStaffId === pro.id;
                      return (
                        <button
                          key={pro.id}
                          type="button"
                          onClick={() => setBlockTargetStaffId(pro.id)}
                          style={{
                            padding: '0.38rem 0.72rem 0.38rem 0.42rem',
                            borderRadius: '999px',
                            border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                            background: active ? 'rgba(245,158,11,0.16)' : 'var(--background)',
                            color: active ? 'var(--primary)' : 'var(--text)',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          {pro.imageUrl ? (
                            <img src={pro.imageUrl} alt={pro.name} style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover' }} />
                          ) : (
                            <span style={{ width: '18px', height: '18px', borderRadius: '50%', background: active ? 'var(--primary)' : 'rgba(255,255,255,0.14)', color: active ? '#000' : 'var(--text)', fontSize: '0.62rem', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                              {(pro.name || 'P').charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span>{pro.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Recurring Weekly Checkbox */}
              {selectedWeekdayName && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.55rem',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '10px',
                    border: blockRepeatWeekly ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                    background: blockRepeatWeekly ? 'rgba(245,158,11,0.1)' : 'var(--background)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={blockRepeatWeekly}
                    onChange={(e) => setBlockRepeatWeekly(e.target.checked)}
                    style={{ marginTop: '2px', width: '16px', height: '16px', accentColor: 'var(--primary)', cursor: 'pointer', flexShrink: 0 }}
                  />
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: blockRepeatWeekly ? 'var(--primary)' : 'var(--text)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Repeat size={13} /> Repetir todas las semanas (todos los {selectedWeekdayName})
                    </div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                      Sin marcar: aplica solo a este día específico (ideal para feriados).
                    </div>
                  </div>
                </label>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.45rem' }}>
                {[
                  { id: 'all_day' as const, label: '⛔ Día completo', sub: 'Cerrado / libre todo el día' },
                  { id: 'morning' as const, label: '☀️ Medio día (Mañana)', sub: 'Hasta 12:00 PM' },
                  { id: 'afternoon' as const, label: '🌆 Medio día (Tarde)', sub: 'Desde 12:00 PM' },
                  { id: 'range' as const, label: '🕒 Rango de horas', sub: 'Elegir inicio y fin' },
                ].map((opt) => {
                  const active = blockMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBlockMode(opt.id);
                        if (opt.id === 'morning') { setBlockStart('00:00'); setBlockEnd('12:00'); }
                        if (opt.id === 'afternoon') { setBlockStart('12:00'); setBlockEnd('23:59'); }
                      }}
                      style={{
                        padding: '0.55rem 0.65rem',
                        borderRadius: '10px',
                        border: active ? '1.5px solid #f87171' : '1px solid var(--border)',
                        background: active ? 'rgba(239,68,68,0.16)' : 'var(--background)',
                        color: active ? '#fecaca' : 'var(--text)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: '0.76rem', fontWeight: 800 }}>{opt.label}</div>
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{opt.sub}</div>
                    </button>
                  );
                })}
              </div>

              {blockMode === 'range' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>DESDE</label>
                    <TimeInputPicker format={timeFormat} value={blockStart} onChange={setBlockStart} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem', fontWeight: 700 }}>HASTA</label>
                    <TimeInputPicker format={timeFormat} value={blockEnd} onChange={setBlockEnd} />
                  </div>
                </div>
              )}

              {affectedAppointmentsCount > 0 && (
                <div style={{ fontSize: '0.74rem', color: '#fde68a', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.32)', borderRadius: '8px', padding: '0.55rem 0.7rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <AlertCircle size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
                  <span>
                    Hay <strong>{affectedAppointmentsCount}</strong> cita(s) ya agendada(s) este día{blockTargetStaffId ? ` con ${resolveStaffName(blockTargetStaffId)}` : ''}. Las nuevas reservas quedarán bloqueadas; si deseas, avisa a tus clientes por WhatsApp abajo.
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder={blockRepeatWeekly ? 'Motivo opcional (Ej: Día libre semanal, Medio día libre...)' : 'Motivo opcional (Ej: Día feriado, Remodelación, Evento...)'}
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  style={{
                    flex: '1 1 220px',
                    padding: '0.58rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--background)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    fontSize: '0.82rem',
                  }}
                />
                <button
                  type="button"
                  disabled={isSavingBlock}
                  onClick={handleSaveDayBlock}
                  style={{
                    padding: '0.6rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid rgba(239,68,68,0.55)',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: '0.8rem',
                    fontWeight: 900,
                    cursor: isSavingBlock ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Lock size={14} /> {isSavingBlock ? 'Guardando...' : 'Guardar Bloqueo'}
                </button>
              </div>
            </div>
          )}
          {selectedAppointments.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
              <Calendar size={32} style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
              <p style={{ margin: 0 }}>No hay citas agendadas para este día.</p>
              {onScheduleNew && (
                <button 
                  onClick={() => onScheduleNew(selectedDay)}
                  className="btn btn-primary"
                  style={{ marginTop: '1rem', padding: '0.5rem 1.25rem', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800 }}
                >
                  <Plus size={16} /> Agendar Cita para este día
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {selectedAppointments.map((apt, idx) => (
                <div key={apt.id} style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', borderLeft: '4px solid var(--primary)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ fontWeight: 900, color: 'var(--text-muted)', fontSize: '1.25rem', opacity: 0.5 }}>{idx + 1}</div>
                      <div>
                        <h5 style={{ margin: 0, fontWeight: 900, fontSize: '1rem' }}>{apt.clientName}</h5>
                        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                          {apt.service} {apt.staffId && `• ${staff.find(s => s.id === apt.staffId)?.name || '...'}`}
                        </p>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ fontWeight: 900, color: 'var(--primary)', fontSize: '1.05rem', background: 'rgba(245,158,11,0.1)', padding: '0.4rem 0.75rem', borderRadius: 'var(--radius-sm)', whiteSpace: 'nowrap' }}>
                        {formatTimeDisplay(apt.time, timeFormat)}
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {onWhatsAppAlert && (
                          <button 
                            onClick={() => onWhatsAppAlert(apt)}
                            className="btn btn-outline" 
                            style={{ color: '#25D366', borderColor: 'rgba(37,211,102,0.3)', background: 'rgba(37,211,102,0.06)', padding: '0.4rem', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            title="Avisar por WhatsApp"
                          >
                            <MessageCircle size={16} />
                          </button>
                        )}
                        <button 
                          onClick={() => onEdit(apt)}
                          className="btn btn-outline" 
                          style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)' }}
                          title="Modificar Cita o Agregar Nota"
                        >
                          <Edit size={16} />
                        </button>
                        <button 
                          onClick={() => {
                            if (confirm(`¿Estás seguro de cancelar la cita de ${apt.clientName}?`)) {
                              onRemove(apt.id);
                            }
                          }}
                          className="btn btn-outline" 
                          style={{ color: 'var(--accent)', borderColor: 'var(--accent)', padding: '0.4rem', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          title="Cancelar Cita"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                  {apt.adminNotes && (
                    <div style={{ marginTop: '0.25rem', padding: '0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-sm)', borderLeft: '3px solid var(--text-muted)' }}>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}><span style={{ fontWeight: 800, color: 'var(--text)' }}>Notas:</span> {apt.adminNotes}</p>
                    </div>
                  )}
                  {apt.customFormResponses?._time_mode === 'flexible' && (
                    <div style={{ marginTop: '0.2rem' }}>
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, color: '#34d399', background: 'rgba(16,185,129,0.14)', border: '1px solid rgba(16,185,129,0.35)', padding: '0.18rem 0.55rem', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                        ⚡ Acepta adelanto si se libera espacio
                      </span>
                    </div>
                  )}
                  {(() => {
                    const visibleEntries = apt.customFormResponses
                      ? Object.entries(apt.customFormResponses).filter(([k]) => !k.startsWith('_'))
                      : [];
                    const fieldLabels = (apt.customFormResponses?._field_labels || {}) as Record<string, string>;
                    const uploadedFiles = extractFilesFromFormResponses(apt.customFormResponses);
                    const sharedLocations = extractLocationsFromFormResponses(apt.customFormResponses);
                    if (visibleEntries.length === 0 && uploadedFiles.length === 0 && sharedLocations.length === 0) return null;
                    return (
                      <div style={{ marginTop: '0.25rem', padding: '0.75rem', background: 'rgba(245,158,11,0.05)', borderRadius: 'var(--radius-sm)', borderLeft: '3px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        <p style={{ margin: 0, fontSize: '0.7rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>Detalles del Pedido / Formulario:</p>
                        {visibleEntries.map(([key, val]) => (
                          <div key={key} style={{ fontSize: '0.8rem', color: 'var(--text)', whiteSpace: 'pre-wrap' }}>
                            <span style={{ fontWeight: 700, opacity: 0.75 }}>{fieldLabels[key] || 'Detalle'}:</span> {String(val || 'Sin respuesta')}
                          </div>
                        ))}
                        {sharedLocations.map((loc, lIdx) => {
                          const wazeUrl = buildWazeNavigationUrl(loc.lat, loc.lng);
                          const gmapsUrl = buildGoogleMapsDirectionsUrl(loc.lat, loc.lng);
                          const waDriverUrl = `https://wa.me/?text=${encodeURIComponent(
                            `📍 Entrega para ${apt.clientName}:\n${loc.reference ? `Referencia: ${loc.reference}\n` : ''}Google Maps: ${gmapsUrl}\nWaze: ${wazeUrl}`
                          )}`;
                          return (
                            <div key={lIdx} style={{ padding: '0.55rem 0.65rem', borderRadius: '9px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.35)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#34d399' }}>
                                📍 {loc.label || 'Ubicación de entrega'}
                              </div>
                              {loc.reference && (
                                <div style={{ fontSize: '0.74rem', color: 'var(--text)' }}>{loc.reference}</div>
                              )}
                              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <a href={wazeUrl} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: '90px', textAlign: 'center', padding: '0.35rem 0.55rem', borderRadius: '7px', background: '#33ccff', color: '#09090b', fontSize: '0.72rem', fontWeight: 900, textDecoration: 'none' }}>
                                  🚗 Ir con Waze
                                </a>
                                <a href={gmapsUrl} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: '105px', textAlign: 'center', padding: '0.35rem 0.55rem', borderRadius: '7px', background: '#10b981', color: '#09090b', fontSize: '0.72rem', fontWeight: 900, textDecoration: 'none' }}>
                                  🗺️ Google Maps
                                </a>
                                <a href={waDriverUrl} target="_blank" rel="noopener noreferrer" style={{ padding: '0.35rem 0.6rem', borderRadius: '7px', background: 'rgba(255,255,255,0.1)', color: 'var(--text)', fontSize: '0.7rem', fontWeight: 800, textDecoration: 'none' }}>
                                  📲 Mensajero
                                </a>
                              </div>
                            </div>
                          );
                        })}
                        {uploadedFiles.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.2rem' }}>
                            {uploadedFiles.map((f, fIdx) => {
                              const expired = isAttachmentExpired(f);
                              const badge = getFileBadgeInfo(f.name);
                              return (
                                <div key={f.path || fIdx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', padding: '0.45rem 0.6rem', borderRadius: '8px', background: 'var(--background)', border: '1px solid var(--border)' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0, flex: 1 }}>
                                    <span style={{ fontSize: '0.6rem', fontWeight: 900, padding: '0.15rem 0.35rem', borderRadius: '5px', background: badge.bg, color: badge.color, flexShrink: 0 }}>{badge.label}</span>
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <div style={{ fontSize: '0.75rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                                      <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                                        {f.size > 0 ? `${formatFileSize(f.size)} • ` : ''}{expired ? 'Eliminado automáticamente (24h)' : formatRemainingTime(f.expiresAt)}
                                      </div>
                                    </div>
                                  </div>
                                  {!expired ? (
                                    <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ padding: '0.28rem 0.55rem', borderRadius: '6px', background: 'var(--primary)', color: '#09090b', fontSize: '0.68rem', fontWeight: 800, textDecoration: 'none', flexShrink: 0 }}>
                                      Abrir
                                    </a>
                                  ) : (
                                    <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: 700 }}>Expirado</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface BarberDashboardProps {
  onSwitchToAdmin?: () => void;
  initialTenantId?: string | null;
}

export const BarberDashboard: React.FC<BarberDashboardProps> = ({ onSwitchToAdmin, initialTenantId }) => {
  const [activeTab, setActiveTab] = useState<'queue' | 'agenda' | 'finance' | 'inventory' | 'management' | 'staff' | 'stations' | 'profile' | 'customers' | 'messages' | 'pricing'>('queue');
  const [showOnboardingTour, setShowOnboardingTour] = useState(() => {
    return localStorage.getItem('myturn_new_business_onboarding') === 'true';
  });
  const [userRole, setUserRole] = useState<string | null>(null);
  const [targetAgendaDate, setTargetAgendaDate] = useState<string | null>(null);

  const todaysDateObj = new Date();
  const dayOfYear = Math.floor((todaysDateObj.getTime() - new Date(todaysDateObj.getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24);
  const todaysQuote = MOTIVATIONAL_QUOTES[dayOfYear % MOTIVATIONAL_QUOTES.length];
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [regFilterType, setRegFilterType] = useState<'day' | 'week' | 'month' | 'year' | 'range'>('day');
  const [regFilterValue, setRegFilterValue] = useState(getTodayStr());
  const [regStartDate, setRegStartDate] = useState(getTodayStr());
  const [regEndDate, setRegEndDate] = useState(getTodayStr());

  // Security & Record Management
  const [showPinModal, setShowPinModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleData, setScheduleData] = useState({
    clientName: '',
    phone: '',
    service: '',
    staffId: '',
    date: getTodayStr(),
    time: '10:00',
    adminNotes: ''
  });
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [targetAptAction, setTargetAptAction] = useState<{ type: 'edit' | 'delete', apt: Appointment } | null>(null);
  const [showDeleteAptModal, setShowDeleteAptModal] = useState<Appointment | null>(null);
  const [assistantDismissed, setAssistantDismissed] = useState(() => localStorage.getItem('myturn_assistant_dismissed') === 'true');
  const [editingApt, setEditingApt] = useState<Appointment | null>(null);
  const [verifiedPin, setVerifiedPin] = useState('');
  const [extraServices, setExtraServices] = useState<any[]>([]);
  const [extraProducts, setExtraProducts] = useState<{ id: string; name: string; price: number; quantity: number; currentStock: number }[]>([]);
  const [storeProducts, setStoreProducts] = useState<{ id: string; name: string; price: number; currentStock: number }[]>([]);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastProcessedTx, setLastProcessedTx] = useState<any>(null);
  const [discountPercent, setDiscountPercent] = useState(0);

  useEffect(() => {
    if (tenantId) {
      setVerifiedPin(localStorage.getItem(`myturn_pin_${tenantId}`) || '');
    }
  }, [tenantId]);

  const [userEmail, setUserEmail] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
  const [financeStaffFilter, setFinanceStaffFilter] = useState<string>('all_allowed');
  const [staffProfileForm, setStaffProfileForm] = useState<{ name: string; role: string }>({ name: '', role: '' });
  const [savingStaffProfile, setSavingStaffProfile] = useState(false);
  const [uploadingStaffSelfPhoto, setUploadingStaffSelfPhoto] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [businessName, setBusinessName] = useState('Cargando...');
  const [logoUrl, setLogoUrl] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [savedCustomers, setSavedCustomers] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState<boolean | null>(null);
  const [closingTime, setClosingTime] = useState('20:00');
  const [weeksSchedule, setWeeksSchedule] = useState<{day: string, isOpen: boolean, hours: string}[]>([]);
  const [tenantLunchBreak, setTenantLunchBreak] = useState<any>(null);
  const [timeFormat, setTimeFormat] = useState<TimeFormat>('12h');
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [lastAutoCloseDate, setLastAutoCloseDate] = useState<string | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const activityReportRef = React.useRef<HTMLDivElement>(null);
  const [upgradeCode, setUpgradeCode] = useState('');
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('myturn_client_alarm') !== 'false';
  });
  const [showAlarmFlash, setShowAlarmFlash] = useState(false);

  // Sound effect for new clients
  const [alarmSounds] = useState([
    { id: '2869', name: 'Digital (Clásico)', url: 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3' },
    { id: '1003', name: 'Largo (Efectivo)', url: 'https://assets.mixkit.co/active_storage/sfx/1003/1003-preview.mp3' },
    { id: '2568', name: 'Variado (Chime)', url: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3' },
    { id: '951',  name: 'Alerta (Tono)', url: 'https://assets.mixkit.co/active_storage/sfx/951/951-preview.mp3' }
  ]);
  const [selectedAlarmId, setSelectedAlarmId] = useState(() => localStorage.getItem('myturn_alarm_id') || '2869');
  const [alarmAudio, setAlarmAudio] = useState(new Audio(alarmSounds.find(s => s.id === selectedAlarmId)?.url || alarmSounds[0].url));

  useEffect(() => {
    const selected = alarmSounds.find(s => s.id === selectedAlarmId);
    if (selected) {
      const newAudio = new Audio(selected.url);
      newAudio.preload = 'auto';
      setAlarmAudio(newAudio);
      localStorage.setItem('myturn_alarm_id', selectedAlarmId);
    }
  }, [selectedAlarmId]);

  // Mini-chat gadget state
  const [miniChatConvos, setMiniChatConvos] = useState<any[]>([]);
  const [miniChatSelected, setMiniChatSelected] = useState<string | null>(null);
  const [miniChatThread, setMiniChatThread] = useState<any[]>([]);
  const [miniChatReply, setMiniChatReply] = useState('');
  const [miniChatSending, setMiniChatSending] = useState(false);
  const miniChatBottomRef = React.useRef<HTMLDivElement>(null);

  const handleUpgradeWithCode = async () => {
    if (!upgradeCode) { alert('Ingresa un código.'); return; }
    setIsUpgrading(true);
    try {
      let planToApply: 'Professional' | 'Enterprise' = 'Professional';
      
      // Master Code Check
      if (upgradeCode.toUpperCase() === 'MYTURN-99X-2026') {
        planToApply = 'Professional';
      } else {
        // Check for invitation tenant codes
        const { data: invData, error: invError } = await supabase
          .from('tenants')
          .select('id, name')
          .eq('name', `Invitación: ${upgradeCode.toUpperCase()}`)
          .single();
        
        if (invError || !invData) {
          throw new Error('Código inválido o ya utilizado.');
        }
        
        planToApply = 'Professional';
        await supabase.from('tenants').delete().eq('id', invData.id);
      }

      const nextExpiry = new Date();
      nextExpiry.setDate(nextExpiry.getDate() + 30);

      const { error: updError } = await supabase
        .from('tenants')
        .update({
          plan_id: planToApply,
          expiry_date: nextExpiry.toISOString().split('T')[0],
          status: 'active'
        })
        .eq('id', tenantId);

      if (updError) throw updError;

      alert(`¡Felicidades! Tu plan ha sido actualizado a ${planToApply}.`);
      setShowUpgradeModal(false);
      window.location.reload();
    } catch (err: any) {
      alert('Error al validar código: ' + err.message);
    } finally {
      setIsUpgrading(false);
    }
  };

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const manualToggleTimeRef = React.useRef<number>(0);

  // Drag-to-scroll logic for navigation menu
  const navMenuRef = React.useRef<HTMLDivElement>(null);
  const [isDraggingNav, setIsDraggingNav] = useState(false);
  const [navStartX, setNavStartX] = useState(0);
  const [navScrollLeft, setNavScrollLeft] = useState(0);

  // Drag-to-resize gadget panel
  const [gadgetPanelWidth, setGadgetPanelWidth] = useState(260);
  const [isDraggingPanel, setIsDraggingPanel] = useState(false);
  const dragStartXRef = React.useRef(0);
  const dragStartWidthRef = React.useRef(260);

  React.useEffect(() => {
    if (!isDraggingPanel) return;
    const onMove = (e: MouseEvent) => {
      const diff = e.clientX - dragStartXRef.current;
      const newWidth = Math.max(160, Math.min(420, dragStartWidthRef.current + diff));
      setGadgetPanelWidth(newWidth);
    };
    const onUp = () => setIsDraggingPanel(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDraggingPanel]);

  const isMobile = windowWidth < 1024;



  const alarmEnabledRef = useRef(alarmEnabled);
  useEffect(() => {
    alarmEnabledRef.current = alarmEnabled;
  }, [alarmEnabled]);

  const selectedDateRef = useRef(selectedDate);
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  // Helper: computes start ISO window so old historical rows never crowd out today or future (3-12+ months ahead) bookings
  const getAppointmentsWindowStartIso = useCallback((focusDateStr?: string) => {
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14, 0, 0, 0, 0);
    if (focusDateStr && /^\d{4}-\d{2}-\d{2}$/.test(focusDateStr)) {
      const [y, m, d] = focusDateStr.split('-').map(Number);
      const selDate = new Date(y, m - 1, d, 0, 0, 0, 0);
      if (selDate.getTime() < defaultStart.getTime()) {
        // Owner navigated to a past date older than 14 days: expand window to start of that month
        return new Date(y, m - 1, 1, 0, 0, 0, 0).toISOString();
      }
    }
    return defaultStart.toISOString();
  }, []);

  // Supabase Real-time Sync for Appointments (windowed from recent past -> ALL future dates, 3+ months ahead included)
  useEffect(() => {
    if (!tenantId) {
      setAppointments([]);
      return;
    }

    // Clear any previous tenant's appointments immediately before fetching the active tenant
    setAppointments([]);
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const fetchAppointments = async () => {
      const windowStartIso = getAppointmentsWindowStartIso(selectedDateRef.current);
      const { data } = await supabase
        .from('appointments')
        .select('id, client_name, date_time, status, staff_id, session_id, admin_notes, custom_form_responses, started_at, services(name, duration_minutes)')
        .eq('tenant_id', tenantId)
        .gte('date_time', windowStartIso)
        .order('date_time', { ascending: true })
        .limit(1000);
        
      if (data) {
        setAppointments(data.map((d: any) => {
          const dateObj = new Date(d.date_time);
          const year = dateObj.getFullYear();
          const month = String(dateObj.getMonth() + 1).padStart(2, '0');
          const day = String(dateObj.getDate()).padStart(2, '0');
          const localDateStr = `${year}-${month}-${day}`;
          
          return {
            id: d.id,
            clientName: d.client_name,
            service: d.services?.name || 'Servicio',
            time: dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
            date: localDateStr,
            status: (d.status === 'arrived' || d.status === 'reschedule_pending') ? 'waiting' : d.status as any,
            arrived: d.status === 'attending' || d.status === 'arrived',
            staffId: d.staff_id || undefined,
            sessionId: d.session_id || undefined,
            adminNotes: d.admin_notes || '',
            customFormResponses: d.custom_form_responses || {},
            startedAt: d.started_at || null,
            durationMinutes: d.services?.duration_minutes || 30
          };
        }));
      } else {
        setAppointments([]);
      }
    };

    const scheduleFetch = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(fetchAppointments, 220);
    };

    fetchAppointments();

    const channel = supabase.channel(`realtime:appointments:${tenantId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter: `tenant_id=eq.${tenantId}` }, (payload) => {
         if (payload.eventType === 'INSERT') {
           const newApt = payload.new as any;
           // Only sound alarm for non-manual registrations (online bookings)
           if (newApt.source !== 'walkin' && alarmEnabledRef.current) {
             alarmAudio.currentTime = 0;
             alarmAudio.play().catch(e => console.warn("Audio play blocked:", e));
             
             // System Notification (Bubble)
             if (Notification.permission === 'granted') {
               new Notification('🚨 ¡Nuevo Registro!', {
                 body: `${newApt.client_name || 'Alguien'} se ha registrado para ${newApt.service_name || 'un servicio'}.`,
                 icon: '/logo-minurno-5.png'
               });
             }

             // Trigger visual flash
             setShowAlarmFlash(true);
             setTimeout(() => setShowAlarmFlash(false), 5000);
           }
         }
         scheduleFetch();
      })
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [tenantId, alarmAudio, getAppointmentsWindowStartIso]);

  // If the owner navigates the calendar to a past date older than the default 14-day window, load that month on demand
  useEffect(() => {
    if (!tenantId || !selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return;
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14, 0, 0, 0, 0);
    const [y, m, d] = selectedDate.split('-').map(Number);
    const selDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    if (selDate.getTime() >= defaultStart.getTime()) return;

    const monthStartIso = new Date(y, m - 1, 1, 0, 0, 0, 0).toISOString();
    const monthEndIso = new Date(y, m, 1, 0, 0, 0, 0).toISOString();
    let cancelled = false;

    (async () => {
      const { data } = await supabase
        .from('appointments')
        .select('id, client_name, date_time, status, staff_id, session_id, admin_notes, custom_form_responses, started_at, services(name, duration_minutes)')
        .eq('tenant_id', tenantId)
        .gte('date_time', monthStartIso)
        .lt('date_time', monthEndIso)
        .order('date_time', { ascending: true })
        .limit(1000);

      if (cancelled || !data || data.length === 0) return;
      const mapped: Appointment[] = data.map((row: any) => {
        const dateObj = new Date(row.date_time);
        const yr = dateObj.getFullYear();
        const mo = String(dateObj.getMonth() + 1).padStart(2, '0');
        const dy = String(dateObj.getDate()).padStart(2, '0');
        return {
          id: row.id,
          clientName: row.client_name,
          service: row.services?.name || 'Servicio',
          time: dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
          date: `${yr}-${mo}-${dy}`,
          status: (row.status === 'arrived' || row.status === 'reschedule_pending') ? 'waiting' : row.status as any,
          arrived: row.status === 'attending' || row.status === 'arrived',
          staffId: row.staff_id || undefined,
          sessionId: row.session_id || undefined,
          adminNotes: row.admin_notes || '',
          customFormResponses: row.custom_form_responses || {},
          startedAt: row.started_at || null,
          durationMinutes: row.services?.duration_minutes || 30
        };
      });
      setAppointments((prev) => {
        const byId = new Map<string, Appointment>();
        prev.forEach((a) => byId.set(a.id, a));
        mapped.forEach((a) => byId.set(a.id, a));
        return Array.from(byId.values()).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
      });
    })();

    return () => { cancelled = true; };
  }, [tenantId, selectedDate]);

  // 1. Resolve Tenant Identity (Only once on mount — server-verified, never trusts localStorage for non-admins)
  useEffect(() => {
    const resolveIdentity = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserEmail(user.email || '');
        setCurrentUserId(user.id);
        try {
          const cleanEmail = (user.email || '').toLowerCase().trim();
          const isGlobalAdmin = isGlobalAdminEmail(cleanEmail);

          // Sync membership securely on the server first (auto-links verified owner/staff emails)
          let resolvedRole: string | null = null;
          let resolvedTenantId: string | null = null;

          try {
            const { data: synced, error: rpcErr } = await supabase.rpc('sync_my_business_membership');
            if (!rpcErr && synced) {
              resolvedRole = (synced as any).role || null;
              resolvedTenantId = (synced as any).tenant_id || null;
            }
          } catch {
            // Fallback below if v66 migration has not yet been executed
          }

          if (!resolvedTenantId && !resolvedRole) {
            const { data: userData } = await supabase
              .from('users')
              .select('tenant_id, role')
              .eq('id', user.id)
              .maybeSingle();
            resolvedRole = userData?.role || null;
            resolvedTenantId = userData?.tenant_id || null;
          }

          if (isGlobalAdmin) {
            setUserRole('superadmin');
          } else if (resolvedRole) {
            setUserRole(resolvedRole);
          }

          // Only JWT-verified Global Admins may impersonate a selected tenant from SuperAdminDashboard or newly created business
          const saTenantId = isGlobalAdmin
            ? (initialTenantId || localStorage.getItem('myturn_superadmin_selected_tenant'))
            : null;
          const allowedBusinessRoles = ['owner', 'barber', 'staff', 'receptionist', 'superadmin'];
          const hasBusinessAccess =
            isGlobalAdmin ||
            (Boolean(resolvedTenantId) &&
              allowedBusinessRoles.includes((resolvedRole || '').toLowerCase()));

          const currentTenantId = hasBusinessAccess ? (saTenantId || resolvedTenantId) : null;

          if (currentTenantId) {
            setTenantId(currentTenantId);
          } else {
            setIsLoading(false);
          }
        } catch (error) {
          console.error("Critical identity resolver error:", error);
          setIsLoading(false); 
        }
      } else {
        setIsLoading(false); 
      }
    };
    resolveIdentity();
  }, []);

  // 2. Real-time unread messages count
  useEffect(() => {
    if (!tenantId) return;

    const fetchUnread = async () => {
      const { count } = await supabase
        .from('messages')
        .select('*', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('is_from_client', true)
        .eq('is_read', false);
      setUnreadMessages(count || 0);
    };
    fetchUnread();

    const msgChan = supabase.channel('dashboard-unread-messages')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'messages', 
        filter: `tenant_id=eq.${tenantId}` 
      }, () => {
        fetchUnread();
      })
      .subscribe();

    return () => { supabase.removeChannel(msgChan); };
  }, [tenantId]);

  // Mini-chat: load conversations list (uses session_id like MessagingCenter)
  useEffect(() => {
    if (!tenantId) return;
    const loadConvos = async () => {
      const { data } = await supabase
        .from('messages')
        .select('session_id, customer_name, content, created_at, is_from_client, is_read')
        .eq('tenant_id', tenantId)
        .eq('is_broadcast', false)
        .order('created_at', { ascending: false });
      if (!data) return;
      // Group by session_id: keep only latest message per session
      const map: Record<string, any> = {};
      data.forEach((m: any) => {
        if (!m.session_id) return;
        if (!map[m.session_id]) map[m.session_id] = { ...m, unread: 0 };
        if (m.is_from_client && !m.is_read) map[m.session_id].unread++;
      });
      setMiniChatConvos(Object.values(map).slice(0, 8));
    };
    loadConvos();
    const chan = supabase.channel('mini-chat-convos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `tenant_id=eq.${tenantId}` }, loadConvos)
      .subscribe();
    return () => { supabase.removeChannel(chan); };
  }, [tenantId]);

  // Mini-chat: load thread for selected session
  useEffect(() => {
    if (!tenantId || !miniChatSelected) return;
    const loadThread = async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('session_id', miniChatSelected)
        .order('created_at', { ascending: true });
      setMiniChatThread(data || []);
      // Mark as read
      await supabase.from('messages').update({ is_read: true })
        .eq('tenant_id', tenantId).eq('session_id', miniChatSelected).eq('is_from_client', true).eq('is_read', false);
      setTimeout(() => miniChatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    };
    loadThread();
    const chan = supabase.channel(`mini-chat-thread-${miniChatSelected}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `tenant_id=eq.${tenantId}` }, loadThread)
      .subscribe();
    return () => { supabase.removeChannel(chan); };
  }, [tenantId, miniChatSelected]);


  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [dbServices, setDbServices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Role & Multi-Professional Access Helpers
  const isOwnerOrAdmin = !userRole || userRole === 'owner' || userRole === 'admin' || userRole === 'superadmin';
  const isReceptionist = userRole === 'receptionist';
  const isStaffPro = userRole === 'staff' || userRole === 'barber';
  const serviceStaff = staff.filter((s) => s.accessRole !== 'receptionist');
  const currentStaffMember =
    staff.find(
      (s) =>
        (currentUserId && s.userId === currentUserId) ||
        (userEmail && s.email && s.email.toLowerCase() === userEmail.toLowerCase())
    ) || null;

  // Chair-rental professionals are strictly private: owner/receptionist/other staff NEVER see their queue, calendar or finances
  const chairRentalStaffIds = new Set(
    serviceStaff.filter((s) => s.compensationType === 'chair_rental').map((s) => s.id)
  );
  const visibleServiceStaff = isStaffPro
    ? (currentStaffMember ? [currentStaffMember] : [])
    : serviceStaff.filter(
        (s) => s.compensationType !== 'chair_rental' || (currentStaffMember && s.id === currentStaffMember.id)
      );
  const titularVisibleId =
    (currentStaffMember && visibleServiceStaff.some((s) => s.id === currentStaffMember.id)
      ? currentStaffMember.id
      : visibleServiceStaff[0]?.id) || null;

  const canViewStaffRecords = (staffId?: string | null) => {
    if (isStaffPro) {
      return Boolean(currentStaffMember && staffId === currentStaffMember.id);
    }
    if (staffId && chairRentalStaffIds.has(staffId) && (!currentStaffMember || staffId !== currentStaffMember.id)) {
      return false;
    }
    return true;
  };

  const matchesActiveStaffFilter = (staffId?: string | null, filterId: string = selectedStaffFilter) => {
    if (!canViewStaffRecords(staffId)) return false;
    if (isStaffPro) return Boolean(currentStaffMember && staffId === currentStaffMember.id);
    if (!filterId || filterId === 'all') return true;
    if (staffId === filterId) return true;
    // Keep legacy unassigned appointments visible ONLY on the owner's primary (titular) tab so nothing is lost
    if (!staffId && titularVisibleId && filterId === titularVisibleId) return true;
    return false;
  };

  useEffect(() => {
    if (isStaffPro && currentStaffMember) {
      setSelectedStaffFilter(currentStaffMember.id);
      setFinanceStaffFilter(currentStaffMember.id);
      setNewClient((prev) => ({ ...prev, staffId: currentStaffMember.id }));
      setScheduleData((prev) => ({ ...prev, staffId: currentStaffMember.id }));
      return;
    }
    if (!isStaffPro && visibleServiceStaff.length > 0) {
      const isCurrentSelectionValid = visibleServiceStaff.some((s) => s.id === selectedStaffFilter);
      if (!isCurrentSelectionValid && titularVisibleId) {
        setSelectedStaffFilter(titularVisibleId);
        setNewClient((prev) => ({ ...prev, staffId: prev.staffId || titularVisibleId }));
        setScheduleData((prev) => ({ ...prev, staffId: prev.staffId || titularVisibleId }));
      }
      if (financeStaffFilter !== 'all_allowed' && !visibleServiceStaff.some((s) => s.id === financeStaffFilter)) {
        setFinanceStaffFilter(titularVisibleId || 'all_allowed');
      }
    }
  }, [isStaffPro, currentStaffMember?.id, staff.length, titularVisibleId]);

  useEffect(() => {
    if (currentStaffMember) {
      setStaffProfileForm({
        name: currentStaffMember.name || '',
        role: currentStaffMember.role || ''
      });
    }
  }, [currentStaffMember?.id, currentStaffMember?.name, currentStaffMember?.role]);

  const handleToggleStaffActive = async (staffId: string, nextActive: boolean) => {
    setStaff((prev) => prev.map((s) => (s.id === staffId ? { ...s, isActive: nextActive } : s)));
    const { error } = await supabase
      .from('staff_members')
      .update({ is_active: nextActive })
      .eq('id', staffId);
    if (error) {
      console.error('Error actualizando disponibilidad del profesional:', error);
      setStaff((prev) => prev.map((s) => (s.id === staffId ? { ...s, isActive: !nextActive } : s)));
      alert('No se pudo actualizar la disponibilidad.');
    }
  };

  const handleSaveOwnStaffProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStaffMember || !staffProfileForm.name.trim()) return;
    setSavingStaffProfile(true);
    try {
      const { error } = await supabase
        .from('staff_members')
        .update({
          name: staffProfileForm.name.trim(),
          role: staffProfileForm.role.trim() || 'Especialista'
        })
        .eq('id', currentStaffMember.id);
      if (error) throw error;
      setStaff((prev) =>
        prev.map((s) =>
          s.id === currentStaffMember.id
            ? { ...s, name: staffProfileForm.name.trim(), role: staffProfileForm.role.trim() || 'Especialista' }
            : s
        )
      );
      alert('Tu perfil profesional ha sido actualizado.');
    } catch (err: any) {
      console.error(err);
      alert('No se pudo actualizar tu perfil: ' + (err?.message || 'Error desconocido'));
    } finally {
      setSavingStaffProfile(false);
    }
  };

  const handleUploadOwnStaffPhoto = async (file: File) => {
    if (!currentStaffMember || !tenantId) return;
    if (file.size > 500 * 1024) {
      alert('Imagen demasiado pesada. El límite es de 500 KB.');
      return;
    }
    setUploadingStaffSelfPhoto(true);
    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${tenantId}/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('staff-avatars').upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from('staff-avatars').getPublicUrl(filePath);
      const { error: upError } = await supabase
        .from('staff_members')
        .update({ image_url: publicUrl })
        .eq('id', currentStaffMember.id);
      if (upError) throw upError;
      setStaff((prev) =>
        prev.map((s) => (s.id === currentStaffMember.id ? { ...s, imageUrl: publicUrl } : s))
      );
      alert('Tu foto de perfil fue actualizada.');
    } catch (err) {
      console.error(err);
      alert('Error al subir tu foto.');
    } finally {
      setUploadingStaffSelfPhoto(false);
    }
  };

  // 3. Load Metadata & Setup Listeners (Once tenantId is known)
  useEffect(() => {
    if (!tenantId) return;

    // Automatically purge temporary order files older than 24 hours from Supabase Storage
    cleanupExpiredOrderFiles(tenantId);

    const loadMetadata = async () => {
      try {
        // 1. Fetch Tenant Info & Staff in parallel so Staff is ordered with Titular FIRST
        const [{ data: tenant }, { data: staffData }] = await Promise.all([
          supabase.from('tenants').select('*').eq('id', tenantId).single(),
          supabase
            .from('staff_members')
            .select('*')
            .eq('tenant_id', tenantId)
            .order('created_at', { ascending: true })
        ]);
          
        if (staffData) {
          const sortedRawStaff = sortStaffTitularFirst(staffData as any[], (tenant || {}) as any);
          const mappedStaff: StaffMember[] = sortedRawStaff.map((s: any) => ({
            id: s.id,
            name: s.name,
            role: s.role || 'Especialista',
            commission: s.commission_rate ?? 50,
            imageUrl: s.image_url,
            email: s.email || undefined,
            userId: s.user_id || undefined,
            accessRole: s.access_role === 'receptionist' ? 'receptionist' : 'professional',
            compensationType: s.compensation_type === 'chair_rental' ? 'chair_rental' : 'percentage',
            isActive: s.is_active !== false
          }));
          setStaff(mappedStaff);
          
          const firstServicePro = mappedStaff.find((s) => s.accessRole !== 'receptionist') || mappedStaff[0];
          // Auto-select first professional (Titular) for walk-ins if none selected
          setNewClient(prev => ({ 
            ...prev, 
            staffId: prev.staffId || (firstServicePro ? firstServicePro.id : '') 
          }));
        }

        // 2. Fetch Services (Always filter by current tenantId!)
        const { data: servicesData } = await supabase
          .from('services')
          .select('*')
          .eq('tenant_id', tenantId);

        if (servicesData) {
          setDbServices(servicesData);
          // Pre-select first service if none selected
          if (servicesData.length > 0 && !newClient.service) {
            setNewClient(prev => ({ ...prev, service: servicesData[0].name }));
          }
        }

        // 2b. Fetch Store Products for checkout upsell
        try {
          const { data: productsData } = await supabase
            .from('inventory')
            .select('id, name, price, current_stock, is_for_sale')
            .eq('tenant_id', tenantId)
            .eq('is_for_sale', true)
            .gt('current_stock', 0)
            .order('name', { ascending: true });

          if (productsData) {
            setStoreProducts(productsData.map((p: any) => ({
              id: p.id,
              name: p.name,
              price: Number(p.price || 0),
              currentStock: Number(p.current_stock || 0)
            })));
          }
        } catch (prodErr) {
          console.warn("Could not fetch store products:", prodErr);
        }

        // 3. Apply Tenant Info
        if (tenant) {
          setIsOpen(tenant.is_open ?? true);
          setIsPaused(tenant.is_paused ?? false);
          setClosingTime(tenant.closing_time || '20:00');
          if (tenant.schedule) setWeeksSchedule(tenant.schedule);
          if ((tenant as any).lunch_break !== undefined) setTenantLunchBreak((tenant as any).lunch_break);
          setTimeFormat(resolveTimeFormat((tenant as any).lunch_break));
          setLastAutoCloseDate(tenant.last_auto_close_date || null);
          setBusinessName(tenant.name);
          setLogoUrl(tenant.logo || tenant.logo_url || '');
          setBankAccounts(resolveBankAccounts(tenantId, (tenant as any).bank_accounts));
          if (tenant.color) {
            document.documentElement.style.setProperty('--primary', tenant.color);
          }
          setShareUrl(`${window.location.origin}/${tenant.slug || tenant.id}`);
          setSubscription({
            plan: (tenant.plan_id as any) || 'Free',
            expiryDate: tenant.expiry_date || '2026-12-31',
            status: (tenant.status as any) || 'active'
          });
        }
      } catch (error) {
        console.error("Critical metadata loader error:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadMetadata();

    const fetchSavedCustomers = async () => {
      const { data } = await supabase.from('saved_tenants').select('*').eq('tenant_id', tenantId);
      if (data) setSavedCustomers(data);
    };
    fetchSavedCustomers();

    // Setup Realtime Sync (tenant-scoped channel name)
    const tenantChannel = supabase.channel(`tenant-sync:${tenantId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_members', filter: `tenant_id=eq.${tenantId}` }, () => {
        loadMetadata();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'saved_tenants', filter: `tenant_id=eq.${tenantId}` }, () => {
        fetchSavedCustomers();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services', filter: `tenant_id=eq.${tenantId}` }, () => {
        loadMetadata();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tenants', filter: `id=eq.${tenantId}` }, (payload) => {
          if (payload.new) {
            const updated = payload.new as any;
            if (updated.is_open !== undefined) setIsOpen(updated.is_open);
            if (updated.is_paused !== undefined) setIsPaused(updated.is_paused);
            if (updated.closing_time) setClosingTime(updated.closing_time);
            if (updated.schedule) setWeeksSchedule(updated.schedule);
            if (updated.lunch_break !== undefined) {
              setTenantLunchBreak(updated.lunch_break);
              setTimeFormat(resolveTimeFormat(updated.lunch_break));
            }
            if (updated.last_auto_close_date !== undefined) setLastAutoCloseDate(updated.last_auto_close_date);
            if (updated.name) setBusinessName(updated.name);
            if (updated.logo !== undefined || updated.logo_url !== undefined) setLogoUrl(updated.logo || updated.logo_url || '');
            if (updated.bank_accounts !== undefined) setBankAccounts(resolveBankAccounts(tenantId, updated.bank_accounts));
            if (updated.color) document.documentElement.style.setProperty('--primary', updated.color);
            if (updated.plan_id || updated.status || updated.expiry_date) {
              setSubscription(prev => prev ? ({
                ...prev,
                plan: updated.plan_id || prev.plan,
                status: updated.status || prev.status,
                expiryDate: updated.expiry_date || prev.expiryDate
              }) : null);
            }
          }
      })
      .subscribe();

    return () => { supabase.removeChannel(tenantChannel); };
  }, [tenantId]);

  // 1-Year Data Retention Cleanup
  useEffect(() => {
    if (!tenantId) return;
    const cleanupOldData = async () => {
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
      const isoThreshold = oneYearAgo.toISOString();
      
      try {
        const { error } = await supabase
          .from('appointments')
          .delete()
          .eq('tenant_id', tenantId)
          .lt('date_time', isoThreshold);
        
        if (error) console.log("[Cleanup] Failed or restricted:", error.message);
      } catch (e) {}
    };
    cleanupOldData();
  }, [tenantId]);

  // AUTO-CLOSE Logic: Check every minute if current time >= closingTime (Day-specific)
  useEffect(() => {
    // Only run when metadata is fully loaded and business is currently open
    // BUT SKIP if a manual open happened in the last 10 minutes (Session guard)
    if (!tenantId || isOpen !== true || !weeksSchedule.length) return;
    
    if (Date.now() - manualToggleTimeRef.current < 600000) { // 10 minute grace
       console.log("[AutoClose] Session-level manual override is active. Skipping check.");
       return;
    }

    const checkAutoClose = async () => {
      const now = new Date();
      // YYYY-MM-DD local
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      
      // 1. Skip if already auto-closed today (Manual override support)
      const localLastClose = localStorage.getItem(`myturn_last_autoclose_${tenantId}`);
      
      if (lastAutoCloseDate === todayStr || localLastClose === todayStr) {
        // console.log(`[AutoClose] Already auto-closed today. Manual overrides are now respected.`);
        return;
      }

      // 2. Normalizar día de la semana (Español, sin acentos)
      const normalize = (s: string) => (s || "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const dayNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
      const todayInSpanish = dayNames[now.getDay()];
      const todayNormalized = normalize(todayInSpanish);
      
      // 3. Find today's schedule with normalization (and fallback to English matching if needed)
      const dayNamesEng = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const todayNormalizedEng = dayNamesEng[now.getDay()];

      const todaySched = weeksSchedule.find(s => {
        const schedDay = normalize(s.day);
        return schedDay === todayNormalized || schedDay === todayNormalizedEng;
      });
      
      // 4. Identify target closing time
      let targetClosingTime = null;
      
      if (todaySched && todaySched.isOpen && todaySched.hours) {
        const timeRegex = /(\d{2}:\d{2})\s*$/;
        const match = todaySched.hours.match(timeRegex);
        if (match) targetClosingTime = match[1];
      }

      const currentStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      console.log(`[AutoClose] Checking: Day=${todayNormalized}, ScheduleTime=${targetClosingTime}, LocalTime=${currentStr}`);

      if (!targetClosingTime) return;
      
      // We close if it's STRICTLY PAST the closing time (e.g. if close is 22:27, we close at 22:28)
      // to give a 1-minute buffer for users setting the time "now".
      if (currentStr > targetClosingTime) {
        console.warn(`[AutoClose] CLOSING BUSINESS: ${currentStr} > ${targetClosingTime}`);
        
        setIsOpen(false);
        setLastAutoCloseDate(todayStr);
        localStorage.setItem(`myturn_last_autoclose_${tenantId}`, todayStr);
        
        try {
          await supabase.from('tenants').update({ 
            is_open: false, 
            last_auto_close_date: todayStr 
          }).eq('id', tenantId);
        } catch (e) {
          console.error("[AutoClose] DB update failed, falling back to local state only.", e);
          // Fallback: still try to update is_open at least
          await supabase.from('tenants').update({ is_open: false }).eq('id', tenantId);
        }
      }
    };

    // Buffer to avoid race conditions with loading
    const timeout = setTimeout(() => {
      const interval = setInterval(checkAutoClose, 60000);
      checkAutoClose();
      return () => clearInterval(interval);
    }, 2000);

    return () => clearTimeout(timeout);
  }, [tenantId, isOpen, closingTime, weeksSchedule, lastAutoCloseDate]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newClient, setNewClient] = useState({ name: '', service: '', staffId: '', time: '' });
  const [copied, setCopied] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [pauseElapsed, setPauseElapsed] = useState(0);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isPaused) {
      const startTimeStr = localStorage.getItem('tenant_pause_start');
      let startTime = startTimeStr ? parseInt(startTimeStr) : Date.now();
      if (!startTimeStr) {
        localStorage.setItem('tenant_pause_start', startTime.toString());
      }
      interval = setInterval(() => {
        setPauseElapsed(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);
    } else {
      setPauseElapsed(0);
      localStorage.removeItem('tenant_pause_start');
    }
    return () => clearInterval(interval);
  }, [isPaused]);
  const [activeTimer, setActiveTimer] = useState(25 * 60); // Seconds left for current client
  const [liveClockMs, setLiveClockMs] = useState<number>(() => Date.now());
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const hasAttending = appointments.some((a) => a.status === 'attending');
    if (!hasAttending) return;
    const interval = setInterval(() => setLiveClockMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [appointments, isPaused]);

  const getAptRemainingSeconds = (apt: Appointment): number => {
    const durMin = apt.durationMinutes || dbServices.find((s) => s.name === apt.service)?.duration_minutes || 30;
    const durSec = durMin * 60;
    if (apt.startedAt) {
      const startedMs = new Date(apt.startedAt).getTime();
      if (!isNaN(startedMs)) {
        const elapsed = Math.floor((liveClockMs - startedMs) / 1000);
        return Math.max(0, durSec - elapsed);
      }
    }
    return activeTimer;
  };
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedAptForComplete, setSelectedAptForComplete] = useState<Appointment | null>(null);

  // Lock background page scroll while finish/payment modal is open
  useEffect(() => {
    if (!showCompleteModal && !showPaymentModal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showCompleteModal, showPaymentModal]);
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'tarjeta' | 'transferencia' | 'credito'>('efectivo');
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [mainServiceChargePrice, setMainServiceChargePrice] = useState<number>(0);
  const [savingFavPrice, setSavingFavPrice] = useState<boolean>(false);
  const [creditPhone, setCreditPhone] = useState('');
  const [creditNotes, setCreditNotes] = useState('');
  const [customersSubTab, setCustomersSubTab] = useState<'retention' | 'activity'>('retention');
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Load Transactions & Realtime Listener
  const fetchTransactions = useCallback(async () => {
    if (!tenantId) return;
    const sixMonthsAgoIso = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString();
    const { data } = await supabase
      .from('transactions')
      .select('id, type, amount, payment_method, category, description, notes, subtotal, discount_percent, created_at, staff_id')
      .eq('tenant_id', tenantId)
      .gte('created_at', sixMonthsAgoIso)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (data) {
      setTransactions(data.map(t => {
        const txDate = new Date(t.created_at);
        const localDateStr = `${txDate.getFullYear()}-${String(txDate.getMonth() + 1).padStart(2, '0')}-${String(txDate.getDate()).padStart(2, '0')}`;
        return {
          id: t.id,
          type: t.type,
          amount: Number(t.amount) || 0,
          method: t.payment_method,
          category: t.category || 'General',
          description: t.description || t.notes || 'Servicio',
          subtotal: Number(t.subtotal) || Number(t.amount) || 0,
          discountPercent: Number(t.discount_percent) || 0,
          date: localDateStr,
          staffId: t.staff_id
        };
      }));
    }
  }, [tenantId]);

  useEffect(() => {
    fetchTransactions();

    if (!tenantId) return;

    // Realtime channel for live synchronization of transactions
    const txChannel = supabase.channel(`realtime:transactions:${tenantId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `tenant_id=eq.${tenantId}` }, () => {
        fetchTransactions();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(txChannel);
    };
  }, [tenantId, fetchTransactions]);

  const [subscription, setSubscription] = useState<Subscription | null>(null);

  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportTicket, setSupportTicket] = useState({ category: 'Avería', message: '' });
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const handleSendTicket = async () => {
    if (!supportTicket.message.trim()) { alert('Por favor, describe el problema.'); return; }
    setIsSubmittingTicket(true);
    try {
      const { error } = await supabase.from('support_tickets').insert({
        tenant_id: tenantId,
        account_type: subscription?.plan,
        category: supportTicket.category,
        message: supportTicket.message,
        status: 'open'
      });
      if (error) throw error;
      alert('¡Ticket enviado! Nuestro equipo lo revisará pronto.');
      setShowSupportModal(false);
      setSupportTicket({ category: 'Avería', message: '' });
    } catch (err: any) {
      alert('Error al enviar ticket: ' + err.message);
    } finally {
      setIsSubmittingTicket(false);
    }
  };



  const [daysRemaining, setDaysRemaining] = useState(0);

  const handleTabClick = (tabId: string) => {
    if (subscription?.status === 'suspended') return;
    
    if (tabId === 'pricing') {
      setShowPricingModal(true);
      return;
    }

    if (tabId === 'staff' && !['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '')) {
      setShowUpgradeModal(true);
      return;
    }

    if (tabId === 'stations' && !['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '')) {
      setShowUpgradeModal(true);
      return;
    }

    if (tabId === 'finance') {
      fetchTransactions();
    }

    setActiveTab(tabId as any);
  };

  useEffect(() => {
    if (!subscription) return;
    const today = new Date('2026-03-28'); // Using current system date from metadata
    const expiry = new Date(subscription.expiryDate);
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    setDaysRemaining(diffDays);

    let newStatus: 'active' | 'grace' | 'suspended' = 'active';
    if (diffDays <= -5) {
      newStatus = 'suspended';
    } else if (diffDays <= 0) {
      newStatus = 'grace';
    }
    
    if (newStatus !== subscription.status) {
      setSubscription(prev => prev ? ({ ...prev, status: newStatus }) : null);
    }
  }, [subscription?.expiryDate, subscription?.status]);

  // Live timer effect for the attending client
  React.useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setActiveTimer((prev: number) => (prev > 0 ? prev - 1 : 0));
    }, 1000); // Decrement every second
    return () => clearInterval(interval);
  }, [isPaused]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m}:${s.toString().padStart(2, '0')}`;
  };



// Helper to fetch live limits from SuperAdmin's overrides
const getPlanCapabilities = (planName: string) => {
  try {
    const saved = localStorage.getItem('myturn_saas_plans');
    if (saved) {
      const plans = JSON.parse(saved);
      const plan = plans.find((p: any) => p.name.includes(planName));
      if (plan?.capabilities) return plan.capabilities;
    }
  } catch (e) {}
  return { maxAppointments: 'Unlimited' as const };
};

  const addWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClient.name) {
      alert("Por favor, ingresa el nombre del cliente.");
      return;
    }
    if (!newClient.time) {
      // If time is missing, default to NOUN (current time) for Walk-ins
      const now = new Date();
      const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      newClient.time = defaultTime;
    }

    // SaaS Plan Limits Validation (Dynamic Fetch)
    const caps = getPlanCapabilities(subscription?.plan || 'Free');
    const monthlyLimit = caps.maxAppointments === 'Unlimited' ? Infinity : Number(caps.maxAppointments);
    
    // Check against real length
    if (appointments.length >= monthlyLimit) {
      alert(`⚠️ Límite de Plan Alcanzado\n\nTu plan ${subscription?.plan || 'Free'} permite un máximo de ${caps.maxAppointments} citas por mes. Has llegado al tope.`);
      setShowAddForm(false);
      setShowUpgradeModal(true);
      return;
    }

    const [hStr, mStr] = newClient.time.split(':');
    let hourForDb = Number(hStr);
    let minForDb = Number(mStr);
    let newTime = newClient.time;

    const [year, month, day] = selectedDate.split('-').map(Number);
    const aptDate = new Date(year, month - 1, day);
    aptDate.setHours(hourForDb, minForDb, 0, 0);

    const selectedService = dbServices.find(s => s.name === newClient.service);
    const serviceName = selectedService ? selectedService.name : newClient.service;

    const serviceObj = dbServices.find(s => s.name === newClient.service);
    if (!serviceObj) return;

    const resolvedWalkInStaffId = isStaffPro
      ? currentStaffMember?.id || null
      : (newClient.staffId || (selectedStaffFilter !== 'all' ? selectedStaffFilter : titularVisibleId) || null);
    const dbPayload = {
      tenant_id: tenantId,
      client_name: newClient.name,
      service_id: serviceObj.id,
      date_time: aptDate.toISOString(),
      status: 'waiting',
      staff_id: resolvedWalkInStaffId,
      source: 'walkin'
    };

    // Insert into Supabase
    const { data, error } = await supabase.from('appointments').insert(dbPayload).select().single();

    if (error) {
      console.error("Supabase Insert Error:", error);
      alert("Error al guardar la cita en la base de datos.");
    } else {
      // Optimistic UI, though Realtime will immediately refetch and overwrite this
      const newApt: Appointment = {
        id: data.id,
        clientName: newClient.name,
        service: newClient.service,
        time: newTime === "Ahora" ? `${String(new Date().getHours()).padStart(2,'0')}:${String(new Date().getMinutes()).padStart(2,'0')}` : newTime,
        date: selectedDate,
        status: 'waiting',
        arrived: false,
        staffId: newClient.staffId || undefined
      };
      setAppointments([...appointments, newApt]);
    }

    const firstService = dbServices[0]?.name || 'Servicio';
    // Reset form but keep a valid staff if possible
    setNewClient({ 
      name: '', 
      service: firstService, 
      staffId: staff.length > 0 ? staff[0].id : '', 
      time: '' 
    });
    setShowAddForm(false);
  };

  const handleOpenScheduleModal = (targetDate?: string) => {
    const defaultDate = targetDate || selectedDate || getTodayStr();
    let defaultTime = '10:00';
    if (defaultDate === getTodayStr()) {
      const now = new Date();
      now.setMinutes(now.getMinutes() + 15);
      defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }
    setScheduleData({
      clientName: '',
      phone: '',
      service: dbServices.length > 0 ? dbServices[0].name : '',
      staffId: staff.length > 0 ? staff[0].id : '',
      date: defaultDate,
      time: defaultTime,
      adminNotes: ''
    });
    setShowScheduleModal(true);
  };

  const handleSaveCalendarAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleData.clientName.trim()) {
      alert("Por favor, ingresa el nombre del cliente.");
      return;
    }
    if (!scheduleData.date) {
      alert("Por favor, selecciona una fecha para la cita.");
      return;
    }
    if (!scheduleData.time) {
      alert("Por favor, selecciona una hora para la cita.");
      return;
    }

    // SaaS Plan Limits Validation
    const caps = getPlanCapabilities(subscription?.plan || 'Free');
    const monthlyLimit = caps.maxAppointments === 'Unlimited' ? Infinity : Number(caps.maxAppointments);
    if (appointments.length >= monthlyLimit) {
      alert(`⚠️ Límite de Plan Alcanzado\n\nTu plan ${subscription?.plan || 'Free'} permite un máximo de ${caps.maxAppointments} citas por mes. Has llegado al tope.`);
      setShowScheduleModal(false);
      setShowUpgradeModal(true);
      return;
    }

    setIsSubmittingSchedule(true);
    try {
      const [year, month, day] = scheduleData.date.split('-').map(Number);
      const [hStr, mStr] = scheduleData.time.split(':').map(Number);
      const aptDate = new Date(year, month - 1, day, hStr, mStr, 0, 0);

      const serviceObj = dbServices.find(s => s.name === scheduleData.service) || dbServices[0];
      if (!serviceObj) {
        alert("Por favor, selecciona o crea un servicio primero.");
        setIsSubmittingSchedule(false);
        return;
      }

      const cleanPhone = scheduleData.phone.trim();
      const customFormResponses = cleanPhone ? { 'Teléfono': cleanPhone } : {};

      const resolvedSchedStaffId = isStaffPro
        ? currentStaffMember?.id || null
        : (scheduleData.staffId || (selectedStaffFilter !== 'all' ? selectedStaffFilter : titularVisibleId) || null);
      const dbPayload = {
        tenant_id: tenantId,
        client_name: scheduleData.clientName.trim(),
        service_id: serviceObj.id,
        date_time: aptDate.toISOString(),
        status: 'waiting',
        staff_id: resolvedSchedStaffId,
        source: 'calendar',
        admin_notes: scheduleData.adminNotes.trim() || null,
        custom_form_responses: customFormResponses
      };

      const { data, error } = await supabase.from('appointments').insert(dbPayload).select('*, services(name)').single();

      if (error) {
        console.error("Supabase Calendar Insert Error:", error);
        alert("Error al agendar la cita en la base de datos: " + error.message);
      } else {
        const dObj = new Date(data.date_time);
        const y = dObj.getFullYear();
        const m = String(dObj.getMonth() + 1).padStart(2, '0');
        const d = String(dObj.getDate()).padStart(2, '0');
        const localDateStr = `${y}-${m}-${d}`;

        const newApt: Appointment = {
          id: data.id,
          clientName: data.client_name,
          service: data.services?.name || serviceObj.name,
          time: dObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
          date: localDateStr,
          status: 'waiting',
          arrived: false,
          staffId: data.staff_id || undefined,
          adminNotes: data.admin_notes || '',
          customFormResponses: data.custom_form_responses || customFormResponses
        };

        setAppointments(prev => [...prev, newApt]);
        setShowScheduleModal(false);
        setTargetAgendaDate(localDateStr);
      }
    } catch (err: any) {
      console.error("Error al guardar cita de calendario:", err);
      alert("Ocurrió un error inesperado al agendar la cita.");
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const reorderAppointment = async (
    aptId: string,
    direction: 'up' | 'down',
    laneApts?: Appointment[]
  ) => {
    const sourceList = (laneApts && laneApts.length > 0
      ? laneApts
      : appointments.filter((a) => a.date === selectedDate)
    ).filter((a) => a.status !== 'finished' && a.status !== 'cancelled');

    const myIdx = sourceList.findIndex((a) => a.id === aptId);
    const targetIdx = direction === 'up' ? myIdx - 1 : myIdx + 1;
    if (myIdx < 0 || targetIdx < 0 || targetIdx >= sourceList.length) return;

    const current = sourceList[myIdx];
    const neighbor = sourceList[targetIdx];
    if (!current || !neighbor) return;
    if (current.status === 'attending' || neighbor.status === 'attending') return;

    // Fetch raw waiting/arrived appointments in this lane from DB to cascade times cleanly
    const { data: allWaiting } = await supabase
      .from('appointments')
      .select('id, date_time, service_id, status')
      .eq('tenant_id', tenantId)
      .in('status', ['waiting', 'arrived'])
      .in('id', sourceList.map((a) => a.id))
      .order('date_time', { ascending: true });

    if (!allWaiting || allWaiting.length < 2) return;

    const reordered = [...allWaiting];
    const currIdx = reordered.findIndex((a) => a.id === current.id);
    const otherIdx = reordered.findIndex((a) => a.id === neighbor.id);
    if (currIdx === -1 || otherIdx === -1) return;

    const startIdx = Math.min(currIdx, otherIdx);
    let baseTime = new Date(allWaiting[startIdx].date_time);

    // Swap positions
    const temp = reordered[currIdx];
    reordered[currIdx] = reordered[otherIdx];
    reordered[otherIdx] = temp;

    const updatedTimesById: Record<string, { date: string; time: string; iso: string }> = {};
    const updates = [];

    for (let i = startIdx; i < reordered.length; i++) {
      const aptRow = reordered[i];
      // Add minimal ms offset to ensure deterministic DB sorting
      const newTime = new Date(baseTime.getTime() + i);
      const localDate = `${newTime.getFullYear()}-${String(newTime.getMonth() + 1).padStart(2, '0')}-${String(newTime.getDate()).padStart(2, '0')}`;
      const localTime = newTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      updatedTimesById[aptRow.id] = { date: localDate, time: localTime, iso: newTime.toISOString() };

      updates.push(
        supabase
          .from('appointments')
          .update({ date_time: newTime.toISOString() })
          .eq('id', aptRow.id)
      );

      const service = dbServices.find((s) => s.id === aptRow.service_id);
      const durationMins = service ? (service.duration_minutes || 30) : 30;
      baseTime = new Date(baseTime.getTime() + durationMins * 60000);
    }

    // Immediate local UI feedback sorted chronologically
    setAppointments((prev) =>
      prev
        .map((a) => {
          const nextSlot = updatedTimesById[a.id];
          if (!nextSlot) return a;
          return { ...a, date: nextSlot.date, time: nextSlot.time };
        })
        .sort((a, b) => {
          if (a.status === 'attending' && b.status !== 'attending') return -1;
          if (b.status === 'attending' && a.status !== 'attending') return 1;
          return `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
        })
    );

    await Promise.all(updates);
  };

  // Notify same-day waitlist subscribers via Web Push when a slot for TODAY frees up (auto-expires end of day)
  const notifyTodayWaitlistIfFreed = async (aptDate: string, freedStaffId?: string | null) => {
    const todayStr = getTodayStr();
    if (!tenantId || aptDate !== todayStr) return;
    try {
      const nowIso = new Date().toISOString();
      // Purge any expired alerts from prior days cleanly
      await supabase
        .from('waitlist_alerts')
        .delete()
        .eq('tenant_id', tenantId)
        .lt('alert_date', todayStr);

      const { data: waitingRows } = await supabase
        .from('waitlist_alerts')
        .select('id, session_id, staff_id')
        .eq('tenant_id', tenantId)
        .eq('alert_date', todayStr)
        .eq('notified', false)
        .gt('expires_at', nowIso);

      const matched = (waitingRows || []).filter(
        (w: any) => !w.staff_id || !freedStaffId || w.staff_id === freedStaffId
      );
      if (matched.length === 0) return;

      const sessionIds = Array.from(new Set(matched.map((w: any) => w.session_id).filter(Boolean)));
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token && sessionIds.length > 0) {
        await fetch('/api/send-push', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            tenantId,
            targetSessionIds: sessionIds,
            title: `🎉 ¡Se liberó un espacio hoy en ${businessName}!`,
            body: 'Hay un turno disponible para hoy. Toca para reservar antes de que se ocupe.',
            url: shareUrl ? new URL(shareUrl).pathname : '/',
          }),
        }).catch(() => {});
      }

      const ids = matched.map((w: any) => w.id);
      await supabase.from('waitlist_alerts').update({ notified: true }).in('id', ids);
    } catch {
      // graceful fallback if waitlist_alerts migration v73 has not been applied yet
    }
  };

  const removeApt = async (id: string) => {
    const targetApt = appointments.find((a: Appointment) => a.id === id);
    const { error } = await supabase.from('appointments').delete().eq('id', id);
    if (!error) {
      setAppointments(appointments.filter((a: Appointment) => a.id !== id));
      if (targetApt && targetApt.date === getTodayStr() && targetApt.status !== 'finished' && targetApt.status !== 'cancelled') {
        notifyTodayWaitlistIfFreed(targetApt.date, targetApt.staffId);
      }
    } else {
      console.error("Error removing:", error);
    }
  };

  const sendWhatsAppAlert = (apt: Appointment) => {
    // 1. Try to find phone in customFormResponses
    let phone = '';
    if (apt.customFormResponses && typeof apt.customFormResponses === 'object') {
      const phoneEntry = Object.entries(apt.customFormResponses).find(([k, v]) => {
        const key = k.toLowerCase();
        return (
          key.includes('tel') || 
          key.includes('cel') || 
          key.includes('movil') || 
          key.includes('phone') || 
          key.includes('whatsapp')
        ) && Boolean(v);
      });
      if (phoneEntry && phoneEntry[1]) {
        phone = String(phoneEntry[1]).replace(/[^\d+]/g, '');
      }
    }

    // 2. Check if clientName contains a phone number
    if (!phone) {
      const digits = apt.clientName.replace(/[^\d]/g, '');
      if (digits.length >= 8) {
        phone = digits;
      }
    }

    // Clean client name
    const cleanName = apt.clientName.split(' (')[0].trim();
    const bizName = businessName && businessName !== 'Cargando...' ? businessName : 'nuestro negocio';
    const message = `¡Hola ${cleanName}! 👋 Te recordamos que tu turno para ${apt.service} está a punto de comenzar en ${bizName}. Por favor acércate a la estación para atenderte. ¡Te esperamos!`;

    // 3. If still no phone, prompt the barber directly
    if (!phone) {
      const manualPhone = prompt(
        `Ingresa el número de WhatsApp para avisar a ${cleanName} (incluye código de país, ej: +1809... o +52...):`,
        ''
      );
      if (!manualPhone) return;
      phone = manualPhone.replace(/[^\d+]/g, '');
    }

    const cleanPhone = phone.startsWith('+') ? phone.slice(1) : phone;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const openCompleteModal = (apt: Appointment) => {
    setSelectedAptForComplete(apt);
    let phone = '';
    if (apt.customFormResponses && typeof apt.customFormResponses === 'object') {
      const phoneEntry = Object.entries(apt.customFormResponses).find(([k, v]) => {
        const key = k.toLowerCase();
        return (
          key.includes('tel') || 
          key.includes('cel') || 
          key.includes('movil') || 
          key.includes('phone') || 
          key.includes('whatsapp')
        ) && Boolean(v);
      });
      if (phoneEntry && phoneEntry[1]) {
        phone = String(phoneEntry[1]).replace(/[^\d+]/g, '');
      }
    }
    if (!phone) {
      const digits = apt.clientName.replace(/[^\d]/g, '');
      if (digits.length >= 8) {
        phone = digits;
      }
    }
    setCreditPhone(phone);
    setCreditNotes('');
    setPaymentMethod('efectivo');
    setExtraServices([]);
    setExtraProducts([]);
    setDiscountPercent(0);
    const matchedMain = dbServices.find(
      (sv) => sv.name.toLowerCase() === (apt.service || '').toLowerCase()
    );
    setMainServiceChargePrice(matchedMain ? Number(matchedMain.price) || 0 : 25);

    // Fetch fresh store products with stock
    if (tenantId) {
      supabase
        .from('inventory')
        .select('id, name, price, current_stock, is_for_sale')
        .eq('tenant_id', tenantId)
        .eq('is_for_sale', true)
        .gt('current_stock', 0)
        .order('name', { ascending: true })
        .then(({ data }) => {
          if (data) {
            setStoreProducts(data.map((p: any) => ({
              id: p.id,
              name: p.name,
              price: Number(p.price || 0),
              currentStock: Number(p.current_stock || 0)
            })));
          }
        });
    }

    setShowCompleteModal(true);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getFilteredApts = () => {
    if (!tenantId) return [];
    const activeFinStaffId = isStaffPro
      ? currentStaffMember?.id || '__none__'
      : financeStaffFilter !== 'all_allowed'
      ? financeStaffFilter
      : null;

    return appointments.filter(a => {
      if (a.status !== 'finished') return false;
      if (!canViewStaffRecords(a.staffId)) return false;
      if (activeFinStaffId) {
        if (isStaffPro) {
          if (a.staffId !== activeFinStaffId) return false;
        } else {
          const isTitularMatch = !a.staffId && titularVisibleId && activeFinStaffId === titularVisibleId;
          if (a.staffId !== activeFinStaffId && !isTitularMatch) return false;
        }
      }
      if (regFilterType === 'day') return a.date === regFilterValue;
      if (regFilterType === 'week') {
        const d = new Date(regFilterValue + 'T00:00:00');
        const day = d.getDay(); 
        const diffToMon = (day === 0 ? -6 : 1) - day;
        const mon = new Date(d); mon.setDate(d.getDate() + diffToMon);
        const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
        const monStr = mon.toISOString().split('T')[0];
        const sunStr = sun.toISOString().split('T')[0];
        return a.date >= monStr && a.date <= sunStr;
      }
      if (regFilterType === 'month') return a.date.startsWith(regFilterValue);
      if (regFilterType === 'year') return a.date.startsWith(regFilterValue.substring(0, 4));
      if (regFilterType === 'range') return a.date >= regStartDate && a.date <= regEndDate;
      return false;
    });
  };

  const getFilteredTxs = (type: 'ingreso' | 'egreso') => {
    if (!tenantId) return [];
    const activeFinStaffId = isStaffPro
      ? currentStaffMember?.id || '__none__'
      : financeStaffFilter !== 'all_allowed'
      ? financeStaffFilter
      : null;

    return transactions.filter(t => {
      if (t.type !== type) return false;
      if (!canViewStaffRecords(t.staffId)) return false;
      if (activeFinStaffId) {
        if (isStaffPro) {
          if (t.staffId !== activeFinStaffId) return false;
        } else {
          const isTitularMatch = !t.staffId && titularVisibleId && activeFinStaffId === titularVisibleId;
          if (t.staffId !== activeFinStaffId && !isTitularMatch) return false;
        }
      }
      if (regFilterType === 'day') return t.date === regFilterValue;
      if (regFilterType === 'week') {
        const d = new Date(regFilterValue + 'T00:00:00');
        const day = d.getDay(); 
        const diffToMon = (day === 0 ? -6 : 1) - day;
        const mon = new Date(d); mon.setDate(d.getDate() + diffToMon);
        const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
        const monStr = mon.toISOString().split('T')[0];
        const sunStr = sun.toISOString().split('T')[0];
        return t.date >= monStr && t.date <= sunStr;
      }
      if (regFilterType === 'month') return t.date.startsWith(regFilterValue);
      if (regFilterType === 'year') return t.date.startsWith(regFilterValue.substring(0, 4));
      if (regFilterType === 'range') return t.date >= regStartDate && t.date <= regEndDate;
      return false;
    });
  };

  const downloadReport = () => {
    const filtered = getFilteredApts();
    if (filtered.length === 0) {
      alert("No hay datos para exportar en este periodo.");
      return;
    }

    const headers = ["Fecha", "Cliente", "Servicio", "Profesional", "Hora"];
    const rows = filtered.map(a => [
      a.date,
      a.clientName,
      a.service,
      staff.find(s => s.id === a.staffId)?.name || 'N/A',
      a.time
    ]);

    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    const fileNameSuffix = regFilterType === 'range' ? `${regStartDate}_a_${regEndDate}` : regFilterValue;
    link.setAttribute("download", `reporte_myturn_${fileNameSuffix}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadPDF = () => {
    const filtered = getFilteredApts();
    if (filtered.length === 0) {
      alert("No hay datos para imprimir.");
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const html = `
      <html>
        <head>
          <title>Reporte Mi Turno</title>
          <style>
            @media print { @page { margin: 0; } }
            body { 
              font-family: 'Inter', -apple-system, sans-serif; 
              margin: 0; 
              padding: 5mm; 
              color: black; 
              background: white; 
            }
            .header { text-align: center; border-bottom: 2px solid black; padding-bottom: 10px; margin-bottom: 15px; }
            h1 { font-size: 1.2rem; font-weight: 900; margin: 0; text-transform: uppercase; }
            .report-title { font-size: 0.9rem; font-weight: 800; margin: 5px 0; border: 1px solid black; display: inline-block; padding: 2px 10px; }
            .meta { font-size: 0.7rem; margin-top: 5px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { text-align: left; background: #eee; padding: 8px; border: 1px solid black; font-size: 10px; text-transform: uppercase; }
            td { padding: 8px; border: 1px solid black; font-size: 11px; }
            .total-row { font-weight: 900; background: #f0f0f0; }
            .footer { margin-top: 30px; font-size: 9px; text-align: center; border-top: 1px solid black; padding-top: 10px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${businessName}</h1>
            <div class="report-title">REPORTE DE ACTIVIDAD</div>
            <div class="meta">Periodo: <strong>${
              regFilterType === 'day' ? regFilterValue : 
              regFilterType === 'month' ? regFilterValue : 
              regFilterType === 'year' ? 'Año ' + regFilterValue : 
              regFilterType === 'range' ? 'De ' + regStartDate + ' a ' + regEndDate :
              'Periodo Seleccionado'
            }</strong></div>
            <div class="meta">Generado: ${new Date().toLocaleString()}</div>
            <div class="meta" style="color: #ef4444; font-weight: bold;">Cancelaciones en el periodo: ${appointments.filter(a => a.status === 'cancelled' && (
              regFilterType === 'day' ? a.date === regFilterValue :
              regFilterType === 'month' ? a.date.startsWith(regFilterValue) :
              regFilterType === 'year' ? a.date.startsWith(regFilterValue.substring(0, 4)) :
              regFilterType === 'range' ? (a.date >= regStartDate && a.date <= regEndDate) : true
            )).length}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Servicio</th>
                <th>Empleado</th>
                <th>Monto</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(a => `
                <tr>
                  <td>${a.date}</td>
                  <td>${a.clientName}</td>
                  <td>${a.service}</td>
                  <td>${staff.find(st => st.id === a.staffId)?.name || 'N/A'}</td>
                  <td>$${Number(dbServices.find(s => s.name === a.service)?.price || 0).toFixed(2)}</td>
                </tr>
              `).join('')}
              <tr class="total-row">
                <td colspan="4" style="text-align: right">TOTAL ACUMULADO:</td>
                <td>$${filtered.reduce((sum, a) => sum + Number(dbServices.find(s => s.name === a.service)?.price || 0), 0).toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
          <div class="footer">
            <p>Generado por Mi Turno SaaS - Inteligencia para tu negocio</p>
          </div>
          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const downloadActivityPDF = async () => {
    if (!activityReportRef.current) return;
    try {
      const element = activityReportRef.current;
      const canvas = await html2canvas(element, { scale: 2 });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Reporte_Actividad_${getTodayStr()}.pdf`);
    } catch (error) {
      console.error("Error generating PDF:", error);
      alert("Error al generar el PDF");
    }
  };

  const downloadAgendaReport = () => {
    if (!tenantId) return;
    const filtered = appointments.filter(a => {
      // Exclude cancelled, finished, and any staff not visible to the current user (e.g. chair_rental)
      if (a.status === 'cancelled' || a.status === 'finished') return false;
      if (!matchesActiveStaffFilter(a.staffId)) return false;
      if (regFilterType === 'day') return a.date === regFilterValue;
      if (regFilterType === 'week') {
        const d = new Date(regFilterValue + 'T00:00:00');
        const day = d.getDay(); 
        const diffToMon = (day === 0 ? -6 : 1) - day;
        const mon = new Date(d); mon.setDate(d.getDate() + diffToMon);
        const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
        const monStr = mon.toISOString().split('T')[0];
        const sunStr = sun.toISOString().split('T')[0];
        return a.date >= monStr && a.date <= sunStr;
      }
      if (regFilterType === 'month') return a.date.startsWith(regFilterValue);
      if (regFilterType === 'year') return a.date.startsWith(regFilterValue.substring(0, 4));
      if (regFilterType === 'range') return a.date >= regStartDate && a.date <= regEndDate;
      return false;
    });

    if (filtered.length === 0) {
      alert("No hay citas programadas para exportar en el periodo seleccionado.");
      return;
    }

    const headers = ["Fecha", "Hora", "Cliente", "Servicio", "Profesional Asignado", "Estado"];
    const rows = filtered.map(a => [
      a.date,
      a.time,
      `"${a.clientName}"`,
      `"${a.service}"`,
      staff.find(s => s.id === a.staffId)?.name || 'Cualquiera',
      a.status === 'waiting' ? (a.arrived ? 'En Local' : 'Pendiente') : a.status === 'attending' ? 'Atendiendo' : a.status === 'finished' ? 'Finalizado' : 'Cancelado'
    ]);

    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob(["\uFEFF"+csvContent], { type: 'text/csv;charset=utf-8;' }); 
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    const fileNameSuffix = regFilterType === 'range' ? `${regStartDate}_a_${regEndDate}` : regFilterValue;
    link.setAttribute("download", `agenda_programada_${fileNameSuffix}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  const addExtraService = (service: any) => {
    setExtraServices([...extraServices, service]);
  };

  const removeExtraService = (index: number) => {
    setExtraServices(extraServices.filter((_, i) => i !== index));
  };

  const addExtraProduct = (product: { id: string; name: string; price: number; currentStock: number }) => {
    setExtraProducts(prev => {
      const existing = prev.find(p => p.id === product.id);
      if (existing) {
        if (existing.quantity >= product.currentStock) {
          alert(`Solo hay ${product.currentStock} unidades disponibles en inventario.`);
          return prev;
        }
        return prev.map(p => p.id === product.id ? { ...p, quantity: p.quantity + 1 } : p);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateExtraProductQty = (productId: string, delta: number) => {
    setExtraProducts(prev => {
      return prev.map(p => {
        if (p.id === productId) {
          const nextQty = p.quantity + delta;
          if (nextQty > p.currentStock) {
            alert(`Solo hay ${p.currentStock} unidades disponibles.`);
            return p;
          }
          return { ...p, quantity: nextQty };
        }
        return p;
      }).filter(p => p.quantity > 0);
    });
  };

  const removeExtraProduct = (index: number) => {
    setExtraProducts(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddFavoritePriceForService = async (serviceObj: any, rawAmount: number) => {
    const val = Math.round(Number(rawAmount) * 100) / 100;
    if (!serviceObj?.id || !Number.isFinite(val) || val <= 0) return;
    const currentFavs = mergeFavoritePrices(serviceObj.id, serviceObj.favorite_prices);
    if (currentFavs.includes(val)) return;
    const nextFavs = normalizeFavoritePrices([...currentFavs, val]);
    setSavingFavPrice(true);
    setLocalFavoritePrices(serviceObj.id, nextFavs);
    setDbServices((prev) =>
      prev.map((s) => (s.id === serviceObj.id ? { ...s, favorite_prices: nextFavs } : s))
    );
    try {
      await supabase
        .from('services')
        .update({ favorite_prices: nextFavs })
        .eq('id', serviceObj.id);
    } catch {
      // Already saved locally if migration v68 not yet run
    } finally {
      setSavingFavPrice(false);
    }
  };

  const handleRemoveFavoritePriceForService = async (serviceObj: any, priceToRemove: number) => {
    if (!serviceObj?.id) return;
    const currentFavs = mergeFavoritePrices(serviceObj.id, serviceObj.favorite_prices);
    const nextFavs = currentFavs.filter((p) => p !== priceToRemove);
    setLocalFavoritePrices(serviceObj.id, nextFavs);
    setDbServices((prev) =>
      prev.map((s) => (s.id === serviceObj.id ? { ...s, favorite_prices: nextFavs } : s))
    );
    try {
      await supabase
        .from('services')
        .update({ favorite_prices: nextFavs })
        .eq('id', serviceObj.id);
    } catch {
      // Already updated locally
    }
  };

  const finalizeService = async () => {
    if (!selectedAptForComplete) return;
    
    try {
      // 1. Dynamic Pricing from All Services & Products (respecting custom/range charge price)
      const mainServiceObj = dbServices.find(
        s => s.name.toLowerCase() === (selectedAptForComplete.service || '').toLowerCase()
      );
      let totalAmount = Number.isFinite(mainServiceChargePrice) && mainServiceChargePrice >= 0
        ? Number(mainServiceChargePrice)
        : (mainServiceObj ? Number(mainServiceObj.price) : 25);
      
      // Add extra services
      extraServices.forEach(s => {
        totalAmount += Number(s.price);
      });

      // Add extra store products
      extraProducts.forEach(p => {
        totalAmount += (Number(p.price) * p.quantity);
      });

      const discountAmount = totalAmount * (discountPercent / 100);
      const finalAmount = totalAmount - discountAmount;

      const allServiceNames = [selectedAptForComplete.service, ...extraServices.map(s => s.name)].join(', ');
      const productsSummary = extraProducts.length > 0 
        ? extraProducts.map(p => `${p.name} (x${p.quantity})`).join(', ')
        : '';
      
      // 2. Insert Transaction with graceful fallback for schema mismatches
      let descText = `Cliente: ${selectedAptForComplete.clientName}`;
      if (productsSummary) {
        descText += ` | Productos: ${productsSummary}`;
      }
      if (discountPercent > 0) {
        descText += ` (Dcto ${discountPercent}%)`;
      }

      const resolvedTxStaffId = selectedAptForComplete.staffId || currentStaffMember?.id || titularVisibleId || null;
      let tx: any = null;
      let { data: insertedTx, error: txError } = await supabase.from('transactions').insert({
        tenant_id: tenantId,
        appointment_id: selectedAptForComplete.id,
        amount: finalAmount,
        subtotal: totalAmount,
        discount_percent: discountPercent,
        type: 'ingreso',
        payment_method: paymentMethod,
        staff_id: resolvedTxStaffId,
        category: productsSummary ? `${allServiceNames} + Productos` : allServiceNames,
        description: descText
      }).select().single();

      // Fallback: If DB schema is missing 'description' or other extended columns
      if (txError && txError.message && (txError.message.toLowerCase().includes('column') || txError.message.includes('schema cache'))) {
        console.warn("Retrying transaction insert with fallback schema due to DB column mismatch:", txError.message);
        const fallbackWithNotes: any = {
          tenant_id: tenantId,
          appointment_id: selectedAptForComplete.id,
          amount: finalAmount,
          type: 'ingreso',
          payment_method: paymentMethod,
          staff_id: resolvedTxStaffId,
          category: productsSummary ? `${allServiceNames} + Productos` : allServiceNames,
          notes: descText
        };
        const retryNotes = await supabase.from('transactions').insert(fallbackWithNotes).select().single();
        if (!retryNotes.error) {
          insertedTx = retryNotes.data;
          txError = null;
        } else {
          // Absolute minimal insert guaranteed to match base table
          const minimalPayload: any = {
            tenant_id: tenantId,
            appointment_id: selectedAptForComplete.id,
            amount: finalAmount,
            type: 'ingreso',
            payment_method: paymentMethod
          };
          const retryMinimal = await supabase.from('transactions').insert(minimalPayload).select().single();
          if (!retryMinimal.error) {
            insertedTx = retryMinimal.data;
            txError = null;
          }
        }
      }

      if (txError) throw txError;
      tx = insertedTx || { id: 'tx-' + Date.now() };

      // 2b. Insert into customer_debts if payment is on credit (fiado)
      if (paymentMethod === 'credito') {
        try {
          await supabase.from('customer_debts').insert({
            tenant_id: tenantId,
            appointment_id: selectedAptForComplete.id,
            client_name: selectedAptForComplete.clientName,
            client_phone: creditPhone.trim() || null,
            service_name: productsSummary ? `${allServiceNames} + [${productsSummary}]` : allServiceNames,
            staff_id: selectedAptForComplete.staffId || null,
            amount: finalAmount,
            paid_amount: 0,
            status: 'pending',
            notes: creditNotes.trim() || null
          });
        } catch (debtErr) {
          console.warn("Could not insert into customer_debts:", debtErr);
        }
      }

      // 3. Decrement Inventory for products sold
      if (extraProducts.length > 0) {
        try {
          for (const item of extraProducts) {
            const nextStock = Math.max(0, item.currentStock - item.quantity);
            await supabase
              .from('inventory')
              .update({ current_stock: nextStock })
              .eq('id', item.id);
          }
        } catch (prodInvErr) {
          console.warn("Could not decrement purchased products stock:", prodInvErr);
        }
      }

      // 3b. Automatic Supplies Consumption (Desechables)
      try {
        // Update inventory if applicable
        const { data: invItems } = await supabase
          .from('inventory')
          .select('*')
          .eq('tenant_id', tenantId);
        if (invItems) {
          for (const item of invItems) {
            let deduction = 0;
            if (item.category === 'Desechables') deduction = 1;
            if (item.category === 'Químicos' && (selectedAptForComplete.service.toLowerCase().includes('barba') || selectedAptForComplete.service.toLowerCase().includes('cabello'))) {
              deduction = Number(item.max_stock) * 0.02;
            }
            
            if (deduction > 0) {
              await supabase.from('inventory')
                .update({ current_stock: Math.max(0, Number(item.current_stock) - deduction) })
                .eq('tenant_id', tenantId)
                .eq('id', item.id);
            }
          }
        }
      } catch (invErr) {
        console.warn("Inventory deduction failed, but proceeding:", invErr);
      }

      // 4. Mark Appointment as Finished
      await supabase.from('appointments').update({ status: 'finished' }).eq('id', selectedAptForComplete.id);
      
      if (appointments) {
        setAppointments(appointments.filter((a: Appointment) => a.id !== selectedAptForComplete.id));
      }
      
      const newTxForState = {
        id: tx.id,
        type: 'ingreso' as const,
        amount: finalAmount,
        subtotal: totalAmount,
        discountPercent: discountPercent,
        method: paymentMethod as any,
        category: allServiceNames,
        description: `Cliente: ${selectedAptForComplete.clientName}`,
        date: getTodayStr(),
        staffId: selectedAptForComplete.staffId
      };
      
      setTransactions([newTxForState, ...transactions]);
      
      // 6. Open Receipt Modal
      setLastProcessedTx({
        ...newTxForState,
        clientName: selectedAptForComplete.clientName,
        clientPhone: creditPhone.trim() || null,
        creditNotes: creditNotes.trim() || null,
        mainService: selectedAptForComplete.service,
        mainPrice: mainServiceObj ? Number(mainServiceObj.price) : 25,
        extras: extraServices,
        sessionId: selectedAptForComplete.sessionId,
        discountPercent,
        subtotal: totalAmount
      });
      
      setShowReceiptModal(true);
      setShowCompleteModal(false);
      setExtraServices([]);
      setSelectedAptForComplete(null);
      setPaymentMethod('efectivo');
      setDiscountPercent(0);
    } catch (err: any) {
      console.error("Finalize error:", err);
      alert("Error al finalizar el cobro: " + (err.message || "Error desconocido"));
    }
  };

  const sendReceiptToChat = async () => {
    if (!lastProcessedTx || !lastProcessedTx.sessionId || !tenantId) {
      alert("No se pudo identificar el chat del cliente para enviar el recibo.");
      return;
    }

    try {
      const extrasText = lastProcessedTx.extras?.map((ex: any) => `- ${ex.name}: $${ex.price}`).join('\n') || '';
      const receiptContent = `📄 *RECIBO DIGITAL*\n\n` +
        `Cliente: ${lastProcessedTx.clientName}\n` +
        `Servicio: ${lastProcessedTx.mainService} ($${lastProcessedTx.mainPrice})\n` +
        (extrasText ? `Extras:\n${extrasText}\n` : '') +
        `-------------------\n` +
        `TOTAL: $${lastProcessedTx.amount.toFixed(2)}\n\n` +
        `¡Gracias por tu preferencia!`;

      const { error } = await supabase.from('messages').insert({
        tenant_id: tenantId,
        session_id: lastProcessedTx.sessionId,
        content: receiptContent,
        is_from_client: false,
        customer_name: lastProcessedTx.clientName
      });

      if (error) throw error;
      alert("✅ Recibo enviado al chat del cliente.");
    } catch (err: any) {
      console.error("Send chat error:", err);
      alert("Error al enviar al chat: " + (err.message || "Error desconocido"));
    }
  };

   return (
     <>
       {showAlarmFlash && (
         <div style={{ 
           position: 'fixed', inset: 0, 
           background: 'rgba(245,158,11,0.08)', 
           border: '10px solid var(--primary)', 
           boxShadow: 'inset 0 0 100px var(--primary)',
           zIndex: 99999, 
           pointerEvents: 'none',
           animation: 'pulse 0.5s infinite' 
         }} />
       )}
       <div className={`animate-fade-in ${isMobile ? 'stack-on-mobile' : ''}`} style={{ 
      display: 'flex', 
      flexDirection: isMobile ? 'column' : 'row', 
      gap: isMobile ? '1rem' : '2rem', 
      position: 'relative',
      width: '100%',
      maxWidth: '100vw',
      overflowX: 'hidden',
      paddingLeft: isMobile ? '0' : '0.5rem'
    }}>
      {!tenantId && !isLoading && (
        <div style={{ 
          position: 'fixed', 
          inset: 0, 
          background: 'rgba(0,0,0,0.95)', 
          zIndex: 10000, 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          justifyContent: 'center',
          padding: '2rem',
          textAlign: 'center'
        }}>
          <ShieldAlert size={64} color="#ef4444" style={{ marginBottom: '1.5rem' }} />
          <h1 style={{ fontSize: '2rem', fontWeight: 900, color: 'white', marginBottom: '1rem' }}>SIN NEGOCIO VINCULADO</h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', maxWidth: '500px', marginBottom: '2rem' }}>
            Tu cuenta no tiene un negocio asignado todavía. Si fuiste invitado como dueño o colaborador, verifica tu acceso o crea tu propio negocio desde el asistente.
          </p>
          <button 
            className="btn btn-primary" 
            style={{ padding: '1.1rem 2.25rem', fontSize: '1rem', fontWeight: 800 }}
            onClick={async () => {
              const { data: synced } = await supabase.rpc('sync_my_business_membership');
              if ((synced as any)?.tenant_id) {
                window.location.reload();
              } else {
                window.location.href = '/empezar';
              }
            }}
          >
            VERIFICAR ACCESO O CREAR MI NEGOCIO
          </button>
        </div>
      )}
        <section style={{ 
          width: isMobile ? '100%' : `${gadgetPanelWidth}px`,
          minWidth: isMobile ? undefined : '160px',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem'
        }}>
          {/* Desktop Left-Side Gadgets - Stacked Vertically */}
            {!isMobile && (activeTab === 'queue' || activeTab === 'agenda') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%' }}>
                <div className="card" style={{ flex: 1, margin: 0 }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <TrendingUp size={18} color="var(--primary)" /> Rendimiento
                  </h3>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1.5rem' }}>
                    <div>
                      <p style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, margin: 0 }}>Pasados / Hoy</p>
                      <p style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
                        <span style={{ color: 'var(--success)' }}>{appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'finished').length}</span>
                        <span style={{ opacity: 0.3, margin: '0 0.4rem' }}>/</span>
                        {appointments.filter((a: Appointment) => a.date === selectedDate).length}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, margin: 0 }}>Ganancia Hoy</p>
                      <p style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
                        ${transactions.filter(t => t.date === selectedDate && t.type === 'ingreso').reduce((acc, t) => acc + t.amount, 0).toFixed(2)}
                      </p>
                    </div>
                         <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', padding: '0.5rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                           <p style={{ fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.15rem' }}>ESTADO</p>
                           <p style={{ fontSize: '0.9rem', fontWeight: 800, margin: 0, color: 'var(--success)' }}>Activo</p>
                        </div>
                    </div>
                  </div>
                </div>
              )}


                {!isMobile && (() => {
                  const finishedToday = appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'finished').length;
                  const totalToday = appointments.filter((a: Appointment) => a.date === selectedDate).length;
                  const cancelledToday = appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'cancelled').length;
                  const incomeToday = transactions.filter(t => t.date === selectedDate && t.type === 'ingreso').reduce((acc, t) => acc + t.amount, 0);
                  const getMessage = () => {
                    if (totalToday === 0) return "¡Día nuevo! Asegúrate de que tus clientes tengan tu enlace.";
                    if (cancelledToday > 2) return `Atención: Hoy has tenido ${cancelledToday} cancelaciones.`;
                    if (incomeToday > 200) return "¡Vaya ritmo llevas! Tus ingresos de hoy están por encima del promedio.";
                    if (finishedToday === totalToday && totalToday > 0) return "¡Agenda completada! Has atendido a todos tus clientes.";
                    return "Consejo: Revisa tu 'Reporte de Actividad' para ver tus horas productivas.";
                  };
                  return (
                    <div className="card" style={{ flex: 1, margin: 0, background: 'linear-gradient(135deg, var(--primary), var(--secondary))', color: '#000', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '1rem', gap: '0.5rem' }}>
                      <h3 style={{ fontSize: '0.9rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>✨ Asistente Mi Turno</h3>
                      <p style={{ fontSize: '0.75rem', fontWeight: 600, opacity: 0.85, margin: 0 }}>📊 "{getMessage()}"</p>
                      <p style={{ fontSize: '0.72rem', fontWeight: 600, opacity: 0.75, margin: 0, borderTop: '1px solid rgba(0,0,0,0.12)', paddingTop: '0.4rem' }}>💬 "{todaysQuote}"</p>
                    </div>
                  );
                })()}

                  {!isMobile && (
                    <div 
                      className="card" 
                      style={{ 
                        flex: 1, margin: 0, 
                        background: alarmEnabled ? 'rgba(245,158,11,0.1)' : 'var(--surface)',
                        border: alarmEnabled ? '1px solid var(--primary)' : '1px solid var(--border)',
                        transition: 'all 0.2s',
                        position: 'relative',
                        overflow: 'hidden'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '0.5rem' }}>
                        <div 
                          onClick={() => {
                            const newState = !alarmEnabled;
                            setAlarmEnabled(newState);
                            localStorage.setItem('myturn_client_alarm', newState.toString());

                            if (newState && Notification.permission !== 'granted') {
                              Notification.requestPermission();
                            }
                          }}
                          style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', flex: 1 }}
                        >
                          <div style={{ 
                            width: '32px', height: '32px', borderRadius: 'var(--radius-sm)', 
                            background: alarmEnabled ? 'var(--primary)' : 'var(--surface-hover)', 
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: alarmEnabled ? 'black' : 'var(--text-muted)'
                          }}>
                            {alarmEnabled ? <Bell size={18} /> : <BellOff size={18} />}
                          </div>
                          <div>
                            <h3 style={{ fontSize: '0.85rem', fontWeight: 800, margin: 0 }}>Alarmas Registro</h3>
                            <p style={{ fontSize: '0.65rem', color: alarmEnabled ? 'var(--primary)' : 'var(--text-muted)', fontWeight: 700, margin: 0 }}>
                              {alarmEnabled ? 'ESTADO: ACTIVA' : 'ESTADO: SILENCIADA'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                        {alarmSounds.map(s => (
                          <button
                            key={s.id}
                            onClick={() => setSelectedAlarmId(s.id)}
                            style={{ 
                              padding: '0.3rem 0.6rem', fontSize: '0.6rem', fontWeight: 800,
                              borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)',
                              background: selectedAlarmId === s.id ? 'var(--primary)' : 'rgba(255,255,255,0.03)',
                              color: selectedAlarmId === s.id ? '#000' : 'var(--text-muted)',
                              cursor: 'pointer', flex: 1, minWidth: '70px', transition: 'all 0.2s'
                            }}
                          >
                            {s.name.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                      
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          
                          if (Notification.permission !== 'granted') {
                            Notification.requestPermission().then(permission => {
                              if (permission === 'granted') {
                                new Notification('🔔 Notificaciones Activadas', {
                                  body: 'Recibirás avisos como este cuando lleguen clientes.',
                                  icon: '/logo-minurno-5.png'
                                });
                              }
                            });
                          } else {
                            new Notification('🔔 Prueba de Alerta', {
                              body: 'Así se verá cuando un cliente se registre.',
                              icon: '/logo-minurno-5.png'
                            });
                          }

                          alarmAudio.currentTime = 0;
                          alarmAudio.play().catch(e => {
                            console.warn("Audio test blocked:", e);
                            alert("Por favor haz clic en cualquier parte de la pantalla primero para habilitar sonidos.");
                          });
                          setShowAlarmFlash(true);
                          setTimeout(() => setShowAlarmFlash(false), 5000);
                        }}
                        className="btn btn-outline"
                        style={{ marginTop: '1rem', width: '100%', padding: '0.5rem', fontSize: '0.7rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)', fontWeight: 800 }}
                      >
                        PROBAR SONIDO Y FLASH
                      </button>
                    </div>
                  )}

                {!isMobile && (
                  <div className="card" style={{ margin: 0, padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', borderBottom: '1px solid var(--border)' }}>
                      <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <MessageCircle size={15} color="var(--primary)" />
                        Chat Rápido
                        {unreadMessages > 0 && (
                          <span style={{ background: '#ef4444', color: '#fff', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 800, padding: '0.1rem 0.45rem', lineHeight: 1.4 }}>{unreadMessages}</span>
                        )}
                      </h3>
                      {miniChatSelected && (
                        <button onClick={() => { setMiniChatSelected(null); setMiniChatThread([]); }} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.75rem' }}>← Volver</button>
                      )}
                    </div>

                    {!miniChatSelected ? (
                      <div style={{ overflowY: 'auto', maxHeight: '220px' }}>
                        {miniChatConvos.length === 0 ? (
                          <p style={{ padding: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>Sin mensajes aún</p>
                        ) : miniChatConvos.map((c, i) => (
                          <div
                            key={i}
                            onClick={() => setMiniChatSelected(c.session_id)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '0.6rem',
                              padding: '0.6rem 1rem', cursor: 'pointer',
                              borderBottom: '1px solid var(--border)',
                              background: c.unread > 0 ? 'rgba(var(--primary-rgb, 245,158,11),0.07)' : 'transparent',
                              transition: 'background 0.15s'
                            }}
                          >
                            <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: 800, fontSize: '0.75rem', flexShrink: 0 }}>
                              {(c.customer_name || '?').charAt(0).toUpperCase()}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: c.unread > 0 ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.customer_name || 'Cliente'}</p>
                              <p style={{ margin: 0, fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {c.is_from_client ? '' : 'Tú: '}{c.content}
                              </p>
                            </div>
                            {c.unread > 0 && <span style={{ background: '#ef4444', color: '#fff', borderRadius: '999px', fontSize: '0.6rem', fontWeight: 800, padding: '0.1rem 0.4rem' }}>{c.unread}</span>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', height: '260px' }}>
                        <div style={{ flex: 1, overflowY: 'auto', padding: '0.6rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          {miniChatThread.map((msg, i) => (
                            <div key={i} style={{ display: 'flex', justifyContent: msg.is_from_client ? 'flex-start' : 'flex-end' }}>
                              <div style={{
                                maxWidth: '80%', padding: '0.4rem 0.7rem',
                                borderRadius: msg.is_from_client ? '0 12px 12px 12px' : '12px 0 12px 12px',
                                background: msg.is_from_client ? 'var(--surface-hover)' : 'var(--primary)',
                                color: msg.is_from_client ? 'var(--text)' : '#000',
                                fontSize: '0.72rem', lineHeight: 1.4
                              }}>
                                <ChatMessageContent content={msg.content} isOnPrimaryBg={!msg.is_from_client} />
                              </div>
                            </div>
                          ))}
                          <div ref={miniChatBottomRef} />
                        </div>
                        <div style={{ display: 'flex', gap: '0.4rem', padding: '0.5rem 0.75rem', borderTop: '1px solid var(--border)' }}>
                          <input
                            value={miniChatReply}
                            onChange={e => setMiniChatReply(e.target.value)}
                            onKeyDown={async e => {
                              if (e.key === 'Enter' && !e.shiftKey && miniChatReply.trim() && !miniChatSending) {
                                e.preventDefault();
                                setMiniChatSending(true);
                                await supabase.from('messages').insert({ tenant_id: tenantId, session_id: miniChatSelected, content: miniChatReply.trim(), is_from_client: false, is_read: true });
                                setMiniChatReply('');
                                setMiniChatSending(false);
                              }
                            }}
                            placeholder="Escribe y presiona Enter…"
                            style={{ flex: 1, background: 'var(--surface-hover)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0.35rem 0.6rem', fontSize: '0.72rem', color: 'var(--text)', outline: 'none' }}
                          />
                          <button
                            disabled={miniChatSending || !miniChatReply.trim()}
                            onClick={async () => {
                              if (!miniChatReply.trim() || miniChatSending) return;
                              setMiniChatSending(true);
                              await supabase.from('messages').insert({ tenant_id: tenantId, session_id: miniChatSelected, content: miniChatReply.trim(), is_from_client: false, is_read: true });
                              setMiniChatReply('');
                              setMiniChatSending(false);
                            }}
                            style={{ background: 'var(--primary)', border: 'none', borderRadius: 'var(--radius-sm)', padding: '0.35rem 0.6rem', cursor: 'pointer', color: '#000', opacity: miniChatSending ? 0.6 : 1 }}
                          >
                            <Send size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
        </section>

        {/* Drag Handle — desktop only */}
        {!isMobile && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              dragStartXRef.current = e.clientX;
              dragStartWidthRef.current = gadgetPanelWidth;
              setIsDraggingPanel(true);
            }}
            style={{
              width: '8px',
              flexShrink: 0,
              cursor: 'col-resize',
              background: isDraggingPanel ? 'var(--primary)' : 'transparent',
              borderRadius: '4px',
              transition: 'background 0.2s',
              alignSelf: 'stretch',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title="Arrastra para redimensionar"
          >
            <div style={{
              width: '2px',
              height: '40px',
              background: 'var(--border)',
              borderRadius: '2px'
            }} />
          </div>
        )}

      <main style={{ flex: 1, padding: isMobile ? '0.5rem 0' : '0 2rem 2rem 0', height: 'calc(100vh - 80px)', overflowY: 'auto', position: 'relative', minWidth: 0 }}>
        {isMobile && !assistantDismissed && (() => {
          const finishedToday = appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'finished').length;
          const totalToday = appointments.filter((a: Appointment) => a.date === selectedDate).length;
          const cancelledToday = appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'cancelled').length;
          const incomeToday = transactions.filter(t => t.date === selectedDate && t.type === 'ingreso').reduce((acc, t) => acc + t.amount, 0);
          const getMessage = () => {
            if (totalToday === 0) return "¡Día nuevo! Asegúrate de que tus clientes tengan tu enlace.";
            if (incomeToday > 200) return "¡Vaya ritmo llevas! Tus ingresos de hoy están por encima del promedio.";
            return "Revisa tu reporte de actividad para optimizar tus horas.";
          };
          return (
            <div style={{ margin: '0 1rem 1rem 1rem', background: 'linear-gradient(135deg, var(--primary), var(--secondary))', borderRadius: 'var(--radius-md)', padding: '1rem', position: 'relative', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
              <button 
                onClick={() => {
                  setAssistantDismissed(true);
                  localStorage.setItem('myturn_assistant_dismissed', 'true');
                }}
                style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'rgba(0,0,0,0.1)', border: 'none', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={14} color="#000" />
              </button>
              <h3 style={{ fontSize: '0.9rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: '#000', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>✨ Asistente Mi Turno</h3>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#000', opacity: 0.9, margin: 0, paddingRight: '1.5rem' }}>"{getMessage()}"</p>
            </div>
          );
        })()}
        
        {/* Open/Close + Pause + Staff Availability buttons — above nav tabs, left-aligned */}
        {(activeTab === 'queue' || activeTab === 'agenda') && (
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.75rem', padding: isMobile ? '0 1rem' : '0' }}>
            {isStaffPro && currentStaffMember && (
              <button
                type="button"
                onClick={() => handleToggleStaffActive(currentStaffMember.id, currentStaffMember.isActive === false)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.45rem',
                  padding: '0.4rem 0.9rem', borderRadius: 'var(--radius-md)',
                  border: `1px solid ${currentStaffMember.isActive !== false ? 'var(--success)' : '#ef4444'}`,
                  background: currentStaffMember.isActive !== false ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                  color: currentStaffMember.isActive !== false ? '#34d399' : '#f87171',
                  fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer', transition: 'all 0.2s'
                }}
                title="Cambia tu estado entre Disponible (activo) y No disponible"
              >
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: currentStaffMember.isActive !== false ? '#10b981' : '#ef4444' }} />
                {currentStaffMember.isActive !== false ? 'ESTOY DISPONIBLE' : 'NO DISPONIBLE'}
              </button>
            )}
            <button
              onClick={() => {
                const newState = !alarmEnabled;
                setAlarmEnabled(newState);
                localStorage.setItem('myturn_client_alarm', newState.toString());
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.4rem 0.9rem', borderRadius: 'var(--radius-md)',
                border: `1px solid ${alarmEnabled ? 'var(--primary)' : 'var(--border)'}`,
                background: alarmEnabled ? 'rgba(245,158,11,0.08)' : 'rgba(255,255,255,0.03)',
                color: alarmEnabled ? 'var(--primary)' : 'var(--text-muted)',
                fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer', transition: 'all 0.2s'
              }}
              title={alarmEnabled ? "Alarma de Clientes Activada" : "Alarma de Clientes Desactivada"}
            >
              {alarmEnabled ? <Bell size={14} fill="currentColor" /> : <BellOff size={14} />}
              <span className="hide-on-mobile">{alarmEnabled ? 'SONIDO ON' : 'SONIDO OFF'}</span>
            </button>

            <button
              onClick={() => setShowOnboardingTour(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.4rem 0.9rem', borderRadius: 'var(--radius-md)',
                border: '1px solid var(--primary)',
                background: 'rgba(245,158,11,0.08)',
                color: 'var(--primary)',
                fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer', transition: 'all 0.2s'
              }}
              title="Asistente interactivo para configurar tu negocio paso a paso"
            >
              <Sparkles size={14} />
              <span>GUÍA CONFIGURACIÓN</span>
            </button>

            <button 
              className={`btn ${isOpen ? 'btn-primary' : 'btn-outline'}`}
              onClick={async () => {
                const newState = !isOpen;
                setIsOpen(newState);
                if (newState) { manualToggleTimeRef.current = Date.now(); }
                await supabase.from('tenants').update({ is_open: newState }).eq('id', tenantId);
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.4rem 0.9rem', borderRadius: 'var(--radius-md)',
                border: `1px solid ${isOpen ? 'var(--success)' : '#ef4444'}`,
                background: isOpen ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
                color: isOpen ? 'var(--success)' : '#ef4444',
                fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer', transition: 'all 0.2s'
              }}
            >
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: isOpen ? 'var(--success)' : '#ef4444', ...(isOpen ? { animation: 'pulse 2s infinite' } : {}) }} />
              {isOpen ? 'ABIERTO' : 'CERRADO'}
            </button>
            <button 
              style={{ 
                padding: '0.4rem 1.2rem', fontSize: '0.8rem',
                background: isPaused ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                border: '1px solid var(--primary)', color: isPaused ? 'var(--primary)' : 'var(--text)',
                fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.5rem',
                borderRadius: 'var(--radius-md)', cursor: 'pointer'
              }}
              onClick={async () => {
                const newPaused = !isPaused;
                setIsPaused(newPaused);
                if (tenantId) {
                  try {
                    await supabase.from('tenants').update({ is_paused: newPaused }).eq('id', tenantId);
                  } catch (e) {
                    console.warn("Could not sync is_paused to tenants table:", e);
                  }
                }
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: isPaused ? 'var(--primary)' : 'transparent', border: isPaused ? 'none' : '1px solid var(--text-muted)' }} />
                PAUSAR {isPaused ? 'ON' : 'OFF'}
              </div>
              {isPaused && (
                <span style={{ color: 'var(--primary)', fontFamily: 'monospace', fontSize: '0.85rem', marginLeft: '0.3rem', background: 'rgba(245, 158, 11, 0.1)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                  {String(Math.floor(pauseElapsed / 60)).padStart(2, '0')}:{String(pauseElapsed % 60).padStart(2, '0')}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Navigation Menu (Frameless Scrollable) */}
        <div 
          ref={navMenuRef}
          onMouseDown={(e) => {
            setIsDraggingNav(true);
            setNavStartX(e.pageX - (navMenuRef.current?.offsetLeft || 0));
            setNavScrollLeft(navMenuRef.current?.scrollLeft || 0);
          }}
          onMouseLeave={() => setIsDraggingNav(false)}
          onMouseUp={() => setIsDraggingNav(false)}
          onMouseMove={(e) => {
            if (!isDraggingNav) return;
            e.preventDefault();
            const x = e.pageX - (navMenuRef.current?.offsetLeft || 0);
            const walk = (x - navStartX) * 1.5; // Scroll-fast multiplier
            if (navMenuRef.current) {
              navMenuRef.current.scrollLeft = navScrollLeft - walk;
            }
          }}
          style={{ 
            display: 'flex', 
            gap: '0.6rem', 
            overflowX: 'auto', 
            paddingBottom: '0.5rem', 
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            width: '100%',
            maxWidth: '100%',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            padding: isMobile ? '0.25rem 1rem 1rem' : '0 0 1rem 0',
            marginBottom: '0.5rem',
            cursor: isDraggingNav ? 'grabbing' : 'grab'
          }}
        >
          <button 
            className={`nav-item ${activeTab === 'queue' ? 'active' : ''}`}
            onClick={() => handleTabClick('queue')}
            style={{ 
              padding: '0.6rem 1.25rem', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.5rem', 
              border: activeTab === 'queue' ? 'none' : '1px solid var(--border)', 
              background: activeTab === 'queue' ? 'var(--primary)' : 'var(--surface)', 
              color: activeTab === 'queue' ? 'black' : 'var(--text)', 
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
              flexShrink: 0,
              fontWeight: 800,
              transition: 'all 0.2s'
            }}
          >
            <LayoutDashboard size={18} />
            <span>Cola</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'agenda' ? 'active' : ''}`}
            onClick={() => handleTabClick('agenda')}
            style={{ 
              padding: '0.6rem 1.25rem', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.5rem', 
              border: activeTab === 'agenda' ? 'none' : '1px solid var(--border)', 
              background: activeTab === 'agenda' ? 'var(--primary)' : 'var(--surface)', 
              color: activeTab === 'agenda' ? 'black' : 'var(--text)', 
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
              flexShrink: 0,
              fontWeight: 800,
              transition: 'all 0.2s'
            }}
          >
            <Calendar size={18} />
            <span>Agenda</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'inventory' ? 'active' : ''}`}
            onClick={() => handleTabClick('inventory')}
            style={{ 
              padding: '0.6rem 1.25rem', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.5rem', 
              border: activeTab === 'inventory' ? 'none' : '1px solid var(--border)', 
              background: activeTab === 'inventory' ? 'var(--primary)' : 'var(--surface)', 
              color: activeTab === 'inventory' ? 'black' : 'var(--text)', 
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
              flexShrink: 0,
              fontWeight: 800,
              transition: 'all 0.2s'
            }}
          >
            <ShoppingBag size={18} />
            <span>Tienda / Stock</span>
          </button>
          {(isOwnerOrAdmin || isStaffPro) && (
            <button 
              className={`nav-item ${activeTab === 'finance' ? 'active' : ''}`}
              onClick={() => handleTabClick('finance')}
              style={{ 
                padding: '0.6rem 1.25rem', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.5rem', 
                border: activeTab === 'finance' ? 'none' : '1px solid var(--border)', 
                background: activeTab === 'finance' ? 'var(--primary)' : 'var(--surface)', 
                color: activeTab === 'finance' ? 'black' : 'var(--text)', 
                cursor: 'pointer',
                borderRadius: 'var(--radius-md)',
                flexShrink: 0,
                fontWeight: 800,
                transition: 'all 0.2s'
              }}
            >
              <Wallet size={18} />
              <span>{isStaffPro ? 'Mis Finanzas' : 'Finanzas'}</span>
            </button>
          )}
          {isOwnerOrAdmin && (
            <button 
              className={`nav-item ${activeTab === 'management' ? 'active' : ''}`}
              onClick={() => handleTabClick('management')}
              style={{ 
                padding: '0.6rem 1.25rem', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.5rem', 
                border: activeTab === 'management' ? 'none' : '1px solid var(--border)', 
                background: activeTab === 'management' ? 'var(--primary)' : 'var(--surface)', 
                color: activeTab === 'management' ? 'black' : 'var(--text)', 
                cursor: 'pointer',
                borderRadius: 'var(--radius-md)',
                flexShrink: 0,
                fontWeight: 800,
                transition: 'all 0.2s'
              }}
            >
              <Settings size={18} />
              <span>Local</span>
            </button>
          )}
          <button 
            className={`nav-item ${activeTab === 'customers' ? 'active' : ''}`}
            onClick={() => handleTabClick('customers')}
            style={{ 
              padding: '0.6rem 1.25rem', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.5rem', 
              border: activeTab === 'customers' ? 'none' : '1px solid var(--border)', 
              background: activeTab === 'customers' ? 'var(--primary)' : 'var(--surface)', 
              color: activeTab === 'customers' ? 'black' : 'var(--text)', 
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
              flexShrink: 0,
              fontWeight: 800,
              transition: 'all 0.2s'
            }}
          >
            <Users size={18} />
            <span>Clientes</span>
          </button>
          {isOwnerOrAdmin && (
            <button 
              className={`nav-item ${activeTab === 'stations' ? 'active' : ''}`}
              onClick={() => handleTabClick('stations')}
              style={{ 
                padding: '0.6rem 1.25rem', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.5rem', 
                border: activeTab === 'stations' ? 'none' : '1px solid var(--border)', 
                background: activeTab === 'stations' ? '#8b5cf6' : 'var(--surface)', 
                color: activeTab === 'stations' ? 'white' : !['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '') ? 'var(--text-muted)' : 'var(--text)', 
                cursor: 'pointer',
                borderRadius: 'var(--radius-md)',
                flexShrink: 0,
                fontWeight: 800,
                transition: 'all 0.2s',
                position: 'relative'
              }}
            >
              <Layers size={18} />
              <span>Estaciones</span>
              {!['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '') && <Lock size={12} style={{ marginLeft: '2px' }} />}
            </button>
          )}
          <button 
            className={`nav-item ${activeTab === 'messages' ? 'active' : ''}`}
            onClick={() => handleTabClick('messages')}
            style={{ 
              padding: '0.6rem 1.25rem', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.5rem', 
              border: activeTab === 'messages' ? 'none' : '1px solid var(--border)', 
              background: activeTab === 'messages' ? 'var(--primary)' : 'var(--surface)', 
              color: activeTab === 'messages' ? 'black' : 'var(--text)', 
              cursor: 'pointer',
              position: 'relative',
              borderRadius: 'var(--radius-md)',
              flexShrink: 0,
              fontWeight: 800,
              transition: 'all 0.2s'
            }}
          >
            <MessageCircle size={18} />
            <span>Mensajería</span>
            {unreadMessages > 0 && (
              <span style={{ background: '#ef4444', color: 'white', fontSize: '0.65rem', fontWeight: 900, padding: '0.05rem 0.35rem', borderRadius: 'var(--radius-full)', marginLeft: '4px' }}>
                {unreadMessages}
              </span>
            )}
          </button>

          {(userRole === 'superadmin' || userRole === 'admin') && onSwitchToAdmin && (
            <button 
              className="nav-item"
              onClick={onSwitchToAdmin}
              style={{ 
                padding: '0.6rem 1.25rem', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.5rem', 
                border: '1px solid rgba(245,158,11,0.2)', 
                background: 'rgba(245,158,11,0.05)', 
                color: 'var(--primary)', 
                cursor: 'pointer',
                borderRadius: 'var(--radius-md)',
                flexShrink: 0,
                fontWeight: 800,
                transition: 'all 0.2s',
                marginTop: '0.5rem'
              }}
            >
              <Shield size={18} />
              <span>Panel SaaS</span>
            </button>
          )}
        </div>
        
        {/* Subscription Grace Banner */}
        {subscription?.status === 'grace' && (
          <div className="animate-fade-in" style={{ 
            background: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)', 
            borderRadius: 'var(--radius-md)', 
            padding: '1rem 1.5rem', 
            marginBottom: '1.5rem', 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            color: 'black',
            boxShadow: '0 4px 15px rgba(245,158,11,0.2)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <ShieldAlert size={20} />
              <div>
                <p style={{ fontWeight: 800, margin: 0, fontSize: '0.875rem' }}>SU PLAN HA VENCIDO</p>
                <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 600 }}>Cuentas con una prórroga de {5 + daysRemaining} días para regularizar el pago.</p>
              </div>
            </div>
            <button onClick={() => setShowPaymentModal(true)} className="btn" style={{ background: 'black', color: 'white', padding: '0.4rem 1rem', fontSize: '0.75rem', fontWeight: 700 }}>VER OPCIONES DE PAGO</button>
          </div>
        )}

        {/* Global Suspension Overlay */}
        {subscription?.status === 'suspended' && (
          <div style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            zIndex: 1000,
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            textAlign: 'center',
            color: 'white'
          }}>
            <div style={{ 
              width: '80px', 
              height: '80px', 
              background: 'rgba(239, 68, 68, 0.2)', 
              borderRadius: '50%', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              marginBottom: '1.5rem',
              border: '2px solid #ef4444'
            }}>
              <Lock size={40} color="#ef4444" />
            </div>
            <h2 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '1rem' }}>CUENTA DESACTIVADA</h2>
            <p style={{ fontSize: '1.125rem', color: 'rgba(255,255,255,0.7)', maxWidth: '450px', marginBottom: '2rem' }}>
              El acceso a tu plataforma ha sido suspendido por falta de pago. Para reactivar tu servicio, por favor completa tu pago mensual.
            </p>
            <button onClick={() => setShowPaymentModal(true)} className="btn btn-primary" style={{ padding: '1rem 3rem', fontSize: '1.125rem', fontWeight: 800 }}>PAGAR AHORA</button>
          </div>
        )}

        {activeTab === 'queue' && (
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ 
            display: 'flex', 
            gap: '0.6rem', 
            overflowX: 'auto', 
            paddingBottom: '0.5rem', 
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            width: '100%',
            maxWidth: '100%',
            whiteSpace: 'nowrap',
            flexShrink: 0
          }}>
            {[0, 1, 2, 3, 4, 5, 6].map((offset) => {
              const date = new Date();
              date.setDate(date.getDate() + offset);
              const y = date.getFullYear(); const m = String(date.getMonth() + 1).padStart(2, '0'); const dStr = String(date.getDate()).padStart(2, '0');
              const dateStr = `${y}-${m}-${dStr}`;
              const isToday = offset === 0;
              const isSelected = selectedDate === dateStr;
              
              return (
                <button
                  key={dateStr}
                  onClick={() => setSelectedDate(dateStr)}
                  style={{
                    minWidth: '80px',
                    padding: '0.75rem 0.5rem',
                    borderRadius: 'var(--radius-md)',
                    background: isSelected ? 'var(--primary)' : 'var(--surface)',
                    color: isSelected ? 'black' : 'var(--text)',
                    border: isSelected ? 'none' : '1px solid var(--border)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.25rem',
                    transition: 'all 0.2s'
                  }}
                >
                  <span style={{ fontSize: '0.65rem', fontWeight: 800, opacity: 0.7, textTransform: 'uppercase' }}>
                    {isToday ? 'Hoy' : date.toLocaleDateString('es-ES', { weekday: 'short' })}
                  </span>
                  <span style={{ fontSize: '1.125rem', fontWeight: 800 }}>
                    {date.getDate()}
                  </span>
                </button>
              );
            })}
            <div style={{ 
              minWidth: '60px', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              background: 'var(--surface)', 
              borderRadius: 'var(--radius-md)', 
              border: '1px dashed var(--border)',
              cursor: 'pointer'
            }}>
              <Calendar size={20} />
            </div>
          </div>
          <div style={{ padding: '0 0.5rem', marginTop: '0.4rem', marginBottom: '0.5rem' }}>
            <p style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {selectedDate === getTodayStr() ? '📅 HOY' : `📅 ${new Date(selectedDate + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}`}
            </p>
          </div>
        </div>
      )}

        {activeTab === 'queue' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Role Banner for Independent Staff / Receptionist */}
            {(isReceptionist || (isStaffPro && currentStaffMember)) && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  padding: '0.65rem 0.9rem',
                  borderRadius: 'var(--radius-md)',
                  background: isReceptionist ? 'rgba(139,92,246,0.12)' : 'rgba(245,158,11,0.1)',
                  border: isReceptionist ? '1px solid rgba(139,92,246,0.4)' : '1px solid rgba(245,158,11,0.35)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <User size={16} color={isReceptionist ? '#c4b5fd' : 'var(--primary)'} />
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text)' }}>
                    {isReceptionist
                      ? 'Modo Recepción • Gestiona los turnos de todo el equipo'
                      : `Tu cola personal • ${currentStaffMember?.name} (${currentStaffMember?.role})`}
                  </span>
                </div>
                {isStaffPro && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      color: 'var(--primary)',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.3rem 0.65rem',
                      cursor: 'pointer'
                    }}
                  >
                    Editar mi perfil
                  </button>
                )}
              </div>
            )}

            {/* 1-Tap Professional Switcher Bar (Owner/Admin & Secretary/Receptionist — excludes private chair-rental pros & never mixes clients) */}
            {!isStaffPro && visibleServiceStaff.length > 1 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  overflowX: 'auto',
                  paddingBottom: '0.25rem',
                  scrollbarWidth: 'none'
                }}
              >
                {visibleServiceStaff.map((pro) => {
                  const proActiveCount = appointments.filter(
                    (a: Appointment) =>
                      a.date === selectedDate &&
                      a.status !== 'finished' &&
                      matchesActiveStaffFilter(a.staffId, pro.id)
                  ).length;
                  const isActivePro = selectedStaffFilter === pro.id;
                  return (
                    <button
                      key={pro.id}
                      type="button"
                      onClick={() => {
                        setSelectedStaffFilter(pro.id);
                        setNewClient((prev) => ({ ...prev, staffId: pro.id }));
                        setScheduleData((prev) => ({ ...prev, staffId: pro.id }));
                      }}
                      style={{
                        padding: '0.38rem 0.8rem 0.38rem 0.45rem',
                        borderRadius: '999px',
                        border: isActivePro ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                        background: isActivePro ? 'rgba(245,158,11,0.16)' : 'var(--surface)',
                        color: isActivePro ? 'var(--primary)' : 'var(--text)',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        flexShrink: 0
                      }}
                    >
                      {pro.imageUrl ? (
                        <img src={pro.imageUrl} alt={pro.name} style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'var(--primary)', color: '#000', fontSize: '0.68rem', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                          {pro.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span>{pro.name}</span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 900,
                          padding: '0.1rem 0.45rem',
                          borderRadius: '999px',
                          background: proActiveCount > 0 ? 'rgba(245,158,11,0.2)' : 'rgba(16,185,129,0.16)',
                          color: proActiveCount > 0 ? 'var(--primary)' : '#34d399'
                        }}
                      >
                        {proActiveCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button 
                  className="btn btn-outline" 
                  onClick={() => handleOpenScheduleModal(selectedDate)}
                  style={{ padding: '0.5rem 1.1rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.45rem', borderColor: 'var(--primary)', color: 'var(--primary)', background: 'rgba(245,158,11,0.08)', fontWeight: 800 }}
                  title="Agendar cita para hoy o cualquier fecha futura en el calendario"
                >
                  <Calendar size={16} /> Agendar en Calendario
                </button>
                <button 
                  className="btn btn-primary" 
                  onClick={() => {
                    const now = new Date();
                    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                    setNewClient(prev => ({ 
                      ...prev, 
                      time: hhmm,
                      service: prev.service || (dbServices.length > 0 ? dbServices[0].name : '')
                    }));
                    setShowAddForm(!showAddForm);
                  }}
                  style={{ padding: '0.5rem 1.25rem', fontSize: '0.875rem', fontWeight: 800 }}
                >
                  <Plus size={16} />{showAddForm ? 'Cancelar' : 'Turno en Vivo (Walk-in)'}
                </button>
              </div>
            </div>

            {showAddForm && (
              <form onSubmit={addWalkIn} className="card animate-fade-in" style={{ background: 'var(--surface-hover)', border: '1px dashed var(--primary)', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: 2, minWidth: '180px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>NOMBRE DEL CLIENTE</label>
                    <input 
                      type="text" 
                      placeholder="Ej: Pedro Picapiedra"
                      value={newClient.name}
                      onChange={(e) => setNewClient({...newClient, name: e.target.value})}
                      style={{ width: '100%', padding: '0.6rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                      autoFocus
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: '150px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>SERVICIO</label>
                    <select 
                      value={newClient.service}
                      onChange={(e) => setNewClient({...newClient, service: e.target.value})}
                      style={{ width: '100%', padding: '0.6rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                    >
                      {dbServices.length > 0 ? (
                        dbServices.map(s => <option key={s.id} value={s.name}>{s.name}</option>)
                      ) : (
                        <>
                          <option>Corte Clásico</option>
                          <option>Barba Completa</option>
                          <option>Corte + Barba</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div style={{ flex: 1, minWidth: '155px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>HORA</label>
                    <TimeInputPicker
                      value={newClient.time}
                      onChange={(val) => setNewClient({ ...newClient, time: val })}
                      format={timeFormat}
                      compact
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: '140px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>PROFESIONAL</label>
                    <select 
                      value={newClient.staffId || (selectedStaffFilter !== 'all' ? selectedStaffFilter : titularVisibleId || '')}
                      disabled={isStaffPro}
                      onChange={(e) => setNewClient({...newClient, staffId: e.target.value})}
                      style={{ width: '100%', padding: '0.6rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                    >
                      {visibleServiceStaff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ padding: '0.6rem 1.5rem', fontWeight: 800 }}>Añadir</button>
                </div>

                <div style={{ width: '100%', marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px dashed var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>📍 Registro rápido para clientes presentes en el local ({selectedDate === getTodayStr() ? 'Hoy' : selectedDate}).</span>
                  <button 
                    type="button" 
                    onClick={() => {
                      setShowAddForm(false);
                      handleOpenScheduleModal(selectedDate);
                    }}
                    style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Calendar size={13} /> ¿Agendar para otra fecha futura? Hazlo en el Calendario
                  </button>
                </div>
              </form>
            )}
            

            
            {isPaused && (
              <div className="animate-fade-in" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid #ef4444', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div className="pulse-danger" style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#ef4444' }} />
                <p style={{ margin: 0, color: '#ef4444', fontWeight: 800, fontSize: '0.875rem' }}>PROFESIONAL EN PAUSA</p>
              </div>
            )}

            {(() => {
              const filteredApts = appointments.filter((a: Appointment) => {
                const matchesDate = a.date === selectedDate && a.status !== 'finished';
                const matchesStaff = matchesActiveStaffFilter(a.staffId);
                return matchesDate && matchesStaff;
              });

              if (filteredApts.length === 0) {
                return (
                  <div className="card" style={{ textAlign: 'center', padding: '3rem', opacity: 0.5, border: '2px dashed var(--border)' }}>
                    <Calendar size={48} style={{ marginBottom: '1rem' }} />
                    <p>No hay turnos {selectedDate === getTodayStr() ? 'activos' : 'para este día'} {selectedStaffFilter !== 'all' ? 'para este profesional' : ''}.</p>
                  </div>
                );
              }

              const renderAppointmentCard = (apt: Appointment, laneIdx: number, laneApts: Appointment[]) => {
                const isToday = selectedDate === getTodayStr();
                const isCancelled = apt.status === 'cancelled';

                return (
                  <div key={apt.id} className="card" style={{
                    border: isCancelled ? '2px solid #ef4444' : apt.status === 'attending' ? '2px solid var(--primary)' : '1px solid var(--border)',
                    background: isCancelled ? 'rgba(239,68,68,0.05)' : apt.status === 'attending' ? 'rgba(245,158,11,0.03)' : 'var(--surface)',
                    position: 'relative',
                    padding: isMobile ? '0.65rem' : '1rem',
                    opacity: (isToday && apt.date !== getTodayStr()) ? 0.7 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: isMobile ? '0.5rem' : '0.75rem'
                  }}>
                    {apt.date !== selectedDate && (
                      <div style={{ position: 'absolute', top: '-8px', right: '15px', background: 'var(--accent)', color: 'white', fontSize: '0.6rem', padding: '0.15rem 0.5rem', borderRadius: 'var(--radius-full)', fontWeight: 900, boxShadow: '0 2px 8px rgba(0,0,0,0.2)', zIndex: 10 }}>
                        📌 PROGRAMADA: {(() => {
                          const [y, m, d] = apt.date.split('-').map(Number);
                          return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
                        })()}
                      </div>
                    )}

                    {/* First Row: Number + Client Info */}
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                      <div style={{
                        width: isMobile ? '32px' : '40px',
                        height: isMobile ? '32px' : '40px',
                        borderRadius: '50%',
                        background: apt.status === 'attending' ? 'var(--primary)' : 'var(--surface-hover)',
                        color: apt.status === 'attending' ? 'black' : 'var(--text)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 800,
                        flexShrink: 0,
                        fontSize: isMobile ? '0.85rem' : '1rem'
                      }}>
                        {laneIdx + 1}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <h4 style={{ fontSize: isMobile ? '0.9rem' : '1rem', fontWeight: 800, color: isCancelled ? '#ef4444' : 'inherit', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {apt.clientName}
                          </h4>
                          {isCancelled && <span style={{ fontSize: '0.55rem', background: '#ef4444', color: 'white', padding: '0.05rem 0.3rem', borderRadius: '4px', fontWeight: 900 }}>CANCELADO</span>}
                          {apt.status === 'attending' && <span style={{ fontSize: '0.55rem', background: 'var(--primary)', color: 'black', padding: '0.05rem 0.3rem', borderRadius: '4px', fontWeight: 900 }}>ATENDIENDO</span>}
                          {!isCancelled && apt.status === 'waiting' && apt.customFormResponses?._time_mode === 'flexible' && (
                            <span style={{ fontSize: '0.55rem', background: 'rgba(16,185,129,0.16)', color: '#34d399', border: '1px solid rgba(16,185,129,0.35)', padding: '0.06rem 0.35rem', borderRadius: '999px', fontWeight: 900 }}>
                              ⚡ ADELANTO
                            </span>
                          )}
                        </div>
                        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                          <span>{apt.service} {apt.staffId && `• ${staff.find(s => s.id === apt.staffId)?.name || '...'}`} •</span>
                          <button
                            type="button"
                            title="Toca para cambiar la hora o editar cita"
                            onClick={() => {
                              setEditingApt(apt);
                              setShowEditModal(true);
                            }}
                            style={{
                              background: 'rgba(245,158,11,0.12)',
                              border: '1px solid rgba(245,158,11,0.32)',
                              color: 'var(--primary)',
                              fontWeight: 800,
                              fontSize: '0.7rem',
                              padding: '0.06rem 0.38rem',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                            }}
                          >
                            {formatTimeDisplay(apt.time, timeFormat)}
                            <Edit size={10} />
                          </button>
                          {apt.status === 'attending' && apt.date === getTodayStr() && (
                            <span style={{ marginLeft: '0.2rem', color: 'var(--success)', fontWeight: 900 }}>{formatTime(getAptRemainingSeconds(apt))}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Second Row: Compact Action Buttons */}
                    <div style={{
                      display: 'flex',
                      gap: '0.4rem',
                      alignItems: 'center',
                      justifyContent: 'flex-start',
                      width: '100%',
                      paddingTop: isMobile ? '0.2rem' : '0'
                    }}>
                      {isCancelled ? (
                        <button className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.65rem', borderColor: '#ef4444', color: '#ef4444', height: '32px', flex: 1 }} onClick={() => removeApt(apt.id)}>
                          <Trash2 size={12} /> Quitar Alerta
                        </button>
                      ) : (
                        <div style={{ display: 'flex', gap: '0.3rem', flex: 1 }}>
                          <button
                            className={`btn ${apt.arrived ? 'btn-success' : 'btn-outline'}`}
                            style={{
                              fontSize: '0.65rem',
                              height: '32px',
                              padding: '0 0.6rem',
                              flex: 1,
                              background: apt.arrived ? 'rgba(34,197,94,0.1)' : 'transparent',
                              borderColor: apt.arrived ? '#22c55e' : 'var(--border)',
                              color: apt.arrived ? '#22c55e' : 'var(--text)'
                            }}
                            onClick={async () => {
                              const newStatus = apt.arrived ? 'waiting' : 'arrived';
                              await supabase.from('appointments').update({ status: newStatus }).eq('id', apt.id);
                            }}
                          >
                            {apt.arrived ? 'LLEGÓ' : 'LLEGADA'}
                          </button>

                          {apt.status === 'waiting' ? (
                            <button className="btn btn-primary" style={{ fontSize: '0.65rem', height: '32px', padding: '0 1rem', flex: 1, fontWeight: 900 }} onClick={async () => {
                              const nowIso = new Date().toISOString();
                              const targetStaffId = apt.staffId || null;
                              setAppointments((prev: Appointment[]) => prev.map(a => {
                                if (a.id === apt.id) return { ...a, status: 'attending', arrived: true, startedAt: nowIso };
                                // Only switch other attending appointment for the SAME professional
                                if (a.status === 'attending' && (a.staffId || null) === targetStaffId) {
                                  return { ...a, status: 'waiting' };
                                }
                                return a;
                              }));
                              if (targetStaffId) {
                                await supabase
                                  .from('appointments')
                                  .update({ status: 'waiting' })
                                  .eq('status', 'attending')
                                  .eq('tenant_id', tenantId)
                                  .eq('staff_id', targetStaffId);
                              } else {
                                await supabase
                                  .from('appointments')
                                  .update({ status: 'waiting' })
                                  .eq('status', 'attending')
                                  .eq('tenant_id', tenantId)
                                  .is('staff_id', null);
                              }
                              await supabase.from('appointments').update({ status: 'attending', started_at: nowIso }).eq('id', apt.id);
                            }}>
                              <Play size={12} fill="currentColor" style={{ marginRight: '4px' }} /> ATENDER
                            </button>
                          ) : (
                            <button className="btn btn-success" style={{ fontSize: '0.65rem', height: '32px', padding: '0 1rem', flex: 1, fontWeight: 900 }} onClick={() => openCompleteModal(apt)}>
                              <CheckCircle2 size={12} style={{ marginRight: '4px' }} /> LISTO
                            </button>
                          )}
                        </div>
                      )}

                      {/* Secondary Mini Actions */}
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'nowrap' }}>
                        {apt.status === 'waiting' && (() => {
                          const activeLane = laneApts.filter((a: Appointment) => a.status !== 'finished' && a.status !== 'cancelled');
                          const myIdx = activeLane.findIndex((a: Appointment) => a.id === apt.id);
                          const canMoveUp = myIdx > 0 && activeLane[myIdx - 1]?.status !== 'attending';
                          const canMoveDown = myIdx >= 0 && myIdx < activeLane.length - 1 && activeLane[myIdx + 1]?.status !== 'attending';
                          return (
                            <>
                              {canMoveUp && (
                                <button
                                  type="button"
                                  title="Subir / Adelantar un puesto"
                                  className="btn btn-outline"
                                  onClick={() => reorderAppointment(apt.id, 'up', activeLane)}
                                  style={{ color: 'var(--primary)', borderColor: 'var(--primary)', padding: '0', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 }}
                                >
                                  ↑
                                </button>
                              )}
                              {canMoveDown && (
                                <button
                                  type="button"
                                  title="Bajar / Atrasar un puesto"
                                  className="btn btn-outline"
                                  onClick={() => reorderAppointment(apt.id, 'down', activeLane)}
                                  style={{ color: '#a5b4fc', borderColor: 'rgba(129,140,248,0.55)', background: 'rgba(99,102,241,0.08)', padding: '0', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 }}
                                >
                                  ↓
                                </button>
                              )}
                            </>
                          );
                        })()}
                        {!isCancelled && (
                          <button
                            type="button"
                            title="Editar hora, fecha o detalles"
                            className="btn btn-outline"
                            onClick={() => {
                              setEditingApt(apt);
                              setShowEditModal(true);
                            }}
                            style={{
                              color: 'var(--text)',
                              borderColor: 'var(--border)',
                              background: 'rgba(255,255,255,0.04)',
                              padding: '0',
                              width: '32px',
                              height: '32px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Edit size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Avisar turno por WhatsApp"
                          className="btn btn-outline"
                          onClick={() => sendWhatsAppAlert(apt)}
                          style={{
                            color: '#25D366',
                            borderColor: 'rgba(37,211,102,0.3)',
                            background: 'rgba(37,211,102,0.06)',
                            padding: '0',
                            width: '32px',
                            height: '32px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'all 0.2s'
                          }}
                        >
                          <MessageCircle size={15} />
                        </button>
                        {apt.sessionId && (
                          <button
                            title="Chatear con este cliente"
                            className="btn btn-outline"
                            onClick={() => {
                              setMiniChatSelected(apt.sessionId!);
                            }}
                            style={{
                              color: miniChatSelected === apt.sessionId ? 'var(--primary)' : 'var(--text-muted)',
                              borderColor: miniChatSelected === apt.sessionId ? 'var(--primary)' : 'var(--border)',
                              background: miniChatSelected === apt.sessionId ? 'rgba(245,158,11,0.1)' : 'transparent',
                              padding: '0', width: '32px', height: '32px',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              transition: 'all 0.2s'
                            }}
                          >
                            <MessageCircle size={15} />
                          </button>
                        )}
                      <button
                        className="btn btn-outline"
                        onClick={() => removeApt(apt.id)}
                        style={{ color: 'var(--accent)', borderColor: 'var(--accent)', padding: '0', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <X size={16} />
                      </button>
                      </div>
                    </div>

                    {(() => {
                      const visibleEntries = apt.customFormResponses
                        ? Object.entries(apt.customFormResponses).filter(([k]) => !k.startsWith('_'))
                        : [];
                      const fieldLabels = (apt.customFormResponses?._field_labels || {}) as Record<string, string>;
                      const uploadedFiles = extractFilesFromFormResponses(apt.customFormResponses);
                      const sharedLocations = extractLocationsFromFormResponses(apt.customFormResponses);
                      if (visibleEntries.length === 0 && uploadedFiles.length === 0 && sharedLocations.length === 0) return null;
                      return (
                        <div style={{ marginTop: '0.15rem', padding: '0.55rem 0.65rem', background: 'rgba(245,158,11,0.06)', borderRadius: 'var(--radius-sm)', borderLeft: '3px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          {visibleEntries.map(([key, val]) => (
                            <div key={key} style={{ fontSize: '0.73rem', color: 'var(--text)', lineHeight: 1.35, whiteSpace: 'pre-wrap' }}>
                              <strong style={{ color: 'var(--primary)' }}>{fieldLabels[key] || 'Detalle'}:</strong> {String(val || '')}
                            </div>
                          ))}
                          {sharedLocations.map((loc, lIdx) => {
                            const wazeUrl = buildWazeNavigationUrl(loc.lat, loc.lng);
                            const gmapsUrl = buildGoogleMapsDirectionsUrl(loc.lat, loc.lng);
                            const waDriverUrl = `https://wa.me/?text=${encodeURIComponent(
                              `📍 Entrega para ${apt.clientName}:\n${loc.reference ? `Referencia: ${loc.reference}\n` : ''}Google Maps: ${gmapsUrl}\nWaze: ${wazeUrl}`
                            )}`;
                            return (
                              <div key={lIdx} style={{ padding: '0.45rem 0.55rem', borderRadius: '8px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.35)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#34d399' }}>
                                  📍 {loc.label || 'Ubicación de entrega'}
                                </div>
                                {loc.reference && (
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text)' }}>{loc.reference}</div>
                                )}
                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                  <a href={wazeUrl} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: '82px', textAlign: 'center', padding: '0.28rem 0.45rem', borderRadius: '6px', background: '#33ccff', color: '#09090b', fontSize: '0.67rem', fontWeight: 900, textDecoration: 'none' }}>
                                    🚗 Waze
                                  </a>
                                  <a href={gmapsUrl} target="_blank" rel="noopener noreferrer" style={{ flex: 1, minWidth: '95px', textAlign: 'center', padding: '0.28rem 0.45rem', borderRadius: '6px', background: '#10b981', color: '#09090b', fontSize: '0.67rem', fontWeight: 900, textDecoration: 'none' }}>
                                    🗺️ Google Maps
                                  </a>
                                  <a href={waDriverUrl} target="_blank" rel="noopener noreferrer" style={{ padding: '0.28rem 0.5rem', borderRadius: '6px', background: 'rgba(255,255,255,0.1)', color: 'var(--text)', fontSize: '0.65rem', fontWeight: 800, textDecoration: 'none' }}>
                                    📲 Mensajero
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                          {uploadedFiles.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginTop: '0.15rem' }}>
                              {uploadedFiles.map((f, fIdx) => {
                                const expired = isAttachmentExpired(f);
                                const badge = getFileBadgeInfo(f.name);
                                return (
                                  <div key={f.path || fIdx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', padding: '0.35rem 0.5rem', borderRadius: '7px', background: 'var(--background)', border: '1px solid var(--border)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0, flex: 1 }}>
                                      <span style={{ fontSize: '0.58rem', fontWeight: 900, padding: '0.12rem 0.35rem', borderRadius: '4px', background: badge.bg, color: badge.color, flexShrink: 0 }}>{badge.label}</span>
                                      <div style={{ minWidth: 0, flex: 1 }}>
                                        <div style={{ fontSize: '0.72rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                                        <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                                          {f.size > 0 ? `${formatFileSize(f.size)} • ` : ''}{expired ? 'Expirado (24h)' : formatRemainingTime(f.expiresAt)}
                                        </div>
                                      </div>
                                    </div>
                                    {!expired ? (
                                      <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ padding: '0.22rem 0.5rem', borderRadius: '6px', background: 'var(--primary)', color: '#09090b', fontSize: '0.66rem', fontWeight: 800, textDecoration: 'none', flexShrink: 0 }}>
                                        Abrir
                                      </a>
                                    ) : (
                                      <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 700 }}>Expirado</span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              };

              const servicePros = staff.filter((s) => s.accessRole !== 'receptionist');

              if (selectedStaffFilter === 'all' && servicePros.length > 1) {
                const unassignedApts = filteredApts.filter((a) => !a.staffId);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                    {servicePros.map((pro) => {
                      const proApts = filteredApts.filter((a) => a.staffId === pro.id);
                      const attendingPro = proApts.some((a) => a.status === 'attending');
                      const isProActive = pro.isActive !== false;
                      const canToggleThisPro = isOwnerOrAdmin || isReceptionist || (currentStaffMember?.id === pro.id);
                      return (
                        <div
                          key={pro.id}
                          style={{
                            borderRadius: '18px',
                            border: !isProActive
                              ? '1px dashed rgba(239,68,68,0.38)'
                              : attendingPro
                              ? '1px solid rgba(245,158,11,0.45)'
                              : proApts.length === 0
                              ? '1px solid rgba(16,185,129,0.35)'
                              : '1px solid var(--border)',
                            background: !isProActive ? 'rgba(239,68,68,0.03)' : 'rgba(255,255,255,0.015)',
                            opacity: !isProActive ? 0.78 : 1,
                            padding: isMobile ? '0.75rem' : '1rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                              {pro.imageUrl ? (
                                <img src={pro.imageUrl} alt={pro.name} style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover', border: `1.5px solid ${isProActive ? 'var(--primary)' : '#71717a'}`, flexShrink: 0 }} />
                              ) : (
                                <span style={{ width: '34px', height: '34px', borderRadius: '50%', background: isProActive ? 'var(--primary)' : '#52525b', color: '#000', fontWeight: 900, fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                  {pro.name.charAt(0).toUpperCase()}
                                </span>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.92rem', fontWeight: 900, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {pro.name}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                  {pro.role || 'Profesional'}
                                </div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '0.2rem 0.6rem',
                                  borderRadius: '999px',
                                  background: !isProActive
                                    ? 'rgba(239,68,68,0.14)'
                                    : attendingPro
                                    ? 'rgba(245,158,11,0.16)'
                                    : proApts.length === 0
                                    ? 'rgba(16,185,129,0.16)'
                                    : 'rgba(245,158,11,0.14)',
                                  color: !isProActive
                                    ? '#f87171'
                                    : attendingPro
                                    ? 'var(--primary)'
                                    : proApts.length === 0
                                    ? '#34d399'
                                    : 'var(--primary)',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {!isProActive
                                  ? '⛔ No disponible'
                                  : attendingPro
                                  ? `● Atendiendo (${proApts.length})`
                                  : proApts.length === 0
                                  ? '● Libre ahora'
                                  : `${proApts.length} en fila`}
                              </span>
                              {canToggleThisPro && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStaffActive(pro.id, !isProActive)}
                                  style={{
                                    fontSize: '0.66rem',
                                    fontWeight: 800,
                                    padding: '0.2rem 0.55rem',
                                    borderRadius: '999px',
                                    border: `1px solid ${isProActive ? 'rgba(255,255,255,0.16)' : 'rgba(16,185,129,0.45)'}`,
                                    background: isProActive ? 'rgba(255,255,255,0.05)' : 'rgba(16,185,129,0.14)',
                                    color: isProActive ? 'var(--text-muted)' : '#34d399',
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={isProActive ? 'Marcar como no disponible' : 'Marcar como activo y disponible'}
                                >
                                  {isProActive ? 'Desactivar' : 'Activar'}
                                </button>
                              )}
                            </div>
                          </div>

                          {proApts.length === 0 ? (
                            <p style={{ margin: 0, fontSize: '0.76rem', color: !isProActive ? '#f87171' : '#34d399', padding: '0.2rem 0.2rem', fontWeight: 600 }}>
                              {!isProActive
                                ? 'Marcado como no disponible — no recibirá nuevas reservas hasta reactivarse.'
                                : 'Libre y disponible en este momento.'}
                            </p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                              {proApts.map((apt, idx) => renderAppointmentCard(apt, idx, proApts))}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {unassignedApts.length > 0 && (
                      <div style={{ borderRadius: '18px', border: '1px dashed var(--border)', padding: isMobile ? '0.75rem' : '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)' }}>
                          Sin profesional asignado / Primer disponible ({unassignedApts.length})
                        </div>
                        {unassignedApts.map((apt, idx) => renderAppointmentCard(apt, idx, unassignedApts))}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {filteredApts.map((apt, idx) => renderAppointmentCard(apt, idx, filteredApts))}
                </div>
              );
            })()}

            {(() => {
              const todayStr = getTodayStr();
              const pendingAppointments = appointments.filter(a => a.status === 'pending' && matchesActiveStaffFilter(a.staffId));
              const missedAppointments = appointments.filter(a => a.date < todayStr && a.status === 'waiting' && matchesActiveStaffFilter(a.staffId));
              const futureAppointments = appointments.filter(a => a.date > todayStr && a.status === 'waiting' && matchesActiveStaffFilter(a.staffId));
              
              return (
                <div style={{ marginTop: '3rem', padding: '1rem', borderTop: '2px dashed var(--border)' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: 900, marginBottom: '1.5rem', opacity: 0.7, textTransform: 'uppercase' }}>Citas Programadas y Pendientes</h3>
                  
                  {pendingAppointments.length > 0 && (
                    <div className="card animate-fade-in" style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid var(--success)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--success)', fontWeight: 800, fontSize: '0.9rem' }}>
                        <Clock size={20} />
                        <span>Tienes {pendingAppointments.length} cita(s) pendiente(s) por confirmar</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                        {pendingAppointments.map(pend => (
                          <div key={pend.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16,185,129,0.2)' }}>
                            <div>
                              <span style={{ fontWeight: 800, fontSize: '0.85rem' }}>{pend.clientName}</span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>{pend.date} {formatTimeDisplay(pend.time, timeFormat)} - {pend.service}</span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <button 
                                className="btn" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: '#ef4444', border: '1px solid #ef4444', background: 'transparent' }}
                                onClick={async () => {
                                   await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', pend.id);
                                }}
                              >
                                <X size={14} /> Rechazar
                              </button>
                              <button 
                                className="btn btn-success" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                onClick={async () => {
                                   await supabase.from('appointments').update({ status: 'waiting' }).eq('id', pend.id);
                                }}
                              >
                                <Check size={14} /> Aprobar
                              </button>
                              <button
                                className="btn btn-outline"
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: 'var(--primary)', borderColor: 'var(--primary)' }}
                                onClick={() => {
                                  setTargetAgendaDate(pend.date);
                                  setActiveTab('agenda');
                                }}
                                title="Ver en Agenda"
                              >
                                <Calendar size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {missedAppointments.length > 0 && selectedDate === getTodayStr() && (
                    <div className="card animate-fade-in" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid var(--primary)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--primary)', fontWeight: 800, fontSize: '0.9rem' }}>
                          <AlertCircle size={20} />
                          <span>Tienes {missedAppointments.length} cita(s) perdida(s) de días anteriores</span>
                        </div>
                        <button 
                          className="btn btn-outline" 
                          style={{ padding: '0.3rem 0.65rem', fontSize: '0.7rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                          onClick={async () => {
                            if (confirm(`¿Descartar todas las ${missedAppointments.length} citas perdidas de días anteriores?`)) {
                              const ids = missedAppointments.map(m => m.id);
                              await supabase.from('appointments').update({ status: 'cancelled' }).in('id', ids);
                              setAppointments(prev => prev.map(a => ids.includes(a.id) ? { ...a, status: 'cancelled' } : a));
                            }
                          }}
                        >
                          <Trash2 size={13} /> Descartar Todas
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                        {missedAppointments.map(miss => (
                          <div key={miss.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div>
                              <span style={{ fontWeight: 800, fontSize: '0.85rem' }}>{miss.clientName}</span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>{miss.date} - {miss.service}</span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              <button 
                                className="btn btn-outline" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                onClick={() => setActiveTab('messages')}
                              >
                                <MessageCircle size={14} /> Mensaje
                              </button>
                              <button 
                                className="btn btn-primary" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: 'black', fontWeight: 800 }}
                                onClick={async () => {
                                   // Re-schedule for today with priority
                                   const today = getTodayStr();
                                   const [year, month, day] = today.split('-').map(Number);
                                   const aptDate = new Date(year, month - 1, day);
                                   // Set to just a few minutes before now to give it top priority so it sorts top in 'date_time' order
                                   aptDate.setHours(new Date().getHours(), new Date().getMinutes() - 10, 0, 0);
                                   await supabase.from('appointments').update({ date_time: aptDate.toISOString(), status: 'waiting' }).eq('id', miss.id);
                                   setAppointments(prev => prev.map(a => a.id === miss.id ? { ...a, date: today, status: 'waiting' } : a));
                                   alert("Cita reagendada para hoy con prioridad.");
                                }}
                              >
                                Dar Prioridad Hoy
                              </button>
                              <button 
                                className="btn btn-outline" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: 'var(--accent)', borderColor: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                onClick={async () => {
                                  if (confirm(`¿Marcar la cita de ${miss.clientName} como no asistió / cancelada?`)) {
                                    await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', miss.id);
                                    setAppointments(prev => prev.map(a => a.id === miss.id ? { ...a, status: 'cancelled' } : a));
                                  }
                                }}
                                title="Marcar como cancelada"
                              >
                                <X size={14} /> Cancelar
                              </button>
                              <button 
                                className="btn btn-outline" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: '#ef4444', borderColor: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                onClick={async () => {
                                  if (confirm(`¿Eliminar permanentemente la cita de ${miss.clientName}?`)) {
                                    await removeApt(miss.id);
                                  }
                                }}
                                title="Borrar cita permanentemente"
                              >
                                <Trash2 size={14} /> Borrar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {futureAppointments.length > 0 && (
                    <div className="card animate-fade-in" style={{ background: 'rgba(245,158,11,0.05)', border: '1px solid var(--primary)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--primary)', fontWeight: 800, fontSize: '0.9rem' }}>
                        <Calendar size={20} />
                        <span>Tienes {futureAppointments.length} cita(s) programada(s) para los próximos días</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                        {futureAppointments.map(fut => (
                          <div key={fut.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(245,158,11,0.2)' }}>
                            <div>
                              <span style={{ fontWeight: 800, fontSize: '0.85rem' }}>{fut.clientName}</span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>
                                {new Date(`${fut.date}T00:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} {formatTimeDisplay(fut.time, timeFormat)} - {fut.service}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <button 
                                className="btn btn-outline" 
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: 'var(--accent)', border: '1px solid var(--accent)', background: 'transparent' }}
                                onClick={() => {
                                  if (confirm(`¿Seguro que quieres cancelar la cita de ${fut.clientName}?`)) {
                                    removeApt(fut.id);
                                  }
                                }}
                              >
                                <X size={14} /> Cancelar
                              </button>
                              <button
                                className="btn btn-outline"
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.7rem', color: 'var(--primary)', borderColor: 'var(--primary)' }}
                                onClick={() => {
                                  setTargetAgendaDate(fut.date);
                                  setActiveTab('agenda');
                                }}
                                title="Ver en Agenda"
                              >
                                <Calendar size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : activeTab === 'agenda' ? (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {!isStaffPro && visibleServiceStaff.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', overflowX: 'auto', paddingBottom: '0.25rem', scrollbarWidth: 'none' }}>
                {visibleServiceStaff.map((pro) => {
                  const isActivePro = selectedStaffFilter === pro.id;
                  const proCalCount = appointments.filter(
                    (a) => a.status !== 'cancelled' && a.status !== 'finished' && a.date >= getTodayStr() && matchesActiveStaffFilter(a.staffId, pro.id)
                  ).length;
                  return (
                    <button
                      key={pro.id}
                      type="button"
                      onClick={() => {
                        setSelectedStaffFilter(pro.id);
                        setScheduleData((prev) => ({ ...prev, staffId: pro.id }));
                      }}
                      style={{
                        padding: '0.42rem 0.85rem 0.42rem 0.5rem',
                        borderRadius: '999px',
                        border: isActivePro ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                        background: isActivePro ? 'rgba(245,158,11,0.16)' : 'var(--surface)',
                        color: isActivePro ? 'var(--primary)' : 'var(--text)',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        flexShrink: 0,
                      }}
                    >
                      {pro.imageUrl ? (
                        <img src={pro.imageUrl} alt={pro.name} style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'var(--primary)', color: '#000', fontSize: '0.68rem', fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                          {pro.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span>Agenda de {pro.name}</span>
                      <span style={{ fontSize: '0.68rem', fontWeight: 900, padding: '0.08rem 0.42rem', borderRadius: '999px', background: 'rgba(245,158,11,0.18)', color: 'var(--primary)' }}>
                        {proCalCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {isStaffPro && currentStaffMember && (
              <div style={{ padding: '0.65rem 0.9rem', borderRadius: '12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.8rem', fontWeight: 800, color: 'var(--primary)' }}>
                📅 Tu Agenda Personal • {currentStaffMember.name}
                {currentStaffMember.compensationType === 'chair_rental' ? ' (🔒 Alquiler de Asiento — Privada)' : ''}
              </div>
            )}
            <AgendaCalendarView 
              appointments={appointments.filter((a) => matchesActiveStaffFilter(a.staffId))} 
              staff={visibleServiceStaff} 
              allStaff={serviceStaff}
              activeStaffId={
                isStaffPro
                  ? (currentStaffMember?.id || null)
                  : (selectedStaffFilter && selectedStaffFilter !== 'all' ? selectedStaffFilter : null)
              }
              onRemove={removeApt} 
              onWhatsAppAlert={sendWhatsAppAlert}
              initialTargetDate={targetAgendaDate}
              onScheduleNew={handleOpenScheduleModal}
              timeFormat={timeFormat}
              lunchBreak={tenantLunchBreak}
              canManageBlocks={!isStaffPro}
              onAddBlockedSlot={async (newSlot) => {
                if (!tenantId) return;
                const baseLunch = (tenantLunchBreak && typeof tenantLunchBreak === 'object')
                  ? tenantLunchBreak
                  : { start: '12:00', end: '13:00', enabled: false, days: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'], timeFormat };
                const currentBlocks = resolveBlockedSlots(baseLunch);
                const nextBlocked = resolveBlockedSlots({
                  blockedSlots: [...currentBlocks, newSlot],
                });
                const nextLunchBreak = { ...baseLunch, blockedSlots: nextBlocked };
                setTenantLunchBreak(nextLunchBreak);
                await supabase.from('tenants').update({ lunch_break: nextLunchBreak }).eq('id', tenantId);
              }}
              onRemoveBlockedSlot={async (blockId) => {
                if (!tenantId) return;
                const baseLunch = (tenantLunchBreak && typeof tenantLunchBreak === 'object') ? tenantLunchBreak : {};
                const nextBlocked = resolveBlockedSlots(baseLunch).filter((b) => b.id !== blockId);
                const nextLunchBreak = { ...baseLunch, blockedSlots: nextBlocked };
                setTenantLunchBreak(nextLunchBreak);
                await supabase.from('tenants').update({ lunch_break: nextLunchBreak }).eq('id', tenantId);
              }}
              onEdit={(apt) => {
                setEditingApt(apt);
                setShowEditModal(true);
              }} 
            />
          </div>
        ) : activeTab === 'inventory' ? (
          <InventoryManagement 
            tenantId={tenantId || undefined} 
            onTransactionCreated={() => fetchTransactions()}
          />
        ) : activeTab === 'finance' ? (
          <div className="animate-fade-in">
             {/* Per-Professional Finance Switcher (Owner only sees self + percentage staff; chair_rental is strictly private) */}
             {!isStaffPro ? (
               <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1rem' }}>
                 {visibleServiceStaff.length > 1 && (
                   <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', overflowX: 'auto', paddingBottom: '0.2rem', scrollbarWidth: 'none' }}>
                     <button
                       type="button"
                       onClick={() => setFinanceStaffFilter('all_allowed')}
                       style={{
                         padding: '0.45rem 0.85rem',
                         borderRadius: '999px',
                         border: financeStaffFilter === 'all_allowed' ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                         background: financeStaffFilter === 'all_allowed' ? 'var(--primary)' : 'var(--surface)',
                         color: financeStaffFilter === 'all_allowed' ? '#000' : 'var(--text)',
                         fontSize: '0.78rem',
                         fontWeight: 800,
                         whiteSpace: 'nowrap',
                         cursor: 'pointer',
                         flexShrink: 0,
                       }}
                     >
                       Resumen Negocio ({visibleServiceStaff.length})
                     </button>
                     {visibleServiceStaff.map((pro) => {
                       const active = financeStaffFilter === pro.id;
                       return (
                         <button
                           key={pro.id}
                           type="button"
                           onClick={() => setFinanceStaffFilter(pro.id)}
                           style={{
                             padding: '0.4rem 0.85rem 0.4rem 0.5rem',
                             borderRadius: '999px',
                             border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                             background: active ? 'rgba(245,158,11,0.16)' : 'var(--surface)',
                             color: active ? 'var(--primary)' : 'var(--text)',
                             fontSize: '0.78rem',
                             fontWeight: 800,
                             whiteSpace: 'nowrap',
                             cursor: 'pointer',
                             display: 'inline-flex',
                             alignItems: 'center',
                             gap: '0.4rem',
                             flexShrink: 0,
                           }}
                         >
                           <span>{pro.name}</span>
                           <span style={{ fontSize: '0.64rem', fontWeight: 900, opacity: 0.85 }}>
                             {pro.id === titularVisibleId ? 'Titular' : `${pro.commission}%`}
                           </span>
                         </button>
                       );
                     })}
                   </div>
                 )}
                 {chairRentalStaffIds.size > 0 && (
                   <div style={{ fontSize: '0.73rem', color: '#c7d2fe', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.3)', padding: '0.5rem 0.8rem', borderRadius: '10px' }}>
                     🔒 <strong>Privacidad activa:</strong> {chairRentalStaffIds.size} profesional(es) en modalidad <strong>Alquiler de Asiento</strong> tienen su cola, agenda, finanzas y reportes privados (excluidos de esta vista).
                   </div>
                 )}
               </div>
             ) : currentStaffMember ? (
               <div style={{ marginBottom: '1rem', padding: '0.7rem 0.95rem', borderRadius: '12px', background: currentStaffMember.compensationType === 'chair_rental' ? 'rgba(99,102,241,0.1)' : 'rgba(16,185,129,0.08)', border: currentStaffMember.compensationType === 'chair_rental' ? '1px solid rgba(99,102,241,0.35)' : '1px solid rgba(16,185,129,0.35)', fontSize: '0.8rem', fontWeight: 800, color: currentStaffMember.compensationType === 'chair_rental' ? '#c7d2fe' : '#34d399' }}>
                 💰 Mis Finanzas Personales • {currentStaffMember.name}
                 {currentStaffMember.compensationType === 'chair_rental'
                   ? ' · 🪑 Alquiler de Asiento (100% privadas)'
                   : ` · 📊 Modalidad Porcentaje (${currentStaffMember.commission}%)`}
               </div>
             ) : null}
             <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap', background: 'rgba(255,255,255,0.02)' }}>
                <div style={{ display: 'flex', background: 'var(--background)', padding: '0.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  {(['day', 'week', 'month', 'year', 'range'] as const).map(type => (
                    <button
                      key={type}
                      onClick={() => {
                        setRegFilterType(type);
                        if (type === 'day' || type === 'week') setRegFilterValue(getTodayStr());
                        else if (type === 'month') setRegFilterValue(getTodayStr().substring(0, 7));
                        else if (type === 'year') setRegFilterValue(getTodayStr().substring(0, 4));
                      }}
                      style={{
                        padding: '0.4rem 1rem',
                        borderRadius: 'var(--radius-sm)',
                        border: 'none',
                        background: regFilterType === type ? 'var(--primary)' : 'transparent',
                        color: regFilterType === type ? 'black' : 'var(--text-muted)',
                        fontWeight: 800,
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        textTransform: 'uppercase'
                      }}
                    >
                      {type === 'day' ? 'Día' : type === 'week' ? 'Semana' : type === 'month' ? 'Mes' : type === 'year' ? 'Año' : 'Rango'}
                    </button>
                  ))}
                </div>

                <div style={{ flex: 1, minWidth: '200px' }}>
                  {(regFilterType === 'day' || regFilterType === 'week') && (
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="date" 
                        value={regFilterValue}
                        onChange={(e) => setRegFilterValue(e.target.value)}
                        className="input"
                        style={{ padding: '0.5rem', width: '100%' }}
                      />
                      {regFilterType === 'week' && (
                        <div style={{ fontSize: '0.65rem', color: 'var(--primary)', fontWeight: 800, marginTop: '0.2rem', textTransform: 'uppercase' }}>
                          📅 Semana Completa
                        </div>
                      )}
                    </div>
                  )}
                  {regFilterType === 'month' && (
                    <input 
                      type="month" 
                      value={regFilterValue}
                      onChange={(e) => setRegFilterValue(e.target.value)}
                      className="input"
                      style={{ padding: '0.5rem', width: '100%' }}
                    />
                  )}
                  {regFilterType === 'year' && (
                    <input 
                      type="number" 
                      min="2024" 
                      max="2100"
                      value={regFilterValue}
                      onChange={(e) => setRegFilterValue(e.target.value)}
                      className="input"
                      style={{ padding: '0.5rem', width: '100%' }}
                    />
                  )}
                  {regFilterType === 'range' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div style={{ flex: 1 }}>
                        <label style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>DESDE</label>
                        <input 
                          type="date" 
                          value={regStartDate}
                          onChange={(e) => setRegStartDate(e.target.value)}
                          className="input"
                          style={{ padding: '0.4rem', width: '100%', fontSize: '0.85rem' }}
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>HASTA</label>
                        <input 
                          type="date" 
                          value={regEndDate}
                          onChange={(e) => setRegEndDate(e.target.value)}
                          className="input"
                          style={{ padding: '0.4rem', width: '100%', fontSize: '0.85rem' }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            <FinanceManagement 
              transactions={[...getFilteredTxs('ingreso'), ...getFilteredTxs('egreso')]} 
              setTransactions={setTransactions} 
              staff={
                isStaffPro
                  ? (currentStaffMember ? [currentStaffMember] : [])
                  : financeStaffFilter !== 'all_allowed'
                  ? visibleServiceStaff.filter((s) => s.id === financeStaffFilter)
                  : visibleServiceStaff
              } 
              businessName={businessName}
              logoUrl={logoUrl}
              filteredApts={getFilteredApts()}
              filterType={regFilterType}
              filterValue={regFilterValue}
              tenantId={tenantId || undefined}
              dbServices={dbServices}
              lockedStaffId={isStaffPro ? currentStaffMember?.id : (financeStaffFilter !== 'all_allowed' ? financeStaffFilter : undefined)}
              hideDebts={isStaffPro}
            />
          </div>
        ) : activeTab === 'staff' ? (
          <StaffManagement staff={staff} setStaff={setStaff} plan={subscription?.plan || 'Free'} tenantId={tenantId || ''} />
        ) : activeTab === 'stations' ? (
          <WorkStations tenantId={tenantId || ''} />
        ) : activeTab === 'customers' ? (
          <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>
            <CustomerRetentionCRM 
              tenantId={tenantId || ''} 
              businessName={businessName} 
              shareUrl={shareUrl} 
            />
          </div>
  ) : activeTab === 'profile' ? (
          <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto' }}>
             <header style={{ marginBottom: '2.5rem', textAlign: 'center' }}>
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginBottom: '1rem' }}>
                  <div style={{ width: '80px', height: '80px', background: 'var(--surface-hover)', borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden', border: '2px solid var(--border)' }}>
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <Building size={32} color="var(--primary)" />
                    )}
                  </div>
                  {staff[0]?.imageUrl && (
                    <div style={{ width: '80px', height: '80px', background: 'var(--surface-hover)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden', border: '2px solid var(--primary)' }}>
                      <img src={staff[0].imageUrl} alt="Pro" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  )}
                </div>
                <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Mi Cuenta</h1>
                <p style={{ color: 'var(--text-muted)' }}>Gestiona tu perfil y seguridad.</p>
             </header>

             <div className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                <section>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'block' }}>CORREO ELECTRÓNICO</label>
                  <input type="text" value={userEmail} readOnly style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', cursor: 'not-allowed' }} />
                </section>

                {/* Independent Professional Self-Profile Editor */}
                {currentStaffMember && (
                  <form
                    onSubmit={handleSaveOwnStaffProfile}
                    style={{
                      background: 'var(--background)',
                      padding: '1.5rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: 'var(--primary)' }}>
                        Mi Perfil de Profesional
                      </h3>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#34d399', background: 'rgba(16,185,129,0.12)', padding: '0.2rem 0.6rem', borderRadius: '999px' }}>
                        {currentStaffMember.accessRole === 'receptionist' ? 'Secretaria / Recepción' : 'Profesional Activo'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--primary)', color: '#000', fontWeight: 900, fontSize: '1.4rem', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '2px solid var(--primary)', flexShrink: 0 }}>
                        {currentStaffMember.imageUrl ? (
                          <img src={currentStaffMember.imageUrl} alt={currentStaffMember.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          currentStaffMember.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div style={{ flex: 1 }}>
                        <input
                          id="self-staff-photo-input"
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUploadOwnStaffPhoto(file);
                          }}
                        />
                        <label
                          htmlFor="self-staff-photo-input"
                          className="btn btn-outline"
                          style={{ fontSize: '0.78rem', padding: '0.5rem 0.9rem', cursor: uploadingStaffSelfPhoto ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                        >
                          {uploadingStaffSelfPhoto ? 'Subiendo foto...' : 'Cambiar mi foto'}
                        </label>
                        <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', margin: '0.3rem 0 0 0' }}>
                          Esta foto es la que verán tus clientes al elegirte para reservar.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                        MI NOMBRE PÚBLICO
                      </label>
                      <input
                        type="text"
                        required
                        value={staffProfileForm.name}
                        onChange={(e) => setStaffProfileForm((prev) => ({ ...prev, name: e.target.value }))}
                        style={{ width: '100%', padding: '0.7rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                        MI ESPECIALIDAD / TÍTULO
                      </label>
                      <input
                        type="text"
                        value={staffProfileForm.role}
                        onChange={(e) => setStaffProfileForm((prev) => ({ ...prev, role: e.target.value }))}
                        placeholder="Ej: Estilista Senior / Barbero / Odontólogo"
                        style={{ width: '100%', padding: '0.7rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text)' }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingStaffProfile}
                      className="btn btn-primary"
                      style={{ padding: '0.85rem', fontWeight: 800 }}
                    >
                      {savingStaffProfile ? 'Guardando...' : 'Guardar Mi Perfil Profesional'}
                    </button>
                  </form>
                )}

                <section style={{ background: 'var(--background)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>Identidad del Negocio</h3>
                    {isOwnerOrAdmin && (
                      <button onClick={() => setActiveTab('management')} style={{ fontSize: '0.75rem', background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>Editar Marca</button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Nombre Comercial</span>
                      <p style={{ fontWeight: 600, margin: '0.2rem 0 0.8rem 0' }}>{businessName || 'Sin definir'}</p>
                    </div>
                    <div>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Color Primario</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                        <div style={{ width: '16px', height: '16px', borderRadius: '4px', background: 'var(--primary)' }} />
                        <span style={{ fontSize: '0.875rem', fontWeight: 600, textTransform: 'uppercase' }}>{document.documentElement.style.getPropertyValue('--primary') || '#f59e0b'}</span>
                      </div>
                    </div>
                  </div>
                </section>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '2rem' }}>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 800, marginBottom: '1rem' }}>Cambiar Contraseña</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <input type="password" placeholder="Nueva Contraseña" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)' }} />
                    <input type="password" placeholder="Confirmar Nueva Contraseña" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)' }} />
                    <button className="btn btn-primary" style={{ padding: '1rem' }} onClick={async () => {
                      if (newPassword !== confirmPassword) { alert('Las contraseñas no coinciden'); return; }
                      const { error } = await supabase.auth.updateUser({ password: newPassword });
                      if (error) alert('Error: ' + error.message);
                      else { alert('Contraseña actualizada'); setNewPassword(''); setConfirmPassword(''); }
                    }}>Actualizar Credenciales</button>
                  </div>
                </div>
             </div>
          </div>
        ) : activeTab === 'messages' ? (
          <MessagingCenter tenantId={tenantId || ''} />
        ) : (
          <BarberManagement tenantId={tenantId || ''} />
        )}
      </main>

      <aside className={isMobile ? 'full-width-on-mobile' : ''} style={{ 
        width: isMobile ? '100%' : '320px', 
        display: 'flex', 
        flexDirection: 'column', 
        gap: '1.5rem',
        marginTop: isMobile ? '2rem' : 0
      }}>
        <div className="card">
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <img src="/logo-minurno-5.png" alt="Logo" style={{ width: '20px', height: '20px', objectFit: 'contain' }} /> Mi Suscripción
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', background: 'var(--surface-hover)', borderRadius: 'var(--radius-md)' }}>
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-sm)', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-sm)', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'black', fontWeight: 800 }}>
                  {businessName.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{businessName}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Plan {subscription?.plan || 'Free'}</div>
              </div>
            </div>
            
            <button data-tutorial="nav-share" className="btn btn-primary" onClick={() => setShowShareModal(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
              <Share2 size={18} /> Compartir mi negocio
            </button>

            <button 
              className="btn btn-outline" 
              onClick={() => handleTabClick('pricing')} 
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '0.75rem', borderColor: 'var(--primary)', color: 'var(--primary)', fontWeight: 800 }}
            >
              <CreditCard size={18} /> Ver Planes y Precios
            </button>
          </div>
        </div>

        <nav style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', opacity: subscription?.status === 'suspended' ? 0.3 : 1 }}>
          <button 
            data-tutorial="nav-queue"
            onClick={() => handleTabClick('queue')}
            className={`btn ${activeTab === 'queue' ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem' }}
          >
            <Users size={20} /> En Vivo
          </button>
          <button 
            data-tutorial="nav-agenda"
            onClick={() => handleTabClick('agenda')}
            className={`btn ${activeTab === 'agenda' ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem' }}
          >
            <Calendar size={20} /> Agenda
          </button>
          <button 
            onClick={() => handleTabClick('inventory')}
            className={`btn ${activeTab === 'inventory' ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem' }}
          >
            <ShoppingBag size={20} /> Tienda / Stock
          </button>
          {(isOwnerOrAdmin || isStaffPro) && (
            <button 
              onClick={() => handleTabClick('finance')}
              className={`btn ${activeTab === 'finance' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem', color: activeTab === 'finance' ? 'black' : 'var(--text)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}><CreditCard size={20} /> {isStaffPro ? 'Mis Finanzas' : 'Finanzas'}</div>
            </button>
          )}
          {isOwnerOrAdmin && (
            <button 
              data-tutorial="nav-management"
              onClick={() => handleTabClick('management')}
              className={`btn ${activeTab === 'management' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem' }}
            >
              <Settings size={20} /> Mi Marca
            </button>
          )}
          <button 
            onClick={() => handleTabClick('messages')}
            className={`btn ${activeTab === 'messages' ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between', padding: '0.8rem 1.25rem', position: 'relative' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}><MessageCircle size={20} /> Mensajería</div>
            {unreadMessages > 0 && (
              <span style={{ background: '#ef4444', color: 'white', fontSize: '0.65rem', fontWeight: 900, padding: '0.1rem 0.5rem', borderRadius: 'var(--radius-full)', minWidth: '1.2rem', textAlign: 'center' }}>
                {unreadMessages}
              </span>
            )}
          </button>
          
          {(userRole === 'superadmin' || userRole === 'admin') && onSwitchToAdmin && (
            <button 
              onClick={onSwitchToAdmin}
              className="btn btn-outline"
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem', color: 'var(--primary)', borderColor: 'rgba(245,158,11,0.2)', marginTop: '0.5rem' }}
            >
              <Shield size={20} /> Panel SaaS
            </button>
          )}
          <button 
            onClick={() => handleTabClick('customers')}
            className={`btn ${activeTab === 'customers' ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem' }}
          >
            <Users size={20} /> Clientes
          </button>
          {isOwnerOrAdmin && (
            <button 
              data-tutorial="nav-staff"
              onClick={() => handleTabClick('staff')}
              className={`btn ${activeTab === 'staff' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between', padding: '0.8rem 1.25rem', color: !['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '') ? 'var(--text-muted)' : activeTab === 'staff' ? 'black' : 'var(--text)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}><Users size={20} /> Equipo</div>
              {!['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '') && <Lock size={16} />}
            </button>
          )}

          {isOwnerOrAdmin && (
            <button 
              onClick={() => setShowOnboardingTour(true)}
              className="btn btn-outline"
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.75rem', 
                justifyContent: 'flex-start', 
                padding: '0.8rem 1.25rem',
                borderColor: 'var(--primary)',
                color: 'var(--primary)',
                fontWeight: 800,
                background: 'rgba(245, 158, 11, 0.05)',
                marginTop: '0.5rem'
              }}
            >
              <Sparkles size={18} /> Guía de Configuración
            </button>
          )}
          {isOwnerOrAdmin && (
            <button 
              onClick={() => handleTabClick('stations')}
              className={`btn ${activeTab === 'stations' ? 'btn-primary' : 'btn-outline'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between', padding: '0.8rem 1.25rem', color: !['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '') ? 'var(--text-muted)' : activeTab === 'stations' ? 'white' : 'var(--text)', background: activeTab === 'stations' ? '#8b5cf6' : undefined }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}><Layers size={20} /> Work Stations</div>
              {!['Multi-Professional', 'Multi-Negocios'].includes(subscription?.plan || '') && <Lock size={16} />}
            </button>
          )}
          <button 
            onClick={() => setActiveTab('profile')}
            className={`btn ${activeTab === 'profile' ? 'btn-primary' : 'btn-outline'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-start', padding: '0.8rem 1.25rem' }}
          >
            <User size={20} /> Mi Perfil
          </button>
        </nav>


        {isMobile ? (
        <div className="card">
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={20} color="var(--primary)" /> Rendimiento
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Pasados / Hoy</p>
                <p style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                  <span style={{ color: 'var(--success)' }}>{appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'finished').length}</span>
                  <span style={{ opacity: 0.3, margin: '0 0.5rem' }}>/</span>
                  {appointments.filter((a: Appointment) => a.date === selectedDate).length}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Ganancia Hoy</p>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <p style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
                    ${transactions
                      .filter(t => t.date === selectedDate && t.type === 'ingreso')
                      .reduce((acc, t) => acc + t.amount, 0)
                      .toFixed(2)}
                  </p>
                  <p style={{ fontSize: '0.7rem', color: 'var(--success)', fontWeight: 700 }}>Neto: ${(transactions
                      .filter(t => t.date === selectedDate && t.type === 'ingreso')
                      .reduce((acc, t) => acc + t.amount, 0) - transactions
                      .filter(t => t.date === selectedDate && t.type === 'egreso')
                      .reduce((acc, t) => acc + t.amount, 0)).toFixed(2)}</p>
                </div>
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '1rem' }}>
              <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.25rem' }}>EFICIENCIA</p>
                <p style={{ fontSize: '1.125rem', fontWeight: 800, margin: 0, color: 'var(--primary)' }}>Realtime</p>
              </div>
              <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.25rem' }}>ESTADO</p>
                <p style={{ fontSize: '1.125rem', fontWeight: 800, margin: 0, color: 'var(--success)' }}>Activo</p>
              </div>
            </div>
          </div>
        </div>
        ) : null}

        {isMobile ? (() => {
          const finishedToday = appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'finished').length;
          const totalToday = appointments.filter((a: Appointment) => a.date === selectedDate).length;
          const cancelledToday = appointments.filter((a: Appointment) => a.date === selectedDate && a.status === 'cancelled').length;
          const incomeToday = transactions.filter(t => t.date === selectedDate && t.type === 'ingreso').reduce((acc, t) => acc + t.amount, 0);

          const getMessage = () => {
            if (totalToday === 0) return "¡Día nuevo! Asegúrate de que tus clientes tengan tu enlace para empezar a recibir citas.";
            if (cancelledToday > 2) return `Atención: Hoy has tenido ${cancelledToday} cancelaciones. Revisa si hay un patrón o considera solicitar depósitos previos.`;
            if (incomeToday > 200) return "¡Vaya ritmo llevas! Tus ingresos de hoy están por encima del promedio. ¡Sigue así!";
            if (finishedToday === totalToday && totalToday > 0) return "¡Agenda completada! Has atendido a todos tus clientes de hoy con éxito.";
            if (totalToday > 5 && finishedToday < 2) return "Día concurrido: Recuerda mantener el ritmo para que la fila fluya con rapidez.";
            return "Consejo: Revisa tu 'Reporte de Actividad' para ver cuáles son tus horas más productivas de la semana.";
          };

          return (
            <div className="card" style={{ background: 'linear-gradient(135deg, var(--primary), var(--secondary))', color: '#000' }}>
              <h3 style={{ fontSize: '1.125rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                ✨ Asistente Mi Turno
              </h3>
              <p style={{ fontSize: '0.875rem', fontWeight: 600, opacity: 0.9, lineHeight: '1.4' }}>
                "{getMessage()}"
              </p>
            </div>
          );
        })() : null}

        {isMobile && (
          <div className="card" style={{ margin: '1rem 0', padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <MessageCircle size={18} color="var(--primary)" />
                Chat con Clientes
                {unreadMessages > 0 && (
                  <span style={{ background: '#ef4444', color: '#fff', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 800, padding: '0.1rem 0.5rem' }}>{unreadMessages}</span>
                )}
              </h3>
              {miniChatSelected && (
                <button onClick={() => { setMiniChatSelected(null); setMiniChatThread([]); }} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>← Volver</button>
              )}
            </div>

            {!miniChatSelected ? (
              <div style={{ overflowY: 'auto', maxHeight: '300px' }}>
                {miniChatConvos.length === 0 ? (
                  <p style={{ padding: '2rem 1rem', fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', margin: 0 }}>Sin mensajes registrados</p>
                ) : miniChatConvos.map((c, i) => (
                  <div
                    key={i}
                    onClick={() => setMiniChatSelected(c.session_id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.8rem',
                      padding: '1rem', cursor: 'pointer',
                      borderBottom: '1px solid var(--border)',
                      background: c.unread > 0 ? 'rgba(var(--primary-rgb, 245,158,11),0.1)' : 'transparent'
                    }}
                  >
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: 800, fontSize: '0.9rem', flexShrink: 0 }}>
                      {(c.customer_name || '?').charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: '0 0 0.2rem 0', fontSize: '0.9rem', fontWeight: c.unread > 0 ? 800 : 700 }}>{c.customer_name || 'Cliente'}</p>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.is_from_client ? '' : 'Tú: '}{c.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', height: '350px' }}>
                <div style={{ flex: 1, overflowY: 'auto', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {miniChatThread.map((msg, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: msg.is_from_client ? 'flex-start' : 'flex-end' }}>
                      <div style={{
                        maxWidth: '85%', padding: '0.6rem 0.9rem',
                        borderRadius: msg.is_from_client ? '0 16px 16px 16px' : '16px 0 16px 16px',
                        background: msg.is_from_client ? 'var(--surface-hover)' : 'var(--primary)',
                        color: msg.is_from_client ? 'var(--text)' : '#000',
                        fontSize: '0.85rem', lineHeight: 1.5
                      }}>
                        <ChatMessageContent content={msg.content} isOnPrimaryBg={!msg.is_from_client} />
                      </div>
                    </div>
                  ))}
                  <div ref={miniChatBottomRef} />
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', padding: '0.75rem', borderTop: '1px solid var(--border)', background: 'rgba(0,0,0,0.1)' }}>
                  <input
                    value={miniChatReply}
                    onChange={e => setMiniChatReply(e.target.value)}
                    onKeyDown={async e => {
                      if (e.key === 'Enter' && !e.shiftKey && miniChatReply.trim() && !miniChatSending) {
                        e.preventDefault();
                        setMiniChatSending(true);
                        await supabase.from('messages').insert({ tenant_id: tenantId, session_id: miniChatSelected, content: miniChatReply.trim(), is_from_client: false, is_read: true });
                        setMiniChatReply('');
                        setMiniChatSending(false);
                      }
                    }}
                    placeholder="Escribe un mensaje..."
                    style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '0.6rem 0.8rem', fontSize: '0.9rem', color: 'var(--text)', outline: 'none' }}
                  />
                  <button
                    disabled={miniChatSending || !miniChatReply.trim()}
                    onClick={async () => {
                      if (!miniChatReply.trim() || miniChatSending) return;
                      setMiniChatSending(true);
                      await supabase.from('messages').insert({ tenant_id: tenantId, session_id: miniChatSelected, content: miniChatReply.trim(), is_from_client: false, is_read: true });
                      setMiniChatReply('');
                      setMiniChatSending(false);
                    }}
                    style={{ background: 'var(--primary)', border: 'none', borderRadius: 'var(--radius-md)', width: '42px', height: '42px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#000', opacity: miniChatSending ? 0.6 : 1 }}
                  >
                    <Send size={18} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ textAlign: 'center', marginTop: '0.5rem', marginBottom: '1rem' }}>
          <button 
            onClick={() => {
              if (subscription?.plan === 'Free') {
                alert('El Soporte Técnico directo es exclusivo para planes Professional y Enterprise. ¡Mejora tu plan para acceder!');
                return;
              }
              setShowSupportModal(true);
            }}
            style={{ 
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              opacity: 0.6,
              textDecoration: 'underline'
            }}
          >
            <LifeBuoy size={14} /> Soporte Mi Turno
          </button>
        </div>
      </aside>
    </div>

    {typeof document !== 'undefined' && createPortal(
      <>
      {showShareModal && (() => {
        const businessUrl = shareUrl;
        const encodedUrl = encodeURIComponent(businessUrl);
        const shareText = encodeURIComponent(`¡Visita ${businessName} y reserva tu turno en línea!`);
        const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodedUrl}&margin=10`;
        const links = [
          { label: 'WhatsApp', color: '#25D366', emoji: '📱', href: `https://wa.me/?text=${shareText}%20${encodedUrl}` },
          { label: 'Facebook', color: '#1877F2', emoji: '👥', href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}` },
          { label: 'Twitter / X', color: '#000', emoji: '🐦', href: `https://twitter.com/intent/tweet?text=${shareText}&url=${encodedUrl}` },
          { label: 'Correo', color: '#EA4335', emoji: '✉️', href: `mailto:?subject=${encodeURIComponent('Reserva en ' + businessName)}&body=${shareText}%20${encodedUrl}` },
        ];

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
            <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '380px', padding: '2rem', maxHeight: '90vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>Compartir Negocio</h3>
                <button className="btn btn-outline" style={{ padding: '0.3rem', borderRadius: '50%' }} onClick={() => setShowShareModal(false)}><X size={18} /></button>
              </div>

              {/* QR Code */}
              <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem', fontWeight: 600 }}>CÓDIGO QR PARA CLIENTES</p>
                <div style={{ background: 'white', padding: '1rem', borderRadius: 'var(--radius-md)', margin: '0 auto', width: 'fit-content', border: '1px solid var(--border)' }}>
                  <img 
                    src={qrSrc} 
                    alt="QR Code" 
                    style={{ width: '160px', height: '160px', display: 'block' }}
                  />
                </div>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.75rem', wordBreak: 'break-all' }}>{businessUrl}</p>
              </div>

              {/* Social Links */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {links.map(l => (
                  <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer"
                    style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', background: l.color, color: '#fff', fontWeight: 700, fontSize: '0.9rem', textDecoration: 'none', transition: 'opacity 0.2s' }}
                    onMouseEnter={e => e.currentTarget.style.opacity = '0.9'}
                    onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                  >
                    <span style={{ fontSize: '1.2rem' }}>{l.emoji}</span>
                    {l.label}
                  </a>
                ))}
                
                <button
                  className="btn btn-outline"
                  style={{ width: '100%', marginTop: '0.25rem', borderColor: copied ? 'var(--success)' : 'var(--border)', color: copied ? 'var(--success)' : 'var(--text)' }}
                  onClick={() => { 
                    navigator.clipboard.writeText(businessUrl); 
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  <Copy size={16} /> {copied ? '¡Copiado!' : 'Copiar Enlace'}
                </button>
              </div>

              <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border)', textAlign: 'center' }}>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Tip: Imprime este QR y colócalo en tu local para que tus clientes agenden sin esperar.
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {showCompleteModal && selectedAptForComplete && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100dvh',
            background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0.85rem',
            overflowY: 'auto',
            zIndex: 99999
          }}
        >
          <div
            className="card animate-scale-in"
            style={{
              width: '100%',
              maxWidth: '410px',
              maxHeight: '92dvh',
              overflowY: 'auto',
              padding: isMobile ? '1.25rem' : '1.75rem',
              margin: 'auto'
            }}
          >
            <h3 style={{ fontSize: isMobile ? '1.25rem' : '1.45rem', fontWeight: 800, marginBottom: '0.3rem', textAlign: 'center' }}>Finalizar Servicio 🏁</h3>
            <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
              Registra el pago para <strong>{selectedAptForComplete.clientName}</strong>
            </p>
            
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>¿QUIÉN LO ATENDIÓ?</label>
              <select 
                value={selectedAptForComplete.staffId || ''}
                onChange={(e) => setSelectedAptForComplete({...selectedAptForComplete, staffId: e.target.value})}
                style={{ width: '100%', padding: '0.65rem 0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontWeight: 700 }}
              >
                <option value="">Reasignar o Confirmar Profesional</option>
                {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>FORMATO DE PAGO</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                {[
                  { id: 'efectivo', label: '💵 EFECTIVO' },
                  { id: 'tarjeta', label: '💳 TARJETA' },
                  { id: 'transferencia', label: '📲 TRANSF.' },
                  { id: 'credito', label: '📝 CRÉDITO' }
                ].map(method => (
                  <button
                    key={method.id}
                    onClick={() => setPaymentMethod(method.id as any)}
                    style={{
                      padding: '0.7rem 0.5rem',
                      borderRadius: 'var(--radius-md)',
                      border: paymentMethod === method.id ? '2px solid var(--primary)' : '1px solid var(--border)',
                      background: paymentMethod === method.id ? 'rgba(245,158,11,0.1)' : 'var(--background)',
                      color: paymentMethod === method.id ? 'var(--primary)' : 'var(--text)',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontSize: '0.82rem'
                    }}
                  >
                    {method.label}
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === 'transferencia' && tenantId && (
              (() => {
                let base = Number.isFinite(mainServiceChargePrice) ? Number(mainServiceChargePrice) : 0;
                extraServices.forEach((ex) => { base += Number(ex.price); });
                extraProducts.forEach((ep) => { base += Number(ep.price) * ep.quantity; });
                const totalToTransfer = Math.max(0, base - base * (discountPercent / 100));
                const formResp = selectedAptForComplete.customFormResponses || {};
                const phoneEntry = Object.entries(formResp).find(([k]) => /tel|phone|whatsapp|cel|movil|móvil/i.test(k));
                const extractedPhone = phoneEntry ? String(phoneEntry[1] || '') : '';
                return (
                  <BankAccountsSharePanel
                    tenantId={tenantId}
                    businessName={businessName}
                    accounts={bankAccounts}
                    onAccountsChange={setBankAccounts}
                    amount={totalToTransfer}
                    clientName={selectedAptForComplete.clientName}
                    clientPhone={extractedPhone || creditPhone || null}
                    serviceName={selectedAptForComplete.service}
                  />
                );
              })()
            )}

            {paymentMethod === 'credito' && (
              <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid #f59e0b', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#f59e0b', fontWeight: 800, fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                  <CreditCard size={16} /> Libreta de Fiados (Cuenta por Cobrar)
                </div>
                <div style={{ marginBottom: '0.75rem' }}>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                    WHATSAPP DEL CLIENTE (PARA COBRAR LUEGO)
                  </label>
                  <input
                    type="tel"
                    placeholder="Ej: +1 809 555 1234"
                    value={creditPhone}
                    onChange={(e) => setCreditPhone(e.target.value)}
                    className="input"
                    style={{ width: '100%', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                    COMPROMISO / NOTA DE PAGO
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Paga el viernes / Quincena"
                    value={creditNotes}
                    onChange={(e) => setCreditNotes(e.target.value)}
                    className="input"
                    style={{ width: '100%', fontSize: '0.85rem' }}
                  />
                </div>
              </div>
            )}

            <div style={{ background: 'var(--surface-hover)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1.5rem', border: '1px solid var(--border)' }}>
              {(() => {
                const mainSvc = dbServices.find(
                  (sv) => sv.name.toLowerCase() === (selectedAptForComplete.service || '').toLowerCase()
                );
                const minPrice = mainSvc ? Number(mainSvc.price) || 0 : 25;
                const maxPrice =
                  mainSvc?.price_max !== null &&
                  mainSvc?.price_max !== undefined &&
                  Number(mainSvc.price_max) > minPrice
                    ? Number(mainSvc.price_max)
                    : null;
                const favPrices = mainSvc ? mergeFavoritePrices(mainSvc.id, mainSvc.favorite_prices) : [];
                const isCurrentSavedFav = favPrices.includes(Math.round(Number(mainServiceChargePrice) * 100) / 100);
                const rangeEndpoints = maxPrice ? [minPrice, maxPrice] : [];

                return (
                  <div style={{ marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ fontSize: '0.72rem', opacity: 0.7, display: 'block' }}>Servicio Principal</span>
                        <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)' }}>
                          {selectedAptForComplete.service}
                        </span>
                        {maxPrice && (
                          <span style={{ marginLeft: '0.4rem', fontSize: '0.68rem', fontWeight: 800, color: 'var(--primary)', background: 'rgba(245,158,11,0.14)', padding: '0.1rem 0.45rem', borderRadius: '999px' }}>
                            {formatServicePrice(minPrice, maxPrice)}
                          </span>
                        )}
                      </div>

                      {/* Editable exact price input + Save Favorite button */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', background: 'var(--background)', border: '1px solid var(--primary)', borderRadius: '8px', padding: '0.2rem 0.45rem' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 900, color: 'var(--primary)', marginRight: '0.15rem' }}>$</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={mainServiceChargePrice}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              setMainServiceChargePrice(isNaN(v) ? 0 : Math.max(0, v));
                            }}
                            style={{
                              width: '66px',
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text)',
                              fontWeight: 900,
                              fontSize: '0.9rem',
                              textAlign: 'right',
                              outline: 'none'
                            }}
                            aria-label="Precio final a cobrar"
                          />
                        </div>
                        {mainSvc && Number(mainServiceChargePrice) > 0 && !isCurrentSavedFav && (
                          <button
                            type="button"
                            disabled={savingFavPrice}
                            onClick={() => handleAddFavoritePriceForService(mainSvc, mainServiceChargePrice)}
                            title="Guardar este precio como favorito para cobrar en 1 toque"
                            style={{
                              padding: '0.32rem 0.5rem',
                              borderRadius: '8px',
                              border: '1px solid rgba(245,158,11,0.45)',
                              background: 'rgba(245,158,11,0.12)',
                              color: '#fbbf24',
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <Star size={11} /> Fav
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 1-Tap Quick Price Pills: Both Range Bounds + Saved Favorite Prices */}
                    {(rangeEndpoints.length > 0 || favPrices.length > 0) && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center', marginTop: '0.35rem' }}>
                        {rangeEndpoints.map((ep, epIdx) => {
                          const selected = Math.abs(mainServiceChargePrice - ep) < 0.01;
                          return (
                            <button
                              key={`ep-${ep}`}
                              type="button"
                              onClick={() => setMainServiceChargePrice(ep)}
                              style={{
                                padding: '0.28rem 0.65rem',
                                borderRadius: '999px',
                                border: selected ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                                background: selected ? 'var(--primary)' : 'var(--background)',
                                color: selected ? '#09090b' : 'var(--text)',
                                fontSize: '0.73rem',
                                fontWeight: 800,
                                cursor: 'pointer'
                              }}
                            >
                              {epIdx === 0 ? 'Mín ' : 'Máx '}
                              {formatMoneyValue(ep)}
                            </button>
                          );
                        })}

                        {favPrices
                          .filter((fp) => !rangeEndpoints.includes(fp))
                          .map((fp) => {
                            const selected = Math.abs(mainServiceChargePrice - fp) < 0.01;
                            return (
                              <span
                                key={`fav-${fp}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  borderRadius: '999px',
                                  border: selected ? '1.5px solid var(--primary)' : '1px solid rgba(245,158,11,0.35)',
                                  background: selected ? 'var(--primary)' : 'rgba(245,158,11,0.1)',
                                  overflow: 'hidden'
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => setMainServiceChargePrice(fp)}
                                  style={{
                                    padding: '0.26rem 0.45rem 0.26rem 0.58rem',
                                    border: 'none',
                                    background: 'transparent',
                                    color: selected ? '#09090b' : '#fbbf24',
                                    fontSize: '0.73rem',
                                    fontWeight: 800,
                                    cursor: 'pointer'
                                  }}
                                >
                                  ★ {formatMoneyValue(fp)}
                                </button>
                                {mainSvc && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFavoritePriceForService(mainSvc, fp)}
                                    title="Quitar precio favorito"
                                    style={{
                                      padding: '0.2rem 0.42rem 0.2rem 0.15rem',
                                      border: 'none',
                                      background: 'transparent',
                                      color: selected ? '#09090b' : 'rgba(255,255,255,0.5)',
                                      fontSize: '0.78rem',
                                      fontWeight: 900,
                                      cursor: 'pointer',
                                      lineHeight: 1
                                    }}
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            );
                          })}
                      </div>
                    )}
                  </div>
                );
              })()}
              
              {extraServices.map((ex, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button 
                      onClick={() => removeExtraService(idx)}
                      style={{ color: '#ef4444', border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontSize: '1rem' }}
                    >×</button>
                    <span style={{ fontSize: '0.8rem', opacity: 0.7 }}>{ex.name}:</span>
                  </div>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>${Number(ex.price).toFixed(2)}</span>
                </div>
              ))}

              <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)' }}>
                <label style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>AÑADIR OTRO SERVICIO</label>
                <select 
                  onChange={(e) => {
                    const s = dbServices.find(sv => sv.id === e.target.value);
                    if (s) addExtraService(s);
                    e.target.value = "";
                  }}
                  style={{ width: '100%', padding: '0.4rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.75rem' }}
                >
                  <option value="">-- Seleccionar Servicio --</option>
                  {dbServices.filter(s => s.name !== selectedAptForComplete.service).map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({formatServicePrice(s.price, s.price_max)})</option>
                  ))}
                </select>
              </div>

              {/* Extra Store Products Section */}
              <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <label style={{ fontSize: '0.68rem', fontWeight: 900, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.35rem', margin: 0 }}>
                    <ShoppingBag size={13} /> AÑADIR PRODUCTO DE TIENDA (VENTA ADICIONAL)
                  </label>
                  {storeProducts.length === 0 && (
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Sin productos con stock</span>
                  )}
                </div>

                {storeProducts.length > 0 && (
                  <select 
                    onChange={(e) => {
                      const p = storeProducts.find(prod => prod.id === e.target.value);
                      if (p) addExtraProduct(p);
                      e.target.value = "";
                    }}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.75rem' }}
                  >
                    <option value="">-- Elegir producto para añadir a la cuenta --</option>
                    {storeProducts.map(p => (
                      <option key={p.id} value={p.id}>
                        🛍️ {p.name} — ${p.price.toFixed(2)} (Stock: {p.currentStock})
                      </option>
                    ))}
                  </select>
                )}

                {extraProducts.length > 0 && (
                  <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {extraProducts.map((p, idx) => (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(245,158,11,0.06)', padding: '0.35rem 0.6rem', borderRadius: '6px', border: '1px solid rgba(245,158,11,0.18)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <button 
                            type="button"
                            onClick={() => removeExtraProduct(idx)}
                            style={{ color: '#ef4444', border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontSize: '1rem', lineHeight: 1 }}
                            title="Eliminar producto"
                          >×</button>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{p.name}</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                            <button
                              type="button"
                              onClick={() => updateExtraProductQty(p.id, -1)}
                              style={{ padding: '0.15rem 0.35rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '3px', color: 'var(--text)', fontSize: '0.7rem', cursor: 'pointer' }}
                            >-</button>
                            <span style={{ fontSize: '0.75rem', fontWeight: 800, minWidth: '16px', textAlign: 'center' }}>{p.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateExtraProductQty(p.id, 1)}
                              style={{ padding: '0.15rem 0.35rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '3px', color: 'var(--text)', fontSize: '0.7rem', cursor: 'pointer' }}
                            >+</button>
                          </div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--primary)', minWidth: '55px', textAlign: 'right' }}>
                            ${(p.price * p.quantity).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                <span style={{ fontSize: '1rem', fontWeight: 800 }}>Total a Cobrar:</span>
                <span style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--primary)' }}>
                  ${(() => {
                    let base = Number.isFinite(mainServiceChargePrice) ? Number(mainServiceChargePrice) : 0;
                    extraServices.forEach(ex => base += Number(ex.price));
                    extraProducts.forEach(ep => base += (Number(ep.price) * ep.quantity));
                    const disc = base * (discountPercent / 100);
                    return (base - disc).toFixed(2);
                  })()}
                </span>
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>Descuento (%):</span>
                <input 
                  type="number" 
                  min="0" 
                  max="100" 
                  value={discountPercent} 
                  onChange={(e) => setDiscountPercent(Math.min(100, Math.max(0, Number(e.target.value))))}
                  style={{ width: '60px', padding: '0.3rem', borderRadius: '4px', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--primary)', textAlign: 'right', fontWeight: 800 }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <button className="btn btn-outline" onClick={() => setShowCompleteModal(false)} style={{ flex: 1 }}>Cerrar</button>
              <button 
                className="btn btn-primary" 
                onClick={finalizeService}
                style={{ flex: 2, fontWeight: 900 }}
              >
                REGISTRAR PAGO
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Upgrade / Upsell Modal */}
      {showUpgradeModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '420px', padding: '2rem', textAlign: 'center', border: '1px solid var(--primary)' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
              <TrendingUp size={32} />
            </div>
            
            <h3 style={{ fontSize: '1.5rem', fontWeight: 900, marginBottom: '0.5rem', letterSpacing: '-0.5px' }}>
              Desbloquea Mi Turno Premium
            </h3>
            
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: '1.5', fontSize: '0.875rem' }}>
              Estás en el <strong style={{ color: 'var(--text)' }}>Plan {subscription?.plan || 'Free'}</strong>. <br/>
              Ingresa tu código de invitación o promoción para activar las funciones avanzadas.
            </p>
            
            <div style={{ marginBottom: '1.5rem' }}>
              <input 
                type="text" 
                placeholder="Ingresa tu código aquí..."
                value={upgradeCode}
                onChange={(e) => setUpgradeCode(e.target.value.toUpperCase())}
                style={{ 
                  width: '100%', 
                  padding: '1rem', 
                  background: 'var(--background)', 
                  border: '2px solid var(--border)', 
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--primary)',
                  fontSize: '1.1rem',
                  fontWeight: 900,
                  textAlign: 'center',
                  textTransform: 'uppercase'
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button 
                className="btn btn-primary" 
                onClick={handleUpgradeWithCode}
                disabled={isUpgrading || !upgradeCode.trim()}
                style={{ width: '100%', padding: '1rem', fontWeight: 900 }}
              >
                {isUpgrading ? 'Validando...' : 'ACTIVAR CÓDIGO'}
              </button>
              
              <button 
                className="btn btn-outline" 
                onClick={() => {
                  setShowUpgradeModal(false);
                  setActiveTab('pricing');
                }}
                style={{ width: '100%', padding: '0.8rem', borderColor: 'var(--primary)', color: 'var(--primary)' }}
              >
                Ver Planes y Precios
              </button>

              <button 
                onClick={() => setShowUpgradeModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', marginTop: '0.5rem' }}
              >
                Cerrar
              </button>
            </div>
            
            <p style={{ marginTop: '1.5rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              ¿No tienes un código? Contacta a soporte para adquirir uno.
            </p>
          </div>
        </div>
      )}

      {/* Pricing Modal */}
      {showPricingModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(15px)', zIndex: 2000, overflowY: 'auto', padding: isMobile ? '1rem' : '4rem 2rem' }}>
          <div style={{ maxWidth: '1400px', margin: '0 auto', position: 'relative' }}>
            <button 
              onClick={() => setShowPricingModal(false)}
              style={{ position: 'absolute', top: isMobile ? '-0.5rem' : '0', right: isMobile ? '0' : '0', background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10 }}
            >
              <X size={24} />
            </button>
            <PricingPlans 
              currentPlan={subscription?.plan || 'Free'} 
              isMobile={isMobile}
              onUpgrade={(p: string) => alert(`¡Próximamente! Estamos habilitando el portal de pagos para el plan ${p}.`)} 
            />
          </div>
        </div>
      )}

      {/* Payment Options Modal */}
      {showPaymentModal && (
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
          zIndex: 2000,
          backdropFilter: 'blur(4px)'
        }}>
          <div className="card animate-scale-in" style={{ maxWidth: '500px', padding: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', position: 'relative' }}>
            <button 
              onClick={() => setShowPaymentModal(false)}
              style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={24} />
            </button>
            
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '60px', height: '60px', borderRadius: '15px', background: 'rgba(245,158,11,0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                <CreditCard size={32} />
              </div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 900 }}>Opciones de Pago Manual</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Tu plan actual: <span style={{ fontWeight: 800, color: 'var(--text)' }}>Plan {subscription?.plan || 'Free'} ($29.99 USD)</span></p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ padding: '1.25rem', background: 'var(--background)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <h4 style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: '0.75rem', textTransform: 'uppercase' }}>Transferencia Bancaria</h4>
                <p style={{ fontWeight: 700, margin: '0 0 0.5rem 0', fontSize: '1.125rem' }}>Banco Regional Universal</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Número de Cuenta:</span>
                  <span style={{ fontWeight: 700 }}>123-456789-00</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Cédula/NIT:</span>
                  <span style={{ fontWeight: 700 }}>800.123.456-1</span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem', background: 'rgba(59,130,246,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid #3b82f6' }}>
                <AlertCircle color="#3b82f6" size={20} />
                <p style={{ fontSize: '0.75rem', color: '#1e40af', margin: 0 }}>
                  Una vez realizado el pago, envía tu comprobante a <span style={{ fontWeight: 800 }}>miturno.me@gmail.com</span> con tu nombre de negocio para la reactivación inmediata.
                </p>
              </div>

              <button onClick={() => setShowPaymentModal(false)} className="btn btn-primary" style={{ width: '100%', padding: '1rem' }}>Entendido, enviaré el comprobante</button>
            </div>
          </div>
        </div>
      )}

      {/* Security PIN Modal */}
      {showPinModal && (
        <div className="modal-overlay" style={{ background: 'rgba(0,0,0,0.85)' }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '360px', padding: '2rem', textAlign: 'center' }}>
            <div style={{ background: 'rgba(245,158,11,0.1)', width: '60px', height: '60px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', color: 'var(--primary)' }}>
              <Lock size={30} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 900, marginBottom: '0.5rem' }}>
              {verifiedPin ? 'Seguridad Requerida' : 'Configurar PIN de Reportes'}
            </h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
              {verifiedPin 
                ? 'Ingresa tu PIN para autorizar esta acción en el historial.' 
                : 'Crea un PIN de 4 dígitos para proteger la edición de tus reportes.'}
            </p>
            
            <input 
              type="password"
              maxLength={4}
              placeholder="0 0 0 0"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              style={{ 
                width: '100%', 
                padding: '1rem', 
                fontSize: '1.5rem', 
                textAlign: 'center', 
                letterSpacing: '1rem', 
                background: 'var(--background)', 
                border: '2px solid var(--border)', 
                borderRadius: 'var(--radius-lg)',
                fontWeight: 900,
                color: 'var(--primary)',
                marginBottom: '1.5rem'
              }}
              autoFocus
            />

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button 
                className="btn btn-outline" 
                style={{ flex: 1 }} 
                onClick={() => {
                  setShowPinModal(false);
                  setPinInput('');
                }}
              >
                Cancelar
              </button>
              <button 
                className="btn btn-primary" 
                style={{ flex: 1 }}
                disabled={pinInput.length < 1}
                onClick={async () => {
                  if (!verifiedPin) {
                    // SETUP PIN
                    localStorage.setItem(`myturn_pin_${tenantId}`, pinInput);
                    setVerifiedPin(pinInput);
                    setPinInput('');
                    alert("PIN configurado correctamente.");
                  } else {
                    // VALIDATE PIN
                    if (pinInput === verifiedPin) {
                      setShowPinModal(false);
                      setPinInput('');
                      if (targetAptAction?.type === 'edit') {
                        setEditingApt(targetAptAction.apt);
                        setShowEditModal(true);
                      } else if (targetAptAction?.type === 'delete') {
                        if (confirm(`¿Seguro que quieres eliminar el registro de ${targetAptAction.apt.clientName}? Esta acción es irreversible.`)) {
                          try {
                            // 1. Delete linked transactions first (FK constraint)
                            await supabase.from('transactions').delete().eq('appointment_id', targetAptAction.apt.id);
                            
                            // 2. Delete appointment
                            const { error } = await supabase.from('appointments').delete().eq('id', targetAptAction.apt.id);
                            
                            if (error) {
                              alert("Error al eliminar: " + error.message);
                            }
                          } catch (err) {
                            console.error("Delete failed:", err);
                            alert("Ocurrió un error inesperado al intentar eliminar el registro.");
                          }
                        }
                        setTargetAptAction(null);
                      }
                    } else {
                      alert("PIN Incorrecto.");
                      setPinInput('');
                    }
                  }
                }}
              >
                {verifiedPin ? 'Verificar' : 'Registrar PIN'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Calendar Appointment Modal */}
      {showScheduleModal && (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '480px', padding: '1.75rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <Calendar size={20} color="var(--primary)" />
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: 0 }}>Agendar Cita en Calendario</h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Programa una cita para cualquier día y hora futura desde el negocio.
                </p>
              </div>
              <button 
                type="button"
                className="btn btn-outline" 
                style={{ padding: '0.35rem', borderRadius: '50%' }} 
                onClick={() => setShowScheduleModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCalendarAppointment} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Selector de Fecha con atajos */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>FECHA DE LA CITA</label>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    <button 
                      type="button"
                      onClick={() => setScheduleData(prev => ({ ...prev, date: getTodayStr() }))}
                      style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem', borderRadius: '4px', border: '1px solid var(--border)', background: scheduleData.date === getTodayStr() ? 'var(--primary)' : 'var(--background)', color: scheduleData.date === getTodayStr() ? 'black' : 'var(--text)', cursor: 'pointer', fontWeight: 700 }}
                    >
                      Hoy
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        const tomorrow = new Date();
                        tomorrow.setDate(tomorrow.getDate() + 1);
                        const tStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
                        setScheduleData(prev => ({ ...prev, date: tStr }));
                      }}
                      style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text)', cursor: 'pointer', fontWeight: 700 }}
                    >
                      Mañana
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        const nextWeek = new Date();
                        nextWeek.setDate(nextWeek.getDate() + 7);
                        const nwStr = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, '0')}-${String(nextWeek.getDate()).padStart(2, '0')}`;
                        setScheduleData(prev => ({ ...prev, date: nwStr }));
                      }}
                      style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text)', cursor: 'pointer', fontWeight: 700 }}
                    >
                      +7 Días
                    </button>
                  </div>
                </div>
                <input 
                  type="date" 
                  min={getTodayStr()}
                  value={scheduleData.date}
                  onChange={(e) => setScheduleData(prev => ({ ...prev, date: e.target.value }))}
                  className="input"
                  style={{ width: '100%', padding: '0.6rem' }}
                  required
                />
              </div>

              {/* Selector de Hora */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>HORA PROGRAMADA</label>
                <TimeInputPicker
                  value={scheduleData.time}
                  onChange={(val) => setScheduleData(prev => ({ ...prev, time: val }))}
                  format={timeFormat}
                />
              </div>

              {/* Nombre del Cliente */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>NOMBRE DEL CLIENTE</label>
                <input 
                  type="text" 
                  placeholder="Ej: Roberto Pérez"
                  value={scheduleData.clientName}
                  onChange={(e) => setScheduleData(prev => ({ ...prev, clientName: e.target.value }))}
                  className="input"
                  style={{ width: '100%', padding: '0.6rem' }}
                  required
                  autoFocus
                />
              </div>

              {/* Teléfono / WhatsApp (Opcional) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Phone size={13} color="#25D366" /> TELÉFONO / WHATSAPP <span style={{ opacity: 0.6, fontWeight: 400 }}>(OPCIONAL)</span>
                </label>
                <input 
                  type="tel" 
                  placeholder="Ej: +1 809 555 1234"
                  value={scheduleData.phone}
                  onChange={(e) => setScheduleData(prev => ({ ...prev, phone: e.target.value }))}
                  className="input"
                  style={{ width: '100%', padding: '0.6rem' }}
                />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  Te permitirá avisarle o enviarle recordatorio por WhatsApp con 1 solo clic.
                </span>
              </div>

              {/* Servicio y Profesional */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>SERVICIO</label>
                  <select 
                    value={scheduleData.service}
                    onChange={(e) => setScheduleData(prev => ({ ...prev, service: e.target.value }))}
                    className="input"
                    style={{ width: '100%', padding: '0.6rem' }}
                    required
                  >
                    {dbServices.length > 0 ? (
                      dbServices.map(s => (
                        <option key={s.id} value={s.name}>
                          {s.name} ({formatServicePrice(s.price, s.price_max)})
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="Corte Clásico">Corte Clásico</option>
                        <option value="Barba Completa">Barba Completa</option>
                        <option value="Corte + Barba">Corte + Barba</option>
                      </>
                    )}
                  </select>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>PROFESIONAL</label>
                  <select 
                    value={scheduleData.staffId || (selectedStaffFilter !== 'all' ? selectedStaffFilter : titularVisibleId || '')}
                    disabled={isStaffPro}
                    onChange={(e) => setScheduleData(prev => ({ ...prev, staffId: e.target.value }))}
                    className="input"
                    style={{ width: '100%', padding: '0.6rem' }}
                  >
                    {visibleServiceStaff.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Notas internas / Observaciones */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>NOTAS U OBSERVACIONES (OPCIONAL)</label>
                <textarea 
                  rows={2}
                  value={scheduleData.adminNotes}
                  placeholder="Ej: Solicitó degradado alto, cliente referido por Juan..."
                  onChange={(e) => setScheduleData(prev => ({ ...prev, adminNotes: e.target.value }))}
                  className="input"
                  style={{ width: '100%', padding: '0.6rem', resize: 'none' }}
                />
              </div>

              {/* Botones de acción */}
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                <button 
                  type="button"
                  className="btn btn-outline" 
                  style={{ flex: 1 }} 
                  onClick={() => setShowScheduleModal(false)}
                  disabled={isSubmittingSchedule}
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="btn btn-primary" 
                  style={{ flex: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontWeight: 900 }}
                  disabled={isSubmittingSchedule}
                >
                  <Check size={18} />
                  {isSubmittingSchedule ? 'Agendando...' : 'Confirmar Cita'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Record Modal (Portal to body so it is always centered without scrolling) */}
      {showEditModal && editingApt && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setShowEditModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            overflowY: 'auto',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card animate-scale-in"
            style={{
              width: '100%',
              maxWidth: '430px',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: '1.35rem',
              borderRadius: '18px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 900, margin: 0 }}>Editar Cita / Hora</h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border)', color: 'var(--text-muted)', width: '30px', height: '30px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={15} />
              </button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)' }}>CLIENTE</label>
                <input 
                  type="text" 
                  value={editingApt.clientName}
                  onChange={(e) => setEditingApt({...editingApt, clientName: e.target.value})}
                  className="input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)' }}>FECHA</label>
                  <input 
                    type="date" 
                    value={editingApt.date}
                    onChange={(e) => setEditingApt({...editingApt, date: e.target.value})}
                    className="input"
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary)' }}>HORA ({timeFormat === '12h' ? '12h AM/PM' : '24h'})</label>
                  <TimeInputPicker
                    value={editingApt.time}
                    onChange={(val) => setEditingApt({ ...editingApt, time: val })}
                    format={timeFormat}
                    compact
                  />
                </div>
              </div>

              {/* Suggested open slots for the chosen date (super handy when relocating overdue turns) */}
              {(() => {
                if (!editingApt.date || weeksSchedule.length === 0) return null;
                if (isDateFullyBlocked(tenantLunchBreak, editingApt.date, editingApt.staffId)) {
                  return (
                    <div style={{ fontSize: '0.73rem', color: '#fca5a5', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', padding: '0.5rem 0.65rem', borderRadius: '8px' }}>
                      ⛔ Esta fecha está marcada como bloqueada / día libre completo.
                    </div>
                  );
                }
                const normalizeDay = (s: string) => (s || '').toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const dt = new Date(`${editingApt.date}T00:00:00`);
                const dayName = dt.toLocaleDateString('es-ES', { weekday: 'long' });
                const daySched = weeksSchedule.find((s) => normalizeDay(s.day) === normalizeDay(dayName));
                if (!daySched || !daySched.isOpen || !daySched.hours) return null;

                const { start: sStr, end: eStr } = splitHoursRange(daySched.hours);
                const [sh, sm] = sStr.split(':').map(Number);
                const [eh, em] = eStr.split(':').map(Number);
                if ([sh, sm, eh, em].some(Number.isNaN)) return null;

                const svcObj = dbServices.find((s) => s.name === editingApt.service);
                const stepMin = Math.max(15, svcObj?.duration_minutes || editingApt.durationMinutes || 30);
                const nowDate = new Date();
                const isTodayEdit = editingApt.date === getTodayStr();
                const nowTotalMin = nowDate.getHours() * 60 + nowDate.getMinutes();

                const dayBusy = appointments.filter(
                  (a) =>
                    a.id !== editingApt.id &&
                    a.date === editingApt.date &&
                    a.status !== 'cancelled' &&
                    a.status !== 'finished' &&
                    (!editingApt.staffId || !a.staffId || a.staffId === editingApt.staffId)
                );

                const freeSlots: string[] = [];
                for (let cur = sh * 60 + sm; cur + stepMin <= eh * 60 + em; cur += stepMin) {
                  if (isTodayEdit && cur <= nowTotalMin) continue;
                  if (isTimeSlotBlocked(tenantLunchBreak, editingApt.date, cur, cur + stepMin, editingApt.staffId)) continue;
                  const overlaps = dayBusy.some((b) => {
                    const [bh, bm] = (b.time || '00:00').split(':').map(Number);
                    const bStart = bh * 60 + bm;
                    const bEnd = bStart + (b.durationMinutes || 30);
                    return bStart < cur + stepMin && bEnd > cur;
                  });
                  if (!overlaps) {
                    freeSlots.push(`${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')}`);
                  }
                }

                if (freeSlots.length === 0) return null;

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <label style={{ fontSize: '0.68rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase' }}>
                      Espacios disponibles sugeridos (toca uno)
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: '96px', overflowY: 'auto' }}>
                      {freeSlots.slice(0, 12).map((slot) => {
                        const selected = editingApt.time === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setEditingApt({ ...editingApt, time: slot })}
                            style={{
                              padding: '0.28rem 0.55rem',
                              borderRadius: '8px',
                              border: selected ? '1.5px solid var(--primary)' : '1px solid rgba(16,185,129,0.4)',
                              background: selected ? 'var(--primary)' : 'rgba(16,185,129,0.1)',
                              color: selected ? '#000' : '#34d399',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            {formatTimeDisplay(slot, timeFormat)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)' }}>SERVICIO</label>
                <select 
                  value={editingApt.service}
                  onChange={(e) => setEditingApt({...editingApt, service: e.target.value})}
                  className="input"
                >
                  {dbServices.map(s => <option key={s.id} value={s.name}>{s.name} - {formatServicePrice(s.price, s.price_max)}</option>)}
                </select>
              </div>

              {staff.filter((s) => s.accessRole !== 'receptionist').length > 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)' }}>PROFESIONAL</label>
                  <select
                    value={editingApt.staffId || ''}
                    onChange={(e) => setEditingApt({ ...editingApt, staffId: e.target.value || undefined })}
                    className="input"
                  >
                    <option value="">Cualquiera / Sin asignar</option>
                    {staff.filter((s) => s.accessRole !== 'receptionist').map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <label style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)' }}>NOTAS INTERNAS / ADELANTOS</label>
                <textarea 
                  rows={2}
                  value={editingApt.adminNotes || ''}
                  placeholder="Ej: Dejó $10 de adelanto. Quiere corte clásico..."
                  onChange={(e) => setEditingApt({...editingApt, adminNotes: e.target.value})}
                  className="input"
                  style={{ resize: 'none' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.35rem' }}>
              <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowEditModal(false)}>Cancelar</button>
              <button 
                type="button"
                className="btn btn-primary" 
                style={{ flex: 1, fontWeight: 800 }}
                onClick={async () => {
                  try {
                    const aptDate = new Date(`${editingApt.date}T${editingApt.time}:00`);
                    const selectedServiceObj = dbServices.find(s => s.name === editingApt.service);
                    
                    const updatePayload: any = {
                      client_name: editingApt.clientName,
                      date_time: aptDate.toISOString(),
                      admin_notes: editingApt.adminNotes || null,
                      staff_id: editingApt.staffId || null,
                    };
                    if (selectedServiceObj?.id) {
                      updatePayload.service_id = selectedServiceObj.id;
                    }

                    const { error } = await supabase.from('appointments').update(updatePayload).eq('id', editingApt.id);

                    if (!error) {
                      setAppointments((prev) =>
                        prev
                          .map((a) =>
                            a.id === editingApt.id
                              ? {
                                  ...a,
                                  clientName: editingApt.clientName,
                                  service: editingApt.service,
                                  date: editingApt.date,
                                  time: editingApt.time,
                                  staffId: editingApt.staffId || undefined,
                                  adminNotes: editingApt.adminNotes,
                                }
                              : a
                          )
                          .sort((a, b) => {
                            if (a.status === 'attending' && b.status !== 'attending') return -1;
                            if (b.status === 'attending' && a.status !== 'attending') return 1;
                            return `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`);
                          })
                      );
                      setShowEditModal(false);
                      setTargetAptAction(null);
                      setEditingApt(null);
                    } else {
                      alert("Error al actualizar: " + error.message);
                    }
                  } catch (err) {
                    console.error("Update error:", err);
                    alert("Error al actualizar la cita.");
                  }
                }}
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showReceiptModal && lastProcessedTx && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100dvh', background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', overflowY: 'auto', zIndex: 99999 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '320px', maxHeight: '92dvh', overflowY: 'auto', padding: 0, background: 'white', color: 'black', margin: 'auto' }}>
            {/* Contenido imprimible - Optimizado para Térmica y A4 */}
            <div className="print-only" style={{ padding: '0', background: 'white', color: 'black' }}>
              <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                {logoUrl ? (
                  <img src={logoUrl} alt={businessName} style={{ height: '50px', objectFit: 'contain', marginBottom: '0.5rem' }} />
                ) : (
                  <div style={{ fontSize: '1.2rem', fontWeight: 900, textTransform: 'uppercase', marginBottom: '0.5rem' }}>{businessName}</div>
                )}
                <h3 style={{ fontSize: '1.1rem', fontWeight: 900, margin: '0' }}>{businessName}</h3>
                <div style={{ fontSize: '0.8rem', fontWeight: 900, borderTop: '1px solid black', borderBottom: '1px solid black', margin: '0.5rem 0', padding: '2px 0' }}>COMPROBANTE DE PAGO</div>
                <div style={{ fontSize: '0.7rem' }}>{new Date().toLocaleString()}</div>
              </div>

              <div style={{ borderBottom: '1px dashed black', padding: '0.5rem 0', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                  <span style={{ fontSize: '0.8rem' }}>CLIENTE:</span>
                  <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>{lastProcessedTx.clientName}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                  <span style={{ fontSize: '0.8rem' }}>SERVICIO:</span>
                  <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>{lastProcessedTx.description}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', borderTop: '1px solid black', paddingTop: '0.3rem' }}>
                  <span style={{ fontWeight: 900, fontSize: '1rem' }}>TOTAL:</span>
                  <span style={{ fontWeight: 900, fontSize: '1.2rem' }}>${lastProcessedTx.amount.toFixed(2)}</span>
                </div>
              </div>

              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <p style={{ fontSize: '0.75rem', fontWeight: 800 }}>¡Gracias por visitarnos!</p>
                <p style={{ fontSize: '0.6rem', marginTop: '0.5rem' }}>ID: #TX-{lastProcessedTx.id.slice(0, 8)}</p>
              </div>
            </div>

            {/* Controles del Modal - No se imprimen */}
            <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1.5rem', padding: '1.5rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button 
                  className="btn" 
                  style={{ 
                    flex: 1, 
                    backgroundColor: '#000000', 
                    color: '#ffffff', 
                    fontWeight: '900', 
                    padding: '1rem',
                    border: '3px solid #000000',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'block'
                  }} 
                  onClick={() => setShowReceiptModal(false)}
                >
                  CERRAR
                </button>
                <button 
                  className="btn" 
                  style={{ 
                    flex: 1, 
                    backgroundColor: 'var(--primary)', 
                    color: '#000000', 
                    fontWeight: '900',
                    padding: '1rem',
                    border: '3px solid #000000',
                    borderRadius: '8px',
                    cursor: 'pointer'
                  }} 
                  onClick={() => window.print()}
                >
                  <Printer size={18} /> IMPRIMIR 
                </button>
              </div>
              
              <button 
                className="btn" 
                style={{ 
                  width: '100%', 
                  background: '#25D366', 
                  color: 'white', 
                  fontWeight: '900', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  gap: '0.5rem',
                  padding: '1rem',
                  borderRadius: '8px'
                }}
                onClick={() => {
                  if (!lastProcessedTx) return;
                  const phone = lastProcessedTx.clientPhone?.replace(/\D/g, '') || '';
                  const biz = businessName && businessName !== 'Cargando...' ? businessName : 'nuestro negocio';
                  let message = '';
                  if (lastProcessedTx.method === 'credito') {
                    message = encodeURIComponent(`📄 *COMPROBANTE DE SERVICIO A CRÉDITO (FIADO) - ${biz}*\n\n` + 
                      `*Cliente:* ${lastProcessedTx.clientName}\n` +
                      `*Servicio:* ${lastProcessedTx.description}\n` +
                      `*Monto a Pagar:* $${lastProcessedTx.amount.toFixed(2)}\n` +
                      (lastProcessedTx.creditNotes ? `*Compromiso:* ${lastProcessedTx.creditNotes}\n` : '') +
                      `\nRegistrado en tu libreta de cuenta. ¡Muchas gracias por tu preferencia y confianza! 💈`);
                  } else {
                    message = encodeURIComponent(`📄 *RECIBO DE PAGO - ${biz}*\n\n` + 
                      `*Cliente:* ${lastProcessedTx.clientName}\n` +
                      `*Servicio:* ${lastProcessedTx.description}\n` +
                      `*Total Pagado:* $${lastProcessedTx.amount.toFixed(2)}\n\n` +
                      `¡Gracias por su preferencia! ✨`);
                  }
                  window.open(`https://wa.me/${phone}?text=${message}`, '_blank');
                }}
              >
                <Share2 size={18} /> WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
      {showSupportModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
          <div className="card animate-scale-in" style={{ width: '100%', maxWidth: '400px', padding: '2rem' }}>
            <header style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ width: '56px', height: '56px', background: 'rgba(59,130,246,0.1)', color: '#3b82f6', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                <LifeBuoy size={28} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>Centro de Soporte</h3>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>¿En qué podemos ayudarte hoy?</p>
            </header>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'block' }}>Categoría del Reporte</label>
                <select 
                  value={supportTicket.category} 
                  onChange={(e) => setSupportTicket({...supportTicket, category: e.target.value})}
                  style={{ width: '100%', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', fontWeight: 600 }}
                >
                  <option value="Avería">🛠️ Avería / Error</option>
                  <option value="Reporte">📊 Reporte / Datos</option>
                  <option value="Sugerencia">💡 Sugerencia</option>
                  <option value="Otro">❓ Otro</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'block' }}>Mensaje / Detalles</label>
                <textarea 
                  value={supportTicket.message}
                  onChange={(e) => setSupportTicket({...supportTicket, message: e.target.value})}
                  placeholder="Describe aquí lo que sucede..."
                  style={{ width: '100%', height: '120px', padding: '0.75rem', background: 'var(--background)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)', resize: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button onClick={() => setShowSupportModal(false)} className="btn btn-outline" style={{ flex: 1 }}>Cerrar</button>
                <button 
                  onClick={handleSendTicket} 
                  className="btn btn-primary" 
                  disabled={isSubmittingTicket}
                  style={{ flex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                >
                  {isSubmittingTicket ? 'Enviando...' : <><Send size={16} /> Enviar Ticket</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </>,
      document.body
    )}

    <BusinessOnboardingTour
      isOpen={showOnboardingTour}
      onClose={() => setShowOnboardingTour(false)}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      businessName={businessName}
      shareUrl={shareUrl}
      onOpenShareModal={() => setShowShareModal(true)}
    />
    </>
  );
};
