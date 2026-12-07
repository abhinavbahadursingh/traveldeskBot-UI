// Footer: newsletter sign-up, language picker, and the giant WAYVIK wordmark rising as you reach the bottom.
// Design notes: design/footer-redesign.md in the UI repo.
import { $, $$, gsap, reduced } from '../core/motion';

const newsletterUrl = import.meta.env.VITE_NEWSLETTER_URL as string | undefined;
const LANG_KEY = 'wayvik-lang';

/** Languages the site is actually translated into. Only English so far. */
const AVAILABLE = new Set(['en']);

function initNewsletter(foot: HTMLElement): void {
  const form = $<HTMLFormElement>('.foot-news-form', foot)!;
  const input = $<HTMLInputElement>('input', form)!;
  const button = $<HTMLButtonElement>('button', form)!;
  const note = $('.foot-news-note', foot)!;
  const say = (text: string, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };

  input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = input.value.trim();
    if (!email || !input.checkValidity()) {
      input.setAttribute('aria-invalid', 'true');
      say('Please enter a valid email address, like you@company.com.', true);
      input.focus();
      return;
    }
    if (!newsletterUrl) {
      // Not connected yet: say so plainly rather than pretend it worked.
      say(import.meta.env.DEV
        ? 'Demo: nothing was sent. Set VITE_NEWSLETTER_URL to collect sign-ups.'
        : 'The newsletter starts soon. Please check back.');
      return;
    }
    button.disabled = true;
    say('Subscribing…');
    try {
      const res = await fetch(newsletterUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, source: 'footer' }) });
      if (!res.ok) throw new Error(String(res.status));
      say('You’re subscribed. Look out for our next issue.');
      form.reset();
    } catch {
      say('That didn’t go through. Please try again.', true);
    } finally {
      button.disabled = false;
    }
  });
}

function initLanguage(foot: HTMLElement): void {
  const select = $<HTMLSelectElement>('#foot-lang', foot)!;
  const note = $('#foot-lang-note', foot)!;
  const saved = localStorage.getItem(LANG_KEY);
  if (saved && [...select.options].some((o) => o.value === saved)) select.value = saved;

  const describe = () => {
    const opt = select.selectedOptions[0];
    // The page itself stays English (lang="en") until a translation exists, so screen readers keep
    // reading it with the right voice; the choice is remembered for when it does.
    note.textContent = AVAILABLE.has(select.value)
      ? ''
      : opt.textContent + ' is coming soon. The site is in English for now; we’ll remember your choice.';
  };
  describe();
  select.addEventListener('change', () => {
    localStorage.setItem(LANG_KEY, select.value);
    describe();
  });
}

export function initFooter(): void {
  const foot = $('.foot')!;
  $$('[data-year]', foot).forEach((el) => { el.textContent = String(new Date().getFullYear()); });
  initNewsletter(foot);
  initLanguage(foot);

  const letters = $$('.wordmark span', foot);
  gsap.from(letters, {
    yPercent: reduced ? 0 : 110,
    opacity: reduced ? 0 : 1,
    ease: 'expo.out',
    stagger: 0.07,
    scrollTrigger: { trigger: '.wordmark', start: 'top bottom', end: 'bottom bottom', scrub: reduced ? false : 1, once: reduced },
    duration: reduced ? 0.8 : 1,
  });
  gsap.from('.foot-top > *, .foot-links > nav', { y: reduced ? 0 : 24, opacity: 0, duration: 0.9, stagger: 0.08, scrollTrigger: { trigger: foot, start: 'top 90%', once: true } });
}
