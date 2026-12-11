// How it works: on wide screens the section pins and the four steps scroll sideways,
// with a plane flying the dotted path between them (tied to scroll). Each step's
// picture builds itself as it arrives. On phones, or with reduced motion, the steps stack.
import { $, $$, gsap, reduced } from '../core/motion';

// Each step starts hidden and plays when the browser reports it on screen. This used to be a
// ScrollTrigger (containerAnimation for the sideways track), which works from scroll positions
// measured in advance: when those were measured at the wrong moment (fonts or images landing
// in a different order, as in one Chrome profile) the trigger never fired and the cards stayed
// invisible. IntersectionObserver checks where the card really is, transforms included.
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    seen.unobserve(e.target);
    (e.target as HTMLElement & { _build?: gsap.core.Timeline })._build?.play();
  }
}, { rootMargin: '0px -12% 0px 0px', threshold: 0.2 });

/** Builds a step's picture: shapes pop in, lines draw themselves. */
function build(step: HTMLElement): void {
  const shapes = $$('[data-build]', step);
  const lines = $$<SVGPathElement>('[data-draw]', step);
  lines.forEach((p) => { const l = p.getTotalLength(); gsap.set(p, { strokeDasharray: l, strokeDashoffset: l }); });
  (step as HTMLElement & { _build?: gsap.core.Timeline })._build = gsap.timeline({ paused: true })
    .from(step, { opacity: 0, y: reduced ? 0 : 40, duration: 0.8 })
    .from(shapes, { scale: 0, opacity: 0, transformOrigin: '50% 50%', duration: 0.6, stagger: 0.05, ease: 'back.out(1.8)' }, '-=0.5')
    .to(lines, { strokeDashoffset: 0, duration: 0.9, stagger: 0.08, ease: 'power2.inOut' }, '-=0.45');
  seen.observe(step);
}

export function initHow(): void {
  const sec = $('.how')!;
  const pin = $('.how-pin', sec)!;
  const track = $('.how-track', sec)!;
  const steps = $$('.step', sec);
  const fill = $<SVGPathElement>('.how-path-fill', sec)!;
  const plane = $('.how-plane', sec)!;

  const mm = gsap.matchMedia();
  mm.add({ wide: '(min-width: 900px)', narrow: '(max-width: 899px)' }, (ctx) => {
    const { wide } = ctx.conditions as { wide: boolean };
    if (!wide || reduced) {
      // Not pinned: the steps sit in a grid and build as each one scrolls in.
      sec.classList.add('stacked');
      steps.forEach((s) => build(s));
      return () => sec.classList.remove('stacked');
    }
    const len = fill.getTotalLength();
    gsap.set(fill, { strokeDasharray: len, strokeDashoffset: len });
    const distance = () => track.scrollWidth - window.innerWidth;

    // HOLD: a beat at the start with the cards still, so step 01 is seen before the track moves.
    // The scroll is longer than the slide (1.4x) so the cards don't rush past.
    const HOLD = 0.18;
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: pin, pin: true, start: 'top top', end: () => '+=' + distance() * 1.4, scrub: 1, invalidateOnRefresh: true },
    });
    tl.to({}, { duration: HOLD }, 0)
      .to(track, { x: () => -distance(), duration: 1 }, HOLD)
      .to(fill, { strokeDashoffset: 0, duration: 1 }, HOLD)
      .to(plane, { motionPath: { path: fill, align: fill, alignOrigin: [0.5, 0.5], autoRotate: true }, duration: 1, immediateRender: true }, HOLD);
    steps.forEach((s) => build(s));
  });
}
