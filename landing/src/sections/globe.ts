// The hero globe: a slowly turning dotted Earth with glowing flight arcs that keep drawing
// between cities. Three.js is loaded only when the hero needs it; without WebGL a 2D
// canvas draws the same globe. Rendering pauses while the hero is off screen.
import { reduced } from '../core/motion';
import { currentTheme } from '../core/theme';

export interface Globe {
  /** 0 → 1 as the hero scrolls away: the globe comes closer. */
  zoom: (p: number) => void;
}

const CITIES: [number, number][] = [
  [28.6, 77.2], [19.07, 72.88], [15.5, 73.8], [12.97, 77.59], [22.57, 88.36], // Delhi, Mumbai, Goa, Bengaluru, Kolkata
  [25.2, 55.27], [1.35, 103.82], [-8.4, 115.19], [13.75, 100.5], [35.68, 139.69], // Dubai, Singapore, Bali, Bangkok, Tokyo
  [48.85, 2.35], [51.5, -0.12], [40.71, -74.0], [-33.87, 151.21], [-1.29, 36.82], // Paris, London, New York, Sydney, Nairobi
];
const HOME = 4; // the first five are Indian cities: most arcs start from one

const DEG = Math.PI / 180;
/** Lat/lng → point on the unit sphere (y up). */
function toXYZ(lat: number, lng: number): [number, number, number] {
  const phi = (90 - lat) * DEG;
  const theta = (lng + 180) * DEG;
  return [-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
}

/** Evenly spread points on a sphere (Fibonacci lattice). */
function lattice(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    out.set([Math.cos(golden * i) * r, y, Math.sin(golden * i) * r], i * 3);
  }
  return out;
}

function pickPair(): [number, number] {
  const a = Math.random() < 0.75 ? Math.floor(Math.random() * (HOME + 1)) : Math.floor(Math.random() * CITIES.length);
  let b = a;
  while (b === a) b = Math.floor(Math.random() * CITIES.length);
  return [a, b];
}

/** Points along a raised arc between two cities (the higher, the farther apart). */
function arcPoints(a: number, b: number, steps: number): number[][] {
  const p = toXYZ(...CITIES[a]);
  const q = toXYZ(...CITIES[b]);
  const dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const ang = Math.acos(Math.min(1, Math.max(-1, dot)));
  const lift = 0.15 + ang * 0.28;
  const pts: number[][] = [];
  const sin = Math.sin(ang) || 1e-6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // slerp on the sphere, then lift by a sine bump
    const s1 = Math.sin((1 - t) * ang) / sin;
    const s2 = Math.sin(t * ang) / sin;
    const h = 1 + Math.sin(Math.PI * t) * lift;
    pts.push([(p[0] * s1 + q[0] * s2) * h, (p[1] * s1 + q[1] * s2) * h, (p[2] * s1 + q[2] * s2) * h]);
  }
  return pts;
}

