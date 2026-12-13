"""Stage 2 of the Elsa explorer pipeline: assemble the exterior shell of one block from the imported ArchiCAD FBX.

blender -b --factory-startup --threads 4 --python build_ext.py -- \
    --blend A_import.blend --classes classes_A.json --elements elements_A.json --block A \
    --box 840,55,895,85 --out A_ext.blend

What it does (all coordinates go to ArchiCAD master metres with ex_place.PLACE, Z up; the final centring happens in the
export stage)
  * keeps only this block's wall/column/slab/window/door objects, drops furniture and everything else
  * joins them per level into  ext_<B>_<lvl>  (facade walls, columns, outer doors, window glass, slabs) and  roof_<B>
  * replaces the flat ArchiCAD colours by a small set of named PBR materials (m_render, m_brick, ...)
  * adds window frames, door frames and balcony railings (the FBX has panes only, no frames or railings)
  * removes faces that look down (never seen from a camera above the ground)
  * keeps the interior parts (partitions, inner doors, furniture) in collections int_<B>_<lvl> for the interior stage
"""
import argparse
import json
import math
import os
import re
import sys

import bmesh
import bpy
import mathutils
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ex_place as P  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True)
ap.add_argument("--classes", required=True)
ap.add_argument("--elements", required=True)
ap.add_argument("--block", required=True)
ap.add_argument("--box", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--roof-from", type=int, default=9, help="first storey index that belongs to the roof")
ap.add_argument("--inside", help="units_<B>_raw.json with the interior footprint per storey (floor tops inside are not baked)")
a = ap.parse_args(argv)
BOX = [float(v) for v in a.box.split(",")]
B = a.block
ROT, SHIFT = P.PLACE[B][0], P.PLACE[B][1:]
XF = mathutils.Matrix.Translation(SHIFT) @ mathutils.Matrix.Rotation(math.radians(ROT), 4, "Z")   # source -> master
XF_INV = XF.inverted()

# ArchiCAD material -> our material
MAT = {
    "Paint - Glossy White": "m_render", "Paint - Titanium White": "m_render", "Stucco - White Fine": "m_render",
    "Insulation - Cellulose": "m_render", "Paint - Light Gray": "m_render", "Paint - Golden Beige": "m_render",
    "Brick - Brown": "m_brick", "Brick - Red": "m_brick",
    "Paint - Anthracite": "m_anthracite", "37 Anthracite-metallic": "m_anthracite", "Paint - Dark Gray": "m_anthracite",
    "Paint - Ivory Black": "m_anthracite", "Metal - Aluminium": "m_anthracite", "Metal - Iron": "m_anthracite",
    "Concrete - 10": "m_concrete", "Concrete - 04": "m_concrete",
    "Stone - Marble Carrara White": "m_stone", "Stone - Granite Red": "m_stone", "Ceramic - Porcelain": "m_stone",
    "Glass - Clear Fast": "glass_win", "Glass - Blue": "glass_win", "FF_Glass": "glass_win", "Glass - Mirror": "glass_win",
    "Wood - Pine Grained Horizontal": "m_wood", "Wood - Pine Grained Vertical": "m_wood", "Wood - Walnut Horizontal": "m_wood",
    "Plastic - Laminate": "m_wood",
    "Grass - Brown": "m_grass", "Grass - Green": "m_grass", "Pavement - Asphalt Dark": "m_asphalt",
}
GLASS_COL = (0.55, 0.68, 0.72, 1.0)


VIEW_COL = {"m_render": (0.85, 0.84, 0.8, 1), "m_brick": (0.33, 0.2, 0.15, 1), "m_anthracite": (0.08, 0.08, 0.09, 1),
            "m_concrete": (0.5, 0.5, 0.5, 1), "m_stone": (0.75, 0.74, 0.7, 1), "glass_win": (0.3, 0.45, 0.55, 1),
            "m_wood": (0.5, 0.3, 0.15, 1), "m_grass": (0.25, 0.4, 0.15, 1), "m_asphalt": (0.1, 0.1, 0.1, 1),
            "m_frame": (0.06, 0.06, 0.07, 1), "m_flat": (0.35, 0.35, 0.36, 1)}


def mat(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.diffuse_color = VIEW_COL.get(name, (0.6, 0.6, 0.6, 1))
    return m


bpy.ops.wm.open_mainfile(filepath=a.blend)
scene = bpy.context.scene
classes = json.load(open(a.classes))
elements = json.load(open(a.elements, encoding="utf8"))["elements"]


def prune_and_merge(objs, name):
    """Join objects, apply transforms, remap materials to ours, drop down-facing faces."""
    objs = [o for o in objs if o.type == "MESH"]
    if not objs:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    scene.view_layers[0].objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data
    me.transform(XF)   # to master coordinates
    # remap materials
    old = [s.material.name if s.material else None for s in o.material_slots]
    new_names = []
    idx_map = []
    for n in old:
        t = MAT.get(n, "m_render")
        if t not in new_names:
            new_names.append(t)
        idx_map.append(new_names.index(t))
    old_idx = [p.material_index for p in me.polygons]
    me.materials.clear()
    for t in new_names:
        me.materials.append(mat(t))
    for p, oi in zip(me.polygons, old_idx):
        p.material_index = idx_map[oi] if oi < len(idx_map) else 0
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.7], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    return o


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1:
            inside = not inside
    return inside


INSIDE = {}
LEVELZ = {}
if a.inside:
    raw = json.load(open(a.inside))
    for st_, L in raw["levels"].items():
        INSIDE[int(st_)] = L["inside"]
        LEVELZ[int(st_)] = L["level"]


def flat_floor_tops(o, story):
    """Faces that are the top of the floor slab inside the facade: material m_flat (flat colour, no atlas)."""
    polys = INSIDE.get(story)
    if not polys:
        return
    me = o.data
    z0 = LEVELZ[story]
    names = [m.name for m in me.materials]
    if "m_flat" not in names:
        me.materials.append(mat("m_flat"))
    fi = [m.name for m in me.materials].index("m_flat")
    for p in me.polygons:
        c = XF_INV @ p.center          # back to the source file, where the unit footprints are
        if p.normal.z > 0.9 and abs(c.z - z0) < 0.12:
            if any(point_in_poly(c.x, c.y, poly) for poly in polys):
                FLAT_ORIG[(o.name, p.index)] = me.materials[p.material_index].name
                p.material_index = fi


FLAT_ORIG = {}   # (object, polygon) -> material before m_flat; see the open-sky pass at the end


def add_box(bm, c, s, ang=0.0, mi=0):
    """Axis box centre c, size s (x, y, z in the local frame), rotated by ang about Z."""
    r = bmesh.ops.create_cube(bm, size=1.0)
    verts = r["verts"]
    rot = mathutils.Matrix.Rotation(ang, 4, "Z")
    for v in verts:
        v.co = rot @ mathutils.Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])) + mathutils.Vector(c)
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = mi


