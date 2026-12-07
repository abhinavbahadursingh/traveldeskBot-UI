import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PlanItem } from '../../services/plan';
import { mapStops, type MapStop } from '../../lib/planView';

interface Props {
  items: PlanItem[]; // the day's stops; ones without coordinates are left off the map
  selected: number; // index into items
  onSelect: (index: number) => void;
}

/**
 * A map pin: a teardrop whose point sits on the spot, with the visit numbers
 * ("2·6" when the day comes back here) in its head, coloured by what it is.
 * The head is a square with three round corners, turned 45° about its square
 * corner, so that corner is the point; the icon's anchor is that point.
 */
const pinIcon = (stop: MapStop) => {
  const label = stop.numbers.join('·');
  const size = 26 + Math.max(0, label.length - 3) * 4; // the head's side, before turning
  const box = Math.ceil(size * Math.SQRT2);
  const font = label.length <= 2 ? 12 : label.length <= 3 ? 10.5 : 9.5;
  return L.divIcon({
    className: 'pl-pin ' + stop.type,
    html: '<span class="pl-pin-b" style="left:' + box / 2 + 'px;top:' + (box - size) + 'px;width:' + size + 'px;height:' + size
      + 'px;font-size:' + font + 'px"><span>' + label + '</span></span>',
    iconSize: [box, box],
    iconAnchor: [box / 2, box],
    tooltipAnchor: [0, -box],
  });
};

/** What a pin's tooltip says: each visit, numbered. Built as text, never HTML: titles come from the planner. */
const pinTip = (stop: MapStop) => {
  const el = document.createElement('div');
  stop.numbers.forEach((n, k) => {
    const row = document.createElement('div');
    row.textContent = n + '. ' + stop.titles[k];
    el.appendChild(row);
  });
  return el;
};

/** A chevron halfway along a leg, pointing the way the day goes. */
const arrowIcon = (deg: number) => L.divIcon({
  className: 'pl-arrow',
  html: '<svg viewBox="0 0 12 12" width="16" height="16" style="transform:rotate(' + deg.toFixed(1) + 'deg)" aria-hidden="true"><path d="M3 2l5 4-5 4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

/** The day on a map: a numbered pin per stop (same numbers as the timeline), joined in visit order. */
export function PlanMap({ items, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef<{ stop: MapStop; marker: L.Marker }[]>([]);
  const pick = useRef(onSelect);
  pick.current = onSelect;
  const sel = useRef(selected);
  sel.current = selected;
  const day = useMemo(() => mapStops(items), [items]);

  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; layer.current = null; };
  }, []);

  // A new day (or a changed plan): redraw the route and pins, and fit them.
  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const { stops, route } = day;
    const path: L.LatLngTuple[] = route.map((s) => [stops[s].lat, stops[s].lng]);
    if (path.length > 1) {
      L.polyline(path, { className: 'pl-route-edge', weight: 7, opacity: 1, interactive: false }).addTo(g);
      L.polyline(path, { className: 'pl-route', weight: 3.5, opacity: 0.9, interactive: false }).addTo(g);
      for (let k = 1; k < path.length; k++) {
        const a = m.project(path[k - 1], 0), b = m.project(path[k], 0);
        if (a.distanceTo(b) < 1e-6) continue;
        const mid = m.unproject(a.add(b).divideBy(2), 0);
        const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        L.marker(mid, { icon: arrowIcon(deg), interactive: false, keyboard: false, zIndexOffset: -500 }).addTo(g);
      }
    }
    markers.current = stops.map((stop) => {
      const marker = L.marker([stop.lat, stop.lng], { icon: pinIcon(stop), alt: stop.titles.join(', '), keyboard: false, riseOnHover: true });
      marker.bindTooltip(pinTip(stop), { direction: 'top', className: 'pl-pin-tip', opacity: 1 });
      marker.on('click', () => {
        // Clicking a pin you come back to steps through its visits.
        const at = stop.items.indexOf(sel.current);
        pick.current(stop.items[at < 0 ? 0 : (at + 1) % stop.items.length]);
      });
      marker.addTo(g);
      return { stop, marker };
    });
    if (stops.length) m.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 14 });
    else m.setView([20.6, 78.9], 4); // India, when the day has no stops with coordinates
  }, [day]);

  // The selected stop: a bigger pin with a ring, brought to the front.
  useEffect(() => {
    markers.current.forEach(({ stop, marker }) => {
      const on = stop.items.includes(selected);
      marker.getElement()?.classList.toggle('on', on);
      marker.setZIndexOffset(on ? 1000 : 0);
      if (on && map.current && !map.current.getBounds().contains(marker.getLatLng())) map.current.panTo(marker.getLatLng());
    });
  }, [selected, day]);

  const named = items.filter((i) => i.lat != null && i.lng != null).map((i, k) => (k + 1) + '. ' + i.title);
  return (
    <div
      ref={box}
      className="pl-map"
      role="img"
      aria-label={named.length ? 'Map of the day’s stops in order: ' + named.join(', ') : 'Map: no stops with a location on this day'}
    />
  );
}
