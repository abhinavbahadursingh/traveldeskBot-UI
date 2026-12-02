# TravelDesk — Project Report

> Source of truth for the explainer video and the manager overview.
> Everything below is taken from the code in two repositories: **`traveldeskbot-UI`** (web app, this repo) and **`traveldesk-bot`** (Slack bot, AI agent, booking and ops backend, a sibling folder). Features are labelled **Live**, **In progress** or **Planned** based on what the code actually does.

---

## 1. Project Snapshot

| | |
|---|---|
| **Name** | TravelDesk (the web UI shows it as "Travel Desk") |
| **Tagline** | Business flights, booked from Slack. |
| **Elevator pitch** | TravelDesk lets employees book work flights by typing one plain-English line in Slack, like `/traveldesk Delhi to Mumbai Tuesday morning`. An AI agent built on Claude searches real fares, picks the flight that fits the company's travel rule, and asks the employee to confirm with one click. The PNR then arrives in their Slack DM. Travel admins get a web dashboard, group booking, a daily "money leakage" check and GST reporting. |
| **Current status** | **MVP / internal pilot.** The single-traveller Slack flow, the web booking page, the dashboard, group booking, the ops ledger and GST reporting are built and covered by automated tests (534 backend tests and 24 UI tests passing on the report date). It runs on one Mac mini. **No completed live ticket is recorded in the local database yet.** The backend README lists the live LetsFG book-and-pay round trip as not yet verified. *TBD — confirm with team whether a live ticket has been issued.* |
| **Report date** | 25 November 2026 |

---

## 2. The Problem

**Story opener for the video:**

> It's Monday, 6 p.m. Priya finds out she has to be in Mumbai for a client meeting on Wednesday morning.
> She messages the office admin: *"Can you book me a flight?"* The admin replies an hour later with three screenshots from three websites. Priya picks one. By the time the admin goes to book it, the fare has gone up ₹1,800. More messages. A new option. Someone needs Priya's passport number, so it gets pasted into a chat. The ticket finally arrives as an email attachment that ends up buried in her inbox.
> Total: **one flight, two people, twenty messages, half a day.** And at month-end, finance still can't match the invoice to the booking.

**The pain points for small teams and SMEs:**

- **Manual searching.** Someone compares fares across airline and OTA sites by hand.
- **Back-and-forth.** Dates, times, budget and approvals bounce around chat and email.
- **Prices move.** The fare you saw is gone by the time someone books it.
- **Scattered tickets and personal data.** PNRs sit in inboxes and passport numbers get pasted into chat.
- **Finance blind spots.** Money is charged with no ticket issued, payment links go unpaid, invoices are missing or carry the wrong GSTIN, and GST input credit is lost.
- **No travel desk.** SMEs are too small for a corporate travel agency and too busy to do it well themselves.

---

## 3. The Solution

TravelDesk is a **travel desk that lives inside Slack.**

1. **Ask in plain English.** Type `/traveldesk BLR to DEL 28 Nov after 6pm` or just DM the bot.
2. **AI finds and picks.** TravelDesk searches real, live fares. Claude, the AI, reads the request and picks the one flight that best matches the company's booking rule (by default the cheapest nonstop) and price cap.
3. **One-click confirm.** The employee gets a card in their Slack DM showing the flight, price, baggage and change/refund rules, with **Confirm & book** and **Cancel** buttons. Nothing is booked without that click.
4. **Ticket in your DM.** TravelDesk books the flight and keeps checking until the airline issues the ticket, then posts *"Ticket issued! PNR: …"* in Slack.
5. **Ops on autopilot.** Behind the scenes, every booking goes into a ledger. A daily digest flags money at risk, a watchdog warns about schedule changes and fare drops, and GST is calculated per booking.

Prefer a browser? The **Book a trip** web page does the same search and shows ranked options (Best, Cheapest, Fastest, Nonstop). You confirm on the page or send the pick to Slack.

---

## 4. Target Users & Use Cases

| User | What they need | What TravelDesk gives them |
|---|---|---|
| **Employees / travellers** | A flight with no fuss | One Slack message → one click → PNR in DM |
| **Travel admins / office managers** | Book for others, fix exceptions | Group booking by @mention, a bookings dashboard, manual-booking alerts |
| **Finance / founders at SMEs** | Spend control, clean books, GST credit | Company booking rule and price cap, a ledger, a daily leakage digest, a GST dashboard and CSV export |

**Concrete scenarios (all Live unless noted):**

