"""Builds the bouton app-icon proposals.

Writes one standalone 1024x1024 SVG per proposal into this folder, plus
icon-sheet.html (all proposals side by side, masked like a phone would).
Run: python3 -I design/icon/build.py
"""
from pathlib import Path

OUT = Path(__file__).parent

CREAM, RIM, RING, HOLE, HOLE_EDGE = "#f5ecdc", "#e8dcc8", "#d9cbb4", "#cfc3ad", "#b9ad97"
INK, BUTTER, GREEN, DEEP, SHADOW = "#141615", "#f2c14e", "#2f6b52", "#1f4a38", "#183d2e"

SPARK = "M0 -1 L0.22 -0.22 L1 0 L0.22 0.22 L0 1 L-0.22 0.22 L-1 0 L-0.22 -0.22Z"


def spark(x, y, size, fill=BUTTER):
    return f'<path d="{SPARK}" transform="translate({x} {y}) scale({size})" fill="{fill}"/>'


def head(x, y, scale, rot=0, eyes="open", look=(0, 0), tail=None, thread=BUTTER,
         body=(RIM, CREAM, RING), eye_fill=INK, holes=(HOLE, HOLE_EDGE), shadow=SHADOW):
    """bouton's head, in the same 100-unit rig as the motion sheet."""
    rim, face, ring = body
    hole, hole_edge = holes
    lx, ly = look
    if eyes == "open":
        e = (f'<g transform="translate({lx} {ly})">'
             f'<circle cx="-26" cy="-22" r="15" fill="{eye_fill}"/><circle cx="26" cy="-22" r="15" fill="{eye_fill}"/>'
             f'<circle cx="-31" cy="-27" r="3.5" fill="{face}" opacity=".4"/><circle cx="21" cy="-27" r="3.5" fill="{face}" opacity=".4"/></g>')
    elif eyes == "wink":
        e = (f'<g transform="translate({lx} {ly})"><circle cx="-26" cy="-22" r="15" fill="{eye_fill}"/>'
             f'<circle cx="-31" cy="-27" r="3.5" fill="{face}" opacity=".4"/>'
             f'<path d="M12 -20 Q26 -36 40 -20" fill="none" stroke="{eye_fill}" stroke-width="8" stroke-linecap="round"/></g>')
    else:  # happy
        e = (f'<g fill="none" stroke="{eye_fill}" stroke-width="8" stroke-linecap="round">'
             f'<path d="M-40 -18 Q-26 -36 -12 -18"/><path d="M12 -18 Q26 -36 40 -18"/></g>')
    t = (f'<path d="{tail}" fill="none" stroke="{thread}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'
         if tail else "")
    return f'''<g transform="translate({x} {y}) rotate({rot}) scale({scale})">
  <circle cx="7" cy="10" r="100" fill="{shadow}" opacity=".45"/>
  <circle r="100" fill="{rim}"/><circle r="89" fill="{face}"/>
  <circle r="89" fill="none" stroke="{ring}" stroke-width="6"/>
  <g fill="{hole}" stroke="{hole_edge}" stroke-width="3"><circle cx="-26" cy="30" r="11"/><circle cx="26" cy="30" r="11"/></g>
  {e}
  <path d="M-18 6 Q0 18 18 6" fill="none" stroke="{thread}" stroke-width="10" stroke-linecap="round"/>
  {t}
</g>'''


def svg(bg, inner):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
            f'<rect width="1024" height="1024" fill="{bg}"/>{inner}</svg>')


# The chosen icon (2026-12-02). Kept separate so the exports below reuse it.
PEEK = (head(512, 800, 4.3, eyes="open", look=(0, -7),
             tail="M18 6 C40 6 56 -10 62 -32 C68 -56 60 -76 70 -90")
        + spark(770, 300, 52))

