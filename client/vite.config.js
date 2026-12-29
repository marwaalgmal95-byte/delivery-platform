import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api calls are proxied so every page can call fetch('/api/...').
// `npm run dev:web` uses the API on your machine; `npm run dev:web:live` uses the deployed one, no server needed.
const LIVE = 'https://delivery-api-bwsz.onrender.com';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.VITE_API_PROXY || (mode === 'live' ? LIVE : 'http://localhost:4000'), changeOrigin: true } },
  },
}))
