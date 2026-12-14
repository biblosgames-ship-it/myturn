import React, { useState } from 'react';
import {
  Users,
  Plus,
  X,
  Briefcase,
  Trash2,
  Lock,
  Camera,
  Mail,
  ShieldCheck,
  Copy,
  Check,
  Edit3,
  UserCheck,
  MessageCircle
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { StaffMember } from './FinanceManagement';

interface StaffProps {
  staff: StaffMember[];
  setStaff: React.Dispatch<React.SetStateAction<StaffMember[]>>;
  plan: string;
  tenantId: string;
}

const getPlanCapabilities = (planName: string) => {
  const normalized = (planName || '').toLowerCase();
  if (
    normalized.includes('multi') ||
    normalized.includes('enterprise') ||
    normalized.includes('equipo')
  ) {
    return { maxStaff: 'Unlimited', isMulti: true };
  }
  return { maxStaff: 1, isMulti: false };
};

export const StaffManagement: React.FC<StaffProps> = ({ staff, setStaff, plan, tenantId }) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [newStaff, setNewStaff] = useState<Partial<StaffMember>>({
    name: '',
    role: 'Especialista',
    commission: 50,
    imageUrl: '',
    email: '',
    accessRole: 'professional',
    compensationType: 'percentage'
  });

  const caps = getPlanCapabilities(plan);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tenantId) return;

    if (file.size > 500 * 1024) {
      alert('Imagen demasiado pesada. El límite es de 500 KB para asegurar una carga rápida.');
      return;
    }

    setIsUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${tenantId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('staff-avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('staff-avatars')
        .getPublicUrl(filePath);

      setNewStaff((prev) => ({ ...prev, imageUrl: publicUrl }));
    } catch (err) {
      console.error(err);
      alert('Error al subir la imagen.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaff.name?.trim()) return;

    const maxStaff = caps.maxStaff === 'Unlimited' ? Infinity : Number(caps.maxStaff);
    if (staff.length >= maxStaff) {
      alert(
        `Límite de Equipo Alcanzado.\n\nTu plan ${plan} permite un máximo de ${caps.maxStaff} profesional(es). Mejora al Plan Multiusuario (RD$400/mes por profesional) para crecer tu equipo.`
      );
      setShowAddModal(false);
      return;
    }

    setIsSaving(true);
    try {
      const cleanEmail = (newStaff.email || '').trim().toLowerCase() || null;
      const accessRole = newStaff.accessRole || 'professional';
      const compensationType: 'percentage' | 'chair_rental' =
        accessRole === 'receptionist' ? 'percentage' : (newStaff.compensationType || 'percentage');
      const fullPayload: any = {
        tenant_id: tenantId,
        name: newStaff.name.trim(),
        role:
          newStaff.role?.trim() ||
          (accessRole === 'receptionist' ? 'Secretaria / Recepción' : 'Especialista'),
        commission_rate:
          accessRole === 'receptionist' || compensationType === 'chair_rental'
            ? 0
            : Number(newStaff.commission || 50),
        image_url: newStaff.imageUrl || '',
        email: cleanEmail,
        access_role: accessRole,
        compensation_type: compensationType
      };

      let { data, error } = await supabase
        .from('staff_members')
        .insert(fullPayload)
        .select()
        .single();

      // Graceful fallback if migration v72 or v62 hasn't been applied yet
      if (
        error &&
        (error.code === 'PGRST204' ||
          error.message?.includes('compensation_type') ||
          error.message?.includes('email') ||
          error.message?.includes('access_role'))
      ) {
        const missingOnlyComp = error.message?.includes('compensation_type');
        const retryPayload = missingOnlyComp
          ? {
              tenant_id: tenantId,
              name: fullPayload.name,
              role: fullPayload.role,
              commission_rate: fullPayload.commission_rate,
              image_url: fullPayload.image_url,
              email: cleanEmail,
              access_role: accessRole
            }
          : {
              tenant_id: tenantId,
              name: fullPayload.name,
              role: fullPayload.role,
              commission_rate: fullPayload.commission_rate,
              image_url: fullPayload.image_url
            };
        const retry = await supabase
          .from('staff_members')
          .insert(retryPayload)
          .select()
          .single();
        data = retry.data;
        error = retry.error;
        if (!error && (compensationType === 'chair_rental' || cleanEmail)) {
          alert(
            'Profesional registrado. Ejecuta la migración supabase_migration_v72_staff_isolation_chair_rental.sql en Supabase para activar el modo Alquiler de Asiento y su privacidad en base de datos.'
          );
        }
      }

      if (data && !error) {
        const s: StaffMember = {
          id: data.id,
          name: data.name,
          role: data.role,
          commission: compensationType === 'chair_rental' ? 0 : (data.commission_rate ?? 50),
          imageUrl: data.image_url || '',
          email: data.email || cleanEmail || undefined,
          userId: data.user_id || undefined,
          accessRole: data.access_role || accessRole,
          compensationType: (data.compensation_type as any) || compensationType
        };
        setStaff((prev) => [...prev, s]);
        setShowAddModal(false);
        setNewStaff({
          name: '',
          role: 'Especialista',
          commission: 50,
          imageUrl: '',
          email: '',
          accessRole: 'professional',
          compensationType: 'percentage'
        });
      } else {
        console.error(error);
        alert('Error al añadir personal. Revisa tu conexión o permisos.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveStaffAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setIsSaving(true);
    try {
      const cleanEmail = (editingStaff.email || '').trim().toLowerCase() || null;
      const accessRole = editingStaff.accessRole || 'professional';
      const compensationType: 'percentage' | 'chair_rental' =
        accessRole === 'receptionist' ? 'percentage' : (editingStaff.compensationType || 'percentage');
      const updatePayload: any = {
        name: editingStaff.name.trim(),
        role: editingStaff.role.trim() || 'Especialista',
        commission_rate:
          accessRole === 'receptionist' || compensationType === 'chair_rental'
            ? 0
            : Number(editingStaff.commission || 50),
        email: cleanEmail,
        access_role: accessRole,
        compensation_type: compensationType
      };

      let { error } = await supabase
        .from('staff_members')
        .update(updatePayload)
        .eq('id', editingStaff.id);

      if (
        error &&
        (error.code === 'PGRST204' ||
          error.message?.includes('compensation_type') ||
          error.message?.includes('email') ||
          error.message?.includes('access_role'))
      ) {
        const missingOnlyComp = error.message?.includes('compensation_type');
        const retry = await supabase
          .from('staff_members')
          .update(
            missingOnlyComp
              ? {
                  name: updatePayload.name,
                  role: updatePayload.role,
                  commission_rate: updatePayload.commission_rate,
                  email: cleanEmail,
                  access_role: accessRole
                }
              : {
                  name: updatePayload.name,
                  role: updatePayload.role,
                  commission_rate: updatePayload.commission_rate
                }
          )
          .eq('id', editingStaff.id);
        error = retry.error;
        if (!error) {
          alert(
            'Datos básicos guardados. Ejecuta supabase_migration_v72_staff_isolation_chair_rental.sql en Supabase para guardar la modalidad de Alquiler de Asiento.'
          );
        }
      }

      if (!error) {
        setStaff((prev) =>
          prev.map((s) =>
            s.id === editingStaff.id
              ? {
                  ...s,
                  name: updatePayload.name,
                  role: updatePayload.role,
                  commission: updatePayload.commission_rate,
                  email: cleanEmail || undefined,
                  accessRole,
                  compensationType
                }
              : s
          )
        );
        setEditingStaff(null);
      } else {
        console.error(error);
        alert('No se pudieron actualizar los datos del miembro.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const updateStaffPhoto = async (staffId: string, file: File) => {
    if (file.size > 500 * 1024) {
      alert('Imagen demasiado pesada. El límite es de 500 KB.');
      return;
    }

    setIsUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${tenantId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('staff-avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('staff-avatars')
        .getPublicUrl(filePath);

      const { error: upError } = await supabase
        .from('staff_members')
        .update({ image_url: publicUrl })
        .eq('id', staffId);
      if (upError) throw upError;

      setStaff((prev) => prev.map((s) => (s.id === staffId ? { ...s, imageUrl: publicUrl } : s)));
      alert('Foto actualizada correctamente.');
    } catch (err) {
      console.error(err);
      alert('Error al actualizar la foto.');
    } finally {
      setIsUploading(false);
    }
  };

  const removeStaff = async (id: string) => {
    if (
      window.confirm(
        '¿Eliminar este miembro del equipo? (Se conservarán sus registros en Supabase si están atados a transacciones pasadas, pero se ocultará de la vista)'
      )
    ) {
      const { error } = await supabase.from('staff_members').delete().eq('id', id);
      if (!error) {
        setStaff((prev) => prev.filter((s) => s.id !== id));
      } else {
        console.error(error);
        alert('Error al intentar eliminar de la nube. Contacta a soporte.');
      }
    }
  };

  const buildInviteMessage = (member: StaffMember) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.miturno.me';
    const inviteParams = new URLSearchParams({ staff_invite: '1' });
    if (member.email) inviteParams.set('email', member.email.trim().toLowerCase());
    const loginUrl = `${origin}/?${inviteParams.toString()}`;
    const roleDesc =
      member.accessRole === 'receptionist'
        ? 'Secretaria / Recepción (gestión de turnos del equipo)'
        : 'Profesional (tu propia cola, agenda y perfil)';
    return `Hola ${member.name}, ya tienes acceso en Mi Turno como ${roleDesc}.\n\n1. Entra directamente aquí: ${loginUrl}\n2. Toca "Entrar con Google" (o crea tu contraseña por primera vez) usando tu correo: ${member.email || '(tu correo registrado)'}\n3. Se abrirá automáticamente tu panel de trabajo.`;
  };

  const copyInviteInstructions = async (member: StaffMember) => {
    const text = buildInviteMessage(member);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(member.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      alert(text);
    }
  };

  const shareInviteViaWhatsApp = (member: StaffMember) => {
    const text = buildInviteMessage(member);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const toggleStaffAvailability = async (member: StaffMember) => {
    const nextActive = member.isActive === false;
    setStaff((prev) => prev.map((s) => (s.id === member.id ? { ...s, isActive: nextActive } : s)));
    const { error } = await supabase
      .from('staff_members')
      .update({ is_active: nextActive })
      .eq('id', member.id);
    if (error) {
      console.error('Error actualizando disponibilidad:', error);
      setStaff((prev) => prev.map((s) => (s.id === member.id ? { ...s, isActive: !nextActive } : s)));
      alert('No se pudo actualizar la disponibilidad. Verifica que la migración v62 esté aplicada en Supabase.');
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <Users size={24} color="var(--primary)" /> Equipo y Accesos
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0.25rem 0 0 0' }}>
            Asigna un correo a cada profesional o secretaria para que acceda desde su propio celular sin usar la cuenta del administrador.
          </p>
        </div>

        {!caps.isMulti && staff.length >= 1 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(245,158,11,0.1)', padding: '0.45rem 0.85rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--primary)' }}>
            <Lock size={14} color="var(--primary)" />
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary)' }}>PLAN MULTIUSUARIO</span>
          </div>
        ) : (
          <button
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
            style={{ display: 'flex', gap: '0.5rem', fontWeight: 800 }}
          >
            <Plus size={18} /> Añadir Miembro
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
        {staff.map((s) => {
          const isReceptionist = s.accessRole === 'receptionist';
          return (
            <div
              key={s.id}
              className="card"
              style={{
                padding: '1.35rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.9rem',
                border: isReceptionist ? '1px solid rgba(139,92,246,0.45)' : '1px solid var(--border)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '0.9rem', alignItems: 'center', minWidth: 0 }}>
                  <div style={{ position: 'relative', width: '54px', height: '54px', cursor: 'pointer', flexShrink: 0 }}>
                    <label htmlFor={`edit-photo-${s.id}`} style={{ cursor: 'pointer' }}>
                      <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'var(--primary)', color: 'black', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.2rem', overflow: 'hidden', border: '2px solid var(--border)' }}>
                        {s.imageUrl ? (
                          <img src={s.imageUrl} alt={s.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          s.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div style={{ position: 'absolute', bottom: -2, right: -2, background: 'var(--primary)', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--surface)' }}>
                        <Camera size={10} color="black" />
                      </div>
                      <input
                        id={`edit-photo-${s.id}`}
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) updateStaffPhoto(s.id, file);
                        }}
                      />
                    </label>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.name}
                    </h4>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0.1rem 0' }}>{s.role}</p>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '0.12rem 0.45rem',
                        borderRadius: '999px',
                        background: isReceptionist ? 'rgba(139,92,246,0.16)' : 'rgba(245,158,11,0.14)',
                        color: isReceptionist ? '#c4b5fd' : 'var(--primary)'
                      }}
                    >
                      {isReceptionist ? <ShieldCheck size={11} /> : <Briefcase size={11} />}
                      {isReceptionist ? 'Secretaria / Recepción' : 'Profesional'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  <button
                    onClick={() => setEditingStaff({ ...s })}
                    style={{ background: 'var(--surface-hover)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text)', cursor: 'pointer', padding: '0.35rem' }}
                    title="Editar datos y acceso"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    onClick={() => removeStaff(s.id)}
                    style={{ background: 'none', border: 'none', color: 'rgba(239,68,68,0.75)', cursor: 'pointer', padding: '0.35rem' }}
                    title="Eliminar"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Active / Available Status Toggle */}
              {!isReceptionist && (
                <button
                  type="button"
                  onClick={() => toggleStaffAvailability(s)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.55rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: s.isActive !== false ? '1px solid rgba(16,185,129,0.45)' : '1px solid rgba(239,68,68,0.4)',
                    background: s.isActive !== false ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.08)',
                    color: s.isActive !== false ? '#34d399' : '#f87171',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                  title="Toca para activar o desactivar la disponibilidad de este profesional"
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: s.isActive !== false ? '#10b981' : '#ef4444',
                      }}
                    />
                    {s.isActive !== false ? 'Activo • Disponible para clientes' : 'Inactivo • No disponible hoy'}
                  </span>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      padding: '0.12rem 0.45rem',
                      borderRadius: '999px',
                      background: 'rgba(0,0,0,0.22)',
                      color: 'inherit',
                    }}
                  >
                    {s.isActive !== false ? 'Desactivar' : 'Activar'}
                  </span>
                </button>
              )}

              {/* Independent Login Access Box */}
              <div
                style={{
                  background: 'var(--surface-hover)',
                  padding: '0.7rem 0.8rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.65rem', fontWeight: 800, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Mail size={11} /> ACCESO PROPIO
                  </span>
                  {s.userId ? (
                    <span style={{ fontSize: '0.64rem', fontWeight: 800, color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                      <UserCheck size={11} /> Vinculado
                    </span>
                  ) : s.email ? (
                    <span style={{ fontSize: '0.64rem', fontWeight: 800, color: '#fbbf24' }}>Pendiente de ingreso</span>
                  ) : (
                    <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>Sin correo asignado</span>
                  )}
                </div>

                {s.email ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                      {s.email}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => shareInviteViaWhatsApp(s)}
                        title="Enviar invitación por WhatsApp"
                        style={{
                          background: 'rgba(34,197,94,0.14)',
                          border: '1px solid rgba(34,197,94,0.4)',
                          borderRadius: '7px',
                          color: '#4ade80',
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          padding: '0.25rem 0.45rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.22rem',
                        }}
                      >
                        <MessageCircle size={11} /> WA
                      </button>
                      <button
                        type="button"
                        onClick={() => copyInviteInstructions(s)}
                        style={{
                          background: copiedId === s.id ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.06)',
                          border: '1px solid var(--border)',
                          borderRadius: '7px',
                          color: copiedId === s.id ? '#34d399' : 'var(--text)',
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          padding: '0.25rem 0.5rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                        }}
                      >
                        {copiedId === s.id ? <Check size={11} /> : <Copy size={11} />}
                        {copiedId === s.id ? 'Copiado' : 'Invitar'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingStaff({ ...s })}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--primary)',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      textAlign: 'left',
                      cursor: 'pointer',
                      textDecoration: 'underline'
                    }}
                  >
                    + Asignar correo para que entre a su perfil
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {!isReceptionist && (
                  <div style={{ flex: 1, background: s.compensationType === 'chair_rental' ? 'rgba(99,102,241,0.1)' : 'var(--surface-hover)', border: s.compensationType === 'chair_rental' ? '1px solid rgba(99,102,241,0.35)' : 'none', padding: '0.65rem 0.75rem', borderRadius: 'var(--radius-sm)' }}>
                    {s.compensationType === 'chair_rental' ? (
                      <>
                        <span style={{ fontSize: '0.62rem', fontWeight: 800, color: '#a5b4fc' }}>MODALIDAD</span>
                        <p style={{ fontSize: '0.84rem', fontWeight: 900, margin: '0.1rem 0 0', color: '#c7d2fe' }}>🪑 Alquiler de Asiento</p>
                      </>
                    ) : (
                      <>
                        <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)' }}>POR PORCENTAJE</span>
                        <p style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--success)' }}>{s.commission}%</p>
                      </>
                    )}
                  </div>
                )}
                <div style={{ flex: 1, background: 'var(--surface-hover)', padding: '0.65rem 0.75rem', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 800, color: isReceptionist ? '#c4b5fd' : s.compensationType === 'chair_rental' ? '#a5b4fc' : 'var(--primary)' }}>
                    {isReceptionist ? 'GESTIÓN DE TURNOS' : s.compensationType === 'chair_rental' ? '🔒 PRIVADO (NO VISIBLE)' : 'ACTIVO EN COLA'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add New Team Member Modal */}
      {showAddModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <form onSubmit={handleAddStaff} className="card animate-fade-in" style={{ width: '100%', maxWidth: '440px', maxHeight: '90vh', overflowY: 'auto', padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Nuevo Miembro del Equipo</h3>
              <button type="button" onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={22} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                  TIPO DE ACCESO EN LA APP
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setNewStaff((p) => ({ ...p, accessRole: 'professional', role: p.role === 'Secretaria / Recepción' ? 'Especialista' : p.role }))}
                    style={{
                      padding: '0.65rem 0.5rem',
                      borderRadius: 'var(--radius-sm)',
                      border: newStaff.accessRole !== 'receptionist' ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                      background: newStaff.accessRole !== 'receptionist' ? 'rgba(245,158,11,0.12)' : 'var(--background)',
                      color: newStaff.accessRole !== 'receptionist' ? 'var(--primary)' : 'var(--text-muted)',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Profesional
                    <div style={{ fontSize: '0.62rem', fontWeight: 500, opacity: 0.85, marginTop: '2px' }}>Maneja su propia cola y perfil</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewStaff((p) => ({ ...p, accessRole: 'receptionist', role: 'Secretaria / Recepción' }))}
                    style={{
                      padding: '0.65rem 0.5rem',
                      borderRadius: 'var(--radius-sm)',
                      border: newStaff.accessRole === 'receptionist' ? '1.5px solid #8b5cf6' : '1px solid var(--border)',
                      background: newStaff.accessRole === 'receptionist' ? 'rgba(139,92,246,0.14)' : 'var(--background)',
                      color: newStaff.accessRole === 'receptionist' ? '#c4b5fd' : 'var(--text-muted)',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Secretaria / Recepción
                    <div style={{ fontSize: '0.62rem', fontWeight: 500, opacity: 0.85, marginTop: '2px' }}>Gestiona turnos de todo el equipo</div>
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>NOMBRE COMPLETO</label>
                <input
                  type="text"
                  required
                  value={newStaff.name || ''}
                  onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  placeholder="Ej: David Ruiz"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                  CORREO PARA ACCESO PROPIO (OPCIONAL)
                </label>
                <input
                  type="email"
                  value={newStaff.email || ''}
                  onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  placeholder="Ej: david@gmail.com (entrará directo con este correo)"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>ESPECIALIDAD / TÍTULO</label>
                <input
                  type="text"
                  value={newStaff.role || ''}
                  onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  placeholder="Ej: Especialista Senior"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>FOTO</label>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'var(--background)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                    {newStaff.imageUrl ? (
                      <img src={newStaff.imageUrl} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <Briefcase size={22} color="var(--text-muted)" />
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <input type="file" accept="image/*" onChange={handleFileUpload} style={{ display: 'none' }} id="staff-photo-upload" />
                    <label htmlFor="staff-photo-upload" className="btn btn-outline" style={{ width: '100%', fontSize: '0.75rem', padding: '0.5rem', cursor: isUploading ? 'wait' : 'pointer' }}>
                      {isUploading ? 'Subiendo...' : 'Subir desde Dispositivo'}
                    </label>
                  </div>
                </div>
              </div>

              {newStaff.accessRole !== 'receptionist' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                      MODALIDAD DE TRABAJO
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setNewStaff((p) => ({ ...p, compensationType: 'percentage', commission: p.commission || 50 }))}
                        style={{
                          padding: '0.65rem 0.5rem',
                          borderRadius: 'var(--radius-sm)',
                          border: (newStaff.compensationType || 'percentage') === 'percentage' ? '1.5px solid var(--success)' : '1px solid var(--border)',
                          background: (newStaff.compensationType || 'percentage') === 'percentage' ? 'rgba(16,185,129,0.12)' : 'var(--background)',
                          color: (newStaff.compensationType || 'percentage') === 'percentage' ? '#34d399' : 'var(--text-muted)',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        📊 Por Porcentaje
                        <div style={{ fontSize: '0.62rem', fontWeight: 500, opacity: 0.85, marginTop: '2px' }}>Titular ve cola, agenda y finanzas</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewStaff((p) => ({ ...p, compensationType: 'chair_rental', commission: 0 }))}
                        style={{
                          padding: '0.65rem 0.5rem',
                          borderRadius: 'var(--radius-sm)',
                          border: newStaff.compensationType === 'chair_rental' ? '1.5px solid #818cf8' : '1px solid var(--border)',
                          background: newStaff.compensationType === 'chair_rental' ? 'rgba(99,102,241,0.14)' : 'var(--background)',
                          color: newStaff.compensationType === 'chair_rental' ? '#c7d2fe' : 'var(--text-muted)',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        🪑 Alquiler de Asiento
                        <div style={{ fontSize: '0.62rem', fontWeight: 500, opacity: 0.85, marginTop: '2px' }}>Cola, agenda y finanzas privadas</div>
                      </button>
                    </div>
                  </div>

                  {(newStaff.compensationType || 'percentage') === 'percentage' ? (
                    <div>
                      <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>PORCENTAJE DE COMISIÓN (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={newStaff.commission ?? 50}
                        onChange={(e) => setNewStaff({ ...newStaff, commission: Number(e.target.value) })}
                        style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                      />
                    </div>
                  ) : (
                    <div style={{ padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.3)', fontSize: '0.74rem', color: '#c7d2fe', lineHeight: 1.4 }}>
                      🔒 <strong>Modo Alquiler de Asiento:</strong> este profesional gestionará su propia cola, calendario, finanzas y reportes de forma privada. El titular no podrá ver sus clientes ni sus reportes.
                    </div>
                  )}
                </div>
              )}
            </div>

            <button type="submit" disabled={isSaving} className="btn btn-primary" style={{ width: '100%', marginTop: '1.5rem', padding: '0.9rem', fontWeight: 800 }}>
              {isSaving ? 'Guardando...' : 'Registrar en Equipo'}
            </button>
          </form>
        </div>
      )}

      {/* Edit Existing Staff Access & Details Modal */}
      {editingStaff && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <form onSubmit={handleSaveStaffAccess} className="card animate-fade-in" style={{ width: '100%', maxWidth: '420px', padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>Editar Miembro y Acceso</h3>
              <button type="button" onClick={() => setEditingStaff(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>TIPO DE ACCESO</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setEditingStaff((p) => (p ? { ...p, accessRole: 'professional' } : p))}
                    style={{
                      padding: '0.55rem',
                      borderRadius: 'var(--radius-sm)',
                      border: editingStaff.accessRole !== 'receptionist' ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                      background: editingStaff.accessRole !== 'receptionist' ? 'rgba(245,158,11,0.12)' : 'var(--background)',
                      color: editingStaff.accessRole !== 'receptionist' ? 'var(--primary)' : 'var(--text-muted)',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Profesional
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStaff((p) => (p ? { ...p, accessRole: 'receptionist' } : p))}
                    style={{
                      padding: '0.55rem',
                      borderRadius: 'var(--radius-sm)',
                      border: editingStaff.accessRole === 'receptionist' ? '1.5px solid #8b5cf6' : '1px solid var(--border)',
                      background: editingStaff.accessRole === 'receptionist' ? 'rgba(139,92,246,0.14)' : 'var(--background)',
                      color: editingStaff.accessRole === 'receptionist' ? '#c4b5fd' : 'var(--text-muted)',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Secretaria / Recepción
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>NOMBRE</label>
                <input
                  type="text"
                  required
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>CORREO DE ACCESO</label>
                <input
                  type="email"
                  value={editingStaff.email || ''}
                  onChange={(e) => setEditingStaff({ ...editingStaff, email: e.target.value })}
                  placeholder="correo@ejemplo.com"
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>ESPECIALIDAD / TÍTULO</label>
                <input
                  type="text"
                  value={editingStaff.role}
                  onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value })}
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              </div>

              {editingStaff.accessRole !== 'receptionist' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>MODALIDAD DE TRABAJO</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setEditingStaff((p) => (p ? { ...p, compensationType: 'percentage', commission: p.commission || 50 } : p))}
                        style={{
                          padding: '0.55rem',
                          borderRadius: 'var(--radius-sm)',
                          border: (editingStaff.compensationType || 'percentage') === 'percentage' ? '1.5px solid var(--success)' : '1px solid var(--border)',
                          background: (editingStaff.compensationType || 'percentage') === 'percentage' ? 'rgba(16,185,129,0.12)' : 'var(--background)',
                          color: (editingStaff.compensationType || 'percentage') === 'percentage' ? '#34d399' : 'var(--text-muted)',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        📊 Por Porcentaje
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStaff((p) => (p ? { ...p, compensationType: 'chair_rental', commission: 0 } : p))}
                        style={{
                          padding: '0.55rem',
                          borderRadius: 'var(--radius-sm)',
                          border: editingStaff.compensationType === 'chair_rental' ? '1.5px solid #818cf8' : '1px solid var(--border)',
                          background: editingStaff.compensationType === 'chair_rental' ? 'rgba(99,102,241,0.14)' : 'var(--background)',
                          color: editingStaff.compensationType === 'chair_rental' ? '#c7d2fe' : 'var(--text-muted)',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        🪑 Alquiler de Asiento
                      </button>
                    </div>
                  </div>

                  {(editingStaff.compensationType || 'percentage') === 'percentage' ? (
                    <div>
                      <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>PORCENTAJE DE COMISIÓN (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={editingStaff.commission}
                        onChange={(e) => setEditingStaff({ ...editingStaff, commission: Number(e.target.value) })}
                        style={{ width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--background)', border: '1px solid var(--border)', color: 'var(--text)' }}
                      />
                    </div>
                  ) : (
                    <div style={{ padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-sm)', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.3)', fontSize: '0.72rem', color: '#c7d2fe', lineHeight: 1.4 }}>
                      🔒 Modo privado: cola, agenda, finanzas y reportes exclusivos de este profesional.
                    </div>
                  )}
                </div>
              )}
            </div>

            <button type="submit" disabled={isSaving} className="btn btn-primary" style={{ width: '100%', marginTop: '1.5rem', padding: '0.9rem', fontWeight: 800 }}>
              {isSaving ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
