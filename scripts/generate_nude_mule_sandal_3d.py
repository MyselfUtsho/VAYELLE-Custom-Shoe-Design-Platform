"""Build VAYELLE Square-Toe Nude Mule Sandal 3D GLB completely from scratch.

NO existing shoe GLB or footwear mesh is loaded, copied, or repurposed.
All geometry is procedurally sculpted using parametric curves, lofted profiles,
and procedural PBR texture maps (base color, normal, metallic-roughness).

Reference: User-uploaded nude square-toe mule heel sandal photo.
Output:
  - app/static/models/heel/nude_mule_sandal.glb
  - app/static/images/model_previews/nude_mule_sandal_three_quarter.png (clean catalog thumbnail)
  - app/static/images/model_previews/nude_mule_sandal_side.png
"""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import trimesh
from trimesh.visual.material import PBRMaterial

ROOT = Path(__file__).resolve().parent.parent
GLB_OUT = ROOT / 'app' / 'static' / 'models' / 'heel' / 'nude_mule_sandal.glb'
PREVIEW_3Q = ROOT / 'app' / 'static' / 'images' / 'model_previews' / 'nude_mule_sandal_three_quarter.png'
PREVIEW_SIDE = ROOT / 'app' / 'static' / 'images' / 'model_previews' / 'nude_mule_sandal_side.png'


# ── Procedural PBR Texture Generators ─────────────────────────────────────────

def _height_to_normal(height: np.ndarray, strength: float = 2.0) -> Image.Image:
    gx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    gy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([
        (nx * inv_len * 0.5 + 0.5) * 255.0,
        (ny * inv_len * 0.5 + 0.5) * 255.0,
        (nz * inv_len * 0.5 + 0.5) * 255.0,
    ], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode='RGB')


def _tileable_blur(arr: np.ndarray, radius: float) -> np.ndarray:
    im = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode='L')
    pad = max(4, int(radius * 3))
    padded = np.pad(np.array(im), pad, mode='wrap')
    blurred = np.array(Image.fromarray(padded, mode='L').filter(ImageFilter.GaussianBlur(radius=radius)))
    return blurred[pad:-pad, pad:-pad].astype(np.float32) / 255.0


def _make_mr_map(roughness: np.ndarray, metallic: float = 0.0) -> Image.Image:
    h, w = roughness.shape
    return Image.fromarray(np.stack([
        np.zeros((h, w), dtype=np.uint8),
        np.clip(roughness * 255.0, 0, 255).astype(np.uint8),
        np.full((h, w), int(round(metallic * 255.0)), dtype=np.uint8),
    ], axis=-1), mode='RGB')


def build_smooth_leather_textures(size: int = 512, base_rgb=(208, 170, 134), rough_base=0.44, seed=71):
    """Smooth fine-grain lambskin/nappa leather PBR set."""
    rng = np.random.default_rng(seed)
    micro = rng.normal(0.5, 0.16, (size, size)).astype(np.float32)
    pebble = _tileable_blur(rng.random((size, size)).astype(np.float32), 1.6)
    sheen = _tileable_blur(rng.random((size, size)).astype(np.float32), 18.0)
    h = np.clip(0.35 * micro + 0.45 * pebble + 0.20 * sheen, 0.0, 1.0)
    tone = 0.90 + 0.10 * h + 0.04 * (sheen - 0.5)
    color = np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[:, :, None]
    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')
    nrm_im = _height_to_normal(h, strength=1.8)
    rough = np.clip(rough_base + (1.0 - h) * 0.12, 0.30, 0.72)
    mr_im = _make_mr_map(rough, metallic=0.02)
    return base_im, nrm_im, mr_im


def build_outsole_leather_textures(size: int = 256, base_rgb=(160, 122, 86)):
    """Matte buffed leather outsole PBR set."""
    rng = np.random.default_rng(82)
    grain = _tileable_blur(rng.random((size, size)).astype(np.float32), 1.2)
    streak = _tileable_blur(rng.random((size, size)).astype(np.float32), 12.0)
    h = np.clip(0.65 * grain + 0.35 * streak, 0.0, 1.0)
    tone = 0.88 + 0.14 * h
    color = np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[:, :, None]
    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')
    nrm_im = _height_to_normal(h, strength=2.4)
    rough = np.clip(0.70 + (1.0 - h) * 0.14, 0.65, 0.90)
    mr_im = _make_mr_map(rough, metallic=0.0)
    return base_im, nrm_im, mr_im


