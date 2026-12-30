#!/usr/bin/env python3
"""Generate pure-vector extension icons (icons/icon.svg, 48/96/128 PNG).

Design: crisp rounded white squircle card containing color-coded `hag˩₇`
above bold serif `客` in HakkaCL Scholarly Navy (#1C365B), all static SVG
paths extracted via fontTools (zero <text> elements).

Usage:
    python3 scripts/generate-icons.py
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTCollection

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "icons"

SONGTI_PATH = Path("/System/Library/Fonts/Supplemental/Songti.ttc")
HELVETICA_PATH = Path("/System/Library/Fonts/Helvetica.ttc")
CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    shutil.which("google-chrome") or "",
    shutil.which("chromium") or "",
]

# Colors: HakkaCL brand + inject-hakka phonetic palette
NAVY = "#1C365B"         # Character `客`
INITIAL = "#6d28d9"      # `h` (indigo-violet)
FINAL = "#0f766e"        # `ag` (teal)
TONE = "#C8523F"         # HakkaCL Terracotta (low short contour ˩ + `7`)
CARD_BG = "#ffffff"
CARD_BORDER = "#dbe3ec"


def find_chrome() -> str:
    for path in CHROME_CANDIDATES:
        if path and Path(path).exists():
            return path
    raise RuntimeError("Could not locate Google Chrome or Chromium binary for SVG->PNG rendering.")


def load_font_from_ttc(ttc_path: Path, name_substr: str):
    ttc = TTCollection(str(ttc_path))
    for font in ttc.fonts:
        full_name = font["name"].getDebugName(4) or ""
        if name_substr in full_name:
            return font
    raise RuntimeError(f"Font matching {name_substr!r} not found in {ttc_path}")


def glyph_svg_path(font, ch: str) -> tuple[str, tuple[float, float, float, float], float]:
    cmap = font.getBestCmap()
    glyph_name = cmap.get(ord(ch))
    if not glyph_name:
        raise RuntimeError(f"Glyph {ch!r} (U+{ord(ch):04X}) not found in font.")
    glyph_set = font.getGlyphSet()
    glyph = glyph_set[glyph_name]

    svg_pen = SVGPathPen(glyph_set)
    glyph.draw(svg_pen)
    bounds_pen = BoundsPen(glyph_set)
    glyph.draw(bounds_pen)
    bounds = bounds_pen.bounds
    if bounds is None:
        raise RuntimeError(f"Empty bounds for glyph {ch!r}.")
    advance = float(font["hmtx"][glyph_name][0])
    return svg_pen.getCommands(), bounds, advance


def render_svg_to_png(svg_path: Path, png_path: Path, size: int, chrome: str) -> None:
    svg_text = svg_path.read_text(encoding="utf-8")
    html_doc = (
        "<!doctype html><html><head><meta charset='utf-8'><style>"
        f"html,body{{margin:0;padding:0;width:{size}px;height:{size}px;"
        "background:transparent;overflow:hidden;display:flex;align-items:center;justify-content:center;}"
        f"svg{{width:{size}px;height:{size}px;display:block;}}"
        "</style></head><body>" + svg_text + "</body></html>"
    )
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as tf:
        tf.write(html_doc)
        html_path = Path(tf.name)
    try:
        subprocess.run(
            [
                chrome,
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--hide-scrollbars",
                "--force-device-scale-factor=1",
                f"--window-size={size},{size}",
                "--default-background-color=00000000",
                f"--screenshot={png_path}",
                html_path.as_uri(),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        html_path.unlink(missing_ok=True)


def build_icon_svg() -> str:
    songti = load_font_from_ttc(SONGTI_PATH, "Songti TC Bold")
    helvetica = load_font_from_ttc(HELVETICA_PATH, "Helvetica Bold")

    # 1. Extract and position `客` in lower half of 128x128 canvas
    hak_d, (hx0, hy0, hx1, hy1), _ = glyph_svg_path(songti, "客")
    hak_h = hy1 - hy0
    hak_target_h = 66.0
    hak_scale = hak_target_h / hak_h
    hak_cx = (hx0 + hx1) / 2.0
    hak_tx = 64.0 - hak_cx * hak_scale
    # Place top of `客` at y = 48.0, bottom at y = 114.0 (clear gap below `g` descender)
    hak_ty = 48.0 + hy1 * hak_scale

    # 2. Extract `h`, `a`, `g`, `7` from Helvetica Bold and lay out cleanly at top
    letters = []
    for ch, color in [("h", INITIAL), ("a", FINAL), ("g", FINAL)]:
        d, bounds, adv = glyph_svg_path(helvetica, ch)
        letters.append((ch, d, bounds, adv, color))

    d7, b7, _ = glyph_svg_path(helvetica, "7")

    upm_lat = float(helvetica["head"].unitsPerEm)
    font_size = 29.5
    lat_scale = font_size / upm_lat
    tracking_units = -30.0  # Slight optical tightening

    # Baseline for `hag`
    baseline_y = 35.5

    # Calculate total width of `h` + `a` + `g` + contour(˩) + small `7`
    hag_pen_x = 0.0
    placed_hag = []
    for idx, (ch, d, bounds, adv, color) in enumerate(letters):
        x_draw = hag_pen_x
        placed_hag.append((ch, d, bounds, x_draw, color))
        hag_pen_x += adv * lat_scale
        if idx < len(letters) - 1:
            hag_pen_x += tracking_units * lat_scale

    # Measure visual left edge of `h` and right edge of `g`
    vis_left = placed_hag[0][3] + placed_hag[0][2][0] * lat_scale
    vis_right_hag = placed_hag[-1][3] + placed_hag[-1][2][2] * lat_scale

    # Chao low-short contour ˩ (reference stave right + short bottom horizontal bar)
    contour_gap = 2.6
    contour_w = 9.4
    contour_h = 20.6
    contour_x = vis_right_hag + contour_gap
    contour_y = baseline_y - contour_h + 1.0

    # Small pitch-low `7`
    seven_gap = 1.6
    seven_scale = (font_size * 0.68) / upm_lat
    seven_vis_w = (b7[2] - b7[0]) * seven_scale
    seven_x = contour_x + contour_w + seven_gap - b7[0] * seven_scale
    # Align `7` low near the bottom of the Chao stave
    seven_bottom_y = contour_y + contour_h + 2.2
    seven_ty = seven_bottom_y + b7[1] * seven_scale

    total_right = contour_x + contour_w + seven_gap + seven_vis_w
    total_w = total_right - vis_left
    shift_x = 64.0 - (vis_left + total_w / 2.0)

    # Safety clamp so the ruby label sits comfortably inside squircle margins
    max_label_w = 94.0
    label_group_scale = min(1.0, max_label_w / total_w)

    hag_paths_xml = []
    for ch, d, _, x_draw, color in placed_hag:
        tx = x_draw
        hag_paths_xml.append(
            f'      <path d="{d}" fill="{color}" '
            f'transform="translate({tx:.2f} {baseline_y:.2f}) scale({lat_scale:.6f} {-lat_scale:.6f})"/>'
        )

    # Contour geometry inside local coordinate system
    stave_w = 3.0
    stave_x = contour_x + contour_w - stave_w
    bar_h = 3.4
    bar_w = 6.2
    bar_x = stave_x - bar_w + 0.6
    bar_y = contour_y + contour_h - bar_h

    label_cx = vis_left + total_w / 2.0
    label_cy = 25.0

    if label_group_scale < 1.0:
        label_transform = (
            f"translate(64.00 {label_cy:.2f}) scale({label_group_scale:.4f}) "
            f"translate({-label_cx:.2f} {-label_cy:.2f})"
        )
    else:
        label_transform = f"translate({shift_x:.2f} 0)"

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="Inject Hakka">
  <rect x="3" y="3" width="122" height="122" rx="24" fill="{CARD_BG}" stroke="{CARD_BORDER}" stroke-width="2.5"/>
  <g aria-label="hag˩₇" transform="{label_transform}">
{chr(10).join(hag_paths_xml)}
    <g fill="{TONE}">
      <rect x="{stave_x:.2f}" y="{contour_y:.2f}" width="{stave_w:.2f}" height="{contour_h:.2f}" rx="0.9"/>
      <rect x="{bar_x:.2f}" y="{bar_y:.2f}" width="{bar_w:.2f}" height="{bar_h:.2f}" rx="0.9"/>
      <path d="{d7}" transform="translate({seven_x:.2f} {seven_ty:.2f}) scale({seven_scale:.6f} {-seven_scale:.6f})"/>
    </g>
  </g>
  <g aria-label="客" fill="{NAVY}">
    <path d="{hak_d}" transform="translate({hak_tx:.2f} {hak_ty:.2f}) scale({hak_scale:.6f} {-hak_scale:.6f})"/>
  </g>
</svg>
"""
    return svg


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    svg_path = ICONS_DIR / "icon.svg"
    svg_path.write_text(build_icon_svg(), encoding="utf-8")
    print(f"Wrote {svg_path}")

    chrome = find_chrome()
    for size in (48, 96, 128):
        out_png = ICONS_DIR / f"{size}.png"
        render_svg_to_png(svg_path, out_png, size, chrome)
        print(f"Rendered {out_png} ({out_png.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
