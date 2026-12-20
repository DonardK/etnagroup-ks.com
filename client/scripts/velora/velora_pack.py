"""Package the Velora demo assets: content-hashed copies for R2 plus src/velora/velora.generated.json.

python velora_pack.py            (after velora_build.py, glb_post.cjs, velora_360.py and the poster render)

Reads  out/velora_day.glb, out/velora_int6.glb, out/velora_units.json, out/poster.png, out/360/pano_<room>.png,
       out/360/pano_meta.json, plan.json; keeps camera / blocks / velora labels of the existing JSON.
Writes out/upload/<R2 key> and out/upload/manifest.json ({key: content-type}); never uploads anything itself.
"""
import hashlib
import json
import os
import shutil

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
UP = os.path.join(OUT, "upload")
GEN = os.path.join(HERE, "..", "..", "src", "velora", "velora.generated.json")
ROOMS = [("living", "Living & Kitchen"), ("bedroom", "Main Bedroom"), ("terrace", "Sea-View Terrace")]
Image.MAX_IMAGE_PIXELS = None

manifest = {}


def put(data, key_stem, ext, ctype):
    h = hashlib.md5(data).hexdigest()[:8]
    key = f"{key_stem}.{h}.{ext}"
    p = os.path.join(UP, key)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "wb").write(data)
    manifest[key] = ctype
    print(f"{key}  {len(data) / 1e6:.2f} MB")
    return key


def webp(img, width, q):
    import io
    if img.width != width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    b = io.BytesIO()
    img.save(b, "WEBP", quality=q, method=6)
    return b.getvalue()


if os.path.isdir(UP):
    shutil.rmtree(UP)
os.makedirs(UP)

model = put(open(os.path.join(OUT, "velora_day.glb"), "rb").read(), "explorer/velora/velora-day", "glb", "model/gltf-binary")
interior = put(open(os.path.join(OUT, "velora_int6.glb"), "rb").read(), "explorer/velora/int-V-6", "glb", "model/gltf-binary")
poster_img = Image.open(os.path.join(OUT, "poster.png")).convert("RGB")
poster = put(webp(poster_img, 1600, 80), "explorer/velora/poster", "webp", "image/webp")
poster_s = put(webp(poster_img, 720, 74), "explorer/velora/poster-720", "webp", "image/webp")

have_panos = all(os.path.exists(os.path.join(OUT, "360", f"pano_{r}.png")) for r, _ in ROOMS)
meta = json.load(open(os.path.join(OUT, "360", "pano_meta.json")))
rooms = []
for rid, label in ROOMS if have_panos else []:   # without final panos (3D-only test) the old tour360 block stays
    img = Image.open(os.path.join(OUT, "360", f"pano_{rid}.png")).convert("RGB")
    assert img.size == (6144, 3072), img.size
    rooms.append({
        "id": rid, "label": label, "yaw": meta[rid]["initialYaw"], "pitch": {"living": -6, "bedroom": -8, "terrace": -12}[rid],   # look a little down: floor + sea, not sky
        "pano4k": put(webp(img, 4096, 84), f"tours/velora-603/{rid}", "webp", "image/webp"),
        "pano6k": put(webp(img, 6144, 80), f"tours/velora-603/{rid}-6k", "webp", "image/webp"),
        "preview": put(webp(img, 1024, 68), f"tours/velora-603/{rid}-preview", "webp", "image/webp"),
        "hotspots": meta[rid]["hotspots"],
    })

U = json.load(open(os.path.join(OUT, "velora_units.json")))
P = json.load(open(os.path.join(HERE, "plan.json")))
G = json.load(open(GEN))
units = []
for k in sorted(P["types"]):
    uid = f"{U['floor']}{k}"
    t = P["types"][k]
    u = U["units"][uid]
    units.append({
        "id": uid, "block": "V", "lvl": U["floor"],
        "type": t["name"].replace(" Type ", "-"),            # "2BR Type A" -> "2BR-A"
        "pdfPath": "", "area": P["sales_sqft"][k], "bedrooms": t["bedrooms"],
        "tourId": "velora-603" if uid == "603" else None, "mirrored": False,
        "center": u["center"], "bbox": u["bbox"], "balcony": u["balcony"], "rooms": [],
    })
G.pop("placeholder", None)
G["assets"].update({"model": model, "poster": poster, "posterSmall": poster_s,
                    "interiors": {"V_6": {"url": interior, "offset": [0, U["floor_y"], 0]}}})
G["units"] = units
G["velora"]["facing"] = {uid: U["units"][uid]["facing"] for uid in sorted(U["units"])}
if have_panos:
    G["tour360"] = {"unitId": "603", "rooms": rooms}
else:
    print("WARNING: final panoramas missing, tour360 left unchanged")
json.dump(G, open(GEN, "w"), indent=2)
json.dump(manifest, open(os.path.join(UP, "manifest.json"), "w"), indent=1)
total = sum(os.path.getsize(os.path.join(UP, k)) for k in manifest)
print(f"wrote {GEN}\n{len(manifest)} files, {total / 1e6:.1f} MB; initial 3D load = model {os.path.getsize(os.path.join(UP, model)) / 1e6:.2f} MB")
