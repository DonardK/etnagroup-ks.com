"""
Builds the PLACEHOLDER model for the Elsa 3D explorer (client/src/explorer/).

It follows every node-naming rule of docs/explorer/contract.md, so the web page can be built and tested
before the real ArchiCAD -> Blender -> GLB pipeline exists. The real pipeline overwrites
client/src/data/explorer.generated.json; the files written here are all prefixed `placeholder-`, so they
never collide with real assets.

Run with headless Blender 5.1 (from client/scripts/explorer):

  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --factory-startup --python make_placeholder.py

Optional arguments after `--`:  --out <dir>   --json <file>

What it writes
  <out>/placeholder-day.<md5>.glb        site, ext_<B>_<lvl>, roof_<B>, unit_<id> pick volumes (day colours)
  <out>/placeholder-night.<md5>.glb      same mesh names, night colours
  <out>/placeholder-int-A-typ.<md5>.glb  interior of one typical floor of block A (shared by all its levels)
  <out>/placeholder-int-B-typ.<md5>.glb  same for block B
  <out>/placeholder-poster.<md5>.webp    still render (1600x900) and placeholder-poster-720.<md5>.webp
  client/src/data/explorer.generated.json  with "placeholder": true

Compression: Blender 5.1's glTF exporter cannot write EXT_meshopt_compression itself (it only supports Draco,
and can call an external `gltfpack` binary that is not bundled). If a `gltfpack` executable is found (PATH or the
GLTFPACK environment variable) every GLB is passed through `gltfpack -cc -kn -km` (meshopt, node and material
names kept); otherwise the GLBs stay uncompressed. Textures are WebP either way.
"""

import bmesh
import bpy
import hashlib
import json
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
from mathutils import Vector

# ----------------------------------------------------------------------------------------------------------
# Paths
# ----------------------------------------------------------------------------------------------------------

HERE = os.path.dirname(os.path.abspath(__file__))
CLIENT = os.path.abspath(os.path.join(HERE, "..", ".."))


def _arg(flag, default):
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return argv[argv.index(flag) + 1] if flag in argv else default


OUT_DIR = os.path.abspath(_arg("--out", os.path.join(CLIENT, "public", "explorer", "elsa")))
JSON_PATH = os.path.abspath(_arg("--json", os.path.join(CLIENT, "src", "data", "explorer.generated.json")))
URL_PREFIX = "explorer/elsa/"

# ----------------------------------------------------------------------------------------------------------
# Model parameters (metres; glTF space: +Y up, -Z is north)
# ----------------------------------------------------------------------------------------------------------

LEVEL_H = 3.2   # floor to floor
SLAB = 0.3      # slab thickness; the slab of a level sits at the bottom of that level
WALL = 0.25     # exterior wall thickness
CEIL = 2.6      # partitions are cut here
INSET = 0.3     # pick volumes sit this far inside the footprint
PICK_TOP = LEVEL_H - SLAB  # floor to ceiling (under the next slab)

# Block A: L-shape, arm 1 along x (north), arm 2 along z (west). Block B is its point reflection.
A_OUTLINE = [(-44, -12), (-20, -12), (-20, -2), (-34, -2), (-34, 22), (-44, 22)]
A_UNITS = [  # (number, x0, x1, z0, z1)
    (1, -44, -32, -12, -2),
    (2, -32, -20, -12, -2),
    (3, -44, -34, -2, 10),
    (4, -44, -34, 10, 22),
]
# A unit's balcony: facade it opens on (outward direction in x,z) and the facade coordinate
A_BALCONY = {1: ((0, -1), "z0"), 2: ((0, 1), "z1"), 4: ((1, 0), "x1")}


def reflect(pts):
    return [(-x, -z) for x, z in pts]


def reflect_units(units):
    return [(n, -x1, -x0, -z1, -z0) for n, x0, x1, z0, z1 in units]


BLOCKS = {
    "A": {"name": "Blloku A", "listing": "/elsaresidence-bllokua", "levels": 8, "outline": A_OUTLINE, "units": A_UNITS},
    "B": {
        "name": "Blloku B",
        "listing": "/elsaresidence-bllokub",
        "levels": 7,
        "outline": reflect(A_OUTLINE),
        "units": reflect_units(A_UNITS),
    },
}

