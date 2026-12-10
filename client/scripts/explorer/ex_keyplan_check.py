"""Compare the key plan highlight of every sales PDF with the unit footprints the ArchiCAD matching produced.
  uv run --no-project --with numpy --with scipy --with pillow --with opencv-python-headless --with shapely --with pymupdf \
     python ex_keyplan_check.py --dir <blender dir>
For each PDF the pink area is mapped onto the tower outline and intersected with every matched unit footprint of the
block (any level); the best overlap tells which slot of the floor the PDF's apartment really occupies."""
import argparse
import collections
import glob
import json
import os

from shapely.affinity import translate
from shapely.geometry import Polygon
from shapely.ops import unary_union

import ex_keyplan as K

ap = argparse.ArgumentParser()
ap.add_argument("--dir", required=True)
ap.add_argument("--out", default=None)
a = ap.parse_args()
inv = json.load(open("C:/Users/donar/Desktop/3D_Apartments/building/inventory.json", encoding="utf8"))
RAW = {b: json.load(open(f"{a.dir}/units_{b}_raw.json")) for b in "ABCD"}
UN = {b: json.load(open(f"{a.dir}/units_{b}.json")) for b in "ABCD"}
SHIFT_Y = {"A": 0.0, "B": 0.0, "C": 0.0, "D": 0.0}


def outline(b):
    L = RAW[b]["levels"]["2"]
    P = unary_union([Polygon(p).buffer(0) for p in L["inside"]])
    return P.bounds


import re


def norm(n):
    return re.sub(r"[^A-Za-z0-9.,_-]", "", n)


rows = []
for pdf in inv["pdfs"]:
    b = pdf["block"]
    want = norm(os.path.basename(pdf["pdfPath"].replace("\\", "/")))
    cands = glob.glob(os.path.join(K.PDF_ROOT, "Elsa Blloku " + b, "*.pdf"))
    f = next((c for c in cands if norm(os.path.basename(c)) == want), None)
    if f is None:
        rows.append((b, pdf["label"], "no pdf file", want))
        continue
    kp = K.keyplan(f)
    bb = outline(b)
    if not kp["polys"]:
        rows.append((b, pdf["label"], os.path.basename(f), "no pink"))
        continue
    G = unary_union([Polygon([(bb[0] + u * (bb[2] - bb[0]), bb[3] - v * (bb[3] - bb[1])) for u, v in p]).buffer(0) for p in kp["polys"]])
    lv = pdf.get("levels") or []
    best = []
    for u in UN[b]["units"]:
        if lv and u["lvl"] not in lv:
            continue
        T = Polygon(u["poly"])
        inter = G.intersection(T).area
        if inter > 0:
            best.append((round(inter / T.area, 2), round(inter / G.area, 2), u["id"], u["layout"], u["lvl"]))
    best.sort(reverse=True)
    rows.append((b, pdf["label"], lv, round(G.area, 1), best[:3]))
for r in rows:
    print(r)
if a.out:
    json.dump(rows, open(a.out, "w"), indent=1, default=str)
