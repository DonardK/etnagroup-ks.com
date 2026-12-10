"""Turn the per-block unit files of ac_units.py (ArchiCAD master metres) into the site coordinates of the explorer
(glTF metres, +Y up, -Z = ArchiCAD +Y) and write units_site.json: blocks, levels, units, pick-volume footprints.

  uv run --no-project --with numpy --with shapely python ex_units_site.py --dir <blender dir> --centre 601,38 \
      --blocks A,B,C,D --out units_site.json
"""
import argparse
import json
import re

from shapely.geometry import Polygon

CATALOG = "C:/Users/donar/Documents/DesktopFolder/CursorPrograms/etnagroup-ks.com/client/src/data/apartmentCatalog.ts"
ELSA_BASE = "Residences Apartments/Elsa Residence PDF"
# master shift of each block: A.pln holds the revised copy of A 300 m east of its true place; the BCD file has its storeys
# 8 m lower than A's (the note on A's plan says its ground-floor plateau is level with basement -2 of B, C, D, whose
# floor is at -8 in the BCD file).
SHIFT = {"A": (-300.0, 0.0, 0.0), "B": (0.0, 0.0, 8.0), "C": (0.0, 0.0, 8.0), "D": (0.0, 0.0, 8.0)}
NAMES = {"A": "Blloku A", "B": "Blloku B", "C": "Blloku C", "D": "Blloku D"}
LISTING = {b: f"/elsaresidence-blloku{b.lower()}" for b in "ABCD"}
EYE = 1.55
CEIL_GAP = 0.25     # pick volume top = next slab level minus this


def pick_foot(sp):
    """Pick-volume outline: the unit's floor outline pulled in 0.2 m and simplified (few vertices)."""
    poly = Polygon([(p[0], p[2]) for p in sp])
    g = poly.buffer(-0.2).simplify(0.2)
    if g.is_empty or g.geom_type != "Polygon":
        g = poly.simplify(0.2)
        if g.geom_type != "Polygon":
            g = poly
    return [[round(x, 2), round(z, 2)] for x, z in list(g.exterior.coords)[:-1]]


def catalog():
    txt = open(CATALOG, encoding="utf8").read()
    out = {}
    for m in re.finditer(r"area:\s*([\d.]+),\s*pdfPath:\s*`\$\{ELSA_BASE\}/([^`]+)`", txt):
        out[f"{ELSA_BASE}/{m.group(2)}"] = float(m.group(1))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--centre", required=True)
    ap.add_argument("--blocks", default="A,B,C,D")
    ap.add_argument("--out", required=True)
    ap.add_argument("--stories-max", type=int, default=8)
    a = ap.parse_args()
    cx, cy = (float(v) for v in a.centre.split(","))
    cat = catalog()
    tours = {t["id"]: t for t in json.load(open(
        "C:/Users/donar/Documents/DesktopFolder/CursorPrograms/etnagroup-ks.com/client/src/data/tours.generated.json",
        encoding="utf8"))["tours"]}

    def site(x, y, z, b):
        sx, sy = SHIFT[b][:2]
        return [round(x + sx - cx, 3), round(z, 3), round(-(y + sy - cy), 3)]

    blocks, units, issues, footprints = [], [], [], {}
    for b in a.blocks.split(","):
        raw = json.load(open(f"{a.dir}/units_{b}_raw.json"))
        asg = json.load(open(f"{a.dir}/units_{b}.json"))
        lv = sorted(int(k) for k in raw["levels"])
        levels = []
        for i, s in enumerate(lv):
            L = raw["levels"][str(s)]
            sz = SHIFT[b][2]
            y0 = L["level"] + sz
            y1 = (raw["levels"][str(lv[i + 1])]["level"] + sz) if i + 1 < len(lv) else y0 + L["height"]
            levels.append(dict(lvl=s, label="P" if s == 0 else f"K{s}", y0=round(y0, 3), y1=round(y1, 3)))
        blocks.append(dict(id=b, name=NAMES[b], listing=LISTING[b], levels=levels))
        lvmap = {l["lvl"]: l for l in levels}
        for u in asg["units"]:
            lvl = u["lvl"]
            L = lvmap[lvl]
            poly = u["poly"]
            sp = [site(p[0], p[1], 0, b) for p in poly]
            xs = [p[0] for p in sp]
            zs = [p[2] for p in sp]
            y0, y1 = L["y0"], L["y1"] - CEIL_GAP
            # centroid of the footprint polygon
            A = cxs = czs = 0.0
            for i in range(len(sp)):
                x1, z1 = sp[i][0], sp[i][2]
                x2, z2 = sp[(i + 1) % len(sp)][0], sp[(i + 1) % len(sp)][2]
                cr = x1 * z2 - x2 * z1
                A += cr
                cxs += (x1 + x2) * cr
                czs += (z1 + z2) * cr
            A /= 2
            ccx, ccz = (cxs / (6 * A), czs / (6 * A)) if abs(A) > 1e-6 else (sum(xs) / len(xs), sum(zs) / len(zs))
            bal = None
            if u["balconies"]:
                bb = max(u["balconies"], key=lambda q: -q["open"] if q["open"] else 0)
                bb = u["balconies"][0]
                p = site(bb["x"], bb["y"], y0 + EYE, b)
                bal = dict(pos=p, dir=[bb["dir"][0], 0, -bb["dir"][1]])
            tour = tours.get(u["tourId"]) if u["tourId"] else None
            rooms = []
            conf = (u.get("tourFitErr") is not None and u["tourFitErr"] <= 1.6)
            if tour and u["rooms"]:
                for r in u["rooms"]:
                    kind = re.sub(r"_\d+$", "", r["id"])
                    if not conf and kind in ("bedroom", "bathroom", "wc", "corridor", "entry"):
                        continue          # poor geometric match: only keep the unambiguous rooms
                    rooms.append(dict(id=r["id"], pos=site(r["x"], r["y"], y0 + 1.2, b)))
            ar = cat.get(u["pdfPath"])
            if ar is None:
                issues.append(f"{u['id']}: pdfPath not in apartmentCatalog.ts: {u['pdfPath']}")
            units.append(dict(
                id=u["id"], block=b, lvl=lvl, type=u["layout"], pdfPath=u["pdfPath"],
                area=ar if ar is not None else u["area"], bedrooms=u["bedrooms"], tourId=u["tourId"],
                mirrored=bool(u["mirrored"]) if (u["mirrored"] is not None and conf) else False,
                center=[round(ccx, 2), round(y0 + 1.3, 2), round(ccz, 2)],
                bbox=[[round(min(xs), 2), round(y0, 2), round(min(zs), 2)], [round(max(xs), 2), round(y1, 2), round(max(zs), 2)]],
                balcony=bal, rooms=rooms,
                _foot=pick_foot(sp), _y0=round(y0, 3), _y1=round(y1, 3),
                _tourFitErr=u.get("tourFitErr"), _netArea=u["netArea"], _matchErr=u["matchErr"],
            ))
        for m in asg["unmatched"]:
            issues.append(f"{b} level {m['level']}: model unit of {m['area']} m2 net has no PDF layout that fits (left out)")
    json.dump(dict(blocks=blocks, units=units, issues=issues), open(a.out, "w"), indent=1)
    print(len(units), "units;", len(issues), "issues")
    import collections
    c = collections.Counter((u["block"], u["lvl"]) for u in units)
    for b in a.blocks.split(","):
        print(b, [c.get((b, l["lvl"]), 0) for l in [x for bl in blocks if bl["id"] == b for x in bl["levels"]]])


if __name__ == "__main__":
    main()
