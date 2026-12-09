#!/usr/bin/env python3
"""Generate lightweight media variants for the Etna Group site (stdlib + Pillow, ffmpeg for video).
Needs Python 3.10+ (tempfile ignore_cleanup_errors).

Run from anywhere:

    python client/scripts/optimize_media.py maps            # SVG Residences/*.svg -> <stem>-1200.webp / -2400.webp
    python client/scripts/optimize_media.py verify-maps     # re-render SVGs + WebPs in a browser and diff them
    python client/scripts/optimize_media.py visuals         # visuals/** jpg/png -> <stem>-640/1280/1920.webp
    python client/scripts/optimize_media.py video --input path/to/hero-video.mp4

Originals are never modified. Outputs sit next to the originals (maps, visuals) or in
client/public (video), mirroring the R2 bucket layout; upload them with upload-media.mjs.

`maps` rasterizes each SVG with headless Edge/Chrome, i.e. exactly what the browser draws for
`<img src="x.svg">` (embedded PNG/JPEG, mask, clip, transform), at the SVG's own width/height,
then downsizes with Lanczos. Set EDGE_PATH or pass --browser if no Chromium browser is found.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageCms, ImageOps

PUBLIC = Path(__file__).resolve().parent.parent / "public"
SVG_DIR = PUBLIC / "SVG Residences"
VISUALS_DIR = PUBLIC / "visuals"

MAP_WIDTHS = (1200, 2400)
MAP_QUALITY = 82
VISUAL_WIDTHS = (640, 1280, 1920)
VISUAL_QUALITY = 78
VISUAL_EXTS = {".jpg", ".jpeg", ".png"}

_SRGB = ImageCms.createProfile("sRGB")


# ---------------------------------------------------------------- helpers
def fmt_mb(n: int | float) -> str:
    return f"{n / 1_000_000:.2f} MB"


def is_fresh(out: Path, src: Path) -> bool:
    return out.exists() and out.stat().st_mtime >= src.stat().st_mtime


def find_browser(explicit: str | None = None) -> str:
    candidates = [explicit, os.environ.get("EDGE_PATH")]
    for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles")):
        if base:
            candidates += [
                f"{base}/Microsoft/Edge/Application/msedge.exe",
                f"{base}/Google/Chrome/Application/chrome.exe",
            ]
    candidates += [shutil.which(n) for n in ("msedge", "chrome", "google-chrome", "chromium")]
    for c in candidates:
        if c and Path(c).exists():
            return str(c)
    sys.exit("No Chromium browser found. Install Edge/Chrome, set EDGE_PATH, or pass --browser.")


def svg_size(svg: Path) -> tuple[int, int]:
    """Intrinsic pixel size = the root element's width/height attributes (what <img> uses)."""
    head = svg.read_bytes()[:4096].decode("utf-8", "replace")
    root = re.search(r"<svg\b[^>]*>", head)
    if not root:
        sys.exit(f"{svg}: no <svg> root found")
    w = re.search(r'\swidth="([\d.]+)"', root.group(0))
    h = re.search(r'\sheight="([\d.]+)"', root.group(0))
    if not (w and h):
        sys.exit(f"{svg}: root <svg> has no width/height attributes")
    return round(float(w.group(1))), round(float(h.group(1)))


