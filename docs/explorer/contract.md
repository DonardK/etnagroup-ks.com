# Elsa 3D explorer: data contract

This is the interface between the model pipeline (ArchiCAD → Blender → GLB) and the web explorer
(`client/src/explorer/`). Both sides build against this file. If a side needs a change, change this file
first and say so in the report.

## Product in one paragraph

A full-screen page shows Elsa Residence (Blloku A and the joined B, C and D blocks) as a real-time 3D
model on a styled site. Visitors orbit and zoom around it. Hovering a unit highlights it, and filters for
rooms, area and floor light up the matching units. Clicking a unit flies the camera to it. Floors above
fade away and the furnished interior of that floor appears (a dollhouse view), with markers on rooms.
Clicking a room marker opens the existing 360 tour at `/360/<tourId>/<roomId>`. A unit card also offers
"Balcony view" (the camera moves to the balcony at eye height and looks out), a share link and a
day/night toggle. There is no sale status.

## Units and coordinates

- glTF conventions: metres, +Y up, right-handed.
- The origin is at the centre of the site, on the ground-floor finished level of Blloku A (±0.00).
- `north` in the JSON is a unit vector `[x, z]` in model space that points north.

## Files

| File | Where | Who writes it |
|---|---|---|
| `client/src/data/explorer.generated.json` | bundled with the page (small) | model pipeline |
| `client/public/explorer/elsa/*.glb`, `*.webp`, `*.ktx2` | R2 at `explorer/elsa/<name>` (git-ignored, uploaded by `scripts/upload-media.mjs --only explorer`) | model pipeline |

Every asset filename is content-hashed (`name.<md5[:8]>.ext`), like the tour panoramas, so it can be
cached forever.

## GLB node names

three.js sanitises node names: use only `A-Z a-z 0-9 _ -`. Never use spaces, dots, colons or slashes.

| Node | Contents | Default |
|---|---|---|
| `site` | ground, paths, trees, neighbouring buildings as plain massing | visible |
| `ext_<B>_<lvl>` | exterior shell of block `B` at level `lvl`: facade, windows, balconies and the slab at the bottom of that level. Walls end under the next slab. | visible |
| `roof_<B>` | roof of block `B` | visible |
| `unit_<unitId>` | pick volume: a closed, low-poly prism over the unit's floor area, floor to ceiling. Not rendered; the web side uses it for raycasts and the highlight. | hidden |
| `int_<B>_<lvl>` | interior of that level: inner walls cut at ceiling height (cap faces in a dark colour), doors, floors, furniture | separate GLB, see below |

- `B` is the block letter `A`, `B`, `C` or `D`. `lvl` is an integer: 0 is the ground floor ("P"),
  1 is the first floor ("K1"), -1 is a basement.
- Hiding every `ext_<B>_<n>` with `n > lvl`, plus `roof_<B>`, must leave level `lvl` open from above.

## Lighting

Lighting is baked in Blender, so the web side needs no real-time shadows.

- Baked surfaces use `KHR_materials_unlit` (three.js loads them as `MeshBasicMaterial`), with the
  baked image as base colour. Geometry is compressed with `EXT_meshopt_compression`; textures are WebP
  (`EXT_texture_webp`). The web side registers the meshopt decoder.
- The user wants the 3D view to look **realistic, not like a cartoon**. So lighting is baked with
  Cycles (global illumination, soft shadows, ambient occlusion) onto real material textures, not flat
  colours.
- Glass and other reflective surfaces are the exception: they are **not** unlit. Their materials are
  named `glass*` or `refl*`, use standard PBR, and get reflections from `assets.environment`. That is an
  equirectangular sky image (WebP), used as the scene background and as the reflection map (PMREM).
  The night GLB may carry a night `environment` too (`assets.environmentNight`).
- The web side applies AgX tone mapping (`THREE.AgXToneMapping`) to the PBR materials only. Baked unlit
  materials already hold display-ready colour, so they use `toneMapped = false`.
- The main GLB (`assets.model`) carries the **day** lighting.
- `assets.night`, if present, is a second GLB with **the same mesh names**. The web side swaps each mesh's
  material for the material of the same-named mesh in the night GLB. It is loaded only when the visitor
  picks night.

## Interiors

Interiors are loaded only when a visitor opens a unit. Identical typical floors share one file.

```json
"interiors": { "A_3": { "url": "explorer/elsa/int-A-typ.1a2b3c4d.glb", "offset": [0, 9.6, 0] } }
```

The key is `<B>_<lvl>`. The file holds the `int_<B>_<lvl>` geometry with its origin at that level's
floor. The web side places it at `offset`.

## `explorer.generated.json`

