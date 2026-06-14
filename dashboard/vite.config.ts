import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev-only proxy target. Override with VITE_PROXY_TARGET when the API runs
// elsewhere (e.g. the VPS). Only affects `vite dev`; production builds use
// same-origin relative URLs (/api and /events) served by NestJS.
const proxyTarget = process.env.VITE_PROXY_TARGET || 'http://10.0.0.35:2785';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  appType: 'spa', // Enable SPA fallback for client-side routing
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || '0.2.1'),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  server: {
    port: 2886,
    proxy: {
      '/api': {
        target: proxyTarget,
        changeOrigin: true,
        secure: false,
      },
      // socket.io transport for the real-time /events namespace
      '/socket.io': {
        target: proxyTarget,
        changeOrigin: true,
        secure: false,
        ws: true,
      },
    },
  },
});