def render_svg(browser: str, svg: Path, width: int, height: int, out_png: Path) -> Image.Image:
    """Draw the SVG as <img> at width x height on a transparent page; return RGBA pixels."""
    out_png.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory(prefix="etna-svg-", ignore_cleanup_errors=True) as tmp:
        tmp_dir = Path(tmp)
        html = tmp_dir / "wrap.html"
        html.write_text(
            '<!doctype html><meta charset="utf-8"><body style="margin:0;background:transparent">'
            f'<img src="{svg.resolve().as_uri()}" width="{width}" height="{height}" style="display:block">',
            encoding="utf-8",
        )
        cmd = [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--force-device-scale-factor=1",
            "--default-background-color=00000000",
            f"--window-size={width},{height}",
            f"--user-data-dir={tmp_dir / 'profile'}",
            f"--screenshot={out_png}",
            html.as_uri(),
        ]
        run_quiet(cmd, timeout=300)
        # headless=new: the launcher process can exit before the renderer wrote the screenshot,
        # so wait until the file exists and has stopped growing.
        deadline, last = time.time() + 180, -1
        while time.time() < deadline:
            size = out_png.stat().st_size if out_png.exists() else 0
            if size and size == last:
                break
            last = size
            time.sleep(0.5)
        else:
            sys.exit(f"{svg.name}: browser produced no screenshot")
    im = Image.open(out_png)
    im.load()
    if im.size != (width, height):
        sys.exit(f"{svg.name}: browser screenshot is {im.size}, expected {(width, height)}")
    return im.convert("RGBA")


def run_quiet(cmd: list[str], timeout: float | None = None) -> None:
    """Run a tool silently, but on failure exit with the tail of its stderr (a temp file, not a pipe:
    a detached headless-browser renderer can keep a pipe open after the launcher exits)."""
    with tempfile.TemporaryFile() as err:
        try:
            subprocess.run(cmd, check=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=err, timeout=timeout)
        except FileNotFoundError:
            sys.exit(f"{cmd[0]} not found (is it installed and on PATH?)")
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as e:
            err.seek(0)
            tail = err.read().decode("utf-8", "replace").strip()[-2000:]
            sys.exit(f"{Path(cmd[0]).name} failed ({e}):\n{tail}")


def save_webp(im: Image.Image, out: Path, quality: int) -> None:
    has_alpha = im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 255
    if not has_alpha:
        im = im.convert("RGB")
    im.save(out, "WEBP", quality=quality, method=6, alpha_quality=100)


# ---------------------------------------------------------------- maps
def cmd_maps(args: argparse.Namespace) -> None:
    browser = find_browser(args.browser)
    before = after = 0
    for svg in sorted(SVG_DIR.glob("*.svg")):
        outs = {w: svg.with_name(f"{svg.stem}-{w}.webp") for w in MAP_WIDTHS}
        before += svg.stat().st_size
        if not args.force and all(is_fresh(o, svg) for o in outs.values()):
            after += sum(o.stat().st_size for o in outs.values())
            print(f"skip   {svg.name} (up to date)")
            continue
        w, h = svg_size(svg)
        with tempfile.TemporaryDirectory(prefix="etna-map-", ignore_cleanup_errors=True) as tmp:
            full = render_svg(browser, svg, w, h, Path(tmp) / "full.png")
        sizes = []
        for tw, out in outs.items():
            th = round(tw * h / w)
            im = full if tw >= w else full.resize((tw, th), Image.LANCZOS)
            save_webp(im, out, MAP_QUALITY)
            sizes.append(f"{out.name}={fmt_mb(out.stat().st_size)}")
        after += sum(o.stat().st_size for o in outs.values())
        print(f"ok     {svg.name} ({w}x{h}, {fmt_mb(svg.stat().st_size)}) -> " + ", ".join(sizes))
    print(f"maps total: {fmt_mb(before)} -> {fmt_mb(after)}")


