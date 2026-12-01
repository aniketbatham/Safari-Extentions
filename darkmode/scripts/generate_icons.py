#!/usr/bin/env python3
"""Generate crisp anti-aliased PNG icons for the Nocturne Safari extension."""

from __future__ import annotations

import math
import os
import struct
import zlib

SIZES = (16, 32, 48, 128, 256, 512)
OUT_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "extension",
    "icons",
)


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def _write_png(path: str, width: int, height: int, rgba: bytearray) -> None:
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # Filter type 0 (None)
        start = y * stride
        raw.extend(rgba[start : start + stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", idat)
        + _png_chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(png)


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def _rounded_rect_sdf(x: float, y: float, half: float, radius: float) -> float:
    qx = abs(x) - (half - radius)
    qy = abs(y) - (half - radius)
    dx = max(qx, 0.0)
    dy = max(qy, 0.0)
    return math.hypot(dx, dy) + min(max(qx, qy), 0.0) - radius


def render_icon(size: int) -> bytearray:
    """Render a dark squircle badge with a warm crescent moon and star."""
    buf = bytearray(size * size * 4)
    aa = 1.5 / size  # Anti-aliasing width in normalized [-1, 1] coords

    for py in range(size):
        ny = ((py + 0.5) / size) * 2.0 - 1.0
        for px in range(size):
            nx = ((px + 0.5) / size) * 2.0 - 1.0

            # Outer rounded square background
            bg_dist = _rounded_rect_sdf(nx, ny, half=0.92, radius=0.40)
            bg_alpha = 1.0 - _smoothstep(-aa, aa, bg_dist)
            if bg_alpha <= 0.0:
                continue

            # Subtle deep-indigo vertical gradient
            grad = (ny + 1.0) * 0.5
            r = 18.0 + 12.0 * (1.0 - grad)
            g = 22.0 + 14.0 * (1.0 - grad)
            b = 42.0 + 28.0 * (1.0 - grad)

            # Soft radial glow behind the moon
            glow_d = math.hypot(nx + 0.06, ny)
            glow = max(0.0, 1.0 - glow_d / 0.85) ** 2.2
            r += 26.0 * glow
            g += 28.0 * glow
            b += 58.0 * glow

            # Inner subtle border highlight
            border_band = 1.0 - _smoothstep(0.0, 0.05, abs(bg_dist + 0.02))
            r += 32.0 * border_band
            g += 38.0 * border_band
            b += 64.0 * border_band

            # Crescent moon: outer circle minus offset inner circle
            outer_d = math.hypot(nx + 0.06, ny + 0.02) - 0.46
            inner_d = math.hypot(nx - 0.16, ny + 0.14) - 0.38
            moon_d = max(outer_d, -inner_d)
            moon_alpha = 1.0 - _smoothstep(-aa, aa, moon_d)

            if moon_alpha > 0.0:
                moon_grad = max(0.0, min(1.0, (ny + 0.48) / 0.96))
                mr = 252.0 - 10.0 * moon_grad
                mg = 224.0 - 24.0 * moon_grad
                mb = 142.0 - 32.0 * moon_grad
                r = r * (1.0 - moon_alpha) + mr * moon_alpha
                g = g * (1.0 - moon_alpha) + mg * moon_alpha
                b = b * (1.0 - moon_alpha) + mb * moon_alpha

            # Small 4-point star at upper-right
            sx = nx - 0.34
            sy = ny + 0.30
            star_d = (abs(sx) ** 0.65 + abs(sy) ** 0.65) - 0.16
            star_alpha = 1.0 - _smoothstep(-aa, aa, star_d)
            if star_alpha > 0.0:
                r = r * (1.0 - star_alpha) + 250.0 * star_alpha
                g = g * (1.0 - star_alpha) + 236.0 * star_alpha
                b = b * (1.0 - star_alpha) + 185.0 * star_alpha

            idx = (py * size + px) * 4
            buf[idx] = max(0, min(255, int(round(r))))
            buf[idx + 1] = max(0, min(255, int(round(g))))
            buf[idx + 2] = max(0, min(255, int(round(b))))
            buf[idx + 3] = max(0, min(255, int(round(bg_alpha * 255.0))))

    return buf


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        rgba = render_icon(size)
        out_path = os.path.join(OUT_DIR, f"icon-{size}.png")
        _write_png(out_path, size, size, rgba)
        print(f"Generated {out_path}")


if __name__ == "__main__":
    main()