1. **Same-day domestic trip.** An employee types `/traveldesk Delhi to Mumbai Tuesday morning`. Within moments a card arrives in their DM: *"IndiGo 6E-xxxx · 06:05 DEL → 08:25 BOM · nonstop · ₹x,xxx"*. They click **Confirm & book** and the PNR lands in the same Slack thread when the airline issues it.
2. **Missing details handled in Slack.** If the airline needs more passenger data, such as a passport for an international trip, Slack opens a secure form. If the traveller has no passport, TravelDesk offers other flights on the same route within a set time window. If none work, it hands the request to a travel admin.
3. **Team offsite.** A travel admin types `/traveldesk DEL to Dubai 12 Dec morning for @asha @ravi @meera`. TravelDesk checks each traveller's profile and passport validity, then shows one card: *"2 ready / 1 needs action"*. One **Book 2 travellers** button books each person separately, so one sold-out seat doesn't block the others.
4. **Card declined.** If the saved card is declined, TravelDesk sends a secure **Pay now** link to the traveller or a named payment approver, and tracks it until it's paid or expires.
5. **Month-end GST.** A finance admin types `/traveldesk gst Nov` and gets the month's GST summary with a link to the `/gst` dashboard, where they can export a GSTR-2B-style CSV.

---

## 5. Feature Overview

Paths starting `bot:` are in the `traveldesk-bot` repo. Paths starting `ui:` are in this repo.

