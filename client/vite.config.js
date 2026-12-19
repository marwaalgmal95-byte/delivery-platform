import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api calls are proxied to the Express API so every page can call fetch('/api/...').
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': process.env.VITE_API_PROXY || 'http://localhost:4000' },
  },
})
