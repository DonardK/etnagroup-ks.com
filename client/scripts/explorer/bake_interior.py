"""Bake one furnished interior level (partitions with dark caps, doors, wood floor, decimated furniture) and export
a raw GLB whose origin is the floor of that level.

blender -b --factory-startup --python bake_interior.py -- --blend world.blend --block A --story 3 --raw units_A_raw.json \
    --centre 601,38 --name int-A-1-4 --out dir [--res 4096] [--samples 96]

Light comes from the day sky and sun through the facade openings (the facade of that level and a ceiling act as
occluders and are not exported).
"""
import argparse
import json
import math
import os
import collections
import re
import sys

import bmesh
import bpy
import mathutils
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ex_bake as K  # noqa: E402
import ex_materials as M  # noqa: E402
import ex_place as P  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True)
ap.add_argument("--block", required=True)
ap.add_argument("--story", type=int, required=True)
ap.add_argument("--raw", required=True)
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
cx, cy = (float(v) for v in a.centre.split(","))


def site(x, y):
    mx, my = P.xy(B, x, y)
    return mx - cx, my - cy


raw = json.load(open(a.raw))
L = raw["levels"][str(S)]
FLOOR, H = L["level"] + P.dz(B), L["height"]
inside = [[site(x, y) for x, y in ring] for ring in L["inside"]]

bpy.ops.wm.open_mainfile(filepath=a.blend)
sc = bpy.context.scene
# the block's shell above this level: cells with open sky above (a terrace behind a parapet lies inside the unit
# outline) get no ceiling and a concrete floor, else they bake as dark wood under a ceiling that is not there
_v, _p = [], []
for o in sc.objects:
    if o.type == "MESH" and re.match(rf"^(ext_{B}_\d+|roof_{B})$", o.name) and o.name != f"ext_{B}_{S}":
        base = len(_v)
        _v += [o.matrix_world @ v.co for v in o.data.vertices]
        _p += [[base + i for i in q.vertices] for q in o.data.polygons]
ABOVE = BVHTree.FromPolygons(_v, _p) if _p else None


def in_rings(x, y):
    hit = False
    for ring in inside:
        for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
            if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
                hit = not hit
    return hit


def open_sky(x, y):
    return ABOVE is not None and ABOVE.ray_cast(mathutils.Vector((x, y, FLOOR + 0.3)), mathutils.Vector((0, 0, 1)), 15.0)[0] is None


def grid_cut(bm, cell=0.5):
    """Cut the faces on a cell grid; edges along the walls stay exact."""
    xs = [v.co.x for v in bm.verts]
    ys = [v.co.y for v in bm.verts]
    for axis, lo, hi in ((0, min(xs, default=0), max(xs, default=0)), (1, min(ys, default=0), max(ys, default=0))):
        k = math.floor(lo / cell) + 1
        while k * cell < hi:
            co = mathutils.Vector((k * cell, 0, 0)) if axis == 0 else mathutils.Vector((0, k * cell, 0))
            no = mathutils.Vector((1, 0, 0)) if axis == 0 else mathutils.Vector((0, 1, 0))
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
            k += 1


def drop_open_cells(bm, mark=None):
    """Cells open to the sky are deleted, or given material index `mark`."""
    grid_cut(bm)
    gone = [f for f in bm.faces if open_sky(f.calc_center_median().x, f.calc_center_median().y)]
    if mark is None:
        bmesh.ops.delete(bm, geom=gone, context="FACES")
    for f in gone if mark is not None else ():
        f.material_index = mark
    return len(gone)


# the roof over the common parts (stair and lift core, landings): the unit view hides the roof, which left the top
# floor's tall core as a black open box; those roof faces stay, so it reads as the closed core it is
_lid = bpy.data.meshes.new("lid")
_bm = bmesh.new()
_roof = sc.objects.get(f"roof_{B}")
if _roof is not None and _roof.type == "MESH":
    for m in _roof.data.materials:
        _lid.materials.append(m)
    for q in _roof.data.polygons:
        c = _roof.matrix_world @ q.center
        if (_roof.matrix_world.to_3x3() @ q.normal).z > 0.9 and FLOOR + 2.4 < c.z < FLOOR + 8:
            try:
                _bm.faces.new([_bm.verts.new(_roof.matrix_world @ _roof.data.vertices[i].co) for i in q.vertices]).material_index = q.material_index
            except ValueError:
                pass
    grid_cut(_bm)
    bmesh.ops.delete(_bm, geom=[f for f in _bm.faces if in_rings(*f.calc_center_median().xy)], context="FACES")
print("roof faces kept over the common parts:", len(_bm.faces))
_bm.to_mesh(_lid)
_bm.free()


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
exfloor = None
EXTB = None


def near_mat(c):
    return None


