// Navbar: clear over the hero, frosted glass once you scroll; hides going down, returns going up.
// Links swap their letters on hover (one row rolls up as the next rolls in).
import { $, $$, ScrollTrigger } from '../core/motion';

function rollLetters(a: HTMLElement): void {
  const text = a.textContent ?? '';
  a.setAttribute('aria-label', text);
  const row = (hidden: boolean) =>
    `<span class="roll-row"${hidden ? ' aria-hidden="true"' : ''}>` +
    [...text].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('') +
    '</span>';
  a.innerHTML = `<span class="roll" aria-hidden="true">${row(false)}${row(true)}</span>`;
}

export function initNavbar(): void {
  const nav = $('[data-nav]')!;
  $$('[data-roll]', nav).forEach(rollLetters);

  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      nav.classList.toggle('is-scrolled', y > 40);
      if (nav.classList.contains('menu-open')) return;
      nav.classList.toggle('is-hidden', self.direction === 1 && y > 240);
    },
  });

  // Phone menu
  const burger = $<HTMLButtonElement>('.nav-burger', nav)!;
  const close = () => { nav.classList.remove('menu-open'); burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-label', 'Open menu'); };
  burger.addEventListener('click', () => {
    const open = !nav.classList.contains('menu-open');
    nav.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  $$('.nav-sheet a', nav).forEach((a) => a.addEventListener('click', close));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}