def _assign_triplanar_uvs(mesh: trimesh.Trimesh, scale: float = 10.0) -> np.ndarray:
    v = np.asarray(mesh.vertices, dtype=np.float64)
    n = np.abs(np.asarray(mesh.vertex_normals, dtype=np.float64))
    uv = np.zeros((len(v), 2), dtype=np.float64)
    nx_dom = (n[:, 0] >= n[:, 1]) & (n[:, 0] >= n[:, 2])
    ny_dom = (n[:, 1] > n[:, 0]) & (n[:, 1] >= n[:, 2])
    nz_dom = ~(nx_dom | ny_dom)
    uv[nx_dom, 0] = v[nx_dom, 2] * scale
    uv[nx_dom, 1] = v[nx_dom, 1] * scale
    uv[ny_dom, 0] = v[ny_dom, 0] * scale
    uv[ny_dom, 1] = v[ny_dom, 2] * scale
    uv[nz_dom, 0] = v[nz_dom, 0] * scale
    uv[nz_dom, 1] = v[nz_dom, 1] * scale
    return uv


def _apply_material(mesh: trimesh.Trimesh, name: str, base_im, nrm_im, mr_im, uv_scale=12.0, double_sided=True):
    uv = _assign_triplanar_uvs(mesh, scale=uv_scale)
    mat = PBRMaterial(
        name=name,
        baseColorTexture=base_im,
        normalTexture=nrm_im,
        metallicRoughnessTexture=mr_im,
        metallicFactor=0.0,
        roughnessFactor=1.0,
        doubleSided=double_sided,
    )
    mesh.visual = trimesh.visual.TextureVisuals(uv=uv, material=mat)
    return mesh


# ── Parametric Sandal Geometry Builders (100% From Scratch) ───────────────────

def _foot_centerline_y(t: np.ndarray) -> np.ndarray:
    """Ergonomic high-heel mule profile height y(t) from toe t=0 (x=-0.125) to heel t=1 (x=+0.115)."""
    # Slight upward toe spring at t=0, flat ball at t=0.22..0.34, sweeping arch rising to heel seat ~0.088
    ball_y = 0.0085
    heel_y = 0.088
    spring = 0.0065 * np.clip((0.18 - t) / 0.18, 0.0, 1.0) ** 2.0
    arch_t = np.clip((t - 0.30) / 0.56, 0.0, 1.0)
    # Smooth S-curve arch rise
    arch = (heel_y - ball_y) * (arch_t * arch_t * (3.0 - 2.0 * arch_t))
    # Subtle heel cup dip at rear seat
    cup = -0.0020 * np.exp(-((t - 0.89) / 0.08) ** 2)
    return ball_y + spring + arch + cup


def _foot_half_width(t: np.ndarray) -> np.ndarray:
    """Refined women's square-toe mule half-width along t in [0, 1]."""
    # Distinct square-chisel toe width at t=0 (~0.036 half-width = 7.2cm wide)
    # Widens slightly across ball (~0.044), narrows gracefully through waist/arch (~0.025), rounded heel (~0.027)
    w = np.interp(
        t,
        [0.00, 0.04, 0.14, 0.28, 0.44, 0.62, 0.78, 0.90, 0.97, 1.00],
        [0.034, 0.038, 0.042, 0.044, 0.037, 0.026, 0.025, 0.027, 0.021, 0.008],
    )
    return w


def _foot_z_offset(t: np.ndarray) -> np.ndarray:
    """Subtle natural right-foot asymmetry along Z (toe slightly angled, heel centered)."""
    return 0.0035 * np.sin(np.pi * t) - 0.002 * (1.0 - t)


