// Scroll progress: a flight path across the top that fills in, with a plane riding its tip.
import { $, ScrollTrigger } from './motion';

export function initProgress(): void {
  const root = $('.progress')!;
  const svg = $<SVGSVGElement>('.progress-svg', root)!;
  const fill = $<SVGPathElement>('.progress-fill', root)!;
  const plane = $('.progress-plane', root)!;
  const len = fill.getTotalLength();
  fill.style.strokeDasharray = `${len}`;

  const place = (p: number) => {
    fill.style.strokeDashoffset = `${len * (1 - p)}`;
    // The SVG is stretched to the window: map viewBox points to pixels for the plane.
    const w = svg.clientWidth, h = svg.clientHeight;
    const at = fill.getPointAtLength(len * p);
    const ahead = fill.getPointAtLength(Math.min(len, len * p + 4));
    const behind = fill.getPointAtLength(Math.max(0, len * p - 4));
    const angle = Math.atan2(((ahead.y - behind.y) / 24) * h, ((ahead.x - behind.x) / 1000) * w) * 180 / Math.PI;
    plane.style.transform = `translate3d(${(at.x / 1000) * w}px, ${(at.y / 24) * h}px, 0) translate(-50%, -50%) rotate(${angle}deg)`;
  };

  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => place(self.progress),
    onRefresh: (self) => place(self.progress),
  });
  place(0);
}
