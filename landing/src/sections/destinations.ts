// Destinations: a draggable, throwable row of cards. Each picture wipes open as it enters
// and drifts inside its frame as the row moves (parallax).
import { $, $$, Draggable, gsap, reduced } from '../core/motion';

export function initDestinations(): void {
  const viewport = $('.dest-viewport')!;
  const track = $('.dest-track', viewport)!;
  const cards = $$('.dest-card', track);
  const imgs = $$('.dest-img img', track);

  gsap.from($$('.dest-img', track), {
    clipPath: reduced ? 'inset(0% 0% 0% 0% round 20px)' : 'inset(0% 100% 0% 0% round 20px)',
    opacity: reduced ? 0 : 1,
    duration: 1.2, ease: 'expo.inOut', stagger: 0.08,
    scrollTrigger: { trigger: viewport, start: 'top 80%', once: true },
  });
  gsap.from($$('.dest-info', track), { y: 20, opacity: 0, duration: 0.8, stagger: 0.08, delay: 0.4, scrollTrigger: { trigger: viewport, start: 'top 80%', once: true } });

  // Each picture shifts against its card's distance from the middle of the screen.
  const drift = () => {
    if (reduced) return;
    const mid = window.innerWidth / 2;
    cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      const off = (r.left + r.width / 2 - mid) / window.innerWidth;
      gsap.set(imgs[i], { xPercent: off * -14 });
    });
  };

  const bounds = () => ({ minX: Math.min(0, viewport.clientWidth - track.scrollWidth), maxX: 0 });
  const [drag] = Draggable.create(track, {
    type: 'x',
    bounds: bounds(),
    inertia: true,
    edgeResistance: 0.85,
    dragClickables: true,
    onPress() { viewport.classList.add('grabbing'); },
    onRelease() { viewport.classList.remove('grabbing'); },
    onDrag: drift,
    onThrowUpdate: drift,
  });
  window.addEventListener('resize', () => { drag.applyBounds(bounds()); drift(); });
  drift();

  // Keyboard: arrow keys move the row by one card.
  viewport.tabIndex = 0;
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', 'Destinations. Use the arrow keys to move.');
  viewport.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const step = cards[0].offsetWidth + 24;
    const { minX } = bounds();
    const x = gsap.utils.clamp(minX, 0, (gsap.getProperty(track, 'x') as number) + (e.key === 'ArrowRight' ? -step : step));
    gsap.to(track, { x, duration: 0.8, ease: 'power3.out', onUpdate: () => { drag.update(); drift(); } });
  });
}
