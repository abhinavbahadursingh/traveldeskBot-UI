import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const PATH = 'M0 16 C 160 2, 320 22, 500 12 S 840 4, 1000 14';
const PLANE = 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z';

/** Scroll progress as on the landing page: a flight path across the top that fills in as the
 *  page scrolls, with a plane riding its tip. Hidden on pages too short to scroll. */
export function ScrollFlight() {
  const { pathname } = useLocation();
  const root = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const fill = useRef<SVGPathElement>(null);
  const plane = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current, s = svg.current, f = fill.current, p = plane.current;
    if (!el || !s || !f || !p) return;
    const len = f.getTotalLength();
    f.style.strokeDasharray = `${len}`;
    let frame = 0;
    const place = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      el.classList.toggle('on', max > 80);
      const t = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      f.style.strokeDashoffset = `${len * (1 - t)}`;
      // The SVG is stretched to the window: map viewBox points to pixels for the plane.
      const w = s.clientWidth, h = s.clientHeight;
      const at = f.getPointAtLength(len * t);
      const ahead = f.getPointAtLength(Math.min(len, len * t + 4));
      const behind = f.getPointAtLength(Math.max(0, len * t - 4));
      const angle = (Math.atan2(((ahead.y - behind.y) / 24) * h, ((ahead.x - behind.x) / 1000) * w) * 180) / Math.PI;
      p.style.transform = `translate3d(${(at.x / 1000) * w}px, ${(at.y / 24) * h}px, 0) translate(-50%, -50%) rotate(${angle}deg)`;
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(place); };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    // Pages grow as their data arrives.
    const ro = new ResizeObserver(queue);
    ro.observe(document.body);
    place();
    return () => { window.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); ro.disconnect(); cancelAnimationFrame(frame); };
  }, [pathname]);

  return (
    <div ref={root} className="sf" aria-hidden="true">
      <svg ref={svg} viewBox="0 0 1000 24" preserveAspectRatio="none">
        <path className="sf-track" d={PATH} />
        <path ref={fill} className="sf-fill" d={PATH} />
      </svg>
      <span ref={plane} className="sf-plane"><svg viewBox="0 0 24 24"><path transform="rotate(90 12 12)" d={PLANE} /></svg></span>
    </div>
  );
}
