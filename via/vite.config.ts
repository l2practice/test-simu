import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(), tailwindcss(),
    VitePWA({
      strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', registerType: 'prompt', injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,mjs,css,html,woff2,svg,webp,png}', 'demo/*.pdf'], maximumFileSizeToCacheInBytes: 4_000_000 },
      manifest: {
        id: '/', name: 'VIA · The Art of Travelling', short_name: 'VIA', description: 'Your personal travel companion: itinerary, tickets, weather and calendar in one place.',
        lang: 'en', display: 'standalone', orientation: 'portrait', start_url: '/', scope: '/', theme_color: '#F6F1E8', background_color: '#F6F1E8', categories: ['travel', 'productivity'],
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
        shortcuts: [{ name: 'Today', url: '/' }, { name: 'Vault', url: '/vault' }, { name: 'Add document', url: '/vault/add' }],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/*.test.ts'] },
})
