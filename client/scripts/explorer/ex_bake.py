"""Helpers for the Elsa explorer bake (Blender 5.1, Cycles). Imported by bake_run.py / bake_interior.py.

  setup_cycles(samples)            GPU (OptiX/CUDA) if present, 4 CPU threads, AgX view transform
  set_world(mode, az, el)          'day': Nishita sky (no disc) + a Sun lamp; 'night': dark sky + moon
  apply_materials(objs)            swap placeholder materials (by name) for the real PBR ones
  split_glass(obj)                 move faces with glass* materials into  <name>__glass
  unwrap_group(objs, res, name)    join -> lightmap UV (smart project, equal texel density, packed) -> split again
  bake_group(obj, image, margin)   Cycles COMBINED bake (direct + indirect + colour) into `image`
  unlit_material(name, image)      baked image as base colour (exported as KHR_materials_unlit by the post-process)
"""
import math
import os
import sys

import bmesh
import bpy
import mathutils

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ex_materials as M  # noqa: E402


def setup_cycles(samples=256, threads=4, denoise=False):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    cy = sc.cycles
    cy.samples = samples
    cy.use_denoising = denoise
    cy.diffuse_bounces = 4
    cy.glossy_bounces = 2
    cy.transmission_bounces = 2
    cy.sample_clamp_indirect = 8.0
    cy.use_adaptive_sampling = False
    sc.render.threads_mode = "FIXED"
    sc.render.threads = threads
    prefs = bpy.context.preferences.addons["cycles"].preferences
    dev = "CPU"
    for t in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = t
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == t]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type == t
                dev = "GPU"
                print("CYCLES DEVICE", t, [d.name for d in gpus])
                break
        except Exception as e:  # noqa: BLE001
            print("device probe failed", t, e)
    cy.device = dev
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "None"
    return dev


def _sun_vec(az_deg, el_deg):
    """Direction FROM the scene TOWARDS the sun. Azimuth is a compass bearing in the model (0 = +Y = project
    north, 90 = +X), elevation above the horizon."""
    az, el = math.radians(az_deg), math.radians(el_deg)
    return mathutils.Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))


HDRI = {"day": "C:/Users/donar/Desktop/3D_Apartments/assets/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr",
        "night": "C:/Users/donar/Desktop/3D_Apartments/assets/hdri/qwantani_night_puresky_2k.hdr"}
_hdri_cache = {}


def hdri_peak(mode):
    """Azimuth (radians, atan2(y, x) in Blender world) and elevation of the brightest spot of the HDRI."""
    if mode in _hdri_cache:
        return _hdri_cache[mode]
    import numpy as np
    img = bpy.data.images.load(HDRI[mode], check_existing=True)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[:, :, :3].sum(axis=2)
    # soften: the sun is a tiny disc, take the centroid of the top 0.02 % pixels
    thr = np.quantile(px, 0.9998)
    ys, xs = np.nonzero(px >= thr)
    u = (xs.mean() + 0.5) / w
    v = (ys.mean() + 0.5) / h
    phi = (0.5 - u) * 2 * math.pi            # Cycles: u = 0.5 - atan2(y, x) / 2pi
    el = (v - 0.5) * math.pi
    _hdri_cache[mode] = (phi, el)
    return phi, el


