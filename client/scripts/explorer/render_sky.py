"""Equirectangular sky images for the explorer (day and night), in the layout three.js expects.

blender -b --factory-startup --python render_sky.py -- --mode day --out sky-day.png [--az 235 --el 42] [--w 2048]

three.js equirect: u = atan2(z, x) / 2pi + 0.5 (glTF axes: +X east, -Z north, +Z south), v = asin(y) / pi + 0.5.
So the image centre looks east and moving right turns towards the south. The sun sits at compass bearing --az
(0 = north = ArchiCAD +Y) and elevation --el, exactly where the baked Sun lamp is (ex_bake.set_world).
"""
import argparse
import math
import os
import sys

import bpy
import mathutils

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ex_bake as K  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--mode", default="day")
ap.add_argument("--out", required=True)
ap.add_argument("--az", type=float, default=235.0)
ap.add_argument("--el", type=float, default=42.0)
ap.add_argument("--w", type=int, default=2048)
ap.add_argument("--samples", type=int, default=24)
ap.add_argument("--sun-rot", type=float, default=None)
a = ap.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
K.setup_cycles(a.samples, denoise=False)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
cam.data.type = "PANO"
try:
    cam.data.panorama_type = "EQUIRECTANGULAR"
except Exception:
    cam.data.cycles.panorama_type = "EQUIRECTANGULAR"
cam.data.clip_end = 1000
cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)    # forward = +X (east)
sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = a.w, a.w // 2
sc.render.image_settings.file_format = "PNG"
sc.render.resolution_x, sc.render.resolution_y = a.w, a.w // 2


def render(path):
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def sun_dir(path):
    """Direction (Blender world, +X east/+Y north) of the brightest pixel of the rendered equirect."""
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = list(img.pixels)
    best, bi = -1, 0
    for i in range(0, len(px), 4):
        v = px[i] + px[i + 1] + px[i + 2]
        if v > best:
            best, bi = v, i // 4
    x, y = bi % w, bi // w
    u, v = (x + 0.5) / w, (y + 0.5) / h
    lon = (u - 0.5) * 2 * math.pi        # 0 = east, positive towards the south
    lat = (v - 0.5) * math.pi
    # three.js direction: x = cos(lat) cos(lon), z = cos(lat) sin(lon), y = sin(lat);  blender: X = x, Y = -z, Z = y
    d = mathutils.Vector((math.cos(lat) * math.cos(lon), -math.cos(lat) * math.sin(lon), math.sin(lat)))
    bpy.data.images.remove(img)
    return d


K.set_world(a.mode, a.az, a.el)
render(a.out)
# check: where is the brightest spot of the render?
d = sun_dir(a.out)
want = K._sun_vec(a.az if a.mode == "day" else (a.az + 150) % 360, 0)
err = math.degrees(math.atan2(d.x, d.y) - math.atan2(want.x, want.y))
print("SKY", a.out, "bearing error", round((err + 180) % 360 - 180, 2), "elevation", round(math.degrees(math.asin(max(-1, min(1, d.z)))), 1))
