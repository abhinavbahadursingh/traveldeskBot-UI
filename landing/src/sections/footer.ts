// Footer: the giant WAYVIK wordmark rises letter by letter as you reach the bottom.
import { $, $$, gsap, reduced } from '../core/motion';

export function initFooter(): void {
  const foot = $('.foot')!;
  $$('[data-year]', foot).forEach((el) => { el.textContent = String(new Date().getFullYear()); });
  const letters = $$('.wordmark span', foot);
  gsap.from(letters, {
    yPercent: reduced ? 0 : 110,
    opacity: reduced ? 0 : 1,
    ease: 'expo.out',
    stagger: 0.07,
    scrollTrigger: { trigger: '.wordmark', start: 'top bottom', end: 'bottom bottom', scrub: reduced ? false : 1, once: reduced },
    duration: reduced ? 0.8 : 1,
  });
  gsap.from('.foot-cols > *', { y: reduced ? 0 : 24, opacity: 0, duration: 0.9, stagger: 0.08, scrollTrigger: { trigger: foot, start: 'top 90%', once: true } });
}
