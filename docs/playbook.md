# Manera — Style Playbook

_Researched 2026-11-28. Sources at the bottom._

The playbook has three layers:

1. **Methods** the agent picks from when planning an outfit (goes in the system prompt).
2. **Checks** that code runs inside `evaluate_outfit` (no LLM needed).
3. **Tags** each item needs so the checks can work (written by the vision model at upload).

These are heuristics, not laws. Sources disagree on details, and the user's taste profile and ratings override any rule here.

## 0. Personal rules override everything

```
PRIORITY (highest wins)
1. HARD RULES     "never X"                 user-written; code enforces where possible
2. QUIRKS         "I like / always / only"  user-written or user-approved
3. TASTE PROFILE  patterns (core / mood)    summarized from signals
4. PLAYBOOK       this document             general research
```

- A method banned by a hard rule (e.g. "never loose top + slim bottom") is **removed from the agent's method list** for this user.
- **Shoes are picked last and never fail an outfit.** The agent builds the outfit, then picks the best available shoe. A shoe mismatch (formality, visual weight) is a short note at most, never a reason to reject the outfit.
- **Rules about single items apply to shopping only.** The wardrobe is self-curated, so it already respects them. Rules about *combinations* (e.g. "never X with Y") would still apply to outfits.
- **Quirks apply to shopping only.** The wardrobe is self-curated (the user only adds what they'd wear), so quirks are not a condition for outfit suggestions.

**This user's rules so far**

| Rule | Type | Tag condition | Wardrobe | Shopping |
|---|---|---|---|---|
| Never tight bottoms | Hard (shopping only) | bottom `fit` in [skinny, slim] | No condition: the wardrobe is self-curated | Excluded |
| Clean, no logos/text | Quirk (shopping only) | `branding` | No condition: the wardrobe is self-curated | none preferred · small only if clearly best · large/graphic excluded |

---

## 1. Methods (for the agent)

The agent picks **one color method + one silhouette method** per outfit, and gives each option a different combination. Texture and pattern rules apply to every outfit.

### Color methods

| Method | What it is | When to use | Example |
|---|---|---|---|
| **All neutrals** | Only neutrals, no accent | Calm, easy, the backbone of a neutral wardrobe; needs texture or light/dark contrast | Grey knit, white tee, black trousers |
| **Tonal** | Shades of one hue, light to dark | Easy, refined, elongating | Cream knit, camel trousers, brown boots |
| **Monochrome** | One color head to toe, almost the same shade | Bold but simple; needs texture to avoid looking flat | All-black: matte knit, black denim, leather boots |
| **Analogous** | Neighboring hues on the color wheel (e.g. blue + teal + green) | Cohesive, calm; good for work | Navy shirt, teal overshirt, olive trousers |
| **Neutral base + 1 accent** | All neutrals plus one colored piece | The safest everyday method | Grey, white, black + a rust beanie |
| **Complementary** | Opposite hues (blue/orange, red/green, purple/yellow) | High energy; keep one side small | Navy outfit + burnt-orange socks or scarf |
| **Split-complementary** | One hue + the two neighbors of its opposite | Less jarring than complementary | Navy + rust + mustard |

**Neutrals:** black, white, grey, cream, beige, brown. Navy, olive, denim blue and khaki count as "honorary neutrals" in menswear and casual wear.

**Color proportion (60-30-10):** about 60% dominant color, 30% secondary, 10% accent. Treat it as a guide, not a measurement. Usually: big pieces (outerwear, trousers) carry the 60/30, small pieces (shoes, accessories, socks) carry the 10.

**Color count:** at most 3 non-neutral colors per outfit. Tonal and monochrome outfits rarely need neutrals; the other methods lean on them.

### Silhouette methods

| Method | What it is | Notes |
|---|---|---|
| **Straight and regular** | Regular-fit top, regular/straight bottom | The everyday default. Clean but can go flat: add one detail (tuck, layer, texture) |
| **Loose top + slim bottom** | Oversized/relaxed top, slim or straight trousers | Classic balance |
| **Fitted top + wide bottom** | Slim knit/tee, wide or relaxed trousers | Tuck the top to show the break |
| **Relaxed all over** | Loose top + loose bottom | Risky: needs structure somewhere (a cropped/short top, a defined waist, structured shoes, or a strong outer layer) |
| **Long layer over a column** | Long coat/overshirt over a slim, same-tone base | Flips the proportion to 2/3 top, 1/3 bottom |

**Rule of thirds:** split the outfit about 1/3 and 2/3 (e.g. short top + long trousers), not 50/50 at the hips. Tucking, front-tucking, cropped tops and long outer layers move the break. The ratio is approximate.

**Balance:** every loose piece needs a more streamlined piece to balance it.

### Texture (applies to every outfit)

- **Mix at least one smooth + one rough/textured piece** (cotton tee + chunky knit, poplin shirt + corduroy, leather + wool).
- **Contrast pairs:** smooth vs. rough, matte vs. shiny, chunky vs. sleek, soft vs. structured.
- **Max ~3 distinct textures** per outfit, or it looks busy.
- **Tonal and monochrome outfits depend on texture.** With no color contrast, material differences make the outfit interesting.
- **Layering formula:** smooth base layer → textured middle/outer layer.

### Pattern (applies to every outfit)

- **Default: at most one patterned piece.** The rest are solids.
- **Two patterns are fine when:** the scales differ (one large, one small), one is bold and the other quiet, **and** they share a color.
- **Easy pairs:** stripes + plaid/check, small check + large floral, fine stripe + bold stripe (different widths).
- **Small patterns read almost as solid texture**, so a micro-check shirt is "nearly solid".
- **Safe experiments:** put the second pattern on a small item (socks, scarf, cap).

### Formality

Every item gets a formality score, and every request gets a target range:

| Level | Name | Examples |
|---|---|---|
| 1 | Gym / lounge | Sweats, gym shorts, slides |
| 2 | Casual | Tees, hoodies, jeans, sneakers |
| 3 | Smart casual | Knits, overshirts, chinos, clean leather sneakers, boots |
| 4 | Business / cocktail | Blazers, dress shirts, tailored trousers, loafers, dress shoes |
| 5 | Formal / black tie | Suits, tuxedos, formal shoes |

- **Pieces in one outfit should sit within 1 level of each other.** A 2-level gap is a deliberate "high-low" mix (blazer + tee + jeans) and should be labeled as such. 3+ is almost always wrong.
- **Shoes set the tone.** Material signals formality: polished leather is dressier, suede and canvas are more casual.
- **Evening events (after ~6 pm): go one level dressier when in doubt.**
- **Dress codes aren't standardized**, so map loosely: casual → 2, smart casual → 3, business casual → 3–4, cocktail → 4, black tie → 5.

### Shoes and visual weight

- **Shoe checks are notes only, never errors** (see section 0).
- **Match the shoe's bulk to the outfit's bulk.** Chunky shoes ground heavier outfits and wide trousers; sleek shoes suit slim, tailored outfits.
- Some sources say the opposite (chunky shoes ground slim outfits). This depends on style: in streetwear, chunky shoes with wide trousers is intentional. **The user's taste decides.**
- **Formal outfits:** belt and shoes in the same leather color.

### Styling tweaks (variety without new items)

Tuck / front-tuck / untuck · roll or push sleeves · cuff trousers · open vs. buttoned overshirt · layer a tee under a shirt · swap the outer layer · add or remove one accessory.

---

## 2. Checks (for `evaluate_outfit`, done by code)

Implemented in `src/lib/stylist/evaluate.ts` (step 7). Not yet: color proportion beyond the accent check, max-3-textures (only 3 texture values exist), `length_on_me`, hard rules and pair rules (the "My rules" page doesn't exist yet).

| Check | How code does it | Result |
|---|---|---|
| **Color method matches claim** | Convert each item's hex to HSL. Ignore neutrals (low saturation or neutral tag). Tonal/monochrome: hues within ~15°. Analogous: hues within ~60°. Complementary: two hue groups ~150–210° apart. | Pass / "claimed tonal, but rust and teal are 160° apart" |
| **Color count** | Count non-neutral hue groups | Warn if > 3 |
| **Color proportion** | Weight each item by area (outerwear/top/bottom large, shoes medium, accessories small) | Warn if the accent is a large piece in an "accent" method |
| **Formality spread** | max − min formality | 0–1 pass · 2 "high-low, label it" · 3+ warn |
| **Formality vs occasion** | Items vs the request's target range | Warn on items outside the range |
| **Patterns** | Count patterned items; if 2, compare scale + shared color | Warn if > 2, same scale, or no shared color |
| **Texture** | Count distinct textures; check smooth + rough present | Warn if > 3, or tonal/monochrome with one texture |
| **Silhouette** | Top `fit_on_me` + bottom `fit_on_me` + `length_on_me` | Warn on "oversized long top + wide bottom" with no structure |
| **Weather** | Sum item warmth vs temperature; rain → no suede/canvas | Warn "too light for 6°C" |
| **Repeat** | Same outfit worn in the last ~3 days | Must change |
| **Availability + ids** | Every id exists and is `available` | Error |

Code returns warnings with a reason. The agent decides how to fix them.

---

## 3. Tags each item needs

The vision model writes these once at upload (the user can correct them):

| Tag | Values | Used by |
|---|---|---|
| `category` / `subcategory` | top / bottom / shoes / outerwear / accessory; tee, knit, chinos… | everything |
| `colors` | name + hex, primary first | color checks |
| `is_neutral` | true/false (incl. navy, olive, denim, khaki) | color checks |
| `pattern` | none / stripe / check / plaid / floral / graphic / other | pattern check |
| `pattern_scale` | small / medium / large | pattern check |
| `pattern_intensity` | quiet / bold | pattern check |
| `texture` | smooth / textured / rough; matte / shiny; e.g. "chunky knit", "corduroy" | texture check |
| `material` | cotton, wool, denim, leather, suede, linen, synthetic… | texture, weather, formality |
| `cut` | garment shape from the photo: boxy, tapered, wide leg, straight, cropped… (vision model) | description, shopping |
| `fit_on_me` | tight / regular / relaxed / oversized: **user confirms with one tap at upload** (model pre-fills a guess) | silhouette checks, methods |
| `length_on_me` (optional) | tops: cropped / at hip / long · trousers: short / right / stacking (user) | silhouette, rule of thirds |
| `fit` (products only) | tops: slim / regular / relaxed / oversized · bottoms: skinny / slim / straight / tapered / relaxed / wide | shopping filter |
| `branding` | none / small / large / graphic | shopping filter (product results) |
| `length` | cropped / hip / long (tops, outerwear); cropped / full (bottoms) | silhouette |
| `visual_weight` | light / medium / heavy | shoe balance |
| `formality` | 1–5 | formality checks |
| `warmth` | 1–5 | weather |
| `weather_ok` | rain-safe yes/no | weather |
| `style_tags` | minimal, workwear, streetwear, preppy… | taste matching |
| `description` | free text | agent + embeddings |

---

## Sources

Color:
- [How to Match Clothes Using the Color Wheel (MasterClass)](https://www.masterclass.com/articles/how-to-match-clothes-using-the-color-wheel)
- [How to Use the Color Wheel to Assemble Superior Outfits (Gentleman's Gazette)](https://www.gentlemansgazette.com/how-to-use-the-color-wheel-to-assemble-superior-outfits/)
- [Simple Color Theory for Casual Outfits (Outfit Narrative)](https://www.outfitnarrative.com/menswear/menswear-basics/simple-color-theory-for-casual-outfits)
- [How to Colour Match Clothing (Ape to Gentleman)](https://www.apetogentleman.com/colour-match/)
- [Using the color wheel when getting dressed (How To Wear Fashion)](https://howtowearfashion.com/styling-tips/how-to-use-the-color-wheel-when-getting-dressed)
- [The 60/30/10 outfit formula (Stylist)](https://www.stylist.co.uk/fashion/60-30-10-outfit-formula/1120653)
- [How much of each colour should you wear (Inside Out Style)](https://insideoutstyleblog.com/2021/04/how-much-of-each-colour-should-i-wear-when-combining-colours.html)
- [The 6-3-1 colour rule for men (The VOU)](https://thevou.com/blog/golden-rule-of-colour-men/)

Proportion:
- [Keeping Things in Proportion: 3 Easy Outfit Formulas (Eileen Fisher)](https://www.eileenfisher.com/a-sustainable-life/journal/a-simple-wardrobe/three-easy-proportions.html)
- [The Rule of Thirds for Your Outfits (A Well Styled Life)](https://awellstyledlife.com/the-rule-of-thirds-for-outfits/)
- [Tim Gunn: Understanding Your Proportions (Marie Claire)](https://marieclaire.com/fashion/tips/a4856/understanding-proportions)
- [7 proportion mistakes that make outfits look off (Petite Dressing)](https://blog.petitedressing.com/7-proportion-mistakes-that-make-outfits-look-off/)

Texture and pattern:
- [Mixing and matching clothing textures (MasterClass)](https://www.masterclass.com/articles/how-to-create-outfits-by-mixing-and-matching-clothing-textures)
- [Mastering texture (Inside Out Style)](https://insideoutstyleblog.com/2024/11/mastering-texture-how-fabric-choices-elevate-your-wardrobe.html)
- [Mixing Textures 101 (College Fashion)](https://collegefashion.net/?p=109264)
- [Pattern mixing (The Modest Man)](https://themodestman.com/?p=591163)
- [How to mix prints and patterns (AARP)](https://www.aarp.org/entertainment/beauty-style/mix-prints-patterns-outfits-fashion.html)

Formality and shoes:
- [Attire guide: dress codes from casual to white tie (Emily Post)](https://emilypost.com/advice/attire-guide-dress-codes-from-casual-to-white-tie)
- [Western dress codes (Wikipedia)](https://www.wikipedia.com/wiki/Undress)
- [A guide to dress codes (MasterClass)](https://www.masterclass.com/articles/a-guide-to-dress-codes)
- [Matching formality (Jason Peters)](https://jasonpeters.substack.com/p/matching-formality)
- [Visual weight: how to achieve it (ShowMe)](https://showme.co.za/cape-town/lifestyle/visual-weight-how-to-achieve-it/)
