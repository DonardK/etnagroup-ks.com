"""Velora Residence demo model: geometry from plan.json (ATARA's typical floor plans), Cycles bake, GLB export.

Blender 5.1 headless:
  powershell -File ../explorer/run_blender.ps1 -Script velora_build.py -Log out/build.log -Threads 6 -ScriptArgs "--out <dir> [--preview] [--samples 128]"

Writes into --out:
  velora_day_raw.glb      exterior (ext_V_0..8, roof_V, site, unit_6xx pick volumes), baked unlit atlases + PBR glass
  velora_int6_raw.glb     dollhouse interior of the clickable floor (origin at that floor level)
  velora_units.json       unit geometry for the web JSON (glTF space: metres, +Y up, north = -Z)
  preview.png             (with --preview) a quick Eevee-free Cycles still from the hero camera, no bake/export

Every number that is not in plan.json is an ASSUMPTION listed in ASSUMPTIONS below and in the demo's assumptions list.
"""
import argparse
import json
import math
import os
import random
import sys

import bmesh
import bpy
import mathutils
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
# shapely is not bundled with Blender: uv pip install --python 3.13 --target .pylib shapely (then delete .pylib/numpy*)
sys.path.append(os.path.join(HERE, ".pylib"))
import shapely  # noqa: E402
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "explorer"))
import ex_bake as K  # noqa: E402
import ex_materials as M  # noqa: E402

# the Elsa asset library moved from Desktop\3D_Apartments; point the shared helpers at it without editing them
ASSET_ROOT = "C:/Users/donar/Documents/DesktopFolder/CursorPrograms/3D_Apartments/assets/"
M.TEX = ASSET_ROOT + "textures/"
K.HDRI = {k: ASSET_ROOT + "hdri/" + os.path.basename(v) for k, v in K.HDRI.items()}

ASSUMPTIONS = {
    "base_height": 9.0,        # ground + 2 podium levels (listings: "ground floor, 2 podium levels"), heights read off the render
    "ground_height": 4.0,
    "floor_height": 3.3,       # residential floor to floor
    "slab": 0.3,
    "floors": 8,               # residential floors 1..8 (listings: 8 residential floors); plan 2/4/6 for even, 3/5/7 for odd
    "click_floor": 6,          # the clickable typical floor (plan 2/4/6 layout -> units 601..608)
    "parapet": 1.1,
    "roof_parapet": 1.2,
    "sea_side": "west",        # listings: "between the waterfront and the boulevard"; access road is east on the plan
}

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--plan", default=os.path.join(HERE, "plan.json"))
ap.add_argument("--samples", type=int, default=128)
ap.add_argument("--res", type=int, default=2048)
ap.add_argument("--site-res", type=int, default=2048)
ap.add_argument("--int-res", type=int, default=2048)
ap.add_argument("--az", type=float, default=235.0)
ap.add_argument("--el", type=float, default=42.0)
ap.add_argument("--preview", action="store_true")
ap.add_argument("--cam", default="62,70,24,0,0,17")   # x,y,z position, x,y,z target (Blender space)
ap.add_argument("--poster", action="store_true")
a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
os.makedirs(a.out, exist_ok=True)
random.seed(7)

P = json.load(open(a.plan))
A = ASSUMPTIONS
ENV = Polygon(P["plan246"]["envelope"]).buffer(0)
CORE = unary_union([Polygon(c) for c in P["core"]]).buffer(0)


def lvl_z(n):
    """Floor finish level of residential floor n (1..8); 0 = ground."""
    return 0.0 if n == 0 else A["base_height"] + (n - 1) * A["floor_height"]


ROOF_Z = lvl_z(A["floors"]) + A["floor_height"]

# ------------------------------------------------------------------------------------------------ scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = "METRIC"


