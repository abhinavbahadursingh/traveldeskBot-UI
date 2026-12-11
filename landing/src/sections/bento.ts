// Smart features: tiles scale and fade in with a stagger; a glow border follows the cursor
// across the grid; each tile runs its own small loop while it's on screen.
import { $, $$, gsap, playWhileVisible, reduced, STAGGER } from '../core/motion';

function priceLoop(tile: HTMLElement) {
  const line = $<SVGPathElement>('.chart-line', tile)!;
  const area = $('.chart-area', tile)!;
  const dot = $('.chart-dot', tile)!;
  const badge = $('.badge-save', tile)!;
  const len = line.getTotalLength();
  gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
  return gsap.timeline({ repeat: -1, repeatDelay: 1 })
    .set([area, dot, badge], { opacity: 0 })
    .to(line, { strokeDashoffset: 0, duration: 2.2, ease: 'power1.inOut' })
    .to(area, { opacity: 1, duration: 0.6 }, '-=0.6')
    .fromTo(dot, { scale: 0, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(3)' }, '-=0.2')
    .fromTo(badge, { y: 12, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(2)' })
    .to({}, { duration: 2 })
    .to([line, area, dot, badge], { opacity: 0, duration: 0.4 })
    .set(line, { opacity: 1, strokeDashoffset: len });
}

function trackLoop(tile: HTMLElement) {
  const route = $<SVGPathElement>('.map-route', tile)!;
  return gsap.timeline({ repeat: -1, repeatDelay: 0.5 })
    .to($('.track-plane', tile), { duration: 3.2, ease: 'power1.inOut', motionPath: { path: route, align: route, alignOrigin: [0.5, 0.5], autoRotate: true } });
}

function hotelLoop(tile: HTMLElement) {
  const stars = $$('.stars i', tile);
  return gsap.timeline({ repeat: -1, repeatDelay: 1.4 })
    .fromTo(stars, { scale: 0.4, opacity: 0.2 }, { scale: 1, opacity: 1, duration: 0.35, stagger: 0.15, ease: 'back.out(3)' })
    .to(stars, { opacity: 0.2, duration: 0.4, delay: 1.6 });
}

function slackLoop(tile: HTMLElement) {
  const cmd = $('.slack-cmd', tile)!;
  const bot = $('.msg.bot', tile)!;
  const text = '/traveldesk book Priya DEL → BLR Fri morning';
  const s = { n: 0 };
  return gsap.timeline({ repeat: -1, repeatDelay: 0.6 })
    .set(bot, { opacity: 0, y: 16 })
    .set(s, { n: 0 })
    .to(s, { n: text.length, duration: 2, ease: 'none', onUpdate: () => { cmd.textContent = text.slice(0, Math.round(s.n)); } })
    .to(bot, { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(1.8)' }, '+=0.5')
    .to({}, { duration: 2.4 })
    .to(bot, { opacity: 0, duration: 0.3 });
}

function insightLoop(tile: HTMLElement) {
  const temp = $('.insight-temp', tile)!;
  const chips = $$('.insight-chips span', tile);
  const s = { t: 22 };
  return gsap.timeline({ repeat: -1, repeatDelay: 1 })
    .set(chips, { opacity: 0, y: 10 })
    .fromTo(s, { t: 22 }, { t: 29, duration: 1.2, ease: 'power2.out', onUpdate: () => { temp.textContent = String(Math.round(s.t)); } })
    .to(chips, { opacity: 1, y: 0, duration: 0.4, stagger: 0.2 }, '-=0.6')
    .to(chips, { opacity: 0, duration: 0.3, delay: 2.2 });
}

export function initBento(): void {
  const grid = $('.bento')!;
  const tiles = $$('.tile', grid);
  gsap.from(tiles, {
    scale: reduced ? 1 : 0.9, opacity: 0, y: reduced ? 0 : 30, duration: 1, ease: 'expo.out', stagger: STAGGER * 1.4,
    scrollTrigger: { trigger: grid, start: 'top 80%', once: true },
  });

  // One listener moves every tile's glow toward the pointer.
  grid.addEventListener('pointermove', (e) => {
    for (const t of tiles) {
      const r = t.getBoundingClientRect();
      t.style.setProperty('--mx', `${e.clientX - r.left}px`);
      t.style.setProperty('--my', `${e.clientY - r.top}px`);
    }
  });

  const loops: [string, (t: HTMLElement) => gsap.core.Timeline][] = [
    ['.t-price', priceLoop], ['.t-track', trackLoop], ['.t-hotel', hotelLoop], ['.t-slack', slackLoop], ['.t-insight', insightLoop],
  ];
  for (const [sel, make] of loops) {
    const tile = $(sel, grid)!;
    playWhileVisible(tile, make(tile));
  }
}
