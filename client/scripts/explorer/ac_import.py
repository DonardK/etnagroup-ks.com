"""Import an ArchiCAD FBX into headless Blender, dump a per-object table (name, bbox, tris, materials) as JSON and
save the scene as a .blend for the later stages.

blender -b --factory-startup --threads 4 --python ac_import.py -- --input A_ac.fbx --table A_objects.json --blend A_import.blend
"""
import argparse, json, sys
import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--input", required=True)
ap.add_argument("--table", required=True)
ap.add_argument("--blend")
a = ap.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=a.input)
rows = []
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    m = o.data
    bb = [o.matrix_world @ __import__("mathutils").Vector(c) for c in o.bound_box]
    mn = [min(v[i] for v in bb) for i in range(3)]
    mx = [max(v[i] for v in bb) for i in range(3)]
    tris = sum(len(p.vertices) - 2 for p in m.polygons)
    rows.append({"name": o.name, "mesh": m.name, "bbox": mn + mx, "tris": tris, "verts": len(m.vertices),
                 "mats": [s.material.name if s.material else None for s in o.material_slots],
                 "parent": o.parent.name if o.parent else None})
json.dump(rows, open(a.table, "w"))
print("OBJECTS", len(rows), "TRIS", sum(r["tris"] for r in rows))
print("MATERIALS", sorted({mm for r in rows for mm in r["mats"] if mm}))
if a.blend:
    bpy.ops.wm.save_as_mainfile(filepath=a.blend)