ICONS = [
    {
        "id": "classic",
        "name": "classic",
        "note": "bouton's face, big and centered, thread curling off the smile. Safest: reads at every size.",
        "svg": svg(GREEN, head(512, 500, 3.2, rot=-8,
                               tail="M18 6 C44 8 70 20 84 44 C96 66 90 88 74 90 C62 92 60 78 70 74")),
    },
    {
        "id": "peek",
        "name": "peek",
        "note": "bouton rises from the bottom edge, eyes looking up at you. The most character.",
        "svg": svg(DEEP, PEEK),
    },
    {
        "id": "tada",
        "name": "ta-da",
        "note": "The 'here's your fit' pose: bouton presents with a thread swoop ending in a spark. Motion in a still.",
        "svg": svg(GREEN, f'<path d="M418 640 C520 668 640 620 684 520 C716 446 700 380 726 336" fill="none" stroke="{BUTTER}" stroke-width="24" stroke-linecap="round"/>'
                   + head(392, 610, 2.35, rot=8, look=(8, -4))
                   + spark(744, 300, 62)),
    },
    {
        "id": "wink",
        "name": "wink",
        "note": "Butter-yellow tile, a wink and a check-mark thread: fit approved. Loud on a home screen.",
        "svg": svg(BUTTER, head(512, 512, 3.1, rot=-10, eyes="wink", thread=DEEP, shadow="#b98f2a",
                                tail="M18 6 C26 14 34 22 42 30 C46 34 50 34 54 30 C66 14 76 -6 86 -26")),
    },
    {
        "id": "inverse",
        "name": "inverse",
        "note": "Cream tile, green bouton, cream eyes. Quiet and premium, still clearly him.",
        "svg": svg(CREAM, head(512, 512, 3.1, rot=-8, body=(DEEP, GREEN, "#28604a"), eye_fill=CREAM,
                               holes=("#24543f", "#1a4232"), shadow="#cdbfa6",
                               tail="M18 6 C44 8 70 20 84 44 C96 66 90 88 74 90 C62 92 60 78 70 74")),
    },
]

for icon in ICONS:
    (OUT / f"bouton-{icon['id']}.svg").write_text(icon["svg"])


def tile(icon):
    s = icon["svg"].replace('width="1024" height="1024"', 'width="100%" height="100%"')
    return f'''
  <div class="flex flex-col" style="width:270px;">
    <div style="width:240px;height:240px;border-radius:22.4%;overflow:hidden;box-shadow:0 14px 30px rgba(0,0,0,.25);">{s}</div>
    <div class="flex items-end mt-6" style="gap:18px;">
      <div style="width:96px;height:96px;border-radius:50%;overflow:hidden;">{s}</div>
      <div style="width:60px;height:60px;border-radius:22.4%;overflow:hidden;">{s}</div>
      <div style="width:40px;height:40px;border-radius:50%;overflow:hidden;">{s}</div>
      <div style="width:24px;height:24px;border-radius:6px;overflow:hidden;">{s}</div>
    </div>
    <div class="grotesk text-[22px] mt-6" style="color:{CREAM};">{icon["name"]}</div>
    <div class="sans text-[14px] mt-1" style="color:#a9c7b8;line-height:1.45;">{icon["note"]}</div>
  </div>'''


sheet = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=1600">
<title>bouton — app icon proposals</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://api.fontshare.com/v2/css?f[]=satoshi@500,700&amp;f[]=jet-brains-mono@400,500&amp;f[]=cabinet-grotesk@800&amp;display=swap" rel="stylesheet">
<style>
  body {{ margin: 0; }}
  .mono {{ font-family: 'JetBrains Mono', ui-monospace, monospace; }}
  .sans {{ font-family: 'Satoshi', system-ui, sans-serif; }}
  .grotesk {{ font-family: 'Cabinet Grotesk', system-ui, sans-serif; }}
