"""Velora Residence demo: 360 panoramas of unit 603 (2BR, south-west corner, sea side) rendered in Cycles.

ILLUSTRATIVE INTERIOR. The public floor plan shows the unit outline and balconies only, not its rooms, so the
partition layout, furniture and finishes here are invented (styled after ATARA's interior marketing renders:
light oak floor, white walls, black-framed full-height glass, curved cream boucle sofa, burgundy armchair,
round wood coffee table, sheer curtains). The unit outline, balconies, floor level and sea side come from
plan.json / velora_build.py assumptions.

Coordinates: metres, +X east, +Y north, z = 0 at the unit's finished floor (world level 6 = 25.5 m).
Equirect camera, image centre = north, so a hotspot's yaw is its compass bearing (east positive).

blender -b --factory-startup --python velora_360.py -- --out <dir> [--room living|bedroom|terrace|all]
    [--res 6144] [--samples 1024] [--preview] [--exposure 0.0] [--mark]
"""
import argparse
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "explorer"))
sys.path.append(os.path.join(HERE, ".pylib"))
import ex_bake as K  # noqa: E402
import ex_materials as M  # noqa: E402
from shapely.geometry import LineString, Point, Polygon, box as sbox  # noqa: E402

ASSET_ROOT = "C:/Users/donar/Documents/DesktopFolder/CursorPrograms/3D_Apartments/assets/"
M.TEX = ASSET_ROOT + "textures/"
MODELS = ASSET_ROOT + "models/"
K.HDRI = {"day": ASSET_ROOT + "hdri/kloofendal_43d_clear_puresky_2k.hdr"}

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--room", default="all")
ap.add_argument("--res", type=int, default=6144)
ap.add_argument("--samples", type=int, default=1024)
ap.add_argument("--preview", action="store_true")
ap.add_argument("--exposure", type=float, default=0.0)
ap.add_argument("--mark", action="store_true", help="debug: red sphere 2 m east of each camera")
ap.add_argument("--az", type=float, default=250.0, help="sun bearing (late afternoon, over the sea)")
ap.add_argument("--el", type=float, default=32.0)
a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
os.makedirs(a.out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
FLOOR_Z = 9.0 + 5 * 3.3          # level 6 finished floor in world metres (velora_build assumptions)
H = 2.9                          # net ceiling height (assumption)
EYE = 1.55

# unit 603 (plan.json, rounded to cm) and its two balconies
W, E, S, N = -21.07, -11.48, -9.58, -0.38
P = json.load(open(os.path.join(HERE, "plan.json")))
BAL = [Polygon(b["poly"]) for b in P["plan246"]["balconies"] if b["unit"] == "03"]
TERR = max(BAL, key=lambda p: -p.bounds[0] if p.bounds[0] < W else -1e9)     # west balcony (sea terrace)
SBAL = [b for b in BAL if b is not TERR][0]                                      # south balcony (bedroom)

# interior partitions (invented)
XA = -15.9      # bedroom east wall
YA = -6.4       # living / bedroom wall
XC = -13.2      # living east wall (kitchen wall)
BED_DOOR = (-16.95, -16.05)
TERR_GAP = (-4.6, -3.4)          # open slider in the west glass

CAMS = {"living": (-17.0, -1.35), "bedroom": (-16.65, -8.25), "terrace": (-22.2, -3.0)}


# ------------------------------------------------------------------------------------------------ materials
def principled(name, color, rough=0.6, metal=0.0, spec=0.5):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = spec
    return m


def thin_glass(name, tint=(0.92, 0.95, 0.95), refl=0.08):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    tr.inputs[0].default_value = (*tint, 1)
    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.02
    fr = nt.nodes.new("ShaderNodeLayerWeight")
    fr.inputs["Blend"].default_value = 0.12
    mx = nt.nodes.new("ShaderNodeMixShader")
    mth = nt.nodes.new("ShaderNodeMath")
    mth.operation = "MAXIMUM"
    mth.inputs[1].default_value = refl
    nt.links.new(fr.outputs["Fresnel"], mth.inputs[0])
    nt.links.new(mth.outputs[0], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(gl.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])
    return m


def sheer(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    tl = nt.nodes.new("ShaderNodeBsdfTranslucent")
    tl.inputs[0].default_value = (0.95, 0.93, 0.89, 1)
    df = nt.nodes.new("ShaderNodeBsdfDiffuse")
    df.inputs[0].default_value = (0.93, 0.91, 0.87, 1)
    m1 = nt.nodes.new("ShaderNodeMixShader")
    m1.inputs[0].default_value = 0.5
    nt.links.new(tl.outputs[0], m1.inputs[1])
    nt.links.new(df.outputs[0], m1.inputs[2])
    m2 = nt.nodes.new("ShaderNodeMixShader")
    m2.inputs[0].default_value = 0.62
    nt.links.new(tr.outputs[0], m2.inputs[1])
    nt.links.new(m1.outputs[0], m2.inputs[2])
    nt.links.new(m2.outputs[0], out.inputs["Surface"])
    return m


def emit(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Emission Strength"].default_value = strength
    return m


def banded(name, base, glass=(0.05, 0.07, 0.08), period=3.3, frac=0.45, scale=1.0):
    """Distant facades: light render with dark window bands every storey (object space z)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = 0.55
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sp = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sp.inputs[0])
    d = nt.nodes.new("ShaderNodeMath")
    d.operation = "DIVIDE"
    d.inputs[1].default_value = period
    nt.links.new(sp.outputs["Z"], d.inputs[0])
    f = nt.nodes.new("ShaderNodeMath")
    f.operation = "FRACT"
    nt.links.new(d.outputs[0], f.inputs[0])
    g = nt.nodes.new("ShaderNodeMath")
    g.operation = "GREATER_THAN"
    g.inputs[1].default_value = 1 - frac
    nt.links.new(f.outputs[0], g.inputs[0])
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.inputs[6].default_value = (*base, 1)
    mx.inputs[7].default_value = (*glass, 1)
    nt.links.new(g.outputs[0], mx.inputs[0])
    nt.links.new(mx.outputs[2], b.inputs["Base Color"])
    rr = nt.nodes.new("ShaderNodeMapRange")
    rr.inputs[3].default_value = 0.6
    rr.inputs[4].default_value = 0.08
    nt.links.new(g.outputs[0], rr.inputs[0])
    nt.links.new(rr.outputs[0], b.inputs["Roughness"])
    return m


def water(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (0.012, 0.085, 0.105, 1)
    b.inputs["Roughness"].default_value = 0.06
    b.inputs["Specular IOR Level"].default_value = 0.5
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.35, 0.9, 1)
    nt.links.new(tc.outputs["Object"], mp.inputs[0])
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.6
    nz.inputs["Detail"].default_value = 6
    nt.links.new(mp.outputs[0], nz.inputs["Vector"])
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = 0.12
    bm.inputs["Distance"].default_value = 0.05
    nt.links.new(nz.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs[0], b.inputs["Normal"])
    return m


MAT = {
    "wall": principled("v_wall", (0.80, 0.79, 0.76), 0.85),
    "ceiling": principled("v_ceiling", (0.84, 0.84, 0.82), 0.9),
    "oak": M._principled("v_oak", "oak_wood_planks", 2.4, hsv=(0.5, 0.42, 2.1), tint=(1.0, 0.9, 0.78, 1), normal=0.3, rough_mul=1.15),
    "oakv": M._principled("v_oakv", "white_oak_veneer", 1.2, hsv=(0.5, 0.7, 1.15), normal=0.2),
    "walnut": M._principled("v_walnut", "walnut_veneer", 1.0, normal=0.2),
    "marble": M._principled("v_marble", "marble_01", 1.6, hsv=(0.5, 0.35, 1.12), normal=0.15),
    "boucle": M._principled("v_boucle", "curly_teddy_natural", 0.35, hsv=(0.5, 0.35, 1.25), tint=(0.98, 0.94, 0.86, 1), normal=0.8),
    "linen": M._principled("v_linen", "rough_linen", 0.5, hsv=(0.5, 0.2, 1.3), tint=(0.97, 0.96, 0.93, 1), normal=0.4),
    "throw": M._principled("v_throw", "velour_velvet", 0.4, hsv=(0.5, 0.9, 0.9), tint=(0.62, 0.36, 0.24, 1), normal=0.5),
    "rug": M._principled("v_rug", "poly_wool_herringbone", 0.8, hsv=(0.5, 0.15, 2.3), tint=(0.97, 0.94, 0.88, 1), normal=0.5),
    "deck": M._principled("v_deck", "large_floor_tiles_02", 1.2, hsv=(0.5, 0.4, 1.15), tint=(0.95, 0.92, 0.86, 1), normal=0.3),
    "teak": M._principled("v_teak", "teak_veneer", 1.0, normal=0.3),
    "cushion": M._principled("v_cushion", "cotton_jersey", 0.5, hsv=(0.5, 0.2, 1.3), tint=(0.95, 0.93, 0.89, 1), normal=0.4),
    "frame": principled("v_frame", (0.018, 0.018, 0.02), 0.45, 0.3),
    "black": principled("v_black", (0.02, 0.02, 0.02), 0.5),
    "brass": principled("v_brass", (0.78, 0.6, 0.34), 0.28, 1.0),
    "white": principled("v_white", (0.86, 0.86, 0.84), 0.5),
    "glass": thin_glass("v_glass"),
    "rail": thin_glass("v_rail", tint=(0.88, 0.93, 0.92), refl=0.1),
    "sheer": sheer("v_sheer"),
    "downlight": emit("v_downlight", (1.0, 0.86, 0.7), 12.0),
    "water": water("v_water"),
    "sand": principled("v_sand", (0.80, 0.72, 0.56), 0.95),
    "lawn": principled("v_lawn", (0.10, 0.20, 0.06), 0.9),
    "plaza": principled("v_plaza", (0.66, 0.63, 0.58), 0.8),
    "asphalt": principled("v_asphalt", (0.07, 0.07, 0.075), 0.85),
    "trunk": principled("v_trunk", (0.30, 0.24, 0.17), 0.9),
    "frond": principled("v_frond", (0.08, 0.20, 0.05), 0.7),
    "facade": banded("v_facade", (0.80, 0.79, 0.76)),
    "city": banded("v_city", (0.70, 0.67, 0.62)),
    "mark": emit("v_mark", (1, 0, 0), 5.0),
}


# ------------------------------------------------------------------------------------------------ geometry helpers
def link(o):
    sc.collection.objects.link(o)
    return o


def mesh_obj(name, bm, mat, bevel=0.0, seg=3, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    o = link(bpy.data.objects.new(name, me))
    if bevel:
        md = o.modifiers.new("bevel", "BEVEL")
        md.width = bevel
        md.segments = seg
        md.limit_method = "ANGLE"
        md.angle_limit = math.radians(35)
        md.harden_normals = False
    return o


def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0, seg=3):
    """Axis-aligned box; its origin is its centre, so a later rotation_euler turns it in place."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * (x1 - x0), v.co.y * (y1 - y0), v.co.z * (z1 - z0)))
    o = mesh_obj(name, bm, mat, bevel, seg)
    o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    return o


def prism(name, poly, z0, z1, mat, bevel=0.0, seg=3, smooth=False):
    poly = poly.buffer(0)
    if poly.geom_type == "MultiPolygon":
        poly = max(poly.geoms, key=lambda g: g.area)
    poly = poly.simplify(0.003)
    bm = bmesh.new()
    pts = list(poly.exterior.coords)[:-1]
    if Polygon(pts).exterior.is_ccw is False:
        pts.reverse()
    vs = [bm.verts.new((x, y, z0)) for x, y in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [e for e in r["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=top, vec=(0, 0, z1 - z0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return mesh_obj(name, bm, mat, bevel, seg, smooth)


def cyl(name, x, y, r, z0, z1, mat, seg=32, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0)
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(x, y, (z0 + z1) / 2))
    return mesh_obj(name, bm, mat, smooth=True)


def wall_x(name, x, y0, y1, t, openings=(), z0=0.0, z1=H, mat=None):
    """Wall on the line x (thickness t centred), from y0 to y1; openings (a, b, sill, head) along y."""
    mat = mat or MAT["wall"]
    cuts = sorted(openings)
    s = y0
    for i, (oa, ob, sill, head) in enumerate(cuts):
        if oa > s:
            box(f"{name}_{i}a", x - t / 2, x + t / 2, s, oa, z0, z1, mat)
        if sill > z0:
            box(f"{name}_{i}s", x - t / 2, x + t / 2, oa, ob, z0, sill, mat)
        if head < z1:
            box(f"{name}_{i}h", x - t / 2, x + t / 2, oa, ob, head, z1, mat)
        s = ob
    if y1 > s:
        box(f"{name}_end", x - t / 2, x + t / 2, s, y1, z0, z1, mat)


def wall_y(name, y, x0, x1, t, openings=(), z0=0.0, z1=H, mat=None):
    mat = mat or MAT["wall"]
    cuts = sorted(openings)
    s = x0
    for i, (oa, ob, sill, head) in enumerate(cuts):
        if oa > s:
            box(f"{name}_{i}a", s, oa, y - t / 2, y + t / 2, z0, z1, mat)
        if sill > z0:
            box(f"{name}_{i}s", oa, ob, y - t / 2, y + t / 2, z0, sill, mat)
        if head < z1:
            box(f"{name}_{i}h", oa, ob, y - t / 2, y + t / 2, head, z1, mat)
        s = ob
    if x1 > s:
        box(f"{name}_end", s, x1, y - t / 2, y + t / 2, z0, z1, mat)


def glazing_x(name, x, y0, y1, gaps=(), panel=1.5, head=H):
    """Floor-to-ceiling glass on the line x, black frames; gaps = open sliders (a, b)."""
    n = max(1, round((y1 - y0) / panel))
    edges = [y0 + (y1 - y0) * i / n for i in range(n + 1)]
    for i in range(n):
        a_, b_ = edges[i], edges[i + 1]
        if any(ga <= (a_ + b_) / 2 <= gb for ga, gb in gaps):
            continue
        box(f"{name}_g{i}", x - 0.01, x + 0.01, a_, b_, 0.04, head - 0.04, MAT["glass"])
    for i, yy in enumerate(edges):
        box(f"{name}_m{i}", x - 0.05, x + 0.05, yy - 0.025, yy + 0.025, 0, head, MAT["frame"])
    box(f"{name}_sill", x - 0.06, x + 0.06, y0, y1, 0, 0.04, MAT["frame"])
    box(f"{name}_head", x - 0.06, x + 0.06, y0, y1, head - 0.06, head, MAT["frame"])


def glazing_y(name, y, x0, x1, panel=1.5, head=H):
    n = max(1, round((x1 - x0) / panel))
    edges = [x0 + (x1 - x0) * i / n for i in range(n + 1)]
    for i in range(n):
        box(f"{name}_g{i}", edges[i], edges[i + 1], y - 0.01, y + 0.01, 0.04, head - 0.04, MAT["glass"])
    for i, xx in enumerate(edges):
        box(f"{name}_m{i}", xx - 0.025, xx + 0.025, y - 0.05, y + 0.05, 0, head, MAT["frame"])
    box(f"{name}_sill", x0, x1, y - 0.06, y + 0.06, 0, 0.04, MAT["frame"])
    box(f"{name}_head", x0, x1, y - 0.06, y + 0.06, head - 0.06, head, MAT["frame"])


def curtain(name, x0, y0, x1, y1, z1=H - 0.05, folds=7, amp=0.05):
    """Sheer curtain gathered along the segment (x0,y0)-(x1,y1)."""
    L = math.hypot(x1 - x0, y1 - y0)
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    nx, ny = -uy, ux
    k = folds * 12
    bm = bmesh.new()
    lo, hi = [], []
    for i in range(k + 1):
        t = i / k
        off = amp * math.sin(t * folds * 2 * math.pi)
        px, py = x0 + ux * L * t + nx * off, y0 + uy * L * t + ny * off
        lo.append(bm.verts.new((px, py, 0.01)))
        hi.append(bm.verts.new((px, py, z1)))
    for i in range(k):
        bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
    o = mesh_obj(name, bm, MAT["sheer"], smooth=True)
    return o


def rounded(poly, r):
    return poly.buffer(-r, join_style=1).buffer(r, join_style=1) if r else poly


def sector(cx, cy, r0, r1, a0, a1, n=48):
    pts = [(cx + r1 * math.cos(a0 + (a1 - a0) * i / n), cy + r1 * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    pts += [(cx + r0 * math.cos(a1 - (a1 - a0) * i / n), cy + r0 * math.sin(a1 - (a1 - a0) * i / n)) for i in range(n + 1)]
    return Polygon(pts)


def art(name, cx, y, w, h, zc, img):
    """Framed print hung on a wall whose face is at y, facing south (-Y)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load("C:/Users/donar/Documents/DesktopFolder/CursorPrograms/3D_Apartments/maps/" + img)
    m.node_tree.links.new(t.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.85
    box(name + "_frame", cx - w / 2 - 0.03, cx + w / 2 + 0.03, y - 0.035, y, zc - h / 2 - 0.03, zc + h / 2 + 0.03, MAT["oakv"])
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = [bm.verts.new(v) for v in ((cx - w / 2, y - 0.037, zc - h / 2), (cx + w / 2, y - 0.037, zc - h / 2),
                                    (cx + w / 2, y - 0.037, zc + h / 2), (cx - w / 2, y - 0.037, zc + h / 2))]
    f = bm.faces.new(vs)
    for lp, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lp[uv].uv = c
    return mesh_obj(name, bm, m)


# ------------------------------------------------------------------------------------------------ imported models
def put(model, x, y, z=0.0, face=None, rot=None, scale=1.0, name=None, recolor=None):
    """Import a Poly Haven FBX (metres, origin bottom centre, front = -Y); face = compass word or (tx, ty) target."""
    d = MODELS + model + "/"
    f = d + sorted(x_ for x_ in os.listdir(d) if x_.endswith(".fbx"))[0]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    root = link(bpy.data.objects.new(name or model, None))
    for o in new:
        if o.parent is None:
            o.parent = root
    if rot is None:
        if isinstance(face, tuple):
            rot = math.degrees(math.atan2(face[1] - y, face[0] - x)) + 90
        else:
            rot = {"S": 0, "N": 180, "E": 90, "W": -90, None: 0}[face]
    root.location = (x, y, z)
    root.rotation_euler = (0, 0, math.radians(rot))
    root.scale = (scale,) * 3
    if recolor:
        for o in new:
            for slot in getattr(o, "material_slots", []):
                if slot.material and recolor[0] in slot.material.name:
                    slot.material = tint_copy(slot.material, recolor[1])
    return root


LEAVES = ("leaves", (0.16, 0.30, 0.09))


def tint_copy(m, rgb):
    m2 = m.copy()
    m2.name = m.name + "_tinted"
    nt = m2.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    src = b.inputs["Base Color"].links[0].from_socket if b.inputs["Base Color"].links else None
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.blend_type = "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    mx.inputs[7].default_value = (*rgb, 1)
    hs = nt.nodes.new("ShaderNodeHueSaturation")
    hs.inputs["Saturation"].default_value = 0.0
    hs.inputs["Value"].default_value = 1.6
    if src:
        nt.links.new(src, hs.inputs["Color"])
    nt.links.new(hs.outputs[0], mx.inputs[6])
    nt.links.new(mx.outputs[2], b.inputs["Base Color"])
    return m2


def point_light(name, x, y, z, watts, temp=3000, radius=0.04):
    ld = bpy.data.lights.new(name, "POINT")
    ld.energy = watts
    ld.shadow_soft_size = radius
    ld.color = blackbody(temp)
    o = link(bpy.data.objects.new(name, ld))
    o.location = (x, y, z)
    return o


def blackbody(t):
    # good-enough RGB for 2700-6500 K
    t = t / 100.0
    r = 1.0 if t <= 66 else min(1, 1.292936 * (t - 60) ** -0.1332047)
    g = (0.39008 * math.log(t) - 0.63184) if t <= 66 else 1.129891 * (t - 60) ** -0.0755148
    b = 0.0 if t <= 19 else (1.0 if t >= 66 else 0.543206 * math.log(t - 10) - 1.196254)
    return (max(0, min(1, r)), max(0, min(1, g)), max(0, min(1, b)))


def downlight(name, x, y, watts=18):
    cyl(name + "_ring", x, y, 0.045, H - 0.012, H - 0.002, MAT["downlight"], seg=20)
    point_light(name, x, y, H - 0.06, watts)


# ------------------------------------------------------------------------------------------------ shell
def shell():
    # floor + ceiling (one slab each for the whole unit)
    box("floor_living", W, XC, YA, N, -0.3, 0.0, MAT["oak"])
    box("floor_bed", W, XA, S, YA, -0.3, 0.0, MAT["oak"])
    box("floor_rest", XA, E, S, N, -0.3, 0.0, MAT["oak"])
    box("ceiling", W - 0.1, E, S - 0.1, N, H, H + 0.4, MAT["ceiling"])
    # facades: west glass (living with open slider, bedroom), south glass (bedroom), solid elsewhere
    glazing_x("gl_w_liv", W, YA + 0.15, N - 0.55, gaps=[TERR_GAP], panel=1.55)
    glazing_x("gl_w_bed", W, S + 0.3, YA - 0.15, panel=1.45)
    glazing_y("gl_s_bed", S, W + 0.3, XA - 0.15, panel=1.5)
    box("pier_nw", W - 0.15, W + 0.15, N - 0.55, N + 0.15, 0, H, MAT["wall"])
    box("pier_w", W - 0.15, W + 0.15, YA - 0.15, YA + 0.15, 0, H, MAT["wall"])
    box("pier_sw", W - 0.15, W + 0.3, S - 0.15, S + 0.3, 0, H, MAT["wall"])
    box("pier_s", XA - 0.15, E, S - 0.15, S + 0.15, 0, H, MAT["wall"])
    box("wall_n", W - 0.15, E, N, N + 0.2, 0, H, MAT["wall"])
    box("wall_e", E, E + 0.2, S - 0.15, N + 0.2, 0, H, MAT["wall"])
    # partitions
    wall_y("wall_a", YA, W + 0.15, XC + 0.06, 0.12, openings=[(BED_DOOR[0], BED_DOOR[1], 0.0, 2.25)])
    wall_x("wall_b", XA, S + 0.15, YA - 0.06, 0.12)
    wall_x("wall_c", XC, YA, N, 0.12, openings=[(-1.55, -0.6, 0.0, 2.25)])
    for nm, (xa, xb, y_) in {"door_bed": (BED_DOOR[0], BED_DOOR[1], YA)}.items():
        box(nm + "_l", xa - 0.03, xa, y_ - 0.08, y_ + 0.08, 0, 2.28, MAT["white"])
        box(nm + "_r", xb, xb + 0.03, y_ - 0.08, y_ + 0.08, 0, 2.28, MAT["white"])
        box(nm + "_t", xa - 0.03, xb + 0.03, y_ - 0.08, y_ + 0.08, 2.25, 2.28, MAT["white"])
    # door leaf of the bedroom, open against wall B
    box("door_bed_leaf", XA - 0.1, XA - 0.06, YA - 0.95, YA - 0.06, 0.01, 2.24, MAT["white"])
    box("door_bed_handle", XA - 0.14, XA - 0.1, YA - 0.85, YA - 0.7, 1.0, 1.02, MAT["brass"])
    # skirting
    for nm, (x0, x1, y0, y1) in {"sk_n": (W + 0.15, XC - 0.06, N - 0.02, N), "sk_c": (XC - 0.08, XC - 0.06, YA, N),
                                 "sk_b": (XA - 0.08, XA - 0.06, S + 0.15, YA - 0.06)}.items():
        box(nm, x0, x1, y0, y1, 0, 0.08, MAT["wall"])


def balconies():
    # sea terrace and south balcony: deck, curved white slab edge with a low upstand and glass balustrade
    for nm, poly in (("terr", TERR), ("sbal", SBAL)):
        p = rounded(poly.union(sbox(*poly.bounds).intersection(sbox(W - 0.4, S - 0.4, W + 0.01, N + 0.01)) if nm == "terr" else poly), 0.6)
        if nm == "terr":
            p = p.union(sbox(W - 0.4, TERR.bounds[1], W, TERR.bounds[3]))
        else:
            p = p.union(sbox(SBAL.bounds[0], S - 0.4, SBAL.bounds[2], S))
        prism(nm + "_deck", p, -0.05, 0.0, MAT["deck"])
        prism(nm + "_slab", p.buffer(0.08), -0.4, -0.05, MAT["white"], bevel=0.03)
        ring = p.buffer(0.08).difference(p.buffer(-0.12))
        ring = ring.difference(sbox(W - 0.35, -30, 0, 30) if nm == "terr" else sbox(-60, S - 0.35, 0, 0))
        for i, g in enumerate(getattr(ring, "geoms", [ring])):
            prism(f"{nm}_up{i}", g, 0.0, 0.32, MAT["white"], bevel=0.02)
        edge = p.buffer(-0.05).exterior
        ln = edge.difference(sbox(W - 0.3, -30, 0, 30).buffer(0) if nm == "terr" else sbox(-60, S - 0.3, 0, 0))
        for i, seg in enumerate(getattr(ln, "geoms", [ln])):
            prism(f"{nm}_rail{i}", seg.buffer(0.008, cap_style=2), 0.32, 1.1, MAT["rail"])
            prism(f"{nm}_cap{i}", seg.buffer(0.02, cap_style=2), 1.1, 1.13, MAT["frame"])
        # the same balcony on the levels above and below (the facade of the building around the unit)
        for k in (-5, -4, -3, -2, -1, 1, 2):
            z = k * 3.3
            prism(f"{nm}_slab_{k}", p.buffer(0.08), z - 0.4, z, MAT["white"], bevel=0.03)
            if k < 2:
                for i, g in enumerate(getattr(ring, "geoms", [ring])):
                    prism(f"{nm}_up{i}_{k}", g, z, z + 0.32, MAT["white"])
                for i, seg in enumerate(getattr(ln, "geoms", [ln])):
                    prism(f"{nm}_rail{i}_{k}", seg.buffer(0.008, cap_style=2), z + 0.32, z + 1.1, MAT["rail"])
    # the building around the unit: facade planes with storey bands, slab above the terrace
    box("bldg_below", W - 0.2, E + 6, S - 0.2, N + 3, -FLOOR_Z, -0.3, MAT["facade"])
    box("bldg_above", W - 0.2, E + 6, S - 0.2, N + 3, H + 0.4, 9.9, MAT["facade"])
    box("bldg_north", W - 0.2, E + 6, N + 0.2, 11.9, -FLOOR_Z, 9.9, MAT["facade"])
    box("bldg_south", XA, E + 30, -12.6, S - 0.15, -FLOOR_Z, 9.9, MAT["facade"])


# ------------------------------------------------------------------------------------------------ furniture
def living():
    # rug + curved boucle sofa facing the sea, round coffee table, burgundy armchair
    prism("rug", rounded(sbox(-20.55, -5.95, -17.15, -2.05), 0.25), 0.0, 0.012, MAT["rug"])
    cx, cy, a0, a1 = -19.55, -4.0, math.radians(-50), math.radians(50)
    prism("sofa_base", sector(cx, cy, 1.5, 2.4, a0, a1), 0.06, 0.40, MAT["boucle"], bevel=0.05, seg=4)
    prism("sofa_back", sector(cx, cy, 2.12, 2.4, a0 - 0.04, a1 + 0.04), 0.40, 0.80, MAT["boucle"], bevel=0.08, seg=5)
    for i in range(3):
        b0 = a0 + (a1 - a0) * i / 3 + 0.006
        b1 = a0 + (a1 - a0) * (i + 1) / 3 - 0.006
        prism(f"sofa_cushion{i}", sector(cx, cy, 1.48, 2.12, b0, b1, n=24), 0.40, 0.55, MAT["boucle"], bevel=0.07, seg=5)
    prism("sofa_plinth", sector(cx, cy, 1.6, 2.3, a0 + 0.03, a1 - 0.03), 0.0, 0.06, MAT["black"])
    for i, ang in enumerate((math.radians(-28), math.radians(18))):
        px, py = cx + 1.98 * math.cos(ang), cy + 1.98 * math.sin(ang)
        box(f"pillow{i}", px - 0.07, px + 0.07, py - 0.22, py + 0.22, 0.56, 0.96, MAT["throw"] if i else MAT["linen"], bevel=0.06, seg=4).rotation_euler = (0, math.radians(12), ang)
    put("coffee_table_round_01", -19.45, -4.0)
    put("book_encyclopedia_set_01", -19.25, -3.85, z=0.49, rot=20, scale=0.55)
    put("ceramic_vase_03", -19.75, -4.2, z=0.49)
    put("wooden_bowl_01", -19.55, -3.7, z=0.49)
    put("modern_arm_chair_01", -20.35, -6.1 + 0.85, face=(-19.45, -4.0), recolor=("pillow", (0.42, 0.06, 0.08)))
    put("side_table_tall_01", -20.65, -2.4)
    put("ceramic_vase_01", -20.65, -2.4, z=0.76, scale=0.8)
    put("potted_plant_01", -20.45, -1.0, recolor=LEAVES)
    # sideboard + art on the north wall
    box("sideboard", -19.9, -17.8, N - 0.45, N - 0.02, 0.12, 0.66, MAT["walnut"], bevel=0.01)
    for i, xx in enumerate((-19.8, -17.9)):
        box(f"sideboard_leg{i}", xx, xx + 0.03, N - 0.4, N - 0.07, 0, 0.12, MAT["brass"])
    put("ceramic_vase_04", -19.55, N - 0.24, z=0.66)
    put("standing_picture_frame_02", -18.2, N - 0.22, z=0.66, face="S")
    art("art_liv", -18.85, N - 0.02, 1.0, 1.0, 1.65, "art1.jpg")
    # kitchen: tall units + base run on wall C, marble backsplash, island with stools
    kx = XC - 0.06
    box("k_tall", kx - 0.62, kx, YA + 0.15, YA + 1.45, 0.0, 2.45, MAT["oakv"], bevel=0.004)
    box("k_tall_top", kx - 0.62, kx, YA + 0.15, YA + 1.45, 2.45, H, MAT["wall"])
    box("k_base", kx - 0.62, kx, YA + 1.45, -1.75, 0.1, 0.88, MAT["oakv"], bevel=0.004)
    box("k_kick", kx - 0.56, kx, YA + 1.45, -1.75, 0.0, 0.1, MAT["black"])
    box("k_top", kx - 0.64, kx, YA + 1.45, -1.75, 0.88, 0.92, MAT["marble"], bevel=0.003)
    box("k_splash", kx - 0.02, kx, YA + 1.45, -1.75, 0.92, 1.55, MAT["marble"])
    box("k_shelf", kx - 0.28, kx, YA + 1.6, -1.9, 1.55, 1.59, MAT["oakv"])
    for i in range(6):
        yy = YA + 1.45 + (i + 1) * ((-1.75) - (YA + 1.45)) / 6
        box(f"k_groove{i}", kx - 0.625, kx - 0.615, yy - 0.004, yy + 0.004, 0.1, 0.86, MAT["black"])
    box("k_tap", kx - 0.25, kx - 0.22, -3.9, -3.87, 0.92, 1.25, MAT["black"])
    box("k_tap_spout", kx - 0.45, kx - 0.22, -3.9, -3.87, 1.22, 1.25, MAT["black"])
    box("isl_base", -15.95, -15.05, -5.25, -2.75, 0.0, 0.9, MAT["oakv"], bevel=0.004)
    box("isl_top", -16.25, -14.98, -5.32, -2.68, 0.9, 0.94, MAT["marble"], bevel=0.004)
    for i, yy in enumerate((-4.75, -4.0, -3.25)):
        cyl(f"stool_seat{i}", -16.5, yy, 0.19, 0.66, 0.71, MAT["cushion"])
        cyl(f"stool_ring{i}", -16.5, yy, 0.17, 0.22, 0.24, MAT["brass"])
        for j in range(4):
            ang = j * math.pi / 2 + math.pi / 4
            cyl(f"stool_leg{i}{j}", -16.5 + 0.13 * math.cos(ang), yy + 0.13 * math.sin(ang), 0.012, 0.0, 0.66, MAT["black"], seg=8)
    put("wooden_bowl_02", -15.5, -4.5, z=0.94)
    put("lemon", -15.48, -4.48, z=0.97)
    put("ceramic_vase_02", -15.4, -3.3, z=0.94, scale=0.9)
    for i, yy in enumerate((-4.75, -4.0, -3.25)):
        put("modern_ceiling_lamp_01", -15.5, yy, z=H - 1.173)
        point_light(f"pend{i}", -15.5, yy, H - 0.75, 10, 2700, 0.08)
    # downlights
    for i, (x, y) in enumerate([(-20.0, -1.5), (-18.0, -1.5), (-20.0, -5.6), (-18.0, -5.6), (-14.2, -1.2), (-14.2, -5.6)]):
        downlight(f"dl_liv{i}", x, y)
    downlight("dl_hall", -12.35, -1.1)
    # curtains gathered at the ends of the glass
    curtain("cur_liv_n", W + 0.12, N - 0.6, W + 0.12, N - 1.25)
    curtain("cur_liv_s", W + 0.12, YA + 0.2, W + 0.12, YA + 0.85)


def bedroom():
    bx0, bx1, by0, by1 = -19.5, -17.7, -8.55, YA - 0.08
    box("bed_frame", bx0 - 0.05, bx1 + 0.05, by0 - 0.05, by1, 0.06, 0.34, MAT["oakv"], bevel=0.02)
    box("bed_plinth", bx0 + 0.1, bx1 - 0.1, by0 + 0.1, by1 - 0.1, 0.0, 0.06, MAT["black"])
    box("mattress", bx0, bx1, by0, by1 - 0.08, 0.34, 0.56, MAT["linen"], bevel=0.05, seg=4)
    box("duvet", bx0 - 0.04, bx1 + 0.04, by0 - 0.04, by1 - 0.7, 0.5, 0.62, MAT["linen"], bevel=0.06, seg=5)
    box("throw", bx0 - 0.06, bx1 + 0.06, by0 - 0.05, by0 + 0.5, 0.6, 0.64, MAT["throw"], bevel=0.02)
    box("headboard", bx0 - 0.25, bx1 + 0.25, YA - 0.14, YA - 0.06, 0.0, 1.25, MAT["boucle"], bevel=0.04, seg=4)
    for i, xx in enumerate((bx0 + 0.45, bx1 - 0.45)):
        box(f"pillow_b{i}", xx - 0.36, xx + 0.36, by1 - 0.55, by1 - 0.3, 0.56, 0.8, MAT["linen"], bevel=0.08, seg=5).rotation_euler = (math.radians(-18), 0, 0)
        box(f"pillow_f{i}", xx - 0.25, xx + 0.25, by1 - 0.72, by1 - 0.58, 0.56, 0.86, MAT["throw"], bevel=0.06, seg=4).rotation_euler = (math.radians(-10), 0, 0)
    for i, xx in enumerate((bx0 - 0.55, bx1 + 0.55)):
        put("side_table_01", xx, YA - 0.4, face="S", scale=0.85)
        put("ceramic_vase_03", xx + 0.1, YA - 0.35, z=0.47, scale=0.8)
        point_light(f"bedside{i}", xx, YA - 0.3, 1.15, 6, 2700, 0.1)
    put("Ottoman_01", (bx0 + bx1) / 2, by0 - 0.48, face="S", scale=0.85)
    art("art_bed", -18.6, YA - 0.065, 0.9, 0.62, 1.78, "art2.jpg")
    put("potted_plant_02", W + 0.55, S + 0.55, recolor=LEAVES)
    downlight("dl_bed0", -18.6, -8.9)
    downlight("dl_bed1", -16.9, -7.2)
    curtain("cur_bed_w", W + 0.12, YA - 0.2, W + 0.12, YA - 0.85)
    curtain("cur_bed_s", XA - 0.25, S + 0.12, XA - 0.95, S + 0.12)


def terrace():
    for i, yy in enumerate((-6.25, -4.85)):
        cxy = (-22.45, yy)
        box(f"t_chair{i}_base", cxy[0] - 0.38, cxy[0] + 0.38, yy - 0.38, yy + 0.38, 0.0, 0.36, MAT["teak"], bevel=0.02)
        box(f"t_chair{i}_seat", cxy[0] - 0.34, cxy[0] + 0.3, yy - 0.34, yy + 0.34, 0.36, 0.5, MAT["cushion"], bevel=0.05, seg=4)
        box(f"t_chair{i}_back", cxy[0] + 0.24, cxy[0] + 0.38, yy - 0.38, yy + 0.38, 0.36, 0.82, MAT["teak"], bevel=0.02)
        box(f"t_chair{i}_backc", cxy[0] + 0.12, cxy[0] + 0.25, yy - 0.33, yy + 0.33, 0.5, 0.82, MAT["cushion"], bevel=0.05, seg=4)
        for s_ in (-1, 1):
            box(f"t_chair{i}_arm{s_}", cxy[0] - 0.38, cxy[0] + 0.38, yy + s_ * 0.38 - 0.05, yy + s_ * 0.38 + 0.05, 0.36, 0.62, MAT["teak"], bevel=0.02)
    cyl("t_table", -22.6, -5.55, 0.24, 0.42, 0.45, MAT["teak"])
    cyl("t_table_leg", -22.6, -5.55, 0.03, 0.0, 0.42, MAT["black"], seg=12)
    put("jug_01", -22.55, -5.5, z=0.45)
    put("potted_plant_01", -22.55, -1.95, scale=1.1, recolor=LEAVES)
    put("potted_plant_02", -21.75, -7.0, recolor=LEAVES)


def outside():
    gz = -FLOOR_Z
    box("ground", -75, 400, -400, 400, gz - 0.2, gz, MAT["lawn"])
    box("plaza", -26, 30, -20, 20, gz, gz + 0.02, MAT["plaza"])
    box("road", 29.6, 37.6, -400, 400, gz, gz + 0.03, MAT["asphalt"])
    box("beach", -75, -60, -400, 400, gz - 0.3, gz + 0.01, MAT["sand"])
    box("sea", -20000, -74, -20000, 20000, gz - 1.0, gz - 0.9, MAT["water"])
    box("neighbour_n", -22, 22, 24, 46, gz, gz + 36, MAT["facade"])
    rnd = random.Random(7)
    for i in range(60):
        ang = rnd.uniform(-1.3, 1.3) if i % 2 else rnd.uniform(1.8, 4.5)
        ang = rnd.uniform(-math.pi / 2 + 0.25, math.pi / 2 - 0.25)    # east half-plane only: the west is the Gulf
        d = rnd.uniform(140, 900)
        x, y = d * math.cos(ang) * 0.9 + 60, d * math.sin(ang) * 1.6
        w, dd, h = rnd.uniform(20, 55), rnd.uniform(20, 55), rnd.uniform(14, 70)
        box(f"city{i}", x - w / 2, x + w / 2, y - dd / 2, y + dd / 2, gz, gz + h, MAT["city"])
    for i in range(14):
        ang = rnd.uniform(-math.pi / 2 + 0.3, math.pi / 2 - 0.3)
        d = rnd.uniform(160, 700)
        for nm, y0 in ((f"city_n{i}", 120 + i * 40), (f"city_s{i}", -150 - i * 40)):
            x0 = rnd.uniform(-55, 20)
            box(nm, x0, x0 + rnd.uniform(25, 50), y0, y0 + 30, gz, gz + rnd.uniform(15, 45), MAT["city"])
    for i, yy in enumerate(range(-150, 151, 13)):
        palm(f"palm_b{i}", -62 + rnd.uniform(-1.5, 1.5), yy + rnd.uniform(-3, 3), gz, rnd.uniform(7, 10), rnd)
    for i, (x, y) in enumerate([(-35, -14), (-35, 4), (-40, 18), (-30, -30), (-45, -2), (-50, 26), (-38, -44)]):
        palm(f"palm_g{i}", x, y, gz, rnd.uniform(6, 9), rnd)


def palm(name, x, y, z, h, rnd):
    lean = (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6))
    cyl(name + "_trunk", x, y, 0.22, z, z + h, MAT["trunk"], seg=10, r2=0.16)
    top = Vector((x, y, z + h))
    bm = bmesh.new()
    for f in range(14):
        ang = f / 14 * 2 * math.pi + rnd.uniform(-0.2, 0.2)
        L = rnd.uniform(3.0, 4.0)
        droop = rnd.uniform(1.2, 2.2)
        prev = None
        for k in range(7):
            t = k / 6
            c = top + Vector((math.cos(ang) * L * t, math.sin(ang) * L * t, 0.6 * t - droop * t * t))
            w_ = 0.45 * math.sin(math.pi * min(1, t * 1.1 + 0.05))
            side = Vector((-math.sin(ang), math.cos(ang), 0)) * w_
            pair = (bm.verts.new(c - side), bm.verts.new(c + side))
            if prev:
                bm.faces.new((prev[0], prev[1], pair[1], pair[0]))
            prev = pair
    o = mesh_obj(name + "_fronds", bm, MAT["frond"])
    o.location = (lean[0] * 0, lean[1] * 0, 0)
    return o


# ------------------------------------------------------------------------------------------------ scene
shell()
balconies()
living()
bedroom()
terrace()
outside()

K.setup_cycles(a.samples if not a.preview else 96, threads=6, denoise=True)
cy = sc.cycles
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.01
cy.diffuse_bounces = 5
cy.glossy_bounces = 4
cy.transmission_bounces = 8
cy.transparent_max_bounces = 24
cy.sample_clamp_indirect = 6.0
cy.blur_glossy = 1.0
cy.caustics_reflective = False
cy.caustics_refractive = False
try:
    cy.denoiser = "OPENIMAGEDENOISE"
except TypeError:
    pass
K.set_world("day", az=a.az, el=a.el, sky_strength=1.0)
sun = next(o for o in sc.objects if o.type == "LIGHT" and o.data.type == "SUN")
sun.data.energy = 3.2
sc.view_settings.view_transform = "AgX"
try:
    sc.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
sc.view_settings.exposure = a.exposure
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_depth = "8"
w_ = 1536 if a.preview else a.res
sc.render.resolution_x, sc.render.resolution_y = w_, w_ // 2
sc.render.resolution_percentage = 100

camd = bpy.data.cameras.new("pano")
camd.type = "PANO"
try:
    camd.panorama_type = "EQUIRECTANGULAR"
except (AttributeError, TypeError):
    camd.cycles.panorama_type = "EQUIRECTANGULAR"
cam = link(bpy.data.objects.new("pano", camd))
cam.rotation_euler = (math.pi / 2, 0, 0)    # image centre = north (+Y)
sc.camera = cam
camd.clip_start = 0.05


def view(src, dst, z=1.05):
    dx, dy = dst[0] - src[0], dst[1] - src[1]
    yaw = math.degrees(math.atan2(dx, dy))
    pitch = math.degrees(math.atan2(z - EYE, math.hypot(dx, dy)))
    return round((yaw + 180) % 360 - 180, 1), round(pitch, 1)


DOOR_T = (W - 0.05, sum(TERR_GAP) / 2)
DOOR_B = (sum(BED_DOOR) / 2, YA)
links_ = {
    "living": [("terrace", DOOR_T), ("bedroom", DOOR_B)],
    "bedroom": [("living", DOOR_B)],
    "terrace": [("living", DOOR_T)],
}
first = {"living": (-21.5, -5.0), "bedroom": (-18.6, -10.5), "terrace": (-40, -4.0)}
meta = {}
rooms = list(CAMS) if a.room == "all" else [a.room]
for r in rooms:
    cx, cy_ = CAMS[r]
    cam.location = (cx, cy_, EYE)
    mk = None
    if a.mark:
        mk = cyl("mark", cx + 2, cy_, 0.08, EYE - 0.08, EYE + 0.08, MAT["mark"], seg=12)
    meta[r] = {"camera": [cx, cy_, round(EYE + FLOOR_Z, 2)], "initialYaw": view((cx, cy_), first[r])[0],
               "hotspots": [{"targetRoomId": t, "yaw": view((cx, cy_), p)[0], "pitch": view((cx, cy_), p)[1]} for t, p in links_[r]]}
    sc.view_settings.exposure = a.exposure + {"living": 0.6, "bedroom": -0.1, "terrace": -0.3}[r]
    sc.render.filepath = os.path.join(a.out, f"pano_{r}{'_preview' if a.preview else ''}.png")
    bpy.ops.render.render(write_still=True)
    print("PANO", r, sc.render.filepath, json.dumps(meta[r]))
    if mk:
        bpy.data.objects.remove(mk, do_unlink=True)
json.dump(meta, open(os.path.join(a.out, "pano_meta.json"), "w"), indent=1)
print("DONE")