# Real floor-plan PDFs (client/src/data/apartmentCatalog.ts) and the real 360 tours of block A.
ELSA_PDF = "Residences Apartments/Elsa Residence PDF"
# area -> (pdf file, bedrooms, tourId or None, tour rooms)
TYPES_A = {
    66.39: ("Elsa-A-66.39m\u00b2.pdf", 1, "elsa-a-66-39", ["living", "kitchen_dining", "bedroom", "bathroom", "corridor", "terrace"]),
    74.4: ("Elsa-A-74.4m\u00b2.pdf", 2, "elsa-a-74-4", ["living", "kitchen_dining", "corridor", "bedroom", "bedroom_2", "bathroom", "terrace"]),
    74.43: ("Elsa-A-74.43m\u00b2.pdf", 1, None, []),
    82.3: ("Elsa-A-82.3m\u00b2.pdf", 2, "elsa-a-82-3", ["living", "kitchen_dining", "corridor", "bathroom", "wc", "bedroom", "bedroom_2", "terrace"]),
    93.37: ("Elsa-A-93.37m\u00b2.pdf", 2, None, []),
    108.4: ("Elsa-A-108.4m\u00b2.pdf", 3, "elsa-a-108-4", ["living", "kitchen_dining", "corridor", "bathroom", "wc", "bedroom_1", "bedroom_2", "bedroom_3", "terrace"]),
    114: ("Elsa-A-114m\u00b2.pdf", 3, None, []),
}
TYPES_B = {
    53.35: ("Elsa-B-53.35m\u00b2.pdf", 1),
    66.26: ("Elsa-B-66.26m\u00b2.pdf", 1),
    84.34: ("Elsa-B-84.34m\u00b2.pdf", 2),
    90.65: ("Elsa-B-90.65m\u00b2.pdf", 2),
    91.11: ("Elsa-B-91.11m\u00b2.pdf", 2),
    106.5: ("Elsa-B-106.5m\u00b2.pdf", 3),
    113.4: ("Elsa-B-113.40m\u00b2.pdf", 3),
    115.99: ("Elsa-B-115.99m\u00b2.pdf", 3),
}
A_PATTERN = [[74.4, 82.3, 66.39, 108.4], [93.37, 74.43, 82.3, 114], [66.39, 108.4, 74.4, 74.43]]
B_PATTERN = [[84.34, 53.35, 90.65, 106.5], [66.26, 91.11, 113.4, 84.34], [115.99, 66.26, 53.35, 91.11]]

CAMERA = {"target": [0, 12, 0], "position": [80, 60, 80], "minDistance": 25, "maxDistance": 220}
NORTH = [0, -1]
VFOV = 40  # the page uses the same vertical field of view, so the poster matches the first frame

# ----------------------------------------------------------------------------------------------------------
# Colours (sRGB hex). Day and night use the same material names, so both GLBs have identical structure.
# ----------------------------------------------------------------------------------------------------------

PALETTE = {
    "day": {
        "facade": "#ece5d2", "glass_lit": "#3d5a73", "glass_dark": "#3d5a73", "slab": "#cfcabd", "balcony": "#d9d3c2",
        "glass_rail": "#8fb0c4", "roof_slab": "#b9b5a8", "parapet": "#e3dcc9", "ground": "#9aab72", "path": "#bdb7a8",
        "trunk": "#6b5441", "leaf": "#6f8a4a", "neighbour": "#d8d3c6", "pick": "#ffffff",
    },
    "night": {
        "facade": "#3a4152", "glass_lit": "#ffcf7a", "glass_dark": "#1b2433", "slab": "#2e3443", "balcony": "#3b4252",
        "glass_rail": "#4a5c70", "roof_slab": "#272c39", "parapet": "#343b4b", "ground": "#1d2a24", "path": "#3a3d46",
        "trunk": "#2a211b", "leaf": "#1f3328", "neighbour": "#2b3040", "pick": "#ffffff",
    },
}
INTERIOR_PALETTE = {
    "floor": "#b9976a", "wall": "#efe9dc", "cap": "#262626", "sofa": "#7d8a63", "bed": "#ebe5d6", "table": "#8c6c4b",
    "kitchen": "#d9d4c8", "wardrobe": "#a98e6f",
}

# Materials named glass* / refl* are exported as standard PBR (not unlit): the page gives them sky reflections.
# name -> (metallic, roughness); the night variant of glass_lit also glows (emission).
PBR_MATS = {"glass_lit": (0.65, 0.06), "glass_dark": (0.65, 0.06), "glass_rail": (0.4, 0.08)}
NIGHT_GLOW = {"glass_lit": 2.2}

EXT_MATS = ["facade", "glass_lit", "glass_dark", "slab", "balcony", "glass_rail"]
ROOF_MATS = ["roof_slab", "parapet", "facade"]
SITE_MATS = ["ground", "path", "trunk", "leaf", "neighbour"]
INT_MATS = ["floor", "wall", "cap", "sofa", "bed", "table", "kitchen", "wardrobe"]

# ----------------------------------------------------------------------------------------------------------
# Small helpers
# ----------------------------------------------------------------------------------------------------------


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def hex_linear(h):
    return tuple(srgb_to_linear(c) for c in hex_rgb(h)) + (1.0,)


def V(x, y, z):
    """glTF space (x, y up, z) -> Blender space (x, -z, y). A proper rotation, so winding is preserved."""
    return Vector((x, -z, y))


def reset_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.worlds):
        for item in list(coll):
            coll.remove(item)


