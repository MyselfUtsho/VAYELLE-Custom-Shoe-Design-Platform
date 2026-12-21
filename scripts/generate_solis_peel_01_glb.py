"""Rebuild VAYELLE Solis Peel-01 dual-layer 3D GLB with reference-accurate 75% peel geometry,
solidified canvas thickness, multi-scale 3D frayed cotton fibers, and embedded PBR textures.

Reference: app/static/images/peel_reveal/peel-stage-75.jpg
Base geometry source: app/static/models/sneaker/ctar0403_shoe.glb (kept completely untouched).
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import trimesh
from trimesh.visual.material import PBRMaterial

ROOT = Path(__file__).resolve().parent.parent
DECODED_JSON = ROOT / 'scratch' / 'ctar0403_decoded.json'
GLB_OUT = ROOT / 'app' / 'static' / 'models' / 'sneaker' / 'solis_peel_01.glb'


# ── Procedural PBR Texture Generators ─────────────────────────────────────────

def _height_to_normal(height: np.ndarray, strength: float = 2.0) -> Image.Image:
    """Convert a [0..1] tileable heightfield into a tangent-space normal map PNG."""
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


def _make_mr_map(roughness: np.ndarray, metallic: float = 0.0) -> Image.Image:
    """Pack glTF MetallicRoughness texture (G=roughness, B=metallic)."""
    h, w = roughness.shape
    r = np.zeros((h, w), dtype=np.uint8)
    g = np.clip(roughness * 255.0, 0, 255).astype(np.uint8)
    b = np.full((h, w), int(round(metallic * 255.0)), dtype=np.uint8)
    return Image.fromarray(np.stack([r, g, b], axis=-1), mode='RGB')


def _tileable_blur(arr: np.ndarray, radius: float) -> np.ndarray:
    im = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode='L')
    # Wrap-pad by 16 px so Gaussian blur stays tileable
    pad = max(4, int(radius * 3))
    padded = np.pad(np.array(im), pad, mode='wrap')
    blurred = np.array(Image.fromarray(padded, mode='L').filter(ImageFilter.GaussianBlur(radius=radius)))
    return blurred[pad:-pad, pad:-pad].astype(np.float32) / 255.0


def build_suede_textures(size: int = 1024, base_rgb=(188, 86, 40)):
    """Rich burnt-orange napped suede: directional fine nap + organic tonal brush variation."""
    rng = np.random.default_rng(101)
    fine = rng.normal(0.5, 0.22, (size, size)).astype(np.float32)
    fine = np.clip(fine, 0.0, 1.0)
    # Soft multi-scale brushed nap mottling
    med = _tileable_blur(rng.random((size, size)).astype(np.float32), 6.0)
    broad = _tileable_blur(rng.random((size, size)).astype(np.float32), 24.0)
    nap = np.clip(0.45 * fine + 0.35 * med + 0.20 * broad, 0.0, 1.0)

    # Rich burnt-orange tonal modulation tuned for Three.js ACESFilmic studio lighting
    dark = np.array([base_rgb[0] * 0.60, base_rgb[1] * 0.54, base_rgb[2] * 0.50], dtype=np.float32)
    light = np.array([min(255, base_rgb[0] * 1.15), min(255, base_rgb[1] * 1.16), min(255, base_rgb[2] * 1.18)], dtype=np.float32)
    color = dark[None, None, :] * (1.0 - nap[:, :, None]) + light[None, None, :] * nap[:, :, None]
    # Add subtle suede micro-pores for velvety light absorption
    pores = (fine < 0.22).astype(np.float32) * 0.22
    color = color * (1.0 - pores[:, :, None])

    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')
    height = 0.62 * fine + 0.38 * med
    normal_im = _height_to_normal(height, strength=5.8)
    rough = np.clip(0.92 + (1.0 - nap) * 0.07, 0.90, 0.99)
    mr_im = _make_mr_map(rough, metallic=0.0)
    return base_im, normal_im, mr_im


def build_canvas_textures(size: int = 1024, base_rgb=(234, 229, 219)):
    """Raw woven Cloud Dancer cotton canvas: crisp warp/weft yarn weave + subtle unbleached flecks."""
    rng = np.random.default_rng(202)
    yy, xx = np.meshgrid(np.arange(size), np.arange(size), indexing='ij')
    pitch = 8.0  # 128 yarns per tile
    wx = np.sin(xx * (2.0 * np.pi / pitch))
    wy = np.sin(yy * (2.0 * np.pi / pitch))
    # Basketweave alternating over/under modulation
    checker = (((xx // int(pitch)) + (yy // int(pitch))) % 2).astype(np.float32)
    warp = 0.5 + 0.5 * wx
    weft = 0.5 + 0.5 * wy
    weave = warp * checker + weft * (1.0 - checker)

    # Organic yarn slubbing & unbleached cotton flecks
    grain = _tileable_blur(rng.random((size, size)).astype(np.float32), 2.5)
    broad = _tileable_blur(rng.random((size, size)).astype(np.float32), 20.0)
    flecks = (rng.random((size, size)) > 0.994).astype(np.float32)
    flecks = _tileable_blur(flecks, 0.8)

    tone = 0.76 + 0.24 * weave + 0.07 * (grain - 0.5) + 0.04 * (broad - 0.5) - 0.22 * flecks
    color = np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[:, :, None]
    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')

    height = np.clip(0.72 * weave + 0.20 * grain + 0.08 * rng.random((size, size)).astype(np.float32), 0.0, 1.0)
    normal_im = _height_to_normal(height, strength=6.5)
    rough = np.clip(0.86 + (1.0 - weave) * 0.10, 0.84, 0.97)
    mr_im = _make_mr_map(rough, metallic=0.0)
    return base_im, normal_im, mr_im


def build_rubber_sole_textures(size: int = 512, base_rgb=(232, 228, 218)):
    """Matte vulcanized warm cream rubber with fine micro-pebble grain."""
    rng = np.random.default_rng(303)
    pebble = rng.random((size, size)).astype(np.float32)
    pebble_s = _tileable_blur(pebble, 0.9)
    broad = _tileable_blur(rng.random((size, size)).astype(np.float32), 14.0)
    tone = 0.94 + 0.05 * (pebble_s - 0.5) + 0.04 * (broad - 0.5)
    color = np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[:, :, None]
    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')
    normal_im = _height_to_normal(pebble_s, strength=2.2)
    rough = np.clip(0.75 + 0.10 * (1.0 - pebble_s), 0.72, 0.88)
    mr_im = _make_mr_map(rough, metallic=0.0)
    return base_im, normal_im, mr_im


def build_lace_textures(size: int = 512, base_rgb=(241, 237, 228)):
    """Diagonal twill braided cotton lace texture."""
    rng = np.random.default_rng(404)
    yy, xx = np.meshgrid(np.arange(size), np.arange(size), indexing='ij')
    twill = 0.5 + 0.5 * np.sin((xx + yy) * (2.0 * np.pi / 10.0))
    cross = 0.5 + 0.5 * np.sin((xx - yy) * (2.0 * np.pi / 10.0))
    braid = 0.65 * twill + 0.35 * cross
    noise = rng.random((size, size)).astype(np.float32) * 0.06
    tone = 0.88 + 0.12 * braid + noise
    color = np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[:, :, None]
    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')
    normal_im = _height_to_normal(braid, strength=3.0)
    rough = np.clip(0.84 + 0.10 * (1.0 - braid), 0.80, 0.95)
    mr_im = _make_mr_map(rough, metallic=0.0)
    return base_im, normal_im, mr_im


def build_fiber_textures(size: int = 256, base_rgb=(242, 238, 229)):
    """Soft matte frayed cotton thread fiber texture."""
    rng = np.random.default_rng(505)
    yy, xx = np.meshgrid(np.arange(size), np.arange(size), indexing='ij')
    stripes = 0.5 + 0.5 * np.sin(xx * (2.0 * np.pi / 6.0) + rng.random((size, size)) * 0.3)
    tone = 0.90 + 0.10 * stripes
    color = np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[:, :, None]
    base_im = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8), mode='RGB')
    normal_im = _height_to_normal(stripes.astype(np.float32), strength=1.8)
    mr_im = _make_mr_map(np.full((size, size), 0.95, dtype=np.float32), metallic=0.0)
    return base_im, normal_im, mr_im


# ── Triplanar UV & Geometry Helpers ───────────────────────────────────────────

def _assign_triplanar_uvs(mesh: trimesh.Trimesh, scale: float = 16.0) -> np.ndarray:
    """Compute uniform-density box/triplanar UVs from vertex positions & normals."""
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


def _make_mesh(prim: dict) -> trimesh.Trimesh:
    pos = np.array(prim['position'], dtype=np.float64).reshape(-1, 3)
    idx = np.array(prim['indices'], dtype=np.int64).reshape(-1, 3)
    mesh = trimesh.Trimesh(vertices=pos, faces=idx, process=False)
    if prim.get('normal'):
        nrm = np.array(prim['normal'], dtype=np.float64).reshape(-1, 3)
        if len(nrm) == len(pos):
            mesh.vertex_normals = nrm
    return mesh


def _organic_jag(x: np.ndarray, y: np.ndarray, z: np.ndarray) -> np.ndarray:
    return (
        0.011 * np.sin(x * 74.0 + y * 48.0 + z * 31.0)
        + 0.006 * np.sin(x * 165.0 - y * 112.0 + z * 88.0)
        + 0.003 * np.cos(x * 290.0 + y * 195.0 - z * 140.0)
    )


def _solidify_and_fray(prim: dict, keep_fn, thickness: float = 0.0017, seed: int = 471):
    """Carve peel region from an outer panel, curl torn edges outward, solidify thickness, and spawn 3D cotton fibers."""
    pos = np.array(prim['position'], dtype=np.float64).reshape(-1, 3)
    faces = np.array(prim['indices'], dtype=np.int64).reshape(-1, 3)
    nrm = np.array(prim['normal'], dtype=np.float64).reshape(-1, 3) if prim.get('normal') else None
    if nrm is None or len(nrm) != len(pos):
        tmp = trimesh.Trimesh(vertices=pos, faces=faces, process=False)
        nrm = np.asarray(tmp.vertex_normals, dtype=np.float64)
    n_len = np.linalg.norm(nrm, axis=1, keepdims=True)
    nrm = nrm / np.maximum(n_len, 1e-8)

    # Signed keep score: >= 0 keeps canvas, < 0 peels away to reveal burnt-orange suede
    score = keep_fn(pos[:, 0], pos[:, 1], pos[:, 2])
    tri_score = score[faces].mean(axis=1)
    kept_faces = faces[tri_score >= 0.0]
    if len(kept_faces) == 0:
        return None, None

    # Organic outward curl near the torn boundary so peeled canvas visibly lifts in 3D
    dist_to_cut = np.maximum(0.0, score)
    curl_t = np.clip(1.0 - (dist_to_cut / 0.022), 0.0, 1.0)
    wave = 0.72 + 0.28 * np.sin(pos[:, 0] * 120.0 + pos[:, 2] * 95.0)
    lift = (curl_t ** 1.65) * 0.0085 * wave + 0.0010
    outer_pos = pos + nrm * lift[:, None]
    inner_pos = outer_pos - nrm * thickness

    # Compact vertex indexing
    used_verts, inverse = np.unique(kept_faces.reshape(-1), return_inverse=True)
    f_out = inverse.reshape(-1, 3)
    v_out = outer_pos[used_verts]
    v_in = inner_pos[used_verts]
    n_out = nrm[used_verts]
    nv = len(used_verts)

    # Find boundary edges of the carved canvas (edges appearing in exactly 1 kept triangle)
    edge_counts: dict[tuple[int, int], tuple[int, int, int]] = {}
    for fi in range(len(f_out)):
        tri = f_out[fi]
        for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
            key = (int(a), int(b)) if a < b else (int(b), int(a))
            if key in edge_counts:
                c, oa, ob = edge_counts[key]
                edge_counts[key] = (c + 1, oa, ob)
            else:
                edge_counts[key] = (1, int(a), int(b))

    boundary_edges = [(oa, ob) for (c, oa, ob) in edge_counts.values() if c == 1]

    # Build solidified mesh: outer + flipped inner + stitched edge-wall quads
    verts_list = [v_out, v_in]
    faces_list = [f_out, f_out[:, [0, 2, 1]] + nv]
    for a, b in boundary_edges:
        faces_list.append(np.array([
            [a, b + nv, b],
            [a, a + nv, b + nv],
        ], dtype=np.int64))

    solid_mesh = trimesh.Trimesh(
        vertices=np.vstack(verts_list),
        faces=np.vstack(faces_list),
        process=False,
    )

    # Multi-scale 3D frayed cotton fibers along boundary edges that actually face the peel cut
    rng = np.random.default_rng(seed)
    local_scores = score[used_verts]
    cut_edges = [(a, b) for (a, b) in boundary_edges if (local_scores[a] < 0.016 or local_scores[b] < 0.016)]

    fiber_verts = []
    fiber_faces = []
    if cut_edges:
        step = max(1, len(cut_edges) // 260)
        for a, b in cut_edges[::step]:
            p_a = v_out[a]
            p_b = v_out[b]
            mid = 0.5 * (p_a + p_b)
            edge_dir = p_b - p_a
            el = np.linalg.norm(edge_dir)
            if el < 1e-5:
                continue
            edge_dir = edge_dir / el
            n_dir = 0.5 * (n_out[a] + n_out[b])
            nl = np.linalg.norm(n_dir)
            n_dir = n_dir / nl if nl > 1e-5 else np.array([0.0, 1.0, 0.0])
            out_dir = np.cross(edge_dir, n_dir)
            ol = np.linalg.norm(out_dir)
            if ol < 1e-5:
                continue
            out_dir = out_dir / ol

            # Short frayed canvas tuft (3–7 mm)
            t_len = rng.uniform(0.0035, 0.0085)
            t_w = rng.uniform(0.0009, 0.0018)
            tip = mid + (out_dir + edge_dir * rng.uniform(-0.35, 0.35)) * t_len + n_dir * rng.uniform(0.0005, 0.0028)
            i0 = len(fiber_verts)
            fiber_verts.extend([mid - edge_dir * t_w, mid + edge_dir * t_w, tip])
            fiber_faces.append([i0, i0 + 1, i0 + 2])

            # Occasional longer wispy curved 2-segment cotton thread (10–21 mm)
            if rng.random() < 0.38:
                s1 = rng.uniform(0.005, 0.011)
                s2 = rng.uniform(0.005, 0.010)
                hw1 = rng.uniform(0.00045, 0.00085)
                hw2 = hw1 * 0.45
                sway1 = edge_dir * rng.uniform(-0.45, 0.45)
                sway2 = edge_dir * rng.uniform(-0.65, 0.65)
                p1 = mid + (out_dir + sway1) * s1 + n_dir * rng.uniform(0.0012, 0.0035)
                p2 = p1 + (out_dir + sway2) * s2 + n_dir * rng.uniform(-0.0005, 0.0022)
                j0 = len(fiber_verts)
                fiber_verts.extend([
                    mid - edge_dir * hw1, mid + edge_dir * hw1,
                    p1 - edge_dir * hw2, p1 + edge_dir * hw2,
                    p2,
                ])
                fiber_faces.extend([
                    [j0, j0 + 1, j0 + 3],
                    [j0, j0 + 3, j0 + 2],
                    [j0 + 2, j0 + 3, j0 + 4],
                ])

    fiber_mesh = None
    if fiber_faces:
        fiber_mesh = trimesh.Trimesh(
            vertices=np.array(fiber_verts, dtype=np.float64),
            faces=np.array(fiber_faces, dtype=np.int64),
            process=False,
        )
    return solid_mesh, fiber_mesh


def _concat(meshes):
    valid = [m for m in meshes if m is not None and len(m.faces) > 0]
    if not valid:
        return None
    if len(valid) == 1:
        return valid[0]
    return trimesh.util.concatenate(valid)


def _apply_pbr_textures(mesh: trimesh.Trimesh, name: str, base_im, normal_im, mr_im, uv_scale: float, metallic=0.0, roughness=1.0, double_sided=False):
    uv = _assign_triplanar_uvs(mesh, scale=uv_scale)
    mat = PBRMaterial(
        name=name,
        baseColorTexture=base_im,
        normalTexture=normal_im,
        metallicRoughnessTexture=mr_im,
        metallicFactor=metallic,
        roughnessFactor=roughness,
        doubleSided=double_sided,
    )
    mesh.visual = trimesh.visual.TextureVisuals(uv=uv, material=mat)
    return mesh


def main():
    if not DECODED_JSON.is_file():
        raise FileNotFoundError(f'Missing decoded JSON: {DECODED_JSON}')

    with open(DECODED_JSON, 'r', encoding='utf-8') as fh:
        data = json.load(fh)
    by_name = {p['meshName']: p for p in data['primitives']}

    print('Generating procedural PBR texture maps...')
    suede_base, suede_nrm, suede_mr = build_suede_textures(512, (154, 62, 26))
    canvas_base, canvas_nrm, canvas_mr = build_canvas_textures(512, (212, 203, 186))
    sole_base, sole_nrm, sole_mr = build_rubber_sole_textures(256, (216, 210, 196))
    lace_base, lace_nrm, lace_mr = build_lace_textures(256, (226, 220, 208))
    fiber_base, fiber_nrm, fiber_mr = build_fiber_textures(128, (228, 221, 208))
    tag_base, tag_nrm, tag_mr = build_suede_textures(128, (150, 58, 24))

    # 1. Inner Burnt-Orange Napped Suede (full exposed upper)
    inner_suede = _concat([_make_mesh(by_name[n]) for n in ('Side_Panel_Outer', 'Side_Panel_Inner', 'Toe_Cap', 'Upper_Body', 'Heel_Counter')])
    _apply_pbr_textures(inner_suede, 'Solis_Inner_Suede', suede_base, suede_nrm, suede_mr, uv_scale=11.0, double_sided=True)

    # 2. Reference-accurate 75% peeled cream woven canvas outer layer (peel-stage-75.jpg)
    #    Keep canvas ONLY along eyestay, ankle collar rim, rear heel counter/tab, and thin lower-rear welt strip.
    def keep_outer_side(x, y, z):
        jag = _organic_jag(x, y, z)
        # Keep tattered strip along rear-lower midsole welt
        lower_strip = (0.044 + jag * 0.9 - y) + np.minimum(0.0, (x - 0.005) * 0.8)
        # Keep jagged collar rim near top-rear
        collar_strip = (y - (0.106 + jag * 0.8)) + np.minimum(0.0, (x - 0.045) * 0.9)
        # Keep small rear heel connection patch
        rear_patch = (x - (0.118 + jag * 0.8))
        return np.maximum(np.maximum(lower_strip, collar_strip), rear_patch)

    def keep_inner_side(x, y, z):
        jag = _organic_jag(x, y, z)
        lower_strip = (0.045 + jag * 0.9 - y) + np.minimum(0.0, (x - 0.012) * 0.8)
        collar_strip = (y - (0.112 + jag * 0.8)) + np.minimum(0.0, (x - 0.055) * 0.9)
        rear_patch = (x - (0.132 + jag * 0.8))
        return np.maximum(np.maximum(lower_strip, collar_strip), rear_patch)

    def keep_toe_cap(x, y, z):
        # Fully peel the toe box & vamp to reveal rich burnt-orange suede (matches peel-stage-75.jpg!)
        jag = _organic_jag(x, y, z)
        return (x - (-0.088 + jag * 0.6)) + np.minimum(0.0, (y - 0.064) * 1.4)

    def keep_upper_body(x, y, z):
        # Keep cream woven canvas wrapping the lace eyestay & upper collar, jagged tear below
        jag = _organic_jag(x, y, z)
        return (y - (0.102 + jag * 0.85))

    def keep_heel_counter(x, y, z):
        # Keep rear heel tab & upper-rear heel counter wrapped in cream canvas; diagonal tear exposes lower-side suede
        jag = _organic_jag(x, y, z)
        upper_heel = y - (0.104 + jag * 0.9)
        back_tab = x - (0.172 + jag * 0.9)
        return np.maximum(upper_heel, back_tab)

    peel_specs = [
        ('PEEL_OFF_Side_Panel_Outer_Mesh', keep_outer_side, 101),
        ('PEEL_OFF_Side_Panel_Inner_Mesh', keep_inner_side, 102),
        ('PEEL_OFF_Toe_Cap_Mesh', keep_toe_cap, 103),
        ('PEEL_OFF_Upper_Body_Mesh', keep_upper_body, 104),
        ('PEEL_OFF_Heel_Counter_Mesh', keep_heel_counter, 105),
    ]

    canvas_parts = []
    fiber_parts = []
    for pname, fn, seed in peel_specs:
        c_mesh, f_mesh = _solidify_and_fray(by_name[pname], fn, thickness=0.0017, seed=seed)
        if c_mesh is not None:
            canvas_parts.append(c_mesh)
        if f_mesh is not None:
            fiber_parts.append(f_mesh)

    outer_canvas = _concat(canvas_parts)
    _apply_pbr_textures(outer_canvas, 'Solis_Outer_Canvas', canvas_base, canvas_nrm, canvas_mr, uv_scale=12.0, double_sided=True)

    peel_fibers = _concat(fiber_parts)
    _apply_pbr_textures(peel_fibers, 'Solis_Peel_Fibers', fiber_base, fiber_nrm, fiber_mr, uv_scale=26.0, double_sided=True)

    # 3. Remaining sneaker components with matching embedded PBR textures
    sole = _concat([_make_mesh(by_name['Midsole']), _make_mesh(by_name['Outsole'])])
    _apply_pbr_textures(sole, 'Solis_Sole', sole_base, sole_nrm, sole_mr, uv_scale=12.0)

    laces = _make_mesh(by_name['Laces'])
    _apply_pbr_textures(laces, 'Solis_Laces', lace_base, lace_nrm, lace_mr, uv_scale=28.0)

    tongue = _make_mesh(by_name['Tongue'])
    _apply_pbr_textures(tongue, 'Solis_Tongue', canvas_base, canvas_nrm, canvas_mr, uv_scale=20.0)

    lining = _make_mesh(by_name['Inner_Lining'])
    _apply_pbr_textures(lining, 'Solis_Lining', lace_base, lace_nrm, lace_mr, uv_scale=24.0, double_sided=True)

    insole = _make_mesh(by_name['Insole'])
    _apply_pbr_textures(insole, 'Solis_Insole', sole_base, sole_nrm, sole_mr, uv_scale=14.0)

    tag = _make_mesh(by_name['Tongue_Tag'])
    _apply_pbr_textures(tag, 'Solis_Tag', tag_base, tag_nrm, tag_mr, uv_scale=24.0)

    eyelets = _make_mesh(by_name['Eyelets_Hardware'])
    eyelets.visual = trimesh.visual.TextureVisuals(
        material=PBRMaterial(
            name='Solis_Eyelets',
            baseColorFactor=[0.72, 0.69, 0.64, 1.0],
            metallicFactor=0.65,
            roughnessFactor=0.32,
        )
    )

    scene = trimesh.Scene()
    parts = [
        ('Solis_Inner_Suede', inner_suede),
        ('Solis_Outer_Canvas', outer_canvas),
        ('Solis_Peel_Fibers', peel_fibers),
        ('Solis_Sole', sole),
        ('Solis_Laces', laces),
        ('Solis_Tongue', tongue),
        ('Solis_Lining', lining),
        ('Solis_Insole', insole),
        ('Solis_Tag', tag),
        ('Solis_Eyelets', eyelets),
    ]
    for name, mesh in parts:
        if mesh is not None:
            scene.add_geometry(mesh, node_name=name, geom_name=name)
            print(f'  {name}: verts={len(mesh.vertices):,}, faces={len(mesh.faces):,}')

    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    scene.export(str(GLB_OUT))
    print(f'Exported GLB: {GLB_OUT} ({GLB_OUT.stat().st_size:,} bytes)')
    print(f'  bounds: min={np.round(scene.bounds[0], 4).tolist()} max={np.round(scene.bounds[1], 4).tolist()}')


if __name__ == '__main__':
    main()
