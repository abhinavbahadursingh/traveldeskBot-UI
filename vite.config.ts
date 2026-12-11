import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { bookingsApi, gstApi } from './server/api';
import { landingPage } from './server/landing';

// Dashboard API: reads/writes the bot's SQLite DB directly (server/api.ts).
// "/" is the Wayvik landing page (landing/, built separately); the app starts at /dashboard.
// Added directly (not as a returned hook) so it runs before Vite's own index.html handling.
const landing: Plugin = {
  name: 'wayvik-landing',
  configureServer(server) { server.middlewares.use(landingPage); },
  configurePreviewServer(server) { server.middlewares.use(landingPage); },
};

const api: Plugin = {
  name: 'traveldesk-api',
  configureServer(server) { server.middlewares.use(bookingsApi); server.middlewares.use(gstApi); },
  configurePreviewServer(server) { server.middlewares.use(bookingsApi); server.middlewares.use(gstApi); },
};

// /book, /plan, /packages, /admin and /ids: the bot's web service (python -m traveldesk.web).
const WEB = process.env.TRAVELDESK_WEB_URL || 'http://127.0.0.1:8787';
const bookService: Record<string, ProxyOptions> = {
  '^/api/book/': { target: WEB, changeOrigin: true },
  '^/api/admin/': { target: WEB, changeOrigin: true },
  '^/api/plan(/|$)': { target: WEB, changeOrigin: true },
  '^/api/packages([/?]|$)': { target: WEB, changeOrigin: true }, // the list takes ?filters
  '^/api/ids(/|$)': { target: WEB, changeOrigin: true },
  // /verification: DigiLocker link + callback (a browser redirect, so it must come through here too)
  '^/api/digilocker/': { target: WEB, changeOrigin: true },
  '^/api/fetch-ids(/|$)': { target: WEB, changeOrigin: true },
  // Saved & shared trips. /api/join is rate-limited per client: xfwd sends the caller's address.
  '^/api/trips(/|$)': { target: WEB, changeOrigin: true },
  // Travel policy: badges' settings and the admin page (admins only, checked by the service).
  '^/api/policy(/|$)': { target: WEB, changeOrigin: true },
  '^/api/join/': { target: WEB, changeOrigin: true, xfwd: true },
  // Popups: a hotel's details and a place's sample photos (both rate-limited per client).
  '^/api/hotels/': { target: WEB, changeOrigin: true, xfwd: true },
  // /hotels: search and book a stay on its own (signed in; searches rate-limited per traveller)
  '^/api/hotel-search(/|$)': { target: WEB, changeOrigin: true },
  '^/api/hotel-bookings(/|$)': { target: WEB, changeOrigin: true },
  '^/api/places/': { target: WEB, changeOrigin: true, xfwd: true },
};

export default defineConfig({
  plugins: [react(), landing, api],
  server: { proxy: bookService },
  preview: { proxy: bookService },
});