def make_unlit(name, hex_color, image=None):
    """Emission behind the 'Is Camera Ray' mix: the pattern Blender's glTF exporter writes as KHR_materials_unlit."""
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    light = nt.nodes.new("ShaderNodeLightPath")
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(light.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(clear.outputs[0], mix.inputs[1])
    nt.links.new(emit.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    emit.inputs["Color"].default_value = hex_linear(hex_color)
    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "REPEAT"
        nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
    mat.diffuse_color = hex_linear(hex_color)  # Workbench (poster) colour
    return mat


def make_pbr(name, hex_color, metallic, roughness, glow=0.0):
    """Principled BSDF -> glTF metallicRoughness material (stays lit in three.js, reflects the environment)."""
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    bsdf.inputs["Base Color"].default_value = hex_linear(hex_color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if glow > 0:
        bsdf.inputs["Emission Color"].default_value = hex_linear(hex_color)
        bsdf.inputs["Emission Strength"].default_value = glow
    mat.diffuse_color = hex_linear(hex_color)
    return mat


class MeshBuilder:
    """Collects faces in glTF space and turns them into one Blender object with several material slots."""

    def __init__(self, name, mat_names):
        self.name = name
        self.mat_names = mat_names
        self.bm = bmesh.new()
        self.uv = None

    def face(self, pts, normal, mat, uvs=None):
        n = Vector((0, 0, 0))
        for i, p in enumerate(pts):  # Newell normal in glTF space
            q = pts[(i + 1) % len(pts)]
            n.x += (p[1] - q[1]) * (p[2] + q[2])
            n.y += (p[2] - q[2]) * (p[0] + q[0])
            n.z += (p[0] - q[0]) * (p[1] + q[1])
        if n.dot(Vector(normal)) < 0:
            pts = list(reversed(pts))
            if uvs:
                uvs = list(reversed(uvs))
        verts = [self.bm.verts.new(V(*p)) for p in pts]
        f = self.bm.faces.new(verts)
        f.material_index = self.mat_names.index(mat)
        if uvs:
            if self.uv is None:
                self.uv = self.bm.loops.layers.uv.new("UVMap")
            for loop, uv in zip(f.loops, uvs):
                loop[self.uv].uv = uv
        return f

    def box(self, x0, x1, y0, y1, z0, z1, mat, top_mat=None):
        mats = {"+x": mat, "-x": mat, "+y": top_mat or mat, "-y": mat, "+z": mat, "-z": mat}
        self.face([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0), mats["+x"])
        self.face([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0), mats["-x"])
        self.face([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0), mats["+y"])
        self.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0), mats["-y"])
        self.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1), mats["+z"])
        self.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1), mats["-z"])

    def prism(self, poly, y0, y1, mat, top_mat=None):
        """Closed prism over a simple polygon [(x, z)...]."""
        n = len(poly)
        self.face([(x, y1, z) for x, z in poly], (0, 1, 0), top_mat or mat)
        self.face([(x, y0, z) for x, z in poly], (0, -1, 0), mat)
        for i in range(n):
            (ax, az), (bx, bz) = poly[i], poly[(i + 1) % n]
            nx, nz = outward(poly, (ax, az), (bx, bz))
            self.face([(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)], (nx, 0, nz), mat)

    def build(self, collection):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mat_names:
            me.materials.append(MATS[m])
        for poly in me.polygons:
            poly.use_smooth = False
        obj = bpy.data.objects.new(self.name, me)
        collection.objects.link(obj)
        return obj


def inside(poly, p):
    x, z = p
    hit = False
    for i in range(len(poly)):
        (x1, z1), (x2, z2) = poly[i], poly[(i + 1) % len(poly)]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            hit = not hit
    return hit


