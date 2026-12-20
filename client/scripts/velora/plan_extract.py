"""Read ATARA's two typical floor-plan images (floors 2/4/6 and 3/5/7) and write plan.json in metres.

The plans carry no dimensions. Scale: the smallest 1BR (x04 interior + balcony) is set to the smallest
published 1BR size, 857 sq ft (listings), and unit areas include ~10 % walls. Every other number follows.
usage: python plan_extract.py <plan246.jpg> <plan357.jpg> <out.json> [debug.png]
"""
import json
import sys

import cv2
import numpy as np
from PIL import Image
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union

SQFT = 0.09290304
WALL_K = 1.10            # sales area / painted interior area (walls, shafts)
SMALLEST_1BR_SQFT = 857  # listings: 1BR 857-1,080 sq ft

# unit id suffix -> (label centre in image px, type name, bedrooms); read off the plan images by eye
LABELS = {
    "01": ((663, 357), "1BR Type C", 1), "02": ((348, 363), "2BR Type D", 2), "03": ((373, 689), "2BR Type A", 2),
    "04": ((588, 700), "1BR Type A", 1), "05": ((782, 697), "1BR Type A1", 1), "06": ((941, 698), "1BR Type B", 1),
    "07": ((1224, 703), "2BR Type B", 2), "08": ((1212, 391), "2BR Type C", 2),
}


def masks(path):
    im = np.array(Image.open(path).convert("RGB")).astype(int)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    blue = (abs(r - 147) < 22) & (abs(g - 170) < 18) & (abs(b - 178) < 18) & (b - r > 18)
    beige = (abs(r - 232) < 12) & (abs(g - 226) < 12) & (abs(b - 213) < 12) & (r - b > 10)
    light = (r > 234) & (g > 230) & (b > 226) & (r < 247) & (abs(r - b) < 14)
    dark = (r < 200) & (abs(r - g) < 14) & (abs(g - b) < 14)   # walls, core hatch, stairs
    k = np.ones((3, 3), np.uint8)
    f = lambda m: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, k)
    return im, f(blue), f(beige), f(light), f(dark)


def largest(g):
    return max(g.geoms, key=lambda p: p.area) if isinstance(g, MultiPolygon) else g


def comps(m, min_area=1500, ymax=1000):
    n, lab, st, cen = cv2.connectedComponentsWithStats(m, 4)
    out = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if a < min_area or y > ymax:
            continue
        cs, _ = cv2.findContours((lab == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        c = max(cs, key=cv2.contourArea)
        c = cv2.approxPolyDP(c, 3.0, True)[:, 0, :]
        out.append({"poly": largest(Polygon(c).buffer(0)), "area": int(a), "bbox": (int(x), int(y), int(w), int(h))})
    return out


def interior_or_balcony(c, labels):
    """A unit interior contains its printed label; everything else of the same colour is a balcony."""
    for k, ((lx, ly), _, _) in labels.items():
        if c["poly"].contains(Polygon([(lx - 2, ly - 2), (lx + 2, ly - 2), (lx + 2, ly + 2), (lx - 2, ly + 2)])):
            return k
    return None


def read_plan(path):
    im, blue, beige, light, dark = masks(path)
    units, bals = {}, []
    for m, beds in ((blue, 2), (beige, 1)):
        for c in comps(m):
            k = interior_or_balcony(c, LABELS)
            if k:
                units[k] = c
            else:
                c["beds"] = beds
                bals.append(c)
    # balcony -> nearest unit interior
    for b in bals:
        b["unit"] = min(units, key=lambda k: units[k]["poly"].distance(b["poly"]))
    # building envelope: unit interiors + corridor/core, grown over the walls, gaps (stairs, shafts) closed, holes dropped
    lt = [c for c in comps(light, 1000)]
    g = unary_union([c["poly"].buffer(7, join_style=2) for c in list(units.values()) + lt])
    g = largest(g.buffer(45, join_style=2).buffer(-45, join_style=2))
    envelope = Polygon(g.exterior.coords).simplify(3.0)
    core = unary_union([x["poly"] for x in lt])
    return im, units, bals, envelope, core


def main():
    p246, p357, out = sys.argv[1:4]
    dbg = sys.argv[4] if len(sys.argv) > 4 else None
    im, units, bals, env, core = read_plan(p246)
    _, units3, bals3, env3, _ = read_plan(p357)
    assert sorted(units) == sorted(LABELS), ("missing units", sorted(units))
    assert sorted(units3) == sorted(LABELS), ("missing units 357", sorted(units3))
    # scale from the smallest 1BR (x04)
    px = lambda k, U, B: U[k]["area"] + sum(b["area"] for b in B if b["unit"] == k)
    m2_per_px = SMALLEST_1BR_SQFT * SQFT / px("04", units, bals)
    s = (m2_per_px / WALL_K) ** 0.5           # metres per image pixel
    cx, cy = env.centroid.x, env.centroid.y   # origin = centre of the 2/4/6 envelope
    to_m = lambda poly: [[round((x - cx) * s, 3), round(-(y - cy) * s, 3)] for x, y in list(poly.exterior.coords)[:-1]]

    def plan(U, B, E):
        return {
            "envelope": to_m(E),
            "units": {k: {"poly": to_m(U[k]["poly"])} for k in sorted(U)},
            "balconies": [{"unit": b["unit"], "poly": to_m(b["poly"])} for b in B],
        }

    data = {"metres_per_px": s, "m2_per_px_sales": m2_per_px, "origin_px": [cx, cy], "north": "image up (+Y)",
            "types": {k: {"name": v[1], "bedrooms": v[2]} for k, v in LABELS.items()},
            "sales_sqft": {k: int(round(px(k, units, bals) * m2_per_px / SQFT / 5.0) * 5) for k in sorted(units)},
            "core": [to_m(g) for g in (core.geoms if isinstance(core, MultiPolygon) else [core])],
            "plan246": plan(units, bals, env), "plan357": plan(units3, bals3, env3)}
    json.dump(data, open(out, "w"), indent=1)
    E = Polygon(data["plan246"]["envelope"])
    print("scale m/px", round(s, 5), "envelope m", [round(v, 1) for v in E.bounds], "area m2", round(E.area, 1))
    print("sales sqft", data["sales_sqft"])
    if dbg:
        v = (im * 0.4).astype(np.uint8)
        cv2.polylines(v, [np.array(env.exterior.coords, np.int32)], True, (255, 0, 0), 3)
        for k, c in units.items():
            cv2.polylines(v, [np.array(c["poly"].exterior.coords, np.int32)], True, (0, 255, 0), 2)
        for b in bals:
            cv2.polylines(v, [np.array(b["poly"].exterior.coords, np.int32)], True, (255, 200, 0), 2)
            p = b["poly"].representative_point()
            cv2.putText(v, b["unit"], (int(p.x), int(p.y)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        Image.fromarray(v).save(dbg)


if __name__ == "__main__":
    main()
