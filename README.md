# Foodie — International Restaurant Discovery, Verified Menus & Gemini AI Intelligence

Foodie is a full-stack Angular SSR + Express + Firebase + Gemini AI restaurant discovery application. It locates real nearby dining venues worldwide, detects local country and ISO 4217 currency automatically, computes transparent review-driven insights, and provides grounded Gemini AI recommendations and restaurant analyses.

---

## Application Architecture

### 1. Frontend Architecture (Angular 22 + Tailwind CSS v4)
- **Standalone Components & Signals**:
  - [src/app/app.ts](src/app/app.ts) / [src/app/app.html](src/app/app.html): Auth-gated shell requiring Firebase sign-in and verified email before loading the dashboard.
  - [src/app/components/login-gate.component.ts](src/app/components/login-gate.component.ts): Google Sign-In, Email/Password sign-up/login, email verification, and password reset.
  - [src/app/components/dashboard.component.ts](src/app/components/dashboard.component.ts): Discovery hero (GPS + manual worldwide location search + city hubs + radius selector), currency switcher, ranked restaurant cards, AI Concierge, community stream, personal taste preferences, and an organized 5-tab Restaurant Details dialog (`Overview`, `Menu`, `Customer Reviews`, `Insights`, `AI Recommendation`).
  - [src/app/components/restaurant-map.component.ts](src/app/components/restaurant-map.component.ts): Interactive `@angular/google-maps` map when `GOOGLE_MAPS_API_KEY` is configured, with automatic fallback to an interactive SVG proximity radar and Google Maps directions links.
  - [src/app/components/data-charts.component.ts](src/app/components/data-charts.component.ts): Review-driven **What Diners Say** breakdown, 1★–5★ rating distribution, sentiment bar, historical rating trend chart (`7D` / `30D` / `90D`), and personal ranking weight visualization.
- **Typography**: `Plus Jakarta Sans` (headings), `Inter` (body text), and `Manrope` (numbers and statistics), configured in [src/index.html](src/index.html) and [src/styles.css](src/styles.css).

### 2. Backend Architecture ([src/server.ts](src/server.ts))
- Express 5 server wrapping `AngularNodeAppEngine` (`@angular/ssr/node`), listening on `PORT` (default `3000`).
- Loads environment variables via `dotenv/config`.
- Verifies `Authorization: Bearer <Firebase ID Token>` on all `/api/places/*` and `/api/ai/*` endpoints using Firebase Identity Toolkit (`accounts:lookup`) and enforces per-user sliding-window rate limits.
- Endpoints:
  - `GET /api/health` — Non-secret server and configuration status.
  - `GET /api/config` — Public runtime capability flags + browser Maps key (never exposes `GEMINI_API_KEY`).
  - `GET /api/places/geocode` — Forward geocoding (Google Geocoding API with OpenStreetMap Nominatim fallback).
  - `POST /api/places/nearby` — Nearby venue discovery (Google Places API New `places:searchNearby`, Routes API `computeRouteMatrix`, OpenStreetMap Nominatim fallback, and Gemini Google Maps grounding) with a 5-minute response cache.
  - `GET /api/places/photo` — Server-side proxy for Google Places photos (keeps API key off client image URLs).
  - `GET /api/currency/rates` — Cached live USD exchange rates via `open.er-api.com`.
  - `POST /api/ai/test` — Independent Gemini connectivity and model check.
  - `POST /api/ai/recommend` — Grounded Gemini AI Concierge.
  - `POST /api/ai/analyze-restaurant` — Grounded Gemini per-restaurant analysis.

### 3. Firebase Integration & Database Structure
- **Project config**: [firebase-applet-config.json](firebase-applet-config.json) & [src/lib/firebase.ts](src/lib/firebase.ts) (project `resounding-return-v8spf`, database `ai-studio-food-b37a9ce5-4d1e-4690-87c6-7b2fa9679545`).
- **Firestore Security Rules**: [firestore.rules](firestore.rules)
  - `/users/{userId}`: Private user preferences, preferred currency, and ranking weights (`allow list: if false`).
  - `/restaurants/{restaurantId}`: Verified restaurant anchor records and owner/admin-managed menus. Official menu updates are restricted strictly to `existing().ownerId == request.auth.uid` or `isAdmin()`.
  - `/restaurants/{restaurantId}/ratingHistory/{snapshotId}`: Real historical rating snapshots recorded over time.
  - `/reviews/{reviewId}`: Authenticated user reviews (`Taste`, `Portion`, `Value`, overall rating, match sentiment, and optional user-submitted dish names that never overwrite official menus).

---

## LLM Integration Details

