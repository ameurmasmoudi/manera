# Manera

A personal stylist agent that works with the clothes you own.
Design docs: [docs/agent-design.md](docs/agent-design.md), [docs/playbook.md](docs/playbook.md), [docs/hosting-plan.md](docs/hosting-plan.md).

## Run it locally

1. Get a free Gemini API key at https://aistudio.google.com/apikey
2. Pull the Neon env vars and add your Gemini key to `.env.local`:
   ```bash
   neon env pull                 # writes DATABASE_URL, AWS_* ... into .env.local
   echo "GOOGLE_GENERATIVE_AI_API_KEY=..." >> .env.local
   ```
3. Create the tables (once, and after adding a migration):
   ```bash
   npm install
   npm run db:migrate
   ```
4. Start the app and open http://localhost:3000
   ```bash
   npm run dev
   ```

## What's in the app

| Page | What it does | Build step |
|---|---|---|
| `/add` | Photo → background removal on your device → Gemini tags it → you check the tags and tap the fit → saved | tagging pipeline |
| `/wardrobe` | Grid of your items, filter by category, status (laundry, lent...), one tap "laundry done" | 2 |
| `/wardrobe/[id]` | Edit status, fit, tags and an optional nickname ("wedding blazer", understood by the stylist), or delete | 2 |
| `/references` | Screenshots of outfits you like → Gemini extracts each outfit → searchable inspo | 3 |
| `/stylist` | Chat with the stylist agent. Outfits come back as cards with photos, rating buttons and "Wearing this" | 6, 4 |
| `/history` | Every suggested outfit by day: rate it after you wore it, log it as worn | 4 |
| `/profile` | Style line, body notes, city for the weather, and your taste profile (written by the AI, editable, with history) | 6, 8 |

## Scripts

```bash
npm run dev         # the app
npm run agent:bare  # step 5: the hand-written agent loop, prints every step
npm run agent:bare -- "what should I wear if it rains?"
npm run db:migrate  # apply db/migrations/*.sql to the Neon branch (direct connection)
npm run eval        # offline evals: run the real agent on 13 test requests and score it (see below)
npm test            # unit tests (no API key or database needed)
npm run typecheck
npm run lint
npm run build
```

## Evals

`npm run eval` runs the real stylist agent on a fixed test set and prints a scorecard compared with the last run of the same cases. Run it before and after any change to the prompt, tools or model, and keep the change only if the scores hold.

- **The world** (`evals/world.ts`): a fixed fake wardrobe of 25 pieces, 5 inspo references, wears, ratings and a taste profile. It's loaded into a temporary local store, so evals never touch your Neon data.
- **The cases** (`evals/cases.ts`): 13 requests, including dinner in the cold, gym, a wedding with no suit, items in the laundry, shoes at the repair shop, judging an outfit, "make option 1 warmer", red + green, black tie, "surprise me" and rain. When real use shows a mistake, add a case.
- **Code checks** (`src/lib/evals/score.ts`, unit-tested): outfit count, inspo used or not, excluded items, formality range, outerwear, honesty about missing pieces, follow-up edits, steps and whether outfits were checked before they were shown.
- **AI judge** (`evals/judge.ts`): scores occasion, style, restraint, voice and a case-specific question from 1 to 5, with a reason for each score. Read the reasons: the judge is a model too. Set `EVAL_JUDGE_MODEL` to a stronger model when you can.

```bash
npm run eval -- --only=gym,rain     # some cases
npm run eval -- --repeat=3          # the agent isn't deterministic: repeat to see the spread
npm run eval -- --no-judge          # code checks only, fewer API calls
npm run eval -- --label=new-prompt  # name the run
```

Results go to `evals/results/` (git-ignored), with full transcripts that include every check's issues. A full run uses about 85 Gemini calls (≈70 agent steps + 13 judge calls), and the free tier allows 500 a day for the whole key, shared with the app. Run the full set at most once a day; while iterating, use `--only` with the 2-3 cases a change affects. The runner waits and retries when it hits the 15-per-minute limit.

