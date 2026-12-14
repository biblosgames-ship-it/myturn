import React, { useState, useEffect } from 'react';
import { Download, X, Share, PlusSquare, ExternalLink, Smartphone } from 'lucide-react';

interface PwaInstallBannerProps {
  installPrompt: any;
  onTriggerNativeInstall: () => Promise<void> | void;
  guideOpenExternal?: boolean;
  onCloseGuideExternal?: () => void;
}

const DISMISS_KEY = 'miturno_pwa_banner_dismissed_at';
const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export function isAppInstalledStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://')
  );
}

function detectEnvironment() {
  if (typeof navigator === 'undefined') {
    return { isIOS: false, isIOSChrome: false, isAndroid: false, isInAppBrowser: false, isMobile: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOSChrome = isIOS && /CriOS/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isInAppBrowser = /FBAN|FBAV|Instagram|WhatsApp|Line|MicroMessenger|TikTok|BytedanceWebview|wv\)/i.test(ua);
  const isMobile = isIOS || isAndroid || /Mobile/i.test(ua);
  return { isIOS, isIOSChrome, isAndroid, isInAppBrowser, isMobile };
}

export const PwaInstallBanner: React.FC<PwaInstallBannerProps> = ({
  installPrompt,
  onTriggerNativeInstall,
  guideOpenExternal = false,
  onCloseGuideExternal,
}) => {
  const [installed, setInstalled] = useState<boolean>(() => isAppInstalledStandalone());
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || '0');
      return ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
    } catch {
      return false;
    }
  });
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [readyToShow, setReadyToShow] = useState(false);

  const env = detectEnvironment();

  useEffect(() => {
    const onInstalled = () => {
      setInstalled(true);
      setShowGuideModal(false);
    };
    window.addEventListener('appinstalled', onInstalled);
    const timer = window.setTimeout(() => setReadyToShow(true), 2200);
    return () => {
      window.removeEventListener('appinstalled', onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (guideOpenExternal) {
      setShowGuideModal(true);
    }
  }, [guideOpenExternal]);

  const closeGuide = () => {
    setShowGuideModal(false);
    onCloseGuideExternal?.();
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  const handlePrimaryClick = async () => {
    if (installPrompt) {
      await onTriggerNativeInstall();
      return;
    }
    setShowGuideModal(true);
  };

  if (installed) return null;

  const shouldShowBar = readyToShow && !dismissed && (Boolean(installPrompt) || env.isMobile);

  return (
    <>
      {shouldShowBar && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            transform: 'translateX(-50%)',
            zIndex: 900,
            width: 'calc(100% - 1.5rem)',
            maxWidth: '460px',
            background: 'rgba(18, 18, 22, 0.96)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            border: '1px solid rgba(245, 158, 11, 0.4)',
            borderRadius: '16px',
            padding: '0.7rem 0.85rem',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.7rem',
          }}
        >
          <img
            src="/pwa-192x192.png"
            alt="Mi Turno"
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              objectFit: 'cover',
              flexShrink: 0,
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 900, color: '#ffffff', lineHeight: 1.2 }}>
              Instala Mi Turno
            </div>
            <div style={{ fontSize: '0.7rem', color: '#a1a1aa', lineHeight: 1.3, marginTop: '0.12rem' }}>
              {env.isInAppBrowser
                ? 'Ábrela en Chrome/Safari para instalarla'
                : env.isIOS
                ? 'Agrégala a tu pantalla de inicio en 2 toques'
                : 'Acceso directo rápido y sin ocupar espacio'}
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrimaryClick}
            className="btn btn-primary"
            style={{
              padding: '0.48rem 0.8rem',
              fontSize: '0.76rem',
              fontWeight: 900,
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <Download size={14} />
            {installPrompt ? 'Instalar' : 'Cómo'}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Cerrar aviso de instalación"
            style={{
              background: 'none',
              border: 'none',
              color: '#71717a',
              cursor: 'pointer',
              padding: '0.2rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>
      )}

      {showGuideModal && (
        <div
          className="modal-overlay"
          style={{ zIndex: 10000, background: 'rgba(0,0,0,0.82)', padding: '1rem' }}
          onClick={closeGuide}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              padding: '1.5rem',
              borderRadius: '20px',
              border: '1px solid rgba(245,158,11,0.35)',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
            }}
          >
            <button
              type="button"
              onClick={closeGuide}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <X size={20} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <img
                src="/pwa-192x192.png"
                alt="Mi Turno"
                style={{ width: '48px', height: '48px', borderRadius: '12px', objectFit: 'cover' }}
              />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>Instalar Mi Turno</h3>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Úsala como una app nativa sin descargar nada de la tienda
                </p>
              </div>
            </div>

            {env.isInAppBrowser ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.84rem', lineHeight: 1.45 }}>
                <div style={{ padding: '0.75rem', borderRadius: '12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)' }}>
                  <strong>Estás dentro del navegador de WhatsApp / Instagram.</strong> Para instalarla como app:
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <ExternalLink size={17} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>1.</strong> Toca el menú <strong>⋮</strong> (arriba a la derecha) o el botón de brújula/navegador y elige <strong>"Abrir en Chrome"</strong> o <strong>"Abrir en Safari"</strong>.
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <Smartphone size={17} color="#34d399" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>2.</strong> Una vez abierta en Chrome/Safari, toca <strong>Instalar App</strong> y listo.
                  </span>
                </div>
              </div>
            ) : env.isIOS ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem', lineHeight: 1.45 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.75rem', borderRadius: '12px', background: 'var(--background)', border: '1px solid var(--border)' }}>
                  <Share size={19} color="#38bdf8" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>Paso 1:</strong> Toca el botón <strong>Compartir</strong> (el cuadrado con la flecha hacia arriba){' '}
                    {env.isIOSChrome
                      ? 'en la barra superior derecha de Chrome.'
                      : 'en la barra inferior de Safari.'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.75rem', borderRadius: '12px', background: 'var(--background)', border: '1px solid var(--border)' }}>
                  <PlusSquare size={19} color="#34d399" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>Paso 2:</strong> Desliza hacia abajo y toca <strong>"Agregar a pantalla de inicio"</strong>, luego pulsa <strong>Agregar</strong>.
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem', lineHeight: 1.45 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.75rem', borderRadius: '12px', background: 'var(--background)', border: '1px solid var(--border)' }}>
                  <Smartphone size={19} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>Paso 1:</strong> Toca el menú <strong>⋮</strong> de tu navegador (arriba a la derecha).
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.75rem', borderRadius: '12px', background: 'var(--background)', border: '1px solid var(--border)' }}>
                  <Download size={19} color="#34d399" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>Paso 2:</strong> Toca <strong>"Instalar aplicación"</strong> o <strong>"Agregar a pantalla principal"</strong>.
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={closeGuide}
              className="btn btn-primary"
              style={{ width: '100%', padding: '0.8rem', fontWeight: 900 }}
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
