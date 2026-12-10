"""Round 2 of the unit extraction: correct and complete the units of B, C and D with the key plans of the sales PDFs.

 1. C and D: the area matching put L04 (84.34) and L05 (91.11) on the wrong slots; the key plans of the PDFs
    (C-84.34 = north-west slot, C-91.11 = north-east slot, same in D) fix it, so the two identities are swapped.
 2. B level 7: the Depo of B-90.65 is printed 32.236 (a typo for 2.236), which hid the real match: B-90.65 is the
    middle-top slot (its key plan carries the label B31), B-127.11 the east slot. Both are built.
 3. Levels without a matching model layout (B levels 4-6, C levels 4-5, D1): the unit takes the footprint of the same
    layout on the typical floor of the same tower (the floor outline is identical, checked with the key plans).
 4. Ground floor (C01-C05, D01-D04): the model has no ground-floor flats, so the footprint is the pink area of the
    key plan of the PDF mapped onto the tower outline. D05 is left out: its key plan repeats the typical floor.

  uv run --no-project --with numpy --with scipy --with pillow --with opencv-python-headless --with shapely --with pymupdf \
      python ex_fill_units.py --dir <blender dir>
Reads units_<B>.r1.json (the first-round result; created from units_<B>.json on the first run), writes units_<B>.json.
"""
import argparse
import copy
import glob
import json
import os
import re
import shutil

from shapely.geometry import Polygon
from shapely.ops import unary_union

import ex_keyplan as K

INV = "C:/Users/donar/Desktop/3D_Apartments/building/inventory.json"
IDENT = ("id", "layout", "pdf", "pdfPath", "area", "bedrooms", "netExpected", "matchErr", "matchMargin")


def norm(n):
    return re.sub(r"[^A-Za-z0-9.,_-]", "", n)


