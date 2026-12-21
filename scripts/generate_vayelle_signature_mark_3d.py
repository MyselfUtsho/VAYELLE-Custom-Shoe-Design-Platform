"""Generate the 3D GLB and 256x256 RGBA preview PNG for the VAYELLE Signature Mark (Fold-V)."""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import trimesh
from trimesh.visual.material import PBRMaterial

PROJECT_ROOT = Path(__file__).resolve().parent.parent
GLB_OUT = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'vayelle_signature_mark_3d.glb'
PNG_OUT = PROJECT_ROOT / 'app' / 'static' / 'designs' / 'previews_3d' / 'vayelle_signature_mark_3d.png'


def _cubic_bezier(p0, p1, p2, p3, steps=24):
    t = np.linspace(0.0, 1.0, steps)[:, None]
    mt = 1.0 - t
    return (
        (mt ** 3) * np.array(p0)
        + 3.0 * (mt ** 2) * t * np.array(p1)
        + 3.0 * mt * (t ** 2) * np.array(p2)
        + (t ** 3) * np.array(p3)
    )


def _line_pts(p0, p1, steps=16):
    t = np.linspace(0.0, 1.0, steps)[:, None]
    return (1.0 - t) * np.array(p0) + t * np.array(p1)


def _svg_paths_xy():
    """Exact paths from app/static/designs/vayelle-signature-mark.svg, centered & scaled to 3D meters."""
    # Path 1: M126 108 L236 284 C244 297 262 297 270 284 L388 108 (stroke 18)
    p1 = np.vstack([
        _line_pts([126, 108], [236, 284], 18),
        _cubic_bezier([236, 284], [244, 297], [262, 297], [270, 284], 16)[1:],
        _line_pts([270, 284], [388, 108], 18)[1:],
    ])

    # Path 2: M266 236 C302 182 340 138 388 108 C356 146 346 184 348 214 (stroke 14)
    p2 = np.vstack([
        _cubic_bezier([266, 236], [302, 182], [340, 138], [388, 108], 22),
        _cubic_bezier([388, 108], [356, 146], [346, 184], [348, 214], 22)[1:],
    ])

    # Path 3: M168 108 L234 214 (stroke 11)
    p3 = _line_pts([168, 108], [234, 214], 16)

    cx, cy = 257.0, 200.0
    scale = 0.156 / 262.0  # total width ~0.156m matching logo_adidas_3d / logo_nike_3d

    def to_3d_xy(pts):
        out = np.empty_like(pts, dtype=np.float64)
        out[:, 0] = (pts[:, 0] - cx) * scale
        out[:, 1] = -(pts[:, 1] - cy) * scale  # flip SVG Y-down -> 3D Y-up
        return out

    return [
        (to_3d_xy(p1), 18.0 * scale * 0.50, 0.0094),
        (to_3d_xy(p2), 14.0 * scale * 0.50, 0.0086),
        (to_3d_xy(p3), 11.0 * scale * 0.50, 0.0078),
    ]


def _sweep_beveled_stroke(pts_xy: np.ndarray, half_width: float, height: float) -> trimesh.Trimesh:
    """Sweep a flat-bottomed, chamfered-top 3D ribbon along a 2D polyline with rounded endcaps."""
    n = len(pts_xy)
    tangents = np.zeros_like(pts_xy)
    tangents[0] = pts_xy[1] - pts_xy[0]
    tangents[-1] = pts_xy[-1] - pts_xy[-2]
    if n > 2:
        tangents[1:-1] = pts_xy[2:] - pts_xy[:-2]

    norms = np.linalg.norm(tangents, axis=1, keepdims=True)
    tangents = tangents / np.maximum(norms, 1e-8)
    normals = np.column_stack([-tangents[:, 1], tangents[:, 0]])

    # 6-point cross-section (flat Z=0 bottom, beveled top ridge)
    w_base = half_width
    w_top = half_width * 0.68
    z_base = 0.0
    z_mid = height * 0.62
    z_top = height

    # Cross-section offsets: (lateral_offset, z)
    profile = [
        (-w_base, z_base),
        (w_base, z_base),
        (w_base * 0.96, z_mid),
        (w_top, z_top),
        (-w_top, z_top),
        (-w_base * 0.96, z_mid),
    ]
    k = len(profile)
    verts = []
    for i in range(n):
        p = pts_xy[i]
        nr = normals[i]
        for lat, z in profile:
            xy = p + nr * lat
            verts.append([xy[0], xy[1], z])

    faces = []
    for i in range(n - 1):
        a0 = i * k
        b0 = (i + 1) * k
        for j in range(k):
            jn = (j + 1) % k
            faces.append([a0 + j, a0 + jn, b0 + jn])
            faces.append([a0 + j, b0 + jn, b0 + j])

    # Cap start & end
    start_center_idx = len(verts)
    verts.append([pts_xy[0][0], pts_xy[0][1], z_mid * 0.5])
    for j in range(k):
        jn = (j + 1) % k
        faces.append([start_center_idx, jn, j])

    end_center_idx = len(verts)
    verts.append([pts_xy[-1][0], pts_xy[-1][1], z_mid * 0.5])
    last0 = (n - 1) * k
    for j in range(k):
        jn = (j + 1) % k
        faces.append([end_center_idx, last0 + j, last0 + jn])

    mesh = trimesh.Trimesh(vertices=np.array(verts), faces=np.array(faces), process=False)
    return mesh