| Feature | What it does | User benefit | Status | Where in code |
|---|---|---|---|---|
| **Slack slash command `/traveldesk`** | Takes a free-text trip request; `help` shows examples | Book without leaving Slack | **Live** | `bot: src/traveldesk/slack/app.py` (`@app.command("/traveldesk")`) |
| **DM the bot** | Any DM is treated like `/traveldesk <text>`; replying in the thread under "need more info" or "no match" refines the search | Natural conversation, no syntax to learn | **Live** | `bot: slack/app.py` (`on_message`) |
| **AI agent (Claude)** | Reads the request (cities, dates, time of day), then picks one offer by `BOOKING_RULE` and `MAX_PRICE`. Each task is routed to Haiku (fast, cheap) or Sonnet (reasoning), with automatic fallback | Smart picks at low AI cost | **Live** | `bot: src/traveldesk/agents/claude_agent.py` |
| **AI cost tracking** | Logs tokens and estimated cost for every Claude call. The dashboard shows the cost per booking in USD and INR | Transparent AI spend | **Live** | `bot: storage/db.py` (`ai_usage`), `ui: server/api.ts` |
| **Flight search** | Live fares from the LetsFG REST API | Real prices, many airlines | **Live** | `bot: src/traveldesk/clients/letsfg_rest.py` |
| **Company booking rule and price cap** | A plain-language rule (default: cheapest nonstop) and an optional per-person cap | Policy is applied automatically | **Live** | `bot: config.py`, `claude_agent.py` |
| **Employee self-confirmation** | A Block Kit card with Confirm / Cancel. Only the requester can click. Duplicate clicks are ignored | Nothing is booked without consent; no double bookings | **Live** | `bot: slack/app.py` (`confirm_booking`, `cancel_booking`), `storage/db.py` |
| **Booking and ticket delivery** | Books the flight, then polls status until there's a PNR. Posts the ticket, failure or timeout to the Slack thread. Resumes unfinished bookings after a restart | The ticket arrives in Slack automatically | **Live in code; live round trip not yet verified** | `bot: booking/letsfg_booking.py`, `slack/app.py` |
| **Passenger details and passport checks** | Slack forms collect missing data. IATA-style checks (gender, middle name, ISO country, passport valid for 6+ months after the last flight). Domestic or international detection | Fewer airline rejections | **Live** | `bot: booking/traveller_profile.py`, `booking/flight_scope.py`, `booking/countries.py` |
| **No-passport alternatives and manual hand-off** | Suggests other flights within ± `ALT_WINDOW_HOURS`, otherwise alerts a travel admin | No dead ends | **Live** | `bot: slack/app.py` (`no_passport`, `choose_alternative`, `request_manual_booking`) |
| **Pay-by-link fallback** | If the card is declined or none is saved, sends a secure pay link to the traveller or an approver and tracks its expiry | Bookings don't stall on payment | **Live** | `bot: clients/letsfg_rest.py` (`payment_link`), `slack/app.py` (`pay_now`) |
| **Encrypted personal data** | Passport number and date of birth are encrypted at rest. Sensitive fields are never sent to the AI | Privacy by design | **Live** | `bot: storage/secure_store.py`, `traveller_profile.public_view` |
| **Safety switches** | `DRY_RUN` (search and pick only), blocking of near-duplicate requests, idempotent writes | Safe to test and pilot | **Live** | `bot: config.py`, `storage/db.py` |
| **Web: Book a trip (`/book`)** | Plain-English search box; ranked picks (Best / Cheapest / Fastest / Nonstop only); baggage and fare rules; a 15-minute "price freshness" countdown; send to Slack or confirm on the page; "Change flight"; progress tracker (Flight chosen → Confirmed → Payment → Ticketed) | Browser alternative to Slack | **Live** (local server) | `ui: src/pages/Book.tsx`, `src/pages/book/*`; `bot: src/traveldesk/web/*` |
| **Web: Bookings dashboard (`/`)** | KPIs (Total requests, In progress, Awaiting payment, Stuck over 24h), filters, search, a detail drawer with AI usage, Cancel, pay link | One view of every request | **Live** (local server) | `ui: src/pages/Dashboard.tsx`, `src/pages/dashboard/*`, `server/api.ts` |
| **Web: GST overview (`/gst`)** | GST by month or financial year, CGST/SGST vs IGST, ITC status, mismatch flags, CSV export | GST credit isn't lost | **Live**. Shows **sample data** until real GST bookings exist | `ui: src/pages/Gst.tsx`, `src/pages/gst/*`; `bot: ops/gst.py`, `ops/gst_report.py` |
| **Slack `gst` command** | `/traveldesk gst [Nov / 2026-11 / FY2026-27]` → summary plus a dashboard link (admins only) | Tax status on demand | **Live** | `bot: ops/gst_report.py` |
| **Group booking** | Admin books for several @mentioned colleagues. Per-traveller checks, one confirm, separate bookings, **Fix & retry** for each exception | Team trips in one message | **Live** | `bot: src/traveldesk/ops/group.py` |
| **Price-change approval** | If a re-checked fare rose: within `PRICE_TOLERANCE_PCT` → book; above → show "₹25,000 → ₹27,500 (+10%)" with a **Book at ₹27,500** button. Nothing is booked at a price that isn't on the card | No surprise charges | **Live** (group flow) | `bot: ops/group.py` |
| **Ops ledger** | Request → booking → debit written in one transaction; idempotent; integer paise | Audit-grade records | **Live** | `bot: ops/records.py`, `ops/models.py`, `migrations/` |
| **End-of-day leakage digest** | Daily Slack post: charged but no ticket, unpaid pay links, missing invoice, refund pending, GST mismatch, each with **Mark resolved** / **Open booking** | Catches lost money every day | **Live** | `bot: ops/digest.py`, `ops/scheduler.py` |
| **Schedule-drift watchdog** | Re-checks upcoming flights every 3 hours. If a flight moved 20+ minutes, DMs the traveller and alerts ops | Travellers hear about changes first | **Live** | `bot: ops/watchdog.py` |
| **Fare-drop watch (ticketed, refundable)** | Alerts ops if the fare drops ₹500 or more | Spot savings | **Live** (alert only) | `bot: ops/watchdog.py` |
| **Hold-then-watch (auto re-quote a held fare)** | Hold a fare, and if it drops, automatically re-quote at the lower price | Automatic savings before paying | **In progress.** The logic is built and tested, but LetsFG can't hold fares, and the TBO supplier that can is a stub awaiting credentials | `bot: ops/watchdog.py`, `ops/supplier/tbo.py` |
| **TBO supplier** | Second supplier with held PNRs, cancellations and refunds, wallet balance, automatic invoices and GST | Holds, refunds, automatic GST | **In progress** (interface stub; every method raises `NotImplementedError`) | `bot: ops/supplier/tbo.py` |
| **Invoice attach and ITC tracking (CLI)** | Attach supplier invoice details, mark ITC claimed | Clean GST books | **Live** (command line) | `bot: ops/invoices.py` |
| **Hotel booking** | — | — | **Planned.** Only GST categories and sample rows exist; there's no hotel search or booking | `bot: ops/gst_rates.json` (rates only) |
| **Traveller preferences** (seat, meal, airline) | — | — | **Planned.** The code notes that seat and meal preferences aren't stored | `ui: src/pages/book/SideCards.tsx` (comment) |
| **Manager approval workflow** | — | — | **Planned / deferred.** Today the requesting employee approves their own booking; admins approve price rises in group bookings | — |

---

## 6. End-to-End Workflow

### User journey (single traveller, Slack)

