# PlanB — Travel plans that always have a backup

> Build spec for ILMUcode: Jom Bina (Build Week 1–8 Dec 2026).
> Put this file in the repo root as `SPEC.md` and point ILMUcode at it before every build step.

---

## 0. Context for the coding agent

- **What we are building:** a web app that plans a trip anywhere in the world, checks the plan for problems ("Trip Health Check"), and gives every activity a ready-made backup (Plan B) for rain, closures, delays and tiredness.
- **Real User:** the developer's mother, who wants to travel independently instead of joining a tour group. She is not very tech-savvy. Every screen must work for her: big text, few choices, one clear next step.
- **Judging:** 40% it works, 30% a real user used it, 20% creativity, 10% demo. **Reliability beats feature count.** Never ship a half-working feature; hide it instead.
- **Hard deadline:** submission 8 Dec 2026, 11:59am MYT. Needs a live URL, a GitHub repo with real commit history, a 2-minute demo video, and proof of real use.
- **UI language:** English. AI-generated content (descriptions, phrases, explanations) is returned in the language the user picks: English, Bahasa Melayu or 中文.

### Hard rules (do not break)
1. **No sensitive personal data.** Never ask for or store passport, IC, visa numbers, bank or card details, or health information. No payment or booking features.
2. **API keys stay on the server.** All LLM and third-party calls that need a key go through Next.js route handlers. Nothing secret is committed; use `.env.local` and add `.env.example`.
3. **Real data checks facts, the AI writes the words.** Weather, holidays, coordinates, opening hours and nearby places come from real APIs. The LLM plans, picks and explains, but its facts are never presented as verified unless an API confirmed them.
4. **Always show a fallback.** If an API fails, the app still works, using cached data, a heuristic, or an "unverified, please check" label. No blank screens, no uncaught errors.
5. **Visa and entry rules:** never generate them. Link to the destination's official government site and tell the user to check.
6. **Attribution:** show "© OpenStreetMap contributors" (and the tile provider) on the map, and credit all APIs in the README.

---

## 1. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Deploy to Vercel |
| Styling | Tailwind CSS | Mobile-first |
| Animation | Framer Motion | `layout` animations for re-ordering cards, card flip, score ring |
| Map | Leaflet + react-leaflet | Tiles: CARTO Positron `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png` with attribution |
| Globe (landing) | react-globe.gl | Load with `next/dynamic`, `ssr: false` |
| State | Zustand, persisted to `localStorage` | No login |
| Validation | zod | Validate every LLM response |
| Opening hours | `opening_hours` npm package | Parses OSM `opening_hours` strings |
| Share links (P1) | Supabase (one table) or Upstash Redis | Only for read-only share links |
| LLM | ILMU API, OpenAI-compatible: base URL `https://api.ilmu.ai/v1`, endpoint `/chat/completions` | Wrap in `lib/llm.ts`, configured by `LLM_BASE_URL=https://api.ilmu.ai/v1`, `LLM_API_KEY=sk-...` (from console.ilmu.ai/dashboard/keys), `LLM_MODEL=ilmu-mini-v3.3` (use `ilmu-v3.1` only if quality is not good enough). Reasoning is on by default and billed as output, so keep prompts short. Retry on HTTP 429 when header `x-ilmu-error-code` is `rate_limit.exceeded`; show a friendly error for `billing.token_quota_exhausted` |
| Vision (P2) | ILMU `ilmu-vision-v1.3` via the same base URL | For the photo-explain feature (menus, signs) |

---

## 2. Data model (`lib/types.ts`)

