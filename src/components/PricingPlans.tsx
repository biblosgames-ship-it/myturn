import React, { useState } from 'react';
import { Check, Zap, Crown, Rocket, ShieldCheck, Star, Building2 } from 'lucide-react';

interface PricingPlansProps {
  currentPlan?: string;
  isMobile?: boolean;
  onUpgrade?: (plan: string) => void;
}

export const PricingPlans: React.FC<PricingPlansProps> = ({ currentPlan = 'Free', isMobile = false, onUpgrade }) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const isAnnual = billingCycle === 'annual';

  const plans = [
    {
      name: 'Free',
      displayName: 'Prueba Gratis',
      price: 'RD$0',
      period: '/ 30 días',
      savingsNote: 'Sin tarjeta ni límite de citas',
      description: 'Un mes completo real con citas ilimitadas para comprobar resultados sin riesgo.',
      icon: <Zap size={24} />,
      color: '#10b981',
      features: [
        'Citas ilimitadas durante 30 días',
        'Tu enlace propio + Cartel QR',
        'Cola en vivo cronometrada y chat',
        'Caja, tienda y reportes incluidos'
      ]
    },
    {
      name: 'Professional',
      displayName: 'Plan Profesional',
      price: isAnnual ? 'RD$5,500' : 'RD$500',
      period: isAnnual ? '/ año' : '/ mes',
      savingsNote: isAnnual ? '1 mes gratis • Ahorras RD$500' : 'O RD$5,500/año (1 mes gratis)',
      popular: true,
      description: 'Primer mes GRATIS. Después, se paga solo con 1 sola cita al mes.',
      icon: <Crown size={24} />,
      color: 'var(--primary)',
      features: [
        '1 Profesional • Citas ilimitadas 24/7',
        'Cola en vivo cronometrada',
        'Gestión de Inventario y Caja',
        'Reportes Financieros y CRM',
        'Cartel QR imprimible PDF y PNG'
      ]
    },
    {
      name: 'Multi-Professional',
      displayName: 'Plan Multiusuario',
      price: isAnnual ? 'RD$4,400' : 'RD$400',
      period: isAnnual ? '/ año por prof.' : '/ mes por prof.',
      savingsNote: isAnnual ? '1 mes gratis • Ahorras RD$400 c/u' : 'O RD$4,400/año c/u (1 mes gratis)',
      description: 'Para negocios con equipo (2+ profesionales), puestos y comisiones automáticas.',
      icon: <Rocket size={24} />,
      color: '#8b5cf6',
      features: [
        'Todo lo del Plan Profesional',
        'Agenda y cola propia por profesional',
        'Comisiones automáticas por profesional',
        'Multi-estaciones de trabajo',
        'Soporte prioritario por WhatsApp'
      ]
    },
    {
      name: 'Multi-Negocios',
      displayName: 'Multi-Sucursales',
      price: 'A medida',
      period: '',
      savingsNote: 'Incluye 1 mes gratis en plan anual',
      description: 'Control total de múltiples sucursales y locales bajo un panel centralizado.',
      icon: <Building2 size={24} />,
      color: '#ec4899',
      features: [
        'Múltiples Sucursales',
        'Panel Centralizado',
        'Reportes Consolidados',
        'Profesionales ilimitados',
        'Soporte dedicado'
      ]
    }
  ];

  return (
    <div className="animate-fade-in" style={{ padding: '1rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2.25rem' }}>
        <h2 style={{ fontSize: '2.5rem', fontWeight: 900, marginBottom: '0.5rem', letterSpacing: '-1px' }}>Planes y Membresías</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', marginBottom: '1.25rem' }}>
          Precios oficiales en Pesos Dominicanos (RD$). Si pagas el año completo, te regalamos 1 mes gratis.
        </p>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.35rem',
            borderRadius: '999px',
            background: 'var(--surface)',
            border: '1px solid var(--border)'
          }}
        >
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            style={{
              padding: '0.5rem 1.15rem',
              borderRadius: '999px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 800,
              background: !isAnnual ? 'var(--primary)' : 'transparent',
              color: !isAnnual ? '#09090b' : 'var(--text-muted)'
            }}
          >
            Mensual
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            style={{
              padding: '0.5rem 1.15rem',
              borderRadius: '999px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: 800,
              background: isAnnual ? 'var(--primary)' : 'transparent',
              color: isAnnual ? '#09090b' : 'var(--text)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            Anual
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 900,
                padding: '0.12rem 0.45rem',
                borderRadius: '999px',
                background: isAnnual ? '#09090b' : 'rgba(16,185,129,0.18)',
                color: '#34d399'
              }}
            >
              1 MES GRATIS
            </span>
          </button>
        </div>
      </div>

      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', 
        gap: isMobile ? '2rem' : '1rem',
        maxWidth: '1600px',
        margin: '0 auto',
        padding: '0 1rem'
      }}>
        {plans.map((plan) => (
          <div 
            key={plan.name}
            className="card"
            style={{ 
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              padding: '2.25rem 1.75rem',
              border: plan.popular ? `2px solid ${plan.color}` : '1px solid var(--border)',
              background: plan.popular ? 'rgba(245,158,11,0.02)' : 'var(--surface)',
              transform: plan.popular && !isMobile ? 'scale(1.03)' : 'none',
              zIndex: plan.popular ? 1 : 0,
              boxShadow: plan.popular ? '0 20px 40px rgba(0,0,0,0.3)' : 'none'
            }}
          >
            {plan.popular && (
              <div style={{ 
                position: 'absolute', 
                top: '-15px', 
                left: '50%', 
                transform: 'translateX(-50%)', 
                background: plan.color, 
                color: 'black', 
                padding: '0.25rem 1rem', 
                borderRadius: 'var(--radius-full)', 
                fontSize: '0.75rem', 
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                whiteSpace: 'nowrap'
              }}>
                <Star size={12} fill="black" /> EL MÁS ELEGIDO
              </div>
            )}

            <div style={{ color: plan.color, marginBottom: '1.25rem' }}>
              {plan.icon}
            </div>
            
            <h3 style={{ fontSize: '1.4rem', fontWeight: 900, margin: 0 }}>{plan.displayName}</h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem', flexWrap: 'wrap', margin: '0.9rem 0 0.35rem' }}>
              <span style={{ fontSize: '2.2rem', fontWeight: 900 }}>{plan.price}</span>
              {plan.period && (
                <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{plan.period}</span>
              )}
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#34d399', marginBottom: '0.85rem' }}>
              {plan.savingsNote}
            </div>
            
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '1.75rem', lineHeight: 1.5, minHeight: '2.75rem' }}>
              {plan.description}
            </p>

            <div style={{ flex: 1, marginBottom: '2rem' }}>
              {plan.features.map((feature, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div style={{ background: 'rgba(16,185,129,0.1)', color: 'var(--success)', padding: '0.2rem', borderRadius: '50%' }}>
                    <Check size={14} />
                  </div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>{feature}</span>
                </div>
              ))}
            </div>

            <button 
              onClick={() => onUpgrade?.(plan.name)}
              className="btn"
              style={{ 
                width: '100%', 
                padding: '1rem', 
                fontWeight: 800,
                fontSize: '0.95rem',
                background: plan.name === currentPlan ? 'var(--surface-hover)' : plan.popular ? plan.color : 'white',
                color: plan.name === currentPlan ? 'var(--text-muted)' : 'black',
                cursor: plan.name === currentPlan ? 'default' : 'pointer'
              }}
              disabled={plan.name === currentPlan}
            >
              {plan.name === currentPlan ? 'TU PLAN ACTUAL' : 'EMPEZAR AHORA'}
            </button>
          </div>
        ))}
      </div>

      <div style={{ marginTop: '4rem', textAlign: 'center', padding: '2rem', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-lg)', border: '1px dashed var(--border)' }}>
        <h4 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '1rem' }}>
          <ShieldCheck size={24} color="var(--success)" style={{ verticalAlign: 'middle', marginRight: '0.5rem' }} /> 
          Transacciones Seguras y Garantizadas
        </h4>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: '600px', margin: '0 auto' }}>
          Próximamente integraremos pasarelas de pago locales (Azul, Carnet) y PayPal/Stripe para mayor comodidad de tu negocio en la República Dominicana.
        </p>
      </div>
    </div>
  );
};
