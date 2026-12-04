// Light / dark theme for the app. The choice is saved in this browser; index.html applies it
// before the first paint, and dark.css styles everything under html[data-theme="dark"].
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const KEY = 'wayvik-theme';
const listeners = new Set<() => void>();

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

let switching: ReturnType<typeof setTimeout> | undefined;

export function setTheme(t: Theme): void {
  const root = document.documentElement;
  // Crossfade colours for a moment (dark.css), unless the person asked for less motion.
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.setAttribute('data-theme-switching', '');
    clearTimeout(switching);
    switching = setTimeout(() => root.removeAttribute('data-theme-switching'), 450);
  }
  if (t === 'dark') root.dataset.theme = 'dark';
  else delete root.dataset.theme;
  try { localStorage.setItem(KEY, t); } catch { /* private mode: the choice lasts for this page only */ }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  // Another tab changed it: follow along.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    const root = document.documentElement;
    if (e.newValue === 'dark') root.dataset.theme = 'dark';
    else delete root.dataset.theme;
    fn();
  };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage); };
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light' as Theme);
  return [theme, setTheme];
}
