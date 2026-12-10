"""Bake the exterior of the explorer with Cycles and export a raw GLB (baked unlit atlases + PBR glass).

blender -b --factory-startup --python bake_run.py -- --blend world.blend --tag elsa --out dir --res 4096 --site-res 4096 \
        --samples 128 --mode day|night [--preview img.png --cam cx,cy,cz,dist,az,el]

Needs world.blend from build_site.py (ext_*, roof_*, site_ground, site_trees in site coordinates).
Writes in --out:  bk_<tag>_<mode>.png, bk_<tag>_site_<mode>.png, <tag>_<mode>.blend, <tag>_<mode>_raw.glb
Structure of every ext_/roof_ node:  primitives [atlas (bk_), glass_win, glass_lit, bk_flat]  - identical for day and night,
so the web side can swap materials by mesh name.
"""
import argparse
import math
import os
import random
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
ap.add_argument("--tag", default="elsa")
ap.add_argument("--out", required=True)
ap.add_argument("--res", type=int, default=4096)
ap.add_argument("--site-res", type=int, default=4096)
ap.add_argument("--samples", type=int, default=128)
ap.add_argument("--mode", default="day")
ap.add_argument("--az", type=float, default=235.0)
ap.add_argument("--el", type=float, default=42.0)
ap.add_argument("--lit", type=float, default=0.38, help="share of windows that glow at night")
ap.add_argument("--preview")
ap.add_argument("--cam", default="0,0,12,120,215,28")
ap.add_argument("--no-export", action="store_true")
ap.add_argument("--groups", default="A,B;C,D", help="blocks sharing one atlas, groups separated by ;")
HAZE_DISPLAY = {"day": (0.78, 0.82, 0.80), "night": (0.02, 0.03, 0.055)}
ap.add_argument("--env", help="equirect sky image used as the world (poster)")
ap.add_argument("--env-strength", type=float, default=1.0)
ap.add_argument("--baked-ground", help="poster: show the baked ground atlas (with its fade) instead of the procedural lawn")
ap.add_argument("--cam-pos")
ap.add_argument("--cam-target", default="0,0,12")
ap.add_argument("--lens", type=float, default=35)
ap.add_argument("--size", default="1500,900")
a = ap.parse_args(argv)

bpy.ops.wm.open_mainfile(filepath=a.blend)
sc = bpy.context.scene
ext_objs = sorted([o for o in sc.objects if re.match(r"^(ext|roof)_", o.name) and o.type == "MESH"], key=lambda o: o.name)
ground = bpy.data.objects.get("site_ground")
trees = bpy.data.objects.get("site_trees")
haze = bpy.data.objects.get("site_haze")
for o in list(sc.objects):
    if o.type == "MESH" and o not in ext_objs and o not in (ground, trees, haze):
        bpy.data.objects.remove(o, do_unlink=True)
for o in ext_objs:
    for uv in list(o.data.uv_layers):
        o.data.uv_layers.remove(uv)
K.apply_materials([o for o in (ext_objs + [ground, trees, haze]) if o])


# ---- glass: split lit panes (same structure for day and night) --------------------------------------------------
def rebuild_glass(g):
    """Faces of glass_win split into panes; every pane gets glass_win or glass_lit (stable random)."""
    me = g.data
    bm = bmesh.new()
    bm.from_mesh(me)
    seen = set()
    rnd = random.Random(5)
    idx = {m.name: i for i, m in enumerate(me.materials)}
    wi = idx.get("glass_win")
    if wi is None:
        bm.free()
        return
    me.materials.append(M.get("glass_lit"))
    li = len(me.materials) - 1
    bm.faces.ensure_lookup_table()
    for f in list(bm.faces):
        if f.index in seen or f.material_index != wi:
            continue
        stack, comp = [f], []
        seen.add(f.index)
        while stack:
            c = stack.pop()
            comp.append(c)
            for e in c.edges:
                for nf in e.link_faces:
                    if nf.index not in seen and nf.material_index == wi:
                        seen.add(nf.index)
                        stack.append(nf)
        lit = rnd.random() < a.lit
        for c in comp:
            c.material_index = li if lit else wi
    bm.to_mesh(me)
    bm.free()


