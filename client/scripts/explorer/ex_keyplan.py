"""Read the key plan (top-right thumbnail with the unit highlighted in pink) of an Elsa sales PDF.

Returns the pink footprint as polygons in thumbnail units normalised to the tower outline (u 0..1 left to right,
v 0..1 top to bottom), where the outline is the bounding box of the dark plan linework of the thumbnail.
uv run --no-project --with pymupdf --with numpy --with pillow --with opencv-python-headless python ex_keyplan.py <pdf> [--png out.png]
"""
import glob
import os
import sys

import cv2
import numpy as np
import pymupdf

PDF_ROOT = r"C:\Users\donar\Documents\DesktopFolder\CursorPrograms\etnagroup-ks.com\client\public\Residences Apartments\Elsa Residence PDF"


def find_pdf(block, sub):
    fs = [f for f in glob.glob(os.path.join(PDF_ROOT, f"Elsa Blloku {block}", "*.pdf")) if sub in os.path.basename(f)]
    if len(fs) != 1:
        raise SystemExit(f"{block} {sub}: {fs}")
    return fs[0]


def render_header(pdf, dpi=400, frac=0.17):
    page = pymupdf.open(pdf)[0]
    W, H = page.rect.width, page.rect.height
    pix = page.get_pixmap(dpi=dpi, clip=pymupdf.Rect(W * 0.3, 0, W, H * frac))
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, pix.n)[..., :3].copy()


def keyplan(pdf, dpi=400):
    im = render_header(pdf, dpi)
    gray = im.mean(axis=2)
    dark = (gray < 90).astype(np.uint8)
    # erase the long straight title block lines
    for ax in (0, 1):
        d = dark if ax == 0 else dark.T
        lines = cv2.morphologyEx(d, cv2.MORPH_OPEN, np.ones((1, int(0.25 * d.shape[1])), np.uint8))
        lines = cv2.dilate(lines, np.ones((3, 3), np.uint8))
        d[lines > 0] = 0
    k = int(dpi / 400 * 14) | 1
    closed = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, np.ones((k, k), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(closed, 8)
    best, bn = -1, 0
    for i in range(1, n):
        cnt = int(dark[lab == i].sum())
        if cnt > bn:
            best, bn = i, cnt
    x, y, w, h = st[best][:4]
    sub = (lab == best) & (dark > 0)
    ys, xs = np.nonzero(sub)
    bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
    # thick wall linework only (the thin outlines of garden strips and balconies do not belong to the tower outline)
    thick = cv2.morphologyEx((sub).astype(np.uint8), cv2.MORPH_OPEN, np.ones((int(dpi / 400 * 5) | 1,) * 2, np.uint8))
    ty, tx = np.nonzero(thick)
    if len(tx) > 200 and (tx.max() - tx.min()) > 0.4 * (bx1 - bx0):
        bx0, bx1, by0, by1 = tx.min(), tx.max(), ty.min(), ty.max()
    r, g, b = im[..., 0].astype(int), im[..., 1].astype(int), im[..., 2].astype(int)
    pink = ((r > 205) & (r - g > 12) & (r - b > 6) & (g > 140) & (abs(g - b) < 40)).astype(np.uint8)
    # keep the pink inside the outline box (slightly grown) only
    m = np.zeros_like(pink)
    gx = int(0.02 * (bx1 - bx0))
    m[max(by0 - gx, 0):by1 + gx, max(bx0 - gx, 0):bx1 + gx] = 1
    pink &= m
    pink = cv2.morphologyEx(pink, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    pink = cv2.morphologyEx(pink, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    cs, _ = cv2.findContours(pink, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    polys = []
    for c in cs:
        if cv2.contourArea(c) < 0.004 * (bx1 - bx0) * (by1 - by0):
            continue
        c = cv2.approxPolyDP(c, 0.004 * cv2.arcLength(c, True), True)[:, 0, :]
        polys.append([((px - bx0) / (bx1 - bx0), (py - by0) / (by1 - by0)) for px, py in c])
    return dict(box=(int(bx0), int(by0), int(bx1), int(by1)), polys=polys, image=im, pink=pink)


if __name__ == "__main__":
    a0 = sys.argv[1]
    kp = keyplan(find_pdf(*a0.split(":")) if ":" in a0 and not os.path.exists(a0) else a0)
    print(kp["box"], [len(p) for p in kp["polys"]])
    if "--png" in sys.argv:
        im = kp["image"].copy()
        x0, y0, x1, y1 = kp["box"]
        cv2.rectangle(im, (x0, y0), (x1, y1), (0, 0, 255), 3)
        for p in kp["polys"]:
            pts = np.array([[x0 + u * (x1 - x0), y0 + v * (y1 - y0)] for u, v in p], np.int32)
            cv2.polylines(im, [pts], True, (0, 160, 0), 3)
        cv2.imwrite(sys.argv[sys.argv.index("--png") + 1], im[..., ::-1])
