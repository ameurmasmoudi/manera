# Design: bouton, Manera's mascot

bouton is a four-hole clothing button that came alive: your fit-check friend.
Its style takes after Mira, the mascot of the Cinefy app: one simple object, a few
flat colours, and character shown through movement rather than drawn detail.

| File | What it is |
|---|---|
| [mascot/bouton-motion.html](mascot/bouton-motion.html) | Motion sheet: every state animated, plus the linked live sequence. Open it in Chrome. |
| [icon/build.py](icon/build.py) | Generates the app-icon proposals: `python3 -I design/icon/build.py` |
| [icon/icon-sheet.html](icon/icon-sheet.html) | All icon proposals side by side, shown in the iOS squircle and Android circle shapes at 240 down to 24 px |
| `icon/bouton-*.svg` | Each icon proposal as a 1024 px SVG |
| `icon/export/` | The chosen icon, **peek**: 1024 px master, Play Store 512 px, and the Android adaptive layers (foreground, background, monochrome) for the Expo app |

The chosen icon is **peek**: bouton rising from the bottom edge, looking up, with a spark. `build.py` also writes the web icons that Next.js serves automatically: `src/app/favicon.ico` (16/32/48 px), `src/app/icon.svg` and `src/app/apple-icon.png` (180 px).

The same drafts are in Superdesign, in the project "Manera Mascot — Bouton".

## How bouton is drawn

- **Body:** a cream button (`#f5ecdc`) with a raised rim (`#e8dcc8`) and a soft shadow. Inside a 100-unit rig, the radius is 100.
- **Face:** the top two holes are the eyes (ink `#141615`). The bottom two holes stay as plain holes.
- **Smile and tail:** a butter-yellow thread (`#f2c14e`) stitches a short smile. Its loose end is the tail, which does most of the expressing.
- **Never:** arms, legs, cheeks, eyebrows, teeth, big eyes. Only one bouton on screen at a time.
- **Ground:** deep green (`#1f4a38` / `#2f6b52`).

## Motion

bouton is always hovering: 14 px up and down every 3.6 s, and its ground shadow shrinks as it rises.
States never cut from one to the next: the body springs to its new tilt (0.7 s, with an overshoot), the thread morphs into its next shape, and the eyes glide.

| State | When it shows | Motion |
|---|---|---|
| idle | Default: home, or chat waiting | Hovers, blinks every 4.6 s, thread sways |
| hey | App opens, first message of the day | Tilts in, thread waves fast |
| thinking | The stylist is building an outfit | Eyes look up-left, thread curls into a "?", dots pulse. Loops |
| here's your fit | The real outfit card appears (drawn by the app, not part of bouton) | Steps aside to make room, looks at the card, thread does a "ta-da" curl, a spark pops |
| fit approved | You tap "Wearing this" or rate the outfit | Squashes, hops, happy eyes, thread flicks into a check mark. Plays once |
| laundry day | Empty wardrobe, or an item in the wash | Sinks low and slow, eyes closed, bubbles |

Linked sequence: idle → hey → idle → thinking → here's your fit → fit approved → idle.

The thread morphs with the CSS `d` property, which works in Chrome, Android WebView and Firefox but not Safari (there the thread jumps between shapes instead).
In the Android app, use `react-native-svg` with Reanimated and the same paths.
Everything respects the phone's reduce-motion setting.
