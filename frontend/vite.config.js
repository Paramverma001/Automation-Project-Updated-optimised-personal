import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        timeout: 180000, // 3 min - GeM fetch can take 1-2 min
        ws: true, // Forward WebSocket (notifications/ws) to backend
      },
    },
  },
})
