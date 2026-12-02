import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { bookingsApi, gstApi } from './server/api';

// Dashboard API: reads/writes the bot's SQLite DB directly (server/api.ts).
const api: Plugin = {
  name: 'traveldesk-api',
  configureServer(server) { server.middlewares.use(bookingsApi); server.middlewares.use(gstApi); },
  configurePreviewServer(server) { server.middlewares.use(bookingsApi); server.middlewares.use(gstApi); },
};

// /book and /admin: the bot's web service (python -m traveldesk.web).
const WEB = process.env.TRAVELDESK_WEB_URL || 'http://127.0.0.1:8787';
const bookService: Record<string, ProxyOptions> = {
  '^/api/book/': { target: WEB, changeOrigin: true },
  '^/api/admin/': { target: WEB, changeOrigin: true },
};

export default defineConfig({
  plugins: [react(), api],
  server: { proxy: bookService },
  preview: { proxy: bookService },
});
