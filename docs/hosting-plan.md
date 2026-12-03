# Manera — Hosting & Infrastructure Plan

_As of 2026-11-27_

## Overview

Manera runs entirely on free tiers: a Next.js app on Vercel, Google Gemini for vision and the stylist agent, and Neon for both the database and the photo storage. Total cost: $0 for one person's wardrobe.

- **App + API:** Next.js on Vercel (Hobby plan)
- **AI:** Google Gemini API free tier (one key covers photo tagging and the agent)
- **Database:** Neon Postgres (items, outfits, ratings, profile)
- **Photos:** Neon Object Storage (S3-compatible)
- **Background removal:** runs in the browser, no server or API

## Architecture

Photos skip the server: only small requests go through Vercel.

```
                                      prompts + photos   ┌───────────────────────┐
                              ┌─────────────────────────►│ Google Gemini API     │
                              │                          │ Photo tagging (vision)│
                              │                          │ Stylist agent (LLM)   │
                              │                          └───────────────────────┘
┌──────────────────────┐      │
│ Phone browser        │ requests ┌──────────────────────────┐      ┌─ Neon (free tier) ───┐
│ Camera + shrink photo├─────────►│ Vercel · Next.js         │ SQL  │ ┌──────────────────┐ │
│ Background removal   │          │ UI pages                 ├─────►│ │ Postgres         │ │
└──────────┬───────────┘          │ API routes + presigned   │      │ │ Items, outfits,  │ │
           │                      │   URLs                   │      │ │ ratings, profile │ │
           │                      │ Stylist agent loop+tools │      │ └──────────────────┘ │
           │                      │ Taste-profile updates    │      │ ┌──────────────────┐ │
           │                      └──────────────────────────┘      │ │ Object Storage   │ │
           └───────────── direct upload via presigned URL ─────────►│ │ Photos + cutouts │ │
                                                                    │ └──────────────────┘ │
                                                                    └──────────────────────┘
```

Vercel is the hub: it serves the app, runs the agent, and talks to Gemini and Postgres. Photos go from the phone straight to Neon Storage.

## Where each piece is hosted

| Component | Hosted on | What it does | Cost |
| --- | --- | --- | --- |
| Web app (UI) | Vercel, Hobby plan | Wardrobe grid, camera upload, stylist chat, ratings | Free |
| API routes + agent loop | Vercel Functions (Node.js) | Runs the stylist agent, calls Gemini, executes tools, creates presigned upload URLs | Free |
| Photo tagging model | Google Gemini API, free tier | Reads a clothing photo and returns tags as JSON | Free |
| Stylist agent model | Google Gemini API, free tier | Plans outfits, calls tools, explains choices | Free |
| Database | Neon Postgres, free tier | Items, tags, outfits, ratings, wear log, taste profile, body profile | Free |
| Photo files | Neon Object Storage | Original photos and background-removed cutouts | Free |
| Background removal | User's browser (RMBG-1.4 via `onnxruntime-web`, 44 MB model cached after the first use) | Cuts the item out of the photo before upload | Free for non-commercial use (BRIA licence) |
| Taste-profile update | Vercel Function, triggered after new ratings | Summarises rating history into the taste profile | Free |
| Secrets | Vercel environment variables | `GEMINI_API_KEY`, Neon connection string, storage keys | Free |

## Data flows

Photos go straight from the phone to Neon Storage, never through Vercel; only small JSON requests hit the server.

**Adding a clothing item**

1. Take a photo on the phone.
2. The browser shrinks it and removes the background.
3. The app asks Vercel for a presigned upload URL.
4. The browser uploads the cutout directly to Neon Object Storage.
5. Vercel sends the photo to Gemini, which returns tags (category, colors, fit, formality, season).
6. Vercel saves the item and its tags in Neon Postgres; you fix any wrong tags.

**Asking the stylist for an outfit**

1. You send a request, e.g. "dinner date, it's cold".
2. Vercel loads your taste profile and body notes from Postgres into the system prompt.
3. Gemini runs the agent loop, calling tools that Vercel executes against Postgres (`search_wardrobe`, `get_recent_outfits`, `get_weather`).
4. Gemini submits outfits through `propose_outfit`; Vercel checks every item ID exists.
5. The app shows each outfit as a grid of item cutouts loaded from Neon Storage.
6. Your rating is saved; after enough new ratings, a background call updates the taste profile.

## Free-tier limits and how we design around them

Exact quotas change often; check each provider's current limits before building.

| Limit | Where | How we handle it |
| --- | --- | --- |
| 4.5 MB request body | Vercel Functions | Shrink photos in the browser; upload directly to Neon Storage via presigned URL |
| Requests per minute / per day | Gemini free tier | Tag each item once; send only 20–30 filtered items to the agent; cap the agent at ~10 steps |
| Free-tier inputs may be used for training | Gemini free tier | Upload clothing photos only, not photos of yourself |
| Non-commercial use only | Vercel Hobby | Fine for a personal app; upgrade if it ever becomes a product |
| Storage and compute caps | Neon free tier | One wardrobe of a few hundred photos fits easily; store compressed cutouts |
| 300 s max function duration | Vercel Functions | Plenty for an agent loop; stream the reply so the UI feels fast |

