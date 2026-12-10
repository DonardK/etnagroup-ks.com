"""Save the open Archicad project as IFC through Tapir (needs a running Archicad with Tapir).

Usage:
    python archicad_export_ifc.py --out C:/path/A.ifc [--translator "IFC4 Reference View-based Export"]
        [--scope EntireProject|VisibleElementsOnAllStories|...] [--port 19723]

List the translators with --list. Never open the original .pln: work on a copy.
"""
import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out")
    ap.add_argument("--translator", default="IFC4 Reference View-based Export")
    ap.add_argument("--scope", default="EntireProject")
    ap.add_argument("--port", type=int, default=19723)
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    ac = AC(port=a.port, timeout=3600)
    if a.list:
        for t in ac.tapir("GetIFCExportTranslators")["translators"]:
            print(t["name"])
        return
    if not a.out:
        ap.error("--out is required")
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    t0 = time.time()
    r = ac.tapir("IFCFileOperation", {"method": "save", "ifcFilePath": a.out, "translatorName": a.translator,
                                       "elementsToExport": a.scope})
    print(r, f"{time.time() - t0:.0f}s", os.path.getsize(a.out) if os.path.exists(a.out) else "no file")


if __name__ == "__main__":
    main()