1. **Request.** The employee types `/traveldesk Delhi to Mumbai Tuesday morning` (or DMs the bot).
2. **Checks.** TravelDesk confirms the employee has a traveller profile and blocks duplicate in-flight requests.
3. **Search.** Claude extracts the route and dates. Python searches live fares on LetsFG.
4. **Pick.** Claude chooses one offer using the company booking rule and price cap. If it needs info or nothing matches, it asks in the thread.
5. **Confirm.** A card arrives in the employee's DM with **Confirm & book** / **Cancel**.
6. **Details (if needed).** A Slack form collects missing passenger or passport data. With no passport, TravelDesk offers alternative flights or hands off to an admin.
7. **Book.** On confirm, TravelDesk books the flight (Python code, never the AI). If the card is declined, a **Pay now** link is sent.
8. **Track.** TravelDesk polls the booking status. Each state (paid, ticketed, failed, expired) is posted to the thread.
9. **Ticket.** *"Ticket issued! PNR: ABC123"* in Slack. The booking is recorded in the ledger with a GST estimate.
10. **Aftercare.** The watchdog flags schedule changes. The daily digest flags anything unpaid, unticketed or missing an invoice.

### Flowchart

```mermaid
flowchart TD
    A[Employee types /traveldesk or DMs the bot] --> B{Traveller profile OK?}
    B -- No --> B1[Ask admin to add or fix profile]
    B -- Yes --> C[Claude extracts route and dates]
    C --> D[Search live fares on LetsFG]
    D --> E{Claude picks by booking rule and price cap}
    E -- Need info or no match --> E1[Ask in thread; employee replies] --> C
    E -- Picked --> F[Confirm card in employee's Slack DM]
    F -- Cancel --> X[Request cancelled]
    F -- Confirm and book --> G{Passenger details complete?}
    G -- No --> G1[Slack form: passenger or passport details]
    G1 -- No passport --> G2[Offer alternative flights or hand off to admin]
    G1 -- Provided --> H
    G -- Yes --> H[Book via LetsFG]
    H --> I{Payment}
    I -- Card charged --> J[Poll status]
    I -- Card declined --> I1[Send Pay now link] --> J
    J --> K{Ticketed?}
    K -- Yes --> L[PNR posted in Slack and recorded in ledger with GST]
    K -- Failed, expired or timed out --> M[Explain in thread and flag in digest]
    L --> N[Watchdog: schedule drift and fare drop alerts]
```

### Systems sequence

```mermaid
sequenceDiagram
    actor U as Employee
    participant S as Slack
    participant B as TravelDesk bot (Python)
    participant C as Claude (Haiku / Sonnet)
    participant L as LetsFG API
    participant D as SQLite (bookings + ops ledger)

    U->>S: /traveldesk Delhi to Mumbai Tuesday morning
    S->>B: Slash command (Socket Mode)
    B->>D: Check duplicates, create request
    B->>C: Extract route and dates (Haiku)
    C-->>B: DEL→BOM, date, time window
    B->>L: Search flights
    L-->>B: Offers
    B->>C: Pick one by booking rule (Sonnet)
    C-->>B: Chosen offer and one-line reason
    B->>S: Confirm card to employee's DM
    U->>S: Clicks "Confirm & book"
    S->>B: Button action
    B->>D: Atomic claim (stops double clicks)
    B->>L: Book flight (deterministic Python, no AI)
    L-->>B: Accepted, or pay link
    loop Every POLL_SECONDS
        B->>L: Get booking status
    end
    L-->>B: Completed + PNR
    B->>D: Ledger debit and GST estimate
    B->>S: "Ticket issued! PNR: ABC123"
    S-->>U: Ticket in DM
```

---

## 7. Architecture & Tech Stack

### Components

| Component | What it is | Tech |
|---|---|---|
| **Slack bot** | Slash command, DMs, buttons, forms | Python 3.12, Slack Bolt (Socket Mode, so no public URL needed) |
| **AI agent** | Request understanding and flight picking | Anthropic Claude: Haiku for routine tasks, Sonnet for picking and complex requests |
| **Booking client** | Search, book, status, pay links | LetsFG Developer REST API via `httpx` |
| **Web booking service** | JSON API behind `/book` (`/api/book/...`) | Python standard-library HTTP server (`python -m traveldesk.web`) |
| **Ops layer** | Ledger, watchdog, digest, group booking, GST | SQLAlchemy 2, Alembic migrations, Pydantic settings, APScheduler |
| **Database** | Bookings, AI usage, `ops_*` ledger tables | SQLite (WAL). Code anticipates Postgres via `OPS_DATABASE_URL` |
| **Secure store** | Passport and DOB at rest | `cryptography` Fernet encryption |
| **Web app** | Book a trip, Bookings dashboard, GST overview | React 18, TypeScript, React Router, Vite 5; Node's built-in SQLite for the dashboard API |
| **Hosting** | Always-on bot and scheduler | macOS `launchd` on a Mac mini (`deploy/launchd/*.plist`). Web app served by Vite dev/preview. *Production web hosting: TBD — confirm with team* |

### Data flow (plain language)

