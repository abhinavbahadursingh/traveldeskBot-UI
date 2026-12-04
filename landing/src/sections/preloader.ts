// Preloader: the Wayvik mark draws itself, a plane flies a dotted circle around it,
// then the screen splits open on the hero. Resolves when the split starts.
import { $, $$, gsap, reduced } from '../core/motion';

export function runPreloader(): Promise<void> {
  const root = $('.preloader')!;
  const route = $<SVGPathElement>('.pre-route', root)!;
  const swoosh = $<SVGPathElement>('.pre-swoosh', root)!;
  const star = $<SVGPathElement>('.pre-star', root)!;
  const dots = $$('.pre-dot', root);
  const plane = $('.pre-plane', root)!;
  const word = $('.pre-word', root)!;
  const done = () => {
    root.remove();
    document.body.classList.remove('is-loading');
  };

  // Don't finish before the fonts are in, so the hero text doesn't jump.
  const fonts = document.fonts?.ready ?? Promise.resolve();

  if (reduced) {
    return fonts.then(() => new Promise<void>((resolve) => {
      gsap.to(root, { opacity: 0, duration: 0.5, delay: 0.2, onStart: resolve, onComplete: done });
    }));
  }

  const draw = (p: SVGPathElement) => {
    const l = p.getTotalLength();
    gsap.set(p, { strokeDasharray: l, strokeDashoffset: l });
  };
  draw(swoosh); draw(star);
  gsap.set(dots, { scale: 0, transformOrigin: '50% 50%' });
  gsap.set(star, { fillOpacity: 0 });
  gsap.set(route, { opacity: 0 });
  gsap.set(plane, { opacity: 0 });

  return new Promise<void>((resolve) => {
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.inOut' } });
    tl.to(dots, { scale: 1, duration: 0.45, stagger: 0.12, ease: 'back.out(2.4)' })
      .to(swoosh, { strokeDashoffset: 0, duration: 0.8 }, '-=0.15')
      .to(star, { strokeDashoffset: 0, duration: 0.6 }, '-=0.25')
      .to(star, { fillOpacity: 1, duration: 0.35, ease: 'power2.out' }, '-=0.1')
      .to(route, { opacity: 1, duration: 0.3 }, '-=0.5')
      .to(plane, { opacity: 1, duration: 0.2 }, '<')
      .to(plane, {
        duration: 1.5,
        ease: 'power2.inOut',
        motionPath: { path: route, align: route, alignOrigin: [0.5, 0.5], autoRotate: true },
      }, '<')
      .from(word, { yPercent: 100, opacity: 0, duration: 0.7, ease: 'expo.out' }, '-=1.1')
      .to(['.pre-logo', word], { scale: 0.9, opacity: 0, duration: 0.45, ease: 'power2.in' }, '+=0.1')
      .add(resolve)
      .to('.pre-top', { yPercent: -100, duration: 1.05, ease: 'expo.inOut' }, '<')
      .to('.pre-bottom', { yPercent: 100, duration: 1.05, ease: 'expo.inOut' }, '<')
      .add(done);
    fonts.then(() => tl.play());
  });
}
