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
| Background removal | User's browser (`@imgly/background-removal`) | Cuts the item out of the photo before upload | Free |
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
