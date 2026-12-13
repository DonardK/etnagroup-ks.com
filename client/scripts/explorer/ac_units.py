"""Find the real apartments in the ArchiCAD data (walls, columns, doors, room labels) of one block.

For every storey the wall footprints are rasterised (2 cm), the free space is split into rooms, rooms are joined
through doors into units (the common corridor / stairs / lifts are the hubs that must not join units), each unit
gets its printed unit number by matching its net room area with the PDF floor plans (inventory.json), and a floor
outline, balcony, room markers and a top-down check image are written.

Run (needs numpy, scipy, pillow, opencv-python-headless, shapely; uv installs them):
  uv run --no-project --with numpy --with scipy --with pillow --with opencv-python-headless --with shapely \
     python ac_units.py A --out C:/Users/donar/Desktop/3D_Apartments/building/blender

All coordinates in the output are ArchiCAD project metres of the *master* site (x east, y north, z up) after the
block shift (the A.pln has a revised copy of the building 300 m to the east of its true place).
"""
import collections
import json
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.optimize import linear_sum_assignment
from shapely.geometry import Polygon

EX = "C:/Users/donar/Desktop/3D_Apartments/building/archicad/export/"
INV = "C:/Users/donar/Desktop/3D_Apartments/building/inventory.json"
TOURS = "C:/Users/donar/Documents/DesktopFolder/CursorPrograms/etnagroup-ks.com/client/src/data/tours.generated.json"
RES = 0.02

# Block definitions: source file, bounding box of the plan (in the source file coordinates), shift to master coordinates.
BLOCKS = {
    "A": dict(src="A", box=(840, 55, 895, 85), shift=(-300.0, 0.0)),
    "B": dict(src="BCD", box=(605, 52, 650, 85), shift=(0.0, 0.0)),
    "C": dict(src="BCD", box=(605, 22, 650, 52), shift=(0.0, 0.0)),
    # D has almost no labels: use the identical C tower, 32 m further north
    "D": dict(src="BCD", box=(605, -10, 650, 22), shift=(0.0, 0.0), label_from=((605, 22, 650, 52), (0.0, -32.0))),
    "AL": dict(src="A", box=(540, 55, 595, 85), shift=(0.0, 0.0), block="A"),   # the other (older) design of A
}


def load_elements(src):
    return json.load(open(EX + f"elements_{src}.json", encoding="utf8"))["elements"]


def load_texts(src):
    p = EX + f"texts_{src}.json"
    if not os.path.exists(p):
        return []
    out = []
    for x in json.load(open(p, encoding="utf8")):
        d = x["details"]
        out.append((x["floorIndex"], d["position"]["x"], d["position"]["y"], d["text"]))
    return out


def stories(src):
    d = json.load(open(EX + f"stories_{src}.json", encoding="utf8"))["stories"]["stories"]
    return {s["index"]: (s["level"], s["height"]) for s in d}


