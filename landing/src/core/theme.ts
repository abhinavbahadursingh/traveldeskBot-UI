// Light / dark switch for the landing page. Same saved setting as the app ('wayvik-theme' in
// localStorage, same site), so a choice made on either one carries over. The landing page is
// dark unless light was chosen; index.html applies the choice before the first paint, and
// styles/light.css restyles the page under html[data-theme="light"].
import { $$ } from './motion';

export type Theme = 'light' | 'dark';
const KEY = 'wayvik-theme';
const META = { dark: '#0B1026', light: '#E9F1FB' };

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

function apply(t: Theme, animate: boolean): void {
  const root = document.documentElement;
  if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // A brief crossfade of colours (light.css), then normal transitions again.
    root.setAttribute('data-theme-switching', '');
    setTimeout(() => root.removeAttribute('data-theme-switching'), 600);
  }
  // Both values are written out: the app reads "dark", the landing page reads "light".
  root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META[t]);
  for (const sw of $$('[data-theme-switch]')) {
    sw.setAttribute('aria-checked', String(t === 'dark'));
  }
  window.dispatchEvent(new CustomEvent<Theme>('themechange', { detail: t }));
}

export function initTheme(): void {
  apply(currentTheme(), false);
  for (const sw of $$('[data-theme-switch]')) {
    sw.addEventListener('click', () => {
      const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch { /* private mode: lasts for this visit */ }
      apply(next, true);
    });
  }
  // Changed in another tab (or in the app): follow it.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && (e.newValue === 'light' || e.newValue === 'dark') && e.newValue !== currentTheme()) apply(e.newValue, true);
  });
}