- **Provider & SDK**: Google Gemini API via official `@google/genai` SDK (`^3.10.0`).
- **Exact Model Name**: `gemini-4-hydrogen` (overridable via `GEMINI_MODEL` in `.env`).
- **Source File & Locations**:
  - Client initialization & model selection: [src/server.ts](src/server.ts#L114-L127) (`getGeminiModel`, `getGeminiClient`)
  - Maps grounding helper: [src/server.ts](src/server.ts#L890-L941) (`fetchGeminiMapsGroundedPlaces`)
  - Health test route: [src/server.ts](src/server.ts#L1273-L1314) (`POST /api/ai/test`)
  - AI Concierge route & system prompt: [src/server.ts](src/server.ts#L1316-L1429) (`POST /api/ai/recommend`)
  - Generate AI Analysis route & system prompt: [src/server.ts](src/server.ts#L1431-L1546) (`POST /api/ai/analyze-restaurant`)
  - Frontend service caller: [src/app/services/foodie-store.service.ts](src/app/services/foodie-store.service.ts#L761-L880)

> **Note**: Foodie's application LLM (`gemini-4-hydrogen` called from `src/server.ts`) is completely separate from the AI assistant you use inside Google Antigravity.

---

## Recommendation & Sentiment Algorithms

- **Recommendation System ([src/app/services/recommendation.service.ts](src/app/services/recommendation.service.ts))**:
  - **Not** a deep/offline-trained ML model — it is a transparent, explainable **weighted multi-factor scoring algorithm** combining cuisine affinity, dietary match, exponential straight-line/route distance decay, customer rating (neutral `0.5` prior when unrated), budget tier alignment, and previous user feedback.
  - Submitting a review updates the 5 feature weights using bounded step adjustments (`updateWeightsFromFeedback`) persisted in `/users/{uid}`.
- **Sentiment & "What Diners Say" ([src/app/services/analytics.service.ts](src/app/services/analytics.service.ts))**:
  - Uses a **lexicon and star-rating heuristic** (non-LLM) over accessible Google Places review snippets and Foodie Firestore reviews.
  - Categorizes mentions into Food Taste & Quality, Service & Waiting Time, Value for Money, Cleanliness & Hygiene Feedback, Ambience & Comfort, Portion Size, and Dietary Options, showing `"Not enough customer feedback"` whenever no supporting reviews exist.

---

## Required APIs & Environment Variables

Copy `.env.example` to `.env` (already gitignored) and supply your keys:

| Variable | Required For | Scope |
| --- | --- | --- |
| `GEMINI_API_KEY` | AI Concierge, Generate AI Analysis, `/api/ai/test`, Maps grounding | Backend only |
| `GEMINI_MODEL` | Optional model override (default: `gemini-4-hydrogen`) | Backend only |
| `GOOGLE_MAPS_API_KEY` | Google Places API (New), Geocoding API, Routes API, Places Photos, Maps JS fallback | Backend (+ browser unless separated) |
| `GOOGLE_MAPS_BROWSER_API_KEY` | Optional HTTP-referrer-restricted key solely for browser `@angular/google-maps` | Browser |
| `PORT` | Local HTTP port (default: `3000`) | Server |

Required Google Cloud APIs for `GOOGLE_MAPS_API_KEY`:
- **Places API (New)**
- **Geocoding API**
- **Routes API** (optional, enhances straight-line distance with driving route distance/time)
- **Maps JavaScript API** (for interactive Google Maps in browser)

---

## Installation & Local Development (Windows 11 / macOS / Linux)

```bash
# 1. Install dependencies
npm install

# 2. Configure .env with your GEMINI_API_KEY and GOOGLE_MAPS_API_KEY

# 3. Build and run the full SSR + API server
npm run dev:build

# Or if already built:
npm run start
```

Open `http://localhost:3000` in your browser.

### Other Useful Scripts
- `npm run build` — Production build (`dist/zomoto/`)
- `npm run lint` — ESLint on `firestore.rules` + TypeScript typecheck
- `npm test` — Vitest unit tests

---

## Deployment Notes
- Ensure `.env` is never committed (excluded in `.gitignore`).
- Set `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`, and optionally `ALLOWED_HOSTS` in your hosting environment secrets (e.g., Firebase App Hosting or Cloud Run).
- Ensure your production domain is added to **Firebase Console → Authentication → Settings → Authorized domains**.

---

## Known Limitations
- External providers (Google Places API New / OpenStreetMap) generally do **not** return full dish-level restaurant menus; menu sections stay hidden unless an authorized restaurant owner or administrator publishes verified items in Cloud Firestore.
- Google Places API (New) returns up to 5 review snippets per place; star distributions and "What Diners Say" insights clearly disclose the accessible sample size vs total external review count.
- Historical rating trends (`7D`/`30D`/`90D`) populate over time as snapshots are saved in Firestore and display `"Rating history is not available yet"` until at least 2 dated snapshots exist.
