#!/usr/bin/env python3
"""Generate crisp anti-aliased speaker/wave PNG icons for SoundBoost by TEAM X."""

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
    png = b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def _smoothstep(e0: float, e1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def _rounded_rect_sdf(x: float, y: float, half: float, radius: float) -> float:
    qx = abs(x) - (half - radius)
    qy = abs(y) - (half - radius)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - radius


def render_icon(size: int) -> bytearray:
    buf = bytearray(size * size * 4)
    aa = 1.6 / size

    for py in range(size):
        ny = ((py + 0.5) / size) * 2.0 - 1.0
        for px in range(size):
            nx = ((px + 0.5) / size) * 2.0 - 1.0

            bg_d = _rounded_rect_sdf(nx, ny, half=0.92, radius=0.40)
            bg_a = 1.0 - _smoothstep(-aa, aa, bg_d)
            if bg_a <= 0.0:
                continue

            # Deep teal-emerald gradient
            grad = (ny + 1.0) * 0.5
            r = 12.0 + 10.0 * (1.0 - grad)
            g = 24.0 + 20.0 * (1.0 - grad)
            b = 34.0 + 26.0 * (1.0 - grad)

            border = 1.0 - _smoothstep(0.0, 0.045, abs(bg_dist := bg_d + 0.02))
            _ = border
            r += 24.0 * border
            g += 48.0 * border
            b += 54.0 * border

            # Speaker body (left rectangle + cone)
            box_d = max(abs(nx + 0.36) - 0.14, abs(ny) - 0.18)
            cone_top = (-0.18 - (nx + 0.22) * 0.85) - ny
            cone_bot = ny - (0.18 + (nx + 0.22) * 0.85)
            cone_d = max(-0.24 - nx, nx - (-0.02), cone_top, cone_bot)
            spk_d = min(box_d, cone_d)
            spk_a = 1.0 - _smoothstep(-aa, aa, spk_d)

            # Sound wave arcs on the right
            cx, cy = -0.02, 0.0
            dist_c = math.hypot(nx - cx, ny - cy)
            ang = abs(math.atan2(ny - cy, nx - cx))
            in_cone = ang < 0.78 and nx > -0.02

            wave1_d = abs(dist_c - 0.24) - 0.045 if in_cone else 1.0
            wave2_d = abs(dist_c - 0.44) - 0.045 if in_cone else 1.0
            wave3_d = abs(dist_c - 0.64) - 0.045 if (ang < 0.70 and nx > -0.02) else 1.0
            wave_d = min(wave1_d, wave2_d, wave3_d)
            wave_a = 1.0 - _smoothstep(-aa, aa, wave_d)

            if spk_a > 0.0:
                r = r * (1.0 - spk_a) + 244.0 * spk_a
                g = g * (1.0 - spk_a) + 250.0 * spk_a
                b = b * (1.0 - spk_a) + 252.0 * spk_a

            if wave_a > 0.0:
                r = r * (1.0 - wave_a) + 52.0 * wave_a
                g = g * (1.0 - wave_a) + 211.0 * wave_a
                b = b * (1.0 - wave_a) + 153.0 * wave_a

            idx = (py * size + px) * 4
            buf[idx] = max(0, min(255, int(round(r))))
            buf[idx + 1] = max(0, min(255, int(round(g))))
            buf[idx + 2] = max(0, min(255, int(round(b))))
            buf[idx + 3] = max(0, min(255, int(round(bg_a * 255.0))))

    return buf


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        out_path = os.path.join(OUT_DIR, f"icon-{size}.png")
        _write_png(out_path, size, size, render_icon(size))
        print(f"Generated {out_path}")


if __name__ == "__main__":
    main()
