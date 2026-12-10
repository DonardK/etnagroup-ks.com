"""Dump every Text element (room names, unit codes, area tables) of the open Archicad project.

Writes texts_<tag>.json: the raw Tapir details of each Text (story, position in project metres, text string).
Usage:  python archicad_texts.py --tag BCD --out C:/path/to/export [--port 19723]
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC, chunks  # noqa: E402

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--tag", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--port", type=int, default=19723)
a = ap.parse_args()
ac = AC(port=a.port)
guids = ac.tapir("GetElementsByType", {"elementType": "Text"})["elements"]
rows = []
for ch in chunks(guids, 500):
    rows.extend(ac.tapir("GetDetailsOfElements", {"elements": ch})["detailsOfElements"])
path = os.path.join(a.out, f"texts_{a.tag}.json")
json.dump(rows, open(path, "w"))
print("wrote", path, len(rows))