/** Turn so a lat/lng faces the camera (+z). */
function facing(lat: number, lng: number): number {
  const [x, , z] = toXYZ(lat, lng);
  return Math.atan2(-x, z);
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Calls `frame` every animation frame while the canvas is on screen and the tab is visible. */
function runWhileVisible(canvas: HTMLCanvasElement, frame: (t: number) => void): void {
  let visible = true;
  let raf = 0;
  const loop = (t: number) => { frame(t); raf = requestAnimationFrame(loop); };
  const sync = () => {
    cancelAnimationFrame(raf);
    if (visible && !document.hidden) raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();
}

export async function initGlobe(canvas: HTMLCanvasElement): Promise<Globe> {
  if (hasWebGL()) {
    try { return await threeGlobe(canvas); } catch { /* fall through to 2D */ }
  }
  return canvasGlobe(canvas);
}

/* ------------------------------------------------------------------ Three.js */

async function threeGlobe(canvas: HTMLCanvasElement): Promise<Globe> {
  const THREE = await import('three');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const BASE_Z = 5.4;
  camera.position.set(0, 0, BASE_Z);

  const globe = new THREE.Group();
  globe.position.y = -1.32;
  globe.rotation.x = 0.32;
  scene.add(globe);
  const spin = new THREE.Group();
  spin.rotation.y = facing(20, 78);
  globe.add(spin);

  // Day (light theme) or night: read every frame, so switching the theme recolours the globe at once.
  // Night glows (additive blending); additive vanishes on a light page, so day draws solid colours.
  const isDay = () => currentTheme() === 'light';
  const DAY_ARCS = [0x0a86b4, 0xe8841f, 0xf0614f, 0x13a396];
  const NIGHT_ARCS = [0x5ed6f0, 0xffb066, 0xff7a6b, 0x6ff2e0];

  // Core: hides the dots on the far side. Navy at night, near-white by day.
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x0b1026 });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(0.985, 64, 64), coreMat));

  // The dotted surface: brighter toward the rim (fresnel), cyan tinted.
  const dots = new THREE.BufferGeometry();
  dots.setAttribute('position', new THREE.BufferAttribute(lattice(5200), 3));
  const dotMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uSize: { value: 2.2 * renderer.getPixelRatio() }, uDay: { value: 0 } },
    vertexShader: `
      uniform float uSize; varying float vRim;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * position);
        vRim = 1.0 - abs(dot(n, normalize(-mv.xyz)));
        gl_PointSize = uSize; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uDay; varying float vRim;
      void main(){
        float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
        vec3 night = mix(vec3(0.25,0.55,0.75), vec3(0.37,0.84,0.79), vRim);
        vec3 day = mix(vec3(0.06,0.36,0.55), vec3(0.04,0.52,0.70), vRim);
        gl_FragColor = vec4(mix(night, day, uDay), mix(0.22 + vRim * 0.45, 0.30 + vRim * 0.5, uDay));
      }`,
  });
  spin.add(new THREE.Points(dots, dotMat));

  // Atmosphere: a soft cyan glow around the edge.
  const atmoMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: { uDay: { value: 0 } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uDay; varying vec3 vN; void main(){ float i = pow(max(0.0, 0.62 - dot(vN, vec3(0.0,0.0,1.0))), 4.0) * 0.55; gl_FragColor = uDay > 0.5 ? vec4(0.04,0.53,0.75, i * 0.8) : vec4(0.25,0.85,1.0,1.0) * i; }',
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 64), atmoMat);
  globe.add(atmo);

  // Cities: small warm points.
  const cityGeo = new THREE.BufferGeometry();
  cityGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CITIES.flatMap(([a, b]) => toXYZ(a, b).map((v) => v * 1.005))), 3));
  // a round, soft dot texture (points are squares otherwise)
  const dotTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const cityMat = new THREE.PointsMaterial({ color: 0xffc27a, size: 0.06, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  spin.add(new THREE.Points(cityGeo, cityMat));

  let dayNow: boolean | null = null;
  const applyLook = () => {
    const day = isDay();
    if (day === dayNow) return;
    dayNow = day;
    coreMat.color.setHex(day ? 0xf4f8fd : 0x0b1026);
    dotMat.uniforms.uDay.value = day ? 1 : 0;
    atmoMat.uniforms.uDay.value = day ? 1 : 0;
    atmoMat.blending = day ? THREE.NormalBlending : THREE.AdditiveBlending;
    cityMat.color.setHex(day ? 0xe8841f : 0xffc27a);
    cityMat.blending = day ? THREE.NormalBlending : THREE.AdditiveBlending;
    for (const m of [atmoMat, cityMat]) m.needsUpdate = true;
  };

  // Flight arcs: each one draws in, its tail follows, then it's replaced.
  const STEPS = 80;
  interface Arc { line: InstanceType<typeof THREE.Line>; head: InstanceType<typeof THREE.Mesh>; pts: number[][]; born: number; life: number }
  const arcs: Arc[] = [];
  const headGeo = new THREE.SphereGeometry(0.008, 10, 10);
  const spawn = (now: number) => {
    const [a, b] = pickPair();
    const pts = arcPoints(a, b, STEPS);
    const geo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
    geo.setDrawRange(0, 0);
    const day = isDay();
    const palette = day ? DAY_ARCS : NIGHT_ARCS;
    const color = palette[Math.floor(Math.random() * palette.length)];
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, blending: day ? THREE.NormalBlending : THREE.AdditiveBlending }));
    const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: day ? 0xf0614f : 0xfff3d6 }));
    spin.add(line, head);
    arcs.push({ line, head, pts, born: now, life: 2600 + Math.random() * 900 });
  };

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the globe a similar share of the screen on tall phones.
    camera.position.z = BASE_Z * Math.max(1, 0.9 / camera.aspect) * zoomFactor;
    camera.updateProjectionMatrix();
  };
  let zoomFactor = 1;
  new ResizeObserver(resize).observe(canvas);
  resize();

  let last = 0;
  let nextSpawn = 0;
  const frame = (now: number) => {
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    applyLook();
    if (!reduced) spin.rotation.y += dt * 0.00006;
    if (now > nextSpawn && arcs.length < 9) {
      spawn(now);
      nextSpawn = now + (reduced ? 4000 : 520 + Math.random() * 420);
    }
    for (let i = arcs.length - 1; i >= 0; i--) {
      const a = arcs[i];
      const t = (now - a.born) / a.life; // 0..1 draws in, 1..1.6 the tail catches up
      const headI = Math.min(STEPS, Math.floor(Math.min(1, t) * STEPS));
      const tailI = t > 1 ? Math.floor(Math.min(1, (t - 1) / 0.6) * STEPS) : 0;
      a.line.geometry.setDrawRange(tailI, Math.max(0, headI - tailI + 1));
      a.head.position.set(...(a.pts[headI] as [number, number, number]));
      a.head.visible = t < 1.05;
      if (t >= 1.6) {
        spin.remove(a.line, a.head);
        a.line.geometry.dispose();
        (a.line.material as InstanceType<typeof THREE.Material>).dispose();
        (a.head.material as InstanceType<typeof THREE.Material>).dispose();
        arcs.splice(i, 1);
      }
    }
    renderer.render(scene, camera);
  };
  runWhileVisible(canvas, frame);

  return {
    zoom: (p) => {
      zoomFactor = 1 - p * 0.38;
      globe.position.y = -1.32 + p * 0.7;
      resize();
    },
  };
}

