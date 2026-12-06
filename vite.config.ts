import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { resolve } from 'node:path'

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        prosth: resolve(process.cwd(), 'prosth/index.html'),
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Never answer a /prosth/ navigation from the orthodontic app shell.
        navigateFallbackDenylist: [/^\/prosth\//],
        // Never precache the prosthetics app: its own service worker owns /prosth/.
        globIgnores: ['**/prosth/**', '**/prosth-*.js'],
      },
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'عيادة التقويم',
        short_name: 'التقويم',
        description: 'تطبيق إدارة مواعيد مرضى التقويم',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: 'favicon.svg',
            sizes: '192x192',
            type: 'image/svg+xml'
          },
          {
            src: 'favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml'
          }
        ]
      }
    })
  ]
})
