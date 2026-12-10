"""Bake one furnished interior level (partitions with dark caps, doors, wood floor, decimated furniture) and export
a raw GLB whose origin is the floor of that level.

blender -b --factory-startup --python bake_interior.py -- --blend world.blend --block A --story 3 --raw units_A_raw.json \
    --shift=-300,0 --centre 601,38 --name int-A-1-4 --out dir [--res 4096] [--samples 96]

Light comes from the day sky and sun through the facade openings (the facade of that level and a ceiling act as
occluders and are not exported).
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ex_bake as K  # noqa: E402
import ex_materials as M  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True)
ap.add_argument("--block", required=True)
ap.add_argument("--story", type=int, required=True)
ap.add_argument("--raw", required=True)
ap.add_argument("--shift", default="0,0")
ap.add_argument("--zshift", type=float, default=0.0)
ap.add_argument("--centre", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--res", type=int, default=4096)
ap.add_argument("--samples", type=int, default=96)
ap.add_argument("--fur-faces", type=int, default=9000)
ap.add_argument("--az", type=float, default=235.0)
ap.add_argument("--el", type=float, default=42.0)
a = ap.parse_args(argv)
B, S = a.block, a.story
sx, sy = (float(v) for v in a.shift.split(","))
cx, cy = (float(v) for v in a.centre.split(","))
raw = json.load(open(a.raw))
L = raw["levels"][str(S)]
FLOOR, H = L["level"] + a.zshift, L["height"]
inside = [[(x + sx - cx, y + sy - cy) for x, y in ring] for ring in L["inside"]]

bpy.ops.wm.open_mainfile(filepath=a.blend)
sc = bpy.context.scene
keep_names = {f"inwall_{B}_{S}", f"indoor_{B}_{S}", f"fur_{B}_{S}", f"ext_{B}_{S}", "site_ground"}
for o in list(sc.objects):
    if o.name not in keep_names:
        bpy.data.objects.remove(o, do_unlink=True)
walls, doors, fur, ext, ground = (bpy.data.objects.get(n) for n in (f"inwall_{B}_{S}", f"indoor_{B}_{S}", f"fur_{B}_{S}", f"ext_{B}_{S}", "site_ground"))
for o in (walls, doors, fur):
    if o:
        for uv in list(o.data.uv_layers):
            o.data.uv_layers.remove(uv)
K.apply_materials([o for o in (walls, doors, fur, ext, ground) if o])

# ---- occluders: facade of this level without glass, ceiling ---------------------------------------------------
occ = []
if ext:
    bm = bmesh.new()
    bm.from_mesh(ext.data)
    gi = {i for i, m in enumerate(ext.data.materials) if m and (m.name.startswith("glass") or m.name == "m_flat")}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gi], context="FACES")
    bm.to_mesh(ext.data)
    bm.free()
    occ.append(ext)
cm = bpy.data.meshes.new("ceiling")
bm = bmesh.new()
for ring in inside:
    vs = [bm.verts.new((x, y, FLOOR + H - 0.22)) for x, y in ring]
    try:
        f = bm.faces.new(vs)
        f.normal_flip() if f.normal.z > 0 else None
    except ValueError:
        pass
bm.to_mesh(cm)
bm.free()
cm.materials.append(M.get("m_render"))
ceil = bpy.data.objects.new("ceiling", cm)
sc.collection.objects.link(ceil)

# ---- floor ----------------------------------------------------------------------------------------------------
fm = bpy.data.meshes.new("floor")
bm = bmesh.new()
for ring in inside:
    vs = [bm.verts.new((x, y, FLOOR + 0.02)) for x, y in ring]
    try:
        f = bm.faces.new(vs)
        if f.normal.z < 0:
            f.normal_flip()
    except ValueError:
        pass
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(fm)
bm.free()
fm.materials.append(M.get("m_wood"))
floor = bpy.data.objects.new("floor", fm)
sc.collection.objects.link(floor)

# ---- furniture: decimate ----------------------------------------------------------------------------------------
if fur:
    n = len(fur.data.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    fur.select_set(True)
    bpy.context.view_layer.objects.active = fur
    dm = fur.modifiers.new("dec", "DECIMATE")
    dm.ratio = min(1.0, a.fur_faces / max(n, 1))
    bpy.ops.object.modifier_apply(modifier="dec")
    print("FUR", n, "->", len(fur.data.polygons))

# ---- caps: tops of the partitions get the dark cap material --------------------------------------------------
if walls:
    me = walls.data
    cap = M.get("m_cap")
    me.materials.append(cap)
    ci = len(me.materials) - 1
    for p in me.polygons:
        if p.normal.z > 0.9:
            p.material_index = ci

parts = [o for o in (walls, doors, fur, floor) if o]
for o in parts:
    o.data.transform(mathutils.Matrix.Translation((0, 0, -FLOOR)))
for o in (ceil, ext, ground):
    if o:
        o.data.transform(mathutils.Matrix.Translation((0, 0, -FLOOR)))

# cap faces and the floor-less rest: split cap faces off as flat (not baked)
baked, flats = [], []
for o in parts:
    me = o.data
    capidx = {i for i, m in enumerate(me.materials) if m and m.name == "m_cap"}
    if capidx:
        bm = bmesh.new()
        bm.from_mesh(me)
        fl = bm.copy()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in capidx], context="FACES")
        bmesh.ops.delete(fl, geom=[f for f in fl.faces if f.material_index not in capidx], context="FACES")
        for b in (bm, fl):
            bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(me)
        bm.free()
        fme = bpy.data.meshes.new(o.name + "_cap")
        fl.to_mesh(fme)
        fl.free()
        for m in me.materials:
            fme.materials.append(m)
        fo = bpy.data.objects.new(o.name + "_cap", fme)
        sc.collection.objects.link(fo)
        flats.append(fo)
    baked.append(o)

K.setup_cycles(a.samples)
K.set_world("day", a.az, a.el, sky_strength=0.6)
# ---- ceiling lamps: one soft area light per room / corridor marker ------------------------------------------------
marks = [(r["x"], r["y"]) for u in L["units"] for r in u["rooms"] if r["kind"] != "terrace"]
marks += [tuple(h) for h in L.get("hubs", [])]
for (mx, my) in marks:
    ld = bpy.data.lights.new("lamp", "AREA")
    ld.shape = "SQUARE"
    ld.size = 1.2
    ld.energy = 260
    ld.color = (1.0, 0.84, 0.66)
    lo = bpy.data.objects.new("lamp", ld)
    lo.location = (mx + sx - cx, my + sy - cy, H - 0.55)
    lo.rotation_euler = (math.pi, 0, 0)
    sc.collection.objects.link(lo)

os.makedirs(a.out, exist_ok=True)
mpt = K.unwrap_group(baked, a.res)
img = bpy.data.images.new("bk_" + a.name, a.res, a.res, alpha=False, float_buffer=True)
img.colorspace_settings.name = "Linear Rec.709"
K.bake_group(baked, img, margin=8)
png = os.path.join(a.out, f"bk_{a.name}.png")
K.save_display(img, png)
print("BAKED", png, "m/texel", mpt)

# ---- export --------------------------------------------------------------------------------------------------
um = K.unlit_material("bk_" + a.name, png)
cap_m = bpy.data.materials.new("bk_cap")
cap_m.use_nodes = True
cap_m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.045, 0.045, 0.05, 1)
for o in baked:
    o.data.materials.clear()
    o.data.materials.append(um)
    for p in o.data.polygons:
        p.material_index = 0
for o in flats:
    o.data.materials.clear()
    o.data.materials.append(cap_m)
    for p in o.data.polygons:
        p.material_index = 0
    if "LM" not in o.data.uv_layers:
        o.data.uv_layers.new(name="LM")
for o in list(sc.objects):
    if o not in baked and o not in flats:
        bpy.data.objects.remove(o, do_unlink=True)
root = bpy.data.objects.new("int_" + B + "_typ", None)
sc.collection.objects.link(root)
for o in baked + flats:
    o.parent = root
    for uv in list(o.data.uv_layers):
        if uv.name != "LM":
            o.data.uv_layers.remove(uv)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, f"{a.name}.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(a.out, f"{a.name}_raw.glb"), export_format="GLB", export_image_format="AUTO",
                          export_apply=True, export_yup=True, export_cameras=False, export_lights=False)
print("EXPORTED", a.name)
