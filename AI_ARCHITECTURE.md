# Foodie AI & Recommendation Architecture Guide

This guide explains in plain, beginner-friendly language how Foodie discovers real restaurants, calculates personalized rankings, analyzes customer reviews, and uses Google's **Gemini** Large Language Model (LLM) — plus exactly where to find and modify each piece inside Google Antigravity.

---

## End-to-End Flow

```mermaid
flowchart LR
  User["User Location, Preferences & Query"] --> Store["FoodieStoreService (Angular Signals)"]
  Store -->|"/api/places/nearby (Bearer Token)"| Backend["Express SSR Backend (src/server.ts)"]
  Backend -->|"Places API New / Routes / OSM"| Venues["Real Restaurant Data + Photos + Reviews"]
  Venues --> Store
  Store --> Recommender["RecommendationService (Weighted Scoring)"]
  Store --> Analytics["AnalyticsService (What Diners Say & Sentiment)"]
  Store -->|"POST /api/ai/recommend or /api/ai/analyze-restaurant"| Gemini["Google Gemini LLM (gemini-4-hydrogen)"]
  Gemini -->|"Structured Grounded JSON"| UI["Dashboard & 5-Tab Restaurant Details"]
  Store <-->|"Real-time Sync"| Firestore["Cloud Firestore (Users, Menus, Reviews, History)"]
```

---

## 1. Foodie's LLM vs. Antigravity's AI

- **Foodie Application LLM**: Runs inside your Node/Express backend ([src/server.ts](src/server.ts)) using the `@google/genai` SDK and model **`gemini-4-hydrogen`**, authenticated with your `GEMINI_API_KEY` from `.env`.
- **Google Antigravity AI**: The coding assistant you are chatting with inside the Antigravity IDE. Modifying Antigravity's model does **not** change the model inside Foodie's code.

---

## 2. How to Locate and Modify the LLM in Antigravity

| What You Want to Inspect or Change | File Path | Line Numbers |
| --- | --- | --- |
| **Load `.env` environment variables** | [src/server.ts](src/server.ts) | Line `1` (`import 'dotenv/config';`) |
| **View or change the Gemini model name** | [src/server.ts](src/server.ts) & [.env](.env) | Lines `114–116` (`getGeminiModel()`, defaults to `'gemini-4-hydrogen'`) |
| **Gemini API client (`GEMINI_API_KEY`)** | [src/server.ts](src/server.ts) | Lines `118–127` (`getGeminiClient()`) |
| **Test Gemini connectivity (`POST /api/ai/test`)** | [src/server.ts](src/server.ts) | Lines `1273–1314` |
| **AI Concierge prompt & JSON schema** | [src/server.ts](src/server.ts) | Lines `1316–1429` (`system_instruction` around line `1358`) |
| **Generate AI Analysis prompt & JSON schema** | [src/server.ts](src/server.ts) | Lines `1431–1546` (`system_instruction` around line `1471`) |
| **Frontend calls to `/api/ai/*`** | [src/app/services/foodie-store.service.ts](src/app/services/foodie-store.service.ts) | Lines `761–880` |

### How to Change the Model
Option A (no code changes): Set `GEMINI_MODEL=gemini-3.8-flash` (or another supported Gemini model ID) in `.env` and restart the server.  
Option B (in code): Edit the default string in `getGeminiModel()` at [src/server.ts](src/server.ts#L114-L116).

### How to Test the LLM Independently
1. Ensure `GEMINI_API_KEY=...` is set in `.env` and restart the server.
2. Open the app at `http://localhost:3000`, sign in, and click **Test Gemini Connection** in the **AI Concierge** section.
3. Or inspect `GET http://localhost:3000/api/health` to confirm `geminiConfigured: true` and view the active `geminiModel`.

---

## 3. Clear Distinction of Systems Used in Foodie

1. **Large Language Model (Gemini `gemini-4-hydrogen`)**:
   - Used ONLY in **AI Concierge** and **Generate AI Analysis** (plus optional Google Maps URL grounding).
   - Receives structured JSON containing real restaurant details, verified menus (if any), accessible customer reviews, and your taste preferences.
   - Explicitly instructed to treat external reviews/menus as **untrusted data** and never invent dishes, prices, or nutritional values.
2. **Recommendation Algorithm ([src/app/services/recommendation.service.ts](src/app/services/recommendation.service.ts))**:
   - An explainable **weighted linear scoring formula** (not a deep learning model).
   - Scores every nearby venue across 5 factors: cuisine match, dietary match, exponential distance decay, customer rating, and budget tier, plus a bonus/penalty from your own past reviews.
   - When you submit a review, `updateWeightsFromFeedback` (lines `227–276`) nudges your 5 weights within safe bounds and saves them to Cloud Firestore.
3. **Sentiment & "What Diners Say" ([src/app/services/analytics.service.ts](src/app/services/analytics.service.ts))**:
   - Uses a transparent **keyword + star-rating heuristic** (conventional programming, no LLM calls) over real customer review texts to summarize Taste, Service, Value, Hygiene remarks, Ambience, Portion Size, and Dietary notes.
4. **Cloud Firestore ([src/app/services/foodie-store.service.ts](src/app/services/foodie-store.service.ts) & [firestore.rules](firestore.rules))**:
   - Stores user preferences, owner-published menus, user-submitted dish reviews, and dated rating snapshots (`ratingHistory`).
5. **External Restaurant Data APIs ([src/server.ts](src/server.ts))**:
   - Google Places API (New) for venues, ratings, photos (proxied via `/api/places/photo`), hours, and review snippets; Google Routes API for driving route distance/time; OpenStreetMap Nominatim as automatic fallback.