def mat(name, color, rough=0.6, metal=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    m.diffuse_color = (*color, 1)
    return m


def real(name):
    """Real PBR material from the Elsa library (Poly Haven textures), else a plain colour."""
    try:
        return M.get(name)
    except Exception as e:  # noqa: BLE001
        print("material fallback", name, e)
        return mat(name, (0.8, 0.8, 0.8))


MAT = {
    "white": mat("m_velora_white", (0.86, 0.85, 0.82), 0.55),
    "warm": mat("m_velora_warm", (0.80, 0.76, 0.70), 0.6),
    "fin": mat("m_flat_fin", (0.86, 0.85, 0.82), 0.45),     # small parts: PBR, not baked (keeps the atlas for big surfaces)
    "brass": mat("m_velora_brass", (0.62, 0.48, 0.26), 0.35, 0.8),
    "green": mat("m_velora_green", (0.07, 0.16, 0.05), 0.8),
    "shrub": mat("m_flat_shrub", (0.10, 0.20, 0.07), 0.85),
    "trunk": mat("m_velora_trunk", (0.30, 0.24, 0.17), 0.9),
    "cap": mat("m_cap_dark", (0.10, 0.10, 0.11), 0.9),
    "oak": real("m_wood"),
    "stone": real("m_stone"),
    "paving": real("m_paving"),
    "asphalt": real("m_asphalt"),
    "lawn": real("m_lawn"),
    "sand": mat("m_velora_sand", (0.78, 0.70, 0.55), 0.9),
    "ctx": mat("m_velora_ctx", (0.80, 0.81, 0.82), 0.5),
    "glass": real("glass_win"),
    "water": mat("glass_water", (0.03, 0.18, 0.22), 0.05),
    "pool": mat("glass_pool", (0.10, 0.55, 0.62), 0.05),
    "flat": mat("m_flat", (0.62, 0.60, 0.57), 1.0),
    "deck": mat("m_velora_deck", (0.74, 0.71, 0.66), 0.7),
}


# ------------------------------------------------------------------------------------------------ mesh builders
class Builder:
    """Collects faces into one bmesh with material slots."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def face(self, pts, m):
        vs = [self.bm.verts.new(p) for p in pts]
        try:
            f = self.bm.faces.new(vs)
            f.material_index = self.mi(m)
            return f
        except ValueError:
            return None

    def cap(self, poly, z, m, up=True):
        """Polygon (with holes) at height z, triangulated."""
        for t in shapely.constrained_delaunay_triangles(poly).geoms:
            c = list(t.exterior.coords)[:3]
            if Polygon(c).area < 1e-6:
                continue
            ccw = Polygon(c).exterior.is_ccw
            if ccw != up:
                c = c[::-1]
            self.face([(x, y, z) for x, y in c], m)

    def walls(self, ring_coords, z0, z1, m, outward_ccw=True):
        pts = list(ring_coords)
        if pts[0] == pts[-1]:
            pts = pts[:-1]
        ccw = Polygon(pts).exterior.is_ccw
        if ccw != outward_ccw:
            pts = pts[::-1]
        for i in range(len(pts)):
            (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
            self.face([(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], m)

    def prism(self, poly, z0, z1, m, top=None, bottom=True, top_cap=True):
        polys = poly.geoms if isinstance(poly, MultiPolygon) else [poly]
        for p in polys:
            if p.is_empty or p.area < 1e-4:
                continue
            if top_cap:
                self.cap(p, z1, top or m, up=True)
            if bottom:
                self.cap(p, z0, m, up=False)
            self.walls(p.exterior.coords, z0, z1, m, outward_ccw=True)
            for h in p.interiors:
                self.walls(h.coords, z0, z1, m, outward_ccw=False)

    def boxp(self, p0, p1, depth, z0, z1, m, out=(0, 0)):
        """Box along segment p0-p1, `depth` towards the inside (left of p0->p1 for a ccw ring), shifted by out."""
        (x0, y0), (x1, y1) = p0, p1
        dx, dy = x1 - x0, y1 - y0
        L = math.hypot(dx, dy)
        if L < 1e-3:
            return
        nx, ny = -dy / L, dx / L   # inward for ccw
        ox, oy = out
        q = [(x0 + ox, y0 + oy), (x1 + ox, y1 + oy), (x1 + ox + nx * depth, y1 + oy + ny * depth), (x0 + ox + nx * depth, y0 + oy + ny * depth)]
        self.prism(Polygon(q).buffer(0), z0, z1, m)

    def obj(self, parent=None, coll=None):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-4)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        o = bpy.data.objects.new(self.name, me)
        (coll or sc.collection).objects.link(o)
        if parent:
            o.parent = parent
        return o


def rounded(poly, r):
    return poly.buffer(-r, join_style=1).buffer(r, join_style=1)


def plate(n):
    """Slab outline of residential floor n: envelope + that plan's balconies, corners rounded like the renders."""
    key = "plan246" if n % 2 == 0 else "plan357"
    bals = [Polygon(b["poly"]).buffer(0) for b in P[key]["balconies"]]
    u = unary_union([ENV.buffer(0.05, join_style=2)] + [b.buffer(0.12, join_style=2) for b in bals])
    u = u.buffer(0.25, join_style=2).buffer(-0.25, join_style=2)
    return rounded(u, 1.1), bals


def facade(B, n, z0, z1):
    """Glazed facade on the envelope: floor-to-ceiling glass panels with white fins, solid at the core and corners."""
    ring = list(ENV.exterior.coords)[:-1]
    if not Polygon(ring).exterior.is_ccw:
        ring = ring[::-1]
    core_zone = CORE.buffer(1.2)
    for i in range(len(ring)):
        p0, p1 = ring[i], ring[(i + 1) % len(ring)]
        L = math.dist(p0, p1)
        k = max(1, round(L / 2.1))
        for j in range(k):
            t0, t1 = j / k, (j + 1) / k
            q0 = (p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0)
            q1 = (p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1)
            mid = Point((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2)
            solid = L < 1.2 or core_zone.contains(mid) or (k >= 5 and j % 6 == 5)
            if solid:
                B.boxp(q0, q1, 0.28, z0, z1, MAT["white"])
            else:
                # glass set back 0.15 m, spandrel-free floor-to-ceiling, a thin sill/head in white
                dx, dy = q1[0] - q0[0], q1[1] - q0[1]
                Ls = math.hypot(dx, dy)
                nx, ny = -dy / Ls * 0.15, dx / Ls * 0.15
                g0, g1 = (q0[0] + nx, q0[1] + ny), (q1[0] + nx, q1[1] + ny)
                B.face([(g0[0], g0[1], z0), (g1[0], g1[1], z0), (g1[0], g1[1], z1), (g0[0], g0[1], z1)], MAT["glass"])
                B.boxp(q0, q1, 0.28, z1 - 0.12, z1, MAT["fin"])
            # fin at the panel start
            dx, dy = q1[0] - q0[0], q1[1] - q0[1]
            Ls = math.hypot(dx, dy)
            ux, uy = dx / Ls, dy / Ls
            f0 = (q0[0] - ux * 0.05, q0[1] - uy * 0.05)
            f1 = (q0[0] + ux * 0.05, q0[1] + uy * 0.05)
            B.boxp(f0, f1, 0.3, z0, z1, MAT["fin"], out=(uy * 0.12, -ux * 0.12))


def bush(B, x, y, z, s=0.55):
    """Low-poly planter shrub."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)
    for v in bm.verts:
        v.co.z *= 0.7
        v.co += mathutils.Vector((random.uniform(-.06, .06), random.uniform(-.06, .06), random.uniform(-.06, .06)))
    for f in bm.faces:
        B.face([(v.co.x + x, v.co.y + y, v.co.z + z + s * 0.5) for v in f.verts], MAT["shrub"])
    bm.free()


def palm(B, x, y, z, h=None, seed=0):
    rnd = random.Random(seed)
    h = h or rnd.uniform(6.0, 9.0)
    lean = (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6))
    seg = 6
    rings = []
    for i in range(seg + 1):
        t = i / seg
        cx, cy, cz = x + lean[0] * t * t, y + lean[1] * t * t, z + h * t
        r = 0.17 - 0.06 * t
        rings.append([(cx + r * math.cos(k * math.pi / 3), cy + r * math.sin(k * math.pi / 3), cz) for k in range(6)])
    for i in range(seg):
        for k in range(6):
            a0, a1, b0, b1 = rings[i][k], rings[i][(k + 1) % 6], rings[i + 1][k], rings[i + 1][(k + 1) % 6]
            B.face([a0, a1, b1, b0], MAT["trunk"])
    top = (x + lean[0], y + lean[1], z + h)
    for f in range(15):
        ang = f / 15 * 2 * math.pi + rnd.uniform(-.2, .2)
        L = rnd.uniform(2.6, 3.6)
        droop = rnd.uniform(1.4, 2.4)
        pts = []
        for s_ in range(7):
            t = s_ / 6
            d = L * t
            px, py = top[0] + math.cos(ang) * d, top[1] + math.sin(ang) * d
            pz = top[2] + 0.6 * t - droop * t * t
            w = 0.32 * math.sin(math.pi * min(1, t * 1.1 + 0.05))
            nx, ny = -math.sin(ang) * w, math.cos(ang) * w
            pts.append(((px + nx, py + ny, pz), (px - nx, py - ny, pz)))
        for s_ in range(6):
            (l0, r0), (l1, r1) = pts[s_], pts[s_ + 1]
            B.face([l0, r0, r1, l1], MAT["green"])


# ------------------------------------------------------------------------------------------------ building
building = []   # (obj, kind) for the bake


def base_level():
    B = Builder("ext_V_0")
    gz = A["ground_height"]
    top = A["base_height"]
    # ground: recessed glass lobby + slim columns (render: tall colonnade, glass behind)
    lobby = ENV.buffer(-1.8, join_style=2)
    B.prism(lobby, 0.0, gz, MAT["white"], bottom=False, top_cap=False)
    B.cap(ENV.difference(lobby), gz, MAT["white"], up=False)   # soffit of the podium overhang above the colonnade
    for p in (lobby.geoms if isinstance(lobby, MultiPolygon) else [lobby]):
        pts = list(p.exterior.coords)
        for i in range(len(pts) - 1):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            L = math.dist(pts[i], pts[i + 1])
            k = max(1, int(L / 2.2))
            for j in range(k):
                if j % 3 == 2:
                    continue
                t0, t1 = j / k, (j + 1) / k
                q0 = (x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0)
                q1 = (x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1)
                dx, dy = q1[0] - q0[0], q1[1] - q0[1]
                Ls = math.hypot(dx, dy)
                nx, ny = dy / Ls * 0.03, -dx / Ls * 0.03
                B.face([(q0[0] + nx, q0[1] + ny, 0.05), (q1[0] + nx, q1[1] + ny, 0.05), (q1[0] + nx, q1[1] + ny, gz - 0.1), (q0[0] + nx, q0[1] + ny, gz - 0.1)], MAT["glass"])
    ext = list(ENV.buffer(-0.5, join_style=2).exterior.coords)[:-1]
    for i in range(len(ext)):
        (x0, y0), (x1, y1) = ext[i], ext[(i + 1) % len(ext)]
        L = math.dist(ext[i], ext[(i + 1) % len(ext)])
        for j in range(max(1, int(L / 6.0)) + 1):
            t = j / max(1, int(L / 6.0))
            cx, cy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            B.prism(Point(cx, cy).buffer(0.28, 8), 0.0, gz, MAT["fin"], bottom=False, top_cap=False)
    # podium: solid white volume wrapped in horizontal louvres
    B.prism(ENV, gz, top - A["slab"], MAT["white"], bottom=False, top_cap=False)
    lv = ENV.buffer(0.35, join_style=2)
    z = gz + 0.25
    while z < top - A["slab"] - 0.2:
        B.prism(lv.difference(ENV.buffer(0.25, join_style=2)), z, z + 0.07, MAT["fin"])
        z += 0.32
    # podium roof band (thick white slab of the first residential floor sits on it)
    return B.obj()


def residential(n):
    B = Builder(f"ext_V_{n}")
    z0 = lvl_z(n)
    pl, bals = plate(n)
    s = A["slab"]
    # slab: white edge + soffit, flat (unbaked) top inside the envelope, baked top on the balconies
    B.walls(pl.exterior.coords, z0 - s, z0, MAT["white"])
    out = pl.difference(ENV)
    B.cap(out, z0, MAT["deck"])
    B.cap(out, z0 - s, MAT["white"], up=False)
    inside = pl.intersection(ENV)
    B.cap(inside, z0, MAT["flat"])
    B.cap(inside, z0 - s, MAT["flat"], up=False)
    # balcony parapets: solid white rounded band along the plate edge, outside the envelope
    band = pl.difference(pl.buffer(-0.16, join_style=1)).difference(ENV.buffer(0.1, join_style=2))
    B.prism(band, z0, z0 + A["parapet"], MAT["white"])
    # glass top rail look: a slim brass-free cap
    B.prism(band, z0 + A["parapet"], z0 + A["parapet"] + 0.04, MAT["fin"])
    # planters with shrubs at the far end of each balcony
    for b in bals:
        c = b.centroid
        far = max(list(b.exterior.coords), key=lambda p: Point(p).distance(ENV))
        fx, fy = (far[0] * 0.7 + c.x * 0.3), (far[1] * 0.7 + c.y * 0.3)
        if pl.buffer(-0.5).contains(Point(fx, fy)):
            B.prism(Point(fx, fy).buffer(0.45, 6), z0, z0 + 0.5, MAT["fin"])
            bush(B, fx, fy, z0 + 0.35, 0.5)
    facade(B, n, z0, z0 + A["floor_height"] - s)
    return B.obj()


def roof():
    B = Builder("roof_V")
    z0 = ROOF_Z
    pl, _ = plate(A["floors"])
    s = A["slab"]
    B.walls(pl.exterior.coords, z0 - s, z0, MAT["white"])
    B.cap(pl, z0, MAT["stone"])
    B.cap(pl.difference(ENV), z0 - s, MAT["white"], up=False)
    B.cap(pl.intersection(ENV), z0 - s, MAT["flat"], up=False)
    band = pl.difference(pl.buffer(-0.2, join_style=1))
    B.prism(band, z0, z0 + A["roof_parapet"], MAT["white"])
    minx, miny, maxx, maxy = ENV.bounds
    # pool deck on the west (sea) half, pergola on the east half (listings: rooftop pool, outdoor cinema under a pergola)
    pool = box(minx + 4, miny + 6, minx + 17, maxy - 6).intersection(ENV.buffer(-3))
    B.prism(pool.buffer(0.6, join_style=2), z0, z0 + 0.35, MAT["white"])
    pv = Builder("roof_V_pool")
    pv.cap(pool, z0 + 0.25, MAT["pool"])
    core = CORE.buffer(0.2, join_style=2)
    B.prism(core, z0, z0 + 3.2, MAT["white"])
    px0, px1 = maxx - 16, maxx - 3
    py0, py1 = miny + 5, maxy - 5
    for x in np.linspace(px0, px1, 4):
        for y in (py0, py1):
            B.prism(box(x - 0.15, y - 0.15, x + 0.15, y + 0.15), z0, z0 + 3.0, MAT["white"])
    for y in np.linspace(py0, py1, 14):
        B.prism(box(px0, y - 0.06, px1, y + 0.06), z0 + 2.85, z0 + 3.05, MAT["oak"])
    # sign: VELORA letters on the east parapet, facing the access road (render: lettering on the roof edge)
    return B.obj(), pv.obj()


def sign():
    cu = bpy.data.curves.new("sign", "FONT")
    cu.body = "VELORA"
    cu.size = 2.4
    cu.extrude = 0.08
    cu.align_x = "CENTER"
    o = bpy.data.objects.new("roof_V_sign", cu)
    sc.collection.objects.link(o)
    minx, miny, maxx, maxy = ENV.bounds
    o.location = (maxx + 0.25, (miny + maxy) / 2, ROOF_Z + A["roof_parapet"] + 0.15)
    o.rotation_euler = (math.radians(90), 0, math.radians(90))
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    # bake position/rotation into the vertices and leave an identity transform, so no later step applies it twice
    o.data.transform(o.matrix_basis)
    o.matrix_basis.identity()
    o.data.materials.clear()
    o.data.materials.append(MAT["brass"])
    return o


def roof_palms():
    B = Builder("roof_V_palms")
    pl, _ = plate(A["floors"])
    ring = pl.buffer(-1.2).exterior
    for i in range(9):
        p = ring.interpolate(i / 9, normalized=True)
        palm(B, p.x, p.y, ROOF_Z + 0.4, h=random.uniform(3.0, 4.5), seed=100 + i)
    return B.obj()


def site():
    B = Builder("site_ground")
    minx, miny, maxx, maxy = ENV.bounds
    W = box(-75, -150, 160, 150)
    plaza = ENV.buffer(8, join_style=2).buffer(-2, join_style=1)
    road = box(maxx + 9, -150, maxx + 17, 150)
    sand = box(-75, -150, -62, 150)
    lawn = W.difference(unary_union([plaza, road, sand]))
    B.cap(lawn, 0.0, MAT["lawn"])
    B.cap(plaza.difference(road), 0.02, MAT["paving"])
    B.cap(road.intersection(W), 0.01, MAT["asphalt"])
    B.cap(sand, 0.0, MAT["sand"])
    # no neighbour massing: plain boxes blocked and distracted from the building (Donard, 2026-12-20)
    g = B.obj()
    T = Builder("site_trees")
    pts = [(maxx + 7.5, y) for y in np.arange(-100, 101, 11)] + [(maxx + 18.5, y) for y in np.arange(-95, 96, 13)]
    pts += [(-60, y) for y in np.arange(-110, 111, 15)]
    pts += [(x, miny - 6.5) for x in np.arange(minx - 4, maxx + 4, 9)]
    for i, (x, y) in enumerate(pts):
        palm(T, x, y, 0.0, seed=i)
    t = T.obj()
    Wt = Builder("site_water")
    Wt.cap(box(-400, -400, -75, 400), -0.35, MAT["water"])
    w = Wt.obj()
    return g, t, w


def picks():
    """Hidden pick volumes for the clickable floor: unit interior + its balconies, floor to ceiling."""
    n = A["click_floor"]
    key = "plan246" if n % 2 == 0 else "plan357"
    z0 = lvl_z(n)
    out = {}
    for k, u in P[key]["units"].items():
        poly = Polygon(u["poly"]).buffer(0)
        bals = [Polygon(b["poly"]).buffer(0) for b in P[key]["balconies"] if b["unit"] == k]
        shape = unary_union([poly.buffer(0.15, join_style=2)] + [b.buffer(0.2, join_style=2) for b in bals]).buffer(-0.05, join_style=2)
        if isinstance(shape, MultiPolygon):
            shape = max(shape.geoms, key=lambda p: p.area)
        shape = shape.simplify(0.05)
        B = Builder(f"unit_{n}{k}")
        B.prism(shape, z0 + 0.02, z0 + 2.9, MAT["flat"])
        o = B.obj()
        out[f"{n}{k}"] = (o, poly, bals)
    return out


def interior(n):
    """Dollhouse interior of floor n: oak floors per unit, stone corridor, party walls cut at 2.9 m with dark caps.
    Partitions inside the units are NOT drawn: the plans show no room layout."""
    key = "plan246" if n % 2 == 0 else "plan357"
    z0 = 0.0   # exported with the origin at the floor level
    B = Builder(f"int_V_{n}")
    inner = ENV.buffer(-0.28, join_style=2)
    B.cap(inner, z0 + 0.01, MAT["stone"])
    walls = []
    for k, u in P[key]["units"].items():
        poly = Polygon(u["poly"]).buffer(0)
        B.cap(poly.buffer(-0.06), z0 + 0.02, MAT["oak"])
        walls.append(poly.buffer(0.07, join_style=2).difference(poly.buffer(-0.07, join_style=2)))
    for b in P[key]["balconies"]:
        B.cap(Polygon(b["poly"]).buffer(-0.2), z0 + 0.02, MAT["stone"])
    ww = unary_union(walls).intersection(inner)
    B.prism(ww, z0, z0 + 2.9, MAT["white"], top=MAT["cap"], bottom=False)
    B.prism(CORE.buffer(0.15).difference(CORE.buffer(-0.15)).intersection(inner), z0, z0 + 2.9, MAT["white"], top=MAT["cap"], bottom=False)
    return B.obj()


# ------------------------------------------------------------------------------------------------ build all
ext = [base_level()] + [residential(n) for n in range(1, A["floors"] + 1)]
roof_o, pool_o = roof()
sign_o = sign()
rpalms = roof_palms()
ground, trees, water = site()
pk = picks()
bpy.context.view_layer.update()
for o in [pool_o, sign_o, rpalms]:
    mw = o.matrix_world.copy()   # keep the world position: a bare parent assignment moved the sign ~40 m off the roof
    o.parent = roof_o
    o.matrix_world = mw

print("TRIS", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.objects if o.type == "MESH"})

# ------------------------------------------------------------------------------------------------ lighting
K.setup_cycles(a.samples)
K.set_world("day", a.az, a.el)

if a.preview:
    cam_d = bpy.data.cameras.new("cam")
    cam_d.lens = 30
    cam_d.clip_end = 3000
    cam = bpy.data.objects.new("cam", cam_d)
    sc.collection.objects.link(cam)
    c = [float(v) for v in a.cam.split(",")]
    cam.location = c[:3]
    d = mathutils.Vector(c[3:]) - mathutils.Vector(c[:3])
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    for o in pk.values():
        o[0].hide_render = True
    poster = a.poster     # loading poster of the explorer: same view as its start camera
    sc.render.resolution_x, sc.render.resolution_y = (1600, 1000) if poster else (1400, 900)
    sc.cycles.samples = 256 if poster else 64
    sc.cycles.use_denoising = True
    sc.render.filepath = os.path.join(a.out, "poster.png" if poster else "preview.png")
    print("WORLD", sc.world and sc.world.name, [n.type for n in sc.world.node_tree.nodes] if sc.world else None,
          "film_transparent", sc.render.film_transparent, "view", sc.view_settings.view_transform, "exposure", sc.view_settings.exposure)
    bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(sc.render.filepath)
    px = np.empty(r.size[0] * r.size[1] * 4, dtype=np.float32)
    r.pixels.foreach_get(px)
    print("PREVIEW", sc.render.filepath, "mean rgb", px.reshape(-1, 4)[:, :3].mean(axis=0))
    sys.exit(0)

# ------------------------------------------------------------------------------------------------ bake
def unwrap_tight(objs, res, margin_px=3):
    """ex_bake.unwrap_group with tighter packing (concave shapes, fractional margin): the Velora shell has thousands of
    small islands and the per-island ADD margin wasted most of the atlas. Returns metres per texel."""
    parts = []
    for i, o in enumerate(objs):
        c = o.copy()
        c.data = o.data.copy()
        sc.collection.objects.link(c)
        at = c.data.attributes.new("part", "INT", "FACE")
        for k in range(len(c.data.polygons)):
            at.data[k].value = i
        parts.append(c)
    bpy.ops.object.select_all(action="DESELECT")
    for c in parts:
        c.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    j = bpy.context.active_object
    me = j.data
    uv = me.uv_layers.new(name="LM")
    me.uv_layers.active = uv
    area = sum(p_.area for p_ in me.polygons)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", shape_method="CONCAVE", margin=margin_px / res)
    bpy.ops.object.mode_set(mode="OBJECT")
    uvl = me.uv_layers["LM"]
    uva = 0.0
    for p_ in me.polygons:
        co = [uvl.data[li].uv for li in p_.loop_indices]
        uva += abs(sum(co[k].x * co[(k + 1) % len(co)].y - co[(k + 1) % len(co)].x * co[k].y for k in range(len(co)))) / 2
    mpt = math.sqrt(area / max(uva, 1e-9)) / res
    print("UNWRAP faces", len(me.polygons), "area m2", round(area, 1), "uv fill", round(uva, 3), "m/texel", round(mpt, 4))
    for i, o in enumerate(objs):
        bm = bmesh.new()
        bm.from_mesh(me)
        lay = bm.faces.layers.int.get("part")
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] != i], context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        nm = bpy.data.meshes.new(o.name + "_lm")
        bm.to_mesh(nm)
        bm.free()
        for mt in me.materials:
            nm.materials.append(mt)
        o.data = nm
        if "part" in nm.attributes:
            nm.attributes.remove(nm.attributes["part"])
        nm.uv_layers.active = nm.uv_layers["LM"]
    bpy.data.objects.remove(j, do_unlink=True)
    return mpt


for o in pk.values():
    o[0].hide_render = True
int_o = interior(A["click_floor"])
int_o.location.z = lvl_z(A["click_floor"])
int_o.hide_render = True

baked_ext = []
glass_parts = {}
for o in ext + [roof_o]:
    b, g = K.split_glass(o)
    baked_ext.append(b)
    if g:
        g.parent = o.parent
        glass_parts[o.name] = g
# keep sign and roof palms as their own baked parts
baked_ext += [sign_o]
mpt = unwrap_tight(baked_ext, a.res)
img = bpy.data.images.new("bk_velora0_day", a.res, a.res, alpha=False, float_buffer=True)
img.colorspace_settings.name = "Linear Rec.709"
K.bake_group(baked_ext, img, margin=6, samples=a.samples)
png_ext = os.path.join(a.out, "bk_velora0_day.png")
K.save_display(img, png_ext)
print("BAKED ext", png_ext, "m/texel", mpt)

site_parts = [ground]
unwrap_tight(site_parts, a.site_res)
simg = bpy.data.images.new("bk_velora_site_day", a.site_res, a.site_res, alpha=False, float_buffer=True)
simg.colorspace_settings.name = "Linear Rec.709"
K.bake_group(site_parts, simg, margin=6, samples=max(64, a.samples // 2))
png_site = os.path.join(a.out, "bk_velora_site_day.png")
K.save_display(simg, png_site)
print("BAKED site", png_site)

leaf_parts = [trees, rpalms]
unwrap_tight(leaf_parts, 1024)
limg = bpy.data.images.new("bk_leaf_day", 1024, 1024, alpha=False, float_buffer=True)
limg.colorspace_settings.name = "Linear Rec.709"
K.bake_group(leaf_parts, limg, margin=4, samples=max(64, a.samples // 2))
png_leaf = os.path.join(a.out, "bk_leaf_day.png")
K.save_display(limg, png_leaf)
print("BAKED palms", png_leaf)

# interior: floors above the clickable one and the roof do not cast light onto it (dollhouse view is open)
int_o.hide_render = False
hide = [o for o in ext if int(o.name.split("_")[-1]) > A["click_floor"]] + [roof_o, sign_o, rpalms, pool_o]
for o in hide:
    o.hide_render = True
for g in glass_parts.values():
    g.hide_render = True
unwrap_tight([int_o], a.int_res)
iimg = bpy.data.images.new("bk_velora_int_day", a.int_res, a.int_res, alpha=False, float_buffer=True)
iimg.colorspace_settings.name = "Linear Rec.709"
K.bake_group([int_o], iimg, margin=6, samples=a.samples)
png_int = os.path.join(a.out, "bk_velora_int6_day.png")
K.save_display(iimg, png_int)
for o in hide:
    o.hide_render = False
print("BAKED interior", png_int)


# ------------------------------------------------------------------------------------------------ export
def to_unlit(objs, name, png):
    um = K.unlit_material(name, png)
    for o in objs:
        me = o.data
        for p in me.polygons:
            p.material_index = 0
        me.materials.clear()
        me.materials.append(um)
        for uv in list(me.uv_layers):
            if uv.name != "LM":
                me.uv_layers.remove(uv)


to_unlit(baked_ext, "bk_velora0", png_ext)
to_unlit([ground], "bk_velora_site", png_site)
to_unlit([trees, rpalms], "bk_leaf", png_leaf)
for name, g in glass_parts.items():
    g.parent = bpy.data.objects[name]
    for uv in list(g.data.uv_layers):
        g.data.uv_layers.remove(uv)
for o in (water, pool_o):
    for uv in list(o.data.uv_layers):
        o.data.uv_layers.remove(uv)

site_root = bpy.data.objects.new("site", None)
sc.collection.objects.link(site_root)
for o in (ground, trees, water):
    o.parent = site_root

# unit geometry for the web JSON, in glTF space: (x, y, z)_blender -> (x, z, -y)
gl = lambda x, y, z: [round(x, 3), round(z, 3), round(-y, 3)]
n = A["click_floor"]
z0 = lvl_z(n)
units = {}
for uid, (o, poly, bals) in pk.items():
    minx, miny, maxx, maxy = poly.bounds
    c = poly.representative_point()
    bal = None
    if bals:
        bb = max(bals, key=lambda b: b.area)
        bc = bb.representative_point()
        dx, dy = bc.x - c.x, bc.y - c.y
        L = math.hypot(dx, dy) or 1
        bal = {"pos": gl(bc.x, bc.y, z0 + 1.55), "dir": [round(dx / L, 3), 0, round(-dy / L, 3)]}
    allp = unary_union([poly] + bals)
    ax0, ay0, ax1, ay1 = allp.bounds
    units[uid] = {"center": gl(c.x, c.y, z0 + 1.4), "bbox": [gl(ax0, ay1, z0), gl(ax1, ay0, z0 + 2.9)],
                  "balcony": bal, "plan_xy": [round(c.x, 2), round(c.y, 2)],
                  "facing": None}
    # facing: outward directions of the envelope edges the unit touches (for the view label)
    dirs = []
    for (vx, vy, name) in ((0, 1, "N"), (1, 0, "E"), (0, -1, "S"), (-1, 0, "W")):
        probe = Point(c.x + vx * 40, c.y + vy * 40)
        line = shapely.LineString([(c.x, c.y), (probe.x, probe.y)])
        hit = [u2 for k2, u2 in P["plan246"]["units"].items() if f"{n}{k2}" != uid and Polygon(u2["poly"]).buffer(0).intersects(line)]
        if not hit and not CORE.intersects(line):
            dirs.append(name)
    units[uid]["facing"] = dirs
json.dump({"floor": n, "floor_y": round(z0, 3), "roof_y": round(ROOF_Z, 3), "units": units, "assumptions": A,
           "north": [0, -1]}, open(os.path.join(a.out, "velora_units.json"), "w"), indent=1)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, "velora_day.blend"))
# interior file alone, origin at its floor
int_o.location.z = 0
for o in sc.objects:
    o.select_set(False)


def export(path, sel=None):
    kw = dict(filepath=path, export_format="GLB", export_image_format="AUTO", export_texcoords=True, export_normals=True,
              export_materials="EXPORT", export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
              export_vertex_color="NONE")
    if sel is not None:
        for o in sc.objects:
            o.select_set(o in sel)
        kw["use_selection"] = True
    bpy.ops.export_scene.gltf(**kw)


to_unlit([int_o], "bk_velora_int", png_int)
export(os.path.join(a.out, "velora_int6_raw.glb"), [int_o])
bpy.data.objects.remove(int_o, do_unlink=True)
for o in list(sc.objects):
    if o.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(o, do_unlink=True)
export(os.path.join(a.out, "velora_day_raw.glb"))
print("EXPORTED", a.out)
