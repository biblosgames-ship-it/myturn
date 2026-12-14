import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'logo-myturn.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,webp}'],
      },
      manifest: {
        name: "Mi Turno",
        short_name: "Mi Turno",
        description: "Reserva y sigue tu turno en tiempo real",
        id: "/",
        start_url: "/",
        scope: "/",
        display: "standalone",
        display_override: ["standalone", "fullscreen", "window-controls-overlay"],
        background_color: "#09090b",
        theme_color: "#09090b",
        orientation: "portrait",
        categories: ["business", "productivity"],
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      }
    })
  ],
})
