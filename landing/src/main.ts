// Wayvik landing page: boots the shared motion layer, then each section's own module.
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource-variable/inter';
import './styles/base.css';
import './styles/chrome.css';
import './styles/hero.css';
import './styles/sections.css';
import './styles/features.css';
import './styles/closing.css';
import './styles/light.css';

import { ScrollTrigger } from './core/motion';
import { initSmooth, startSmooth } from './core/smooth';
import { initReveals } from './core/reveal';
import { initCursor } from './core/cursor';
import { initTheme } from './core/theme';
import { initProgress } from './core/progress';
import { initBackground } from './core/background';
import { initParallax } from './core/parallax';
import { runPreloader } from './sections/preloader';
import { initNavbar } from './sections/navbar';
import { initHero } from './sections/hero';
import { initStats } from './sections/stats';
import { initModes } from './sections/modes';
import { initHow } from './sections/how';
import { initVoice } from './sections/voice';
import { initBento } from './sections/bento';
import { initBusiness } from './sections/business';
import { initDestinations } from './sections/destinations';
import { initTestimonials } from './sections/testimonials';
import { initCta } from './sections/cta';
import { initFooter } from './sections/footer';

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

initSmooth();
initTheme();
initCursor();
initNavbar();
// Sections in page order: each pinned section adds scroll space that later triggers must see.
const hero = initHero();
initStats();
initModes();
initHow();
initVoice();
initBento();
initBusiness();
initDestinations();
initTestimonials();
initCta();
initFooter();
initReveals();
initParallax();
initBackground();
initProgress();
ScrollTrigger.sort();

runPreloader().then(() => {
  hero.intro();
  startSmooth();
  ScrollTrigger.refresh();
});

// Images load lazily and change heights: re-measure once everything is in.
window.addEventListener('load', () => ScrollTrigger.refresh());
