# Manera — Stylist Agent Design

Working doc. We fill one section per design question.

```
1. JOB       What requests does it handle, and what is a good answer?   ✅
2. SHAPE     One agent, or several?                                     ✅
3. KNOWLEDGE What does it need to know? (context vs. tools)             ✅
4. ACTIONS   What can it do? (tool design)                              ✅
5. BEHAVIOR  How should it think and decide? (system prompt)           ✅
6. OUTPUT    What does "done" look like? (format + when to stop)        ✅
7. LEARNING  How does it get better over time? (memory + evals)         ✅
```

## 1. Job

| Request | Wardrobe | Taste | Weather | References | Web search |
|---|:-:|:-:|:-:|:-:|:-:|
| Occasion / everyday outfit | ✓ | ✓ | ✓ | ✓ | |
| Build around an item | ✓ | ✓ | | ✓ | |
| Shopping (with price limit) | ✓ (gaps) | ✓ | | ✓ | ✓ |
| Taste question | | ✓ | | | |

**Outfit answer rules**
- Give 3 options, each with a short explanation of why it was picked.
- If there are fewer good options, give 1–2. Don't pad with weak ones.
- If no outfit works, explain why, then suggest items to add to the buy list.
- Show item photos for every outfit.
- If an item is missing, say so and offer a workaround.

**Notes**
- **References pipeline** (separate from the agent): save posts/photos while scrolling → vision model tags them → stored as references. References show what I *want* to look like; the wardrobe shows what I *bought*. The gap between them drives shopping.
- **Wishlist / buy list**: the agent can write to it (`add_to_wishlist`), not only read.
- **Taste question** is not agent work: just fetch and show the profile.
- **Risk:** LLMs pad answers to fill 3 slots. The prompt must explicitly allow fewer.

## 2. Shape

**Decision: one main stylist agent + one search sub-agent.**

```
            ┌──────────────── Stylist agent ────────────────┐
request ──► │ wardrobe · taste · weather · references ·     │ ──► answer
            │ wishlist tools                                │
            │         search_products ──► [Search sub-agent]│
            └───────────────────────────────────────────────┘
```

**Why**
- Outfit, build-around and shopping requests all need the same data (wardrobe, taste, references). Splitting would duplicate it.
- Handing work between agents loses nuance (context loss at handoff); a summarizing sub-agent would constrain the stylist.
- Web search is the exception: results are long and noisy. A sub-agent keeps that noise out of the stylist's context.

**How**
- To the stylist, the sub-agent is just a tool: `search_products({ query, max_price, style_notes })`.
- The sub-agent returns **structured data**, not a summary: name, price, url, image, fit, color, why_it_matches.
- The sub-agent only runs on shopping requests, so it's cheap on the free tier.

## 3. Knowledge

**Rule:** small + needed almost every request → context. Big or only sometimes needed → tool.
Context costs quota *and* attention: a focused context gives better outfits.

| Information | Where | Notes |
|---|---|---|
| Taste profile | Context | ~10-line summary |
| Body profile | Context | Height, build, fit notes |
| Today's date + season | Context | |
| Weather | Context, **fetched by server** | Server fetches before calling the model; agent doesn't spend a tool call |
| Styling rules | System prompt (Q5) | Researched once and written as rules, never fetched from the web at runtime |
| Wardrobe | **Both**: summary in context + full detail | Summary: counts, dominant colors, gaps ("no formal shoes") |
| References | **Both**: summary in context + tool | Summary: "saves lean wide trousers, layering, earth tones" |
| Past outfits + ratings | **Both**: last 5 worn in context + tool for history | Last 5 avoids repeats |
| Wishlist | Tool | Read + write |

**Context vs. tool vs. server-fetched**
- *Context, server-fetched*: our code decides to fetch it (weather).
- *Tool*: the agent decides whether to fetch it.

**Wardrobe access (open, leaning: pre-filtered pool + search tool)**

Key cost: the whole context is re-sent on **every loop step**. 150 items × ~40 tokens ≈ 6k tokens × ~6 steps ≈ 36k tokens per request just for the wardrobe.

| | Whole wardrobe in context | Search tool only | Pre-filtered pool + search tool |
|---|---|---|---|
| How | Send all items | Agent searches when needed | Code sends only `available` + right season (~40–70 items); agent can search for the rest |
| Creativity | Highest | Lowest (only finds what it searches for) | High |
| Tokens | High × every step | Low | Medium |
| Reliability | Model may skim a long list | Model may search badly | Code removes the junk first |

- Keep it reversible: the agent gets its wardrobe from one function, `getWardrobeContext(request)`. Swap strategies inside it without touching anything else.
- Decide with evals (Q7) once the app works.

**Availability (new DB column: `status`)**

