"""Render quick Workbench views of an imported .blend (see ac_import.py).
--blend file  --out prefix  --views "name:cx,cy,cz,dist,azimuthDeg,elevDeg[,ortho]" ...  [--hide FU]  [--zmax z]
"""
import argparse, math, sys
import bpy, mathutils
argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True); ap.add_argument("--out", required=True)
ap.add_argument("--view", action="append", default=[]); ap.add_argument("--hide", action="append", default=[])
ap.add_argument("--tex", action="store_true"); ap.add_argument("--zmax", type=float); ap.add_argument("--w", type=int, default=1400); ap.add_argument("--h", type=int, default=900)
a = ap.parse_args(argv)
bpy.ops.wm.open_mainfile(filepath=a.blend)
sc = bpy.context.scene
for o in sc.objects:
    if any(o.name.startswith(p) for p in a.hide): o.hide_render = True
    if a.zmax is not None and o.type == "MESH":
        if min((o.matrix_world @ mathutils.Vector(c)).z for c in o.bound_box) > a.zmax: o.hide_render = True
sc.render.engine = "BLENDER_WORKBENCH"
sc.display.shading.light = "FLAT" if a.tex else "STUDIO"; sc.display.shading.color_type = "TEXTURE" if a.tex else "MATERIAL"
if a.tex:
    sc.view_settings.view_transform = "Standard"
sc.render.resolution_x, sc.render.resolution_y = a.w, a.h
sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.85, 0.9, 0.95)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
for v in a.view:
    name, rest = v.split(":")
    p = rest.split(",")
    cx, cy, cz, d, az, el = map(float, p[:6])
    ortho = len(p) > 6
    c = mathutils.Vector((cx, cy, cz))
    azr, elr = math.radians(az), math.radians(el)
    cam.location = c + mathutils.Vector((math.sin(azr) * math.cos(elr), -math.cos(azr) * math.cos(elr), math.sin(elr))) * d
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    if ortho:
        cam.data.type = "ORTHO"; cam.data.ortho_scale = float(p[6])
    else:
        cam.data.type = "PERSP"; cam.data.lens = 35
    cam.data.clip_start = 0.5; cam.data.clip_end = 3000
    sc.render.filepath = a.out + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("RENDERED", sc.render.filepath)
