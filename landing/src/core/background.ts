// Section backgrounds: the page colour eases to each section's data-bg (data-bg-light in the
// light theme) as it takes the screen, and switches straight over when the theme changes.
import { $, $$, gsap, ScrollTrigger } from './motion';
import { currentTheme } from './theme';

export function initBackground(): void {
  const layer = $('.bg-shift')!;
  let active: HTMLElement | null = null;
  const colorOf = (sec: HTMLElement) => (currentTheme() === 'light' ? sec.dataset.bgLight : undefined) ?? sec.dataset.bg!;
  const to = (sec: HTMLElement, duration = 1.2) => {
    active = sec;
    gsap.to(layer, { backgroundColor: colorOf(sec), duration, ease: 'power2.out', overwrite: true });
  };
  for (const sec of $$('[data-bg]')) {
    ScrollTrigger.create({
      trigger: sec,
      start: 'top 55%',
      end: 'bottom 55%',
      onEnter: () => to(sec),
      onEnterBack: () => to(sec),
    });
  }
  gsap.set(layer, { backgroundColor: colorOf($$('[data-bg]')[0]) });
  window.addEventListener('themechange', () => {
    const sec = active ?? $$('[data-bg]')[0];
    to(sec, 0.5);
  });
}
