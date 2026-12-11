// Parallax: anything with data-speed drifts against the scroll, more for higher speeds.
// Images inside cards drift a little inside their frames.
import { $$, gsap, reduced } from './motion';

export function initParallax(): void {
  if (reduced) return;
  for (const el of $$('[data-speed]')) {
    const speed = parseFloat(el.dataset.speed ?? '0.2');
    gsap.fromTo(el, { y: () => -speed * 140 }, {
      y: () => speed * 140,
      ease: 'none',
      scrollTrigger: { trigger: el.closest('section') ?? el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
    });
  }
  for (const img of $$('[data-parallax-img]')) {
    gsap.fromTo(img, { yPercent: -8 }, {
      yPercent: 8,
      ease: 'none',
      scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  }
}
