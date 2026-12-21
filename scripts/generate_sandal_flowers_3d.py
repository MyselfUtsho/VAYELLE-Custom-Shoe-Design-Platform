"""Build two independent 3D flower decoration GLBs completely from scratch
for VAYELLE's existing 3D Deco Library (based on the user's sandal photo).

NO existing VAYELLE decoration GLB is loaded, copied, or repurposed.
Outputs:
  1. app/static/models/decorations/nude_petal_pearl_flower_3d.glb
     app/static/designs/previews_3d/nude_petal_pearl_flower_3d.png
  2. app/static/models/decorations/slim_heel_blossom_3d.glb
     app/static/designs/previews_3d/slim_heel_blossom_3d.png
"""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import trimesh
from trimesh.visual.material import PBRMaterial

ROOT = Path(__file__).resolve().parent.parent
DECO_DIR = ROOT / 'app' / 'static' / 'models' / 'decorations'
PREV_DIR = ROOT / 'app' / 'static' / 'designs' / 'previews_3d'


def _rot_z(ang: float) -> np.ndarray:
    c, s = math.cos(ang), math.sin(ang)
    m = np.eye(4)
    m[0, 0], m[0, 1] = c, -s
    m[1, 0], m[1, 1] = s, c
    return m


def _rot_x(ang: float) -> np.ndarray:
    c, s = math.cos(ang), math.sin(ang)
    m = np.eye(4)
    m[1, 1], m[1, 2] = c, -s
    m[2, 1], m[2, 2] = s, c
    return m


def _translate(x: float, y: float, z: float) -> np.ndarray:
    m = np.eye(4)
    m[0, 3], m[1, 3], m[2, 3] = x, y, z
    return m


def _build_leather_petal(length: float, width: float, thickness: float, cup_z: float, tip_curl: float, pointed: bool = False) -> trimesh.Trimesh:
    """Create a thick, organically cupped 3D leather petal lying along +X from origin (+Z relief)."""
    nu, nv = 16, 18
    u_vals = np.linspace(0.05, 1.0, nu)
    v_vals = np.linspace(-1.0, 1.0, nv)

    top_v = np.zeros((nu, nv, 3), dtype=np.float64)
    bot_v = np.zeros((nu, nv, 3), dtype=np.float64)

    for i, u in enumerate(u_vals):
        if pointed:
            # Slender lanceolate heel-blossom petal
            env = math.sin(math.pi * (u ** 0.72)) * (0.28 + 0.72 * (1.0 - 0.35 * u))
        else:
            # Softly rounded obovate strap-flower petal matching reference photo
            env = (math.sin(math.pi * (u ** 0.52)) ** 0.58) * (0.36 + 0.64 * (u ** 0.22))

        for j, v in enumerate(v_vals):
            x = u * length
            y = v * (width * 0.5) * env
            # Cup upward along sides & lift gently along length with delicate rim wave
            z_cup = cup_z * (0.55 * (u ** 1.35) + 0.45 * (v * v) * u)
            z_tip = tip_curl * ((u ** 2.6) * (0.7 + 0.3 * abs(v)))
            z_mid = z_cup + z_tip
            t = thickness * (0.52 + 0.48 * (1.0 - 0.35 * abs(v)))
            top_v[i, j] = [x, y, z_mid + t * 0.5]
            bot_v[i, j] = [x, y, z_mid - t * 0.5]

    ng = nu * nv
    verts = np.vstack([top_v.reshape(-1, 3), bot_v.reshape(-1, 3)])
    faces = []
    for i in range(nu - 1):
        for j in range(nv - 1):
            a = i * nv + j
            b = (i + 1) * nv + j
            c = (i + 1) * nv + (j + 1)
            d = i * nv + (j + 1)
            # top
            faces.append([a, b, c])
            faces.append([a, c, d])
            # bottom
            faces.append([ng + a, ng + d, ng + c])
            faces.append([ng + a, ng + c, ng + b])

    # Stitch outer rim walls
    for i in range(nu - 1):
        for j_idx in (0, nv - 1):
            a, b = i * nv + j_idx, (i + 1) * nv + j_idx
            if j_idx == 0:
                faces.append([a, ng + b, b])
                faces.append([a, ng + a, ng + b])
            else:
                faces.append([a, b, ng + b])
                faces.append([a, ng + b, ng + a])
    for j in range(nv - 1):
        a, b = j, j + 1
        faces.append([a, b, ng + b])
        faces.append([a, ng + b, ng + a])
        a, b = (nu - 1) * nv + j, (nu - 1) * nv + j + 1
        faces.append([a, ng + b, b])
        faces.append([a, ng + a, ng + b])

    return trimesh.Trimesh(vertices=verts, faces=np.array(faces, dtype=np.int64), process=False)


