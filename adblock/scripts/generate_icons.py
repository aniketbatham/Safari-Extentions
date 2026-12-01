#!/usr/bin/env python3
"""Generate crisp anti-aliased shield PNG icons for AdBlock by TEAM X."""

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
        raw.append(0)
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
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - radius


def _segment_dist(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    denom = vx * vx + vy * vy
    t = max(0.0, min(1.0, (wx * vx + wy * vy) / denom)) if denom > 0 else 0.0
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def _shield_sdf(nx: float, ny: float) -> float:
    # Symmetric shield centered slightly above bottom
    ax = abs(nx)
    top_d = -0.58 - ny  # top flat/slightly curved edge
    top_curve = (-0.55 + 0.07 * (ax / 0.52) ** 2) - ny
    side_d = ax - (0.52 - 0.14 * max(0.0, ny + 0.10))
    bottom_d = (ax * 0.85 + ny * 0.72) - 0.56
    return max(top_curve, side_d, bottom_d, top_d) - 0.04


def render_icon(size: int) -> bytearray:
    buf = bytearray(size * size * 4)
    aa = 1.6 / size

    for py in range(size):
        ny = ((py + 0.5) / size) * 2.0 - 1.0
        for px in range(size):
            nx = ((px + 0.5) / size) * 2.0 - 1.0

            bg_dist = _rounded_rect_sdf(nx, ny, half=0.92, radius=0.40)
            bg_alpha = 1.0 - _smoothstep(-aa, aa, bg_dist)
            if bg_alpha <= 0.0:
                continue

            # Dark crimson-slate background
            grad = (ny + 1.0) * 0.5
            r = 20.0 + 14.0 * (1.0 - grad)
            g = 22.0 + 10.0 * (1.0 - grad)
            b = 30.0 + 16.0 * (1.0 - grad)

            # Subtle border highlight
            border_band = 1.0 - _smoothstep(0.0, 0.045, abs(bg_dist + 0.02))
            r += 28.0 * border_band
            g += 30.0 * border_band
            b += 40.0 * border_band

            # Shield body
            sh_d = _shield_sdf(nx, ny)
            sh_alpha = 1.0 - _smoothstep(-aa, aa, sh_d)
            if sh_alpha > 0.0:
                sh_grad = max(0.0, min(1.0, (ny + 0.6) / 1.25))
                sr = 225.0 - 45.0 * sh_grad
                sg = 58.0 - 22.0 * sh_grad
                sb = 72.0 - 18.0 * sh_grad

                # Inner shield highlight rim
                rim = 1.0 - _smoothstep(0.0, 0.045, abs(sh_d + 0.025))
                sr = min(255.0, sr + 35.0 * rim)
                sg = min(255.0, sg + 25.0 * rim)
                sb = min(255.0, sb + 25.0 * rim)

                r = r * (1.0 - sh_alpha) + sr * sh_alpha
                g = g * (1.0 - sh_alpha) + sg * sh_alpha
                b = b * (1.0 - sh_alpha) + sb * sh_alpha

            # Crisp white "X" emblem inside the shield (for TEAM X)
            d1 = _segment_dist(nx, ny, -0.20, -0.20, 0.20, 0.20) - 0.065
            d2 = _segment_dist(nx, ny, 0.20, -0.20, -0.20, 0.20) - 0.065
            x_alpha = 1.0 - _smoothstep(-aa, aa, min(d1, d2))
            if x_alpha > 0.0:
                r = r * (1.0 - x_alpha) + 250.0 * x_alpha
                g = g * (1.0 - x_alpha) + 250.0 * x_alpha
                b = b * (1.0 - x_alpha) + 252.0 * x_alpha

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