Slack or the web page sends a request to the Python bot. The bot asks Claude to understand it and pick a flight from LetsFG's live results. After the employee confirms, the bot (not the AI) books through LetsFG and polls until the ticket is issued. Everything is written to SQLite. The React dashboard reads the same database. A separate scheduler process runs the watchdog, the digest and group-ticket polling.

### For technical viewers

- **The AI never touches money.** Claude only reads the request and returns a chosen `offer_id` as JSON. Search and booking are deterministic Python. Calls that affect payment run on the stronger model.
- **Model routing:** a Haiku classifier (with regex fast-paths) routes each task. Haiku and Sonnet fall back to each other on rate limits or 5xx errors. Every call is logged with tokens and estimated cost.
- **Idempotency everywhere:** an atomic DB claim on Confirm, unique supplier references, ledger idempotency keys (`debit:{supplier}:{ref}`), and event dedupe keys. Restarts and retries never double-book or double-charge.
- **Supplier abstraction:** `ops/supplier/base.py` defines one interface. `SUPPLIER=letsfg` is live; `SUPPLIER=tbo` is a stub.
- **Money in integer paise; times stored in UTC** and shown in Asia/Kolkata.
- **Tests:** 534 pytest tests (no network, all suppliers faked) and 24 Vitest tests, all passing on 25 Nov 2026.

---

## 8. Key Differentiators / USPs

1. **Zero new apps.** It lives where teams already work. One Slack line replaces a dozen messages.
2. **AI that follows your policy.** Claude applies the company's booking rule and price cap on every request, without the employee having to know them.
3. **You stay in control.** Nothing is booked without the traveller's click, and a price is never charged unless it was shown on the card.
4. **Built for real-world mess.** Missing passports, declined cards, sold-out seats and schedule changes each have a handled path, not a dead end.
5. **Finance-grade from day one.** A ledger for every booking, a daily leakage digest and GST/ITC tracking, which most SME travel tools and agents don't offer.
6. **Privacy by design.** Passport data is encrypted, and personal data is never sent to the AI.

---

## 9. Benefits & Impact

> All numbers in this section are **estimates for illustration**, not measured results. *TBD — replace with pilot data once available.*

| Benefit | How TravelDesk delivers it | Illustrative estimate |
|---|---|---|
| **Time saved** | One message plus one click replaces manual search and chat back-and-forth | *Estimate:* 30–60 min of manual coordination per trip down to ~2 minutes of employee time |
| **Cost control** | Booking rule and price cap on every pick; price rises above tolerance need explicit approval | *Estimate:* fewer out-of-policy fares; actual savings TBD |
| **Fare-drop savings** | Watchdog flags drops of ₹500 or more on refundable tickets. Automatic re-quote of held fares arrives with TBO | Savings TBD (alert-only today) |
| **Fewer errors** | IATA-style passenger checks, passport-validity checks, duplicate-request blocking | Fewer rejected or duplicate bookings (TBD) |
| **No lost money** | Daily digest of charged-but-unticketed bookings, unpaid links and missing invoices | Leakage caught within one working day |
| **GST credit protected** | Per-booking GST estimate, invoice GSTIN validation, ITC status, CSV export | Less ITC lost to missing or wrong invoices (TBD) |
| **Convenience** | Ticket, status updates and schedule changes all arrive in Slack | One place for every trip |

---

## 10. Video Production Kit

### Taglines

1. **"Type it. Tap it. Fly."**
2. **"Your company's travel desk, now in Slack."**
3. **"Business flights in one message."**

**Recommended headline:** **"Your company's travel desk, now in Slack."**

### Key messages (in order)

1. Book a work flight by typing one sentence in Slack.
2. AI picks the right flight for your company's policy, and you confirm with one click.
3. Your ticket comes straight to your Slack DM.
4. Admins can book whole teams and catch problems before they cost money.
5. Finance gets clean records and GST tracking automatically.

### Video structure (90 seconds)

| Time | Section | Purpose |
|---|---|---|
| 0:00–0:08 | **Hook** | "What if booking a flight took one message?" |
| 0:08–0:22 | **Problem** | Priya's twenty-message, half-day flight |
| 0:22–0:32 | **Solution** | Introduce TravelDesk in Slack |
| 0:32–1:05 | **Demo walkthrough** | Slash command → AI pick → Confirm → PNR; quick cuts to group booking, dashboard, GST |
| 1:05–1:20 | **Benefits** | Time, control, no lost money, GST |
| 1:20–1:30 | **Call to action** | Book a demo / start a pilot |

### Storyboard