```jsonc
{
  "version": 1,
  "placeholder": true,                // optional: set only by the placeholder generator; the page shows a badge
  "north": [0, -1],
  "assets": {
    "model": "explorer/elsa/elsa-day.<hash>.glb",
    "night": "explorer/elsa/elsa-night.<hash>.glb",          // optional
    "poster": "explorer/elsa/poster.<hash>.webp",             // still render for the loader and teasers
    "environment": "explorer/elsa/sky-day.<hash>.webp",       // equirect sky: background + reflections
    "environmentNight": "explorer/elsa/sky-night.<hash>.webp", // optional
    "posterSmall": "explorer/elsa/poster-720.<hash>.webp",
    "interiors": { "A_3": { "url": "...", "offset": [0, 9.6, 0] } }
  },
  "camera": { "target": [0, 12, 0], "position": [80, 60, 80], "minDistance": 25, "maxDistance": 220,
               "minPolarDeg": 8, "maxPolarDeg": 86 },   // polar limits optional (degrees from straight up)
  "blocks": [
    {
      "id": "A",
      "name": "Blloku A",
      "listing": "/elsaresidence-bllokua",
      "levels": [ { "lvl": 0, "label": "P", "y0": 0.0, "y1": 3.2 } ]
    }
  ],
  "units": [
    {
      "id": "A12",                 // the unit number printed on the plans (e.g. A12, B31); unique, also the share-link slug.
                                   // Only a unit with no printed number gets <block>-<lvl>-<nn>.
      "block": "A",
      "lvl": 3,
      "type": "A-74.4",            // layout type: units with the same type share a layout
      "pdfPath": "Residences Apartments/Elsa Residence PDF/Elsa Blloku A/Elsa-A-74.4m².pdf",
      "area": 74.4,                // m², as in apartmentCatalog.ts
      "bedrooms": 2,
      "tourId": "elsa-a-74-4",     // null while no 360 tour exists
      "mirrored": false,           // true when this unit is a mirror image of the tour's layout
      "center": [12.1, 10.9, -4.0],
      "bbox": [[8.0, 9.6, -9.0], [16.2, 12.5, 1.0]],
      "balcony": { "pos": [12.0, 11.15, 2.4], "dir": [0, 0, 1] },  // eye height 1.55 m; null if none
      "rooms": [ { "id": "living", "pos": [11.0, 10.2, -2.0] } ]  // tour room ids; [] without a tour
    }
  ]
}
```

Rules:

- Orbit limits: `minDistance`/`maxDistance` and the optional `minPolarDeg`/`maxPolarDeg` (defaults 8 and 86) come
  from `camera`. The page keeps the camera above the ground on top of that. Fog starts at `maxDistance`.
- A shared typical-floor interior file may name its node `int_<B>_typ` (the page ignores node names inside interiors).
- Transmissive PBR glass (`KHR_materials_transmission`) is slow on phones; use plain metallic/roughness glass.
- `pdfPath` must match an entry in `client/src/data/apartmentCatalog.ts` exactly.
- `tourId` must match an id in `client/src/data/tours.generated.json`, or be null.
- `rooms[].id` must be a room id of that tour.
- Only facts that come from the ArchiCAD model or the PDFs go in this file. Never invent a floor, area or
  room count.

## Share links

- `/elsa-3d` opens the overview.
- `/elsa-3d/<unitId>` opens straight into that unit's dollhouse view.
- Room markers link to the existing `/360/<tourId>/<roomId>`.

## Notes from the model pipeline (real model, scripts in `client/scripts/explorer/`)

- `units[].type` is the layout id of `building/inventory.json` (`LA74_4`, `L02`, ...), not a label like `A-74.4`; the page
  only compares types for equality and shows them as a layout label.
- `ext_<B>_0` also holds the facade of the two basement storeys that stand free on the slope (below `blocks[].levels[0].y0`),
  because B, C and D rise from a podium. There are no `ext_<B>_-1` nodes.
- Block levels are in site metres: A's ground floor is y = 0; the BCD file's storeys sit 8 m higher (its ground floor is at y = 8),
  because the note on A's plan says A's ground-floor plateau is level with basement -2 of B, C and D.
- Blloku A stands where the site plan printed on the sales PDFs puts it: on its own plot in front of B, its long side on the street.
  The A file holds the building turned 90 degrees and off its plot, so `client/scripts/explorer/ex_place.py` turns and moves it
  (one placement table for every pipeline step).
- B, C and D units get their tour and room markers from `ex_fit_tours.py` (their tours were made after `ac_units.py` ran).
- Every `ext_*` / `roof_*` node has up to four primitives in this order: baked atlas (`bk_*`, unlit), `glass_win`, `glass_lit`
  (identical to `glass_win` by day; warm and emissive at night) and `bk_flat` (flat colour floor tops). The night GLB has exactly
  the same node and primitive structure, so swapping materials by mesh name works.
- `site` is a group node with children `site_ground` (baked unlit atlas), `site_haze` (flat colour plane that continues the edge colour
  of the ground out to the horizon), `site_detail` (three alpha-blended primitives `bk_dgrass`, `bk_dpaving`, `bk_dasphalt`: tiled
  grass blade, paving joint and asphalt grain textures through KHR_texture_transform, vertex alpha fades them out towards the edge of the
  plate; the night file tints them dark) and `site_trees` (trunks plus alpha-masked foliage cards, `bk_leaf` has `alphaMode MASK` and
  baked light in `COLOR_0`).
- The half of the sky image below the horizon is one flat colour, the mean of the row just above the horizon, which is the fog colour the page
  derives from the image: the far ground melts into it.
- `north` was read from the site thumbnail next to the key plan of the sales PDFs (its building rows are rotated against the ArchiCAD
  axes) and its `V` compass: north points to the west half of the ArchiCAD plan, `[-0.922, -0.387]`. Medium confidence, see the pipeline
  report; ArchiCAD's own project north is the unset default.
- Unit ids follow the printed unit numbers. Exception: B-90.65 and B-127.11 both print B31 and are two flats on level 7; they are `B31`
  (middle, 90.65) and `B32` (east, 127.11, number inferred from the numbering order).
- A unit with no PDF layout that fits the model geometry is left out of `units` (no name or area is invented); see the
  pipeline report for the list.
