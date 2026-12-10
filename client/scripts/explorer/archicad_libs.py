"""Load the Archicad 29 library packages into the open project.

The Elsa models were drawn with Archicad Library 26, which is not installed here, so every door, window and
furniture object shows as a missing library part and is left out of IFC and 3D exports. The same parts ("Door 26",
"Wardrobe 01 26" ...) ship in the Archicad 29 library packages, so adding those packages fixes it.

Usage:  python archicad_libs.py [--packages "C:/Program Files/GRAPHISOFT/Archicad 29/Archicad Library Packages"]
"""
import argparse
import glob
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC  # noqa: E402

SKIP = re.compile(r"(JPN|SWE|CHI|CZE|DACH|KOR|NOR|RUS|USA|CHE|NS |GHS)")

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--packages", default=r"C:\Program Files\GRAPHISOFT\Archicad 29\Archicad Library Packages")
ap.add_argument("--port", type=int, default=19723)
a = ap.parse_args()
ac = AC(port=a.port)
files = [f for f in sorted(glob.glob(os.path.join(a.packages, "*.libpack"))) if not SKIP.search(os.path.basename(f))]
ac.tapir("AddLibraries", {"libraries": [{"path": os.path.normpath(f)} for f in files]})
ac.call("API.ExecuteAddOnCommand", {"addOnCommandId": {"commandNamespace": "TapirCommand", "commandName": "ReloadLibraries"},
                                    "addOnCommandParameters": {}})
parts = ac.tapir("GetAvailableLibraryParts")["libraryParts"]
print("packages added:", len(files), "| library parts now available:", len(parts))
