import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PlanItem } from '../../services/plan';

interface Props {
  items: PlanItem[]; // the day's stops; ones without coordinates are left off the map
  selected: number; // index into items
  onSelect: (index: number) => void;
}

const pinIcon = (n: number, on: boolean) => L.divIcon({
  className: 'pl-pin' + (on ? ' on' : ''),
  html: String(n),
  iconSize: on ? [28, 28] : [22, 22],
  iconAnchor: on ? [14, 14] : [11, 11],
});

/** The day on a map: a numbered pin per stop (same numbers as the timeline) joined by a route. */
export function PlanMap({ items, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef<Map<number, L.Marker>>(new Map());
  const pick = useRef(onSelect);
  pick.current = onSelect;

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

  // A new day (or a changed plan): redraw pins and the route, and fit them.
  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    markers.current.clear();
    const pts: L.LatLngTuple[] = [];
    items.forEach((it, i) => {
      if (it.lat == null || it.lng == null) return;
      const at: L.LatLngTuple = [it.lat, it.lng];
      pts.push(at);
      const mk = L.marker(at, { icon: pinIcon(i + 1, false), title: (i + 1) + '. ' + it.title, alt: it.title, keyboard: false });
      mk.on('click', () => pick.current(i));
      mk.addTo(g);
      markers.current.set(i, mk);
    });
    if (pts.length > 1) L.polyline(pts, { color: '#2563eb', weight: 3, opacity: 0.7, dashArray: '6 6' }).addTo(g);
    if (pts.length) m.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 14 });
    else m.setView([20.6, 78.9], 4); // India, when the day has no stops with coordinates
  }, [items]);

  // The selected stop: a bigger blue pin, brought to the front.
  useEffect(() => {
    markers.current.forEach((mk, i) => {
      const on = i === selected;
      mk.setIcon(pinIcon(i + 1, on));
      mk.setZIndexOffset(on ? 1000 : 0);
      if (on && map.current && !map.current.getBounds().contains(mk.getLatLng())) map.current.panTo(mk.getLatLng());
    });
  }, [selected, items]);

  const named = items.filter((i) => i.lat != null && i.lng != null).map((i) => i.title);
  return (
    <div
      ref={box}
      className="pl-map"
      role="img"
      aria-label={named.length ? 'Map of the day’s stops: ' + named.join(', ') : 'Map: no stops with a location on this day'}
    />
  );
}
