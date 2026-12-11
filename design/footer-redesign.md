# Wayvik footer redesign

Built into the landing page (`landing/index.html`, `landing/src/styles/closing.css`, `landing/src/sections/footer.ts`). The screenshots below are taken from the built page, so they show exactly what ships.

| Desktop (1440) | Tablet (820) | Phone (390) |
|---|---|---|
| ![Desktop](footer/footer-desktop.png) | ![Tablet](footer/footer-tablet.png) | ![Phone](footer/footer-phone.png) |

Light theme:
![Light theme](footer/footer-light.png)

Stress test: Hindi strings, German-length legal links and a right-to-left layout:
![Right-to-left stress test](footer/footer-stress-rtl.png)

## Layout

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [Wayvik logo]                        Travel smarter, once a month          │
│ Sees the way. Books it for you.      [ you@company.com      ][Subscribe]   │
│ The AI travel desk for business…     By subscribing you agree to Privacy.  │
│                                      Get the app [App Store] [Google Play] │
├───────────────────────────────────────────────────────────────────────────┤
│ PRODUCT            COMPANY                 SUPPORT                         │
│ Book a trip        About us                Help centre                     │
│ Plan with voice    Customer stories        Manage my bookings              │
│ Features           Pricing & early access  Contact sales                   │
│ How it works       Careers                 Contact support                 │
│ For business       Press                   Accessibility                   │
│                                                                            │
│               ..⌒✦ W A Y V I K   (decorative signature)                    │
├───────────────────────────────────────────────────────────────────────────┤
│ [🌐 English ▾]  Privacy  Terms  Cookies  Sitemap          (in)(X)(ig)(yt)  │
│ © 2026 Ridhi Global Tech LLP. All rights reserved. Wayvik is a trademark…  │
└───────────────────────────────────────────────────────────────────────────┘
```

On tablets, the brand and newsletter blocks stack. On phones, the links sit in two columns, and the language picker and social icons go full width.

## Patterns borrowed from leading footers

These patterns recur across strong travel and SaaS footers:

- **Lead with a "fat footer".** Many visitors reach the bottom without finding what they need, and the footer catches them. Three titled groups of 5 links is easy to scan, a common shape in both travel and SaaS footers.
- **Conversion block at the top.** Footers built for conversion put a single action (a newsletter or "get the app") beside the brand, above the links. That's the first thing seen on arrival.
- **A utility bar for language, legal and social.** Travel sites usually put the language picker (often with a globe icon) in the bottom bar, where people expect it, next to the legal links.
- **A dark, quiet palette with one accent.** The footer is a darker "floor" for the page. One bright button colour draws the eye to the main action.
- **Big signature wordmark.** Many modern brand sites end with an oversized wordmark. We keep the existing animated WAYVIK as a brand signature, led by the logo's symbol (dots, flight arc and twinkling spark) as in the logo lockup. It's marked decorative, so screen readers skip it.

## How it meets the brief

### Branding
- The vector logo `wayvik-logo-horizontal-reversed.svg` from the brand pack (`Wayvik-Logos.zip`) is placed with its required clear space. It is never stretched or recoloured.
- The tagline, "Sees the way. Books it for you.", is set as **live text**, not baked into an image, so it can be translated. A one-line pitch states the AI value proposition: "The AI travel desk for business and personal trips…"
- **Background:** the footer has no background of its own. It sits on the page's main colour (`#0B1026` dark, `#EEF4FB` light), so it reads as the end of the page rather than a separate block.
- **Colours** come only from the brand palette: Mint `#5FD4C8` accents on dark, Wayvik Teal `#0E7C7B` on light (Mint is too pale there), and Spark Saffron `#F4A261` for the single main button. In the light theme, the full-colour logo replaces the reversed one.
- **Fonts** are the brand's Space Grotesk (headings, tagline) and Inter (body).

### Information architecture
- The links are grouped into **Product, Company and Support**, five links each.
- The most-used tasks come first in each group: *Book a trip*, *Plan with voice*, *Manage my bookings*, *Help centre*.
- Links into the app use the page's existing `VITE_APP_URL` handling (`data-app`), so they still work when the landing page is hosted on its own domain.