## Accounts and keys needed before building

- [ ] Google AI Studio account + Gemini API key (aistudio.google.com, no card needed)
- [ ] Vercel account (sign in with GitHub)
- [ ] Neon account with one project: Postgres database + an object storage bucket
- [ ] GitHub repo for the code, connected to Vercel for automatic deploys
- [ ] Add `GEMINI_API_KEY`, the Neon connection string and storage keys as Vercel environment variables

## Alternatives considered

| Option | Why not chosen (for now) |
| --- | --- |
| Hugging Face Spaces + Gradio | Free and Python-friendly, but sleeps when idle, wipes local disk on restart, and feels like a demo on a phone |
| Groq / OpenRouter free models | Good fallbacks if Gemini limits bite; the AI SDK lets us swap with a one-line change |
| GitHub Models | Free access to big models, but low daily limits |
| Ollama (local models) | Unlimited and private, but needs a decent GPU and can't run on free hosting |
| Vercel Blob for photos | Works, but Neon Storage keeps database and files with one provider and branches together |

## Status 2026-11-29: what changed and what's next

Some of the plan above changed during the build. This section is the current truth.

### How photos actually flow now
- **Uploads go through the function, shrunk.** The browser resizes photos (items 1280 px, screenshots 1600 px, JPEG) and removes the background on the device. Each request carries one image, and the server refuses anything over 4 MB, so uploads stay under Vercel's 4.5 MB limit. There's no direct presigned upload.
- **Sending a photo to Gemini doesn't count against the 4.5 MB limit:** it's an outgoing call from the function.
- **Images download straight from the bucket.** `/api/images/[id]` answers with a redirect to a signed Neon storage link (valid 24 h, reused for 12 h so the browser cache stays useful). New uploads store `Cache-Control: immutable`. App URLs stay short because they also appear in the stylist's tool output.
- **The stylist never sees photos:** it works from the text tags only.

### Gemini free tier: measured, not guessed
Measured on one logged eval run, plus the AI Studio rate-limit page:

| Limit (gemini-3.5-flash-lite, per project, per model) | Value | What it means |
|---|---|---|
| Requests per minute | **15** | The only limit an eval run hits; the app never will (one message = 3-4 calls) |
| Requests per day | **500**, resets at midnight Pacific | The real budget, shared by the app, local dev and evals |
| Tokens per minute | not reached at 162k/min | Not a constraint |

- One stylist message = 3-4 calls (draft → check → propose → reply). Tagging a photo = 1 call; reading an inspo screenshot = 1 call. Taste updates = 1 call every 10 ratings or wears. Embeddings run on a separate model with their own limit.
- About 45% of input tokens were cached automatically by Gemini.
- **Rule:** at most one full eval run a day (~85 calls); while iterating, run only the cases a change affects. Six full runs on 2026-11-29 used 485 of 500.
- Other free models have their own quotas (limits are per model), an option if the budget ever gets tight.

### Decision: a native Android app
The user will use Manera on an Android phone, as a **native app** (React Native with Expo), not the web pages.

- **Free all the way:** the app is built and installed on the phone directly (no store, no developer account). iPhone would have needed $99/year or reinstalling every 7 days.
- **Lock:** an API key built into the app, checked by the backend on every request, stored as a Vercel environment variable (change it there and rebuild the app if it leaks). Valid because only the user installs the app; it would not be enough for a store app.
- **Accepted costs:**
  - The whole UI is rebuilt for the phone (8 screens); the backend stays.
  - Background removal keeps the current model, **RMBG-1.4** (the same one the web app runs with `onnxruntime-web`), run on the phone with `onnxruntime-react-native`. That needs a custom app build, not Expo Go, and adds the model (about 40 MB) to the app. ML Kit subject segmentation was considered and dropped (2026-12-03) so cut-outs look the same as on the web.
- **What carries over:** all the API routes (items, tagging, references, outfits, wears, profile, taste, stylist). The chat uses the AI SDK's `useChat`, which has an official Expo guide. Expo's image component can send the key with image requests.

### Next steps
1. **Backend first** (small, useful whichever way the app goes):
   - ✅ the API-key check on all `/api/*` routes (`src/proxy.ts`, header `x-api-key`, env `MANERA_API_KEY`, 2026-12-03);
   - ✅ a History endpoint, `GET /api/history` (shared with the web page through `src/lib/history.ts`);
   - ✅ web pages: on Vercel they answer 404; they keep working on the laptop (`npm run dev`) and are **removed only once the mobile app is finished** (decided 2026-12-03).
2. **Deploy to Vercel:**
   - push the commits (7 are on `main`, not on GitHub yet);
   - create the project from the GitHub repo;
   - set the environment variables yourself (Neon, Gemini key, `GEMINI_MODEL=gemini-3.5-flash-lite` while 3.8 Flash is overloaded, `MANERA_API_KEY`);
   - run functions in **Frankfurt** (`fra1`), next to the Neon database in eu-central-1.
3. **The Expo app:** lives in a `mobile/` folder in this repo (decided 2026-12-03), built screen by screen.
4. **Still open from earlier:**
   - test with the real wardrobe;
   - run the 4 new eval cases (named-in-laundry, named-off-season, nickname, ambiguous-piece) after the quota resets.
