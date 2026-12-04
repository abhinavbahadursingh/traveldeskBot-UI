// Lenis smooth scrolling, driven by GSAP's ticker so ScrollTrigger stays in sync.
import Lenis from 'lenis';
import { gsap, ScrollTrigger, reduced } from './motion';

let lenis: Lenis | null = null;

export function initSmooth(): void {
  if (!reduced) {
    lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis?.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop(); // held still under the preloader
  }

  // In-page links glide (or jump, with reduced motion) and leave room for the nav.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href')!;
    const target = id === '#top' ? document.body : document.querySelector<HTMLElement>(id);
    if (!target) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { offset: id === '#top' ? 0 : -72 });
    else target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    if (id !== '#top') history.replaceState(null, '', id);
  });
}

export function startSmooth(): void {
  lenis?.start();
}
export function stopSmooth(): void {
  lenis?.stop();
}
