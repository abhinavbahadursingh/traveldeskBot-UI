// Hero: the headline rises in character by character ("way" shimmers), a sample request
// types itself into the AI bar on a loop with answer chips popping in, and on scroll the
// hero is pinned briefly while it shrinks, the text fades and the globe zooms in.
import SplitType from 'split-type';
import { $, $$, gsap, reduced, STAGGER } from '../core/motion';
import { initGlobe, type Globe } from './globe';

const appUrl = (import.meta.env.VITE_APP_URL ?? '').replace(/\/$/, '');

/** "Book a trip" / "Plan a trip" go to the Wayvik app. */
export function wireAppLinks(): void {
  $$<HTMLAnchorElement>('[data-app]').forEach((a) => { a.href = appUrl + a.dataset.app; });
}

const ICON = {
  flight: '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>',
  hotel: '<svg viewBox="0 0 24 24" class="line"><path d="M3 19V7M3 14h18v5M7 11h4a2 2 0 0 1 2 2v1M21 14v-2a3 3 0 0 0-3-3h-5"/></svg>',
  sun: '<svg viewBox="0 0 24 24" class="line"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  rain: '<svg viewBox="0 0 24 24" class="line"><path d="M7 15a4 4 0 1 1 1-7.9A5 5 0 0 1 18 9a3 3 0 0 1 0 6zM9 18l-1 3M13 18l-1 3M17 18l-1 3"/></svg>',
};

/** Sample requests and what Wayvik answers (examples, not live fares). */
const DEMOS: { ask: string; chips: [keyof typeof ICON, string, string][] }[] = [
  { ask: 'Book me a flight to Goa next Friday, hotel near the beach…', chips: [['flight', 'IndiGo 6E 5342', 'BOM → GOI · ₹4,820'], ['hotel', 'Casa Saligao', '2 nights · Candolim'], ['sun', '31° Sunny', 'Fri – Sun']] },
  { ask: 'Plan 3 days in Jaipur for two, under ₹40k…', chips: [['flight', 'Air India AI 471', 'DEL → JAI · ₹3,640'], ['hotel', 'Haveli stay', '3 nights · Old City'], ['sun', '24° Clear', 'all weekend']] },
  { ask: 'Round trip Delhi to Dubai, back Sunday evening…', chips: [['flight', 'Emirates EK 511', 'DEL ⇄ DXB · ₹28,300'], ['hotel', 'Marina hotel', '2 nights · JBR'], ['rain', '27° Breezy', 'Sat – Sun']] },
];

function typeLoop(): gsap.core.Timeline {
  const text = $('.ai-text')!;
  const chips = $('.ai-chips')!;
  const tl = gsap.timeline({ repeat: -1 });
  for (const demo of DEMOS) {
    const state = { n: 0 };
    tl.call(() => { chips.innerHTML = ''; text.textContent = ''; })
      .to(state, {
        n: demo.ask.length,
        duration: demo.ask.length * 0.045,
        ease: 'none',
        onUpdate: () => { text.textContent = demo.ask.slice(0, Math.round(state.n)); },
      })
      .call(() => {
        chips.innerHTML = demo.chips.map(([icon, a, b]) =>
          `<span class="chip-ai glass"><span class="chip-ic ${icon}">${ICON[icon]}</span><span><b>${a}</b><small>${b}</small></span></span>`).join('');
        gsap.from(chips.children, { y: 18, scale: 0.85, opacity: 0, duration: 0.6, ease: 'back.out(1.8)', stagger: 0.18 });
      }, [], '+=0.35')
      .to({}, { duration: 3.4 })
      .call(() => { gsap.to([...chips.children, text], { opacity: 0, y: -8, duration: 0.35, stagger: 0.04, ease: 'power2.in' }); })
      .to({}, { duration: 0.5 })
      .set(text, { opacity: 1, y: 0 });
  }
  return tl;
}

export function initHero(): { intro: () => void } {
  wireAppLinks();
  const hero = $('.hero')!;
  const inner = $('.hero-inner', hero)!;
  const canvas = $<HTMLCanvasElement>('.hero-globe', hero)!;
  let globe: Globe | null = null;
  initGlobe(canvas).then((g) => { globe = g; });

  // Characters for the staggered reveal. Each "way" letter carries a slice of one gradient.
  const title = $('.hero-title', hero)!;
  title.setAttribute('aria-label', 'Sees the way. Books it for you.');
  const split = new SplitType($$('.hero-split', title), { types: 'chars' });
  $$('.way .char', title).forEach((c, i, all) => {
    c.style.setProperty('--wi', String(i));
    c.style.setProperty('--wn', String(all.length));
  });
  (split.chars ?? []).forEach((c) => c.setAttribute('aria-hidden', 'true'));

  gsap.set(inner.children, { opacity: 0 });
  const loop = typeLoop();
  loop.pause();

  const intro = () => {
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    gsap.set(inner.children, { opacity: 1 });
    if (reduced) {
      tl.from(inner.children, { opacity: 0, duration: 0.8, stagger: 0.1 });
    } else {
      tl.from('.hero-eyebrow', { y: 20, opacity: 0, duration: 0.9 })
        .from(split.chars ?? [], { yPercent: 120, rotate: 6, duration: 1.1, stagger: 0.035 }, '-=0.6')
        .from('.hero-sub', { y: 24, opacity: 0, duration: 1 }, '-=0.7')
        .from('.ai', { y: 30, opacity: 0, duration: 1 }, '-=0.75')
        .from('.hero-ctas .btn', { y: 24, opacity: 0, duration: 0.9, stagger: STAGGER * 2 }, '-=0.7')
        .from('.scroll-hint', { opacity: 0, y: -10, duration: 0.8 }, '-=0.5')
        .from('.hero-sky', { opacity: 0, scale: 1.08, duration: 2, ease: 'power2.out' }, 0);
    }
    tl.call(() => loop.play(), [], 0.9);
  };

  // Scroll: pin the hero briefly; it shrinks, the text fades, the globe zooms in.
  if (!reduced) {
    const st = gsap.timeline({
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: '+=70%',
        scrub: 0.6,
        pin: true,
        onUpdate: (self) => globe?.zoom(self.progress),
        onToggle: (self) => (self.isActive || self.progress < 1 ? loop.play() : loop.pause()),
      },
    });
    st.to(inner, { scale: 0.9, yPercent: -8, opacity: 0, ease: 'none' }, 0)
      .to('.scroll-hint', { opacity: 0, ease: 'none', duration: 0.3 }, 0)
      .to(hero, { scale: 0.94, borderRadius: 32, ease: 'none' }, 0);
  }
  return { intro };
}