</style>
</head>
<body>
<div style="width:1600px;height:1000px;background:#163829;position:relative;overflow:hidden;">
  <div class="absolute" style="left:56px;top:44px;">
    <div class="grotesk text-[32px] tracking-tight lowercase" style="color:{CREAM};line-height:1;">bouton · app icon</div>
    <div class="mono text-[11px] tracking-[0.12em] mt-2" style="color:#7fa893;">five proposals · squircle (iOS) and circle (Android) masks · 240 / 96 / 60 / 40 / 24 px</div>
  </div>
  <div class="absolute flex" style="left:56px;top:220px;gap:40px;">{"".join(tile(i) for i in ICONS)}
  </div>
  <div class="absolute mono text-[11px]" style="left:56px;bottom:44px;color:#7fa893;">
    the face always sits inside the central 66%, so no Android mask cuts it; peek bleeds off the bottom on purpose
  </div>
</div>
</body>
</html>
'''
(OUT / "icon-sheet.html").write_text(sheet)
print("wrote", len(ICONS), "icons + icon-sheet.html")


# ---------- exports of the chosen icon (peek) ----------
import subprocess

ROOT = OUT.parent.parent
APP = ROOT / "src" / "app"
EXPORT = OUT / "export"
(EXPORT / "android").mkdir(parents=True, exist_ok=True)


def png(svg_text, path, size):
    """Renders an SVG string to a PNG with ImageMagick (librsvg)."""
    subprocess.run(["magick", "-background", "none", "-density", "384", "svg:-", "-resize", f"{size}x{size}", str(path)],
                   input=svg_text.encode(), check=True)


def wrap(inner, bg=None, clip_rx=None):
    clip = (f'<clipPath id="c"><rect width="1024" height="1024" rx="{clip_rx}"/></clipPath>' if clip_rx else "")
    body = (f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else "") + inner
    group = f'<g clip-path="url(#c)">{body}</g>' if clip_rx else body
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{clip}{group}</svg>'


square = wrap(PEEK, DEEP)                  # the OS applies its own mask
rounded = wrap(PEEK, DEEP, clip_rx=224)    # browsers show the file as is

# Web (Next.js file conventions in src/app).
(APP / "icon.svg").write_text(rounded)
png(square, APP / "apple-icon.png", 180)   # iOS wants a full square, no transparency
for size in (16, 32, 48):
    png(rounded, EXPORT / f"favicon-{size}.png", size)
subprocess.run(["magick", *[str(EXPORT / f"favicon-{n}.png") for n in (16, 32, 48)], str(APP / "favicon.ico")], check=True)
for size in (16, 32, 48):
    (EXPORT / f"favicon-{size}.png").unlink()

# Store / general.
png(square, EXPORT / "icon-1024.png", 1024)
png(square, EXPORT / "android" / "play-store-512.png", 512)

# Android adaptive icon (for the Expo app): 108dp canvas, only the middle 72dp (2/3) is
# ever visible, so the composition is scaled to 2/3 around the center.
adaptive = f'<g transform="translate(512 512) scale(0.6667) translate(-512 -512)">{PEEK}</g>'
png(wrap(adaptive), EXPORT / "android" / "adaptive-foreground.png", 1024)
png(wrap("", DEEP), EXPORT / "android" / "adaptive-background.png", 1024)

# Android 13+ themed icon: one flat colour, the OS tints it. Head as a solid shape with eyes cut out.
mono = f"""<defs><mask id="m"><rect width="1024" height="1024" fill="#fff"/>
  <g transform="translate(512 800) scale(4.3) translate(0 -7)"><circle cx="-26" cy="-22" r="15"/><circle cx="26" cy="-22" r="15"/></g>
  <g transform="translate(512 800) scale(4.3)"><path d="M-18 6 Q0 18 18 6" fill="none" stroke="#000" stroke-width="10" stroke-linecap="round"/></g>
</mask></defs>
<g mask="url(#m)"><circle cx="512" cy="800" r="430" fill="#fff"/></g>
<g transform="translate(512 800) scale(4.3)"><path d="M18 6 C40 6 56 -10 62 -32 C68 -56 60 -76 70 -90" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/></g>
{spark(770, 300, 52, "#fff")}"""
png(wrap(f'<g transform="translate(512 512) scale(0.6667) translate(-512 -512)">{mono}</g>'),
    EXPORT / "android" / "adaptive-monochrome.png", 1024)
print("exported peek to src/app and", EXPORT)
