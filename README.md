# Manera

A personal stylist agent that works with the clothes you own.
Design docs: [docs/agent-design.md](docs/agent-design.md), [docs/playbook.md](docs/playbook.md), [docs/hosting-plan.md](docs/hosting-plan.md).

## Run it locally

1. Get a free Gemini API key at https://aistudio.google.com/apikey
2. Copy `.env.example` to `.env.local` and paste the key:
   ```
   GOOGLE_GENERATIVE_AI_API_KEY=...
   ```
3. Start the app:
   ```bash
   npm install
   npm run dev
   ```
4. Open http://localhost:3000

Data is kept in `.data/` (a JSON file plus an images folder, ignored by git).
This only works locally. Before deploying to Vercel, step 1 (Neon) has to replace it: see "Storage" below.

## What's in the app

| Page | What it does | Build step |
|---|---|---|
| `/add` | Photo → background removal on your device → Gemini tags it → you check the tags and tap the fit → saved | tagging pipeline |
| `/wardrobe` | Grid of your items, filter by category, status (laundry, lent...), one tap "laundry done" | 2 |
| `/wardrobe/[id]` | Edit status, fit and tags, or delete | 2 |
| `/references` | Screenshots of outfits you like → Gemini extracts each outfit → searchable inspo | 3 |
| `/stylist` | Chat with the stylist agent. Outfits come back as cards with photos | 6 |
| `/profile` | Style line, body notes, city for the weather | 6 |

## Scripts

```bash
npm run dev         # the app
npm run agent:bare  # step 5: the hand-written agent loop, prints every step
npm run agent:bare -- "what should I wear if it rains?"
npm test            # unit tests (no API key needed)
npm run typecheck
npm run lint
npm run build
```

## How the code is organized

```
src/lib/
  tag-schema.ts         fixed tag vocabulary for items (zod)
  tagging.ts            photo → tags (Gemini vision)
  items.ts              item names, embedding text, compact lines for the agent
  ai/                   model choice, embeddings
  store/                Store interface + local JSON implementation
  references/           screenshot → outfits (extract.ts), hybrid search (search.ts)
  context/              weather (Open-Meteo, free) and season
  agent/bare-loop.ts    step 5: the agent loop written by hand, read this first
  stylist/
    prompt.ts           the system prompt: role, voice, playbook, process, rules
    context.ts          what code puts in front of the agent each request
    tools.ts            search_references, propose_outfit
    validate.ts         checks code enforces on every outfit
    agent.ts            ToolLoopAgent: the same loop as bare-loop, plus streaming
src/app/api/            route handlers (items, references, images, profile, stylist...)
```

## Models

Defaults to `gemini-3.8-flash` for everything and `gemini-embedding-001` (768 dims) for embeddings.
Override in `.env.local` with `GEMINI_MODEL`, `GEMINI_AGENT_MODEL`, `GEMINI_EMBEDDING_MODEL`.

## Storage

All data access goes through the `Store` interface in `src/lib/store/types.ts`.
`getStore()` in `src/lib/store/index.ts` returns the local implementation and refuses to run on Vercel.
Step 1 is a Neon implementation of the same interface (Postgres for rows, Neon Object Storage for images,
pgvector for embeddings). No page or route needs to change.