| # | Scene | Duration | Visual / screen to show | Voiceover line | On-screen text |
|---|---|---|---|---|---|
| 1 | Hook | 0:00–0:08 | Slack message box, cursor blinking | "What if booking a work flight took… one message?" | *One message.* |
| 2 | Problem | 0:08–0:22 | Split screen: a flood of chat bubbles, browser tabs, a price jumping ₹1,800, an email attachment | "Right now it's screenshots, price changes, passport numbers in chat… and half a day gone." | *20 messages. Half a day.* |
| 3 | Solution | 0:22–0:32 | TravelDesk logo / headline over a Slack workspace | "Meet TravelDesk: your company's travel desk, right inside Slack." | **Your company's travel desk, now in Slack.** |
| 4 | Demo: ask | 0:32–0:40 | Typing `/traveldesk Delhi to Mumbai Tuesday morning` | "Just type where you need to be." | `/traveldesk Delhi to Mumbai Tuesday morning` |
| 5 | Demo: AI pick | 0:40–0:50 | The confirm card in DM: flight, time, nonstop, price, baggage, fare rules, **Confirm & book** button | "AI searches live fares and picks the one that fits your company's policy." | *Live fares · Company rule applied* |
| 6 | Demo: confirm | 0:50–0:56 | Cursor clicks **Confirm & book**; "Booking started" message | "You approve with one click. Nothing is booked without you." | *One click. You're in control.* |
| 7 | Demo: ticket | 0:56–1:02 | Thread message: ":ticket: Ticket issued! PNR: ABC123" | "And your ticket lands right here." | *PNR in your DM* |
| 8 | Demo: admin | 1:02–1:08 | Quick cuts: group card "2 ready / 1 needs action"; Bookings dashboard KPIs; GST overview | "Admins book whole teams, track every request and stay GST-ready." | *Teams · Dashboard · GST* |
| 9 | Benefits | 1:08–1:20 | Icon montage: clock, shield, rupee, receipt; daily digest in #travel-ops | "Less time, policy built in, a daily check for money at risk, clean books for finance." | *Save time · Stay in policy · Lose nothing* |
| 10 | CTA | 1:20–1:30 | Logo plus CTA | "TravelDesk. Type it, tap it, fly. Book your demo today." | **Book a demo** *(contact TBD)* |

### Voiceover script (~200 words)

> What if booking a work flight took just one message?
>
> Right now it looks like this: screenshots from three websites, a fare that jumps before anyone books it, passport numbers pasted into chat, and a ticket lost somewhere in your inbox. Half a day, gone.
>
> Meet **TravelDesk**, your company's travel desk, right inside Slack.
>
> Just type where you need to be: *"Delhi to Mumbai, Tuesday morning."*
>
> TravelDesk searches live fares, and our AI picks the flight that fits your company's travel policy, like the cheapest nonstop under your budget. You see the flight, the price, the baggage and the refund rules in one card. One click to confirm. Nothing is booked without you.
>
> Then your ticket lands right in your Slack DM, PNR and all.
>
> Booking for the whole team? Admins just @mention everyone, and TravelDesk checks each traveller, books them separately and flags anything that needs attention.
>
> Behind the scenes, every booking is recorded. A daily digest catches money charged without a ticket, and GST is tracked automatically, so finance never chases an invoice again.
>
> Less back-and-forth. Policy built in. Nothing slips through the cracks.
>
> **TravelDesk. Type it. Tap it. Fly.** Book your demo today.

*(Word count ≈ 205.)*

### Screens and UI moments to record

Record with `DRY_RUN=true` or in a test workspace. **Blur or replace real names, PNRs, Slack IDs and prices** before publishing. Use sample travellers such as "Asha Rao" or "Ravi Menon".