def _loft_closed_ribbon(x_arr, y_top, y_bot, hw_arr, zc_arr, n_ring=28) -> trimesh.Trimesh:
    """Loft a smooth rounded-edge footbed/outsole slab along X with flat top/bottom & beveled edges."""
    nt = len(x_arr)
    angles = np.linspace(0.0, 2.0 * np.pi, n_ring, endpoint=False)
    ca = np.cos(angles)
    sa = np.sin(angles)
    # Superellipse cross-section for crisp square-ish flat top/bottom with soft rounded leather edges
    exp_z = 0.38
    exp_y = 0.42
    pz = np.sign(ca) * (np.abs(ca) ** exp_z)
    py = np.sign(sa) * (np.abs(sa) ** exp_y)

    verts = []
    for i in range(nt):
        x = x_arr[i]
        ym = 0.5 * (y_top[i] + y_bot[i])
        yh = 0.5 * (y_top[i] - y_bot[i])
        hw = hw_arr[i]
        zc = zc_arr[i]
        for j in range(n_ring):
            verts.append([x, ym + py[j] * yh, zc + pz[j] * hw])

    faces = []
    for i in range(nt - 1):
        a0 = i * n_ring
        b0 = (i + 1) * n_ring
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            faces.append([a0 + j, b0 + j, b0 + jn])
            faces.append([a0 + j, b0 + jn, a0 + jn])

    # Cap toe (square front) and heel (rounded back)
    toe_center = len(verts)
    verts.append([x_arr[0] - 0.0005, 0.5 * (y_top[0] + y_bot[0]), zc_arr[0]])
    for j in range(n_ring):
        jn = (j + 1) % n_ring
        faces.append([toe_center, jn, j])

    heel_center = len(verts)
    last0 = (nt - 1) * n_ring
    verts.append([x_arr[-1] + 0.0005, 0.5 * (y_top[-1] + y_bot[-1]), zc_arr[-1]])
    for j in range(n_ring):
        jn = (j + 1) % n_ring
        faces.append([heel_center, last0 + j, last0 + jn])

    return trimesh.Trimesh(vertices=np.array(verts), faces=np.array(faces), process=False)


def build_footbed_and_outsole():
    nt = 64
    t = np.linspace(0.0, 1.0, nt)
    x = -0.125 + t * 0.240  # total length 24 cm (-0.125 toe .. +0.115 heel)
    y_mid = _foot_centerline_y(t)
    hw = _foot_half_width(t)
    zc = _foot_z_offset(t)

    # Padded leather insole / footbed (slightly recessed perimeter stitch look via thickness taper)
    fb_thick = 0.0052 + 0.0018 * np.exp(-((t - 0.88) / 0.14) ** 2)
    footbed = _loft_closed_ribbon(x, y_mid + fb_thick, y_mid + 0.0005, hw * 0.99, zc, n_ring=32)

    # Sleek tan leather outsole hugging underneath footbed
    os_thick = 0.0046 + 0.0022 * np.exp(-((t - 0.24) / 0.18) ** 2)
    outsole = _loft_closed_ribbon(x, y_mid + 0.0012, y_mid - os_thick, hw * 1.02, zc, n_ring=32)
    return footbed, outsole


