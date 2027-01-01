"""Turns a recording into a GIF: uv run --with pillow docs/demo/render.py <recording folder> <file.gif>"""
import json
import subprocess
import sys
from functools import cache
from pathlib import Path

from PIL import Image, ImageDraw

FPS = 20
SCALE = 2
source, target = Path(sys.argv[1]), sys.argv[2]
data = json.loads((source / "timeline.json").read_text())
side, page = data["side"], data["page"]
size = (side + 1 + page["width"], page["height"])


@cache
def base(shot):
    frame = Image.new("RGB", size, "#15171b")
    frame.paste(Image.open(source / f"{shot}-side.png").convert("RGB").crop((0, 0, side, size[1])), (0, 0))
    frame.paste(Image.open(source / f"{shot}-page.png").convert("RGB"), (side + 1, 0))
    return frame


def sprite(pressed):
    big = Image.new("RGBA", (48 * SCALE, 48 * SCALE))
    draw = ImageDraw.Draw(big)
    c = 24 * SCALE
    if pressed:
        r = 15 * SCALE
        draw.ellipse((c - r, c - r, c + r, c + r), fill=(229, 192, 123, 110), outline=(229, 192, 123, 255), width=2 * SCALE)
    arrow = [(0, 0), (0, 17), (4, 13.4), (6.8, 19.6), (9.6, 18.4), (6.9, 12.4), (12.4, 12.2)]
    draw.polygon([(c + x * SCALE, c + y * SCALE) for x, y in arrow], fill="white", outline="black", width=SCALE)
    return big.resize((48, 48), Image.LANCZOS)


SPRITES = {False: sprite(False), True: sprite(True)}


def frames():
    for step in data["steps"]:
        count = max(1, round((step.get("ms") or step["hold"]) / 1000 * FPS))
        (x1, y1), (x0, y0) = step["cursor"], step.get("from", step["cursor"])
        for i in range(1, count + 1):
            t = i / count
            t = t * t * (3 - 2 * t)
            frame = base(step["shot"]).copy()
            arrow = SPRITES[bool(step.get("press"))]
            frame.paste(arrow, (round(x0 + (x1 - x0) * t) - 24, round(y0 + (y1 - y0) * t) - 24), arrow)
            yield frame


ffmpeg = subprocess.Popen(
    ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size[0]}x{size[1]}", "-r", str(FPS), "-i", "-",
     "-vf", "split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", target],
    stdin=subprocess.PIPE)
total = 0
for frame in frames():
    ffmpeg.stdin.write(frame.tobytes())
    total += 1
ffmpeg.stdin.close()
if ffmpeg.wait():
    sys.exit("ffmpeg failed")
print(f"{target}: {total / FPS:.1f}s, {Path(target).stat().st_size / 1e6:.2f} MB")