def build_glb():
    strokes = _svg_paths_xy()
    meshes = []
    for pts_xy, hw, hz in strokes:
        meshes.append(_sweep_beveled_stroke(pts_xy, hw, hz))

    combined = trimesh.util.concatenate(meshes)
    combined.visual = trimesh.visual.TextureVisuals(
        material=PBRMaterial(
            name='Mat_Vayelle_Mark_Charcoal',
            baseColorFactor=[36, 35, 33, 255],
            metallicFactor=0.38,
            roughnessFactor=0.30,
        )
    )

    scene = trimesh.Scene()
    scene.add_geometry(combined, node_name='vayelle_signature_mark_3d_Mesh', geom_name='vayelle_signature_mark_3d_Mesh')
    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    scene.export(str(GLB_OUT))
    print(f'Exported GLB: {GLB_OUT} ({GLB_OUT.stat().st_size} bytes)')
    print(f'  bounds={combined.bounds.tolist()}, extents={combined.extents.tolist()}')


def build_preview_png():
    size = 256
    ss = 4  # 4x supersampling for crisp anti-aliased edges
    w = size * ss
    im = Image.new('RGBA', (w, w), (0, 0, 0, 0))

    # Map SVG 512x384 -> 1024x1024 centered
    sx = (w * 0.78) / 262.0
    ox = w * 0.5 - 257.0 * sx
    oy = w * 0.5 - 200.0 * sx

    def tx(pt):
        return (pt[0] * sx + ox, pt[1] * sx + oy)

    # Soft shadow layer
    shadow = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    p1 = [tx(p) for p in np.vstack([
        _line_pts([126, 108], [236, 284], 18),
        _cubic_bezier([236, 284], [244, 297], [262, 297], [270, 284], 16)[1:],
        _line_pts([270, 284], [388, 108], 18)[1:],
    ])]
    p2 = [tx(p) for p in np.vstack([
        _cubic_bezier([266, 236], [302, 182], [340, 138], [388, 108], 22),
        _cubic_bezier([388, 108], [356, 146], [346, 184], [348, 214], 22)[1:],
    ])]
    p3 = [tx(p) for p in _line_pts([168, 108], [234, 214], 16)]

    def draw_stroke(draw_ctx, pts, width_px, color):
        draw_ctx.line(pts, fill=color, width=int(round(width_px)), joint='curve')
        r = width_px * 0.5
        for end in (pts[0], pts[-1]):
            draw_ctx.ellipse([end[0] - r, end[1] - r, end[0] + r, end[1] + r], fill=color)

    draw_stroke(sd, [(x + 8, y + 12) for (x, y) in p1], 18 * sx, (36, 35, 33, 60))
    draw_stroke(sd, [(x + 8, y + 12) for (x, y) in p2], 14 * sx, (36, 35, 33, 55))
    draw_stroke(sd, [(x + 8, y + 12) for (x, y) in p3], 11 * sx, (36, 35, 33, 50))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10))

    # Main 3D-shaded mark
    fg = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fg)
    draw_stroke(fd, p1, 18 * sx, (36, 35, 33, 255))
    draw_stroke(fd, p2, 14 * sx, (36, 35, 33, 255))
    draw_stroke(fd, p3, 11 * sx, (48, 46, 44, 245))

    # Subtle top-edge specular highlight for 3D relief feel
    draw_stroke(fd, [(x - 1, y - 2) for (x, y) in p1], 4 * sx, (110, 106, 100, 110))
    draw_stroke(fd, [(x - 1, y - 2) for (x, y) in p2], 3 * sx, (110, 106, 100, 110))

    out = Image.alpha_composite(shadow, fg).resize((size, size), Image.Resampling.LANCZOS)
    PNG_OUT.parent.mkdir(parents=True, exist_ok=True)
    out.save(str(PNG_OUT), 'PNG')
    print(f'Exported preview PNG: {PNG_OUT} ({PNG_OUT.stat().st_size} bytes)')


if __name__ == '__main__':
    build_glb()
    build_preview_png()
