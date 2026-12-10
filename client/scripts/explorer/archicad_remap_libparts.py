"""Re-point placed doors, windows and objects whose Archicad 26 library part is missing to the Archicad 29 part.

Run archicad_libs.py first. The Archicad 29 library drops the " 26" suffix ("Door 26" -> "Door"). Only the open
copy of the project is changed; do not save it over the original.

Usage:  python archicad_remap_libparts.py [--dry-run] [--port 19723]
"""
import argparse
import collections
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC, chunks  # noqa: E402

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--dry-run", action="store_true")
ap.add_argument("--port", type=int, default=19723)
a = ap.parse_args()
ac = AC(port=a.port)

available = {p["documentName"] for p in ac.tapir("GetAvailableLibraryParts")["libraryParts"]}
changes = []
unresolved = collections.Counter()
mapped = collections.Counter()
for typ in ("Window", "Door", "Object", "Lamp"):
    guids = ac.tapir("GetElementsByType", {"elementType": typ})["elements"]
    for ch in chunks(guids, 500):
        for r in ac.tapir("GetMissingLibPartNames", {"elements": ch})["libPartNames"]:
            name = r.get("libPartName")
            if not name or name in available:
                continue
            new = name[:-3] if name.endswith(" 26") else name
            if new in available:
                changes.append({"elementId": r["elementId"], "libraryPart": {"name": new}})
                mapped[(name, new)] += 1
            else:
                unresolved[name] += 1
print("to remap:", len(changes))
for (o, n), c in mapped.most_common():
    print(f"  {o} -> {n} x{c}")
print("unresolved:", dict(unresolved))
if not a.dry_run:
    for ch in chunks(changes, 200):
        res = ac.tapir("ChangeLibraryPartOfElements", {"elementsWithLibraryPart": ch})
        bad = [x for x in res.get("executionResults", []) if not x.get("success", True)]
        if bad:
            print("failed:", bad[:3])
    print("done")