def outward(poly, a, b):
    """Outward unit normal (x, z) of polygon edge a->b."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    nx, nz = -dz / length, dx / length
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if inside(poly, (mid[0] + nx * 0.05, mid[1] + nz * 0.05)):
        nx, nz = -nx, -nz
    return nx, nz


MATS = {}


def make_materials(mode, site_image):
    MATS.clear()
    pal = PALETTE[mode]
    for key, hx in pal.items():
        if key in PBR_MATS:
            metallic, rough = PBR_MATS[key]
            MATS[key] = make_pbr(key, hx, metallic, rough, NIGHT_GLOW.get(key, 0.0) if mode == "night" else 0.0)
        else:
            MATS[key] = make_unlit(f"{key}", hx, site_image if key == "ground" else None)


def make_interior_materials():
    MATS.clear()
    for key, hx in INTERIOR_PALETTE.items():
        MATS[key] = make_unlit(key, hx)


def make_ground_image(mode):
    """Small tiling ground texture: exercises the WebP texture path of the loader."""
    size = 256
    img = bpy.data.images.new(f"ground_{mode}", size, size, alpha=False)
    base = hex_rgb(PALETTE[mode]["ground"])
    rng = random.Random(7 if mode == "day" else 11)
    px = []
    for y in range(size):
        for x in range(size):
            v = 0.5 + 0.22 * math.sin(x * 2 * math.pi / size * 3) * math.sin(y * 2 * math.pi / size * 2) + rng.uniform(-0.07, 0.07)
            px.extend((base[0] * (0.78 + 0.4 * v), base[1] * (0.78 + 0.4 * v), base[2] * (0.78 + 0.4 * v), 1.0))
    img.pixels = [min(1.0, max(0.0, c)) for c in px]
    # a generated image exports as an empty texture; round-trip it through a real file first
    tmp = os.path.join(tempfile.gettempdir(), f"elsa_ground_{mode}.png")
    img.filepath_raw = tmp
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    img = bpy.data.images.load(tmp)
    img.name = f"ground_{mode}"
    img.colorspace_settings.name = "sRGB"
    img.pack()
    return img


# ----------------------------------------------------------------------------------------------------------
# Units
# ----------------------------------------------------------------------------------------------------------


def level_y0(lvl):
    return lvl * LEVEL_H


def make_units():
    units = []
    for bid, blk in BLOCKS.items():
        for lvl in range(blk["levels"]):
            for n, x0, x1, z0, z1 in blk["units"]:
                pattern = (A_PATTERN if bid == "A" else B_PATTERN)[lvl % 3]
                area = pattern[n - 1]
                y0 = level_y0(lvl)
                bb0 = [x0 + INSET, y0, z0 + INSET]
                bb1 = [x1 - INSET, y0 + PICK_TOP, z1 - INSET]
                balcony = None
                if bid == "A" and n in A_BALCONY and lvl >= 1:
                    (dx, dz), _side = A_BALCONY[n]
                    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                    # the balcony slab sticks 1.6 m out of the facade; stand in its middle
                    fx = cx if dx == 0 else (x1 if dx > 0 else x0)
                    fz = cz if dz == 0 else (z1 if dz > 0 else z0)
                    balcony = {"pos": [fx + dx * 0.9, y0 + 1.55, fz + dz * 0.9], "dir": [dx, 0, dz]}
                if bid == "B" and n in (1, 2, 4) and lvl >= 1:
                    # block B is the point reflection of A, so its balconies face the opposite way
                    (dx, dz), _side = A_BALCONY[n]
                    dx, dz = -dx, -dz
                    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                    fx = cx if dx == 0 else (x1 if dx > 0 else x0)
                    fz = cz if dz == 0 else (z1 if dz > 0 else z0)
                    balcony = {"pos": [fx + dx * 0.9, y0 + 1.55, fz + dz * 0.9], "dir": [dx, 0, dz]}
                if bid == "A":
                    pdf, beds, tour, rooms = TYPES_A[area]
                    pdf_path = f"{ELSA_PDF}/Elsa Blloku A/{pdf}"
                    mirrored = bool(tour) and n in (3, 4)
                else:
                    pdf, beds = TYPES_B[area]
                    pdf_path = f"{ELSA_PDF}/Elsa Blloku B/{pdf}"
                    tour, rooms, mirrored = None, [], False
                room_list = []
                visit = [r for r in rooms if r != "terrace" or balcony]
                cols = max(1, math.ceil(math.sqrt(len(visit))))
                rws = max(1, math.ceil(len(visit) / cols))
                for i, rid in enumerate(visit):
                    if rid == "terrace":
                        room_list.append({"id": rid, "pos": [round(c, 3) for c in (balcony["pos"][0], y0 + 1.3, balcony["pos"][2])]})
                        continue
                    u = (i % cols + 0.5) / cols
                    v = (i // cols + 0.5) / rws
                    room_list.append({"id": rid, "pos": [
                        round(bb0[0] + 0.6 + u * (bb1[0] - bb0[0] - 1.2), 3), round(y0 + 1.3, 3),
                        round(bb0[2] + 0.6 + v * (bb1[2] - bb0[2] - 1.2), 3)]})
                units.append({
                    "id": f"{bid}-{lvl}-{n:02d}",
                    "block": bid,
                    "lvl": lvl,
                    "type": f"{bid}-{area:g}",
                    "pdfPath": pdf_path,
                    "area": area,
                    "bedrooms": beds,
                    "tourId": tour,
                    "mirrored": mirrored,
                    "center": [round(c, 3) for c in ((bb0[0] + bb1[0]) / 2, (bb0[1] + bb1[1]) / 2, (bb0[2] + bb1[2]) / 2)],
                    "bbox": [[round(c, 3) for c in bb0], [round(c, 3) for c in bb1]],
                    "balcony": None if balcony is None else {
                        "pos": [round(c, 3) for c in balcony["pos"]], "dir": [float(c) for c in balcony["dir"]]},
                    "rooms": room_list,
                    "_rect": (x0, x1, z0, z1),
                })
    return units


# ----------------------------------------------------------------------------------------------------------
# Scene content
# ----------------------------------------------------------------------------------------------------------


def build_ext(coll, bid, lvl, rng):
    blk = BLOCKS[bid]
    poly = blk["outline"]
    b = MeshBuilder(f"ext_{bid}_{lvl}", EXT_MATS)
    y0, y1 = level_y0(lvl), level_y0(lvl) + LEVEL_H - SLAB
    b.prism(poly, y0 - SLAB, y0, "slab")  # slab at the bottom of the level; its top is the open floor
    for i in range(len(poly)):
        a, c = poly[i], poly[(i + 1) % len(poly)]
        nx, nz = outward(poly, a, c)
        ix, iz = -nx * WALL, -nz * WALL  # inward offset
        x0, x1 = sorted((a[0], c[0]))
        z0, z1 = sorted((a[1], c[1]))
        # wall box: along the edge, WALL thick towards the inside
        wx0, wx1 = (x0, x1) if nx == 0 else (min(a[0], a[0] + ix), max(a[0], a[0] + ix))
        wz0, wz1 = (z0, z1) if nz == 0 else (min(a[1], a[1] + iz), max(a[1], a[1] + iz))
        b.box(wx0, wx1, y0, y1, wz0, wz1, "facade")
        # windows: flat boxes that stand 4 cm proud of the outside face
        length = (x1 - x0) if nz != 0 else (z1 - z0)
        count = int(length // 3.0)
        for k in range(count):
            t = (k + 0.5) / count
            lit = "glass_lit" if rng.random() < 0.45 else "glass_dark"
            if nz != 0:  # facade runs along x
                cx = x0 + t * length
                zf = a[1]
                zA, zB = (zf, zf + nz * 0.04) if nz > 0 else (zf + nz * 0.04, zf)
                b.box(cx - 0.8, cx + 0.8, y0 + 0.8, y0 + 2.3, zA, zB, lit)
            else:
                cz = z0 + t * length
                xf = a[0]
                xA, xB = (xf, xf + nx * 0.04) if nx > 0 else (xf + nx * 0.04, xf)
                b.box(xA, xB, y0 + 0.8, y0 + 2.3, cz - 0.8, cz + 0.8, lit)
    return b


def add_balconies(b, bid, lvl):
    """Balcony slab + glass railing for the units of this block/level that have one (see make_units)."""
    if lvl < 1:
        return
    y0 = level_y0(lvl)
    blk = BLOCKS[bid]
    for n, x0, x1, z0, z1 in blk["units"]:
        key = n
        if bid == "A" and n not in A_BALCONY:
            continue
        if bid == "B" and n not in (1, 2, 4):
            continue
        (dx, dz), _ = A_BALCONY[key]
        if bid == "B":
            dx, dz = -dx, -dz
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        fx = cx if dx == 0 else (x1 if dx > 0 else x0)
        fz = cz if dz == 0 else (z1 if dz > 0 else z0)
        depth, half = 1.8, 2.2
        if dx == 0:
            bx0, bx1 = fx - half, fx + half
            bz0, bz1 = (fz, fz + dz * depth) if dz > 0 else (fz + dz * depth, fz)
        else:
            bz0, bz1 = fz - half, fz + half
            bx0, bx1 = (fx, fx + dx * depth) if dx > 0 else (fx + dx * depth, fx)
        b.box(bx0, bx1, y0 - SLAB, y0, bz0, bz1, "balcony")
        # railing: three thin glass panels around the free edges
        t = 0.05
        if dx == 0:
            far = bz1 if dz > 0 else bz0
            b.box(bx0, bx1, y0, y0 + 1.0, far - t if dz > 0 else far, far if dz > 0 else far + t, "glass_rail")
            b.box(bx0, bx0 + t, y0, y0 + 1.0, bz0, bz1, "glass_rail")
            b.box(bx1 - t, bx1, y0, y0 + 1.0, bz0, bz1, "glass_rail")
        else:
            far = bx1 if dx > 0 else bx0
            b.box(far - t if dx > 0 else far, far if dx > 0 else far + t, y0, y0 + 1.0, bz0, bz1, "glass_rail")
            b.box(bx0, bx1, y0, y0 + 1.0, bz0, bz0 + t, "glass_rail")
            b.box(bx0, bx1, y0, y0 + 1.0, bz1 - t, bz1, "glass_rail")


def build_roof(coll, bid):
    blk = BLOCKS[bid]
    poly = blk["outline"]
    top = level_y0(blk["levels"])
    b = MeshBuilder(f"roof_{bid}", ROOF_MATS)
    b.prism(poly, top - SLAB, top, "roof_slab")
    for i in range(len(poly)):
        a, c = poly[i], poly[(i + 1) % len(poly)]
        nx, nz = outward(poly, a, c)
        x0, x1 = sorted((a[0], c[0]))
        z0, z1 = sorted((a[1], c[1]))
        t = 0.2
        wx0, wx1 = (x0, x1) if nx == 0 else (min(a[0], a[0] - nx * t), max(a[0], a[0] - nx * t))
        wz0, wz1 = (z0, z1) if nz == 0 else (min(a[1], a[1] - nz * t), max(a[1], a[1] - nz * t))
        b.box(wx0, wx1, top, top + 0.8, wz0, wz1, "parapet")
    # stair tower near the corner of the L
    cx = sum(p[0] for p in poly) / len(poly)
    cz = sum(p[1] for p in poly) / len(poly)
    b.box(cx - 2.5, cx + 2.5, top, top + 2.8, cz - 2.5, cz + 2.5, "facade")
    return b


def build_site(coll, rng):
    b = MeshBuilder("site", SITE_MATS)
    g = 300.0
    b.face([(-g, -0.06, -g), (g, -0.06, -g), (g, -0.06, g), (-g, -0.06, g)], (0, 1, 0), "ground",
           uvs=[(0, 0), (60, 0), (60, 60), (0, 60)])
    for bid in BLOCKS:  # paved apron round each block
        b.prism([(x + dx, z + dz) for (x, z), (dx, dz) in zip(BLOCKS[bid]["outline"], _apron(bid))], -0.06, -0.0, "path")
    b.box(-60, 60, -0.06, 0.0, -6, 6, "path")  # path between the blocks
    b.box(-3, 3, -0.06, 0.0, -60, 60, "path")
    for _ in range(46):  # trees
        x, z = rng.uniform(-120, 120), rng.uniform(-120, 120)
        if any(inside(grow(BLOCKS[k]["outline"], 7), (x, z)) for k in BLOCKS) or abs(x) < 8 and abs(z) < 62 or abs(z) < 8 and abs(x) < 62:
            continue
        h = rng.uniform(5, 9)
        b.box(x - 0.2, x + 0.2, 0, h * 0.4, z - 0.2, z + 0.2, "trunk")
        r = h * 0.28
        b.box(x - r, x + r, h * 0.35, h, z - r, z + r, "leaf")
    for cx, cz, w, d, h in [(-110, 60, 30, 20, 21), (100, -70, 26, 26, 16), (30, 105, 40, 16, 12), (-95, -90, 24, 18, 24)]:
        b.box(cx - w / 2, cx + w / 2, 0, h, cz - d / 2, cz + d / 2, "neighbour")
    return b


def _apron(bid):
    return [(0, 0)] * len(BLOCKS[bid]["outline"])


def grow(poly, amount):
    """Crude polygon grow: push every vertex away from the centroid (only used to keep trees off the buildings)."""
    cx = sum(p[0] for p in poly) / len(poly)
    cz = sum(p[1] for p in poly) / len(poly)
    return [(x + (amount if x > cx else -amount), z + (amount if z > cz else -amount)) for x, z in poly]


def build_picks(coll, units):
    objs = []
    for u in units:
        b = MeshBuilder(f"unit_{u['id']}", ["pick"])
        (x0, y0, z0), (x1, y1, z1) = u["bbox"]
        b.box(x0, x1, y0, y1, z0, z1, "pick")
        objs.append(b.build(coll))
    return objs


def build_main(mode, units):
    reset_scene()
    coll = bpy.context.scene.collection
    make_materials(mode, make_ground_image(mode))
    rng = random.Random(1)
    build_site(coll, rng).build(coll)
    for bid, blk in BLOCKS.items():
        for lvl in range(blk["levels"]):
            b = build_ext(coll, bid, lvl, rng)
            add_balconies(b, bid, lvl)
            b.build(coll)
        build_roof(coll, bid).build(coll)
    build_picks(coll, units)


def build_interior(bid, units):
    reset_scene()
    coll = bpy.context.scene.collection
    make_interior_materials()
    b = MeshBuilder(f"int_{bid}_typ", INT_MATS)
    lvl = 1 if bid == "A" else 0
    for u in units:
        if u["block"] != bid or u["lvl"] != lvl:
            continue
        x0, x1, z0, z1 = u["_rect"]
        x0, x1, z0, z1 = x0 + WALL, x1 - WALL, z0 + WALL, z1 - WALL
        b.box(x0, x1, 0.0, 0.03, z0, z1, "floor")
        w, d = x1 - x0, z1 - z0
        long_x = w >= d
        t = 0.12
        # inner partition splitting living side and sleeping side, with a 1 m doorway
        if long_x:
            cut = x0 + w * 0.58
            b.box(cut - t / 2, cut + t / 2, 0.0, CEIL, z0, z0 + d * 0.35, "wall", "cap")
            b.box(cut - t / 2, cut + t / 2, 0.0, CEIL, z0 + d * 0.35 + 1.0, z1, "wall", "cap")
            sx, sz = (x0 + 0.6, z0 + 1.0), (1.0, 2.2)           # sofa
            bx, bz = (cut + 0.4, z1 - 2.1), (2.0, 1.7)         # bed
            kx, kz = (x0 + 0.1, z1 - 0.7), (3.2, 0.6)          # kitchen counter
            tx, tz = (x0 + 2.4, z0 + 1.6), (1.1, 1.1)          # table
            wx, wz = (cut + 0.3, z0 + 0.1), (2.2, 0.6)         # wardrobe
        else:
            cut = z0 + d * 0.58
            b.box(x0, x0 + w * 0.35, 0.0, CEIL, cut - t / 2, cut + t / 2, "wall", "cap")
            b.box(x0 + w * 0.35 + 1.0, x1, 0.0, CEIL, cut - t / 2, cut + t / 2, "wall", "cap")
            sx, sz = (x0 + 1.0, z0 + 0.6), (2.2, 1.0)
            bx, bz = (x1 - 2.1, cut + 0.4), (1.7, 2.0)
            kx, kz = (x1 - 0.7, z0 + 0.1), (0.6, 3.2)
            tx, tz = (x0 + 1.6, z0 + 2.4), (1.1, 1.1)
            wx, wz = (x0 + 0.1, cut + 0.3), (0.6, 2.2)
        b.box(sx[0], sx[0] + sz[0], 0.0, 0.8, sx[1], sx[1] + sz[1], "sofa")
        b.box(bx[0], bx[0] + bz[0], 0.0, 0.5, bx[1], bx[1] + bz[1], "bed")
        b.box(kx[0], kx[0] + kz[0], 0.0, 0.9, kx[1], kx[1] + kz[1], "kitchen")
        b.box(tx[0], tx[0] + tz[0], 0.0, 0.75, tx[1], tx[1] + tz[1], "table")
        b.box(wx[0], wx[0] + wz[0], 0.0, 2.1, wx[1], wx[1] + wz[1], "wardrobe")
    # walls between the units of the floor, cut at ceiling height
    rects = [u["_rect"] for u in units if u["block"] == bid and u["lvl"] == lvl]
    for i, (ax0, ax1, az0, az1) in enumerate(rects):
        for (bx0, bx1, bz0, bz1) in rects[i + 1:]:
            if abs(ax1 - bx0) < 1e-6 or abs(bx1 - ax0) < 1e-6:  # touch along a z line
                x = ax1 if abs(ax1 - bx0) < 1e-6 else ax0
                lo, hi = max(az0, bz0), min(az1, bz1)
                if hi > lo:
                    b.box(x - 0.1, x + 0.1, 0.0, CEIL, lo, hi, "wall", "cap")
            if abs(az1 - bz0) < 1e-6 or abs(bz1 - az0) < 1e-6:  # touch along an x line
                z = az1 if abs(az1 - bz0) < 1e-6 else az0
                lo, hi = max(ax0, bx0), min(ax1, bx1)
                if hi > lo:
                    b.box(lo, hi, 0.0, CEIL, z - 0.1, z + 0.1, "wall", "cap")
    b.build(coll)


# ----------------------------------------------------------------------------------------------------------
# Export
# ----------------------------------------------------------------------------------------------------------


def export_glb(path):
    kwargs = dict(
        filepath=path, export_format="GLB", use_selection=False, export_apply=True, export_yup=True,
        export_materials="EXPORT", export_image_format="WEBP", export_normals=False, export_cameras=False,
        export_lights=False, export_extras=False, export_texcoords=True, export_attributes=False,
    )
    known = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    bpy.ops.export_scene.gltf(**{k: v for k, v in kwargs.items() if k in known})


GLTFPACK = os.environ.get("GLTFPACK") or shutil.which("gltfpack")


def pack_meshopt(path):
    """meshopt-compress a GLB in place when gltfpack is available. -kn/-km keep node and material names."""
    if not GLTFPACK:
        return False
    tmp = path + ".packed.glb"
    subprocess.run([GLTFPACK, "-i", path, "-o", tmp, "-cc", "-kn", "-km", "-noq"], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.replace(tmp, path)
    return True


def hashed(path):
    with open(path, "rb") as fh:
        digest = hashlib.md5(fh.read()).hexdigest()[:8]
    root, ext = os.path.splitext(path)
    final = f"{root}.{digest}{ext}"
    os.replace(path, final)
    return os.path.basename(final)


def export_hashed(name):
    path = os.path.join(OUT_DIR, f"{name}.glb")
    export_glb(path)
    pack_meshopt(path)
    return hashed(path)


# ----------------------------------------------------------------------------------------------------------
# Sky (equirectangular WebP: scene background + reflection map on the page)
# ----------------------------------------------------------------------------------------------------------


def render_sky(mode, name):
    """1024x512 equirect: zenith -> horizon gradient, sun/moon glow, soft clouds (day) or stars (night)."""
    import numpy as np

    w, h = 1024, 512
    u = (np.arange(w) + 0.5) / w                  # 0..1 around
    v = (np.arange(h) + 0.5) / h                  # 0 = bottom, 1 = top
    lat = (v - 0.5) * math.pi                     # -90..+90 degrees
    az = (u - 0.5) * 2 * math.pi
    LAT, AZ = np.meshgrid(lat, az, indexing="ij")
    up = np.clip(np.sin(LAT), 0, 1)               # 0 at the horizon, 1 at the zenith
    if mode == "day":
        zenith, horizon, below = np.array(hex_rgb("#4f86c2")), np.array(hex_rgb("#e6ede8")), np.array(hex_rgb("#d4dccf"))
        t = up[..., None] ** 0.55
        img = horizon * (1 - t) + zenith * t
        img = np.where((LAT < 0)[..., None], below * (1 - np.clip(-np.sin(LAT), 0, 1)[..., None] * 0.25) , img)
        sun_az, sun_el = math.radians(35), math.radians(38)
        d = np.arccos(np.clip(np.sin(LAT) * math.sin(sun_el) + np.cos(LAT) * math.cos(sun_el) * np.cos(AZ - sun_az), -1, 1))
        img = img + np.array([1.0, 0.93, 0.78]) * (np.exp(-(d / 0.035) ** 2) * 1.2 + np.exp(-(d / 0.35) ** 2) * 0.22)[..., None]
        rng = np.random.default_rng(3)
        noise = 0.5
        for k in range(1, 7):  # soft clouds from a few smooth waves
            noise = noise + 0.16 / k * np.sin(AZ * (2 + k) + rng.uniform(0, 6.28) + 2.5 * np.sin(LAT * 5 * k)) * np.sin(LAT * (3 + 2 * k) + rng.uniform(0, 6.28))
        cloud = np.clip((noise - 0.33) * 3.0, 0, 1) * np.clip(np.sin(LAT) * 3, 0, 1) * 0.55
        img = img * (1 - cloud[..., None]) + np.array([1, 1, 1]) * cloud[..., None]
    else:
        zenith, horizon = np.array(hex_rgb("#070c1d")), np.array(hex_rgb("#2b3552"))
        t = up[..., None] ** 0.6
        img = horizon * (1 - t) + zenith * t
        img = np.where((LAT < 0)[..., None], horizon * 0.8, img)
        rng = np.random.default_rng(5)
        stars = (rng.random((h, w)) > 0.9985) * np.clip(np.sin(LAT) * 2, 0, 1)
        img = img + stars[..., None] * 0.9
        moon_az, moon_el = math.radians(-50), math.radians(30)
        d = np.arccos(np.clip(np.sin(LAT) * math.sin(moon_el) + np.cos(LAT) * math.cos(moon_el) * np.cos(AZ - moon_az), -1, 1))
        img = img + np.array([0.85, 0.9, 1.0]) * (np.exp(-(d / 0.03) ** 2) * 1.1 + np.exp(-(d / 0.3) ** 2) * 0.1)[..., None]
    img = np.clip(img, 0, 1)
    rgba = np.concatenate([img, np.ones((h, w, 1))], axis=2)  # Blender image rows already run bottom -> top
    image = bpy.data.images.new(name, w, h, alpha=False)
    image.pixels = rgba.astype(np.float32).ravel().tolist()
    path = os.path.join(OUT_DIR, f"{name}.webp")
    image.filepath_raw = path
    image.file_format = "WEBP"
    image.save()
    bpy.data.images.remove(image)
    return hashed(path)


# ----------------------------------------------------------------------------------------------------------
# Poster
# ----------------------------------------------------------------------------------------------------------


def render_poster(width, height, name):
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("poster_cam")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = 24.0
    cam_data.lens = 12.0 / math.tan(math.radians(VFOV) / 2)  # vertical fov = VFOV, like the page
    cam = bpy.data.objects.new("poster_cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = V(*CAMERA["position"])
    direction = V(*CAMERA["target"]) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    for obj in bpy.data.objects:
        if obj.name.startswith("unit_"):
            obj.hide_render = True
    world = bpy.data.worlds.new("sky")
    world.color = hex_rgb("#cfe0ea")
    scene.world = world
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.display.shading.light = "FLAT"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.render_aa = "8"
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 82
    path = os.path.join(OUT_DIR, f"{name}.webp")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return hashed(path)


# ----------------------------------------------------------------------------------------------------------
# Main
# ----------------------------------------------------------------------------------------------------------


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for name in os.listdir(OUT_DIR):  # drop earlier placeholder output only
        if name.startswith("placeholder-"):
            os.remove(os.path.join(OUT_DIR, name))

    units = make_units()

    build_main("day", units)
    poster = render_poster(1600, 900, "placeholder-poster")
    poster_small = render_poster(720, 405, "placeholder-poster-720")
    day = export_hashed("placeholder-day")
    sky_day = render_sky("day", "placeholder-sky-day")
    sky_night = render_sky("night", "placeholder-sky-night")

    build_main("night", units)
    night = export_hashed("placeholder-night")

    interiors = {}
    for bid, blk in BLOCKS.items():
        build_interior(bid, units)
        fname = export_hashed(f"placeholder-int-{bid}-typ")
        for lvl in range(blk["levels"]):
            interiors[f"{bid}_{lvl}"] = {"url": URL_PREFIX + fname, "offset": [0, round(level_y0(lvl), 3), 0]}

    blocks = []
    for bid, blk in BLOCKS.items():
        blocks.append({
            "id": bid,
            "name": blk["name"],
            "listing": blk["listing"],
            "levels": [
                {"lvl": lvl, "label": "P" if lvl == 0 else f"K{lvl}", "y0": round(level_y0(lvl), 3), "y1": round(level_y0(lvl) + LEVEL_H, 3)}
                for lvl in range(blk["levels"])
            ],
        })
    for u in units:
        u.pop("_rect")

    data = {
        "version": 1,
        "placeholder": True,
        "north": NORTH,
        "assets": {
            "model": URL_PREFIX + day,
            "night": URL_PREFIX + night,
            "poster": URL_PREFIX + poster,
            "environment": URL_PREFIX + sky_day,
            "environmentNight": URL_PREFIX + sky_night,
            "posterSmall": URL_PREFIX + poster_small,
            "interiors": interiors,
        },
        "camera": CAMERA,
        "blocks": blocks,
        "units": units,
    }
    with open(JSON_PATH, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"placeholder model written: {len(units)} units, meshopt={'yes' if GLTFPACK else 'no (gltfpack not found)'}")
    print("files:", sorted(f for f in os.listdir(OUT_DIR) if f.startswith("placeholder-")))


main()