def _make_pearl_sphere(radius: float, z_center: float) -> trimesh.Trimesh:
    sph = trimesh.creation.icosphere(subdivisions=3, radius=radius)
    sph.apply_transform(_translate(0.0, 0.0, z_center))
    return sph


def _apply_pbr(mesh: trimesh.Trimesh, name: str, rgba_lin, metallic=0.0, roughness=0.55, double_sided=True):
    mesh.visual = trimesh.visual.TextureVisuals(
        material=PBRMaterial(
            name=name,
            baseColorFactor=rgba_lin,
            metallicFactor=metallic,
            roughnessFactor=roughness,
            doubleSided=double_sided,
        )
    )
    return mesh


def _build_strap_flower():
    """Lush 5-petal nude-beige cupped leather flower with pearl bead center & gold micro-stamens."""
    petals = []
    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0) + 0.14
        p = _build_leather_petal(
            length=0.044,
            width=0.036,
            thickness=0.0022,
            cup_z=0.0085,
            tip_curl=0.0050,
            pointed=False,
        )
        # Subtle natural overlap tilt so petals nest organically around center
        tf = _rot_z(ang) @ _rot_x(0.09 if k % 2 == 0 else -0.05) @ _translate(0.004, 0.0, 0.001 + (k % 2) * 0.0009)
        p.apply_transform(tf)
        petals.append(p)

    petal_mesh = trimesh.util.concatenate(petals)
    _apply_pbr(petal_mesh, 'Mat_Petal_Nude_Leather', [0.66, 0.44, 0.30, 1.0], metallic=0.02, roughness=0.62)

    pearl = _make_pearl_sphere(radius=0.0085, z_center=0.0088)
    _apply_pbr(pearl, 'Mat_Pearl_Center', [0.95, 0.92, 0.87, 1.0], metallic=0.06, roughness=0.14, double_sided=False)

    beads = []
    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0) + math.pi / 5.0
        b = trimesh.creation.icosphere(subdivisions=2, radius=0.0026)
        b.apply_transform(_translate(math.cos(ang) * 0.0115, math.sin(ang) * 0.0115, 0.0062))
        beads.append(b)
    bead_mesh = trimesh.util.concatenate(beads)
    _apply_pbr(bead_mesh, 'Mat_Gold_Stamens', [0.76, 0.56, 0.28, 1.0], metallic=0.82, roughness=0.26, double_sided=False)

    scene = trimesh.Scene()
    scene.add_geometry(petal_mesh, node_name='StrapFlower_Petals', geom_name='StrapFlower_Petals')
    scene.add_geometry(pearl, node_name='StrapFlower_Pearl', geom_name='StrapFlower_Pearl')
    scene.add_geometry(bead_mesh, node_name='StrapFlower_Stamens', geom_name='StrapFlower_Stamens')

    out_glb = DECO_DIR / 'nude_petal_pearl_flower_3d.glb'
    scene.export(str(out_glb))
    print(f'Exported {out_glb} ({out_glb.stat().st_size:,} bytes), extents={np.round(scene.extents, 4).tolist()}')
    return out_glb