def frame_and_glass(bm_frame, bm_glass, bb, thin_axis, bar=0.07, depth=0.09, mullions=True):
    """Window/door: bbox bb = [x0,y0,z0,x1,y1,z1]; thin_axis 0 -> pane in the YZ plane, 1 -> in the XZ plane."""
    x0, y0, z0, x1, y1, z1 = bb
    if thin_axis == 1:                     # pane runs along X
        L = x1 - x0
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        ang = 0.0
    else:                                  # pane runs along Y
        L = y1 - y0
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        ang = math.pi / 2
    H = z1 - z0
    zc = (z0 + z1) / 2
    if L < 0.2 or H < 0.2:
        return
    # glass pane (thin box so it has two sides)
    add_box(bm_glass, (cx, cy, zc), (L - 0.02, 0.02, H - 0.02), ang)
    # frame: 4 bars, in local frame rotated by ang
    rot = mathutils.Matrix.Rotation(ang, 3, "Z")

    def bar_box(lx, lz, sx, sz):
        off = rot @ mathutils.Vector((lx, 0, 0))
        add_box(bm_frame, (cx + off.x, cy + off.y, zc + lz), (sx, depth, sz), ang)
    bar_box(0, H / 2 - bar / 2, L, bar)
    bar_box(0, -H / 2 + bar / 2, L, bar)
    bar_box(-L / 2 + bar / 2, 0, bar, H)
    bar_box(L / 2 - bar / 2, 0, bar, H)
    if mullions and L > 1.9:
        n = int(L // 1.1)
        for i in range(1, n):
            bar_box(-L / 2 + L * i / n, 0, bar * 0.8, H)


def in_box(b):
    cx, cy = (b[0] + b[3]) / 2, (b[1] + b[4]) / 2
    return BOX[0] <= cx <= BOX[2] and BOX[1] <= cy <= BOX[3]


objs = {o.name: o for o in scene.objects if o.type == "MESH"}
groups = {}      # (lvl, kind) -> [objects]
frames = {}      # lvl -> [(bbox, thin_axis, kind)]
for name, c in classes.items():
    o = objs.get(name)
    if o is None:
        continue
    s, cl = c["s"], c["c"]
    if s >= a.roof_from:
        s = 9
    pfx = re.sub(r"[ .\d-]+$", "", name).strip()
    if cl == "base":
        continue
    if s < 0:                 # the two basement storeys stand free on the slope: their facade belongs to level 0
        if cl != "ext":
            continue
        s = 0
    if cl == "fur":
        groups.setdefault((s, "fur"), []).append(o)
        continue
    if cl == "roof":
        groups.setdefault((9, "ext"), []).append(o)
        continue
    if pfx in ("WD", "DOO"):
        if cl == "ext":
            bb = [o.matrix_world @ mathutils.Vector(v) for v in o.bound_box]
            mn = [min(v[i] for v in bb) for i in range(3)]
            mx = [max(v[i] for v in bb) for i in range(3)]
            thin = 1 if (mx[1] - mn[1]) < (mx[0] - mn[0]) else 0
            frames.setdefault(s, []).append((mn + mx, thin, pfx))
        elif pfx == "DOO":
            groups.setdefault((s, "intdoor"), []).append(o)
        continue
    if pfx in ("SW", "CRE"):
        key = (s, "ext" if cl == "ext" else "int")
        if s == 0:      # ground floor cladding is dark stone in the project renders, not white marble
            dark = bpy.data.materials.get("Paint - Anthracite")
            for slot in o.material_slots:
                if dark and slot.material and slot.material.name == "Stone - Marble Carrara White":
                    slot.material = dark
    else:  # SLA
        key = (s, "ext")
    groups.setdefault(key, []).append(o)

# railings
rails = {}
for r in elements["Railing"]:
    if not in_box(r["bbox"]):
        continue
    rails.setdefault(max(r["floor"], 0), []).append(r)

result = {}
for (s, kind), lst in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1])):
    if kind == "ext":
        nm = f"roof_{B}" if s >= 9 else f"ext_{B}_{s}"
        o = prune_and_merge(lst, nm)
        result[nm] = o
        if o is not None and s < 9:
            flat_floor_tops(o, s)
    elif kind == "int":
        o = prune_and_merge(lst, f"inwall_{B}_{s}")
    elif kind == "intdoor":
        o = prune_and_merge(lst, f"indoor_{B}_{s}")
    elif kind == "fur":
        for x in lst:
            x.data.transform(mathutils.Matrix.Translation((0, 0, 0)))
        o = prune_and_merge(lst, f"fur_{B}_{s}")

