// For business: the dashboard mock comes alive while it's on screen: monthly spend ticks
// up, approvals flip on one by one, and a /traveldesk command types itself and adds a trip.
import { $, $$, gsap, playWhileVisible, reduced } from '../core/motion';

export function initBusiness(): void {
  const sec = $('.biz')!;
  const dash = $('.dash', sec)!;
  gsap.from('.biz-copy > :not(h2)', { y: reduced ? 0 : 24, opacity: 0, duration: 0.9, stagger: 0.08, scrollTrigger: { trigger: sec, start: 'top 75%', once: true } });
  gsap.from(dash, { x: reduced ? 0 : 80, rotationY: reduced ? 0 : -12, opacity: 0, duration: 1.2, ease: 'expo.out', transformPerspective: 1200, scrollTrigger: { trigger: sec, start: 'top 75%', once: true } });
  gsap.from($$('.dash-rows li:not(.dash-new)', dash), { x: 30, opacity: 0, duration: 0.7, stagger: 0.1, scrollTrigger: { trigger: dash, start: 'top 75%', once: true } });

  // Spend counter: creeps up a little all the time.
  const spend = $('.spend', dash)!;
  const s = { v: 342180 };
  const tick = gsap.to(s, {
    v: '+=48000', duration: 24, ease: 'none', repeat: -1,
    onUpdate: () => { spend.textContent = Math.round(s.v).toLocaleString('en-IN'); },
    onRepeat: () => { s.v = 342180; },
  });
  playWhileVisible(dash, tick);

  // The command types, the new trip row slides in, its approval flips on, then it resets.
  const cmd = $('.cmd-text', dash)!;
  const row = $('.dash-new', dash)!;
  const pill = $('.pill', row)!;
  const toggle = $('.toggle', row)!;
  const waiting = $('.pill.wait', dash)!;
  const waitToggle = waiting.parentElement!.querySelector('.toggle')!;
  const text = 'traveldesk book Priya DEL → BLR Thu 7am';
  const c = { n: 0 };
  const loop = gsap.timeline({ repeat: -1, repeatDelay: 1 })
    .set(row, { height: 0, opacity: 0, x: 30 })
    .call(() => { pill.textContent = 'Booking…'; pill.className = 'pill new'; toggle.classList.remove('on'); waiting.textContent = 'Needs approval'; waiting.className = 'pill wait'; waitToggle.classList.remove('on'); })
    .set(c, { n: 0 })
    .to(c, { n: text.length, duration: 2.2, ease: 'none', onUpdate: () => { cmd.textContent = text.slice(0, Math.round(c.n)); } })
    .to(row, { height: 'auto', opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, '+=0.3')
    .call(() => { toggle.classList.add('on'); }, [], '+=0.8')
    .call(() => { pill.textContent = 'Booked'; pill.className = 'pill ok'; }, [], '+=0.5')
    .call(() => { waitToggle.classList.add('on'); waiting.textContent = 'Approved'; waiting.className = 'pill ok'; }, [], '+=0.7')
    .to({}, { duration: 2.2 })
    .to(cmd, { opacity: 0, duration: 0.3 })
    .set(cmd, { opacity: 1, textContent: '' });
  playWhileVisible(dash, loop);
}