def _build_heel_blossom():
    """Dainty narrow 5-petal curved heel-stem blossom with luminous pearl center."""
    petals = []
    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0)
        p = _build_leather_petal(
            length=0.032,
            width=0.017,
            thickness=0.0018,
            cup_z=0.0075,
            tip_curl=0.0065,
            pointed=True,
        )
        tf = _rot_z(ang) @ _rot_x(0.06 if k % 2 == 0 else -0.04) @ _translate(0.003, 0.0, 0.001)
        p.apply_transform(tf)
        petals.append(p)

    petal_mesh = trimesh.util.concatenate(petals)
    _apply_pbr(petal_mesh, 'Mat_HeelBlossom_Leather', [0.58, 0.37, 0.24, 1.0], metallic=0.02, roughness=0.60)

    pearl = _make_pearl_sphere(radius=0.0062, z_center=0.0066)
    _apply_pbr(pearl, 'Mat_Pearl_HeelCenter', [0.95, 0.92, 0.87, 1.0], metallic=0.06, roughness=0.14, double_sided=False)

    scene = trimesh.Scene()
    scene.add_geometry(petal_mesh, node_name='HeelBlossom_Petals', geom_name='HeelBlossom_Petals')
    scene.add_geometry(pearl, node_name='HeelBlossom_Pearl', geom_name='HeelBlossom_Pearl')

    out_glb = DECO_DIR / 'slim_heel_blossom_3d.glb'
    scene.export(str(out_glb))
    print(f'Exported {out_glb} ({out_glb.stat().st_size:,} bytes), extents={np.round(scene.extents, 4).tolist()}')
    return out_glb


def _render_flower_preview(out_path: Path, pointed: bool = False):
    """Render a crisp 256x256 RGBA thumbnail matching existing previews_3d/*.png."""
    size = 256
    ss = 4
    w = size * ss
    im = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    cx, cy = w * 0.5, w * 0.5

    # Soft shadow layer
    sh = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    fg = Image.new('RGBA', (w, w), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fg)

    petal_len = w * (0.37 if not pointed else 0.38)
    petal_wid = w * (0.27 if not pointed else 0.145)
    base_col = (214, 177, 143, 255) if not pointed else (204, 165, 129, 255)
    rim_col = (182, 142, 108, 255)

    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0) - math.pi / 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        for s in np.linspace(0, 2.0 * math.pi, 40, endpoint=False):
            u = 0.5 * (1.0 + math.cos(s))
            v = math.sin(s)
            if pointed:
                w_env = math.sin(math.pi * (u ** 0.72)) * (0.32 + 0.68 * (1.0 - 0.3 * u))
            else:
                w_env = (math.sin(math.pi * (u ** 0.52)) ** 0.58) * (0.38 + 0.62 * (u ** 0.20))
            lx = u * petal_len + w * 0.03
            ly = v * (petal_wid * 0.5) * w_env
            pts.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
        sd.polygon([(x + 6, y + 10) for x, y in pts], fill=(60, 40, 28, 45))
        fd.polygon(pts, fill=base_col, outline=rim_col)

    sh = sh.filter(ImageFilter.GaussianBlur(radius=14))
    out = Image.alpha_composite(sh, fg)
    od = ImageDraw.Draw(out)

    # Gold micro-stamens for main strap flower
    if not pointed:
        for k in range(5):
            a = k * (2.0 * math.pi / 5.0) - math.pi / 2.0 + math.pi / 5.0
            bx = cx + math.cos(a) * w * 0.095
            by = cy + math.sin(a) * w * 0.095
            br = w * 0.022
            od.ellipse([bx - br, by - br, bx + br, by + br], fill=(214, 182, 126, 255), outline=(168, 134, 82, 255), width=2)

    # Glossy spherical pearl center
    pr = w * (0.072 if not pointed else 0.056)
    od.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], fill=(246, 241, 232, 255), outline=(212, 200, 184, 255), width=3)
    hr = pr * 0.34
    od.ellipse([cx - pr * 0.48, cy - pr * 0.50, cx - pr * 0.48 + hr * 2, cy - pr * 0.50 + hr * 2], fill=(255, 255, 255, 235))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out.resize((size, size), Image.Resampling.LANCZOS).save(str(out_path), 'PNG')
    print(f'Saved preview: {out_path}')


def main():
    DECO_DIR.mkdir(parents=True, exist_ok=True)
    PREV_DIR.mkdir(parents=True, exist_ok=True)
    _build_strap_flower()
    _build_heel_blossom()
    _render_flower_preview(PREV_DIR / 'nude_petal_pearl_flower_3d.png', pointed=False)
    _render_flower_preview(PREV_DIR / 'slim_heel_blossom_3d.png', pointed=True)


if __name__ == '__main__':
    main()