if ext:
    bm = bmesh.new()
    bm.from_mesh(ext.data)
    gi = {i for i, m in enumerate(ext.data.materials) if m and (m.name.startswith("glass") or m.name == "m_flat")}
    # flat-colour floor tops reach past the unit outlines (one slab face spans units, terraces and the core); the
    # parts outside the units would show as grey triangles in the unit view, so they get a baked concrete floor here
    fi = {i for i, m in enumerate(ext.data.materials) if m and m.name == "m_flat"}
    xbm = bmesh.new()
    xbm.from_mesh(ext.data)
    xbm.transform(ext.matrix_world)
    xbm.normal_update()
    bmesh.ops.delete(xbm, geom=[f for f in xbm.faces if f.material_index not in fi or f.normal.z < 0.9], context="FACES")
    bmesh.ops.translate(xbm, verts=xbm.verts[:], vec=(0, 0, 0.02))
    grid_cut(xbm)
    bmesh.ops.delete(xbm, geom=[f for f in xbm.faces if in_rings(*f.calc_center_median().xy)], context="FACES")
    bmesh.ops.delete(xbm, geom=[v for v in xbm.verts if not v.link_faces], context="VERTS")
    # each cell takes the material of the nearest exterior face at the same height that kept its own material
    # (the rest of that terrace or green roof); concrete where there is none
    from mathutils.kdtree import KDTree
    own = [(ext.matrix_world @ q.center, ext.data.materials[q.material_index], q.area) for q in ext.data.polygons
           if q.material_index not in gi and (ext.matrix_world.to_3x3() @ q.normal).z > 0.9]
    kd = KDTree(max(len(own), 1))
    for i, (c, _, _) in enumerate(own):
        kd.insert(c, i)
    kd.balance()

    def near_mat(c):
        """The material covering most area among the nearby faces at this height (the nearest one can be a trim)."""
        vote, level = collections.Counter(), collections.Counter()
        for _, i, d in kd.find_range(c, 8) if own else []:
            if abs(own[i][0].z - c.z) < 0.05 and own[i][2] > 0.05:
                vote[own[i][1]] += own[i][2]
        if not vote:   # nothing close: the floor material of this level at this height
            for oc, om, oa in own:
                if abs(oc.z - c.z) < 0.05 and oa > 0.05:
                    level[om] += oa
        best = (vote or level).most_common(1)
        return best[0][0] if best else None

    xmats = [M.get("m_concrete")]
    for f in xbm.faces:
        m = near_mat(f.calc_center_median() - mathutils.Vector((0, 0, 0.02))) or xmats[0]
        if m not in xmats:
            xmats.append(m)
        f.material_index = xmats.index(m)
    print("floor tops outside the units given a baked floor:", len(xbm.faces), [m.name for m in xmats])
    if xbm.faces:
        xme = bpy.data.meshes.new("exfloor")
        xbm.to_mesh(xme)
        for m in xmats:
            xme.materials.append(m)
        exfloor = bpy.data.objects.new("exfloor", xme)
        sc.collection.objects.link(exfloor)
    xbm.free()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gi], context="FACES")
    bm.to_mesh(ext.data)
    bm.free()
    occ.append(ext)
    EXTB = BVHTree.FromPolygons([ext.matrix_world @ v.co for v in ext.data.vertices], [q.vertices[:] for q in ext.data.polygons])
cm = bpy.data.meshes.new("ceiling")
bm = bmesh.new()
for ring in inside:
    vs = [bm.verts.new((x, y, FLOOR + H - 0.22)) for x, y in ring]
    try:
        f = bm.faces.new(vs)
        f.normal_flip() if f.normal.z > 0 else None
    except ValueError:
        pass
print("ceiling cells open to the sky:", drop_open_cells(bm))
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
# cells open to the sky (terraces inside the unit outline): where the exterior has a real floor there, the cell goes
# and the exterior's own bake shows (pergola shadows included); over a flat-colour top it takes the neighbour's material
grid_cut(bm)
fmats = [M.get("m_wood"), M.get("m_concrete")]
gone, kept = [], 0
for f in bm.faces:
    c = f.calc_center_median()
    if not open_sky(c.x, c.y):
        continue
    hit = EXTB.ray_cast(mathutils.Vector((c.x, c.y, FLOOR + 0.5)), mathutils.Vector((0, 0, -1)), 0.7)[0] if EXTB else None
    if hit is not None and abs(hit.z - FLOOR) < 0.15:
        gone.append(f)
        continue
    m = near_mat(mathutils.Vector((c.x, c.y, FLOOR))) or fmats[1]
    if m not in fmats:
        fmats.append(m)
    f.material_index = fmats.index(m)
    kept += 1
bmesh.ops.delete(bm, geom=gone, context="FACES")
print("floor cells open to the sky: %d over the exterior floor, %d given its material" % (len(gone), kept), [m.name for m in fmats])
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.to_mesh(fm)
bm.free()
for m in fmats:
    fm.materials.append(m)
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

lid = None
if _lid.polygons:
    lid = bpy.data.objects.new("lid", _lid)
    sc.collection.objects.link(lid)
parts = [o for o in (walls, doors, fur, floor, lid, exfloor) if o]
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
    lo.location = (*site(mx, my), H - 0.55)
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
