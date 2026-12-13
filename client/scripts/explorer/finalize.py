"""Last step of the explorer pipeline: compress and hash the assets, copy them to client/public/explorer/elsa and write
client/src/data/explorer.generated.json.

uv run --no-project --with numpy --with pillow python finalize.py --work <blender dir> [--north "0,-1"] [--real]

Reads (in --work):  bake/elsa_day_raw.glb, bake/elsa_night_raw.glb, bake/picks_raw.glb, bake/int-*_raw.glb (+ interiors.json),
                    sky/sky-day.png, sky/sky-night.png, poster/poster.png, units_site.json
Writes: <public>/elsa/*.glb|webp (content-hashed names) and the JSON. The "placeholder" flag is dropped with --real.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CLIENT = os.path.abspath(os.path.join(HERE, "..", ".."))
URL = "explorer/elsa/"


def md5(path):
    return hashlib.md5(open(path, "rb").read()).hexdigest()[:8]


def hashed(src, dest_dir, stem, ext):
    h = md5(src)
    name = f"{stem}.{h}.{ext}"
    shutil.copyfile(src, os.path.join(dest_dir, name))
    return URL + name


def edge_lin(png):
    """Linear colour of the far ground plane: mean display colour of the baked ground near the plate edge, linearised."""
    a = np.asarray(Image.open(png).convert("RGB"), dtype=np.float32) / 255.0
    h, w, _ = a.shape
    u = np.abs((np.arange(w) + 0.5) / w * 2 - 1)
    v = np.abs((np.arange(h) + 0.5) / h * 2 - 1)
    d = np.maximum(u[None, :], v[:, None])
    m = (d > 0.88) & (d < 0.95)
    return ",".join(f"{c ** 2.2:.5f}" for c in a[m].mean(axis=0))


def post(work, raw, out, merge=None, q=84, max_tex=4096, grade=None, night=False, site_tex=None, haze=None):
    env = dict(os.environ, NODE_PATH=os.path.join(work, "node", "node_modules"))
    cmd = ["node", os.path.join(HERE, "glb_post.cjs"), raw, out, "--q", str(q), "--max-tex", str(max_tex)]
    if merge:
        cmd += ["--merge", merge]
    if grade:
        cmd += ["--grade-site", grade]
    if night:
        cmd.append("--night")
    if site_tex and os.path.exists(site_tex):
        cmd += ["--site-tex", site_tex]
    if haze:
        cmd += ["--haze-lin", haze]
    r = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if r.returncode:
        print(r.stdout, r.stderr)
        raise SystemExit("glb_post failed")
    print([l for l in r.stdout.splitlines() if l.startswith("POST")][-1].replace(work, ""))


def sky_image(src, night, poster=False):
    """Equirect sky for the page. The half below the horizon is one flat colour: the mean of the row just above the
    horizon, which is also the fog colour the page derives, so the far ground fades into it without a seam."""
    im = np.asarray(Image.open(src).convert("RGB"), dtype=np.float32) / 255.0
    h, w, _ = im.shape
    y = (np.arange(h)[:, None] + 0.5) / h            # 0 top .. 1 bottom
    lat = (0.5 - y) * np.pi                           # +90 .. -90
    up = lat > 0
    out = im.copy()
    if not night:
        # AgX flattens the colours of the page: push saturation up towards the zenith and keep the cloud whites
        g = np.clip(lat / (np.pi / 2), 0, 1)[..., None]
        mean = out.mean(axis=2, keepdims=True)
        out = np.clip(mean + (out - mean) * (1.18 + 0.55 * g), 0, 1)
        out = np.clip(out * (1.0 - 0.10 * g), 0, 1)
        # bright airy haze band along the horizon (the far ground fades into it through the page's fog)
        wgt = (np.clip(1.0 - lat / np.radians(14), 0, 1) ** 1.6 * (0.0 if poster else 0.78))[..., None] * (lat > 0)[..., None]
        out = out * (1 - wgt) + np.array([0.80, 0.87, 0.94], dtype=np.float32) * wgt
    else:
        # the HDRI night sky reads pale grey on the page (and tints the fog): darken it towards navy
        k = np.where(up, 0.28, 1.0)[..., None]
        out = out * k * np.array([0.82, 0.92, 1.12], dtype=np.float32)
    row = out[h // 2 - 3, :, :].mean(axis=0)
    # smooth the last rows above the horizon into that colour so the horizon is a soft line
    for i in range(1, 9):
        t = (9 - i) / 9.0 * 0.6
        out[h // 2 - i] = out[h // 2 - i] * (1 - t) + row * t
    # fully fogged ground on the page shows the fog colour the page samples from this image (assets.ts horizonColor:
    # rows 13-14 of a 64 x 32 copy), so the half below the horizon is that colour: no seam where the far ground plane
    # ends. (The linear value used before matched by day only by chance; at night it left a black band.)
    below = row if poster else out[h * 13 // 32:h * 15 // 32].reshape(-1, 3).mean(axis=0)
    out = np.where(up[..., None], out, below[None, None, :])
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--public", default=os.path.join(CLIENT, "public", "explorer", "elsa"))
    ap.add_argument("--json", default=os.path.join(CLIENT, "src", "data", "explorer.generated.json"))
    ap.add_argument("--north", default="-0.922,-0.387")
    ap.add_argument("--real", action="store_true")
    ap.add_argument("--skip-glb", action="store_true")
    a = ap.parse_args()
    W = a.work
    dest = a.public
    os.makedirs(dest, exist_ok=True)
    for f in os.listdir(dest):
        if f.startswith("placeholder-") or re.match(r"^(elsa-|int-|sky-|poster)", f):
            os.remove(os.path.join(dest, f))
    tmp = os.path.join(W, "final")
    os.makedirs(tmp, exist_ok=True)
    bake = os.path.join(W, "bake")
    assets = {}
    size = {}

    day_raw, night_raw = f"{bake}/elsa_day_raw.glb", f"{bake}/elsa_night_raw.glb"
    post(W, day_raw, f"{tmp}/elsa-day.glb", merge=f"{bake}/picks_raw.glb", grade=None,
         site_tex=None, haze=edge_lin(f"{bake}/bk_elsa_site_day.png"))
    assets["model"] = hashed(f"{tmp}/elsa-day.glb", dest, "elsa-day", "glb")
    if os.path.exists(night_raw):
        post(W, night_raw, f"{tmp}/elsa-night.glb", grade=None, night=True, haze=edge_lin(f"{bake}/bk_elsa_site_night.png"))
        assets["night"] = hashed(f"{tmp}/elsa-night.glb", dest, "elsa-night", "glb")
    # sky
    for mode, key in (("day", "environment"), ("night", "environmentNight")):
        p = f"{W}/sky/sky-{mode}.png"
        if os.path.exists(p):
            im = sky_image(p, mode == "night")
            im.save(f"{tmp}/sky-{mode}.webp", "WEBP", quality=82, method=6)
            assets[key] = hashed(f"{tmp}/sky-{mode}.webp", dest, f"sky-{mode}", "webp")
    # poster
    pp = f"{W}/poster/poster.png"
    if os.path.exists(pp):
        im = Image.open(pp).convert("RGB")
        im.save(f"{tmp}/poster.webp", "WEBP", quality=84, method=6)
        assets["poster"] = hashed(f"{tmp}/poster.webp", dest, "poster", "webp")
        sm = im.resize((720, round(720 * im.height / im.width)), Image.LANCZOS)
        sm.save(f"{tmp}/poster-720.webp", "WEBP", quality=82, method=6)
        assets["posterSmall"] = hashed(f"{tmp}/poster-720.webp", dest, "poster-720", "webp")
    # interiors
    inter = {}
    ij = f"{W}/interiors.json"
    if os.path.exists(ij):
        spec = json.load(open(ij))
        for name, levels in spec["files"].items():
            raw = f"{bake}/{name}_raw.glb"
            if not os.path.exists(raw):
                continue
            post(W, raw, f"{tmp}/{name}.glb", q=76, max_tex=4096)
            url = hashed(f"{tmp}/{name}.glb", dest, name, "glb")
            for key, y0 in levels:
                inter[key] = dict(url=url, offset=[0, y0, 0])
    assets["interiors"] = inter

    us = json.load(open(f"{W}/units_site.json"))
    units = []
    for u in us["units"]:
        units.append({k: v for k, v in u.items() if not k.startswith("_")})
    xs = [p[0] for u in us["units"] for p in u["_foot"]]
    zs = [p[1] for u in us["units"] for p in u["_foot"]]
    out = {
        "version": 1,
        "north": [float(v) for v in a.north.split(",")],
        "assets": assets,
        # from the street side (+x), towards D, as in the project's aerial render; target = middle of the four blocks
        "camera": {"target": [41, 14, -2.5], "position": [181.3, 80, 90.1], "minDistance": 25, "maxDistance": 240,
                    "minPolarDeg": 8, "maxPolarDeg": 84},
        "blocks": us["blocks"],
        "units": units,
    }
    if not a.real:
        out = {"version": 1, "placeholder": True, **{k: v for k, v in out.items() if k != "version"}}
    json.dump(out, open(a.json, "w", encoding="utf8"), indent=1, ensure_ascii=False)
    tot = sum(os.path.getsize(os.path.join(dest, f)) for f in os.listdir(dest))
    print("assets", {k: (v if isinstance(v, str) else len(v)) for k, v in assets.items()})
    print("public dir total MB", round(tot / 1e6, 2))
    for f in sorted(os.listdir(dest)):
        print(" ", f, round(os.path.getsize(os.path.join(dest, f)) / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