def build_curved_stiletto_heel():
    """Sculpted curved stiletto heel flowing seamlessly out of the heel seat down to y=0.004."""
    ns = 36
    nr = 32
    s = np.linspace(0.0, 1.0, ns)  # 0 = top seat under footbed, 1 = bottom shaft above heel tip
    # Top seat meets footbed at y = 0.088, bottom stops at y = 0.006 for rubber tip
    y = 0.088 * (1.0 - s) + 0.006 * s

    # Gentle classic stiletto forward curve at top, slim straight column at bottom
    xc = 0.073 + 0.012 * np.exp(-((s / 0.34) ** 2)) + 0.002 * s
    zc = _foot_z_offset(np.full_like(s, 0.88))

    # Flared seat tapers gracefully down to slender stiletto stem, tucked neatly under footbed
    rx = 0.0066 + 0.021 * ((1.0 - s) ** 2.9)
    rz = 0.0070 + 0.017 * ((1.0 - s) ** 2.6)

    angles = np.linspace(0.0, 2.0 * np.pi, nr, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)

    verts = []
    for i in range(ns):
        for j in range(nr):
            verts.append([xc[i] + ca[j] * rx[i], y[i], zc[i] + sa[j] * rz[i]])

    faces = []
    for i in range(ns - 1):
        a0 = i * nr
        b0 = (i + 1) * nr
        for j in range(nr):
            jn = (j + 1) % nr
            faces.append([a0 + j, b0 + j, b0 + jn])
            faces.append([a0 + j, b0 + jn, a0 + jn])

    # Cap top & bottom
    tc = len(verts)
    verts.append([xc[0], y[0], zc[0]])
    for j in range(nr):
        faces.append([tc, (j + 1) % nr, j])
    bc = len(verts)
    last0 = (ns - 1) * nr
    verts.append([xc[-1], y[-1], zc[-1]])
    for j in range(nr):
        faces.append([bc, last0 + j, last0 + (j + 1) % nr])

    heel_mesh = trimesh.Trimesh(vertices=np.array(verts), faces=np.array(faces), process=False)

    # Rubber heel tip (top piece) resting flat on floor y=0.0
    tip_r_top_x, tip_r_top_z = rx[-1] * 1.03, rz[-1] * 1.03
    tip_verts = []
    for yi, sc in ((0.0065, 1.0), (0.0, 0.96)):
        for j in range(nr):
            tip_verts.append([xc[-1] + ca[j] * tip_r_top_x * sc, yi, zc[-1] + sa[j] * tip_r_top_z * sc])
    tip_faces = []
    for j in range(nr):
        jn = (j + 1) % nr
        tip_faces.append([j, nr + j, nr + jn])
        tip_faces.append([j, nr + jn, jn])
    ttc = len(tip_verts)
    tip_verts.append([xc[-1], 0.0065, zc[-1]])
    for j in range(nr):
        tip_faces.append([ttc, (j + 1) % nr, j])
    tbc = len(tip_verts)
    tip_verts.append([xc[-1], 0.0, zc[-1]])
    for j in range(nr):
        tip_faces.append([tbc, nr + j, nr + (j + 1) % nr])
    tip_mesh = trimesh.Trimesh(vertices=np.array(tip_verts), faces=np.array(tip_faces), process=False)

    return heel_mesh, tip_mesh