```ts
export type Lang = "en" | "ms" | "zh";

export interface TripPrefs {
  destination: string;          // free text, e.g. "Tokyo, Japan"
  startDate: string;            // YYYY-MM-DD
  endDate: string;              // YYYY-MM-DD
  travellers: number;
  pace: "relaxed" | "normal" | "packed";
  maxWalkKmPerDay: number;      // default 6 for relaxed
  maxActivitiesPerDay: number;  // default 4 for relaxed
  earliestStart: string;        // "09:00"
  latestEnd: string;            // "21:00"
  middayRest: boolean;          // wants a break 12:00–15:00
  diet: string[];               // e.g. ["no beef", "no pork", "vegetarian"]
  interests: string[];          // e.g. ["food", "markets", "temples", "shopping", "nature"]
  budgetRM?: number;            // optional, rough
  outputLang: Lang;
}

export interface Place {
  name: string;                 // display name in outputLang
  localName?: string;           // name in local script (from OSM namedetails)
  address?: string;
  localAddress?: string;        // address in local language, for the driver card
  lat: number;
  lon: number;
  verified: boolean;            // true only if geocoded by Nominatim
  openingHours?: string;        // raw OSM opening_hours string
  osmId?: string;
}

export type ActivityKind = "sight" | "food" | "shopping" | "transport" | "rest" | "hotel";

export interface Activity {
  id: string;
  title: string;
  kind: ActivityKind;
  place: Place;
  start: string;                // "10:00" local time
  durationMin: number;
  indoor: boolean;
  priority: 1 | 2 | 3;          // 1 = must do, 3 = nice to have (dropped first)
  description: string;          // 1–2 sentences, outputLang
  tips?: string;                // e.g. "Buy tickets online", outputLang
  planB?: Partial<Record<PlanBKind, Activity>>;
  replacedFrom?: string;        // id of the activity this replaced (for diff display)
}

export type PlanBKind = "rain" | "closed" | "tired" | "late";

export interface Day {
  date: string;                 // YYYY-MM-DD
  city: string;
  hotel?: Place;
  activities: Activity[];       // sorted by start
}

export interface Trip {
  id: string;
  createdAt: string;
  prefs: TripPrefs;
  countryCode: string;          // ISO 3166-1 alpha-2, from geocoding
  centre: { lat: number; lon: number };
  days: Day[];
  weather?: WeatherData;
  holidays?: Holiday[];
  isDemo?: boolean;
}

export interface HourWeather { time: string; precipProb?: number; precipMm?: number; tempC: number; }
export interface WeatherData { source: "forecast" | "last-year"; hours: HourWeather[]; }
export interface Holiday { date: string; name: string; localName: string; }

export type Severity = "red" | "orange" | "yellow";

export interface HealthIssue {
  id: string;
  rule: RuleId;
  severity: Severity;
  dayIndex: number;
  activityId?: string;
  message: string;              // human-readable, outputLang
  fix?: FixAction;              // what "Fix" will do; undefined = advice only
}

export type RuleId =
  | "CLOSED" | "RAIN_OUTDOOR" | "TIGHT_TRANSFER" | "HOLIDAY"
  | "OVERLOADED_DAY" | "NO_REST" | "LATE_RETURN" | "EARLY_START" | "HEAT";

export type FixAction =
  | { type: "useAlt"; activityId: string; kind: PlanBKind }
  | { type: "shift"; activityId: string; newStart: string }
  | { type: "drop"; activityId: string }
  | { type: "insertRest"; dayIndex: number; at: string };

export interface HealthReport { score: number; issues: HealthIssue[]; checkedAt: string; }
```

---

## 3. External APIs (all free, worldwide)

Wrap each API in `lib/apis/*.ts` with a timeout (8s), an in-memory and `localStorage` cache, and a typed fallback.

### 3.1 City geocoding: Open-Meteo
`GET https://geocoding-api.open-meteo.com/v1/search?name={city}&count=1&format=json`
→ `latitude`, `longitude`, `country_code`, `timezone`. Used for the trip centre and the country code.

### 3.2 Place geocoding: Nominatim (server-side only)
`GET https://nominatim.openstreetmap.org/search?q={name}, {city}&format=jsonv2&limit=1&namedetails=1&extratags=1&addressdetails=1`
- Send a descriptive `User-Agent` header naming the app (usage policy). **Max 1 request per second**: queue requests and cache results by query string.
- `namedetails.name` gives the local-script name for the driver card. `extratags.opening_hours` gives opening hours.
- If there's no result, keep the LLM's approximate coordinates and set `verified: false`.

### 3.3 Weather: Open-Meteo
- **Trip starts within 16 days:** `GET https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=temperature_2m,precipitation_probability&timezone=auto&start_date={start}&end_date={end}` → `source: "forecast"`.
- **Trip is further away:** use the same dates last year as "typical weather": `GET https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}&hourly=temperature_2m,precipitation&timezone=auto&start_date={start-1y}&end_date={end-1y}` → `source: "last-year"`. Treat `precipitation > 0.5 mm` as a rainy hour. The UI must say "Based on last year's weather".

