// Voice planner showcase: the phone stays pinned while you scroll and its screen moves
// through four states (listening → transcript → itinerary → destination). A callout
// fades in on alternating sides for each state. The mic rings, sun rays, rain and the
// places carousel loop on their own (CSS), so the screen is alive even when you stop.
import SplitType from 'split-type';
import { $, $$, gsap, reduced } from '../core/motion';

export function initVoice(): void {
  const sec = $('.voice')!;
  const stage = $('.voice-stage', sec)!;
  const screens = $$('.screen', sec);
  const callouts = $$('.callout', sec);
  const transcript = $('.transcript', sec)!;
  const words = new SplitType(transcript, { types: 'words' }).words ?? [];
  const cards = $$('.s-plan > *', sec);
  const place = $('.s-place', sec)!;

  gsap.from('.phone', { y: reduced ? 0 : 80, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 70%', once: true } });

  if (reduced) {
    // No pinning: show the finished plan and every callout.
    gsap.set(screens, { autoAlpha: 0 });
    gsap.set(screens[2], { autoAlpha: 1 });
    gsap.set(callouts, { autoAlpha: 1 });
    sec.classList.add('static');
    return;
  }

  gsap.set(screens.slice(1), { autoAlpha: 0 });
  gsap.set(callouts, { autoAlpha: 0, y: 24 });
  gsap.set(words, { opacity: 0.12 });
  gsap.set(cards, { y: 40, opacity: 0, scale: 0.96 });

  const show = (i: number, at: number, tl: gsap.core.Timeline) => {
    tl.to(callouts, { autoAlpha: 0, y: -16, duration: 0.3 }, at)
      .fromTo(callouts[i], { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.5 }, at + 0.2);
    if (i > 0) {
      tl.to(screens[i - 1], { autoAlpha: 0, y: -20, duration: 0.4 }, at)
        .fromTo(screens[i], { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.5 }, at + 0.15);
    }
  };

  const tl = gsap.timeline({
    defaults: { ease: 'power2.out' },
    scrollTrigger: { trigger: stage, pin: true, start: 'top top', end: '+=320%', scrub: 0.8 },
  });
  show(0, 0, tl);
  tl.to({}, { duration: 0.6 });
  show(1, 1, tl);
  tl.to(words, { opacity: 1, duration: 0.1, stagger: 0.05 }, 1.5);
  show(2, 3, tl);
  tl.to(cards, { y: 0, opacity: 1, scale: 1, duration: 0.45, stagger: 0.22 }, 3.4);
  show(3, 5, tl);
  tl.from(place.children, { y: 24, opacity: 0, duration: 0.5, stagger: 0.12 }, 5.3)
    .to({}, { duration: 0.8 });
}