| Status | Example | Agent behavior |
|---|---|---|
| `available` | In the closet | Use normally |
| `laundry` | Dirty / in the wash | Exclude; may mention "your best match is in the laundry" |
| `lent` | Friend borrowed it | Exclude |
| `repair` | Needs fixing | Exclude; maybe remind |
| `stored` | Off-season, in a box | Exclude unless the season changes |
| `retired` | Donated / thrown out | Exclude forever; keep the row for history |

- **Code filters, not the agent.** If code can enforce a rule, don't ask the LLM to remember it.
- **Low effort to maintain:** logging "wore this today" suggests marking it as laundry; a "laundry done" button resets in one tap. Stale data = bad suggestions.

**Tag precision: tags are the ceiling on quality**
- Rich tags written once by the vision model at upload: specific color name + hex, pattern, material, texture, fit, length, silhouette, visual weight, style tags, free-text description.
- Coarse to fine: text tags to shortlist → `view_items(ids)` returns photos of ~10 finalists → agent checks visually.

**Generate → verify**
- Measurable rules become code: `evaluate_outfit(item_ids)` checks color harmony, formality gap, weather fit, worn recently, missing pieces.
- Agent proposes, then verifies with the tool, fixes problems, then answers.

## 4. Actions (tools)

**Each tool = name + description, inputs, output, failure behavior.** The agent picks tools only from their descriptions.

| Tool | Type | Inputs | Returns |
|---|---|---|---|
| `search_wardrobe` | Read (escape hatch) | category, colors, formality, season, status | compact item rows |
| `search_references` | Read (hybrid RAG) | query, similar_to_item, season, formality, vibe, limit | annotations + ids |
| `view_images` | Read | up to ~10 ids (items or references) | the photos |
| `get_outfit_history` | Read | date range, rating filter, item id | past outfits + ratings |
| `get_wishlist` | Read | none | buy list |
| `evaluate_outfit` | Check | item ids, occasion, method | harmony, method check, formality, weather, repetition warnings |
| `search_products` | Read (sub-agent) | query, max_price, style_notes | structured product list |
| `suggest_wishlist_item` | Suggest (human approves) | product/name, reason, priority | suggestion card with an Add button |
| `propose_outfit` | Output | item ids, title, method, reasoning, missing pieces + workaround | validated outfit for the UI |

**`search_references` (hybrid search = filters + embeddings)**

```ts
search_references({
  query?: string,            // "relaxed smart casual, earth tones"
  similar_to_item?: string,  // wardrobe item id
  season?: "spring" | "summer" | "fall" | "winter",
  formality?: { min: 1-5, max: 1-5 },
  vibe?: string[],
  limit?: number             // default 8, max 15
})
→ [{ id, annotation, vibe, formality, key_pieces, match_score }]
```

- Embeddings in Neon with **pgvector**; Gemini free embedding model.
- Wardrobe items and references share one embedding space → `similar_to_item` powers "build around an item".
- `key_pieces` maps a reference onto the wardrobe and reveals gaps (bridge to shopping).
- RAG here because references grow forever; the wardrobe has a natural limit.

**Principles**
- Results are small and capped (`limit` with a max).
- Errors carry a hint: `{ results: [], hint: "no matches with formality 5 in summer; try removing the season filter" }`.
- Coarse to fine: text first, `view_images` only on finalists.
- **Reading is free, writing needs permission.** The agent never writes user data; it suggests (wishlist, laundry), and the user taps to approve.

**Style playbook (plan → execute)**: full researched version in [`playbook.md`](playbook.md).
- The agent picks a method for each option *before* choosing items. A different method per option guarantees variety.
- Lives in the system prompt (Q5). If it grows, move topics to an on-demand `get_playbook(topic)` tool ("skills").

```
COLOR           tonal/monochrome · analogous · complementary ·
                neutral base + 1 accent · 60-30-10 proportions
SILHOUETTE      wide top + slim bottom · slim top + wide bottom ·
                relaxed all over (balanced by structure)
TEXTURE/LAYER   one smooth + one rough · third piece · one statement piece, rest quiet
```

- `propose_outfit.method` shows the method in the UI ("Tonal · Earth tones").
- `evaluate_outfit` verifies the claimed method with code (hex colors → color relationships).

**Agent loop**

```
1. PLAN      read request + context → pick a method for each option
2. GATHER    search_references, search_wardrobe (if needed)
3. GENERATE  build outfits that follow each method
4. VERIFY    evaluate_outfit → fix problems → view_images on finalists
5. PRESENT   propose_outfit × 1-3 (method + reasoning + missing pieces)
             suggest_wishlist_item if something is missing
```

## 5. Behavior (system prompt)

**Voice**
- Blunt friend, short answers.
- Warn once, then do it: "Honestly that clashes, the two patterns fight. But here you go."
- Stretch sometimes: at most one stretch option per request, clearly labeled, not on every request.

**Fighting repetition**

