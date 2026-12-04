// Testimonials (placeholders): a 3D stack that rotates every few seconds. The front card
// flies off and goes to the back; its quote types itself out. Pauses on hover or focus.
import { $, $$, gsap, reduced } from '../core/motion';

export function initTestimonials(): void {
  const stack = $('.stack')!;
  const cards = $$('.quote', stack);
  const dots = $('.stack-dots')!;
  let order = cards.map((_, i) => i);
  let typing: gsap.core.Tween | null = null;
  let timer: gsap.core.Tween | null = null;
  let paused = false;

  dots.innerHTML = cards.map((_, i) => `<button type="button" role="tab" aria-label="Testimonial ${i + 1}"></button>`).join('');
  const dotBtns = $$('button', dots);

  const type = (card: HTMLElement) => {
    const p = $('blockquote p', card)!;
    const text = card.dataset.text ?? '';
    typing?.kill();
    if (reduced) { p.textContent = text; return; }
    const s = { n: 0 };
    typing = gsap.to(s, { n: text.length, duration: text.length * 0.025, ease: 'none', onUpdate: () => { p.textContent = text.slice(0, Math.round(s.n)); } });
  };

  const layout = (animate: boolean) => {
    order.forEach((idx, pos) => {
      const card = cards[idx];
      const vars = { y: pos * -22, z: pos * -90, scale: 1 - pos * 0.06, opacity: pos > 2 ? 0 : 1 - pos * 0.22, rotationX: reduced ? 0 : 4, zIndex: cards.length - pos };
      if (animate) gsap.to(card, { ...vars, duration: 0.9, ease: 'expo.out' }); else gsap.set(card, vars);
      card.setAttribute('aria-hidden', String(pos !== 0));
    });
    dotBtns.forEach((b, i) => b.setAttribute('aria-selected', String(i === order[0])));
    type(cards[order[0]]);
  };

  const goTo = (target: number) => {
    if (order[0] === target) return;
    const front = cards[order[0]];
    gsap.timeline()
      .to(front, { x: reduced ? 0 : -260, rotation: reduced ? 0 : -10, opacity: 0, duration: 0.5, ease: 'power3.in' })
      .add(() => {
        while (order[0] !== target) order = [...order.slice(1), order[0]];
        gsap.set(front, { x: 0, rotation: 0 });
        layout(true);
      });
    schedule();
  };
  const next = () => goTo(order[1]);
  const schedule = () => {
    timer?.kill();
    timer = gsap.delayedCall(6.5, () => { if (!paused) next(); else schedule(); });
  };

  dotBtns.forEach((b, i) => b.addEventListener('click', () => goTo(i)));
  stack.addEventListener('pointerenter', () => { paused = true; });
  stack.addEventListener('pointerleave', () => { paused = false; });
  stack.addEventListener('focusin', () => { paused = true; });
  stack.addEventListener('focusout', () => { paused = false; });

  gsap.set(stack, { perspective: 1200 });
  layout(false);
  gsap.from(stack, {
    y: reduced ? 0 : 60, opacity: 0, duration: 1.1, ease: 'expo.out',
    scrollTrigger: { trigger: stack, start: 'top 80%', once: true, onEnter: () => { type(cards[order[0]]); schedule(); } },
  });
}