def cmd_verify_maps(args: argparse.Namespace) -> None:
    """Render each SVG directly at the WebP size, diff against the decoded WebP, write side-by-sides."""
    browser = find_browser(args.browser)
    report_dir = Path(args.report_dir) if args.report_dir else Path(tempfile.gettempdir())
    report_dir.mkdir(parents=True, exist_ok=True)
    for svg in sorted(SVG_DIR.glob("*.svg")):
        w, h = svg_size(svg)
        for tw in MAP_WIDTHS:
            webp = svg.with_name(f"{svg.stem}-{tw}.webp")
            if not webp.exists():
                print(f"missing {webp.name}")
                continue
            th = round(tw * h / w)
            ref = render_svg(browser, svg, tw, th, report_dir / "_ref.png")
            got = Image.open(webp).convert("RGBA")
            if got.size != ref.size:
                print(f"FAIL   {webp.name}: size {got.size} != {ref.size}")
                continue
            # composite both on white so alpha differences show up as colour differences
            def flat(i: Image.Image) -> Image.Image:
                bg = Image.new("RGBA", i.size, (255, 255, 255, 255))
                return Image.alpha_composite(bg, i).convert("RGB")

            a, b = flat(ref), flat(got)
            diff = ImageChops.difference(a, b).convert("L")
            hist = diff.histogram()
            n = sum(hist)
            mean = sum(i * c for i, c in enumerate(hist)) / n
            mx = max(i for i, c in enumerate(hist) if c)
            over16 = sum(hist[17:]) / n
            over48 = sum(hist[49:]) / n
            alpha_min = got.getchannel("A").getextrema()[0]
            # alignment: does a +-1px shift of the WebP match the reference better?
            best = (0, 0)
            base_score = mean
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                shifted = ImageChops.offset(b, dx, dy)
                d = ImageChops.difference(a, shifted).convert("L").histogram()
                score = sum(i * c for i, c in enumerate(d)) / n
                if score < base_score:
                    base_score, best = score, (dx, dy)
            print(
                f"{webp.name}: mean|diff|={mean:.3f}/255 max={mx} "
                f">16:{over16 * 100:.3f}% >48:{over48 * 100:.4f}% min_alpha={alpha_min} "
                f"best_1px_shift={best}"
            )
            # side-by-side (SVG render | WebP | amplified diff), scaled to ~1800px total width
            scale = 600 / tw
            tile = (600, round(th * scale))
            sheet = Image.new("RGB", (tile[0] * 3 + 20, tile[1]), (200, 0, 200))
            amp = diff.point(lambda v: min(255, v * 8)).convert("RGB")
            for k, im in enumerate((a, b, amp)):
                sheet.paste(im.resize(tile, Image.LANCZOS), (k * (tile[0] + 10), 0))
            sheet.save(report_dir / f"verify-{svg.stem}-{tw}.png")
    (report_dir / "_ref.png").unlink(missing_ok=True)


# ---------------------------------------------------------------- visuals
def _process_visual(src_str: str, force: bool) -> tuple[str, int, int, list[str]]:
    src = Path(src_str)
    todo = [
        (w, src.with_name(f"{src.stem}-{w}.webp"))
        for w in VISUAL_WIDTHS
    ]
    made: list[str] = []
    after = sum(o.stat().st_size for _, o in todo if o.exists())
    pending = [(w, o) for w, o in todo if force or not is_fresh(o, src)]
    if not pending:
        return src_str, src.stat().st_size, after, made
    im = Image.open(src)
    im = ImageOps.exif_transpose(im)  # bake in EXIF orientation (WebP output has no EXIF)
    icc = im.info.get("icc_profile")
    if icc:
        try:
            import io

            im = ImageCms.profileToProfile(
                im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), _SRGB, outputMode="RGBA" if im.mode in ("RGBA", "LA") else "RGB"
            )
        except Exception:  # unreadable/unsupported profile: assume it is already sRGB
            pass
    # palette PNGs carry transparency in info, not in a band
    im = im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB")
    for w, out in pending:
        # Never upscale. A source narrower than the requested width still gets that file name, encoded
        # at its native size, so every URL that srcSet points at exists (no broken candidates).
        tw = min(w, im.width)
        out_im = im if tw == im.width else im.resize((tw, round(im.height * tw / im.width)), Image.LANCZOS)
        out_im.save(out, "WEBP", quality=VISUAL_QUALITY, method=6)
        made.append(out.name)
    after = sum(o.stat().st_size for _, o in todo if o.exists())
    return src_str, src.stat().st_size, after, made


