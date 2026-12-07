# traveldeskBot-UI

## Pages

| Path | What |
| --- | --- |
| `/` | The Wayvik landing page. It is a separate site in `landing/`. `npm run dev` and `npm run build` build it first. `server/landing.ts` serves it at `/` in dev and preview. |
| `/dashboard` | All bookings. Old `/?booking=<id>` links redirect to `/dashboard?booking=<id>`. |
| `/book`, `/plan`, `/gst`, `/admin` | Book a trip, Plan a trip, GST and Travellers |
| `/packages` | Holiday and pilgrimage packages: type, tag and month filters, cards with no fixed price. "Plan this trip" opens `/plan?package=<slug>`: the package shows as a removable chip above an empty box, and its slug goes with the traveller's words to `POST /api/plan` (`package_slug`), where the service merges them, the traveller's words winning. `src/pages/Packages.tsx`, `services/packages.ts`, `lib/packages.ts`. API: traveldesk-bot `web/packages_api.py`. |
| `/destinations/<slug>` | Static pilgrimage guides (Varanasi, Tirupati, Amritsar, Shirdi, Char Dham), part of the landing site. Copy is in `landing/destinations/content.mjs`; `npm --prefix landing run destinations` writes the pages (the landing build runs it too). Claims waiting for a check are marked `TODO-VERIFY`. Blocks that mention a temple or ceremony time are flagged `timed` and show "Timings change; confirm with the temple before you travel." Char Dham (`notify: true`) has "Notify me when bookings open" instead of "Plan this trip". |
| `/verification` | Verified IDs from DigiLocker: link DigiLocker, fetch Aadhaar, PAN card and driving licence, preview them (photo included), tick what to keep and give permission, then save. Only the last 4 characters of each number are kept, and photos never are. `src/pages/Verification.tsx`, `services/verification.ts`. The backend and its setup are in traveldesk-bot's README ("Verified IDs from DigiLocker"). |

The first time, install the landing page's packages with `npm --prefix landing install`.

## Settings

The dev and preview servers (`server/`, `vite.config.ts`) read these from the environment:

| Variable | Default | What |
| --- | --- | --- |
| `TRAVELDESK_DB` | `../traveldesk-bot/traveldesk.db` | The bot's database. Its `.env` is read from the same folder. |
| `TRAVELDESK_HOME` | the database's folder | Where traveldesk-bot's `.env` is, if not next to the database |
| `TRAVELDESK_WEB_URL` | `http://127.0.0.1:8787` | The bot's web service (`python -m traveldesk.web`), for `/book`, `/plan`, `/admin`, `/ids`, `/verification` |
| `FX_API_BASE` | `https://api.frankfurter.dev/v1` | Exchange-rate API for AI cost in rupees. **Set it in traveldesk-bot's `.env`**: the bot's ops ledger uses the same setting. Set here, it overrides that (`FX_URL` still works too). |
| `USD_INR_RATE` | `88` | Fixed USD→INR rate used only when the exchange-rate API can't be reached |

## Motion

The app borrows the landing page's motion:
- one global layer, `src/lib/motion.ts` and `src/styles/motion.css`, started from `main.tsx`
- `components/ScrollFlight.tsx` for the scroll progress
- the loader in `components/RouteLoader.tsx`

Pages don't need any code for it. The layer finds the parts it animates with the CSS selectors at the top of `motion.ts`:
- `REVEAL`: cards and rows below the fold rise in as they scroll into view
- `COUNT`: summary numbers count up
- `GLOW`: cards get a border glow that follows the pointer
- `MAGNETIC`: primary buttons lean toward the pointer

To animate a new kind of element, add its class to one of those lists. Nothing inside dialogs or drawers is held back. With prefers-reduced-motion it all stays off.

## Voice input on Plan a trip (`/plan`)

The mic next to the "Plan a trip" box uses the browser's built-in Web Speech API
(`SpeechRecognition` in, `speechSynthesis` out). It needs no paid API and no extra
service. Spoken words go into the **same text box** and the **same submit** as
typing, so the backend has one code path: `POST /api/plan {text, input_mode, session_id, lang}`.

- **Click the mic** (or press **Ctrl+M**, on a Mac too: ⌘M minimises the window) to start, then click again to stop. Listening
  also stops after about 2 s of silence, and **Esc** drops what was being heard.
- Pressing the mic clears the box (if nothing is heard, what was there comes back). Words appear in the box while you speak. When you stop they **stay there for you to fix**
  (city names, dates), then you press Enter or the arrow to send. To send right away instead,
  turn on **Auto-submit after speaking** (off by default).
- **Language:** English (India) `en-IN` (default) or Hindi `hi-IN`, saved in localStorage.
- **Spoken replies:** for spoken requests the planner sends a short `speech_summary`, and the
  page reads it aloud in the chosen language. Turn this on or off with the *Spoken replies*
  toggle. Speech stops as soon as you start talking.
- **Booking safety:** before a plan made or changed by voice goes to Book a trip, a card
  asks "Book New Delhi → Goa, 15 Dec – 18 Dec, 2 travellers?" with **Confirm** / **Edit**.
  Saying "book it" opens the same card. Typed bookings on `/book` work as before.
- **Unsupported browsers** (Firefox, some Safari versions): the mic is hidden, and an ⓘ shows
  "Voice input works in Chrome or Edge." Recognition only runs on **HTTPS or localhost**.
  In Chrome, audio is sent to Google's speech service, so it needs a network connection.
  **Brave** has the API but no speech service behind it, so every try fails with a
  "network" error. The page detects Brave and hides the mic there. Use Chrome or Edge.

The code lives in `src/voice/`. `voiceInput.ts` exports the `SpeechInput` interface and the
browser `VoiceInput` class (`start`, `stop`, `abort`, `setLang`, `onInterim`, `onFinal`,
`onError`). `voiceOutput.ts` exports `speak(text, lang)` and `cancel()`. To use server-side
speech-to-text later (Whisper, Sarvam), implement `SpeechInput` and return it from
`createSpeechInput()`. The page and `/api/plan` don't change.

### Try it locally

1. Backend: `python -m traveldesk.web` in `traveldesk-bot` (port 8787, needs `ANTHROPIC_API_KEY`).
2. UI: `npm run dev`, then open **http://localhost:5173/plan in Chrome or Edge**.
   Use `localhost`, not a LAN IP: on plain `http://192.168…` the browser blocks the mic.
3. Allow the microphone when Chrome asks. If you blocked it before, click the icon at the
   left of the address bar, set Microphone to Allow, and reload.
4. Say each phrase, check the text in the box, and send it:
   - "Plan a 3 day trip from Delhi to Goa on 15 December for 2 people"
     (expect New Delhi → Goa, 15–17 Dec, 3 days, 2 travellers)
   - "Make it 4 days instead" (same plan, now to 18 Dec)
   - "Book it" (the Confirm / Edit card)
   - New trip, choose हिन्दी, then: "Jaipur ka 2 din ka trip plan karo next weekend"
     (Chrome writes it in Devanagari. "From New Delhi" shows as an *assumed* chip, because no
     departure city was said.)
5. Check the fallbacks: deny the mic permission, stay silent ("Didn't catch that, try again"),
   and open the page in Firefox (the mic is hidden, with the tooltip).

Tests: `npx vitest run src/voice` (recognition is faked: interim and final text, the 2 s
silence stop, error mapping, settings storage).
