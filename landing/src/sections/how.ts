// How it works: on wide screens the section pins and the four steps scroll sideways,
// with a plane flying the dotted path between them (tied to scroll). Each step's
// picture builds itself as it arrives. On phones, or with reduced motion, the steps stack.
import { $, $$, gsap, reduced } from '../core/motion';

/** Builds a step's picture: shapes pop in, lines draw themselves. */
function build(step: HTMLElement, containerAnimation?: gsap.core.Animation): void {
  const shapes = $$('[data-build]', step);
  const lines = $$<SVGPathElement>('[data-draw]', step);
  lines.forEach((p) => { const l = p.getTotalLength(); gsap.set(p, { strokeDasharray: l, strokeDashoffset: l }); });
  const st = containerAnimation
    ? { trigger: step, containerAnimation, start: 'left 78%', once: true }
    : { trigger: step, start: 'top 80%', once: true };
  gsap.timeline({ scrollTrigger: st })
    .from(step, { opacity: 0, y: reduced ? 0 : 40, duration: 0.8 })
    .from(shapes, { scale: 0, opacity: 0, transformOrigin: '50% 50%', duration: 0.6, stagger: 0.05, ease: 'back.out(1.8)' }, '-=0.5')
    .to(lines, { strokeDashoffset: 0, duration: 0.9, stagger: 0.08, ease: 'power2.inOut' }, '-=0.45');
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

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: pin, pin: true, start: 'top top', end: () => '+=' + distance(), scrub: 1, invalidateOnRefresh: true },
    });
    tl.to(track, { x: () => -distance() }, 0)
      .to(fill, { strokeDashoffset: 0 }, 0)
      .to(plane, { motionPath: { path: fill, align: fill, alignOrigin: [0.5, 0.5], autoRotate: true } }, 0);
    steps.forEach((s) => build(s, tl));
  });
}
