"""Fit the 360 tour of every unit that has none yet and write it back into units_<B>.json: tour id, room-marker
positions, mirroring and fit error, the same way ac_units.assign does. The B, C and D tours were made after
ac_units.py ran, so their units had no room markers in the explorer.

uv run --no-project --with numpy --with scipy --with pillow --with opencv-python-headless --with shapely \
    python ex_fit_tours.py --dir <blender dir> --blocks B,C,D
"""
import argparse
import collections
import json

import ac_units as AU


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--blocks", default="B,C,D")
    a = ap.parse_args()
    tours = {t["pdfPath"]: t for t in json.load(open(AU.TOURS, encoding="utf8"))["tours"]}
    for b in a.blocks.split(","):
        path = f"{a.dir}/units_{b}.json"
        U = json.load(open(path))
        raw = json.load(open(f"{a.dir}/units_{b}_raw.json"))
        fur = {json.dumps(u["poly"]): {f["lib"]: (f["x"], f["y"]) for f in u.get("furniture", [])}
               for L in raw["levels"].values() for u in L["units"]}
        fitted = 0
        for u in U["units"]:
            tour = tours.get(u["pdfPath"])
            if u.get("tourId") or tour is None:
                continue
            cand = collections.defaultdict(list)
            for r in u.get("labelRooms", []):
                cand[r["kind"]].append((r["x"], r["y"]))
            f = fur.get(json.dumps(u["poly"]), {})
            if "Sofa Layout 26" in f:
                cand["living"] = [f["Sofa Layout 26"]]
            if "Kitchen Layout 26" in f:
                cand["kitchen_dining"] = [f["Kitchen Layout 26"]]
            elif "Dining Table Rectangle 26" in f:
                cand["kitchen_dining"] = [f["Dining Table Rectangle 26"]]
            cand["terrace"] = [(q["x"], q["y"]) for q in u.get("balconies", [])]
            if "entry" in [r["id"] for r in tour["rooms"]]:
                cand["entry"] = list(cand.get("corridor", []))
            fit = AU.tour_fit(tour, cand)
            u.update(tourId=tour["id"], mirrored=bool(fit[1]) if fit else None,
                     tourFitErr=round(float(fit[0]), 2) if fit else None, tourFitRot=fit[2] if fit else None,
                     rooms=[dict(id=k, x=v[0], y=v[1]) for k, v in fit[3].items()] if fit else [])
            fitted += 1
        json.dump(U, open(path, "w"), indent=1)
        errs = [u["tourFitErr"] for u in U["units"] if u.get("tourFitErr") is not None]
        print(b, "fitted", fitted, "of", len(U["units"]), "| fit error <= 1.6 m:", sum(e <= 1.6 for e in errs),
              "| no fit:", sum(1 for u in U["units"] if u.get("tourId") and u.get("tourFitErr") is None))


if __name__ == "__main__":
    main()
