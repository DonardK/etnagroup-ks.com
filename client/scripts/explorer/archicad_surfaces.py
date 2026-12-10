"""Dump the surfaces (materials) used by the model open in Archicad, for matching the realistic look in Blender.

For every Surface attribute that an element refers to (directly, through a Building Material, or through a
wall/slab Composite) it records colour, reflection, transparency, texture file name and where it is used
(element type, layer, story range, count). Writes surfaces_<tag>.json.

Needs a running Archicad with Tapir and the project open. Usage:
    python archicad_surfaces.py --tag A --out C:/path/to/export [--port 19723]
"""
import argparse
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC, chunks  # noqa: E402

TYPES = ["Wall", "Slab", "Column", "Beam", "Roof", "Shell", "Window", "Door", "Object", "Mesh", "Morph",
         "CurtainWall", "Railing", "Stair"]


def guid(x):
    return x.get("guid") if isinstance(x, dict) else None


def surface_refs(typ, det):
    """Yield (role, kind, guid) where kind is surface | buildingMaterial | composite."""
    for role in ("referenceMaterial", "oppositeMaterial", "sideMaterial", "topMaterial", "bottomMaterial"):
        m = det.get(role)
        if isinstance(m, dict) and m.get("overridden") and guid(m.get("attributeId")):
            yield role, "surface", guid(m["attributeId"])
    if det.get("surfaceId"):
        yield "surface", "surface", guid(det["surfaceId"])
    if det.get("buildingMaterialId"):
        yield "buildingMaterial", "buildingMaterial", guid(det["buildingMaterialId"])
    if det.get("compositeId"):
        yield "composite", "composite", guid(det["compositeId"])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tag", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--port", type=int, default=19723)
    a = ap.parse_args()
    ac = AC(port=a.port)

    surfaces = {s["attributeId"]["guid"]: s for s in ac.tapir("GetAttributesByType", {"attributeType": "Surface"})["attributes"]}
    by_index = {s["index"]: g for g, s in surfaces.items()}
    bmats = {s["attributeId"]["guid"]: s for s in ac.tapir("GetAttributesByType", {"attributeType": "BuildingMaterial"})["attributes"]}
    layers = {l["index"]: l["name"] for l in ac.tapir("GetAttributesByType", {"attributeType": "Layer"})["attributes"]}

    usage = collections.defaultdict(lambda: collections.defaultdict(lambda: {"count": 0, "stories": set(), "layers": set()}))
    composites, bm_used = set(), set()
    for typ in TYPES:
        guids = ac.tapir("GetElementsByType", {"elementType": typ})["elements"]
        for ch in chunks(guids, 400):
            for d in ac.tapir("GetDetailsOfElements", {"elements": ch})["detailsOfElements"]:
                for role, kind, g in surface_refs(typ, d.get("details", {})):
                    if kind == "composite":
                        composites.add(g)
                    if kind == "buildingMaterial":
                        bm_used.add(g)
                    u = usage[(kind, g)][(typ, role)]
                    u["count"] += 1
                    u["stories"].add(d.get("floorIndex"))
                    u["layers"].add(layers.get(d.get("layerIndex")))
        print(typ, len(guids))

    # Composite details need a newer Tapir (GetCompositeAttributes); with 2.0.x only the names are available.
    comp_names = {c["attributeId"]["guid"]: c["name"] for c in ac.tapir("GetAttributesByType", {"attributeType": "Composite"})["attributes"]}
    comp_info = {g: {"name": comp_names.get(g)} for g in composites}
    try:
        res = ac.tapir("GetCompositeAttributes", {"attributeIds": [{"attributeId": {"guid": g}} for g in composites]})
        for g, c in zip(composites, res.get("composites", res.get("compositeAttributes", []))):
            comp_info[g] = {"name": comp_names.get(g), **c}
            for skin in (c.get("compositeSkins") or c.get("skins") or []):
                bg = guid(skin.get("buildingMaterialId"))
                if bg:
                    bm_used.add(bg)
    except Exception as e:  # noqa: BLE001
        print("composite details unavailable:", str(e)[:100])

    bm_info = {}
    for ch in chunks(sorted(bm_used), 100):
        res = ac.tapir("GetBuildingMaterials", {"attributeIds": [{"attributeId": {"guid": g}} for g in ch]})
        for b in res["buildingMaterials"]:
            bm_info[b["attributeId"]["guid"]] = b

    surf_ids = {g for kind, g in usage if kind == "surface"}
    for b in bm_info.values():
        idx = b.get("cutSurfaceIndex") if isinstance(b, dict) else None
        if idx in by_index:
            surf_ids.add(by_index[idx])
    surf_info = {}
    for ch in chunks(sorted(surf_ids), 100):
        res = ac.tapir("GetSurfaces", {"attributeIds": [{"attributeId": {"guid": g}} for g in ch]})
        for s in res["surfaces"]:
            surf_info[s["attributeId"]["guid"]] = s

    out = {"surfaces": {}, "buildingMaterials": {}, "composites": comp_info, "usage": []}
    for g, s in surf_info.items():
        out["surfaces"][g] = {"name": surfaces.get(g, {}).get("name"), **(s if isinstance(s, dict) else {"raw": s})}
    for g, b in bm_info.items():
        out["buildingMaterials"][g] = {"name": bmats.get(g, {}).get("name"), **(b if isinstance(b, dict) else {"raw": b})}
    for (kind, g), roles in usage.items():
        name = (surfaces if kind == "surface" else bmats if kind == "buildingMaterial" else {}).get(g, {}).get("name")
        for (typ, role), u in roles.items():
            out["usage"].append({"kind": kind, "guid": g, "name": name, "elementType": typ, "role": role,
                                 "count": u["count"], "stories": sorted(x for x in u["stories"] if x is not None),
                                 "layers": sorted(x for x in u["layers"] if x)})
    out["usage"].sort(key=lambda r: -r["count"])
    path = os.path.join(a.out, f"surfaces_{a.tag}.json")
    json.dump(out, open(path, "w"), indent=1)
    print("wrote", path, len(out["surfaces"]), "surfaces,", len(out["buildingMaterials"]), "building materials")


if __name__ == "__main__":
    main()
