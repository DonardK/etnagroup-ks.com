"""Top-down check images: walls, the unit outlines found in the ArchiCAD data, unit numbers and areas, balcony arrows.
uv run --no-project --with numpy --with scipy --with pillow --with opencv-python-headless --with shapely python ex_check_images.py \
    --dir <blender dir> --out <check dir> --levels A:1,7,8 B:1,2,7 ..."""
import argparse
import json
import os
import sys

from PIL import Image, ImageDraw
from shapely.geometry import Polygon

import ac_units as U

ap = argparse.ArgumentParser()
ap.add_argument("--dir", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--levels", nargs="+", required=True)
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
cols = [(255, 190, 190), (190, 255, 190), (190, 190, 255), (255, 255, 160), (255, 190, 255), (160, 255, 255)]
for spec in a.levels:
    b, lv = spec.split(":")
    cfg = U.BLOCKS[b]
    el = U.load_elements(cfg["src"])
    d = json.load(open(f"{a.dir}/units_{b}.json"))
    for lvl in (int(v) for v in lv.split(",")):
        P = U.Plan(el, cfg["box"], lvl)
        sc = 24
        W, H = int((P.x1 - P.x0) * sc), int((P.y1 - P.y0) * sc)
        im = Image.new("RGB", (W, H), "white")
        dr = ImageDraw.Draw(im)
        T = lambda x, y: ((x - P.x0) * sc, (P.y1 - y) * sc)
        for i, u in enumerate([u for u in d["units"] if u["lvl"] == lvl]):
            dr.polygon([T(*p) for p in u["poly"]], fill=cols[i % 6], outline=(0, 0, 0))
        for w in P.walls:
            dr.polygon([T(*p) for p in U.wall_poly(w)], fill=(70, 70, 70))
        for c in P.cols:
            bb = c["bbox"]
            dr.rectangle([T(bb[0], bb[4]), T(bb[3], bb[1])], fill=(190, 0, 0))
        for u in [u for u in d["units"] if u["lvl"] == lvl]:
            c = Polygon(u["poly"]).centroid
            dr.text(T(c.x - 1.5, c.y + 0.3), f"{u['id']}  {u['area']} m2", fill=(0, 0, 160))
            dr.text(T(c.x - 1.5, c.y - 0.3), u["pdf"], fill=(0, 100, 0))
            for bl in u["balconies"]:
                p = T(bl["x"], bl["y"])
                q = T(bl["x"] + bl["dir"][0] * 2, bl["y"] + bl["dir"][1] * 2)
                dr.ellipse([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5], fill=(0, 160, 0))
                dr.line([p, q], fill=(0, 160, 0), width=3)
        for r in d.get("unmatched", []):
            if r["level"] == lvl:
                p = T(*r["centre"])
                dr.text(p, f"? {r['area']} m2 (no PDF)", fill=(200, 0, 0))
        im.save(f"{a.out}/{b}_{lvl}.png")
        print("check", b, lvl)
