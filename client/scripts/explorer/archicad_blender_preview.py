"""Import an Archicad export into headless Blender, report what survived and render a 3/4 overview.

Run:
    blender.exe -b --factory-startup --python archicad_blender_preview.py -- \
        --input model.fbx --out preview.png [--width 1600] [--stats stats.json] [--scale 1.0]

Supports .fbx, .obj, .glb/.gltf, .dae (Blender 5 has no Collada importer: it will fail) and
.ifc (only when the Bonsai/ifcopenshell Python module is available to Blender).
Prints object count, triangle count, bounding box, material count and the first object names.
The render is a Workbench render (flat colours from materials) from a south-east high 3/4 view.
"""
import argparse
import json
import math
import os
import sys

import bpy
import mathutils


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=1600)
    ap.add_argument("--stats")
    ap.add_argument("--scale", type=float, default=1.0, help="global scale for importers that support it")
    ap.add_argument("--focus", help="x,y,radius in metres (model Z-up): frame only this area")
    ap.add_argument("--zmax", type=float, help="hide objects whose lowest point is above this height (dollhouse cut)")
    ap.add_argument("--hide-prefix", action="append", default=[], help="hide objects whose name starts with this (render only)")
    return ap.parse_args(argv)


def do_import(path, scale):
    ext = os.path.splitext(path)[1].lower()
    if ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path, global_scale=scale)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path, global_scale=scale)
    elif ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".dae":
        bpy.ops.wm.collada_import(filepath=path)
    elif ext == ".ifc":
        import bonsai.bim.import_ifc as imp  # noqa: F401  (needs the Bonsai add-on)
        raise RuntimeError("IFC import through Bonsai is not scripted here; use archicad_ifc_to_obj.py")
    else:
        raise RuntimeError("unsupported " + ext)


def main():
    a = parse()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    do_import(a.input, a.scale)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = 0
    mn = mathutils.Vector((1e18,) * 3)
    mx = mathutils.Vector((-1e18,) * 3)
    for o in meshes:
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            mn = mathutils.Vector((min(mn[i], w[i]) for i in range(3)))
            mx = mathutils.Vector((max(mx[i], w[i]) for i in range(3)))
    mats = {m.name for o in meshes for m in o.data.materials if m}
    stats = {"objects": len(bpy.context.scene.objects), "meshes": len(meshes), "triangles": tris,
             "materials": len(mats), "bbox_min": list(mn), "bbox_max": list(mx),
             "names": [o.name for o in meshes[:40]], "collections": [c.name for c in bpy.data.collections][:40]}
    print("STATS", json.dumps(stats))
    if a.stats:
        json.dump(stats, open(a.stats, "w"), indent=1)
    if not meshes:
        return

    for o in meshes:
        if any(o.name.startswith(p) for p in a.hide_prefix):
            o.hide_render = True

    if a.zmax is not None:
        for o in meshes:
            if (o.matrix_world @ mathutils.Vector(o.bound_box[0])).z > a.zmax:
                o.hide_render = True
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.render.resolution_x = a.width
    sc.render.resolution_y = int(a.width * 0.625)
    sc.render.filepath = os.path.abspath(a.out)
    sc.render.image_settings.file_format = "PNG"
    sc.world = bpy.data.worlds.new("w")
    sc.world.color = (0.85, 0.9, 0.95)

    # Orientation: Archicad exports are Z-up in metres after FBX/OBJ import (Blender converts axes).
    # frame on the central 90% of object centres so far-away terrain pieces do not shrink the building
    cs = [(o.matrix_world @ mathutils.Vector(o.bound_box[0])) for o in meshes]
    def pct(i, q):
        v = sorted(c[i] for c in cs)
        return v[min(len(v) - 1, int(len(v) * q))]
    lo = mathutils.Vector((pct(i, 0.05) for i in range(3)))
    hi = mathutils.Vector((pct(i, 0.95) for i in range(3)))
    centre = (lo + hi) / 2
    size = max((hi - lo).length, 10.0)
    if a.focus:
        fx, fy, fr = (float(v) for v in a.focus.split(","))
        centre = mathutils.Vector((fx, fy, (lo.z + hi.z) / 2))
        size = fr * 2
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.clip_end = size * 10
    cam.data.lens = 35
    d = size * 1.1
    cam.location = centre + mathutils.Vector((d * 0.6, -d * 0.7, d * 0.55))
    cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    bpy.ops.render.render(write_still=True)
    print("RENDERED", a.out)


main()
