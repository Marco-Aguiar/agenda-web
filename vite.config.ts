/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  // O navegador sempre chama /api na própria origem (o cookie de sessão depende disso); o Vite repassa.
  const api = loadEnv(mode, process.cwd(), '').VITE_API_URL || 'http://localhost:8080'
  const proxy = { '/api': { target: api, changeOrigin: false } }
  return {
    plugins: [react(), tailwindcss()],
    server: { port: 5173, proxy },
    preview: { proxy },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
    },
  }
})
