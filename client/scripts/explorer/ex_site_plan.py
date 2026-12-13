"""Plan of the styled site (ground plate, paving, road, paths, trees) from the real building footprints.

uv run --no-project --with numpy --with shapely --with mapbox-earcut python ex_site_plan.py \
    --dir <blender dir> --centre 601,38 --blocks A,B,C,D --out site_plan.json

Output (plan coordinates: X = ArchiCAD x - centre x, Y = ArchiCAD y - centre y, metres, Z up as in Blender):
  layers: [{mat, z, polys: [{verts: [[x,y]..], tris: [[i,j,k]..]}]}]   flat top faces, painted back to front
  trees:  [[x, y, height, radius]]
  edge:   plate outline (for the soil skirt)
"""
import argparse
import json
import math
import random

import mapbox_earcut as earcut
import numpy as np
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union




SHIFT = {"A": (-300.0, 0.0), "B": (0.0, 0.0), "C": (0.0, 0.0), "D": (0.0, 0.0)}
# ground height along the site (it only depends on y): the surveyed terrain of the A file rises from the street level
# of A (0 m) in the north to about +8 m at C and D (ray-cast samples along the tower line x = 620..650).
PROFILE_MASTER_Y = [(-70, 9.6), (-40, 9.4), (-10, 9.0), (7, 7.9), (25, 5.3), (40, 2.6), (55, 0.5), (62, 0.0), (250, 0.0)]


def tri(poly):
    """Triangulate a shapely polygon with holes -> (verts, tris)."""
    ext = list(poly.exterior.coords)[:-1]
    verts = list(ext)
    rings = [len(verts)]
    for h in poly.interiors:
        pts = list(h.coords)[:-1]
        verts += pts
        rings.append(len(verts))
    arr = np.array(verts, dtype=np.float64)
    idx = earcut.triangulate_float64(arr, np.array(rings, dtype=np.uint32))
    return [[round(x, 3), round(y, 3)] for x, y in verts], idx.reshape(-1, 3).tolist()


def polys_of(g):
    if g.is_empty:
        return []
    return [g] if g.geom_type == "Polygon" else [p for p in g.geoms if p.geom_type == "Polygon"]