glass = {}
baked = []
for o in ext_objs:
    b, g = K.split_glass(o)
    baked.append(b)
    if g is not None:
        glass[b.name] = g
for name, g in glass.items():
    rebuild_glass(g)

K.setup_cycles(a.samples)
K.set_world(a.mode, a.az, a.el)

if a.mode == "night":
    lit_m = M.get("glass_lit")
    b_ = [n for n in lit_m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"][0]
    b_.inputs["Emission Color"].default_value = (1.0, 0.72, 0.38, 1)
    b_.inputs["Emission Strength"].default_value = 6.0
    for (x, y) in ((-60, 62), (-30, 62), (0, 62), (30, 62), (60, 62)):
        ld = bpy.data.lights.new("lamp", "POINT")
        ld.energy = 900
        ld.color = (1.0, 0.8, 0.55)
        ld.shadow_soft_size = 0.3
        lo = bpy.data.objects.new("lamp", ld)
        lo.location = (x, y, 5.5)
        sc.collection.objects.link(lo)

if a.preview:
    cxx, cyy, czz, dist, azc, elc = (float(v) for v in a.cam.split(","))
    c = mathutils.Vector((cxx, cyy, czz))
    azr, elr = math.radians(azc), math.radians(elc)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.location = c + mathutils.Vector((math.sin(azr) * math.cos(elr), -math.cos(azr) * math.cos(elr), math.sin(elr))) * dist
    if a.cam_pos:
        cam.location = mathutils.Vector([float(v) for v in a.cam_pos.split(",")])
        c = mathutils.Vector([float(v) for v in a.cam_target.split(",")])
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = a.lens
    cam.data.clip_end = 3000
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = (int(v) for v in a.size.split(','))
    sc.render.filepath = a.preview
    if a.env:
        w = bpy.data.worlds.new("poster")
        w.use_nodes = True
        nt = w.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = nt.nodes.new("ShaderNodeOutputWorld")
        bg = nt.nodes.new("ShaderNodeBackground")
        et = nt.nodes.new("ShaderNodeTexEnvironment")
        et.image = bpy.data.images.load(a.env)
        # the equirect in the page has +X (east) in the centre; Blender's centre is -Y, so rotate by 90 degrees about Z
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0, 0, math.radians(0))
        tcn = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(tcn.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs[0], et.inputs["Vector"])
        nt.links.new(et.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = a.env_strength
        nt.links.new(bg.outputs[0], out.inputs[0])
        sc.world = w
    if a.baked_ground and ground is not None:
        gm = bpy.data.materials.new("poster_ground")
        gm.use_nodes = True
        nt = gm.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        outn = nt.nodes.new("ShaderNodeOutputMaterial")
        em = nt.nodes.new("ShaderNodeEmission")
        tx = nt.nodes.new("ShaderNodeTexImage")
        tx.image = bpy.data.images.load(a.baked_ground)
        tx.image.colorspace_settings.name = "sRGB"
        nt.links.new(tx.outputs["Color"], em.inputs["Color"])
        nt.links.new(em.outputs[0], outn.inputs[0])
        ground.data.materials.clear()
        ground.data.materials.append(gm)
        for p in ground.data.polygons:
            p.material_index = 0
        if haze is not None:
            hm_ = bpy.data.materials.new("poster_haze")
            hm_.use_nodes = True
            nt = hm_.node_tree
            for n in list(nt.nodes):
                nt.nodes.remove(n)
            outn = nt.nodes.new("ShaderNodeOutputMaterial")
            em = nt.nodes.new("ShaderNodeEmission")
            em.inputs["Color"].default_value = tuple(c ** 2.2 for c in HAZE_DISPLAY[a.mode]) + (1,)
            nt.links.new(em.outputs[0], outn.inputs[0])
            haze.data.materials.clear()
            haze.data.materials.append(hm_)
            for p in haze.data.polygons:
                p.material_index = 0
    sc.cycles.use_denoising = True
    bpy.ops.render.render(write_still=True)
    sys.exit(0)

os.makedirs(a.out, exist_ok=True)
group_of = {}
atlas = {}
for gi, g in enumerate(a.groups.split(";")):
    blocks = g.split(",")
    objs_g = [o for o in baked if re.match(r"^(ext|roof)_(%s)(_|$)" % "|".join(blocks), o.name)]
    if not objs_g:
        continue
    mpt = K.unwrap_group(objs_g, a.res, margin_px=4)
    img = bpy.data.images.new(f"bk_{a.tag}{gi}_{a.mode}", a.res, a.res, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Linear Rec.709"
    K.bake_group(objs_g, img, margin=6)
    png_g = os.path.join(a.out, f"bk_{a.tag}{gi}_{a.mode}.png")
    K.save_display(img, png_g)
    atlas[gi] = png_g
    for o in objs_g:
        group_of[o.name] = gi
    print("BAKED ext group", gi, png_g, "m/texel", mpt)
png = atlas[0]

site_png = None
if ground is not None:
    simg = bpy.data.images.new(f"bk_site_{a.mode}", a.site_res, a.site_res, alpha=False, float_buffer=True)
    simg.colorspace_settings.name = "Linear Rec.709"
    K.bake_group([ground], simg, margin=6)
    site_png = os.path.join(a.out, f"bk_{a.tag}_site_{a.mode}.png")
    K.save_display(simg, site_png)
    # fade the baked ground into the flat haze colour towards the plate edge (the plane outside is that colour)
    import numpy as np
    pim = bpy.data.images.load(site_png, check_existing=False)
    pw, ph = pim.size
    arr = np.empty(pw * ph * 4, dtype=np.float32)
    pim.pixels.foreach_get(arr)
    arr = arr.reshape(ph, pw, 4)
    gx = [v.co.x for v in ground.data.vertices]
    gy = [v.co.y for v in ground.data.vertices]
    X0_, X1_, Y0_, Y1_ = min(gx), max(gx), min(gy), max(gy)
    uu = (np.arange(pw) + 0.5) / pw
    vv = (np.arange(ph) + 0.5) / ph
    xx = X0_ + uu * (X1_ - X0_)
    yy = Y0_ + vv * (Y1_ - Y0_)
    d = np.maximum(np.abs(xx)[None, :] / max(abs(X0_), abs(X1_)), np.abs(yy)[:, None] / max(abs(Y0_), abs(Y1_)))
    t = np.clip((d - 0.62) / (0.97 - 0.62), 0, 1)
    f = (t * t * (3 - 2 * t))[..., None]
    hz = np.array(HAZE_DISPLAY[a.mode], dtype=np.float32)
    arr[..., :3] = arr[..., :3] * (1 - f) + hz * f
    pim.pixels.foreach_set(arr.ravel())
    pim.filepath_raw = site_png
    pim.file_format = "PNG"
    pim.save()
    print("BAKED site", site_png)

if trees is not None:
    tme = trees.data
    if "Col" not in tme.color_attributes:
        tme.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    tme.color_attributes.active_color = tme.color_attributes["Col"]
    # bake the light on plain opaque diffuse (leaf-card corners are transparent and would bake black)
    orig_tree_mats = list(tme.materials)
    plain = bpy.data.materials.new("tmp_plain")
    plain.use_nodes = True
    plain.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    for i_ in range(len(tme.materials)):
        tme.materials[i_] = plain
    bpy.ops.object.select_all(action="DESELECT")
    trees.select_set(True)
    bpy.context.view_layer.objects.active = trees
    b = sc.render.bake
    b.use_pass_direct = b.use_pass_indirect = True
    b.use_pass_color = False
    b.use_pass_glossy = False
    b.target = "VERTEX_COLORS"
    sc.cycles.samples = max(a.samples, 128)
    bpy.ops.object.bake(type="COMBINED")
    for i_, m_ in enumerate(orig_tree_mats):
        tme.materials[i_] = m_
    print("BAKED trees")

if a.no_export:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, f"{a.tag}_{a.mode}_baked.blend"))
    sys.exit(0)

