// Trust strip: an endless marquee of (placeholder) partner logos that slows to a stop on
// hover, and counters that count up the first time they're seen.
import { $, $$, gsap, reduced, ScrollTrigger, STAGGER } from '../core/motion';

export function initStats(): void {
  const marquee = $('.marquee')!;
  const track = $('.marquee-track', marquee)!;
  // Two copies side by side: moving by exactly one copy's width loops seamlessly.
  const copy = track.cloneNode(true) as HTMLElement;
  copy.setAttribute('aria-hidden', 'true');
  marquee.appendChild(copy);
  const loop = gsap.to([track, copy], { xPercent: -100, duration: 32, ease: 'none', repeat: -1 });
  if (reduced) loop.timeScale(0.4);
  marquee.addEventListener('pointerenter', () => gsap.to(loop, { timeScale: 0, duration: 0.6, ease: 'power2.out' }));
  marquee.addEventListener('pointerleave', () => gsap.to(loop, { timeScale: reduced ? 0.4 : 1, duration: 0.8, ease: 'power2.in' }));
  ScrollTrigger.create({ trigger: marquee, start: 'top bottom', end: 'bottom top', onToggle: (s) => (s.isActive ? loop.play() : loop.pause()) });

  const nums = $$('[data-count]');
  for (const el of nums) {
    const target = Number(el.dataset.count);
    const fmt = (n: number) => (el.dataset.format === 'in' ? Math.round(n).toLocaleString('en-IN') : String(Math.round(n)));
    const state = { n: 0 };
    gsap.to(state, {
      n: target,
      duration: reduced ? 0.01 : 2,
      ease: 'power2.out',
      onUpdate: () => { el.textContent = fmt(state.n); },
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  }
  gsap.from('.counters li', {
    y: reduced ? 0 : 30, opacity: 0, duration: 0.9, stagger: STAGGER * 1.5,
    scrollTrigger: { trigger: '.counters', start: 'top 88%', once: true },
  });
  gsap.from('.stats-kicker', { opacity: 0, y: 16, duration: 0.8, scrollTrigger: { trigger: '.stats', start: 'top 85%', once: true } });
}