def set_world(mode, az=235.0, el=42.0, sun_strength=4.5, sky_strength=1.0, sun_rot=None, moon_az=None, night_strength=1.0):
    """Lighting from a real Poly Haven sky (CC0), rotated so that its sun (day) or moon (night) sits at compass
    bearing az (0 = +Y = project north). No extra lamps: the HDRI carries sun, sky and haze."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w_" + mode)
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(bg.outputs[0], out.inputs[0])
    sc.world = w
    for o in [o for o in sc.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(o, do_unlink=True)
    et = nt.nodes.new("ShaderNodeTexEnvironment")
    et.image = bpy.data.images.load(HDRI[mode], check_existing=True)
    mp = nt.nodes.new("ShaderNodeMapping")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    nt.links.new(mp.outputs[0], et.inputs["Vector"])
    nt.links.new(et.outputs[0], bg.inputs[0])
    target_az = az if mode == "day" else (moon_az if moon_az is not None else (az + 150) % 360)
    v = _sun_vec(target_az, 0)
    phi_t = math.atan2(v.y, v.x)
    phi_h, _ = hdri_peak(mode)
    mp.inputs["Rotation"].default_value = (0, 0, -(phi_t - phi_h))
    bg.inputs[1].default_value = (sky_strength * 0.85) if mode == "day" else night_strength
    if mode == "day":
        # the HDRI sun alone is soft after tone mapping: add a matching Sun lamp for crisper shadows
        ld = bpy.data.lights.new("sun", "SUN")
        ld.energy = 1.8
        ld.angle = math.radians(0.7)
        ld.color = (1.0, 0.94, 0.84)
        lo = bpy.data.objects.new("sun", ld)
        sc.collection.objects.link(lo)
        vv = _sun_vec(az, el if el else 42)
        lo.rotation_euler = (-vv).to_track_quat("-Z", "Y").to_euler()
    return None


def apply_materials(objs):
    """Swap the name-only placeholder materials for the real PBR ones (same names)."""
    olds = {}
    for m in list(bpy.data.materials):
        if m.name in M_NAMES or m.name.split(".")[0] in M_NAMES:
            base = m.name.split(".")[0]
            m.name = "old_" + m.name
            olds[m.name] = base
    M._cache.clear()
    for o in objs:
        for s_ in o.material_slots:
            if s_.material and s_.material.name in olds:
                s_.material = M.get(olds[s_.material.name])


M_NAMES = {"m_haze", "m_flat", "m_render", "m_brick", "m_anthracite", "m_frame", "m_concrete", "m_stone", "m_wood", "m_grass", "m_lawn",
           "m_asphalt", "m_paving", "m_plaza", "m_soil", "m_bark", "m_leaf", "m_cap", "glass_win", "glass_rail", "glass_lit"}


def is_glass(mat):
    """Materials that are not baked into the atlas: glass (PBR) and the flat floor tops."""
    return mat is not None and mat.name.startswith(("glass", "m_flat"))


def split_glass(obj):
    """Returns (obj, glass_obj or None). obj keeps the non-glass faces."""
    me = obj.data
    gi = {i for i, m in enumerate(me.materials) if is_glass(m)}
    if not gi:
        return obj, None
    bm = bmesh.new()
    bm.from_mesh(me)
    gl = bm.copy()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gi], context="FACES")
    bmesh.ops.delete(gl, geom=[f for f in gl.faces if f.material_index not in gi], context="FACES")
    for b in (bm, gl):
        bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    gme = bpy.data.meshes.new(obj.name + "__glass")
    gl.to_mesh(gme)
    gl.free()
    for m in me.materials:
        gme.materials.append(m)
    g = bpy.data.objects.new(obj.name + "__glass", gme)
    bpy.context.scene.collection.objects.link(g)
    # drop unused glass slots of the baked part
    keep = [m for m in me.materials if not is_glass(m)]
    idx = []
    for p in me.polygons:
        idx.append(keep.index(me.materials[p.material_index]))
    me.materials.clear()
    for m in keep:
        me.materials.append(m)
    for p, i in zip(me.polygons, idx):
        p.material_index = i
    return obj, g


def surface_area(obj):
    return sum(p.area for p in obj.data.polygons)


def unwrap_group(objs, res, margin_px=6, fill=0.62):
    """Joins copies of objs into one mesh, unwraps it with a uniform texel density and splits it back.
    Each obj gets a second UV layer 'LM' that indexes the shared atlas. Returns metres per texel."""
    scene = bpy.context.scene
    ids = {}
    parts = []
    for i, o in enumerate(objs):
        c = o.copy()
        c.data = o.data.copy()
        scene.collection.objects.link(c)
        a = c.data.attributes.new("part", "INT", "FACE")
        for p in range(len(c.data.polygons)):
            a.data[p].value = i
        parts.append(c)
    bpy.ops.object.select_all(action="DESELECT")
    for c in parts:
        c.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    j = bpy.context.active_object
    me = j.data
    if "LM" in me.uv_layers:
        me.uv_layers.remove(me.uv_layers["LM"])
    uv = me.uv_layers.new(name="LM")
    me.uv_layers.active = uv
    area = sum(p.area for p in me.polygons)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    m = margin_px / res
    bpy.ops.uv.pack_islands(rotate=True, margin=m, margin_method="ADD")
    bpy.ops.object.mode_set(mode="OBJECT")
    # texel density achieved
    uv = me.uv_layers["LM"]
    uva = 0.0
    for p in me.polygons:
        co = [uv.data[li].uv for li in p.loop_indices]
        s = 0.0
        for k in range(len(co)):
            a_, b_ = co[k], co[(k + 1) % len(co)]
            s += a_.x * b_.y - b_.x * a_.y
        uva += abs(s) / 2
    mpt = math.sqrt(area / max(uva, 1e-9)) / res
    print("UNWRAP faces", len(me.polygons), "area m2", round(area, 1), "uv fill", round(uva, 3), "m/texel", round(mpt, 4))
    # split back
    attr = me.attributes["part"]
    out = []
    for i, o in enumerate(objs):
        bm = bmesh.new()
        bm.from_mesh(me)
        lay = bm.faces.layers.int.get("part")
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] != i], context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        nm = bpy.data.meshes.new(o.name + "_lm")
        bm.to_mesh(nm)
        bm.free()
        for mt in me.materials:
            nm.materials.append(mt)
        o.data = nm
        if "part" in nm.attributes:
            nm.attributes.remove(nm.attributes["part"])
        nm.uv_layers.active = nm.uv_layers["LM"]
        out.append(o)
    bpy.data.objects.remove(j, do_unlink=True)
    return mpt


def bake_group(objs, image, margin=6, samples=None):
    """COMBINED bake (direct + indirect light on the real materials) of every obj into `image`."""
    sc = bpy.context.scene
    if samples:
        sc.cycles.samples = samples
    mats = []
    for o in objs:
        for s in o.material_slots:
            if s.material and s.material not in mats:
                mats.append(s.material)
    for m in mats:
        nt = m.node_tree
        n = nt.nodes.new("ShaderNodeTexImage")
        n.name = "BAKE_TARGET"
        n.image = image
        nt.nodes.active = n
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    b = sc.render.bake
    b.use_pass_direct = True
    b.use_pass_indirect = True
    b.use_pass_color = True
    b.use_pass_diffuse = True
    b.use_pass_glossy = False
    b.use_pass_transmission = False
    b.use_pass_emit = True
    b.margin = margin
    b.margin_type = "EXTEND"
    b.use_clear = True
    b.use_selected_to_active = False
    b.target = "IMAGE_TEXTURES"
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers["LM"]
    bpy.ops.object.bake(type="COMBINED")
    for m in mats:
        nt = m.node_tree
        nt.nodes.remove(nt.nodes["BAKE_TARGET"])


def save_display(image, path, quality=90):
    """Save the baked buffer with the scene's view transform applied (display-ready colour)."""
    sc = bpy.context.scene
    image.save_render(filepath=path, scene=sc)


def unlit_material(name, image_path):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(image_path)
    t.image.colorspace_settings.name = "sRGB"
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 1.0
    b.inputs["Metallic"].default_value = 0.0
    m.diffuse_color = (0.7, 0.7, 0.7, 1)
    return m
