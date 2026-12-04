# Wayvik landing page

The animated intro page for Wayvik ("Sees the way. Books it for you."). It is a small
standalone Vite + TypeScript site. It does not depend on the React app in the folder above.

## Run it

```sh
cd landing
npm install
cp .env.example .env     # optional, see below
npm run dev              # http://localhost:5180
```

Build and preview the production version:

```sh
npm run build            # type-checks, then writes dist/
npm run preview          # serves dist/ at http://localhost:4173/landing/
```

The app in the folder above serves this page at `/`: its `npm run dev` and `npm run build`
build the page first, and `server/landing.ts` serves it in dev and preview. Production builds use the base
`/landing/` (see `vite.config.ts`), so the page's files sit under `/landing/` and never clash
with the app's `/assets/`. To host the page somewhere else, serve `dist/` so that it is
reachable at `/landing/` and set `VITE_APP_URL`.

## Settings (`.env`)

| Variable | What it does |
| --- | --- |
| `VITE_APP_URL` | Where "Book a trip" and "Plan a trip" go: the Wayvik app's address, without a trailing slash. Leave it empty (the default) when the app serves this page at `/`. |
| `VITE_WAITLIST_URL` | Where the early-access form POSTs `{"email": "..."}` as JSON. Leave it empty to turn sign-ups off. In dev the animation still plays and says that nothing was sent. |

## How it's built

- **GSAP + ScrollTrigger** run every scroll animation. MotionPath flies the planes.
- **Lenis** handles smooth scrolling. It is driven by GSAP's ticker so ScrollTrigger stays in sync.
- **SplitType** splits headings into words and characters for the masked reveals.
- **Three.js** draws the hero globe. It is loaded only when needed, and a 2D canvas draws the globe where WebGL is unavailable.
- Fonts are self-hosted with Fontsource: Space Grotesk for headlines, Inter for body text.
- The destination photos come from Unsplash URLs and are lazy-loaded. Every other picture is SVG or CSS.

```
src/
  main.ts            boots the shared layer, then each section in page order
  core/              shared motion: smooth scroll, cursor, progress bar, reveals,
                     parallax, background colour shifts, motion settings
  sections/          one file per section's animation logic
                     (preloader, navbar, hero, globe, stats, modes, how, voice,
                      bento, business, destinations, testimonials, cta, footer)
  styles/            base + tokens, chrome (cursor/nav/progress), hero,
                     sections, features, closing
```

Sections are set up in page order on purpose: the pinned sections (hero, how it works and the voice phone)
add scroll distance, and the triggers below them have to account for it.

## Light and dark

The page is dark by default. The sun/moon switch in the navbar changes it to a daytime look:
- `src/styles/light.css` holds the light styles, under `html[data-theme="light"]`.
- Sections fade between their `data-bg-light` colours instead of `data-bg`.
- The globe turns light.

The choice is saved as `wayvik-theme` in localStorage, the same setting the app's theme button
uses, so a choice made on either one carries over. `index.html` applies it before the first paint.

## Accessibility and motion

- With `prefers-reduced-motion: reduce`, Lenis, pinning, parallax and the looping animations
  are switched off. Content still fades in, and the looping pieces (the ticket flip, the voice waveform)
  show their end state.
- The custom cursor, the 3D tilt and the magnetic buttons apply only to devices with a fine
  pointer and hover. Touch devices keep the normal behaviour.
- Animations touch only `transform` and `opacity`.

## Placeholder content

The partner logos, stats, testimonial names and quotes, weather and "from ₹X" fares are all
example content. The page says so where it shows them. Replace them before launch.