def build_contoured_mule_strap():
    """Wide open-toe contoured leather arch strap (ZERO flowers attached)."""
    nu = 28  # front-to-back along foot axis X
    nv = 44  # side-to-side arch across foot width Z
    u_vals = np.linspace(0.0, 1.0, nu)
    v_vals = np.linspace(-1.0, 1.0, nv)

    # Strap spans sleek forefoot band (t = 0.19 .. 0.49) matching reference mule
    t_front = 0.19
    t_back = 0.49

    outer_pts = np.zeros((nu, nv, 3), dtype=np.float64)
    inner_pts = np.zeros((nu, nv, 3), dtype=np.float64)

    for i, u in enumerate(u_vals):
        # Slightly curved scalloped front edge and sweeping back collar edge
        t_base = t_front + u * (t_back - t_front)
        for j, v in enumerate(v_vals):
            # Subtle graceful forward scoop toward center instep
            t_local = t_base - 0.030 * math.sin(math.pi * u) * (1.0 - v * v) * 0.5
            # Widen strap gently toward sides where it wraps into the footbed
            t_local = np.clip(t_local, 0.12, 0.65)
            x = -0.125 + t_local * 0.240
            hw = float(_foot_half_width(np.array([t_local]))[0]) * 1.01
            y_bed = float(_foot_centerline_y(np.array([t_local]))[0])
            zc = float(_foot_z_offset(np.array([t_local]))[0])

            # Sleek arch height matching delicate open-instep mule silhouette
            arch_h = 0.033 + 0.010 * u
            # Smooth dome arch anchored directly into the sides of the sole welt
            theta = v * (math.pi * 0.5)
            z = zc + math.sin(theta) * hw
            y_in = y_bed + 0.002 + (math.cos(theta) ** 0.72) * arch_h
            # Slight downward tuck at edges so strap seats cleanly inside sole welt
            if abs(v) > 0.88:
                tuck = (abs(v) - 0.88) / 0.12
                y_in -= tuck * 0.006

            thick = 0.0028 + 0.0008 * math.sin(math.pi * u)
            # Normal approximation pointing radially out of arch
            nz = math.sin(theta) * 0.90
            ny = math.cos(theta)
            n_len = math.hypot(ny, nz)
            ny /= n_len
            nz /= n_len

            inner_pts[i, j] = [x, y_in, z]
            outer_pts[i, j] = [x, y_in + ny * thick, z + nz * thick]

    # Build outer shell (Mule_Strap_Outer) and inner lining (Mule_Strap_Lining) with closed folded rims
    def make_shell(pts_top, pts_bot, flip=False):
        n_grid = nu * nv
        verts = np.vstack([pts_top.reshape(-1, 3), pts_bot.reshape(-1, 3)])
        faces = []
        for i in range(nu - 1):
            for j in range(nv - 1):
                a = i * nv + j
                b = (i + 1) * nv + j
                c = (i + 1) * nv + (j + 1)
                d = i * nv + (j + 1)
                if not flip:
                    faces.append([a, d, c])
                    faces.append([a, c, b])
                    faces.append([n_grid + a, n_grid + b, n_grid + c])
                    faces.append([n_grid + a, n_grid + c, n_grid + d])
                else:
                    faces.append([a, b, c])
                    faces.append([a, c, d])
                    faces.append([n_grid + a, n_grid + d, n_grid + c])
                    faces.append([n_grid + a, n_grid + c, n_grid + b])
        # Stitch front (i=0) and back (i=nu-1) folded rims
        for j in range(nv - 1):
            # front
            a, b = j, j + 1
            faces.append([a, b, n_grid + b])
            faces.append([a, n_grid + b, n_grid + a])
            # back
            a, b = (nu - 1) * nv + j, (nu - 1) * nv + j + 1
            faces.append([a, n_grid + b, b])
            faces.append([a, n_grid + a, n_grid + b])
        # Stitch left/right welt edges
        for i in range(nu - 1):
            a, b = i * nv, (i + 1) * nv
            faces.append([a, n_grid + b, b])
            faces.append([a, n_grid + a, n_grid + b])
            a, b = i * nv + (nv - 1), (i + 1) * nv + (nv - 1)
            faces.append([a, b, n_grid + b])
            faces.append([a, n_grid + b, n_grid + a])
        return trimesh.Trimesh(vertices=verts, faces=np.array(faces, dtype=np.int64), process=False)

    mid_pts = 0.5 * (outer_pts + inner_pts)
    strap_outer = make_shell(outer_pts, mid_pts, flip=False)
    strap_lining = make_shell(mid_pts, inner_pts, flip=False)
    return strap_outer, strap_lining


def render_clean_silhouette_preview(scene: trimesh.Scene, out_path: Path, azim_deg: float, elev_deg: float, size=(512, 384)):
    """Render a crisp anti-aliased flat-shaded studio preview PNG using painter's algorithm."""
    w, h = size[0] * 2, size[1] * 2
    img = Image.new('RGBA', (w, h), (240, 238, 233, 255))
    draw = ImageDraw.Draw(img)

    az = math.radians(azim_deg)
    el = math.radians(elev_deg)
    # Orbit camera basis
    forward = np.array([math.cos(el) * math.sin(az), math.sin(el), math.cos(el) * math.cos(az)])
    up_w = np.array([0.0, 1.0, 0.0])
    right = np.cross(up_w, forward)
    right /= np.linalg.norm(right)
    up = np.cross(forward, right)

    bounds = scene.bounds
    center = 0.5 * (bounds[0] + bounds[1])
    span = np.max(bounds[1] - bounds[0])
    scale = (min(w, h) * 0.78) / max(span, 1e-5)

    light_dir = np.array([0.45, 0.80, 0.55])
    light_dir /= np.linalg.norm(light_dir)

    palette = {
        'Mule_Footbed': (210, 174, 138),
        'Mule_Outsole': (158, 122, 86),
        'Mule_Heel': (206, 168, 132),
        'Mule_Heel_Tip': (138, 108, 82),
        'Mule_Strap_Outer': (216, 182, 148),
        'Mule_Strap_Lining': (196, 160, 124),
    }

    tris = []
    for name, geom in scene.geometry.items():
        base_col = np.array(palette.get(name, (200, 170, 140)), dtype=np.float32)
        v = np.asarray(geom.vertices, dtype=np.float64) - center
        f = np.asarray(geom.faces, dtype=np.int64)
        # Subsample only if enormous (our sandal is very compact)
        p0, p1, p2 = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        tri_n = np.cross(p1 - p0, p2 - p0)
        n_norm = np.linalg.norm(tri_n, axis=1, keepdims=True)
        tri_n = tri_n / np.maximum(n_norm, 1e-9)
        centers = (p0 + p1 + p2) / 3.0
        depths = centers @ forward
        ndotl = np.abs(tri_n @ light_dir)
        shade = 0.52 + 0.48 * ndotl

        sx = lambda P: (P @ right) * scale + w * 0.5
        sy = lambda P: -(P @ up) * scale + h * 0.52

        x0, y0 = sx(p0), sy(p0)
        x1, y1 = sx(p1), sy(p1)
        x2, y2 = sx(p2), sy(p2)
        for k in range(len(f)):
            col = tuple(int(np.clip(c * shade[k], 0, 255)) for c in base_col) + (255,)
            tris.append((float(depths[k]), [(float(x0[k]), float(y0[k])), (float(x1[k]), float(y1[k])), (float(x2[k]), float(y2[k]))], col))

    tris.sort(key=lambda t: t[0])
    for _, pts, col in tris:
        draw.polygon(pts, fill=col)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.resize(size, Image.Resampling.LANCZOS).save(str(out_path), 'PNG')
    print(f'  Saved preview: {out_path}')