## How the code is organized

```
src/lib/
  tag-schema.ts         fixed tag vocabulary for items (zod)
  tagging.ts            photo → tags (Gemini vision)
  color.ts              hex → hue math for the color checks
  items.ts              item names, embedding text, compact lines for the agent
  feedback.ts           rating validation, chip counts, laundry suggestion after a wear
  ai/                   model choice, embeddings
  store/                Store interface + local JSON implementation
  references/           screenshot → outfits (extract.ts), hybrid search (search.ts)
  context/              weather (Open-Meteo, free) and season
  agent/bare-loop.ts    step 5: the agent loop written by hand, read this first
  taste/
    evidence.ts         code half: gathers and counts ratings, wears, inspo for the AI
    update.ts           AI half: writes core / mood / avoid, runs in the background every ~10 signals
  stylist/
    prompt.ts           the system prompt: role, voice, playbook, process, rules
    context.ts          what code puts in front of the agent each request
    tools.ts            search_references, evaluate_outfit, propose_outfit, record_feedback
    evaluate.ts         the playbook checks evaluate_outfit runs (color, formality, weather, repeats...)
    outfit-view.ts      outfit + items → what a card shows
    validate.ts         hard checks on every outfit (ids exist, available, one bottom...)
    agent.ts            ToolLoopAgent: the same loop as bare-loop, plus streaming
src/app/api/            route handlers (items, references, images, profile, history, stylist...)
src/proxy.ts            the API-key lock on Vercel
```

## Models

Defaults to `gemini-3.8-flash` for everything and `gemini-embedding-001` (768 dims) for embeddings.
Override in `.env.local` with `GEMINI_MODEL`, `GEMINI_AGENT_MODEL`, `GEMINI_EMBEDDING_MODEL`.
If Gemini answers "high demand" (503) or hangs, that's Google's side: wait, or switch for a while, e.g. `GEMINI_AGENT_MODEL=gemini-3.5-flash-lite`.

## Storage

All data access goes through the `Store` interface in `src/lib/store/types.ts`. `getStore()` picks:

- **Neon** when `DATABASE_URL` is set (`src/lib/store/neon-store.ts`): rows in Lakebase Postgres
  (`pg` driver over the pooled URL, with `attachDatabasePool` for Vercel Fluid compute),
  images in the Neon Object Storage bucket `uploads` (declared in `neon.ts`, accessed with files-sdk).
  Rows keep only the image key. `/api/images/[id]` redirects to a signed bucket link (valid 24 h, reused for 12 h),
  so images download straight from storage, not through the function. With the local store it serves the bytes.
- **Local JSON** in `.data/` otherwise, for offline work. It refuses to run on Vercel.

Schema lives in `db/migrations/*.sql`, applied in order by `npm run db:migrate` (tracked in `schema_migrations`).
Embeddings are stored as `real[]` and compared in JS, fine for a personal wardrobe. Move to pgvector if it grows.

Neon project: linked in `.neon` (git-ignored), services declared in `neon.ts`, applied with `neon deploy`.
For risky schema changes, try them on a branch first: `neon checkout dev-<name> --create`, migrate, test, then migrate production.

### Deploying to Vercel

Add the Neon variables from `.env.local` (`DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`AWS_ENDPOINT_URL_S3`, `AWS_REGION`), `GOOGLE_GENERATIVE_AI_API_KEY` and `MANERA_API_KEY` to the Vercel project's environment variables.

**The lock** (`src/proxy.ts`): on Vercel only `/api/*` is served, and only with the header `x-api-key: <MANERA_API_KEY>`
(the Android app sends it). Web pages answer 404 there and stay usable locally with `npm run dev` until the app replaces them.
Without `MANERA_API_KEY` set, a deployment serves nothing (503). Locally nothing is locked.
Generate a key with `openssl rand -base64 32`; if it leaks, change it on Vercel and rebuild the app.

Not deployed yet. Functions should run in Frankfurt (`fra1`, next to Neon). See `docs/hosting-plan.md`, "Status 2026-11-29".