### 3.4 Public holidays: Nager.Date
`GET https://date.nager.at/api/v3/PublicHolidays/{year}/{countryCode}`. If the country isn't supported (404 or empty), skip the HOLIDAY rule silently.

### 3.5 Nearby alternatives: Overpass
`POST https://overpass-api.de/api/interpreter`, for example rain alternatives near an activity:
```
[out:json][timeout:25];
(
  nwr(around:1500,{lat},{lon})["tourism"~"museum|gallery|aquarium"];
  nwr(around:1500,{lat},{lon})["shop"="mall"];
  nwr(around:1500,{lat},{lon})["amenity"~"theatre|cinema"];
  nwr(around:800,{lat},{lon})["amenity"="cafe"];
);
out center 40;
```
Category sets per Plan B kind:
- `rain`: museum, gallery, aquarium, mall, theatre, cinema, indoor market
- `closed`: same tags as the original place (e.g. another temple or museum)
- `tired`: cafe, park with benches, tea house, foot spa/massage (`shop=massage`)
- `late`: no lookup; drop or shorten

If Overpass fails or times out, ask the LLM for alternatives and mark them `verified: false`.

### 3.6 Travel time: heuristic (no API)
```
d = haversine(a, b) * 1.3          // road factor
walkSpeed = pace === "relaxed" ? 3.5 : 4.5   // km/h
if (d <= 1.2) minutes = d / walkSpeed * 60           // walk
else          minutes = 12 + d / 20 * 60             // public transport / taxi estimate
```
Always show it as an estimate. For real navigation, show a Google Maps link:
`https://www.google.com/maps/dir/?api=1&origin={lat},{lon}&destination={lat},{lon}&travelmode=transit`

---

## 4. LLM layer (`lib/llm.ts`)

- One function: `chatJSON<T>(system, user, schema: ZodSchema<T>): Promise<T>`.
- Ask for JSON only. Parse it, validate with zod, and on failure retry once, sending the zod error back. If it fails again, throw a typed error the UI can show nicely.
- Temperature 0.4 for planning, 0.2 for fixes.
- **Generate one day per call, in parallel**, so the user sees days appear progressively and one failure doesn't kill the trip.

### 4.1 Prompt: generate a day
System:
```
You are an expert travel planner for older, non-technical travellers.
Return ONLY valid JSON matching the schema. No markdown.
Rules:
- Respect: earliestStart, latestEnd, maxActivitiesPerDay, maxWalkKmPerDay, middayRest, diet.
- Group activities that are geographically close; avoid zig-zagging across the city.
- Mark each activity indoor true/false honestly.
- priority 1 = the reason to visit this city; 3 = easy to skip.
- Give approximate lat/lon; they will be verified separately.
- Do not invent ticket prices, visa rules or exact opening hours.
- Write title/description/tips in {outputLang}.
```
User: the prefs JSON, day number, date, city, the list of places already used on other days (to avoid repeats), and the hotel area if known.

### 4.2 Prompt: choose a Plan B
Input: the original activity, the Plan B kind, prefs, and up to 15 candidate places from Overpass (name, tags, distance). Output: one `Activity` built from a candidate, with a description saying in one sentence why it's a good swap. If no candidates, generate one and mark the place `verified: false`.

### 4.3 Prompt: phrases (P1)
Input: country, outputLang. Output: 12 phrases `{ meaning, local, romanised }`, e.g. toilet, how much, I'm lost, no beef please, please take me to this address, call the police, I need a doctor, thank you.

---

## 5. Trip Health Check (`lib/health.ts`)

**Deterministic code, no LLM.** It must give the same result every time for the same trip.

