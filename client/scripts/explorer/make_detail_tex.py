"""Seamless detail overlays for the ground (tiled in the browser, drawn over the baked ground):
grass blades, paving joints, asphalt grain. Each is an RGBA image: dark and light marks with their own alpha.

uv run --no-project --with numpy --with pillow --with scipy python make_detail_tex.py <out dir> <textures dir>
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

out, texdir = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(3)


def load_lum(folder, size):
    f = [x for x in os.listdir(os.path.join(texdir, folder)) if "diff" in x.lower() or "Diffuse" in x]
    im = Image.open(os.path.join(texdir, folder, sorted(f)[0])).convert("L").resize((size, size), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255.0


def tile_blur(a, s):
    return ndi.gaussian_filter(a, s, mode="wrap")


# grass: high-pass of a real seamless grass photo + a coarse clump layer
g = load_lum("leafy_grass", 1024)
hp = g - tile_blur(g, 14)
hp = hp / (np.abs(hp).max() + 1e-6)
clump = tile_blur(rng.standard_normal((1024, 1024)).astype(np.float32), 18)
clump = clump / np.abs(clump).max()
D = np.clip(hp * 1.6 + clump * 0.35, -1, 1)
rgba = np.zeros((1024, 1024, 4), np.float32)
dark = D < 0
rgba[..., :3] = np.where(dark[..., None], np.array([14, 38, 8], np.float32), np.array([175, 205, 85], np.float32))
rgba[..., 3] = np.where(dark, np.clip(-D * 0.95, 0, 0.62), np.clip(D * 0.75, 0, 0.42)) * 255
Image.fromarray(rgba.astype(np.uint8), "RGBA").save(os.path.join(out, "grass_detail.png"))

# paving: 1.2 m tile = 2 x 2 slabs, 3 cm dark joints, per-slab tone and a little grit
N = 512
img = np.zeros((N, N, 4), np.float32)
tone = rng.uniform(-1, 1, (2, 2))
slab = N // 2
for i in range(2):
    for j in range(2):
        t = tone[i, j]
        img[i * slab:(i + 1) * slab, j * slab:(j + 1) * slab, :3] = 255 if t > 0 else 40
        img[i * slab:(i + 1) * slab, j * slab:(j + 1) * slab, 3] = abs(t) * 26
grit = tile_blur(rng.standard_normal((N, N)).astype(np.float32), 0.8)
grit = grit / np.abs(grit).max()
img[..., 3] += np.abs(grit) * 22
img[..., :3] = np.where((grit > 0)[..., None], 255, 30) * (img[..., 3:4] > 0) + img[..., :3] * 0
for i in range(2):
    for j in range(2):
        t = tone[i, j]
        blk = (slice(i * slab, (i + 1) * slab), slice(j * slab, (j + 1) * slab))
        img[blk + (slice(0, 3),)] = np.where(grit[blk][..., None] > 0, 255, 35)
jw = max(3, int(N * 0.03 / 1.2))
for k in range(2):
    c = k * slab
    for off in range(-jw // 2 - 1, jw // 2 + 2):
        img[(c + off) % N, :, :3] = 20
        img[(c + off) % N, :, 3] = 200
        img[:, (c + off) % N, :3] = 20
        img[:, (c + off) % N, 3] = 200
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(out, "paving_joints.png"))

# asphalt: fine grain
N = 512
gr = tile_blur(rng.standard_normal((N, N)).astype(np.float32), 0.7)
gr = gr / np.abs(gr).max()
a = np.zeros((N, N, 4), np.float32)
a[..., :3] = np.where((gr > 0)[..., None], 200, 15)
a[..., 3] = np.clip(np.abs(gr) * 150, 0, 70)
Image.fromarray(a.astype(np.uint8), "RGBA").save(os.path.join(out, "asphalt_detail.png"))
print("ok")
