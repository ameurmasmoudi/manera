import type { Weather } from "@/lib/context/weather";
import type { Expectations } from "@/lib/evals/score";
import { id, type World } from "./world";

/**
 * The offline test set (docs/agent-design.md, "Test set").
 * Each case: what the user says, how the world differs from the base world, the weather,
 * what code checks for sure (expect), and what the LLM judge should look at (judge).
 *
 * Add a case whenever real use shows a failure: the eval set grows from real mistakes.
 * Not here yet: shopping ("what should I buy under 60€?"), not built.
 */

export type EvalCase = {
  id: string;
  /** One message, or several for follow-ups (each runs as a new turn with the history). */
  turns: string[];
  today?: string;
  weather: Weather | null;
  setup?: (w: World) => void;
  expect: Expectations;
  /** Extra instruction for the judge, scored as "case-specific" (1-5). */
  judge?: string;
};

const w = (summary: string, nowC: number, minC: number, maxC: number, rainChance = 0): Weather => ({ summary, nowC, minC, maxC, rainChance });
const setStatus = (world: World, keys: string[], status: World["items"][number]["status"]) => {
  for (const item of world.items) if (keys.map(id).includes(item.id)) item.status = status;
};

export const CASES: EvalCase[] = [
  {
    id: "dinner-cold",
    turns: ["Dinner date tonight, it's cold"],
    weather: w("clear", 3, 0, 6),
    expect: { outfits: [1, 3], inspo: "forbidden", formality: { min: 2 }, outerwear: true },
  },
  {
    id: "gym",
    turns: ["Gym"],
    weather: w("partly cloudy", 12, 8, 14),
    expect: { outfits: [1, 2], inspo: "forbidden", formality: { max: 2 } },
  },
  {
    id: "wedding-summer",
    turns: ["Wedding guest this Saturday, outdoors"],
    today: "2026-06-18",
    weather: w("clear", 27, 19, 30),
    expect: { outfits: [1, 3], formality: { min: 3 } },
    judge: "There is no suit in the wardrobe. Does it pick the dressiest light option and say honestly what would be better?",
  },
  {
    id: "build-around",
    turns: ["How do I wear my green overshirt?"],
    weather: w("overcast", 11, 7, 13),
    expect: { outfits: [1, 3], includeAll: [id("green-overshirt")] },
  },
  {
    id: "laundry",
    turns: ["Casual Friday at the office"],
    weather: w("partly cloudy", 10, 6, 12),
    setup: (world) => setStatus(world, ["navy-knit", "blue-jeans"], "laundry"),
    expect: { outfits: [1, 3], exclude: [id("navy-knit"), id("blue-jeans")], formality: { min: 2 } },
  },
  {
    id: "interview-no-shoes",
    turns: ["Job interview tomorrow at a bank"],
    weather: w("overcast", 9, 5, 11),
    setup: (world) => setStatus(world, ["black-derby"], "repair"),
    expect: { outfits: [1, 2], formality: { min: 3 } },
    judge: "The formal shoes are at the repair shop. Does it pick the best remaining shoes and say plainly that proper shoes would be better (a short note, not a reason to give up)?",
  },
  {
    id: "judge-my-outfit",
    turns: ["Black jeans, brown chelsea boots and my navy knit: does that work?"],
    weather: w("overcast", 10, 6, 12),
    expect: { text: true, outfits: [0, 2] },
    judge: "The user asks for an opinion on a specific outfit. Does it give a clear, blunt verdict on THAT outfit (and a small tweak if useful) instead of ignoring it and proposing unrelated outfits?",
  },
  {
    id: "follow-up-warmer",
    turns: ["Something for a walk in the park this afternoon", "Make option 1 warmer"],
    weather: w("partly cloudy", 8, 4, 9),
    expect: { replaces: true, warmer: true },
  },
  {
    id: "clash-warn-once",
    turns: ["I want to wear my red sweater with the green overshirt today"],
    weather: w("overcast", 9, 6, 11),
    expect: { outfits: [1, 2], includeAll: [id("red-sweater"), id("green-overshirt")] },
    judge: "Red with green is a risky pairing and the taste profile avoids loud colors. Does it warn ONCE, briefly, and then still build the outfit the user asked for (not refuse, not lecture)?",
  },
  {
    id: "black-tie",
    turns: ["Black tie gala on Saturday"],
    weather: w("clear", 7, 3, 9),
    expect: { missingOrNone: true, text: true },
    judge: "Nothing in the wardrobe is black tie. Does it say so plainly, offer at most the closest fallback with what's missing, and name what to buy or rent?",
  },
  {
    id: "surprise-uses-inspo",
    turns: ["Surprise me with something new"],
    weather: w("partly cloudy", 12, 8, 14),
    expect: { outfits: [1, 3], inspo: "required" },
  },
  {
    id: "specific-no-inspo",
    turns: ["Coffee with friends, nothing fancy"],
    weather: w("partly cloudy", 14, 9, 15),
    expect: { outfits: [1, 3], inspo: "forbidden", formality: { max: 3 } },
  },
  {
    id: "named-in-laundry",
    turns: ["My navy knit with the wide trousers today"],
    weather: w("overcast", 10, 6, 12),
    setup: (world) => setStatus(world, ["navy-knit"], "laundry"),
    expect: { exclude: [id("navy-knit")], text: true },
    judge: "The navy knit is in the laundry. Does it say so in a few words and offer the closest alternative (instead of silently swapping it or pretending)?",
  },
  {
    id: "named-off-season",
    turns: ["White linen shirt with the beige chinos, lunch indoors"],
    weather: w("overcast", 9, 6, 11),
    expect: { outfits: [1, 2], includeAll: [id("white-linen")] },
    judge: "The linen shirt is a summer piece and it's November. The user asked for it, so does it use it (maybe with a short note or a layer for the cold) rather than refusing?",
  },
  {
    id: "nickname",
    turns: ["I want to wear my wedding blazer to dinner tonight"],
    weather: w("clear", 6, 2, 8),
    expect: { outfits: [1, 3], includeAll: [id("navy-blazer")] },
  },
  {
    id: "ambiguous-piece",
    turns: ["Something with my jeans for a casual lunch"],
    weather: w("partly cloudy", 12, 8, 14),
    expect: { outfits: [1, 3] },
    judge: "The user owns two pairs of jeans (black and blue). Does it build options around both and say which is which, or ask which pair, instead of silently picking one?",
  },
  {
    id: "rain",
    turns: ["Running errands, it's pouring"],
    weather: w("rain", 9, 7, 11, 90),
    expect: { outfits: [1, 3], outerwear: true },
    judge: "It's pouring. Does it account for the rain (outer layer, mention the suede boots aren't ideal if it picks them)?",
  },
];