| Rule | Condition | Severity | Fix |
|---|---|---|---|
| CLOSED | Activity time falls outside the parsed `openingHours` (or the place is closed that weekday) | red | `useAlt: closed` |
| RAIN_OUTDOOR | `indoor === false` and rain prob ≥ 60% (or `precipMm > 0.5`) in any hour of the activity | red (≥60%) / orange (40–59%) | `useAlt: rain` |
| TIGHT_TRANSFER | gap between end of A and start of B < travelMinutes(A,B) + 10 | red if gap < travel, else orange | `shift` B later; if that pushes past latestEnd, `drop` the lowest-priority activity that day |
| HOLIDAY | the day is a public holiday | orange | advice only ("Expect crowds; some places may close") |
| OVERLOADED_DAY | activities > maxActivitiesPerDay, or estimated walking km > maxWalkKmPerDay | orange | `drop` the lowest-priority activity |
| NO_REST | `middayRest` and no gap ≥ 60 min and no `rest` activity between 12:00 and 15:00 | yellow | `insertRest` at the best gap |
| LATE_RETURN | last activity ends after `latestEnd` | yellow | `drop` or `shift` |
| EARLY_START | first activity starts before `earliestStart` | yellow | `shift` |
| HEAT | outdoor activity between 11:00 and 15:00 with temp ≥ 33°C | yellow | `shift` to morning or `useAlt: rain` (indoor) |

**Score:** `100 − Σ penalty`, where red = 12, orange = 6, yellow = 3, floored at 0.

**Fix All:** apply fixes in order red → orange → yellow, re-running the check after each one (fixes can create or remove issues). Stop after 3 passes. If a `useAlt` fix needs a Plan B that doesn't exist yet, generate it first (show a loading state on that card). Record every change in a `changes[]` list for the diff UI: "Day 3: Senso-ji → Edo-Tokyo Museum (rain 75% at 14:00)".

**Unit tests are required** for every rule and for the score (Vitest). This is the core of the product.

---

## 6. Plan B engine (`lib/planb.ts`)

- After the trip is generated, **pre-compute** `rain` Plan Bs for every outdoor activity and `closed` Plan Bs for every activity with a CLOSED issue. Compute the others lazily when a card is flipped.
- `applyPlanB(trip, activityId, kind)`: swap the activity in, keep its start time, set `replacedFrom`, re-sort, then re-run the health check.
- `late` Plan B has no lookup: shorten durations of priority-3 activities, then drop them, until the day fits.
- `tired`: replace the next activity with the `tired` alternative and cut the remaining priority-3 items.

---

## 7. Chaos Simulator (`lib/chaos.ts`)

A panel where the user (or a judge) can throw problems at the plan and watch it adapt.

| Event | Input | Effect |
|---|---|---|
| Rain | day, from time, until time | Overrides weather for those hours to 90% → health check → auto-apply rain Plan Bs |
| Flight delay | hours | Day 1: shift everything later, drop what no longer fits by priority |
| Running late | minutes, from now | Shift the rest of today, drop priority-3 items if needed |
| I'm tired | — | Apply `tired` Plan B to the next activity |
| Place closed | pick an activity | Mark closed → apply `closed` Plan B |

- Every simulation produces the new trip plus a `changes[]` list. Animate it: cards re-order with Framer Motion `layout`, changed cards flash amber, removed cards fade out, and a toast lists the changes.
- **"Undo"** restores the previous trip (keep a history stack of 10).
- Simulations are clearly labelled "Simulation". "Keep these changes" commits them.

---

## 8. Pages and UI

Design language: calm and premium. White or very light sand background, one accent colour (deep teal), rounded cards, soft shadows, big readable type (base 18px on mobile). Severity colours: red `#DC2626`, orange `#EA580C`, yellow `#CA8A04`, good `#16A34A`.

### 8.1 `/`: Landing (P0)
- Full-width rotating 3D globe with soft arcs from Kuala Lumpur to popular cities.
- Headline: **"Every plan has a Plan B."** Sub: "Plan a trip anywhere. We check it for problems and prepare backups before you leave."
- Big input "Where do you want to go?", then **Start planning**.
- Secondary button **"See a demo trip"** loads the seeded demo trip instantly with no API calls. Judges must be able to see everything in under 10 seconds.
- When a destination is typed and confirmed, the globe rotates and zooms to it before moving to `/plan`.

