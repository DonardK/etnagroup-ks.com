"""Create and activate a layer combination in which every layer is visible and unlocked.

IFC/3D exports skip hidden layers; in the Elsa models the furniture, railing and terrain layers are hidden in the
saved layer combination. Only the open copy changes.

Usage:  python archicad_all_layers.py [--port 19723]
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from archicad_api import AC  # noqa: E402

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--port", type=int, default=19723)
a = ap.parse_args()
ac = AC(port=a.port)
layers = ac.tapir("GetAttributesByType", {"attributeType": "Layer"})["attributes"]
NAME = "ZZ All Visible (export)"
items = [{"attributeId": l["attributeId"], "isHidden": False, "isLocked": False, "isWireframe": False,
          "intersectionGroupNr": 0} for l in layers]
ac.tapir("CreateLayerCombinations", {"layerCombinationDataArray": [{"name": NAME, "layers": items}],
                                      "overwriteExisting": True})
combos = ac.tapir("GetAttributesByType", {"attributeType": "LayerCombination"})["attributes"]
cid = next(c["attributeId"] for c in combos if c["name"] == NAME)
ac.tapir("ActivateLayerCombination", {"attributeId": cid})
print("activated", NAME, "with", len(layers), "layers")
