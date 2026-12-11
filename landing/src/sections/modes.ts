// Book vs Plan: two cards slide in from opposite sides and tilt toward the cursor.
// Book: a ticket tears at the stub and flips to a "Confirmed" stamp, on a loop.
// Plan: a voice waveform plays, then folds into a day-by-day itinerary, on a loop.
import { $, $$, gsap, playWhileVisible, reduced, touch } from '../core/motion';

/** 3D tilt that follows the pointer, with a soft glare. */
export function tilt(card: HTMLElement, max = 8): void {
  if (touch || reduced) return;
  const rx = gsap.quickTo(card, 'rotationX', { duration: 0.6, ease: 'power3.out' });
  const ry = gsap.quickTo(card, 'rotationY', { duration: 0.6, ease: 'power3.out' });
  gsap.set(card, { transformPerspective: 1100 });
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    ry((px - 0.5) * max * 2);
    rx(-(py - 0.5) * max * 2);
    card.style.setProperty('--gx', `${px * 100}%`);
    card.style.setProperty('--gy', `${py * 100}%`);
  });
  card.addEventListener('pointerleave', () => { rx(0); ry(0); });
}

function ticketLoop(): gsap.core.Timeline {
  const ticket = $('.ticket')!;
  const stub = $('.ticket-stub')!;
  const stamp = $('.stamp')!;
  const plane = $('.ticket-line i')!;
  gsap.set(ticket, { transformPerspective: 900 });
  return gsap.timeline({ repeat: -1, repeatDelay: 0.6 })
    .fromTo(plane, { left: '0%' }, { left: '100%', duration: 1.6, ease: 'power1.inOut' })
    .to(stub, { rotation: 6, x: 14, y: 4, duration: 0.5, ease: 'back.out(2)' }, '+=0.2') // tear
    .to(ticket, { rotationY: 180, duration: 0.9, ease: 'power3.inOut' }, '+=0.15')
    .set(stub, { rotation: 0, x: 0, y: 0 })
    .fromTo(stamp, { scale: 2.4, opacity: 0, rotation: -24 }, { scale: 1, opacity: 1, rotation: -12, duration: 0.5, ease: 'back.out(2.2)' }, '-=0.25')
    .to(ticket, { rotationY: 360, duration: 0.9, ease: 'power3.inOut' }, '+=1.6')
    .set(ticket, { rotationY: 0 })
    .set(stamp, { opacity: 0 });
}

function planLoop(): gsap.core.Timeline {
  const wave = $('.wave')!;
  wave.innerHTML = Array.from({ length: 28 }, () => '<i></i>').join('');
  const bars = $$('i', wave);
  const items = $$('.itin li');
  gsap.set(items, { opacity: 0, y: 16 });
  gsap.set(bars, { scaleY: 0.15 });
  const talk = gsap.timeline();
  for (let k = 0; k < 6; k++) {
    talk.to(bars, { scaleY: () => 0.2 + Math.random() * 0.8, duration: 0.22, ease: 'sine.inOut', stagger: { each: 0.012, from: 'center' } });
  }
  return gsap.timeline({ repeat: -1, repeatDelay: 0.4 })
    .set(wave, { opacity: 1 })
    .add(talk)
    .to(bars, { scaleY: 0.05, duration: 0.35, ease: 'power2.in', stagger: { each: 0.008, from: 'edges' } })
    .to(wave, { opacity: 0, duration: 0.25 })
    .to(items, { opacity: 1, y: 0, duration: 0.6, stagger: 0.14, ease: 'power3.out' })
    .to(items, { opacity: 0, y: -10, duration: 0.4, stagger: 0.06, ease: 'power2.in' }, '+=2.4');
}

export function initModes(): void {
  const [book, plan] = $$('.mode-card');
  gsap.from(book, { x: reduced ? 0 : -140, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.modes-grid', start: 'top 80%', once: true } });
  gsap.from(plan, { x: reduced ? 0 : 140, opacity: 0, duration: 1.2, ease: 'expo.out', delay: 0.08, scrollTrigger: { trigger: '.modes-grid', start: 'top 80%', once: true } });
  $$('.mode-card').forEach((c) => tilt(c));
  if (reduced) {
    // No flipping or waving: show where each loop ends up.
    gsap.set('.wave', { opacity: 0 });
    return;
  }
  playWhileVisible(book, ticketLoop());
  playWhileVisible(plan, planLoop());
}
