import { defineConfig } from 'vite';

// The landing page is its own small site. The app's Vite server (../vite.config.ts)
// serves its build at "/", with its files under /landing/ so they never clash with
// the app's /assets/. VITE_APP_URL (see .env.example) points "Book a trip" /
// "Plan a trip" at the Wayvik app; empty = same origin.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/landing/' : '/',
  server: { port: 5180 },
  build: { target: 'es2020', chunkSizeWarningLimit: 800 },
}));