/* ------------------------------------------------------------------ 2D fallback */

function canvasGlobe(canvas: HTMLCanvasElement): Globe {
  const ctx = canvas.getContext('2d')!;
  const pts = lattice(1800);
  let zoom = 0;
  let rot = facing(20, 78);
  interface Arc { pts: number[][]; born: number; color: string }
  const arcs: Arc[] = [];
  let nextSpawn = 0;
  const nightColors = ['#5ed6f0', '#ffb066', '#ff7a6b'];
  const dayColors = ['#0a86b4', '#e8841f', '#f0614f'];

  const frame = (now: number) => {
    const dpr = Math.min(window.devicePixelRatio, 2);
    const w = canvas.clientWidth * dpr, h = canvas.clientHeight * dpr;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    const R = Math.min(w, h) * (0.42 + zoom * 0.25);
    const cx = w / 2, cy = h * (0.86 - zoom * 0.25);
    if (!reduced) rot += 0.0009;
    const tilt = 0.32;
    const project = ([x, y, z]: number[]) => {
      const c = Math.cos(rot), s = Math.sin(rot);
      const x1 = x * c + z * s, z1 = -x * s + z * c;
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
      return [cx + x1 * R, cy - y2 * R, z2];
    };
    const day = currentTheme() === 'light';
    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.2);
    glow.addColorStop(0, day ? 'rgba(10,134,180,0.18)' : 'rgba(64,216,255,0.25)');
    glow.addColorStop(1, day ? 'rgba(10,134,180,0)' : 'rgba(64,216,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.2, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < pts.length; i += 3) {
      const [px, py, pz] = project([pts[i], pts[i + 1], pts[i + 2]]);
      if (pz < 0) continue;
      ctx.fillStyle = day ? `rgba(10,110,150,${0.3 + (1 - pz) * 0.55})` : `rgba(94,214,201,${0.25 + (1 - pz) * 0.6})`;
      ctx.fillRect(px, py, 1.6 * dpr, 1.6 * dpr);
    }
    if (now > nextSpawn && arcs.length < 6) {
      const [a, b] = pickPair();
      arcs.push({ pts: arcPoints(a, b, 60), born: now, color: (day ? dayColors : nightColors)[arcs.length % 3] });
      nextSpawn = now + 700;
    }
    ctx.lineWidth = 1.4 * dpr;
    for (let i = arcs.length - 1; i >= 0; i--) {
      const a = arcs[i];
      const t = (now - a.born) / 2600;
      const head = Math.floor(Math.min(1, t) * 60);
      const tail = t > 1 ? Math.floor(Math.min(1, (t - 1) / 0.6) * 60) : 0;
      ctx.strokeStyle = a.color;
      ctx.beginPath();
      for (let j = tail; j <= head; j++) {
        const [px, py, pz] = project(a.pts[j]);
        if (pz < -0.1) { ctx.moveTo(px, py); continue; }
        if (j === tail) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      if (t >= 1.6) arcs.splice(i, 1);
    }
  };
  runWhileVisible(canvas, frame);
  return { zoom: (p) => { zoom = p; } };
}