# ---- export scene ---------------------------------------------------------------------------------------------
ums = {gi: K.unlit_material(f"bk_{a.tag}{gi}", p_) for gi, p_ in atlas.items()}
flat_mat = bpy.data.materials.new("bk_flat")
flat_mat.use_nodes = True
flat_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.36, 0.36, 0.37, 1)
flat_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
gw, gl = M.get("glass_win"), M.get("glass_lit")
for o in baked:
    g = glass.get(o.name)
    me = o.data
    for p in me.polygons:
        p.material_index = 0
    me.materials.clear()
    me.materials.append(ums[group_of[o.name]])
    if g is not None:
        if "LM" not in g.data.uv_layers:
            g.data.uv_layers.new(name="LM")
        gnames = [m.name for m in g.data.materials]
        for p in g.data.polygons:
            n = gnames[p.material_index]
            p.material_index = 1 if n == "glass_win" else 2 if n == "glass_lit" else 3
        bm = bmesh.new()
        bm.from_mesh(me)
        n0 = len(bm.faces)
        bm.from_mesh(g.data)
        for f, p in zip(list(bm.faces)[n0:], g.data.polygons):
            f.material_index = p.material_index
        bm.to_mesh(me)
        bm.free()
        bpy.data.objects.remove(g, do_unlink=True)
    me.materials.append(gw)
    me.materials.append(gl)
    me.materials.append(flat_mat)

