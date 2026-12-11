import { readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { ENQUIRY_MAILTO } from './destinations/content.mjs';

// The landing page is its own small site. The app's Vite server (../vite.config.ts)
// serves its build at "/", with its files under /landing/ so they never clash with
// the app's /assets/. VITE_APP_URL (see .env.example) points "Book a trip" /
// "Plan a trip" at the Wayvik app; empty = same origin.
//
// Destination pages: destinations/<slug>/index.html (written by scripts/destinations.mjs),
// built next to the home page and served at /destinations/<slug> (../server/landing.ts).
const dest = resolve(__dirname, 'destinations');
const pages = Object.fromEntries(
  (existsSync(dest) ? readdirSync(dest, { withFileTypes: true }) : [])
    .filter((e) => e.isDirectory() && existsSync(resolve(dest, e.name, 'index.html')))
    .map((e) => ['destinations/' + e.name, resolve(dest, e.name, 'index.html')]),
);

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/landing/' : '/',
  // index.html's "Contact support" link: %CONTACT_MAILTO% → the address in content.mjs.
  plugins: [{
    name: 'wayvik-contact',
    transformIndexHtml: (html: string) => html.replaceAll('%CONTACT_MAILTO%', ENQUIRY_MAILTO.replace(/&/g, '&amp;')),
  }],
  server: { port: 5180 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), ...pages } },
  },
}));
