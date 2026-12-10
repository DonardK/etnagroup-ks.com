"""Dump stories, zones and element inventory of the project open in Archicad.

Needs a running Archicad with the Tapir add-on and the project already open
(open it with archicad_api / the project_open_project Tapir command; never open the original .pln,
work on a copy). Writes three JSON files into --out:

    stories_<tag>.json   stories, coordinate origins, geo location (north angle), layers
    zones_<tag>.json     every Zone: name, number, category, area, story, polygon (if any)
    elements_<tag>.json  counts by type / story / layer, library part names, per-element
                         geometry summaries and 3D bounding boxes (world coordinates, metres)

Usage:
    python archicad_extract.py --tag A --out C:/path/to/export [--port 19723]
"""
import argparse
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC, chunks  # noqa: E402

MODEL_TYPES = [
    "Wall", "Slab", "Column", "Beam", "Roof", "Shell", "Window", "Door", "Skylight", "Object",
    "Lamp", "Mesh", "CurtainWall", "Morph", "Stair", "Railing", "Opening", "Zone",
]
ANNOTATION_TYPES = ["Text", "Label", "Hatch", "Line", "PolyLine", "Arc", "Circle", "Dimension", "Group"]


def pick(d, keys):
    return {k: d[k] for k in keys if k in d}


def summarize(typ, det):
    """Keep only the geometry-relevant fields of a Tapir element-details dict."""
    if typ == "Wall":
        return pick(det, ["geometryType", "structureType", "zCoordinate", "begCoordinate", "endCoordinate",
                          "height", "bottomOffset", "begThickness", "endThickness", "referenceLineLocation",
                          "zoneRel", "arcAngle", "compositeId", "buildingMaterialId", "profileType"])
    if typ == "Slab":
        return pick(det, ["structureType", "thickness", "level", "zCoordinate", "referencePlaneLocation",
                          "buildingMaterialId", "compositeId", "polygonCoordinates", "polygonArcs", "holes"])
    if typ == "Column":
        return pick(det, ["origin", "zCoordinate", "height", "bottomOffset", "topOffset", "coreAnchor"])
    if typ in ("Window", "Door", "Skylight"):
        lp = det.get("libPart", {})
        return {"libPart": lp.get("name"), "owner": det.get("ownerElementId"),
                **pick(det, ["width", "height", "sillHeight", "centerOffset", "ownerElementType"])}
    if typ in ("Object", "Lamp"):
        lp = det.get("libPart", {})
        return {"libPart": lp.get("name"), **pick(det, ["origin", "dimensions", "angle", "reflected"])}
    if typ == "Mesh":
        pts = det.get("polygonCoordinates", [])
        return {**pick(det, ["level", "floorIndex", "skirtType"]), "points": len(pts)}
    if typ == "Morph":
        return pick(det, ["origin", "xAxis", "yAxis", "zAxis", "buildingMaterialId"])
    if typ == "Railing":
        return pick(det, ["zCoordinate", "height", "referenceLine"])
    if typ == "Zone":
        return det
    return pick(det, ["zCoordinate", "level", "height"])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tag", required=True, help="A or BCD")
    ap.add_argument("--out", required=True, help="output folder")
    ap.add_argument("--port", type=int, default=19723)
    ap.add_argument("--no-bbox", action="store_true", help="skip 3D bounding boxes")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    ac = AC(port=a.port)

    # ---- stories, origins, layers
    stories = ac.tapir("GetStories")
    layers_raw = ac.tapir("GetAttributesByType", {"attributeType": "Layer"})["attributes"]
    layers = {l["index"]: {"name": l["name"], "folder": l.get("folderPath", [])} for l in layers_raw}
    info = {
        "project": ac.tapir("GetProjectInfo"),
        "stories": stories,
        "coordinateOrigins": ac.tapir("GetCoordinateOrigins"),
        "geoLocation": ac.tapir("GetGeoLocation"),
        "surveyPoint": ac.tapir("GetSurveyPointTransformation"),
        "layers": layers,
    }
    json.dump(info, open(os.path.join(a.out, f"stories_{a.tag}.json"), "w"), indent=1)
    print("stories", len(stories["stories"]), "layers", len(layers))

    # ---- elements
    counts = collections.OrderedDict()
    elements = collections.OrderedDict()
    zones = []
    for typ in MODEL_TYPES + ANNOTATION_TYPES:
        try:
            guids = ac.tapir("GetElementsByType", {"elementType": typ})["elements"]
        except Exception as e:  # unknown type in this Tapir version
            print("skip", typ, str(e)[:80])
            continue
        counts[typ] = len(guids)
        print(typ, len(guids))
        if typ in ANNOTATION_TYPES or not guids:
            continue
        rows = []
        for ch in chunks(guids, 400):
            det = ac.tapir("GetDetailsOfElements", {"elements": ch})["detailsOfElements"]
            bbs = None
            if not a.no_bbox:
                try:
                    bbs = ac.tapir("Get3DBoundingBoxes", {"elements": ch})["boundingBoxes3D"]
                except Exception as e:
                    print("  bbox failed:", str(e)[:100])
            for i, (g, d) in enumerate(zip(ch, det)):
                row = {"guid": g["elementId"]["guid"], "id": d.get("id"), "floor": d.get("floorIndex"),
                       "layer": d.get("layerIndex"), "layerName": layers.get(d.get("layerIndex"), {}).get("name"),
                       "d": summarize(typ, d.get("details", {}))}
                if bbs and i < len(bbs) and "boundingBox3D" in bbs[i]:
                    b = bbs[i]["boundingBox3D"]
                    row["bbox"] = [b["xMin"], b["yMin"], b["zMin"], b["xMax"], b["yMax"], b["zMax"]]
                rows.append(row)
        elements[typ] = rows
        if typ == "Zone":
            zones = rows

    # ---- aggregates
    by_story = collections.defaultdict(lambda: collections.Counter())
    by_layer = collections.defaultdict(lambda: collections.Counter())
    libparts = collections.defaultdict(collections.Counter)
    for typ, rows in elements.items():
        for r in rows:
            by_story[str(r["floor"])][typ] += 1
            by_layer[r["layerName"] or str(r["layer"])][typ] += 1
            lp = r["d"].get("libPart") if isinstance(r["d"], dict) else None
            if lp:
                libparts[typ][lp] += 1
    out = {
        "counts": counts,
        "byStory": by_story,
        "byLayer": by_layer,
        "libraryParts": {t: c.most_common(60) for t, c in libparts.items()},
        "elements": elements,
    }
    json.dump(out, open(os.path.join(a.out, f"elements_{a.tag}.json"), "w"), indent=0)
    json.dump({"count": len(zones), "zones": zones}, open(os.path.join(a.out, f"zones_{a.tag}.json"), "w"), indent=1)
    print("done", dict(counts))


if __name__ == "__main__":
    main()