def main():
    print('Generating PBR leather textures for Nude Square-Toe Mule Sandal (100% from scratch)...')
    footbed_b, footbed_n, footbed_mr = build_smooth_leather_textures(512, (206, 168, 130), rough_base=0.46, seed=71)
    strap_b, strap_n, strap_mr = build_smooth_leather_textures(512, (214, 178, 142), rough_base=0.44, seed=72)
    lining_b, lining_n, lining_mr = build_smooth_leather_textures(256, (194, 156, 118), rough_base=0.58, seed=73)
    heel_b, heel_n, heel_mr = build_smooth_leather_textures(512, (204, 166, 128), rough_base=0.42, seed=74)
    outsole_b, outsole_n, outsole_mr = build_outsole_leather_textures(256, (158, 120, 84))
    tip_b, tip_n, tip_mr = build_outsole_leather_textures(128, (132, 104, 78))

    footbed, outsole = build_footbed_and_outsole()
    heel, heel_tip = build_curved_stiletto_heel()
    strap_outer, strap_lining = build_contoured_mule_strap()

    _apply_material(footbed, 'Mule_Footbed', footbed_b, footbed_n, footbed_mr, uv_scale=12.0)
    _apply_material(outsole, 'Mule_Outsole', outsole_b, outsole_n, outsole_mr, uv_scale=14.0)
    _apply_material(heel, 'Mule_Heel', heel_b, heel_n, heel_mr, uv_scale=14.0)
    _apply_material(heel_tip, 'Mule_Heel_Tip', tip_b, tip_n, tip_mr, uv_scale=18.0)
    _apply_material(strap_outer, 'Mule_Strap_Outer', strap_b, strap_n, strap_mr, uv_scale=12.0)
    _apply_material(strap_lining, 'Mule_Strap_Lining', lining_b, lining_n, lining_mr, uv_scale=14.0)

    scene = trimesh.Scene()
    for name, mesh in (
        ('Mule_Footbed', footbed),
        ('Mule_Outsole', outsole),
        ('Mule_Heel', heel),
        ('Mule_Heel_Tip', heel_tip),
        ('Mule_Strap_Outer', strap_outer),
        ('Mule_Strap_Lining', strap_lining),
    ):
        scene.add_geometry(mesh, node_name=name, geom_name=name)
        print(f'  {name}: verts={len(mesh.vertices):,}, faces={len(mesh.faces):,}')

    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    scene.export(str(GLB_OUT))
    print(f'Exported base sandal GLB: {GLB_OUT} ({GLB_OUT.stat().st_size:,} bytes)')
    print(f'  bounds: min={np.round(scene.bounds[0], 4).tolist()} max={np.round(scene.bounds[1], 4).tolist()}')

    render_clean_silhouette_preview(scene, PREVIEW_3Q, azim_deg=-38, elev_deg=22)
    render_clean_silhouette_preview(scene, PREVIEW_SIDE, azim_deg=0, elev_deg=8)


if __name__ == '__main__':
    main()
