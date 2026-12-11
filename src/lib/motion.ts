// App-wide motion in the spirit of the landing page (landing/src/core). One global layer, started
// once from main.tsx, so every page gets it without page code changing:
//   - reveal:   cards, rows and tiles below the fold rise in as they scroll into view, staggered
//   - counters: summary numbers count up from 0 the first time they show a value
//   - glow:     a border glow follows the pointer across cards (CSS reads --mx / --my)
//   - magnetic: primary buttons lean toward the pointer (the CSS `translate` property, so it
//               never fights the transforms the stylesheets already use)
// React owns the DOM, so this only sets data attributes, CSS variables and, for counters, the
// characters of an existing text node, and it stops a counter as soon as React changes it.
// Everything is skipped with prefers-reduced-motion; glow and magnetic need a fine pointer.

const REVEAL = [
  '.bk-panel', '.bk-stat', '.bk-fl-wrap', '.bk-wait', '.bk-up', '.bk-group li',
  ':where(.page-dash) .row', '.gst-table tbody tr', '.adm-table tbody tr',
  '.pl-card', '.pl-tl-item', '.pl-place', '.pl-alt', '.ids-card',
].join(',');
const COUNT = '.bk-stat b, .gst-kpi-v, .adm-kpi b';
const GLOW = '.bk-panel, .bk-stat, .bk-fl';
const MAGNETIC = '.bk-primary:not(:disabled), .pl-mic';
/** Dialogs and drawers open fast and stay put: nothing in them is held back for a reveal. */
const NO_REVEAL_INSIDE = '.bk-modal, .drawer, .modal, .pl-sheet';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ------------------------------------------------------------------ reveal */

let revealObserver: IntersectionObserver | null = null;
const seen = new WeakSet<Element>();

function setupReveal(): IntersectionObserver {
  return new IntersectionObserver((entries) => {
    let i = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      revealObserver!.unobserve(el);
      // Stagger the ones that arrive together, like the landing page's tiles.
      // Set inline: some rows carry an inline animationDelay for their first-paint stagger
      // (460ms + 60ms a row), which would otherwise hold row 30 back for over 2s.
      el.style.animationDelay = `${Math.min(i++, 6) * 45}ms`;
      el.dataset.rv = 'in';
      // data-rv stays "in": removing it would restart any entrance animation the page's own CSS gives this element.
    }
  }, { rootMargin: '0px 0px -4% 0px', threshold: 0 });
}

function scanReveal(root: ParentNode): void {
  if (!revealObserver) return;
  const fold = window.innerHeight;
  root.querySelectorAll<HTMLElement>(REVEAL).forEach((el) => {
    if (seen.has(el)) return;
    seen.add(el);
    // Only what is still below the fold waits; what's on screen is left to the page's own entrance.
    if (el.closest(NO_REVEAL_INSIDE)) return;
    if (el.getBoundingClientRect().top < fold) return;
    el.dataset.rv = 'wait';
    revealObserver!.observe(el);
  });
}

/* ------------------------------------------------------------------ counters */

const counted = new WeakSet<Element>();
let countObserver: IntersectionObserver | null = null;

function firstNumberNode(el: Element): Text | null {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/\d/.test(n.nodeValue ?? '')) return n as Text;
  return null;
}

function countUp(el: Element): void {
  const node = firstNumberNode(el);
  if (!node) return; // still loading ("—"): tried again when the text changes
  const original = node.nodeValue!;
  const m = original.match(/\d[\d,]*(\.\d+)?/);
  if (!m) return;
  const target = parseFloat(m[0].replace(/,/g, ''));
  counted.add(el);
  if (!target || !isFinite(target)) return;
  const decimals = m[1] ? m[1].length - 1 : 0;
  // Keep the page's own grouping: Indian lakhs (1,46,795), Western (146,795) or none.
  const locale = /\d,\d{2},\d{3}/.test(m[0]) ? 'en-IN' : 'en-US';
  const grouped = m[0].includes(',');
  const fmt = (v: number) => v.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped });
  const before = original.slice(0, m.index), after = original.slice(m.index! + m[0].length);
  const start = performance.now(), dur = 1100;
  let last = '';
  const step = (now: number) => {
    // React re-rendered this text (new data): stop and leave its value alone.
    if (last && node.nodeValue !== last) return;
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(2, -10 * t); // expo out, as on the landing page
    last = t < 1 ? before + fmt(target * eased) + after : original;
    node.nodeValue = last;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function scanCounters(root: ParentNode): void {
  if (!countObserver) return;
  root.querySelectorAll(COUNT).forEach((el) => {
    if (counted.has(el)) return;
    countObserver!.unobserve(el);
    countObserver!.observe(el);
  });
}

/* ------------------------------------------------------------------ pointer: glow + magnetic */

function setupPointer(): void {
  let frame = 0;
  let last: PointerEvent | null = null;
  let magnet: HTMLElement | null = null;
  const release = () => { if (magnet) { magnet.style.translate = ''; magnet = null; } };

  const apply = () => {
    frame = 0;
    const e = last!;
    const t = e.target instanceof Element ? e.target : null;
    const card = t?.closest<HTMLElement>(GLOW);
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    }
    const btn = t?.closest<HTMLElement>(MAGNETIC) ?? null;
    if (btn !== magnet) release();
    if (btn) {
      const r = btn.getBoundingClientRect();
      const pull = Math.min(1, 120 / Math.max(r.width, r.height)); // big buttons move less
      btn.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.22 * pull}px ${(e.clientY - r.top - r.height / 2) * 0.3 * pull}px`;
      magnet = btn;
    }
  };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    last = e;
    if (!frame) frame = requestAnimationFrame(apply);
  }, { passive: true });
  document.addEventListener('pointerleave', release);
  document.addEventListener('pointerdown', release);
}

/* ------------------------------------------------------------------ start */

let started = false;

export function startMotion(): void {
  if (started || reduced()) return;
  started = true;
  document.documentElement.dataset.motion = 'on';

  revealObserver = setupReveal();
  countObserver = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { countObserver!.unobserve(e.target); countUp(e.target); }
  }, { threshold: 0.4 });
  if (finePointer()) setupPointer();

  // Pages render (and load data) after this runs: watch for new content and changed numbers.
  let queued = 0;
  const scan = () => { queued = 0; scanReveal(document); scanCounters(document); };
  new MutationObserver(() => { if (!queued) queued = requestAnimationFrame(scan); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();
}