# frames + railings are appended to the level object (or to the roof for story >= 9)
for s in sorted(k for k in set(frames) | set(rails) if k >= 0):
    nm = f"roof_{B}" if s >= 9 else f"ext_{B}_{s}"
    host = bpy.data.objects.get(nm)
    if host is None:
        me = bpy.data.meshes.new(nm)
        host = bpy.data.objects.new(nm, me)
        scene.collection.objects.link(host)
    bmf, bmg = bmesh.new(), bmesh.new()
    for bb, thin, pfx in frames.get(s, []):
        lo, hi = XF @ mathutils.Vector(bb[:3]), XF @ mathutils.Vector(bb[3:])
        bb = [min(lo.x, hi.x), min(lo.y, hi.y), min(lo.z, hi.z), max(lo.x, hi.x), max(lo.y, hi.y), max(lo.z, hi.z)]
        thin = 1 if (bb[4] - bb[1]) < (bb[3] - bb[0]) else 0      # a quarter turn swaps the thin axis
        frame_and_glass(bmf, bmg, bb, thin)
    for r in rails.get(s, []):
        pts = r["d"]["referenceLine"]
        z0 = r["d"]["zCoordinate"] + SHIFT[2]
        h = r["d"].get("height", 1.0) or 1.0
        for p, q in zip(pts[:-1], pts[1:]):
            dx, dy = q["x"] - p["x"], q["y"] - p["y"]
            L = math.hypot(dx, dy)
            if L < 0.05:
                continue
            ang = math.atan2(dy, dx) + math.radians(ROT)
            c = XF @ mathutils.Vector(((p["x"] + q["x"]) / 2, (p["y"] + q["y"]) / 2, 0.0))
            add_box(bmg, (c[0], c[1], z0 + 0.1 + (h - 0.1) / 2), (L, 0.02, h - 0.1), ang)
            add_box(bmf, (c[0], c[1], z0 + h), (L, 0.05, 0.04), ang)
            add_box(bmf, (c[0], c[1], z0 + 0.06), (L, 0.06, 0.12), ang)
    # append as bmeshes into host mesh with the right materials
    for bmx, mname in ((bmf, "m_frame"), (bmg, "glass_win")):
        if not bmx.faces:
            bmx.free()
            continue
        tmp = bpy.data.meshes.new("tmp")
        bmx.to_mesh(tmp)
        bmx.free()
        mi = None
        for i, sm in enumerate(host.data.materials):
            if sm and sm.name == mname:
                mi = i
        if mi is None:
            host.data.materials.append(mat(mname))
            mi = len(host.data.materials) - 1
        t = bpy.data.objects.new("tmp", tmp)
        scene.collection.objects.link(t)
        for p in tmp.polygons:
            p.material_index = 0
        tmp.materials.append(host.data.materials[mi])
        bpy.ops.object.select_all(action="DESELECT")
        t.select_set(True)
        host.select_set(True)
        scene.view_layers[0].objects.active = host
        bpy.ops.object.join()
        host = bpy.context.active_object
        # materials of the joined mesh may have duplicates: remap by name
        names = []
        remap = []
        for sm in host.data.materials:
            nmx = sm.name
            if nmx not in names:
                names.append(nmx)
            remap.append(names.index(nmx))
        old_idx = [p.material_index for p in host.data.polygons]
        host.data.materials.clear()
        for nmx in names:
            host.data.materials.append(bpy.data.materials[nmx])
        for p, oi in zip(host.data.polygons, old_idx):
            p.material_index = remap[oi]

