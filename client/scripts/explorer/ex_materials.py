"""Real-world PBR materials for the Elsa explorer bake (Blender, Cycles). Poly Haven CC0 textures, box-projected
in object space so every surface gets a world-scale texture without needing UVs; the lightmap UVs come later.

Usage (inside Blender):  import ex_materials as M;  M.get("m_brick")
"""
import os

import bpy

TEX = "C:/Users/donar/Desktop/3D_Apartments/assets/textures/"
_cache = {}


def _img(folder, kind, res=None):
    d = TEX + folder + "/"
    for f in os.listdir(d):
        if kind.lower() in f.lower() and f.lower().endswith((".jpg", ".png")):
            if res is None or res in f:
                p = d + f
                im = bpy.data.images.get(f) or bpy.data.images.load(p)
                return im
    raise FileNotFoundError(folder + kind)


def _tex_nodes(nt, folder, size_m, tint=None, hsv=None, rough_mul=1.0, normal=0.6, srgb_rough=False):
    """Image textures box-projected in object space; returns (color_socket, rough_socket, normal_socket)."""
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / size_m,) * 3
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def image(kind, colorspace):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = _img(folder, kind)
        n.image.colorspace_settings.name = colorspace
        n.projection = "BOX"
        n.projection_blend = 0.15
        n.interpolation = "Smart"
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
        return n
    col = image("Diffuse", "sRGB")
    out = col.outputs["Color"]
    if hsv:
        h = nt.nodes.new("ShaderNodeHueSaturation")
        h.inputs["Hue"].default_value, h.inputs["Saturation"].default_value, h.inputs["Value"].default_value = hsv
        nt.links.new(out, h.inputs["Color"])
        out = h.outputs["Color"]
    if tint:
        m = nt.nodes.new("ShaderNodeMix")
        m.data_type = "RGBA"
        m.blend_type = "MULTIPLY"
        m.inputs[0].default_value = 1.0
        m.inputs[7].default_value = tint
        nt.links.new(out, m.inputs[6])
        out = m.outputs[2]
    r = image("Rough", "Non-Color")
    rs = r.outputs["Color"]
    if rough_mul != 1.0:
        mm = nt.nodes.new("ShaderNodeMath")
        mm.operation = "MULTIPLY"
        mm.inputs[1].default_value = rough_mul
        nt.links.new(rs, mm.inputs[0])
        rs = mm.outputs[0]
    nm = image("nor_gl", "Non-Color")
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal
    nt.links.new(nm.outputs["Color"], nmap.inputs["Color"])
    return out, rs, nmap.outputs["Normal"]


def _principled(name, folder=None, size_m=1.0, color=None, rough=0.7, metal=0.0, **kw):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Metallic"].default_value = metal
    if folder:
        c, r, n = _tex_nodes(nt, folder, size_m, **kw)
        nt.links.new(c, bsdf.inputs["Base Color"])
        nt.links.new(r, bsdf.inputs["Roughness"])
        nt.links.new(n, bsdf.inputs["Normal"])
    else:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = rough
    m.diffuse_color = (color or (0.6, 0.6, 0.6, 1))
    return m