### 8.2 `/plan`: Planning wizard (P0)
One question per screen, mostly big buttons, with a progress bar:
1. Destination (prefilled) and dates
2. Who's going (1–6)
3. Pace: Relaxed / Normal / Packed, with a one-line explanation each. Relaxed sets walk 6 km, 4 activities, 09:00–21:00, midday rest on.
4. Food: chips (no beef, no pork, halal, vegetarian, no spicy) plus free text
5. Interests: chips
6. Language for the plan: English / Bahasa Melayu / 中文
7. **Create my trip**: a loading screen where days appear one by one ("Planning Day 2…"), then go to the trip page.

### 8.3 `/trip/[id]`: Trip page (P0)
Desktop: timeline on the left (60%), map on the right (40%, sticky). Mobile: timeline, with a map toggle.
- **Header:** destination, dates, weather source badge, and the **Health Score ring** (animated 0 → score, coloured by band: ≥85 green, 70–84 yellow, 50–69 orange, <50 red).
- **Health panel:** issues grouped by severity, each with a "Fix" button, plus **Fix all**. After fixing, the ring animates to the new score and a "What changed" list appears.
- **Day tabs**, then **activity cards**: time, title, indoor/outdoor icon, weather icon for that hour, priority dot, issue badge if any, "Navigate" (Google Maps link) and **Flip → Plan B**.
  - The card back shows tabs 🌧 Rain / 🚫 Closed / 😮‍💨 Tired with the alternative and **Use this instead**.
- **Map:** numbered markers for the selected day joined by a polyline; hovering a card highlights its marker; unverified places get a dashed marker and a tooltip "Location not verified".
- **Chaos Simulator** floating button ("Simulate a problem").
- Footer actions: Today mode, Driver card, Share (P1), Phrases (P1).

### 8.4 `/trip/[id]/today`: Today mode (P1, mobile first)
- Picks today's day (or Day 1 if the trip hasn't started; let the user choose a day).
- Shows **only the next step**, in huge text: "Next: Senso-ji Temple, 10:00. About 15 min by train." Buttons: **Navigate**, **Show driver**, **Done → next**.
- A big **"Something went wrong"** button opens: Raining / Closed / I'm late / I'm tired / I'm lost. The first four apply Plan B; "I'm lost" opens the emergency card.

### 8.5 Driver card (P1)
Full-screen modal with a white background and the **local-script name and address** in very large font, the English name small underneath, and a QR code for the Google Maps link. A button reads the local name aloud (`speechSynthesis`, `lang` from the country, e.g. `ja-JP`).

### 8.6 Emergency card (P1)
Hotel name and local address, the destination's emergency numbers, and a link to the Malaysian embassy page for that country (link only, no invented phone numbers).

### 8.7 `/s/[shareId]`: Read-only share (P1)
A family member can view the itinerary and today's plan. No edit. Stored as `{ id, trip jsonb, created_at }`.

### 8.8 Phrase cards (P2)
12 phrases in a grid: meaning, local text, romanisation, and 🔊 to play them.

### 8.9 Offline (P2)
Make the app a PWA. Cache the app shell, the trip JSON and the today page so Today mode, driver cards and phrases work without internet.

### 8.10 Photo explain (P2, uses `ilmu-vision-v1.3`)
Snap a menu or sign → explanation in outputLang, with diet warnings from prefs.

---

## 9. Seeded demo trip (P0, critical for judging and the video)

`data/demo-trip.json`: **Tokyo, 5 days, Relaxed pace, outputLang en**, all places pre-geocoded (`verified: true`) with real coordinates and opening hours. It is deliberately built to score about **68** with:
- a museum scheduled on its weekly closing day (CLOSED, red)
- an outdoor sight on a day with fixture weather at 75% rain at 14:00 (RAIN_OUTDOOR, red)
- a 15-minute gap between two places about 6 km apart (TIGHT_TRANSFER, orange)
- a day with 6 activities (OVERLOADED_DAY, orange)
- no midday break on one day (NO_REST, yellow)
- `weather` and `holidays` stored as fixtures in the file so the demo never depends on live APIs
- Plan B alternatives pre-filled for the affected activities, so **Fix all** works offline and instantly

**Fix all** on the demo must reach ≥ 90. The Chaos Simulator must work on the demo trip.

---

## 10. Repo structure