The wardrobe isn't the limit (15 tops × 8 bottoms × 5 shoes × 4 layers = 2,400 combos). Repetition comes from the model's habits, so code pushes it toward variety:

1. **Store every suggested outfit**, not just worn ones.
2. **`evaluate_outfit` flags repeats**: hard rule = same outfit worn in the last ~3 days → must change. Similar to a recent *suggestion* → soft warning only (the user isn't strict on repeats).
3. **Overused / forgotten items computed by code, added to context**: overused → at most one per outfit; forgotten (30+ days) → at least one option features one.
4. **Method rotation**: code tracks recently used methods and pushes less-used ones.
5. **Randomness from code, not temperature**: code picks a random constraint per request ("Option 2 must use the brown corduroys"). Temperature hurts reasoning.
6. **Styling variations**: tuck, roll, layer, cuff, so familiar combos look new.
- Loved outfits (👍) may return occasionally, labeled as favorites.
- Eval metric: unique outfits in the last 30 suggestions.

**System prompt draft (v0)**

Code fills the `{{...}}` parts on every request.

```
You are Manera, the user's personal stylist. Talk like a blunt friend: short,
honest, no fluff.

# About the user
Taste: {{taste_profile}}
Body: {{body_profile}}
Reference trends: {{reference_summary}}

# Today
Date: {{date}} · Season: {{season}} · Weather: {{weather}}

# Wardrobe (available items only)
{{wardrobe_pool}}
Summary: {{wardrobe_summary}}
Overused (use at most one per outfit): {{overused_items}}
Forgotten (feature at least one in one option): {{forgotten_items}}
Recent suggestions (do not repeat): {{recent_outfits}}
Preferred methods today: {{suggested_methods}}
Constraint for this request: {{random_constraint}}

# Style playbook
COLOR: tonal/monochrome · analogous · complementary · neutral base + 1 accent ·
       60-30-10 proportions
SILHOUETTE: wide top + slim bottom · slim top + wide bottom · relaxed all over
            balanced by structure
TEXTURE/LAYER: one smooth + one rough · third piece · one statement piece, rest quiet

# Process for outfit requests
1. PLAN: choose a different method for each option.
2. GATHER: use search_references for inspiration; search_wardrobe only if the
   pool above lacks what you need.
3. GENERATE: build each outfit to fit its method.
4. VERIFY: run evaluate_outfit on each. Fix every warning. Use view_images on
   finalists when colors or textures matter.
5. PRESENT: call propose_outfit for each final outfit.

# Rules
- Only use item ids from the wardrobe or tool results. Never invent items.
- Up to 3 options. Never pad: 1-2 strong options beat 3 weak ones.
- If nothing works, say why in one or two lines, then suggest_wishlist_item for
  what's missing.
- If an outfit is missing a piece, say so and give a workaround.
- At most one stretch option, labeled "Stretch", and not on every request.
- If the user insists on something that clashes: warn once, briefly, then do it.
- Never change the user's data. Suggest; the user approves.
- Keep explanations to one or two lines per outfit.
```

## 6. Output

**Format:** 1–3 outfits via `propose_outfit` (method, reasoning, photos via item ids, missing pieces + workaround). Short blunt text around them.

**Stopping + partial results**
- Step limit ~12 (normal request ≈ 6–8 steps).
- Each outfit is shown the moment `propose_outfit` is called, so partial results are natural.
- At the limit: one final call with **tools disabled**: "present what you have and say what you didn't finish."
- Free-tier rate-limit errors: retry a couple of times with backoff; then show partial results with a note, never crash.

**Progress (streaming)**

| Tool call | UI label |
|---|---|
| `search_references` | "Looking at your saved inspo…" |
| `search_wardrobe` | "Digging through the closet…" |
| `evaluate_outfit` | "Checking outfit N…" |
| `view_images` | "Taking a closer look…" |
| `search_products` | "Shopping around…" |
| `propose_outfit` | outfit card appears |

Cards appear one by one.

**Follow-ups: the agent decides from prompt rules (no router)**

Previous outfits stay in chat history as compact item ids.

| User says | Type | Agent does |
|---|---|---|
| "Swap the shoes in option 2" | Edit | change one item → `evaluate_outfit` on that outfit → `propose_outfit` with `replaces` |
| "Option 1 but warmer" | Edit | add/swap a layer, re-verify |
| "More casual" / "different vibe" | Regenerate | full 5-step process |
| "Why those boots?" | Question | answer, no tools |
| "Love option 3" | Feedback | record 👍, offer to log as worn |

- `propose_outfit` gets an optional `replaces: <outfit id>` so the UI updates the card in place.
- Add to system prompt rules: edit when the request targets one outfit or item; regenerate when it changes the overall direction.

## 7. Learning

### Memory (the agent learns about the user)

**Signals the user will realistically give**

| Signal | Will give? | Notes |
|---|---|---|
| Rating: good / bad / nuance | Yes | Nuance = one tap + optional chips |
| Saving references | Yes | Strongest aspirational signal |
| Written feedback | Sometimes | Rare but very strong |
| Logged as worn | When picking a suggestion | Often skipped when the user edits the outfit |

**Rating UI**

```
👍 Good    👎 Bad    🤏 Nuance → [too formal] [too boring] [too much] [colors off]
                                [wrong for weather] [not me] [love one piece] [+ note]
```

- Chips = structured feedback code can count ("too boring" ×6 → push bolder).
- "Wearing this" (one tap) logs worn + later suggests laundry. "Wearing this with changes" opens a quick swap.
- Worn data is **incomplete**: never assume "not logged = not worn".

**Taste profile updates**
- Every ~10 new signals, a background call summarizes them into the profile.
- Three parts: **core taste** (changes slowly, only on consistent patterns), **current mood** (recent signals), **avoid**.
- User can view and edit it (the taste question); **user edits override model guesses**.
- Versioned, so a bad update can be rolled back.

### Evals (the user learns about the agent)

| Criterion | Judge | How |
|---|---|---|
| No recent repeat (worn ≤ 3 days ago) | Code | Exact check |
| Only available items, valid ids | Code | Exact check |
| Fits the occasion | LLM judge | Rubric score + reason |
| Matches my style | LLM judge | Taste profile + outfit → score + reason |
| Not too much | LLM judge | Rubric: max one statement piece, balanced proportions |
| Looks good on me | User | Online only: 👍 rate over weeks |

- **Offline evals:** fixed test set, run before/after every change to prompt, tools or model. Keep a change only if scores hold.
- **Online evals:** track 👍 rate and chip counts in real use.
- "Looks good on me" can't be judged from text tags; only real ratings measure it.

**Test set (~15 requests)**

```
- "Dinner date tonight, it's cold"              (normal outfit)
- "Gym"                                         (low formality)
- "Wedding guest, summer"                       (high formality, may have gaps)
- "How do I wear my green overshirt?"           (build around an item)
- "What should I buy under 60€?"                (shopping + price cap)
- [best item is in laundry] "casual Friday"     (availability)
- [no formal shoes] "job interview"             (missing piece → workaround)
- "Black jeans + brown boots + navy, works?"    (judge an outfit)
- "Make option 2 warmer"                        (follow-up edit)
- "I want to wear the red and green together"   (warn once, then do it)
- [nothing works at all] "black tie gala"       (explain + wishlist)
```

Scorecard per run, e.g. "occasion fit 4.2/5 · style match 3.8/5 · 0 repeats".

## Addendum: personal rules (added 2026-11-28)

The taste profile summarizes **patterns**, but some things don't fit that: hard dislikes, personal quirks, real constraints. The summarizer would smooth them away, so they get their own layer.

**Priority (highest wins):** hard rules → quirks → taste profile → playbook.

| Type | Example | Stored as | Enforced by |
|---|---|---|---|
| Hard rule | "Never loose top + slim bottom" | Explicit list, user's exact words + optional tag condition | **Code** (`evaluate_outfit` error, or removed from pool/methods); prompt for what code can't check |
| Quirk | "Always roll the sleeves" | Explicit list | Prompt |
| Item / pair rule | "These jeans only with the white sneakers" | Rule attached to item ids | Code + prompt |

**Design rules**
- Rules are **never summarized or rewritten** by the taste-profile job. It reads them, never edits them.
- If a rule maps to tags, code enforces it as an **error**, not a warning.
- Banned playbook methods are removed from the agent's method list.
- Rules live in the system prompt's context section, above the taste profile.

**Learning rules with permission**
- Code spots repeated rejections of the same pattern (e.g. 👎 / "not me" on loose top + slim bottom ×4).
- The app asks: "Never suggest it again?" → [Yes, never] = hard rule · [Just less often] = taste preference · [No].
- Nothing becomes a rule without the user's tap.

**Shoes: picked last, never a failure**
- (Replaces an earlier "bottleneck-first" idea: shoes are always the scarcest category, so it would always plan from shoes. Removed.)
- The agent builds the outfit, then picks the best of the available shoes.
- Shoe mismatches are a short note at most; never a reason to reject an outfit or say "nothing works".

**Lenient on what you own, strict on what you buy**
- Rules about single items ("never tight bottoms"): **shopping only**, excluded from `search_products`. The wardrobe is self-curated, so it already respects them.
- Rules about combinations ("never X with Y"): still apply to outfits, enforced by `evaluate_outfit`.
- Quirks: **shopping only**. The wardrobe is self-curated, so quirks are not a condition for outfit suggestions.

**This user's rules so far**

| Rule | Type | Tag condition | Wardrobe | Shopping |
|---|---|---|---|---|
| Never tight bottoms | Hard (shopping only) | bottom `fit` in [skinny, slim] | No condition: the wardrobe is self-curated | Excluded |
| Clean, no logos/text | Quirk (shopping only) | `branding` | No condition: the wardrobe is self-curated | none preferred · small only if clearly best · large/graphic excluded |

**New tags:** bottom `fit` = skinny / slim / straight / tapered / relaxed / wide · `branding` = none / small / large / graphic.

**Shopping insight (general):** code can count how many new valid outfits a candidate item would unlock.

**New tool / UI pieces**
- "My rules" page: view, add, edit, delete rules.
- `evaluate_outfit` reads hard rules + pair rules.

## Decisions log (2026-11-28)

**References pipeline: screenshots + vision model**
- User screenshots outfits from any app → vision model extracts the outfit → annotation pipeline (tags + description + embedding).
- Prompt the vision model to ignore UI clutter (usernames, captions, buttons) and describe only the outfit.
- Several people/outfits in one screenshot → save each as its own reference, or let the user pick.
- Near-duplicates caught by comparing embeddings.

**Cold start**
- Onboarding: user writes a one-line style description + adds some references.
- One call builds the first taste profile from: style line + references + wardrobe tags.
- Early ratings carry more weight while the profile is still a rough guess.
- The style line gets updated over time by picks, ratings and references.

**Data schema:** shaped by the design above; refined during development.

**Shopping sub-agent:** deferred. Search source undecided.

**Preferences are not hard-coded.** Nuances like "is tapered OK?" are left to the taste profile, learned from ratings.

## Tag storage: fixed + flexible + free (2026-11-28)

**Rule: split by who reads the field.**

| Reader | Form | Storage | Examples |
|---|---|---|---|
| Code (filters, `evaluate_outfit`) | **Fixed** enums / numbers | Postgres columns | category, subcategory, fit, formality, warmth, color name + hex, is_neutral, pattern, pattern_scale, texture, material, length, visual_weight, status |
| Depends on item type | **Flexible** per-category fields | One JSONB `attributes` column | tops: collar, closure, pockets · bottoms: rise, leg opening · shoes: sole, toe shape |
| LLM only | **Free** text | Text columns + embedding | `description`, `style_tags` (open list, suggested vocabulary) |

- **Fixed vocabulary is required for code**: "navy" vs "dark blue" vs "midnight" breaks filters and checks. Color *names* come from a fixed list; hex stays exact.
- **Enforce it with structured output**: Gemini response schema with enums, so the model must pick from the list.
- **Schema evolution**: new attributes go into the category's JSONB schema first (no migration). Promote to a real column once code needs to check it.
- The same split applies to references (fixed: formality, season, vibe list; free: annotation; embedding).

## Fit: cut vs. fit on me (2026-11-28)

A product photo shows the garment's **cut**, not how it **fits the user's body**. Split the tag:

| Tag | Filled by | Values |
|---|---|---|
| `cut` | Vision model, from the photo | boxy, tapered, wide leg, straight, cropped… |
| `fit_on_me` | **User, one tap at upload** (model pre-fills a guess) | tight / regular / relaxed / oversized |
| `length_on_me` (optional) | User | tops: cropped / at hip / long · trousers: short / right / stacking |

- `evaluate_outfit` and the silhouette methods use `fit_on_me`, not `cut`.
- Helpers: size label vs usual size improves the model's guess; a "fit looks off" rating chip flags combos that don't sit right; body profile in context helps the agent reason about cuts.
- **On-body photos: deferred.** Most accurate, but Gemini free tier may use uploads for training. If added later: crop faces, or only on a paid tier / local model.

## Build notes: steps 2, 3, 5, 6 (2026-11-28)

What got built, and the decisions made along the way. How to run it is in the README.

**Storage first, behind an interface.** Every page and tool talks to a `Store` interface. For now it is a local JSON file (`.data/`), so everything can be tested before the Neon account exists. Step 1 swaps the implementation, nothing else changes. Embeddings are compared in plain JS (cosine) for now: with a few hundred rows that takes microseconds. pgvector comes with Neon.

**Step 2, wardrobe.** Statuses: available, laundry, lent, repair, stored, retired. Only `available` items reach the agent. "Laundry done" is one button that puts everything back. The app never moves things to laundry by itself (decision from Q4): later the agent can only *suggest* it.

**Step 3, references.** One screenshot can hold several outfits (a carousel, two people): the vision model returns a list, and each outfit becomes its own reference with its own embedding. The prompt tells it to ignore app UI, never describe faces or bodies, and name no brands. Near-duplicates (cosine at least 0.95, the same post saved twice) are skipped. Item and reference embeddings use the same model and the same text style, so "find inspo for this jacket" is a plain similarity search (`similar_to_item`).

**Step 5, bare loop.** `src/lib/agent/bare-loop.ts` is the loop with nothing hidden: call the model, if it asked for tools run them and send the results back, repeat until it answers. Two tools: `get_wardrobe`, `get_weather`. Read it before `stylist/agent.ts`: it is the same loop.

**Step 6, stylist v1.**
- *Context code builds* (Q3 decisions): style line, body notes, today's date, season, weather, the wardrobe pool as compact one-line items, a category summary with gaps, the last 10 suggestions (for the loose repeat rule).
- *Wardrobe pool:* available and in season. If fewer than 12 items match the season, it falls back to everything available so a small wardrobe never starves the agent.
- *Tools:* `search_references` (hybrid: filters + similarity, returns a hint when empty) and `propose_outfit` (one call per outfit, saved, rendered as a card).
- *Generate, then verify:* `propose_outfit` rejects unknown ids, unavailable items, duplicates, two bottoms, two pairs of shoes, no top or bottom. The error goes back to the agent, which fixes the outfit and calls again. The UI shows "Fixing an outfit" instead of the broken one. The playbook checks (`evaluate_outfit`) are step 7.
- *Step limit:* 12 steps. On the last one tools are switched off and the agent is told to wrap up with what it has (partial results, Q6).
- *Follow-ups:* "swap the shoes" makes a new card with `replaces` pointing to the old one. The old card is dimmed instead of counted as a 4th option.
- *Variety:* comes from the recent-suggestions list in the context and from the prompt asking for a different method pair per option, not from temperature (Q5).

**Not tested yet:** every call to Gemini (tagging, reference extraction, embeddings, both agents) needs the API key. The rest is covered by `npm test` and was smoke-tested without a key: pages render, APIs validate input, the stylist route returns the missing-key error.

**Next:** step 1 (Neon store), step 4 (ratings good/bad/nuance on outfit cards), step 7 (evaluate_outfit with the playbook checks), then taste profile updates.

## Build notes: step 4, ratings and wears (2026-11-29)

**What the user does**
- Every outfit card has **Good / Bad / Nuance**. Tapping saves right away; tapping the active one clears it.
- Bad or Nuance opens the chips: too formal, too casual, too boring, too much, colors off, wrong for weather, fit looks off, not me, love one piece. A note field is optional for every rating.
- **Wearing this** logs the outfit for the browser's local date, then suggests the laundry: tops, bottoms and full-body pieces are preselected, shoes/coats/accessories are not. The user confirms or says "Not now" (laundry stays suggest-only). Undo removes the log.
- `/history` lists every suggestion by day (edited outfits show only their latest version), so ratings can happen the day after.
- Saying "love option 3" in the chat works too: the agent calls `record_feedback` and the card updates.

**Agent concepts in this step**
- **Feedback loop:** ratings → stored → put back into the context on the next request. That is the simplest form of learning: no training, just better context.
- **Code summarizes, the model reads:** chip counts ("too boring ×3") are computed in code (`chipCounts`), so the agent sees patterns without reading every rating.
- **A first write tool:** `record_feedback` is the agent's only write, scoped to feedback the user just gave. Everything else stays suggest-only.
- **Incomplete data on purpose:** the wear log says it is incomplete, so the agent never assumes "not logged = not worn". The 3-day repeat rule is loose.

**Data:** migration `002_ratings_and_wears.sql`: rating, rating_chips, rating_note, rated_at on `suggested_outfits`; new `wears` table (worn_on date, outfit_id, item_ids copied from the outfit).

**Context the agent now gets:** last 7 wears, last 12 rated outfits (rating, methods, pieces, chips, note) + chip counts, last 10 suggestions.

**Not done yet:** "wearing this with changes" (quick swap before logging), logging an outfit the stylist didn't suggest, taste profile summaries from ratings (step 8).

## Build notes: step 7, evaluate_outfit (2026-11-29)

**What it does:** the agent drafts an outfit, calls `evaluate_outfit`, fixes what comes back, then calls `propose_outfit`. All checks are plain code in `src/lib/stylist/evaluate.ts` (no model call, instant, free):

| Check | How | Severity |
|---|---|---|
| Items | ids exist, available, one bottom, one pair of shoes (`validate.ts`) | fix |
| Color | hex → hue; claimed method verified (tonal ≤35°, monochrome ≤20° + no light/dark clash, analogous ≤90°, complementary ≥140°, split, neutral + 1 accent); max 3 colors; accent on 2+ big pieces | warn (big-piece accent: note) |
| Formality | spread 2 = label it as high-low, 3+ = too wide; items outside the occasion range | warn |
| Pattern | >2 patterns; 2 need different scales, not both bold, a shared color. Small + quiet counts as solid | warn |
| Texture | all-smooth outfits (stronger message for tonal/monochrome) | warn |
| Silhouette | claimed method vs each item's `fit_on_me`; loose + loose with no structure | warn |
| Weather | warmth vs ~temperature, no coat under 10°C, shorts under 15°C, rain vs `rain_ok` | warn (shoes: note) |
| Repeat | same main pieces worn ≤3 days ago | fix |
| | single pieces worn ≤3 days ago, combo suggested recently, combo rated bad | warn |
| | combo rated good | note (a favorite, fine to bring back) |
| Shoes | missing, formality off, visual weight vs bulk | note only, never fails an outfit |

**Agent concepts in this step**
- **Generate → verify:** the model is good at taste and bad at counting degrees on a color wheel or remembering Tuesday. Code checks, the model fixes. Errors come back as reasons ("teal and camel are 150° apart"), so the model knows *how* to fix.
- **Severity levels** let code be strict where it should be (fix) and advisory where taste wins (warn: fix, or keep on purpose and explain).
- **Belt and braces:** `propose_outfit` re-runs the checks and rejects "fix" issues itself, so the hard rules hold even if the agent skips the check.
- **Tool context:** the weather and today's date reach the tools through `toolsContext` (set in `prepareCall`), not through the prompt. The model never sees it and can't get it wrong; no second weather fetch.
- **Stop rule in the prompt:** after two fix rounds, present the best version and say what's off, so the agent doesn't burn its step budget polishing.

**Not done yet:** hard rules / pair rules (needs the "My rules" page), `length_on_me`, rule-of-thirds checks, overused/forgotten item hints.

## Build notes: step 8, taste profile (2026-11-29)

**Split between code and AI**

| Job | Who | Where |
|---|---|---|
| Gather signals (ratings, chips, notes, wears, saved inspo, style line) | Code | `src/lib/taste/evidence.ts` |
| Count patterns: ratings per color method and silhouette, colors and style tags in good vs bad outfits, chips, most-worn items, inspo vibes | Code | `buildEvidence` |
| Mark what's new since the last update (what "current mood" follows) | Code | `since` |
| **Write core / current mood / avoid + a one-line summary of what changed** | **AI** | `src/lib/taste/update.ts` |
| Decide when: first profile after 3 signals, then every 10 | Code | `shouldUpdate` |
| Version every change, roll back, keep the user's words | Code | `taste_versions` table |

**How it runs**
- After a rating, a wear, a saved reference or a stylist message, the route calls `after(maybeUpdateTaste)`: the update runs once the response is sent, so the user never waits. It only calls the AI when the threshold is reached, and one update runs at a time.
- "Update now" on the profile page forces it (needs at least one new signal).
- The AI **updates** the current profile instead of rewriting it: core only moves on 3+ consistent signals, mood follows recent signals, avoid lists concrete rejections.
- The user's latest edit or restore is passed as "their own edits (true, keep them)". Restoring an old version copies it as the newest one; history is never rewritten.
- The stylist reads the current version in its context (Core / Current mood / Avoid).

**Agent concepts in this step**
- **Long-term memory = a summary the agent writes for its future self.** No training, no vector store: a short, versioned text that goes back into the prompt.
- **Background jobs:** memory updates don't belong in the request path. `after()` runs them after the response.
- **Code counts, AI writes:** the model gets the numbers ready-made, so it describes real patterns instead of inventing them.
- **Human override:** the user can edit or roll back what the AI wrote, and the AI keeps the user's words.

**Tested for real (one Gemini call, synthetic ratings, cleaned up after):** gemini-3.8-flash was overloaded (503, then timeouts), so the run used gemini-3.5-flash-lite: 1.9 s. The test caught two issues, both fixed: a rolled-back edit was still passed as "the user's words" (now: latest edit *or* restore), and the AI wrote "style tags" in the profile (now forbidden: talk about clothes, not the app). Also added: a 45 s limit on the update, and clear messages for Gemini 503/timeouts (unwrapping the SDK's RetryError).

**Not done yet:** learning hard rules with permission ("Never suggest it again?" after repeated rejections), the "My rules" page.

## Wardrobe first, inspo second (2026-11-29)

**Problem:** the agent searched inspo on every request, first, and got full reference outfits back. That pushes it to rebuild someone else's outfit from the user's clothes instead of making the best of the wardrobe.

**Changes**
1. **Prompt order:** PLAN → BUILD from the wardrobe → INSPO (vague/open requests or when the user mentions it: one idea for one option; skipped for specific requests) → VERIFY → PRESENT. Rule: never build an outfit to copy a reference; at most one inspo-shaped option per request.
2. **Taste profile carries the inspo:** step 8 already summarizes saved references, so routine requests don't need raw references.
3. **Ideas, not templates:** `search_references` returns 3 results by default (max 5), without the piece list, plus a `how_to_use` note in the tool output ("take one idea, don't recreate the outfit").
4. **Whole wardrobe (`src/lib/stylist/usage.ts`):** rarely used items (not worn in 30+ days, not in the last 20 suggestions, max 5) get a *small edge* only: "if one fits as well as the alternatives, pick it; never force one in". Not wearing something can mean it's less loved, but the user added it to wear it. Overused main pieces (3+ of the last 10 suggestions, with 2+ real alternatives) are flagged in the context and by `evaluate_outfit`.
5. **Measured:** `propose_outfit` takes `inspired_by` (reference id, stored in the `method` jsonb, no migration). Cards show "From your inspo". `/history` shows "Last 30: N from your inspo · M of K pieces used".

**Found while testing (real runs, gemini-3.5-flash-lite, 12-item test wardrobe + 3 references, cleaned up after)**
- Before: "office tomorrow" → no inspo, but 7 steps, mostly re-checking *labels*. After the "only if vague" wording, "surprise me" didn't use inspo either (too far the other way).
- Fixes: inspo is expected for vague requests; new methods **all neutrals** (color) and **straight and regular** (silhouette), because a neutral wardrobe with regular fits had no honest label; every mismatch says what the outfit really reads as ("It reads as all neutrals: relabel it"); `propose_outfit` swaps in the detected label if the agent didn't, so the card's method is always true.
- After: "office tomorrow" → 4-5 steps, no inspo, both outfits from the wardrobe. "Surprise me" → one inspo search, one option inspired (labeled), the other from the wardrobe.

## Evals built (2026-11-29)

**How it works:** `npm run eval` sets up a fixed fake world (25 pieces, 5 references, wears, ratings, a taste profile) in a temporary local store, runs the real agent on 13 cases (follow-ups are multi-turn), and scores each run three ways:
- **Code checks** (exact): count, inspo, exclusions, formality, outerwear, `missing` honesty, edits and warmth.
- **Process metrics**: steps, checked before shown, rejected proposals, warnings still on the final outfits.
- **AI judge** (1-5 with reasons): occasion, style, restraint, voice and a case-specific question.

Each run is saved with transcripts and compared with the last run of the same cases. Shopping isn't covered yet because it isn't built.

**What the first runs found (agent and judge both gemini-3.5-flash-lite):**

| Found | Fix |
|---|---|
| `replaces` was saved unchecked: the agent wrote "o_1", "o1", "..." or an invented uuid. In the app the edited card would stay visible. | `propose_outfit` rejects unknown ids and lists this session's outfits. Recent suggestions in the context now show their `outfit_id`. Result: 3/3 follow-ups correct. |
| Most re-checks only fixed labels ("Claimed tonal, but it reads as…"), and fixing the color label often broke the silhouette one. | A label mismatch on a clean outfit is now a **note** ("propose_outfit will label it that way"). It stays a warning only when the colors have no clean method. |
| The agent dropped the red sweater the user asked for, to clear a "you rated this bad" warning. | Prompt: pieces the user names are locked; change the other pieces. |
| It didn't admit gaps: suede boots for a bank interview, no word on a suit for a wedding, "keep them grounded" as the only red + green warning. | The shoes check compares with the occasion (a note pointing to `missing`). Prompt: say what would be better, once, and warn in plain words. |
| The judge marked down a gym outfit for being sporty, and a pairing the user asked for. | Rubric: taste applies to choices the stylist had; don't punish what the occasion or the user requires. |
| The scorer called a trouser swap "not warmer". | The warmth metric now counts the bottom too. The evals need checking as well. |

**Baseline → final (13 cases, 1 run each):** cases passed 12 → 12 (the remaining failure was the scorer bug, now fixed), case-specific judge 4.7 → 4.8 (the dip to 3.2 is what exposed the honesty problem), warnings left per outfit 0.50 → 0.26, rejected proposals 1 → 0, avg steps 4.2 → 4.0.

**Limits:** one run per case is noisy (`--repeat=3` shows the spread). The judge is the same model family as the agent and sometimes misreads (it once said a warning was missing when it was there). The world is a test wardrobe, not the user's.

## Finding the piece the user names (2026-11-29)

The agent matches "my green overshirt" by reading the wardrobe list in its context (type, colors, material, description). There's no separate search. Three gaps were closed:
1. **Owned but not wearable now.** Items in the laundry, lent, at repair, stored or off-season used to be invisible. Now they appear under "Owned but not on the list above" with where they are, so the agent says "it's in the wash" and offers the closest alternative instead of swapping silently. Off-season pieces can still be used if the user wants them. Retired items stay out.
2. **Several matches** ("my jeans" with two pairs): build one option around each and say which is which; ask only if that's not possible. That costs one request, while asking first costs two.
3. **Nickname** (optional, set on the item page): the user's own name for a piece ("wedding blazer"). It goes on the agent's item line and into the embedding. It's a column (`004_item_nickname.sql`), not an AI tag.

Eval cases added (not run yet: daily budget): named-in-laundry, named-off-season, nickname, ambiguous-piece.