# floor tops open to the sky (a terrace behind a parapet lies inside the unit outline) keep their own, baked material:
# m_flat is meant for floors that the interior covers, and on a terrace it shows as a black band
shells = [o for o in scene.objects if o.type == "MESH" and re.match(r"^(ext|roof)_", o.name)]
dg = bpy.context.evaluated_depsgraph_get()
trees = [BVHTree.FromObject(o, dg) for o in shells]     # shells carry identity matrices: local = master
opened = 0
for o in shells:
    me = o.data
    for p in me.polygons:
        orig = FLAT_ORIG.get((o.name, p.index))
        if orig is None or me.materials[p.material_index].name != "m_flat":
            continue
        start = p.center + mathutils.Vector((0, 0, 0.05))
        if any(t.ray_cast(start, mathutils.Vector((0, 0, 1)), 12.0)[0] is not None for t in trees):
            continue
        names = [m.name for m in me.materials]
        if orig not in names:
            me.materials.append(bpy.data.materials[orig])
            names.append(orig)
        p.material_index = names.index(orig)
        opened += 1
print("open-sky floor tops given back their material:", opened)

# remove everything that is not ours
keep = {o for o in scene.objects if re.match(r"^(ext|roof|inwall|indoor|fur)_", o.name)}
for o in list(scene.objects):
    if o not in keep:
        bpy.data.objects.remove(o, do_unlink=True)
for me in list(bpy.data.meshes):
    if me.users == 0:
        bpy.data.meshes.remove(me)
for o in sorted(keep, key=lambda o: o.name):
    print("OBJ", o.name, len(o.data.polygons), [m.name for m in o.data.materials])
bpy.ops.wm.save_as_mainfile(filepath=a.out)