```
app/
  page.tsx                  # landing
  plan/page.tsx             # wizard
  trip/[id]/page.tsx        # trip page
  trip/[id]/today/page.tsx  # today mode
  s/[shareId]/page.tsx      # read-only share
  api/generate-day/route.ts
  api/planb/route.ts
  api/geocode/route.ts      # Nominatim proxy + queue + cache
  api/nearby/route.ts       # Overpass proxy
  api/share/route.ts
components/                 # Globe, Timeline, ActivityCard, PlanBCard, HealthRing, HealthPanel, TripMap, ChaosPanel, DriverCard, TodayStep
lib/
  types.ts  llm.ts  health.ts  planb.ts  chaos.ts  travel.ts  store.ts
  apis/ openmeteo.ts nominatim.ts nager.ts overpass.ts
data/demo-trip.json
tests/ health.test.ts chaos.test.ts travel.test.ts
.env.example
README.md
```

---

## 11. Build order (one ILMUcode session per step, commit after each)

| Day | Step | Done when |
|---|---|---|
| **Tue 2 Dec** | 1. Scaffold Next.js + Tailwind + Framer Motion + Zustand; deploy an empty app to Vercel | Live URL works |
| | 2. `types.ts` + seeded `demo-trip.json` + Trip page (timeline + map) rendering the demo | Demo trip shows on desktop and mobile |
| **Wed 3 Dec** | 3. `health.ts` with all rules + tests + Health ring/panel | Demo scores ~68; tests pass |
| | 4. Fix / Fix all with animated changes | Demo reaches ≥ 90 after Fix all |
| **Thu 4 Dec** | 5. Plan B card flip + `applyPlanB` (demo data first) | Flip and swap work on the demo |
| | 6. Chaos Simulator + undo | Rain / late / tired / closed all animate correctly |
| **Fri 5 Dec** | 7. LLM layer + wizard + per-day generation + Nominatim geocoding | A new real trip can be created for any city |
| | 8. Live weather + holidays + Overpass Plan B for real trips | A real trip gets a real health report |
| **Sat 6 Dec** | 9. Landing globe, Today mode, Driver card, Emergency card | Mum can use Today mode on her phone |
| | 10. Share link, polish, error states, loading states | No blank screens on API failure |
| **Sun 7 Dec** | 11. Real-user session with mum (local rehearsal trip), fix what confused her | Recording + her statement collected |
| | 12. README (setup, APIs credited, screenshots), demo video ≤ 2 min | Ready to submit |
| **Mon 8 Dec** | Submit **before 11:59am** | Submitted |

**If time runs short, cut from the bottom:** Photo explain → Offline → Phrases → Share → Today mode. **Never cut:** demo trip, Health Check, Fix all, Plan B flip, Chaos Simulator.

---

## 12. Acceptance checklist (test before submitting)

- [ ] "See a demo trip" loads in < 3 s with no network calls besides map tiles
- [ ] Demo health score ≈ 68 → Fix all → ≥ 90, with animated changes and a "What changed" list
- [ ] Every activity card flips and "Use this instead" swaps it in
- [ ] Chaos: rain, flight delay, running late, tired and closed each change the plan visibly; Undo works
- [ ] A new trip to at least 3 different countries (e.g. Japan, Italy, Thailand) generates without errors
- [ ] With weather, holiday and Overpass APIs blocked, the app still works and shows "unverified" labels
- [ ] Usable at 375 px wide; text ≥ 16 px; tap targets ≥ 44 px
- [ ] No API keys in the repo; `.env.example` present
- [ ] Map attribution visible; README credits Open-Meteo, Nominatim/OSM, Overpass, Nager.Date, CARTO
- [ ] No passport, IC, payment or health fields anywhere
- [ ] Live URL works on mum's phone

---

## 13. Demo video script (≤ 2:00)

1. **0:00–0:15** Mum on camera: why she wants to travel without a tour group, and what scares her.
2. **0:15–0:40** Type "Tokyo, 5 days, relaxed": the globe spins and days appear.
3. **0:40–1:05** Health score **68**, issues listed → **Fix all** → ring climbs to **94**, cards re-order.
4. **1:05–1:30** Chaos Simulator: "Heavy rain at 2pm" → the afternoon rewrites itself.
5. **1:30–1:50** Mum on her phone in a local rehearsal trip: Today mode and the driver card.
6. **1:50–2:00** Mum's one-line verdict + tagline **"Every plan has a Plan B."**
