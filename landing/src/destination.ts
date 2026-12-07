// Destination pages (/destinations/<slug>, written by scripts/destinations.mjs): fonts, the
// shared tokens and buttons, and the links into the Wayvik app. No motion layer: these pages
// are for reading.
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource-variable/inter';
import './styles/base.css';
import './styles/destination.css';

// Like the home page: VITE_APP_URL points the app links elsewhere when the page is hosted alone.
const appUrl = (import.meta.env.VITE_APP_URL ?? '').replace(/\/$/, '');
document.querySelectorAll<HTMLAnchorElement>('[data-app]').forEach((a) => { a.href = appUrl + a.dataset.app; });