### Conversion
- **Newsletter:** an email field and button with the consent line below. If `VITE_NEWSLETTER_URL` isn't set, it says plainly that nothing was sent, and never pretends the sign-up worked.
- **App store badges:** shown as "Coming soon" because there are no store listings yet. The HTML has a comment marking where to swap in the official Apple and Google badge artwork and links. Both stores require their own artwork; it can't be recreated.
- **Retention:** *Manage my bookings* gives returning customers a direct path back, and *Customer stories* and *Pricing & early access* support people still deciding.

### Localization
- **Prominent picker:** a native `<select>` at 48 px tall with a globe icon, in the bottom bar. On phones it goes full width.
- **Native names:** each language is written in its own script (हिन्दी, বাংলা, தமிழ், العربية …) with matching `lang` attributes, so people can find their own.
- **Honest behaviour until translations exist:** the choice is remembered (`localStorage` key `wayvik-lang`) and a note says that language is coming soon. The page keeps `lang="en"`, so screen readers don't read English with a Hindi voice.
- **Room for translation:**
  - No fixed widths on text.
  - Every row wraps.
  - Font fallbacks cover Indic and Arabic scripts.
  - Spacing uses logical properties, and right-to-left rules key on `[dir="rtl"]`. The build rewrites `:dir()` into a fixed list of language codes, which would miss pages that only set `dir="rtl"`.
- **Tested:** the stress test above shows Hindi labels, very long German-length links and a right-to-left layout, with nothing clipped or overflowing.

### Accessibility
- **Semantic HTML:**
  - `<footer>` with a hidden `<h2>`.
  - `<nav>` per link group, labelled by its `<h3>`.
  - Real lists, and a labelled form and select.
  - Status messages announced with `aria-live`.
- **Contrast, dark theme (`#0B1026`):** links 10.6:1, headings 7.4:1, mint accents 10.5:1, button text 7.5:1.
- **Contrast, light theme (`#EEF4FB`):** text 17:1, links 7.2:1, headings 4.8:1, teal accents 4.5:1.
- Everything passes WCAG AA. Wayvik Teal is only used for text in the light theme, where it passes.
- **Sizes and targets:** body text 16 px, smallest text 14 px. Touch targets are at least 44 px; the one exception is the inline "Privacy policy" link inside a sentence, which WCAG exempts.
- **Keyboard and motion:** a visible mint focus ring, and animations off under `prefers-reduced-motion`.
- **Automated check:** axe-core (WCAG 2.2 AA plus best practices) reports **0 violations** at desktop and phone widths.

### Human touch
- **Social icons:** LinkedIn, X, Instagram and YouTube, each with a descriptive name such as "Wayvik on LinkedIn".
- **Copyright:** the copyright line names the real legal entity, Ridhi Global Tech LLP, and the year updates itself. It says "trademark" rather than ®, since the trademark is still being filed.

## Still needed before launch

1. **Pages the links point to:**
   - Not built yet: `/about`, `/careers`, `/press`, `/help`, `/help/contact`, `/accessibility`, `/privacy`, `/terms`, `/cookies`, `/sitemap`.
   - Already working: the `#…` section links and the app routes `/book`, `/plan` and `/dashboard`.
2. **Social profile URLs:** the icons currently link to `#`.
3. **`VITE_NEWSLETTER_URL`:** the sign-up endpoint (see `landing/.env.example`).
4. **Official App Store and Google Play badges and links,** once the apps exist.
5. **Translations:** the picker is ready. Add each language to `AVAILABLE` in `footer.ts` as its translation ships.

## React port

The landing page is plain HTML and TypeScript today. The markup is plain semantic HTML with class-based CSS and no inline styles, so it maps one-to-one onto a `<Footer>` component. The behaviour in `footer.ts` (newsletter submit, language picker) becomes two small hooks. The GSAP entrance animation is optional and separate.