def _lawn():
    """Two real grass textures mixed by a large-scale noise, plus darker worn patches."""
    m = bpy.data.materials.new("m_lawn")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    tc = nt.nodes.new("ShaderNodeTexCoord")

    def grass(folder, size, hsv, normal=False):
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1 / size,) * 3
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        im = nt.nodes.new("ShaderNodeTexImage")
        im.image = _img(folder, "Diffuse")
        im.projection = "BOX"
        im.projection_blend = 0.1
        nt.links.new(mp.outputs["Vector"], im.inputs["Vector"])
        h = nt.nodes.new("ShaderNodeHueSaturation")
        h.inputs["Hue"].default_value, h.inputs["Saturation"].default_value, h.inputs["Value"].default_value = hsv
        nt.links.new(im.outputs["Color"], h.inputs["Color"])
        rn = None
        if normal:
            ni = nt.nodes.new("ShaderNodeTexImage")
            ni.image = _img(folder, "nor_gl")
            ni.image.colorspace_settings.name = "Non-Color"
            ni.projection = "BOX"
            nt.links.new(mp.outputs["Vector"], ni.inputs["Vector"])
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = 0.7
            nt.links.new(ni.outputs["Color"], nm.inputs["Color"])
            rn = nm.outputs["Normal"]
        return h.outputs["Color"], rn
    a, an = grass("grass_ground", 2.4, (0.585, 1.35, 0.78), True)
    b, _ = grass("sparse_grass", 3.1, (0.585, 1.25, 0.85))
    c, _ = grass("leafy_grass", 1.9, (0.58, 1.5, 0.8))
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 0.045
    nz.inputs["Detail"].default_value = 3
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    nz2 = nt.nodes.new("ShaderNodeTexNoise")
    nz2.inputs["Scale"].default_value = 0.16
    nt.links.new(tc.outputs["Object"], nz2.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[1].position = 0.75
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    ramp2 = nt.nodes.new("ShaderNodeValToRGB")
    ramp2.color_ramp.elements[0].position = 0.35
    ramp2.color_ramp.elements[1].position = 0.7
    nt.links.new(nz2.outputs["Fac"], ramp2.inputs["Fac"])
    m1 = nt.nodes.new("ShaderNodeMix")
    m1.data_type = "RGBA"
    nt.links.new(ramp.outputs["Color"], m1.inputs[0])
    nt.links.new(a, m1.inputs[6])
    nt.links.new(b, m1.inputs[7])
    m2 = nt.nodes.new("ShaderNodeMix")
    m2.data_type = "RGBA"
    nt.links.new(ramp2.outputs["Color"], m2.inputs[0])
    nt.links.new(m1.outputs[2], m2.inputs[6])
    nt.links.new(c, m2.inputs[7])
    tint = nt.nodes.new("ShaderNodeMix")
    tint.data_type = "RGBA"
    tint.blend_type = "MULTIPLY"
    tint.inputs[0].default_value = 1.0
    tint.inputs[7].default_value = (0.60, 0.80, 0.50, 1)
    nt.links.new(m2.outputs[2], tint.inputs[6])
    nt.links.new(tint.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.95
    if an is not None:
        nt.links.new(an, bsdf.inputs["Normal"])
    m.diffuse_color = (0.25, 0.4, 0.15, 1)
    return m


def get(name):
    if name in _cache:
        return _cache[name]
    if name == "m_render":
        m = _principled(name, "white_stucco", 2.0, tint=(0.80, 0.68, 0.54, 1), rough_mul=1.0, normal=0.5)
    elif name == "m_brick":      # warm tan facing brick like the project renders
        m = _principled(name, "brick_wall_09", 1.6, hsv=(0.5, 0.72, 0.92), tint=(0.94, 0.72, 0.46, 1), normal=0.9)
    elif name == "m_anthracite":
        m = _principled(name, None, color=(0.04, 0.04, 0.043, 1), rough=0.65, metal=0.0)
    elif name == "m_frame":
        m = _principled(name, None, color=(0.028, 0.028, 0.03, 1), rough=0.55, metal=0.15)
    elif name == "m_concrete":
        m = _principled(name, "brushed_concrete", 2.0, hsv=(0.5, 0.3, 1.1), normal=0.5)
    elif name == "m_stone":
        m = _principled(name, "long_white_tiles", 1.2, tint=(0.85, 0.83, 0.78, 1), normal=0.4)
    elif name == "m_wood":
        m = _principled(name, "wood_floor", 1.0, hsv=(0.5, 0.5, 1.45), tint=(0.88, 0.8, 0.72, 1), normal=0.4)
    elif name == "m_grass":
        m = _principled(name, "grass_ground", 1.5, hsv=(0.56, 1.3, 0.55), normal=0.8)
    elif name == "m_lawn":
        m = _lawn()
    elif name == "m_asphalt":
        m = _principled(name, "asphalt_02", 3.0, hsv=(0.5, 1.0, 0.9), normal=0.5)
    elif name == "m_paving":
        m = _principled(name, "gravel_embedded_concrete", 2.0, hsv=(0.5, 0.9, 1.15), normal=0.5)
    elif name == "m_plaza":
        m = _principled(name, "rectangular_paving", 1.6, hsv=(0.5, 0.8, 1.1), normal=0.5)
    elif name == "m_soil":
        m = _principled(name, "brushed_concrete", 2.5, tint=(0.5, 0.38, 0.28, 1), normal=0.5)
    elif name == "m_bark":
        m = _principled(name, None, color=(0.16, 0.11, 0.08, 1), rough=0.9)
    elif name == "m_leaf":
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        b = nt.nodes["Principled BSDF"]
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load("C:/Users/donar/Desktop/3D_Apartments/building/blender/leaf_card.png", check_existing=True)
        t.interpolation = "Smart"
        t.extension = "CLIP"
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
        b.inputs["Roughness"].default_value = 0.8
        m.diffuse_color = (0.15, 0.3, 0.08, 1)
    elif name == "m_haze":
        m = _principled(name, None, color=(0.52, 0.60, 0.48, 1), rough=1.0)
    elif name == "m_flat":
        m = _principled(name, None, color=(0.36, 0.36, 0.37, 1), rough=0.9)
    elif name == "m_cap":
        m = _principled(name, None, color=(0.05, 0.05, 0.055, 1), rough=0.9)
    elif name.startswith("glass"):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (0.05, 0.075, 0.09, 1) if name != "glass_lit" else (0.07, 0.09, 0.11, 1)
        b.inputs["Roughness"].default_value = 0.04
        b.inputs["Metallic"].default_value = 0.0
        b.inputs["IOR"].default_value = 1.5
        m.diffuse_color = (0.2, 0.3, 0.38, 1)
    else:
        m = _principled(name, None, color=(0.6, 0.6, 0.6, 1), rough=0.8)
    _cache[name] = m
    return m
