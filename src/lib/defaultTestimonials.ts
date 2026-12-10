export interface PlatformTestimonial {
  id: string;
  title: string;
  comment: string;
  author_name: string;
  author_location: string;
  author_photo_url?: string | null;
  rating: number;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
}

export const DEFAULT_PLATFORM_TESTIMONIALS: PlatformTestimonial[] = [
  {
    id: 'sample-rd-1',
    title: 'La mejor plataforma de reservas',
    comment:
      'Una experiencia increíble, me encanta lo fácil que es reservar mi turno y ver la fila en vivo sin perder tiempo esperando.',
    author_name: 'Carla M.',
    author_location: 'Santo Domingo, Rep. Dom.',
    author_photo_url:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=160&h=160&fit=crop&crop=faces',
    rating: 5,
    is_active: true,
    sort_order: 1
  },
  {
    id: 'sample-rd-2',
    title: 'Una herramienta útil y práctica',
    comment:
      'Mi Turno me facilita la vida en el negocio. Los clientes agendan solos sin escribir por WhatsApp y el orden en caja es otro nivel.',
    author_name: 'Daniel R.',
    author_location: 'Santiago, Rep. Dom.',
    author_photo_url:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=160&h=160&fit=crop&crop=faces',
    rating: 5,
    is_active: true,
    sort_order: 2
  },
  {
    id: 'sample-rd-3',
    title: 'Ideal para encontrar barberías',
    comment:
      'Llevo meses usando Mi Turno y es, con diferencia, la mejor plataforma de reservas que he probado. ¡Totalmente recomendable!',
    author_name: 'Joel P.',
    author_location: 'Punta Cana, Rep. Dom.',
    author_photo_url:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&h=160&fit=crop&crop=faces',
    rating: 5,
    is_active: true,
    sort_order: 3
  },
  {
    id: 'sample-rd-4',
    title: 'Mi opción preferida para cuidarme',
    comment:
      'Es mi aplicación favorita para reservar salón y spa. Me ayuda a descubrir negocios cerca de mí y agendar en segundos.',
    author_name: 'Camila G.',
    author_location: 'La Romana, Rep. Dom.',
    author_photo_url:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=160&h=160&fit=crop&crop=faces',
    rating: 5,
    is_active: true,
    sort_order: 4
  }
];