def layer(mat, z, geom):
    out = []
    for p in polys_of(geom):
        if p.area < 0.5:
            continue
        v, t = tri(p)
        out.append(dict(verts=v, tris=t))
    return dict(mat=mat, z=z, polys=out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--centre", required=True)
    ap.add_argument("--blocks", default="A,B,C,D")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    cx, cy = (float(v) for v in a.centre.split(","))
    rnd = random.Random(a.seed)
    foot = {}
    for b in a.blocks.split(","):
        raw = json.load(open(f"{a.dir}/units_{b}_raw.json"))
        sx, sy = SHIFT[b]
        polys = [Polygon([(x + sx - cx, y + sy - cy) for x, y in p]) for p in raw["levels"]["1"]["inside"]]
        foot[b] = unary_union(polys).buffer(0.6)          # outer face of the facade
    allf = unary_union(list(foot.values()))
    minx, miny, maxx, maxy = allf.bounds
    # plate: generous rectangle with chamfered corners
    plate = box(-118, -102, 118, 102)
    lawn = plate
    # road along the north edge, short drive south edge
    road = box(-118, maxy + 20, 118, maxy + 29).intersection(plate)
    sidewalk = box(-118, maxy + 17, 118, maxy + 20).intersection(plate)
    ring = unary_union([f.buffer(3.2) for f in foot.values()]).difference(allf)
    # walkway from the road to A and to the tower line, plus a link between A and B
    ax, ay = foot["A"].centroid.x, foot["A"].centroid.y
    bx, by = foot["B"].centroid.x, foot["B"].centroid.y
    walks = [box(ax - 1.4, ay + 8, ax + 1.4, maxy + 17), box(bx - 1.4, by + 8, bx + 1.4, maxy + 17),
             box(ax + 10, ay - 1.2, bx - 10, ay + 1.2)]
    # a promenade along the tower line (C and D are south of B)
    prom_x = bx
    walks.append(box(prom_x + 14, miny - 4, prom_x + 17.5, by + 8))
    paving = unary_union([ring] + walks).difference(allf).intersection(plate).difference(road).difference(sidewalk)
    plaza = unary_union([f.buffer(1.4) for f in foot.values()]).difference(allf)
    # trees: landscaping, not scatter - street row, plot edge, building corners, promenade
    keep_out = unary_union([allf.buffer(5.0), paving.buffer(1.2), road.buffer(1.0), sidewalk.buffer(0.5)])
    trees = []

    def add(x, y, hmin=7.0, hmax=10.5):
        p = Point(x, y)
        if not plate.buffer(-4).contains(p) or keep_out.contains(p):
            return
        if any((x - t[0]) ** 2 + (y - t[1]) ** 2 < 6.0 ** 2 for t in trees):
            return
        trees.append([round(x, 2), round(y, 2), round(rnd.uniform(hmin, hmax), 2), round(rnd.uniform(2.6, 3.8), 2)])
    xx = -104.0
    while xx < 104:                                   # street trees along the north sidewalk, south side of the road
        trees.append([round(xx, 2), round(maxy + 15.2, 2), round(rnd.uniform(6.5, 8.5), 2), round(rnd.uniform(2.2, 2.8), 2)])
        xx += rnd.uniform(12, 15)
    t = -104.0
    while t < 104:                                    # west and east edge
        add(-108 + rnd.uniform(-2, 2), t + rnd.uniform(-3, 3))
        add(108 + rnd.uniform(-2, 2), t + rnd.uniform(-3, 3))
        t += rnd.uniform(26, 36)
    t = -96.0
    while t < 96:                                     # south edge
        add(t + rnd.uniform(-3, 3), -94 + rnd.uniform(-2, 2))
        t += rnd.uniform(26, 36)
    for f in foot.values():                           # building corners
        x0_, y0_, x1_, y1_ = f.bounds
        for (cxx, cyy, dx, dy) in ((x0_, y0_, -1, -1), (x1_, y0_, 1, -1), (x0_, y1_, -1, 1), (x1_, y1_, 1, 1)):
            add(cxx + dx * 10.5 + rnd.uniform(-1.5, 1.5), cyy + dy * 10.5 + rnd.uniform(-1.5, 1.5), 6.5, 9.0)
    t = miny - 4
    while t < by + 8:                                 # promenade along the tower line
        add(prom_x + 11.0, t + rnd.uniform(-1, 1), 5.5, 7.5)
        add(prom_x + 20.5, t + rnd.uniform(-1, 1), 5.5, 7.5)
        t += rnd.uniform(13, 16)
    inner_plate = plate
    layers = [
        layer("m_lawn", -0.24, lawn.difference(unary_union([paving, plaza, road, sidewalk]).buffer(0.02))),
        layer("m_paving", -0.14, paving),
        layer("m_plaza", -0.12, plaza.difference(paving)),
        layer("m_asphalt", -0.14, road),
        layer("m_plaza", -0.12, sidewalk),
    ]
    out = dict(profile=[[round(y - cy, 2), z] for y, z in PROFILE_MASTER_Y], layers=layers, trees=trees, edge=[[round(x, 2), round(y, 2)] for x, y in list(plate.exterior.coords)[:-1]], haze=700,
               footprints={k: [[round(x, 2), round(y, 2)] for x, y in list(v.exterior.coords)] for k, v in foot.items()})
    json.dump(out, open(a.out, "w"))
    print("trees", len(trees), "plate", [round(v) for v in plate.bounds], "layers", [(l["mat"], len(l["polys"])) for l in layers])


if __name__ == "__main__":
    main()
