"""Procedural foliage card (RGBA PNG): a twig spray of many small leaves on transparent ground, used for the trees of
the explorer site.   uv run --no-project --with pillow --with numpy python make_leaf_card.py out.png [seed]"""
import math
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]
rnd = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 3)
S = 512
img = Image.new("RGBA", (S * 2, S * 2), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
cols = [(38, 66, 26), (46, 80, 30), (56, 92, 34), (66, 102, 38), (32, 56, 22), (74, 108, 40)]
# a few thin twigs
for k in range(5):
    x0, y0 = rnd.uniform(0.3, 0.7) * S * 2, S * 2 * rnd.uniform(0.85, 1.0)
    ang = math.radians(rnd.uniform(-35, 35) - 90)
    x, y = x0, y0
    for step in range(60):
        nx, ny = x + math.cos(ang) * 14, y + math.sin(ang) * 14
        d.line([(x, y), (nx, ny)], fill=(60, 44, 28, 255), width=3)
        x, y = nx, ny
        ang += math.radians(rnd.uniform(-9, 9))
for i in range(520):
    cx = rnd.gauss(S, S * 0.52)
    cy = rnd.gauss(S, S * 0.52)
    if not (20 < cx < S * 2 - 20 and 20 < cy < S * 2 - 20):
        continue
    # fewer leaves toward the edge so the card has a soft ragged outline
    if math.hypot(cx - S, cy - S) > S * 0.95 and rnd.random() < 0.7:
        continue
    L = rnd.uniform(34, 62)
    Wd = L * rnd.uniform(0.38, 0.55)
    ang = rnd.uniform(0, math.pi)
    leaf = Image.new("RGBA", (int(L * 2), int(L * 2)), (0, 0, 0, 0))
    ld = ImageDraw.Draw(leaf)
    c = rnd.choice(cols)
    c = tuple(max(0, min(255, int(v * rnd.uniform(0.82, 1.15)))) for v in c) + (255,)
    ld.ellipse([L - L / 2, L - Wd / 2, L + L / 2, L + Wd / 2], fill=c)
    ld.line([(L - L / 2, L), (L + L / 2, L)], fill=tuple(min(255, int(v * 1.25)) for v in c[:3]) + (255,), width=2)
    leaf = leaf.rotate(math.degrees(ang), resample=Image.BICUBIC)
    img.alpha_composite(leaf, (int(cx - L), int(cy - L)))
img = img.resize((S, S), Image.LANCZOS)
# darken the edge of the alpha a bit and write
img.save(out)
print("leaf card", out)
