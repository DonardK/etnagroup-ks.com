"""Sample the terrain meshes of an imported ArchiCAD blend on a grid (ray casts from above) for the A / BCD alignment check.
blender -b --python terr_grid.py -- --blend X.blend --out grid.json"""
import argparse, json, sys
import bpy, mathutils
argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser(); ap.add_argument("--blend", required=True); ap.add_argument("--out", required=True)
a = ap.parse_args(argv)
bpy.ops.wm.open_mainfile(filepath=a.blend)
dg = bpy.context.evaluated_depsgraph_get()
tr = {o.name: o for o in bpy.context.scene.objects if o.name.startswith("TR")}
res = {}
for xi in range(540, 700, 8):
    for yi in range(-50, 100, 8):
        ok, loc, n, i, obj, m = bpy.context.scene.ray_cast(dg, mathutils.Vector((xi, yi, 300)), mathutils.Vector((0, 0, -1)))
        # the terrain objects only: step through hits that are not terrain
        z = None
        origin = mathutils.Vector((xi, yi, 300))
        for _ in range(8):
            ok, loc, n, i, obj, m = bpy.context.scene.ray_cast(dg, origin, mathutils.Vector((0, 0, -1)))
            if not ok:
                break
            if obj.name in tr:
                z = (obj.name, round(loc.z, 3))
                break
            origin = loc - mathutils.Vector((0, 0, 0.001))
        res[f"{xi},{yi}"] = z
json.dump(res, open(a.out, "w"))
print("GRID", sum(1 for v in res.values() if v))
