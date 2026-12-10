"""Pick volumes of the explorer: one closed prism per unit (floor to ceiling), node name unit_<id>.

blender -b --factory-startup --python build_picks.py -- --units units_site.json --out picks_raw.glb
"""
import argparse
import json
import sys

import bmesh
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--units", required=True)
ap.add_argument("--out", required=True)
a = ap.parse_args(argv)
d = json.load(open(a.units))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
mat = bpy.data.materials.new("pick")
mat.use_nodes = True
mat.diffuse_color = (1, 0.2, 0.2, 0.2)
for u in d["units"]:
    bm = bmesh.new()
    pts = u["_foot"]
    # plan coords: x = x, y = -z (glTF z is south), so the exporter's Y-up conversion gives back (x, y0..y1, z)
    vs = [bm.verts.new((x, -z, u["_y0"])) for x, z in pts]
    try:
        f = bm.faces.new(vs)
    except ValueError:
        continue
    if f.normal.z > 0:
        f.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)]
    for v in top:
        v.co.z = u["_y1"]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("unit_" + u["id"])
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new("unit_" + u["id"], me)
    sc.collection.objects.link(o)
print("PICKS", len(d["units"]))
bpy.ops.export_scene.gltf(filepath=a.out, export_format="GLB", export_yup=True, export_materials="EXPORT", export_apply=True)