site = bpy.data.objects.new("site", None)
sc.collection.objects.link(site)
if ground is not None:
    sm = K.unlit_material(f"bk_{a.tag}_site", site_png)
    ground.data.materials.clear()
    for p in ground.data.polygons:
        p.material_index = 0
    ground.data.materials.append(sm)
    ground.parent = site
    for uv in list(ground.data.uv_layers):
        if uv.name != "LM":
            ground.data.uv_layers.remove(uv)
if trees is not None:
    leaf = bpy.data.materials.new("bk_leaf")
    leaf.use_nodes = True
    nt = leaf.node_tree
    lb = nt.nodes["Principled BSDF"]
    lt = nt.nodes.new("ShaderNodeTexImage")
    lt.image = bpy.data.images.load(os.path.join(os.path.dirname(a.blend), "leaf_card.png"), check_existing=True)
    nt.links.new(lt.outputs["Color"], lb.inputs["Base Color"])
    nt.links.new(lt.outputs["Alpha"], lb.inputs["Alpha"])
    lb.inputs["Roughness"].default_value = 1.0
    bark = bpy.data.materials.new("bk_bark")
    bark.use_nodes = True
    bark.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.20, 0.14, 0.10, 1)
    bark.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    trees.data.materials[0] = leaf
    trees.data.materials[1] = bark
    trees.parent = site
if haze is not None:
    hmat = bpy.data.materials.new("bk_haze")
    hmat.use_nodes = True
    hb = hmat.node_tree.nodes["Principled BSDF"]
    disp = HAZE_DISPLAY[a.mode]
    lin = [c ** 2.2 for c in disp]
    hb.inputs["Base Color"].default_value = (lin[0], lin[1], lin[2], 1)
    hb.inputs["Roughness"].default_value = 1.0
    haze.data.materials.clear()
    haze.data.materials.append(hmat)
    haze.parent = site
for o in list(sc.objects):
    if o.type == "LIGHT":
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, f"{a.tag}_{a.mode}.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(a.out, f"{a.tag}_{a.mode}_raw.glb"), export_format="GLB",
                          export_image_format="AUTO", export_texcoords=True, export_normals=True,
                          export_materials="EXPORT", export_apply=True, export_yup=True, export_cameras=False,
                          export_lights=False, use_selection=False, export_vertex_color="ACTIVE",
                          export_active_vertex_color_when_no_material=True)
print("EXPORTED")