| # | Where | Exact action / input | What to capture |
|---|---|---|---|
| 1 | Slack | `/traveldesk help` | Help message with example commands |
| 2 | Slack | `/traveldesk Delhi to Mumbai Tuesday morning` | Confirm card in DM (flight summary, price, Confirm & book / Cancel) |
| 3 | Slack | DM the bot: `BLR to DEL 28 Nov after 6pm` | Shows plain DMs work too |
| 4 | Slack | Click **Confirm & book** | "Booking started: … · ₹…" message |
| 5 | Slack | Ticket message in thread | ":ticket: Ticket issued! PNR: …" (*a dry run won't produce this; mock the PNR or use a real pilot booking — TBD*) |
| 6 | Slack | International request, e.g. `/traveldesk DEL to Dubai 12 Dec morning` | Passport details form, plus the "I don't have a passport" path |
| 7 | Slack (admin) | `/traveldesk DEL to Dubai 12 Dec morning for @asha @ravi @meera` | Group card "N ready / M need action" and the **Book N travellers · ₹…** button |
| 8 | Slack (admin) | `/traveldesk gst Nov` | GST summary with dashboard link |
| 9 | Slack `#travel-ops` | Daily digest (`python -m traveldesk.ops.scheduler --once digest`) | Buckets with **Mark resolved** / **Open booking** buttons, or "All clear" |
| 10 | Web `/book` | Type `Delhi to Mumbai, Sunday morning` in "Where do you need to be?" | Searching state → ranked picks; toggle **Best picks / Cheapest / Fastest / Nonstop only**; 15-minute freshness timer; baggage and fare rules; progress steps |
| 11 | Web `/` | Bookings dashboard | KPI row (Total requests, In progress, Awaiting payment, Stuck over 24h); filter tabs; open a booking drawer showing **AI usage** cost |
| 12 | Web `/gst` | GST overview | KPIs, CGST/SGST vs IGST breakdown, a highlighted mismatch row, CSV export (sample data shows automatically when no real GST rows exist) |

### Tone & style guidance

- **Audience:** SME founders, office and HR admins, finance leads, and employees who travel for work (India-first: rupees, GST, Indian airports).
- **Mood:** confident, light, a little playful about the "old way", then calm and in control.
- **Pace:** quick cuts in the problem section; let the Slack demo breathe so the click and the PNR land.
- **Music:** upbeat lo-fi or modern electronic, building at the reveal (scene 3), soft at the CTA.
- **Brand cues from the code** (`ui: src/styles/global.css`):
  - Primary blue `#2563EB`; ink/navy `#0F172A`; page background `#EEF1F6` / `#F5F7FB`
  - Success green `#16A34A`; warning amber `#D97706`; alert rose `#E11D48`
  - Fonts: **Inter Tight** (headlines), **Inter** (body)
  - Rounded cards (14–20 px radius), soft shadows, a light "glass" backdrop
- **Logo:** *TBD — none found in the code; confirm with team.*

### Call-to-action options

1. "Book a 15-minute demo." *(link TBD)*
2. "Start a free pilot with your team." *(pilot terms TBD)*
3. "Add TravelDesk to your Slack." *(only once there's a public install path; TBD)*

---

## 11. Current Limitations & Roadmap

**Known gaps (from the code):**

- **Flights only.** No hotel, train or cab booking. Hotel appears only in GST rates and sample data.
- **Live booking not yet verified end to end.** The backend README lists the real LetsFG book → pay → PNR round trip as unverified, and the local DB has no completed tickets. *TBD — confirm.*
- **No fare holds with LetsFG.** So the "hold, watch, re-quote cheaper" logic can't run yet. Today the fare-drop watch only alerts (refundable tickets).
- **TBO supplier is a stub.** That blocks holds, automatic cancellation and refunds, wallet balance checks, and automatic invoice/GSTIN capture.
- **No manager approval chain.** The traveller self-approves. Admin approval exists only for price rises in group booking and for pay links (`PAYMENT_APPROVER_SLACK_IDS`).
- **No traveller preferences** (seat, meal, airline loyalty) and no self-service profile page. Profiles live in `travellers.json`, edited by an admin.
- **Cancellation** marks the request cancelled. Supplier-side refunds need TBO.
- **Invoices are attached by hand** (LetsFG emails them). Every LetsFG ticket sits in the digest until its invoice is attached.
- **Single-company, single-machine deployment.** SQLite on a Mac mini, web app on Vite's server, no login on the web pages (the traveller is picked from a list), no multi-tenant support.
- **International time zones:** times for non-Indian airports are left empty rather than stored wrong.

**Roadmap (inferred from TODOs and config; dates TBD):**

| Next step | Evidence in code | Status |
|---|---|---|
| Integrate TBO (holds, re-quote, refunds, wallet, auto-GST) | `ops/supplier/tbo.py` TODO list | In progress |
| Verify the live LetsFG booking and payment round trip | Backend README "Remaining blockers" | In progress |
| Manager / policy approval flow | Deferred decision in project notes | Planned |
| Hotels | GST categories ready; no booking code | Planned |
| Traveller preferences and profile page | Comment in `SideCards.tsx` | Planned |
| Postgres and production hosting | `OPS_DATABASE_URL` comment | Planned |
| Multi-tenant SME product (onboarding, auth, billing) | Not in code | Planned — *TBD, confirm with team* |

---

## 12. Glossary

| Term | Meaning |
|---|---|
| **PNR** | Passenger Name Record: the airline booking reference (e.g. `ABC123`) that proves you're ticketed. |
| **Fare hold** | Reserving a fare for a limited time without issuing the ticket, so the price is locked while you decide. |
| **Re-quote** | Re-pricing a held booking. If the fare fell, re-hold at the lower price. |
| **Slash command** | A Slack shortcut starting with `/`, such as `/traveldesk`, that sends text to an app. |
| **Block Kit card** | Slack's interactive message format with buttons and forms. |
| **Socket Mode** | A Slack connection over a secure WebSocket, so the bot needs no public web address. |
| **LLM agent** | Software that uses a large language model (here Claude) to understand requests and make decisions within set rules. |
| **Haiku / Sonnet** | Two Claude models: Haiku is faster and cheaper; Sonnet is stronger at reasoning. |
| **LetsFG** | The flight search and booking provider used today. |
| **TBO** | A B2B travel supplier (TBO Air API) planned as a second supplier. |
| **Booking rule** | The company's plain-English flight policy, e.g. "cheapest nonstop". |
| **DRY_RUN** | Test mode: search and pick, but never book. |
| **Pay link** | A secure payment page sent when the card on file is declined. |
| **Ledger / debit** | The financial record of money committed to a booking. |
| **Leakage digest** | The daily Slack summary of money at risk (charged with no ticket, unpaid, missing invoice, etc.). |
| **GST / GSTIN** | India's Goods and Services Tax / a business's GST registration number. |
| **CGST + SGST / IGST** | GST split for same-state supply / single GST for inter-state supply. |
| **ITC** | Input Tax Credit: GST a business can claim back on eligible purchases. |
| **GSTR-2B** | India's auto-drafted monthly statement of input tax credit. |
| **IATA** | The airline industry body whose passenger-data rules the bot checks against. |

---

## 13. Appendix

### Repository structure

```
traveldeskbot-UI/                 ← this repo: web app (React + Vite)
├── index.html
├── vite.config.ts                ← mounts the dashboard API; proxies /api/book → bot web service
├── server/api.ts                 ← JSON API over the bot's SQLite DB (bookings, AI usage, GST)
└── src/
    ├── App.tsx                   ← routes: / (Dashboard), /book, /gst
    ├── pages/Book.tsx, book/*    ← Book a trip
    ├── pages/Dashboard.tsx, dashboard/*  ← Bookings dashboard
    ├── pages/Gst.tsx, gst/*      ← GST overview (+ sample data)
    ├── components/, lib/, services/, styles/

traveldesk-bot/                   ← sibling repo: Python backend
├── src/traveldesk/
│   ├── __main__.py               ← python -m traveldesk (starts the Slack bot)
│   ├── config.py
│   ├── slack/app.py              ← /traveldesk, DMs, buttons, forms, polling
│   ├── agents/claude_agent.py    ← Claude routing, extraction, picking, usage
│   ├── clients/letsfg_rest.py    ← LetsFG REST: search, book, status, pay links
│   ├── booking/                  ← traveller profiles, passport/IATA checks, domestic detection
│   ├── web/                      ← /api/book service for the web page
│   ├── storage/                  ← SQLite bookings + ai_usage, encrypted secure store
│   └── ops/                      ← ledger, watchdog, digest, group booking, GST, scheduler, suppliers
├── migrations/                   ← Alembic (ops_* tables only)
├── deploy/launchd/               ← always-on bot + scheduler on macOS
├── tests/                        ← pytest (no network)
├── .env.example                  ← all settings (copy to .env)
└── travellers.example.json       ← Slack user → traveller profile
```

### Run locally (no secrets shown; fill in `.env` yourself)

**Backend (`traveldesk-bot`), Python 3.12**

```bash
cd traveldesk-bot
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.lock && pip install -e .
cp .env.example .env                         # fill in Slack, Anthropic, LetsFG values; keep DRY_RUN=true
cp travellers.example.json travellers.json   # add your team
alembic upgrade head                         # create/upgrade ops_* tables

python -m traveldesk                         # Slack bot
python -m traveldesk.web                     # web booking service for /book
python -m traveldesk.ops.scheduler           # watchdog, digest, group polling
pytest                                       # tests (no network)
```

**Web app (`traveldeskbot-UI`), Node with built-in `node:sqlite` (Node 22+ recommended)**

```bash
cd traveldeskbot-UI
npm install
npm run dev        # dashboard at /, booking at /book, GST at /gst
npm test           # Vitest
npm run build      # type-check + production build
```

Optional web env vars: `TRAVELDESK_DB` (path to the bot's SQLite file, default `../traveldesk-bot/traveldesk.db`) and `TRAVELDESK_WEB_URL` (where `python -m traveldesk.web` runs).

**Slack app setup (summary):** create the app → enable Socket Mode (app-level token) → add the `/traveldesk` slash command (turn on "Escape channels, users, and links" for group booking) → turn on Interactivity → bot scopes `commands`, `chat:write`, `im:write`, `users:read` → enable the App Home Messages tab → install to the workspace.