def pdf_file(block, pdf_path):
    want = norm(os.path.basename(pdf_path.replace("\\", "/")))
    for c in glob.glob(os.path.join(K.PDF_ROOT, "Elsa Blloku " + block, "*.pdf")):
        if norm(os.path.basename(c)) == want:
            return c
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    a = ap.parse_args()
    inv = json.load(open(INV, encoding="utf8"))
    pdfs = {p["label"]: p for p in inv["pdfs"]}
    log = []
    for b in "BCD":
        f = f"{a.dir}/units_{b}.json"
        r1 = f"{a.dir}/units_{b}.r1.json"
        if not os.path.exists(r1):
            shutil.copy(f, r1)
        d = json.load(open(r1))
        raw = json.load(open(f"{a.dir}/units_{b}_raw.json"))
        units = d["units"]
        byid = {u["id"]: u for u in units}
        outline = unary_union([Polygon(p).buffer(0) for p in raw["levels"]["2"]["inside"]]).bounds

        # 1. L04 / L05 swap in C and D
        if b in "CD":
            for lvl in sorted({u["lvl"] for u in units}):
                x4 = [u for u in units if u["lvl"] == lvl and u["layout"] == "L04"]
                x5 = [u for u in units if u["lvl"] == lvl and u["layout"] == "L05"]
                for p4, p5 in zip(x4, x5):
                    for k in IDENT:
                        p4[k], p5[k] = p5[k], p4[k]
                    log.append(f"{b} level {lvl}: swapped {p4['id']} / {p5['id']} (key plans: 84.34 north-west, 91.11 north-east)")
        byid = {u["id"]: u for u in units}

        def make(uid, e, poly, balconies, placed, lvl):
            p = pdfs[e["pdf"]]
            return dict(id=uid, block=b, lvl=lvl, layout=e["layout"], pdf=e["pdf"], pdfPath=e["pdfPath"], area=p["area"],
                        bedrooms=p["bedrooms"], netArea=None, netExpected=None, matchErr=None, matchMargin=None,
                        poly=[list(q) for q in poly], balconies=copy.deepcopy(balconies), tourId=None, mirrored=None,
                        tourFitErr=None, tourFitRot=None, rooms=[], labelRooms=[], placed=placed)

        # 2. B level 7
        if b == "B":
            L7 = raw["levels"]["7"]["units"]
            east = byid["B31"]
            mid = min(L7, key=lambda u: abs(u["area"] - 73.64))
            for k, v in zip(IDENT, ("B32", "L15", "B-127.11", pdfs["B-127.11"]["pdfPath"], pdfs["B-127.11"]["area"], 3, None, None, None)):
                east[k] = v
            east["placed"] = "model (net area fits B-127.11, key plan = east slot; number B32 inferred, both PDFs print B31)"
            e31 = inv["unitMap"]["B31"]
            e31 = next(e for e in e31 if e["pdf"] == "B-90.65")
            byid["B31"] = make("B31", e31, mid["poly"], mid["balconies"], "model (net area fits B-90.65 with Depo 2.236, key plan = middle slot)", 7)
            units.append(byid["B31"])
            log.append("B level 7: B31 = B-90.65 at the middle slot, B32 = B-127.11 at the east slot (number inferred)")

        # 3. typical copies
        tmpl = {}
        for u in units:
            if u["lvl"] in (1, 2, 3, 5) and u["layout"] in ("L09", "L06", "L04", "L01", "L05") and not u.get("placed"):
                tmpl.setdefault(u["layout"], u)
        for uid, es in inv["unitMap"].items():
            if uid[0] != b or uid in byid:
                continue
            e = es[0]
            if e["level"] in (4, 5, 6) or (b == "D" and uid == "D1"):
                t = tmpl.get(e["layout"])
                if t is None or (e["level"] in (4, 5, 6) and e["layout"] not in ("L09", "L06", "L04", "L01", "L05")):
                    log.append(f"{uid}: no typical footprint for {e['layout']} (left out)")
                    continue
                n = make(uid, e, t["poly"], t["balconies"], f"typical floor ({t['id']})", e["level"])
                units.append(n)
                byid[uid] = n
                log.append(f"{uid} (level {e['level']}, {e['layout']}): footprint of {t['id']}")

        # 4. ground floor from the key plans
        for uid, es in inv["unitMap"].items():
            if uid[0] != b or es[0]["level"] != 0 or b == "B":
                continue
            e = es[0]
            if uid == "D05":
                log.append("D05: key plan repeats the typical floor (south-east, already taken by D01); left out")
                continue
            f_ = pdf_file(b, e["pdfPath"])
            kp = K.keyplan(f_)
            G = unary_union([Polygon([(outline[0] + u * (outline[2] - outline[0]), outline[3] - v * (outline[3] - outline[1])) for u, v in p]).buffer(0) for p in kp["polys"]])
            G = G.buffer(0.6).buffer(-0.6)
            if G.geom_type != "Polygon":
                G = max(G.geoms, key=lambda g: g.area)
            if G.convex_hull.area < 1.3 * G.area:
                G = G.convex_hull
            G = G.simplify(0.25)
            poly = [list(q) for q in list(G.exterior.coords)[:-1]]
            xs = [q[0] for q in poly]
            ys = [q[1] for q in poly]
            west = min(xs) - outline[0] < outline[2] - max(xs)
            bx = min(xs) if west else max(xs)
            near = [q[1] for q in poly if abs(q[0] - bx) < 0.6]
            bal = [dict(x=bx, y=sum(near) / len(near), dir=[-1 if west else 1, 0], open=2.0)]
            n = make(uid, e, poly, bal, "key plan", 0)
            units.append(n)
            byid[uid] = n
            log.append(f"{uid}: ground floor from key plan {os.path.basename(f_)}, area {G.area:.1f} m2")

        # drop model rasters that are now explained
        un = []
        for m in d["unmatched"]:
            hit = any(Polygon(u["poly"]).buffer(0.5).contains(__import__("shapely.geometry", fromlist=["Point"]).Point(m["centre"])) for u in units if u["lvl"] == m["level"])
            if not hit:
                un.append(m)
        d["unmatched"] = un
        units.sort(key=lambda u: (u["lvl"], int(re.sub(r"\D", "", u["id"]) or 0)))
        json.dump(d, open(f, "w"))
        log.append(f"{b}: {len(units)} units")
    print("\n".join(log))


if __name__ == "__main__":
    main()
