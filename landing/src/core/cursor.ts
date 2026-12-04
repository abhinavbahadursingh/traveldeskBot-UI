// Custom cursor: a dot plus a trailing ring that grows over interactive things and
// shows a word ("View", "Drag") where an element asks for one. Buttons are magnetic.
import { $, $$, gsap, touch, reduced } from './motion';

export function initCursor(): void {
  if (touch) return;
  const root = $('.cursor')!;
  const dot = $('.cursor-dot', root)!;
  const ring = $('.cursor-ring', root)!;
  const label = $('.cursor-label', root)!;
  document.documentElement.classList.add('has-cursor');

  const dx = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'power2.out' });
  const dy = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'power2.out' });
  const rx = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
  const ry = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });

  window.addEventListener('pointermove', (e) => {
    root.classList.add('on');
    dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY);
  }, { passive: true });
  document.addEventListener('pointerleave', () => root.classList.remove('on'));
  window.addEventListener('pointerdown', () => root.classList.add('down'));
  window.addEventListener('pointerup', () => root.classList.remove('down'));

  // Grow over anything clickable; show a word where data-cursor asks for one.
  document.addEventListener('pointerover', (e) => {
    const t = e.target as Element;
    const labelled = t.closest<HTMLElement>('[data-cursor]');
    const clickable = t.closest('a, button, input, [role="tab"]');
    root.classList.toggle('hover', !!clickable && !labelled);
    root.classList.toggle('label', !!labelled && !clickable);
    if (labelled && !clickable) label.textContent = labelled.dataset.cursor ?? '';
  });

  initMagnetic();
}

/** Buttons lean toward the pointer and spring back when it leaves. */
function initMagnetic(): void {
  if (reduced) return;
  for (const el of $$('[data-magnetic]')) {
    const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3.out' });
    const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3.out' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * 0.3);
      y((e.clientY - r.top - r.height / 2) * 0.4);
    });
    el.addEventListener('pointerleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' });
    });
  }
}
