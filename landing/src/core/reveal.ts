// Headings reveal word by word: each word slides up out of a mask as it enters the viewport.
import SplitType from 'split-type';
import { $$, gsap, reduced, STAGGER } from './motion';

/** Wraps each word in an overflow mask so it can slide up from below the line. */
export function maskWords(el: HTMLElement): HTMLElement[] {
  const split = new SplitType(el, { types: 'words' });
  const words = split.words ?? [];
  for (const w of words) {
    const mask = document.createElement('span');
    mask.className = 'mask';
    w.parentNode!.insertBefore(mask, w);
    mask.appendChild(w);
  }
  return words;
}

export function initReveals(): void {
  for (const el of $$('[data-reveal]')) {
    el.setAttribute('aria-label', el.textContent?.trim() ?? '');
    const words = maskWords(el);
    words.forEach((w) => w.setAttribute('aria-hidden', 'true'));
    const from = reduced ? { opacity: 0 } : { yPercent: 115, rotate: 3 };
    gsap.from(words, {
      ...from,
      duration: reduced ? 0.6 : 1.1,
      ease: 'expo.out',
      stagger: STAGGER,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  }
}
