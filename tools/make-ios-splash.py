#!/usr/bin/env python3
"""Generate iOS apple-touch-startup-image PNGs: cream parchment, centered
rounded pomegranate icon. No new art — uses app/icons/icon-512.png on #f5e4c4.
"""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ICON = ROOT / 'app/icons/icon-512.png'
OUT = ROOT / 'app/icons/splash'
CREAM = (245, 228, 196)  # #f5e4c4, matches theme-color

# (device-width CSS px, device-height CSS px, -webkit-device-pixel-ratio)
SIZES = [
    (320, 568, 2),  # iPhone SE (1st gen), 5, 5s
    (375, 667, 2),  # iPhone SE 2/3, 8, 7, 6s, 6
    (414, 736, 3),  # iPhone 8 Plus, 7 Plus, 6s Plus
    (375, 812, 3),  # iPhone X, XS, 11 Pro, 12/13 mini
    (414, 896, 2),  # iPhone XR, 11
    (414, 896, 3),  # iPhone XS Max, 11 Pro Max
    (390, 844, 3),  # iPhone 12/13/14
    (428, 926, 3),  # iPhone 12/13 Pro Max, 14 Plus
    (393, 852, 3),  # iPhone 14 Pro, 15, 15 Pro, 16
    (430, 932, 3),  # iPhone 14 Pro Max, 15 Plus/Pro Max, 16 Plus
    (402, 874, 3),  # iPhone 16 Pro
    (440, 956, 3),  # iPhone 16 Pro Max
]


def rounded(im: Image.Image, radius: int) -> Image.Image:
    """RGB image with rounded corners composited on cream (no alpha in output)."""
    im = im.convert('RGBA')
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.size[0], im.size[1]), radius=radius, fill=255)
    bg = Image.new('RGBA', im.size, CREAM + (255,))
    bg.paste(im, (0, 0), mask)
    return bg.convert('RGB')


def make_one(icon: Image.Image, dw: int, dh: int, dpr: int) -> Image.Image:
    w, h = dw * dpr, dh * dpr
    canvas = Image.new('RGB', (w, h), CREAM)
    # ~120 CSS px icon, same visual size on every phone
    side = 120 * dpr
    resized = icon.resize((side, side), Image.Resampling.LANCZOS)
    # iOS icon corner radius is ~22.37% of side
    r = max(1, round(side * 0.2237))
    mark = rounded(resized, r)
    canvas.paste(mark, ((w - side) // 2, (h - side) // 2))
    return canvas


def save_png(im: Image.Image, path: Path) -> None:
    # Palette PNG compresses a cream field + logo well and stays a PNG
    # (Apple requires PNG for apple-touch-startup-image).
    pal = im.convert('P', palette=Image.Palette.ADAPTIVE, colors=128)
    pal.save(path, format='PNG', optimize=True)


def link_tags() -> str:
    lines = []
    for dw, dh, dpr in SIZES:
        pw, ph = dw * dpr, dh * dpr
        href = f'icons/splash/splash-{pw}x{ph}.png'
        media = (
            f'screen and (device-width: {dw}px) and (device-height: {dh}px) '
            f'and (-webkit-device-pixel-ratio: {dpr}) and (orientation: portrait)'
        )
        lines.append(f'<link rel="apple-touch-startup-image" media="{media}" href="{href}">')
    return '\n'.join(lines)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    icon = Image.open(ICON)
    written = []
    for dw, dh, dpr in SIZES:
        pw, ph = dw * dpr, dh * dpr
        path = OUT / f'splash-{pw}x{ph}.png'
        save_png(make_one(icon, dw, dh, dpr), path)
        written.append((path.name, path.stat().st_size, pw, ph, dw, dh, dpr))
    for name, size, pw, ph, dw, dh, dpr in written:
        print(f'{name:24} {size:7} bytes  {pw}x{ph}  ({dw}x{dh} @{dpr}x)')
    print('--- HTML ---')
    print(link_tags())


if __name__ == '__main__':
    main()