def cmd_visuals(args: argparse.Namespace) -> None:
    sources = sorted(p for p in VISUALS_DIR.rglob("*") if p.suffix.lower() in VISUAL_EXTS)
    before = after = 0
    with ProcessPoolExecutor(max_workers=args.jobs) as pool:
        for src, b, a, made in pool.map(_process_visual, map(str, sources), [args.force] * len(sources)):
            before += b
            after += a
            rel = Path(src).relative_to(VISUALS_DIR)
            print(f"{'ok  ' if made else 'skip'}   {rel} {fmt_mb(b)} -> {fmt_mb(a)}")
    print(f"visuals: {len(sources)} originals, {fmt_mb(before)} -> {fmt_mb(after)} (all variants)")


# ---------------------------------------------------------------- video
def _ffmpeg(*a: str) -> None:
    run_quiet(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *a])


def cmd_video(args: argparse.Namespace) -> None:
    src = Path(args.input)
    if not src.is_file():
        sys.exit(f"input not found: {src}")
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    # scale up/down to cover the target frame, then centre-crop (no distortion for non-16:9 input)
    def vf(w: int, h: int) -> str:
        return f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},setsar=1"

    for name, w, h, crf, level in (
        # CRF 30: visually the same as 27 behind the hero overlay, ~35% smaller (34.6 -> 22.4 MB at 1080p)
        ("hero-video-1080.mp4", 1920, 1080, 30, "4.1"),
        ("hero-video-720.mp4", 1280, 720, 30, "3.1"),
    ):
        out = out_dir / name
        if not args.force and is_fresh(out, src):
            print(f"skip   {name} (up to date)")
            continue
        _ffmpeg(
            "-i", str(src), "-an", "-vf", vf(w, h),
            "-c:v", "libx264", "-profile:v", "high", "-level:v", level,
            "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", str(out),
        )  # fmt: skip
        print(f"ok     {name} {fmt_mb(out.stat().st_size)}")

    # The poster is the home page's LCP image: phones (<768px, which also get the 720p video) use the
    # smaller one; both are preloaded from index.html.
    for name, width, quality in (("hero-poster.webp", 1920, 80), ("hero-poster-720.webp", 1280, 72)):
        poster = out_dir / name
        if not args.force and is_fresh(poster, src):
            continue
        with tempfile.TemporaryDirectory(prefix="etna-poster-") as tmp:
            frame = Path(tmp) / "frame.png"
            # thumbnail=N picks the most representative of the first N frames (skips black/fade-in frames)
            _ffmpeg("-i", str(src), "-vf", f"thumbnail=90,scale={width}:-2:flags=lanczos", "-frames:v", "1", str(frame))
            Image.open(frame).convert("RGB").save(poster, "WEBP", quality=quality, method=6)
        print(f"ok     {name} {fmt_mb(poster.stat().st_size)}")
    print(f"video: input {fmt_mb(src.stat().st_size)}")


# ---------------------------------------------------------------- cli
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("maps", help="rasterize SVG Residences/*.svg to WebP")
    p.add_argument("--browser", help="path to msedge/chrome (default: auto-detect / EDGE_PATH)")
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_maps)

    p = sub.add_parser("verify-maps", help="diff WebPs against a fresh browser render of the SVGs")
    p.add_argument("--browser")
    p.add_argument("--report-dir", help="where to write side-by-side PNGs (default: system temp)")
    p.set_defaults(fn=cmd_verify_maps)

    p = sub.add_parser("visuals", help="make 640/1280/1920 WebP variants of visuals/**")
    p.add_argument("--force", action="store_true")
    p.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    p.set_defaults(fn=cmd_visuals)

    p = sub.add_parser("video", help="encode hero-video-1080/720.mp4 + hero-poster.webp from a local file")
    p.add_argument("--input", required=True)
    p.add_argument("--out-dir", default=str(PUBLIC))
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_video)

    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
