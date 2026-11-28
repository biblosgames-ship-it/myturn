export type NicheIconName =
  | 'Scissors'
  | 'Sparkles'
  | 'Stethoscope'
  | 'Car'
  | 'Dumbbell'
  | 'Briefcase';

export interface StarterService {
  name: string;
  price: number;
  duration: number;
  icon: string;
  enabled?: boolean;
}

export interface BusinessNichePreset {
  id: string;
  label: string;
  shortLabel: string;
  category: string; // Matches ClientUserHub categories
  icon: NicheIconName;
  emoji: string; // Used only for plain-text WhatsApp share messages
  defaultBusinessName: string;
  defaultProfessionalTitle: string;
  defaultSlogan: string;
  painPoint: string;
  services: StarterService[];
}

export const BUSINESS_NICHE_PRESETS: BusinessNichePreset[] = [
  {
    id: 'barberia',
    label: 'Barbería',
    shortLabel: 'Barbería',
    category: 'Belleza',
    icon: 'Scissors',
    emoji: '💈',
    defaultBusinessName: 'Mi Estilo Barber Shop',
    defaultProfessionalTitle: 'Barbero Especialista',
    defaultSlogan: 'Calidad y estilo, sin esperar fila.',
    painPoint: 'Deja de soltar la máquina para contestar "¿tienes hueco hoy?"',
    services: [
      { name: 'Corte Clásico / Fade', price: 500, duration: 30, icon: 'Scissors', enabled: true },
      { name: 'Corte + Barba Completo', price: 750, duration: 45, icon: 'Sparkles', enabled: true },
      { name: 'Corte Especial + Diseño', price: 1000, duration: 60, icon: 'Crown', enabled: true },
      { name: 'Corte de Niño', price: 400, duration: 25, icon: 'Smile', enabled: true }
    ]
  },
  {
    id: 'salon',
    label: 'Salón, Uñas y Estética',
    shortLabel: 'Salón / Uñas',
    category: 'Belleza',
    icon: 'Sparkles',
    emoji: '💅',
    defaultBusinessName: 'Studio Glow Nails & Hair',
    defaultProfessionalTitle: 'Estilista & Especialista',
    defaultSlogan: 'Tu momento de belleza, reservado a tu hora.',
    painPoint: 'Evita empalmes de citas y recordatorios manuales cada mañana.',
    services: [
      { name: 'Manicure Semipermanente', price: 20, duration: 45, icon: 'Sparkles', enabled: true },
      { name: 'Pedicure Spa', price: 25, duration: 50, icon: 'Heart', enabled: true },
      { name: 'Secado y Planchado', price: 22, duration: 45, icon: 'Wind', enabled: true },
      { name: 'Diseño de Cejas', price: 12, duration: 20, icon: 'Brush', enabled: true }
    ]
  },
  {
    id: 'clinica',
    label: 'Clínica y Salud',
    shortLabel: 'Clínica / Salud',
    category: 'Salud / Bienestar',
    icon: 'Stethoscope',
    emoji: '🦷',
    defaultBusinessName: 'Consultorio Dental Sonrisa',
    defaultProfessionalTitle: 'Especialista en Salud',
    defaultSlogan: 'Atención puntual sin salas de espera llenas.',
    painPoint: 'Reduce ausencias y organiza tu agenda clínica sin recepcionista extra.',
    services: [
      { name: 'Consulta de Evaluación', price: 30, duration: 30, icon: 'Stethoscope', enabled: true },
      { name: 'Limpieza / Profilaxis', price: 45, duration: 45, icon: 'Activity', enabled: true },
      { name: 'Control y Seguimiento', price: 20, duration: 20, icon: 'Heart', enabled: true }
    ]
  },
  {
    id: 'vehiculos',
    label: 'Lavado y Taller Auto',
    shortLabel: 'Auto / Taller',
    category: 'Vehículos',
    icon: 'Car',
    emoji: '🚗',
    defaultBusinessName: 'Express Detailing & Wash',
    defaultProfessionalTitle: 'Especialista Automotriz',
    defaultSlogan: 'Tu vehículo listo a tiempo, sin filas interminables.',
    painPoint: 'Organiza entradas de vehículos por estación y avisa cuando esté listo.',
    services: [
      { name: 'Lavado Completo Premium', price: 18, duration: 40, icon: 'Car', enabled: true },
      { name: 'Detailing Interior', price: 45, duration: 90, icon: 'Sparkles', enabled: true },
      { name: 'Cambio de Aceite / Revisión', price: 35, duration: 30, icon: 'Wrench', enabled: true }
    ]
  },
  {
    id: 'fitness',
    label: 'Entrenador / Estudio',
    shortLabel: 'Fitness',
    category: 'Gimnasio',
    icon: 'Dumbbell',
    emoji: '🏋️',
    defaultBusinessName: 'Apex Personal Training',
    defaultProfessionalTitle: 'Entrenador Personal',
    defaultSlogan: 'Reserva tu sesión y entrena con disciplina.',
    painPoint: 'Controla cupos y horarios de tus alumnos sin chats perdidos.',
    services: [
      { name: 'Sesión Personalizada 1 a 1', price: 25, duration: 60, icon: 'Dumbbell', enabled: true },
      { name: 'Evaluación Física Inicial', price: 20, duration: 30, icon: 'Activity', enabled: true },
      { name: 'Clase Semiprivada', price: 15, duration: 60, icon: 'Flame', enabled: true }
    ]
  },
  {
    id: 'profesional',
    label: 'Servicios y Asesorías',
    shortLabel: 'Servicios Pro',
    category: 'Servicios Profesionales',
    icon: 'Briefcase',
    emoji: '💼',
    defaultBusinessName: 'Estudio Pro Consultores',
    defaultProfessionalTitle: 'Consultor Principal',
    defaultSlogan: 'Agenda tu reunión en segundos.',
    painPoint: 'Proyecta imagen seria desde el primer enlace que envías al cliente.',
    services: [
      { name: 'Asesoría 1 a 1 (30 min)', price: 35, duration: 30, icon: 'Briefcase', enabled: true },
      { name: 'Sesión Estratégica (60 min)', price: 65, duration: 60, icon: 'Calculator', enabled: true },
      { name: 'Revisión Rápida', price: 20, duration: 20, icon: 'Clock', enabled: true }
    ]
  }
];

export const slugifyBusinessName = (text: string): string => {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export const getPresetById = (id?: string | null): BusinessNichePreset => {
  return BUSINESS_NICHE_PRESETS.find((p) => p.id === id) || BUSINESS_NICHE_PRESETS[0];
};