def in_box(bb, box):
    cx, cy = (bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2
    return box[0] <= cx <= box[2] and box[1] <= cy <= box[3]


def wall_poly(w):
    """Footprint of a wall. Axis-aligned walls use the bbox (it already includes the junction clean-up);
    diagonal ones use the reference line and the side that agrees with the bbox centre."""
    D = w["d"]
    a, b, bb = D["begCoordinate"], D["endCoordinate"], w["bbox"]
    dx, dy = b["x"] - a["x"], b["y"] - a["y"]
    L = math.hypot(dx, dy)
    rect = [(bb[0], bb[1]), (bb[3], bb[1]), (bb[3], bb[4]), (bb[0], bb[4])]
    if L < 1e-6 or abs(dx) < 1e-4 or abs(dy) < 1e-4:
        return rect
    nx, ny = -dy / L, dx / L
    t0, t1 = D["begThickness"], D["endThickness"]
    cx, cy = (bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2
    best = None
    for s in (1, -1):
        p = [(a["x"], a["y"]), (b["x"], b["y"]), (b["x"] + s * nx * t1, b["y"] + s * ny * t1),
             (a["x"] + s * nx * t0, a["y"] + s * ny * t0)]
        gx, gy = sum(q[0] for q in p) / 4, sum(q[1] for q in p) / 4
        dd = (gx - cx) ** 2 + (gy - cy) ** 2
        if best is None or dd < best[0]:
            best = (dd, p)
    return best[1]


class Plan:
    """Raster of one storey of one block."""

    def __init__(self, el, box, story, pad=2.0, min_h=0.0):
        walls = [w for w in el["Wall"] if w["floor"] == story and in_box(w["bbox"], box)]
        if min_h > 0:
            ops = [x["bbox"] for x in el["Window"] + el["Door"] if x["floor"] == story]

            def sill(b):  # a low wall under a window or door still closes the room; one without (a parapet) does not
                return any(o[0] < b[3] + 0.05 and o[3] > b[0] - 0.05 and o[1] < b[4] + 0.05 and o[4] > b[1] - 0.05
                           for o in ops)
            walls = [w for w in walls if w["d"].get("height", 3.0) >= min_h or sill(w["bbox"])] or walls
        self.walls = walls
        self.cols = [c for c in el["Column"] if c["floor"] == story and in_box(c["bbox"], box)]
        self.doors = [c for c in el["Door"] if c["floor"] == story and in_box(c["bbox"], box)]
        self.wins = [c for c in el["Window"] if c["floor"] == story and in_box(c["bbox"], box)]
        self.objs = [c for c in el["Object"] if c["floor"] == story and in_box(c["bbox"], box)
                     and c["id"].startswith("FU")]
        xs, ys = [], []
        for w in self.walls:
            for p in wall_poly(w):
                xs.append(p[0])
                ys.append(p[1])
        self.x0, self.x1 = min(xs) - pad, max(xs) + pad
        self.y0, self.y1 = min(ys) - pad, max(ys) + pad
        self.W = int((self.x1 - self.x0) / RES) + 1
        self.H = int((self.y1 - self.y0) / RES) + 1
        img = Image.new("L", (self.W, self.H), 0)
        dr = ImageDraw.Draw(img)
        for w in self.walls:
            dr.polygon([self.px(*p) for p in wall_poly(w)], fill=255)
        for c in self.cols:
            bb = c["bbox"]
            dr.rectangle([self.px(bb[0], bb[4]), self.px(bb[3], bb[1])], fill=255)
        self.solid = np.array(img) > 0
        self.lab, self.n = ndi.label(~self.solid)
        self.sizes = ndi.sum(np.ones_like(self.lab), self.lab, index=np.arange(1, self.n + 1)) * RES * RES
        self.outside = int(self.lab[0, 0])

    def px(self, x, y):
        return ((x - self.x0) / RES, (self.y1 - y) / RES)

    def ij(self, x, y):
        return (int((self.y1 - y) / RES), int((x - self.x0) / RES))

    def xy(self, r, c):
        return (self.x0 + c * RES, self.y1 - r * RES)

    def region_at(self, x, y, search=0.0):
        r, c = self.ij(x, y)
        if not (0 <= r < self.H and 0 <= c < self.W):
            return 0
        l = int(self.lab[r, c])
        if l or search <= 0:
            return l
        k = int(search / RES)
        r0, r1, c0, c1 = max(0, r - k), min(self.H, r + k + 1), max(0, c - k), min(self.W, c + k + 1)
        sub = self.lab[r0:r1, c0:c1]
        rr, cc = np.nonzero(sub)
        if len(rr) == 0:
            return 0
        d = (rr + r0 - r) ** 2 + (cc + c0 - c) ** 2
        i = int(np.argmin(d))
        return int(sub[rr[i], cc[i]])

    def centroid(self, l):
        rr, cc = np.nonzero(self.lab == l)
        return self.xy(rr.mean(), cc.mean())


def classify_label(t):
    s = t.strip()
    if s.startswith(("Koridori", "Shkall", "Ashens", "Koridor i")):
        return "hub"
    if s.startswith("Q. Ditor") or s.lower().startswith("qëndrimi"):
        return "living"
    if s.startswith("Dhom"):
        return "bedroom"
    if s.startswith("Banjo"):
        return "bathroom"
    if s == "WC":
        return "wc"
    if s.startswith("Koridor"):
        return "corridor"
    if s.startswith("Depo"):
        return "storage"
    if s.startswith("Teras") or s.startswith("Ballk"):
        return "terrace"
    return None


def analyse_story(el, texts, box, story, label_story, hub_pts_ref=None):
    P = Plan(el, box, story)
    labels = []
    for fl, x, y, t in texts:
        if fl == label_story and box[0] <= x <= box[2] and box[1] <= y <= box[3]:
            k = classify_label(t)
            if k:
                labels.append((k, x, y, t))
    # doors -> region pairs
    edges = []
    for dr in P.doors:
        bb = dr["bbox"]
        cx, cy = (bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2
        horizontal = (bb[3] - bb[0]) >= (bb[4] - bb[1])
        offs = [(0, 0.45), (0, -0.45)] if horizontal else [(0.45, 0), (-0.45, 0)]
        ls = [P.region_at(cx + o[0], cy + o[1]) for o in offs]
        edges.append((ls[0], ls[1], cx, cy, dr["d"].get("libPart", ""), dr))
    # label -> region
    reg_labels = collections.defaultdict(list)
    for k, x, y, t in labels:
        l = P.region_at(x, y, search=0.4)
        if l:
            reg_labels[l].append((k, x, y, t))
    hubs = set()
    for l, ls in reg_labels.items():
        if any(k == "hub" for k, *_ in ls):
            hubs.add(l)
    for (x, y) in (hub_pts_ref or []):
        l = P.region_at(x, y, search=0.3)
        if l and l != P.outside:
            hubs.add(l)
    return P, labels, reg_labels, hubs, edges


def build_units(P, reg_labels, hubs, edges):
    parent = {}

    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    ids = [l for l in range(1, P.n + 1) if l != P.outside and l not in hubs and P.sizes[l - 1] < 250]
    terr = {l for l, ls in reg_labels.items() if any(k == "terrace" for k, *_ in ls)}
    ids = [l for l in ids if l not in terr]
    for l in ids:
        find(l)
    for a, b, *_ in edges:
        if a in ids and b in ids:
            parent[find(a)] = find(b)
    comps = collections.defaultdict(list)
    for l in ids:
        comps[find(l)].append(l)
    out = []
    for k, v in comps.items():
        area = float(sum(P.sizes[l - 1] for l in v))
        if area < 12:        # stair landings, shafts, lift cars
            continue
        out.append(dict(regions=sorted(v), area=area))
    return out


def unit_masks(P, comps, hubs):
    """Assign every pixel to the nearest room pixel (walls are shared halfway), return a mask per unit."""
    owner = np.zeros((P.H, P.W), dtype=np.int32)       # 0 none, -1 hub/outside-ish, k+1 unit k
    reg2unit = {}
    for i, c in enumerate(comps):
        for l in c["regions"]:
            reg2unit[l] = i + 1
    lut = np.zeros(P.n + 1, dtype=np.int32)
    for l, u in reg2unit.items():
        lut[l] = u
    for l in hubs:
        lut[l] = -1
    ownr = lut[P.lab]
    # pixels that are free but not unit/hub (outside, terraces) get a blocker id
    blocker = (P.lab > 0) & (ownr == 0)
    seed = ownr != 0
    dist, (ri, ci) = ndi.distance_transform_edt(~seed, return_indices=True)
    near = ownr[ri, ci]
    ok = P.solid & (dist * RES < 0.6)
    # a wall pixel next to the blocker (facade) counts for the unit only if the unit is closer than the blocker
    dist_b, _ = ndi.distance_transform_edt(~blocker, return_indices=True)
    ok &= dist <= dist_b + 3
    owner = np.where(seed, ownr, np.where(ok, near, 0))
    return owner


def polygon_of(mask, P, eps=0.12):
    m = (mask.astype(np.uint8)) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return None
    c = max(cnts, key=cv2.contourArea)
    c = cv2.approxPolyDP(c, eps / RES, True)
    pts = [P.xy(p[0][1], p[0][0]) for p in c]
    poly = Polygon(pts)
    if not poly.is_valid:
        poly = poly.buffer(0)
    return poly


def balcony_for(P, label_xy, unit_poly, solid_mask, hull):
    """Open direction of a terrace/loggia at label_xy: first axis direction that leaves the building hull with no
    wall or column in the way; ties -> pointing away from the unit."""
    best = None
    ux, uy = unit_poly.centroid.x, unit_poly.centroid.y
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        d = 0.0
        blocked = False
        while d < 20:
            x, y = label_xy[0] + dx * d, label_xy[1] + dy * d
            r, c = P.ij(x, y)
            if not (0 <= r < P.H and 0 <= c < P.W):
                break
            if solid_mask[r, c]:
                blocked = True
                break
            if not hull.contains(__import__("shapely.geometry", fromlist=["Point"]).Point(x, y)):
                break
            d += 0.05
        away = (label_xy[0] - ux) * dx + (label_xy[1] - uy) * dy
        score = (0 if blocked else 1, -d if not blocked else 0, away)
        if best is None or score > best[0]:
            best = (score, (dx, dy), d)
    return best[1], best[2]


def main():
    name = sys.argv[1]
    out = sys.argv[sys.argv.index("--out") + 1]
    cfg = BLOCKS[name]
    el = load_elements(cfg["src"])
    texts = load_texts(cfg["src"])
    if "label_from" in cfg:
        lb, (ox, oy) = cfg["label_from"]
        texts = [(fl, x + ox, y + oy, t) for fl, x, y, t in texts if lb[0] <= x <= lb[2] and lb[1] <= y <= lb[3]]
    st = stories(cfg["src"])
    inv = json.load(open(INV, encoding="utf8"))
    tours = {t["pdfPath"]: t for t in json.load(open(TOURS, encoding="utf8"))["tours"]}
    pdfs = {p["pdfPath"]: p for p in inv["pdfs"]}
    cnt = collections.Counter(fl for fl, x, y, t in texts if cfg["box"][0] <= x <= cfg["box"][2]
                              and cfg["box"][1] <= y <= cfg["box"][3] and classify_label(t))
    labelled = sorted(fl for fl, n in cnt.items() if n >= 12)   # storeys with a full set of room labels
    result = {"block": name, "shift": cfg["shift"], "levels": {}}
    hub_ref = None
    os.makedirs(out, exist_ok=True)
    for story in sorted(s for s in st if 0 <= s <= 8):
        lab_story = story if story in labelled else min(labelled, key=lambda s: abs(s - story))
        if story in labelled:
            P, labels, rl, hubs, edges = analyse_story(el, texts, cfg["box"], story, story)
            hub_ref = [(x, y) for k, x, y, t in labels if k == "hub"]
        else:
            P, labels, rl, hubs, edges = analyse_story(el, texts, cfg["box"], story, lab_story, hub_ref)
        comps = build_units(P, rl, hubs, edges)
        owner = unit_masks(P, comps, hubs)
        hull_px = cv2.convexHull(np.argwhere(P.solid)[:, ::-1].astype(np.int32))
        hull = Polygon([P.xy(p[0][1], p[0][0]) for p in hull_px])
        units = []
        for i, c in enumerate(comps):
            poly = polygon_of(owner == i + 1, P)
            ls = [(k, x, y, t) for l in c["regions"] for (k, x, y, t) in rl.get(l, [])]
            rooms = [dict(kind=k, x=x, y=y, label=t) for k, x, y, t in ls if k != "terrace"]
            units.append(dict(area=c["area"], regions=c["regions"], poly=[list(p) for p in poly.exterior.coords][:-1],
                              rooms=rooms, nrooms=len(c["regions"])))
        # terraces
        for k, x, y, t in labels:
            if k != "terrace":
                continue
            best = None
            for i, u in enumerate(units):
                d = Polygon(u["poly"]).distance(__import__("shapely.geometry", fromlist=["Point"]).Point(x, y))
                if best is None or d < best[0]:
                    best = (d, i)
            if best and best[0] < 6:
                u = units[best[1]]
                (dx, dy), dist = balcony_for(P, (x, y), Polygon(u["poly"]), P.solid, hull)
                u.setdefault("balconies", []).append(dict(x=x, y=y, dir=[dx, dy], open=dist))
        # furniture anchors per unit
        for o in P.objs:
            lp = o["d"].get("libPart", "")
            ox, oy = o["d"]["origin"]["x"], o["d"]["origin"]["y"]
            for u in units:
                if Polygon(u["poly"]).contains(__import__("shapely.geometry", fromlist=["Point"]).Point(ox, oy)):
                    u.setdefault("furniture", []).append(dict(lib=lp, x=ox, y=oy))
        # interior footprint of this storey (everything enclosed by the facade, loggias and terraces excluded)
        terr_regs = {l for l, ls in rl.items() if any(k == "terrace" for k, *_ in ls)}
        free_in = (P.lab > 0) & (P.lab != P.outside) & ~np.isin(P.lab, list(terr_regs) or [-1])
        free_in &= ndi.binary_opening(free_in, iterations=3)
        ins = ndi.binary_dilation(free_in, iterations=int(0.55 / RES))
        ins = ndi.binary_fill_holes(ins)
        cnts, _ = cv2.findContours(ins.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        inside_polys = []
        for c in cnts:
            if cv2.contourArea(c) * RES * RES < 20:
                continue
            c = cv2.approxPolyDP(c, 0.1 / RES, True)
            inside_polys.append([P.xy(q[0][1], q[0][0]) for q in c])
        result["levels"][story] = dict(level=st[story][0], height=st[story][1], units=units, inside=inside_polys,
                                      hubs=[P.centroid(l) for l in hubs],
                                      labelStory=lab_story)
        # check image
        draw_check(P, units, f"{out}/units_{name}_s{story}.png")
        print("story", story, [(round(u["area"], 1), u["nrooms"]) for u in units])
    json.dump(result, open(f"{out}/units_{name}_raw.json", "w"))
    assign(result, name, inv, tours, pdfs, out, cfg.get('block', name))
    if "--classify" in sys.argv:
        classify_objects(name, cfg, out, sys.argv[sys.argv.index("--classify") + 1])


D8 = []
for _rot in range(4):
    for _mir in (1, -1):
        c, s_ = round(math.cos(_rot * math.pi / 2)), round(math.sin(_rot * math.pi / 2))
        D8.append((np.array([[c, -s_], [s_, c]]) @ np.array([[_mir, 0], [0, 1]]), _mir))


def tour_fit(tour, cand):
    """Match the tour's room markers (plan image %) with the room candidates found in the model, by trying the 8
    rotations / mirrorings of the plan and refining a scale + shift (ICP with a per-kind assignment).
    cand: {kind: [(x, y), ...]}. Returns (mean error m, mirrored, D, {tour_room_id: (x, y)})."""
    asp = tour["planAspect"]
    tr = [(r["id"], r["x"] / 100 * asp, -r["y"] / 100) for r in tour["rooms"]]
    kind_of = lambda rid: ("bedroom" if rid.startswith("bedroom") else "terrace" if rid.startswith("terrace")
                           else "bathroom" if rid.startswith("bathroom") else rid)
    allc = np.array([c for k, v in cand.items() if k not in ("storage", "entry") for c in v])
    if len(allc) < 3:
        return None
    best = None
    for D, mir in D8:
        T = np.array([D @ np.array([u, v]) for _, u, v in tr])
        # initial scale from bounding boxes, shift from centroids
        sz_t = np.ptp(T, axis=0)
        sz_m = np.ptp(allc, axis=0)
        sc = float(np.sqrt((sz_m ** 2).sum() / max((sz_t ** 2).sum(), 1e-9)))
        t = allc.mean(0) - sc * T.mean(0)
        res = {}
        err = 1e9
        for it in range(8):
            pm = sc * T + t
            res = {}
            A_, B_ = [], []
            err = 0.0
            for k in set(kind_of(r[0]) for r in tr):
                idx = [i for i, r in enumerate(tr) if kind_of(r[0]) == k]
                cs = cand.get(k, [])
                if not cs:
                    err += 6.0 * len(idx)
                    continue
                M = np.array([[np.hypot(pm[i][0] - c[0], pm[i][1] - c[1]) for c in cs] for i in idx])
                ri, ci = linear_sum_assignment(M)
                for r_, c_ in zip(ri, ci):
                    res[tr[idx[r_]][0]] = tuple(cs[c_])
                    A_.append(T[idx[r_]])
                    B_.append(cs[c_])
                    err += M[r_, c_]
                err += 6.0 * max(0, len(idx) - len(cs))
            if len(A_) >= 3:
                A_, B_ = np.array(A_), np.array(B_)
                am, bm = A_.mean(0), B_.mean(0)
                den = ((A_ - am) ** 2).sum()
                if den > 1e-9:
                    sc = float((((A_ - am) * (B_ - bm)).sum()) / den)
                    if sc <= 0:
                        err = 1e9
                        break
                    t = bm - sc * am
        err /= len(tr)
        if best is None or err < best[0]:
            best = (err, mir < 0, D.tolist(), res)
    return best


def assign(result, name, inv, tours, pdfs, out, block=None):
    unit_map = inv["unitMap"]
    final = {"block": name, "units": [], "unmatched": [], "levels": {}}
    for story, L in sorted(result["levels"].items(), key=lambda kv: int(kv[0])):
        lvl = int(story)
        exp = []
        for uid, ents in unit_map.items():
            if not uid.startswith(block):
                continue
            for e in ents:
                if e["level"] == lvl:
                    p = pdfs[e["pdfPath"]]
                    known = [r["area"] for r in p["rooms"] if r["kind"] != "balcony"]
                    net = sum(known) if all(v is not None for v in known) else 0.8 * (p["area"] or 100)
                    exp.append((uid, e, p, net))
        units = L["units"]
        final["levels"][lvl] = dict(y0=L["level"], height=L["height"])
        if not units:
            continue
        M = np.zeros((len(units), max(1, len(exp))))
        for i, u in enumerate(units):
            for j, (uid, e, p, net) in enumerate(exp):
                M[i, j] = abs(u["area"] - net) / net
        used = {}
        if exp:
            ri, ci = linear_sum_assignment(M)
            used = {int(i): int(j) for i, j in zip(ri, ci)}
        for i, u in enumerate(units):
            if i in used and M[i, used[i]] > 0.10:
                # no PDF layout of this level fits the model geometry: do not put a name or area on it
                del used[i]
            if i not in used:
                final["unmatched"].append(dict(level=lvl, area=round(u["area"], 1), centre=Polygon(u["poly"]).centroid.coords[0]))
                continue
            uid, e, p, net = exp[used[i]]
            err = M[i, used[i]]
            # second best for the confidence
            others = sorted(M[i])
            conf = (others[1] - others[0]) if len(others) > 1 else 1
            tour = tours.get(e["pdfPath"])
            cand = collections.defaultdict(list)
            for r in u["rooms"]:
                if r["kind"] in ("living",):
                    pass
                cand[{"storage": "storage"}.get(r["kind"], r["kind"])].append((r["x"], r["y"]))
            fur = {f["lib"]: (f["x"], f["y"]) for f in u.get("furniture", [])}
            if "Sofa Layout 26" in fur:
                cand["living"] = [fur["Sofa Layout 26"]]
            if "Kitchen Layout 26" in fur:
                cand["kitchen_dining"] = [fur["Kitchen Layout 26"]]
            elif "Dining Table Rectangle 26" in fur:
                cand["kitchen_dining"] = [fur["Dining Table Rectangle 26"]]
            cand["terrace"] = [(b["x"], b["y"]) for b in u.get("balconies", [])]
            if "entry" in [r["id"] for r in (tour or {"rooms": []})["rooms"]]:
                cand["entry"] = list(cand.get("corridor", []))
            fit = tour_fit(tour, cand) if tour else None
            final["units"].append(dict(
                id=uid, block=block, lvl=lvl, layout=e["layout"], pdf=e["pdf"], pdfPath=e["pdfPath"],
                area=p["area"], bedrooms=p["bedrooms"], netArea=round(u["area"], 2), netExpected=round(net, 2),
                matchErr=round(float(err), 3), matchMargin=round(float(conf), 3),
                poly=u["poly"], balconies=u.get("balconies", []),
                tourId=tour["id"] if tour else None,
                mirrored=bool(fit[1]) if fit else None, tourFitErr=round(float(fit[0]), 2) if fit else None,
                tourFitRot=fit[2] if fit else None,
                rooms=[dict(id=k, x=v[0], y=v[1]) for k, v in fit[3].items()] if fit else [],
                labelRooms=u["rooms"]))
    json.dump(final, open(f"{out}/units_{name}.json", "w"), indent=1)
    byl = collections.Counter(u["lvl"] for u in final["units"])
    print("assigned", dict(byl), "unmatched", final["unmatched"])
    for u in final["units"]:
        print(u["id"], u["lvl"], u["pdf"], "net", u["netArea"], "exp", u["netExpected"], "err", u["matchErr"], "margin", u["matchMargin"],
              "tour", u["tourId"], "mir", u["mirrored"], "fit", u["tourFitErr"])


def classify_objects(name, cfg, out, table):
    """Level + exterior/interior class of every FBX object (SW wall, CRE column, WD window, DOO door, SLA slab, FU
    furniture) inside the block box. Writes classes_<name>.json  {object name: {"s": storey, "c": class}}.
    Classes: ext (facade, loggia, balcony, outer door/window), int (partition, inner door), slab, roof, base
    (below ground floor), fur (furniture)."""
    import re
    el = load_elements(cfg["src"])
    st = stories(cfg["src"])
    rows = json.load(open(table))
    levels = sorted((lv, h, i) for i, (lv, h) in st.items())

    def story_of(z):
        best = None
        for lv, h, i in levels:
            if lv - 0.12 <= z < lv + h - 0.12:
                best = i
        return best

    planes = {}

    def plan(s):
        if s not in planes:
            # parapets (< 1.6 m) never close a room: a roof terrace behind one is outside, so the setback walls of a
            # penthouse facing it are facade (they were classed as partitions and missing from the shell)
            P = Plan(el, cfg["box"], s, min_h=1.6 if s >= 1 else 0.0)
            # the outside = outer region + every free region without any wall around it that touches the hull border
            planes[s] = (P, P.lab == P.outside)
        return planes[s]

    res = {}
    box = cfg["box"]
    for r in rows:
        pfx = re.sub(r"[ .\d-]+$", "", r["name"]).strip()
        if pfx not in ("SW", "CRE", "WD", "DOO", "SLA", "FU"):
            continue
        b = r["bbox"]
        if not in_box(b, box):
            continue
        zmin, zmax = b[2], b[5]
        if pfx == "SLA":
            s = story_of(zmax - 0.02) if story_of(zmax - 0.02) is not None else story_of((zmin + zmax) / 2)
            # slab top on a storey floor level -> belongs to that storey
            for lv, h, i in levels:
                if abs(zmax - lv) < 0.12:
                    s = i
            cls = "slab"
        else:
            s = story_of((zmin + zmax) / 2)
            cls = None
        if s is None:
            s = 9 if zmax > levels[-1][0] else -9
        if s >= 9:
            res[r["name"]] = {"s": s, "c": "roof"}
            continue
        if s < -2 or (s < 0 and pfx in ("SLA", "FU")):
            res[r["name"]] = {"s": s, "c": "base"}
            continue
        if pfx == "FU":
            res[r["name"]] = {"s": s, "c": "fur"}
            continue
        if cls is None:
            P, outm = plan(s)
            m = 0.40 if pfx in ("WD", "DOO") else 0.10
            r0, c0 = P.ij(b[0] - m, b[4] + m)
            r1, c1 = P.ij(b[3] + m, b[1] - m)
            r0, c0 = max(r0, 0), max(c0, 0)
            sub = outm[r0:r1 + 1, c0:c1 + 1]
            cls = "ext" if sub.size and sub.any() else "int"
            # a wall with no free pixel next to it at all (inside a thick core) is interior too
        res[r["name"]] = {"s": s, "c": cls}
    json.dump(res, open(f"{out}/classes_{name}.json", "w"))
    cnt = collections.Counter((v["s"], v["c"]) for v in res.values())
    print("classes", sorted(cnt.items()))


def draw_check(P, units, path):
    sc = 28
    W, H = int((P.x1 - P.x0) * sc), int((P.y1 - P.y0) * sc)
    im = Image.new("RGB", (W, H), "white")
    dr = ImageDraw.Draw(im)

    def T(x, y):
        return ((x - P.x0) * sc, (P.y1 - y) * sc)
    cols = [(255, 200, 200), (200, 255, 200), (200, 200, 255), (255, 255, 180), (255, 200, 255), (180, 255, 255)]
    for i, u in enumerate(units):
        dr.polygon([T(*p) for p in u["poly"]], fill=cols[i % len(cols)], outline="black")
    for w in P.walls:
        dr.polygon([T(*p) for p in wall_poly(w)], fill=(60, 60, 60))
    for c in P.cols:
        bb = c["bbox"]
        dr.rectangle([T(bb[0], bb[4]), T(bb[3], bb[1])], fill=(200, 0, 0))
    for i, u in enumerate(units):
        cx, cy = Polygon(u["poly"]).centroid.x, Polygon(u["poly"]).centroid.y
        dr.text(T(cx - 1, cy), u.get("id", f"#{i}") + " " + f"{u['area']:.1f}", fill="blue")
        for b in u.get("balconies", []):
            p = T(b["x"], b["y"])
            dr.ellipse([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5], fill="green")
            q = T(b["x"] + b["dir"][0] * 1.5, b["y"] + b["dir"][1] * 1.5)
            dr.line([p, q], fill="green", width=3)
        for r in u["rooms"]:
            p = T(r["x"], r["y"])
            dr.text(p, r["kind"][:4], fill=(0, 100, 0))
    im.save(path)


if __name__ == "__main__":
    main()
