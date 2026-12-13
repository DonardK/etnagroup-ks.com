"""Real-world PBR materials for the Elsa explorer bake (Blender, Cycles). Poly Haven CC0 textures, box-projected
in object space so every surface gets a world-scale texture without needing UVs; the lightmap UVs come later.

Usage (inside Blender):  import ex_materials as M;  M.get("m_brick")
"""
import os

import math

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
    """Lawn for the baked ground: colour patches (large scale), mown stripes in some zones and a faint speckle.
    The blade-level detail is a tiled overlay in the browser (make_detail_tex.py), so no photo texture is baked here."""
    m = bpy.data.materials.new("m_lawn")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = 0.95
    tc = nt.nodes.new("ShaderNodeTexCoord")

    def noise(scale, detail=2.0, w=0.0):
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
        return n.outputs["Fac"]

    def ramp(fac, lo, hi):
        r = nt.nodes.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value = lo
        r.inputs["From Max"].default_value = hi
        nt.links.new(fac, r.inputs["Value"])
        return r.outputs["Result"]

    def mix(fac, ca, cb):
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        if isinstance(fac, (int, float)):
            mx.inputs[0].default_value = fac
        else:
            nt.links.new(fac, mx.inputs[0])
        for i, c in ((6, ca), (7, cb)):
            if isinstance(c, tuple):
                mx.inputs[i].default_value = c
            else:
                nt.links.new(c, mx.inputs[i])
        return mx.outputs[2]

    fresh = (0.085, 0.190, 0.030, 1)
    deep = (0.060, 0.140, 0.026, 1)
    dry = (0.150, 0.215, 0.045, 1)
    # mown stripes: alternate light / dark bands 3.4 m wide along x, only inside noise zones
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 2 * math.pi / 4.2
    nt.links.new(sep.outputs["Y"], mul.inputs[0])
    sn = nt.nodes.new("ShaderNodeMath")
    sn.operation = "SINE"
    nt.links.new(mul.outputs[0], sn.inputs[0])
    band = ramp(sn.outputs[0], -0.25, 0.25)
    zone = ramp(noise(0.035, 1.0), 0.42, 0.56)
    bc = nt.nodes.new("ShaderNodeMath")
    bc.operation = "SUBTRACT"
    nt.links.new(band, bc.inputs[0])
    bc.inputs[1].default_value = 0.5
    str_ = nt.nodes.new("ShaderNodeMath")
    str_.operation = "MULTIPLY"
    nt.links.new(bc.outputs[0], str_.inputs[0])
    nt.links.new(zone, str_.inputs[1])
    m.diffuse_color = (0.25, 0.4, 0.15, 1)
    # base colour, then multiply by (1 + 0.12 * stripe) and a faint speckle
    base = mix(ramp(noise(0.05, 3.0), 0.35, 0.65), fresh, deep)
    base = mix(ramp(noise(0.11, 2.0), 0.55, 0.75), base, dry)
    st = nt.nodes.new("ShaderNodeMath")
    st.operation = "MULTIPLY_ADD"
    nt.links.new(str_.outputs[0], st.inputs[0])
    st.inputs[1].default_value = 0.12          # mown stripes, subtle (0.26 read as painted bands from above)
    st.inputs[2].default_value = 1.0
    sp = ramp(noise(7.0, 4.0), 0.3, 0.7)
    spk = nt.nodes.new("ShaderNodeMath")
    spk.operation = "MULTIPLY_ADD"
    nt.links.new(sp, spk.inputs[0])
    spk.inputs[1].default_value = 0.14
    spk.inputs[2].default_value = 0.93
    g1 = nt.nodes.new("ShaderNodeMath")
    g1.operation = "MULTIPLY"
    nt.links.new(st.outputs[0], g1.inputs[0])
    nt.links.new(spk.outputs[0], g1.inputs[1])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    for i in range(3):
        nt.links.new(g1.outputs[0], comb.inputs[i])
    cc = nt.nodes.new("ShaderNodeVectorMath")
    cc.operation = "MULTIPLY"
    nt.links.new(base, cc.inputs[0])
    nt.links.new(comb.outputs[0], cc.inputs[1])
    nt.links.new(cc.outputs[0], bsdf.inputs["Base Color"])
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
        m = _principled(name, None, color=(0.048, 0.048, 0.052, 1), rough=0.85)
    elif name == "m_paving":
        m = _principled(name, None, color=(0.40, 0.385, 0.35, 1), rough=0.9)
    elif name == "m_plaza":
        m = _principled(name, None, color=(0.30, 0.295, 0.28, 1), rough=0.9)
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
