"""Add the styled site (ground plate, paving, road, trees) to a block blend and move everything to site coordinates.

blender -b --factory-startup --python build_site.py -- --blend A_ext.blend [--blend B_ext.blend ...] \
    --plan site_plan.json --centre 601,38 --out world.blend

Objects after this script (Blender axes = ArchiCAD axes, origin at the site centre, Z up):
  ext_<B>_<lvl>, roof_<B>   from the block blends (translated by -centre)
  site_ground               flat layers + soil skirt, planar lightmap UV over the whole plate
  site_trees                trunks + foliage blobs (vertex colours are baked later)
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ex_materials as M  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--blend", action="append", required=True)
ap.add_argument("--plan", required=True)
ap.add_argument("--centre", required=True)
ap.add_argument("--out", required=True)
a = ap.parse_args(argv)
cx, cy = (float(v) for v in a.centre.split(","))
plan = json.load(open(a.plan))

# ---- bring in the block objects (append) -------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
for path in a.blend:
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith(("ext_", "roof_", "inwall_", "indoor_", "fur_"))]
    for o in dst.objects:
        if o is not None:
            bpy.context.scene.collection.objects.link(o)
for o in bpy.context.scene.objects:
    o.data.transform(mathutils.Matrix.Translation((-cx, -cy, 0)))


PROF = plan["profile"]


def H(y):
    """Ground height at site y: cosine-eased piecewise profile."""
    if y >= PROF[-1][0]:
        return PROF[-1][1]
    if y <= PROF[0][0]:
        return PROF[0][1]
    for (y0_, z0_), (y1_, z1_) in zip(PROF[:-1], PROF[1:]):
        if y0_ <= y <= y1_:
            t = (y - y0_) / (y1_ - y0_)
            t = 0.5 - 0.5 * math.cos(math.pi * t)
            return z0_ + (z1_ - z0_) * t
    return 0.0


# faces of the block shells that end up below the ground are never seen: drop them (a big saving for the basements)
for o in list(bpy.context.scene.objects):
    if o.name.startswith(("ext_", "roof_")):
        bmx = bmesh.new()
        bmx.from_mesh(o.data)
        dead = [f for f in bmx.faces if f.calc_center_median().z < H(f.calc_center_median().y) - 0.05]
        bmesh.ops.delete(bmx, geom=dead, context="FACES")
        bmesh.ops.delete(bmx, geom=[v for v in bmx.verts if not v.link_faces], context="VERTS")
        bmx.to_mesh(o.data)
        bmx.free()
        print("CULL", o.name, len(dead))


def mat_index(me, name):
    for i, m in enumerate(me.materials):
        if m.name == name:
            return i
    me.materials.append(bpy.data.materials.get(name) or _placeholder(name))
    return len(me.materials) - 1


def _placeholder(name):
    m = bpy.data.materials.new(name)
    return m


# ---- ground ------------------------------------------------------------------------------------------------
xs = [p[0] for p in plan["edge"]]
ys = [p[1] for p in plan["edge"]]
X0, X1, Y0, Y1 = min(xs), max(xs), min(ys), max(ys)
bm = bmesh.new()
uvl = bm.loops.layers.uv.new("LM")
mats = ["m_lawn", "m_paving", "m_plaza", "m_asphalt", "m_soil"]
for layer in plan["layers"]:
    mi = mats.index(layer["mat"])
    z = layer["z"]
    for poly in layer["polys"]:
        vs = [bm.verts.new((x, y, z)) for x, y in poly["verts"]]
        for t in poly["tris"]:
            try:
                f = bm.faces.new([vs[t[0]], vs[t[1]], vs[t[2]]])
            except ValueError:
                continue
            f.material_index = mi
            for lp in f.loops:
                lp[uvl].uv = ((lp.vert.co.x - X0) / (X1 - X0), (lp.vert.co.y - Y0) / (Y1 - Y0))
bmesh.ops.triangulate(bm, faces=bm.faces[:])
# the ground height only depends on y: cut the mesh along y planes every 3.4 m (and at the profile nodes) so it can follow the slope
ycuts = sorted({round(Y0 + 3.4 * i, 3) for i in range(int((Y1 - Y0) / 3.4) + 1)} | {p[0] for p in PROF if Y0 < p[0] < Y1})
for yc in ycuts:
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, yc, 0), plane_no=(0, 1, 0))
bmesh.ops.triangulate(bm, faces=bm.faces[:])
for v in bm.verts:
    v.co.z += H(v.co.y)
uvl = bm.loops.layers.uv["LM"]
for f in bm.faces:
    for lp in f.loops:
        lp[uvl].uv = ((lp.vert.co.x - X0) / (X1 - X0), (lp.vert.co.y - Y0) / (Y1 - Y0))
for f in bm.faces:
    if f.normal.z < -0.5:
        f.normal_flip()
me = bpy.data.meshes.new("site_ground")
bm.to_mesh(me)
bm.free()
for m in mats:
    me.materials.append(_placeholder(m))
g = bpy.data.objects.new("site_ground", me)
bpy.context.scene.collection.objects.link(g)
for p in me.polygons:
    p.use_smooth = False

# ---- detail overlays: copies of the lawn / paving / asphalt faces, 5 cm above, for tiled textures in the browser ------
bmo = bmesh.new()
src = bmesh.new()
src.from_mesh(me)
uvs = src.loops.layers.uv["LM"]
slot = {0: 0, 1: 1, 2: 1, 3: 2}            # lawn -> grass, paving + plaza -> paving, asphalt -> asphalt
uvo = bmo.loops.layers.uv.new("LM")
cola = bmo.loops.layers.float_color.new("Fade")
HX, HY = max(abs(X0), abs(X1)), max(abs(Y0), abs(Y1))
for f in src.faces:
    if f.material_index not in slot:
        continue
    vs = [bmo.verts.new((v.co.x, v.co.y, v.co.z + 0.05)) for v in f.verts]
    try:
        nf = bmo.faces.new(vs)
    except ValueError:
        continue
    nf.material_index = slot[f.material_index]
    for lp, sl in zip(nf.loops, f.loops):
        lp[uvo].uv = sl[uvs].uv
        d = max(abs(lp.vert.co.x) / HX, abs(lp.vert.co.y) / HY)
        t = min(max((d - 0.50) / 0.30, 0.0), 1.0)
        lp[cola] = (1.0, 1.0, 1.0, 1.0 - t * t * (3 - 2 * t))
src.free()
# faces completely in the fade-out zone are dropped
for f in list(bmo.faces):
    if all(lp[cola][3] <= 0.001 for lp in f.loops):
        bmo.faces.remove(f)
mo = bpy.data.meshes.new("site_detail")
bmo.to_mesh(mo)
bmo.free()
for nm in ("d_grass", "d_paving", "d_asphalt"):
    mo.materials.append(_placeholder(nm))
if "Fade" in mo.color_attributes:
    mo.color_attributes.active_color = mo.color_attributes["Fade"]
do = bpy.data.objects.new("site_detail", mo)
bpy.context.scene.collection.objects.link(do)

# ---- haze plane: flat colour far ground (no atlas) ------------------------------------------------------------
hm = bpy.data.meshes.new("site_haze")
Hh = plan.get("haze", 400)
ys_ = sorted({-Hh, Hh} | {p[0] for p in PROF if -Hh < p[0] < Hh} | {float(v) for v in range(-130, 131, 2)})
hm.from_pydata([(sx_, y_, H(y_) - 0.7) for y_ in ys_ for sx_ in (-Hh, Hh)], [],
               [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(ys_) - 1)])
hm.materials.append(_placeholder("m_haze"))
ho = bpy.data.objects.new("site_haze", hm)
bpy.context.scene.collection.objects.link(ho)

# ---- trees: trunk + alpha foliage cards (leaf spray texture) ------------------------------------------------------
rnd = random.Random(11)
bm = bmesh.new()
uvl_t = bm.loops.layers.uv.new("UVMap")
for x, y, h, r in plan["trees"]:
    gz = H(y)
    th = h * 0.5
    tr = 0.16 + r * 0.035
    res = bmesh.ops.create_cone(bm, cap_ends=False, segments=7, radius1=tr * 1.5, radius2=tr * 0.7, depth=th, calc_uvs=False)
    for v in res["verts"]:
        v.co = v.co + mathutils.Vector((x, y, gz + th / 2 - 0.15))
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = 1
    # a few branches
    for k in range(rnd.randint(3, 5)):
        ang = rnd.uniform(0, 2 * math.pi)
        base = mathutils.Vector((x, y, gz + th * rnd.uniform(0.55, 0.95)))
        tip = base + mathutils.Vector((math.cos(ang) * r * 0.8, math.sin(ang) * r * 0.8, th * rnd.uniform(0.15, 0.35)))
        d = tip - base
        c = bmesh.ops.create_cone(bm, cap_ends=False, segments=5, radius1=tr * 0.55, radius2=tr * 0.18, depth=d.length, calc_uvs=False)
        q = d.to_track_quat("Z", "Y")
        for v in c["verts"]:
            v.co = q @ v.co + (base + tip) / 2
        for f in {f for v in c["verts"] for f in v.link_faces}:
            f.material_index = 1
    # crown: foliage cards in an ellipsoid, tilted up/outward
    ccx, ccy, ccz = x, y, gz + th + r * 0.55
    n = int(52 + r * 12)
    for k in range(n):
        while True:
            u = mathutils.Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.8, 1)))
            if u.length <= 1:
                break
        pos = mathutils.Vector((ccx, ccy, ccz)) + mathutils.Vector((u.x * r * 1.15, u.y * r * 1.15, u.z * r * 1.0))
        size = rnd.uniform(1.7, 2.7) * (0.8 + r * 0.08)
        out = mathutils.Vector((pos.x - ccx, pos.y - ccy, 0.0))
        if out.length < 1e-3:
            out = mathutils.Vector((1, 0, 0))
        out.normalize()
        nrm = (out * rnd.uniform(0.2, 0.7) + mathutils.Vector((0, 0, rnd.uniform(0.7, 1.0)))).normalized()
        q = nrm.to_track_quat("Z", "Y")
        rot = mathutils.Matrix.Rotation(rnd.uniform(0, 2 * math.pi), 3, "Z")
        verts = []
        for (ux, uy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            lv = mathutils.Vector((ux * size / 2, uy * size / 2, 0))
            verts.append(bm.verts.new(pos + q @ (rot @ lv)))
        f = bm.faces.new(verts)
        f.material_index = 0
        for lp, (ux, uy) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            lp[uvl_t].uv = (ux, uy)
tm = bpy.data.meshes.new("site_trees")
bm.to_mesh(tm)
bm.free()
tm.materials.append(_placeholder("m_leaf"))
tm.materials.append(_placeholder("m_bark"))
t = bpy.data.objects.new("site_trees", tm)
bpy.context.scene.collection.objects.link(t)
print("OBJECTS", sorted(o.name for o in bpy.context.scene.objects))
bpy.ops.wm.save_as_mainfile(filepath=a.out)
