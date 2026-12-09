import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './index.css'
import { registerSW } from 'virtual:pwa-register'

const CHUNK_RELOAD_KEY = 'myturn_chunk_reload_at'

async function hardRecoverFromStaleBuild() {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
    if (Date.now() - last < 15000) return
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))

    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.update().catch(() => {})))
    }
  } catch {
    // Ignore storage/cache cleanup errors
  }
  window.location.reload()
}

// Recover seamlessly if Vite tries to load a chunk hash from an older deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  hardRecoverFromStaleBuild()
})

// Automatically check and activate PWA updates immediately on load
registerSW({ immediate: true })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)
