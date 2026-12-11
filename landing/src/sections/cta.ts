// Final call to action: layered mountains drift (parallax via data-speed). Sending the
// form flies a paper plane off and bursts confetti, once the address is accepted.
import { $, gsap, reduced } from '../core/motion';

const endpoint = import.meta.env.VITE_WAITLIST_URL as string | undefined;
const CONFETTI = ['#FF7A6B', '#FFB066', '#FFD88A', '#40D8FF', '#ffffff'];

function confetti(from: HTMLElement): void {
  if (reduced) return;
  const r = from.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'confetti';
  document.body.appendChild(layer);
  for (let i = 0; i < 48; i++) {
    const bit = document.createElement('i');
    bit.style.background = CONFETTI[i % CONFETTI.length];
    bit.style.left = `${r.left + r.width / 2}px`;
    bit.style.top = `${r.top + r.height / 2}px`;
    layer.appendChild(bit);
    const angle = Math.random() * Math.PI * 2;
    const power = 120 + Math.random() * 220;
    gsap.timeline({ onComplete: () => bit.remove() })
      .to(bit, { x: Math.cos(angle) * power, y: Math.sin(angle) * power - 120, rotation: gsap.utils.random(-540, 540), duration: 0.9, ease: 'power3.out' })
      .to(bit, { y: '+=260', opacity: 0, duration: 1.1, ease: 'power1.in' });
  }
  gsap.delayedCall(2.4, () => layer.remove());
}

function flyPlane(plane: SVGElement): void {
  if (reduced) return;
  gsap.timeline()
    .set(plane, { opacity: 1, x: 0, y: 0, rotation: 0, scale: 1 })
    .to(plane, {
      duration: 1.3, ease: 'power2.in',
      motionPath: { path: [{ x: 40, y: -30 }, { x: 160, y: -10 }, { x: 320, y: -160 }, { x: 520, y: -320 }], curviness: 1.4, autoRotate: true },
    })
    .to(plane, { opacity: 0, duration: 0.25 }, '-=0.3');
}

export function initCta(): void {
  const form = $<HTMLFormElement>('.cta-form')!;
  const input = $<HTMLInputElement>('input', form)!;
  const note = $('.cta-note')!;
  const plane = $<SVGElement>('.paper-plane', form)!;
  const button = $<HTMLButtonElement>('button', form)!;

  gsap.from('.cta-inner > :not(h2)', { y: reduced ? 0 : 30, opacity: 0, duration: 1, stagger: 0.1, scrollTrigger: { trigger: '.cta', start: 'top 70%', once: true } });
  gsap.from('.cta-sun', { scale: 0.6, opacity: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.cta', start: 'top 75%', once: true } });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!input.checkValidity() || !input.value.trim()) {
      note.textContent = 'Please enter a valid email address.';
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      input.focus();
      return;
    }
    const email = input.value.trim();
    if (!endpoint) {
      // Sign-ups aren't connected yet. In development the animation still plays.
      if (import.meta.env.DEV) {
        flyPlane(plane); confetti(button);
        note.textContent = 'Demo: nothing was sent. Set VITE_WAITLIST_URL to collect sign-ups.';
      } else {
        note.textContent = 'Early access opens soon. Please check back.';
      }
      return;
    }
    button.disabled = true;
    note.textContent = 'Sending…';
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      if (!res.ok) throw new Error(String(res.status));
      flyPlane(plane); confetti(button);
      note.textContent = "You're on the list. We'll write to you soon.";
      form.reset();
    } catch {
      note.textContent = "That didn't go through. Please try again.";
    } finally {
      button.disabled = false;
    }
  });
}
