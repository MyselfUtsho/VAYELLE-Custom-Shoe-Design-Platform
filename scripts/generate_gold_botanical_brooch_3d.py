"""Generate the Luxury Gold Botanical Floral Brooch 3D GLB asset and PNG preview."""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import trimesh
from trimesh.visual.material import PBRMaterial

PROJECT_ROOT = Path(__file__).resolve().parent.parent
GLB_OUT = PROJECT_ROOT / 'app' / 'static' / 'models' / 'decorations' / 'gold_botanical_floral_brooch_3d.glb'
PNG_OUT = PROJECT_ROOT / 'app' / 'static' / 'designs' / 'previews_3d' / 'gold_botanical_floral_brooch_3d.png'


def _make_materials():
    return {
        'champagne_gold': PBRMaterial(
            name='Mat_Champagne_Gold_Brushed',
            baseColorFactor=[226, 189, 118, 255],
            metallicFactor=0.88,
            roughnessFactor=0.28,
        ),
        'embossed_gold': PBRMaterial(
            name='Mat_Gold_Embossed_Scale',
            baseColorFactor=[236, 198, 118, 255],
            metallicFactor=0.92,
            roughnessFactor=0.22,
        ),
        'bezel_gold': PBRMaterial(
            name='Mat_Gold_Bezel_Setting',
            baseColorFactor=[232, 206, 148, 255],
            metallicFactor=0.94,
            roughnessFactor=0.16,
        ),
        'pearl': PBRMaterial(
            name='Mat_Pearl_Bridal_Nacre',
            baseColorFactor=[252, 249, 242, 255],
            metallicFactor=0.05,
            roughnessFactor=0.12,
        ),
        'crystal': PBRMaterial(
            name='Mat_Crystal_AB_Faceted',
            baseColorFactor=[238, 246, 255, 255],
            metallicFactor=0.18,
            roughnessFactor=0.05,
        ),
    }


def _rot_z(angle_rad: float) -> np.ndarray:
    c, s = math.cos(angle_rad), math.sin(angle_rad)
    m = np.eye(4, dtype=np.float64)
    m[0, 0], m[0, 1] = c, -s
    m[1, 0], m[1, 1] = s, c
    return m


def _rot_x(angle_rad: float) -> np.ndarray:
    c, s = math.cos(angle_rad), math.sin(angle_rad)
    m = np.eye(4, dtype=np.float64)
    m[1, 1], m[1, 2] = c, -s
    m[2, 1], m[2, 2] = s, c
    return m


def _rot_y(angle_rad: float) -> np.ndarray:
    c, s = math.cos(angle_rad), math.sin(angle_rad)
    m = np.eye(4, dtype=np.float64)
    m[0, 0], m[0, 2] = c, s
    m[2, 0], m[2, 2] = -s, c
    return m


def _translate(x: float, y: float, z: float) -> np.ndarray:
    m = np.eye(4, dtype=np.float64)
    m[0, 3], m[1, 3], m[2, 3] = x, y, z
    return m


def _build_ribbed_petal(
    length: float,
    width: float,
    thickness: float = 0.0014,
    cup_height: float = 0.0045,
    rib_count: int = 16,
    rib_amp: float = 0.00055,
    heart_notch: float = 0.14,
    nu: int = 18,
    nv: int = 24,
    material=None,
) -> trimesh.Trimesh:
    """Create a thick, cupped, radially ribbed 3D flower petal lying along +X from origin."""
    u_vals = np.linspace(0.04, 1.0, nu)
    v_vals = np.linspace(-1.0, 1.0, nv)

    top_verts = np.zeros((nu, nv, 3), dtype=np.float64)
    bot_verts = np.zeros((nu, nv, 3), dtype=np.float64)

    for i, u in enumerate(u_vals):
        # Broad rounded fan outline widening toward u ~ 0.80
        env = math.sin(math.pi * (u ** 0.65)) * (0.34 + 0.66 * (u ** 0.38))
        notch = 1.0 - heart_notch * np.exp(-((v_vals / 0.25) ** 2)) * (u ** 3)
        for j, v in enumerate(v_vals):
            r_u = u * length * (notch[j] if isinstance(notch, np.ndarray) else 1.0)
            y = v * (width * 0.5) * env
            # Cupped upward curve + subtle outer wave
            cup_z = cup_height * (0.55 * (u ** 1.4) + 0.45 * (v ** 2) * u)
            wave = 0.0007 * (u ** 2) * math.sin(v * math.pi * 2.5)
            # Engraved radial ribs on top face
            rib = rib_amp * math.sin(v * rib_count * math.pi * 0.5) * math.sin(math.pi * u)
            z_mid = cup_z + wave
            t = thickness * (0.45 + 0.55 * (1.0 - abs(v) * 0.45) * math.sin(math.pi * min(1.0, u * 0.92)))
            top_verts[i, j] = [r_u, y, z_mid + t * 0.5 + rib]
            bot_verts[i, j] = [r_u, y, z_mid - t * 0.5]

    n_grid = nu * nv
    verts = np.vstack([top_verts.reshape(-1, 3), bot_verts.reshape(-1, 3)])
    faces = []

    def idx_top(i, j):
        return i * nv + j

    def idx_bot(i, j):
        return n_grid + i * nv + j

    for i in range(nu - 1):
        for j in range(nv - 1):
            t00, t01 = idx_top(i, j), idx_top(i, j + 1)
            t10, t11 = idx_top(i + 1, j), idx_top(i + 1, j + 1)
            faces.append([t00, t10, t11])
            faces.append([t00, t11, t01])

            b00, b01 = idx_bot(i, j), idx_bot(i, j + 1)
            b10, b11 = idx_bot(i + 1, j), idx_bot(i + 1, j + 1)
            faces.append([b00, b11, b10])
            faces.append([b00, b01, b11])

    # Stitch outer boundary walls
    for j in range(nv - 1):
        faces.append([idx_top(0, j), idx_top(0, j + 1), idx_bot(0, j + 1)])
        faces.append([idx_top(0, j), idx_bot(0, j + 1), idx_bot(0, j)])
        faces.append([idx_top(nu - 1, j), idx_bot(nu - 1, j + 1), idx_top(nu - 1, j + 1)])
        faces.append([idx_top(nu - 1, j), idx_bot(nu - 1, j), idx_bot(nu - 1, j + 1)])

    for i in range(nu - 1):
        faces.append([idx_top(i, 0), idx_bot(i + 1, 0), idx_top(i + 1, 0)])
        faces.append([idx_top(i, 0), idx_bot(i, 0), idx_bot(i + 1, 0)])
        faces.append([idx_top(i, nv - 1), idx_top(i + 1, nv - 1), idx_bot(i + 1, nv - 1)])
        faces.append([idx_top(i, nv - 1), idx_bot(i + 1, nv - 1), idx_bot(i, nv - 1)])

    mesh = trimesh.Trimesh(vertices=verts, faces=np.array(faces, dtype=np.int64), process=True)
    trimesh.repair.fix_normals(mesh)
    if material is not None:
        mesh.visual = trimesh.visual.TextureVisuals(material=material)
    return mesh


def _build_serrated_leaf(
    length: float = 0.032,
    width: float = 0.019,
    thickness: float = 0.0012,
    nu: int = 20,
    nv: int = 19,
    blade_mat=None,
    vein_mat=None,
) -> list[trimesh.Trimesh]:
    """Create a curved serrated gold leaf blade plus raised 3D midrib & lateral veins."""
    u_vals = np.linspace(0.0, 1.0, nu)
    v_vals = np.linspace(-1.0, 1.0, nv)

    top_verts = np.zeros((nu, nv, 3), dtype=np.float64)
    bot_verts = np.zeros((nu, nv, 3), dtype=np.float64)

    for i, u in enumerate(u_vals):
        # Tapered botanical leaf envelope with serrated margin
        serration = 1.0 + 0.16 * math.sin(u * 6.0 * math.pi) * math.sin(math.pi * u)
        env = math.sin(math.pi * (u ** 0.78)) * serration
        arch_z = 0.0038 * math.sin(math.pi * u) + 0.0012 * (u ** 2)
        for j, v in enumerate(v_vals):
            x = u * length
            y = v * (width * 0.5) * env
            # Fine engraved herringbone leaf veins
            vein_phase = (u * 7.5 - abs(v) * 2.2) * math.pi
            vein_rib = 0.00042 * max(0.0, math.sin(vein_phase)) * (1.0 - 0.5 * u)
            v_fold = 0.0016 * (abs(v) ** 1.1) * math.sin(math.pi * u)
            z_mid = arch_z + v_fold
            t = thickness * (0.45 + 0.55 * (1.0 - abs(v) * 0.6))
            top_verts[i, j] = [x, y, z_mid + t * 0.5 + vein_rib]
            bot_verts[i, j] = [x, y, z_mid - t * 0.5]

    n_grid = nu * nv
    verts = np.vstack([top_verts.reshape(-1, 3), bot_verts.reshape(-1, 3)])
    faces = []

    def idx_top(i, j):
        return i * nv + j

    def idx_bot(i, j):
        return n_grid + i * nv + j

    for i in range(nu - 1):
        for j in range(nv - 1):
            t00, t01 = idx_top(i, j), idx_top(i, j + 1)
            t10, t11 = idx_top(i + 1, j), idx_top(i + 1, j + 1)
            faces.extend([[t00, t10, t11], [t00, t11, t01]])
            b00, b01 = idx_bot(i, j), idx_bot(i, j + 1)
            b10, b11 = idx_bot(i + 1, j), idx_bot(i + 1, j + 1)
            faces.extend([[b00, b11, b10], [b00, b01, b11]])

    for j in range(nv - 1):
        faces.extend([
            [idx_top(0, j), idx_top(0, j + 1), idx_bot(0, j + 1)],
            [idx_top(0, j), idx_bot(0, j + 1), idx_bot(0, j)],
            [idx_top(nu - 1, j), idx_bot(nu - 1, j + 1), idx_top(nu - 1, j + 1)],
            [idx_top(nu - 1, j), idx_bot(nu - 1, j), idx_bot(nu - 1, j + 1)],
        ])
    for i in range(nu - 1):
        faces.extend([
            [idx_top(i, 0), idx_bot(i + 1, 0), idx_top(i + 1, 0)],
            [idx_top(i, 0), idx_bot(i, 0), idx_bot(i + 1, 0)],
            [idx_top(i, nv - 1), idx_top(i + 1, nv - 1), idx_bot(i + 1, nv - 1)],
            [idx_top(i, nv - 1), idx_bot(i + 1, nv - 1), idx_bot(i, nv - 1)],
        ])

    blade = trimesh.Trimesh(vertices=verts, faces=np.array(faces, dtype=np.int64), process=True)
    trimesh.repair.fix_normals(blade)
    if blade_mat is not None:
        blade.visual = trimesh.visual.TextureVisuals(material=blade_mat)

    parts = [blade]

    # Raised 3D midrib stem along leaf center
    mid_pts = np.array([
        [u * length * 0.92, 0.0, 0.0038 * math.sin(math.pi * u) + 0.0012 * (u ** 2) + 0.0007]
        for u in np.linspace(0.02, 0.92, 10)
    ])
    parts.append(_build_tube(mid_pts, radius=0.00075, taper=0.45, material=vein_mat))
    return parts


def _build_tube(points: np.ndarray, radius: float = 0.0009, taper: float = 0.7, sides: int = 8, material=None) -> trimesh.Trimesh:
    """Build a closed 3D curved tube along a polyline of 3D points."""
    n_pts = len(points)
    rings = []
    for k in range(n_pts):
        if k == 0:
            tangent = points[1] - points[0]
        elif k == n_pts - 1:
            tangent = points[-1] - points[-2]
        else:
            tangent = points[k + 1] - points[k - 1]
        norm_t = np.linalg.norm(tangent)
        if norm_t < 1e-9:
            tangent = np.array([1.0, 0.0, 0.0])
        else:
            tangent = tangent / norm_t

        up = np.array([0.0, 0.0, 1.0]) if abs(tangent[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        binorm = np.cross(tangent, up)
        binorm /= np.linalg.norm(binorm)
        normal = np.cross(binorm, tangent)

        r = radius * (1.0 - (1.0 - taper) * (k / max(1, n_pts - 1)))
        ring = []
        for s in range(sides):
            ang = 2.0 * math.pi * s / sides
            ring.append(points[k] + r * (math.cos(ang) * binorm + math.sin(ang) * normal))
        rings.append(ring)

    verts = np.array(rings, dtype=np.float64).reshape(-1, 3)
    faces = []
    for k in range(n_pts - 1):
        for s in range(sides):
            s_next = (s + 1) % sides
            a = k * sides + s
            b = k * sides + s_next
            c = (k + 1) * sides + s_next
            d = (k + 1) * sides + s
            faces.append([a, b, c])
            faces.append([a, c, d])

    # End caps
    c_start = len(verts)
    c_end = len(verts) + 1
    verts = np.vstack([verts, points[0], points[-1]])
    for s in range(sides):
        s_next = (s + 1) % sides
        faces.append([c_start, s_next, s])
        base = (n_pts - 1) * sides
        faces.append([c_end, base + s, base + s_next])

    mesh = trimesh.Trimesh(vertices=verts, faces=np.array(faces, dtype=np.int64), process=True)
    trimesh.repair.fix_normals(mesh)
    if material is not None:
        mesh.visual = trimesh.visual.TextureVisuals(material=material)
    return mesh


def _build_pearl(radius: float, pos: tuple[float, float, float], pearl_mat, bezel_mat=None) -> list[trimesh.Trimesh]:
    meshes = []
    sph = trimesh.creation.icosphere(subdivisions=2, radius=radius)
    sph.apply_translation(pos)
    sph.visual = trimesh.visual.TextureVisuals(material=pearl_mat)
    meshes.append(sph)

    if bezel_mat is not None:
        cup = trimesh.creation.torus(major_radius=radius * 0.88, minor_radius=radius * 0.22, major_sections=16, minor_sections=8)
        cup.apply_translation([pos[0], pos[1], pos[2] - radius * 0.42])
        cup.visual = trimesh.visual.TextureVisuals(material=bezel_mat)
        meshes.append(cup)
    return meshes


def _build_faceted_crystal(radius: float, pos: tuple[float, float, float], crystal_mat, bezel_mat) -> list[trimesh.Trimesh]:
    """Brilliant-cut faceted crystal + raised 4-prong metallic bezel."""
    meshes = []
    # Faceted crown + table + pavilion
    gem = trimesh.creation.icosphere(subdivisions=1, radius=radius)
    gem.apply_scale([1.0, 1.0, 0.72])
    gem.apply_translation([pos[0], pos[1], pos[2] + radius * 0.35])
    gem.visual = trimesh.visual.TextureVisuals(material=crystal_mat)
    meshes.append(gem)

    ring = trimesh.creation.torus(major_radius=radius * 0.95, minor_radius=radius * 0.24, major_sections=12, minor_sections=6)
    ring.apply_translation([pos[0], pos[1], pos[2]])
    ring.visual = trimesh.visual.TextureVisuals(material=bezel_mat)
    meshes.append(ring)

    for k in range(4):
        ang = math.pi * 0.25 + k * math.pi * 0.5
        prong = trimesh.creation.icosphere(subdivisions=1, radius=radius * 0.24)
        prong.apply_translation([
            pos[0] + math.cos(ang) * radius * 0.92,
            pos[1] + math.sin(ang) * radius * 0.92,
            pos[2] + radius * 0.45,
        ])
        prong.visual = trimesh.visual.TextureVisuals(material=bezel_mat)
        meshes.append(prong)
    return meshes


def build_brooch_scene() -> tuple[trimesh.Scene, list[trimesh.Trimesh]]:
    mats = _make_materials()
    meshes: list[trimesh.Trimesh] = []

    def add_mesh(m: trimesh.Trimesh, mat_4x4: np.ndarray | None = None):
        if mat_4x4 is not None:
            m = m.copy()
            m.apply_transform(mat_4x4)
        meshes.append(m)

    # 1. Primary 4-petal sculpted brushed gold blossom (upper-center, slightly tilted)
    p1_center = (0.004, 0.011, 0.0045)
    petal_angles = [0.42, 1.88, 3.55, 5.05]
    petal_scales = [(0.030, 0.029), (0.028, 0.027), (0.029, 0.028), (0.027, 0.025)]
    for idx, (ang, (plen, pwid)) in enumerate(zip(petal_angles, petal_scales)):
        petal = _build_ribbed_petal(
            length=plen,
            width=pwid,
            thickness=0.00145,
            cup_height=0.0052,
            rib_count=18,
            rib_amp=0.00058,
            heart_notch=0.05,
            material=mats['champagne_gold'],
        )
        t = _translate(p1_center[0], p1_center[1], p1_center[2] + idx * 0.00045) @ _rot_z(ang) @ _rot_y(-0.12)
        add_mesh(petal, t)

    # Central 3-crystal cluster at primary flower core
    for dx, dy, dz, r in [(-0.0022, -0.0008, 0.0085, 0.0021), (0.0, 0.0, 0.0092, 0.0023), (0.0022, 0.0008, 0.0085, 0.0021)]:
        for m in _build_faceted_crystal(r, (p1_center[0] + dx, p1_center[1] + dy, p1_center[2] + dz), mats['crystal'], mats['bezel_gold']):
            add_mesh(m)

    # 2. Secondary 5-petal sculpted gold blossom (lower-left) with pearl center
    p2_center = (-0.015, -0.023, 0.0038)
    for k in range(5):
        ang = 0.25 + k * (2.0 * math.pi / 5.0)
        petal = _build_ribbed_petal(
            length=0.0185,
            width=0.0145,
            thickness=0.0012,
            cup_height=0.0038,
            rib_count=12,
            rib_amp=0.00042,
            heart_notch=0.08,
            nu=14,
            nv=18,
            material=mats['embossed_gold'],
        )
        t = _translate(p2_center[0], p2_center[1], p2_center[2] + (k % 2) * 0.00035) @ _rot_z(ang) @ _rot_y(-0.16)
        add_mesh(petal, t)

    for m in _build_pearl(0.0056, (p2_center[0], p2_center[1], p2_center[2] + 0.0052), mats['pearl'], mats['bezel_gold']):
        add_mesh(m)

    # 3. Two serrated embossed gold leaves with raised veins
    leaf_configs = [
        # Left-lower leaf
        (_translate(-0.015, -0.004, 0.0025) @ _rot_z(2.58) @ _rot_y(-0.10), 0.031, 0.019),
        # Right-lower leaf
        (_translate(0.015, -0.004, 0.0025) @ _rot_z(-0.55) @ _rot_y(-0.10), 0.032, 0.020),
    ]
    for xform, l_len, l_wid in leaf_configs:
        for part in _build_serrated_leaf(length=l_len, width=l_wid, blade_mat=mats['embossed_gold'], vein_mat=mats['bezel_gold']):
            add_mesh(part, xform)

    # 4. Delicate branching champagne-gold stems + buds + crystals + pearls
    branches = [
        # Upper-right crystal spray
        (np.array([[0.012, 0.018, 0.0025], [0.024, 0.031, 0.0050], [0.033, 0.043, 0.0068]]), 0.0010, 'crystal', 0.0026),
        (np.array([[0.020, 0.026, 0.0042], [0.032, 0.032, 0.0062], [0.041, 0.035, 0.0072]]), 0.00085, 'crystal', 0.0023),
        # Upper-left pearl & crystal spray
        (np.array([[-0.008, 0.022, 0.0025], [-0.021, 0.034, 0.0052], [-0.034, 0.041, 0.0072]]), 0.0010, 'pearl', 0.0052),
        (np.array([[-0.016, 0.029, 0.0042], [-0.024, 0.041, 0.0064]]), 0.00085, 'crystal', 0.0024),
        # Lower-right pearl & crystal spray (anchored to center)
        (np.array([[0.006, -0.006, 0.0020], [0.028, -0.020, 0.0046], [0.041, -0.027, 0.0064]]), 0.0010, 'pearl', 0.0048),
        (np.array([[0.022, -0.015, 0.0038], [0.035, -0.012, 0.0056]]), 0.00085, 'crystal', 0.0024),
        (np.array([[0.003, -0.008, 0.0020], [0.016, -0.031, 0.0046], [0.024, -0.042, 0.0062]]), 0.0009, 'crystal', 0.0023),
        # Connecting gold stems for outer accent pearls & crystals
        (np.array([[-0.012, 0.012, 0.0025], [-0.030, 0.017, 0.0056]]), 0.00085, 'pearl', 0.0044),
        (np.array([[0.014, 0.006, 0.0025], [0.032, 0.009, 0.0058]]), 0.00085, 'pearl', 0.0050),
        (np.array([[-0.015, -0.022, 0.0025], [-0.027, -0.030, 0.0052]]), 0.00080, 'crystal', 0.0021),
        (np.array([[-0.004, -0.020, 0.0025], [0.005, -0.035, 0.0052]]), 0.00080, 'crystal', 0.0022),
    ]

    for pts, rad, tip_type, tip_size in branches:
        add_mesh(_build_tube(pts, radius=rad, taper=0.65, material=mats['bezel_gold']))
        end = tuple(pts[-1])
        if tip_type == 'pearl':
            for m in _build_pearl(tip_size, end, mats['pearl'], mats['bezel_gold']):
                add_mesh(m)
        else:
            for m in _build_faceted_crystal(tip_size, end, mats['crystal'], mats['bezel_gold']):
                add_mesh(m)

    # Accent crystal nestled between upper-right petals & leaf
    for m in _build_faceted_crystal(0.0020, (0.024, 0.019, 0.0060), mats['crystal'], mats['bezel_gold']):
        add_mesh(m)

    # Normalize XY center and clamp minimum Z to +0.0004 (consistent with VAYELLE relief_axis +Z)
    all_pts = np.vstack([m.vertices for m in meshes])
    cx = 0.5 * (all_pts[:, 0].min() + all_pts[:, 0].max())
    cy = 0.5 * (all_pts[:, 1].min() + all_pts[:, 1].max())
    min_z = all_pts[:, 2].min()
    shift = _translate(-cx, -cy, 0.0004 - min_z)

    scene = trimesh.Scene()
    final_meshes: list[trimesh.Trimesh] = []
    for idx, m in enumerate(meshes):
        m.apply_transform(shift)
        final_meshes.append(m)
        scene.add_geometry(m, node_name=f'Botanical_Brooch_Part_{idx}', geom_name=f'Botanical_Brooch_Mesh_{idx}')

    return scene, final_meshes


def render_thumbnail_png(meshes: list[trimesh.Trimesh], out_path: Path, size: int = 256):
    """Render a clean, studio-lit 256x256 RGBA PNG preview directly from the 3D meshes."""
    all_pts = np.vstack([m.vertices for m in meshes])
    min_xy = all_pts[:, :2].min(axis=0)
    max_xy = all_pts[:, :2].max(axis=0)
    span = max(max_xy[0] - min_xy[0], max_xy[1] - min_xy[1]) * 1.18
    mid_x = 0.5 * (min_xy[0] + max_xy[0])
    mid_y = 0.5 * (min_xy[1] + max_xy[1])

    z_buf = np.full((size, size), -1e9, dtype=np.float64)
    col_buf = np.zeros((size, size, 4), dtype=np.float64)

    light_dir = np.array([0.42, 0.55, 0.72])
    light_dir /= np.linalg.norm(light_dir)
    light2 = np.array([-0.45, 0.25, 0.85])
    light2 /= np.linalg.norm(light2)
    view_dir = np.array([0.0, 0.0, 1.0])
    half_v = (light_dir + view_dir)
    half_v /= np.linalg.norm(half_v)

    for m in meshes:
        mat = getattr(m.visual, 'material', None)
        base = np.array(getattr(mat, 'baseColorFactor', [225, 190, 120, 255]), dtype=np.float64)[:3] / 255.0
        metal = float(getattr(mat, 'metallicFactor', 0.8) or 0.0)
        rough = float(getattr(mat, 'roughnessFactor', 0.3) or 0.3)
        shininess = max(8.0, 120.0 * (1.0 - rough) ** 2)

        verts = m.vertices
        fnorms = m.face_normals
        # Slight isometric tilt for 3D depth in thumbnail
        tilt = _rot_x(-0.22) @ _rot_y(0.14)
        tv = (verts @ tilt[:3, :3].T)
        tn = (fnorms @ tilt[:3, :3].T)

        px = ((tv[:, 0] - mid_x) / span + 0.5) * (size - 1)
        py = (0.5 - (tv[:, 1] - mid_y) / span) * (size - 1)
        pz = tv[:, 2]

        for f_idx, face in enumerate(m.faces):
            n = tn[f_idx]
            if n[2] < -0.15:
                continue
            i0, i1, i2 = face
            x0, y0, z0 = px[i0], py[i0], pz[i0]
            x1, y1, z1 = px[i1], py[i1], pz[i1]
            x2, y2, z2 = px[i2], py[i2], pz[i2]

            min_ix = max(0, int(math.floor(min(x0, x1, x2))))
            max_ix = min(size - 1, int(math.ceil(max(x0, x1, x2))))
            min_iy = max(0, int(math.floor(min(y0, y1, y2))))
            max_iy = min(size - 1, int(math.ceil(max(y0, y1, y2))))
            if min_ix > max_ix or min_iy > max_iy:
                continue

            denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
            if abs(denom) < 1e-8:
                continue

            ndotl = max(0.0, float(np.dot(n, light_dir)))
            ndotl2 = max(0.0, float(np.dot(n, light2)))
            spec = max(0.0, float(np.dot(n, half_v))) ** shininess
            amb = 0.28 + 0.14 * max(0.0, n[2])
            spec_col = base * metal + (1.0 - metal) * np.array([1.0, 1.0, 1.0])
            shaded = np.clip(base * (amb + 0.72 * ndotl + 0.28 * ndotl2) + spec_col * spec * (0.95 if rough < 0.2 else 0.65), 0.0, 1.0)

            xs = np.arange(min_ix, max_ix + 1, dtype=np.float64)[None, :]
            ys = np.arange(min_iy, max_iy + 1, dtype=np.float64)[:, None]
            w0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / denom
            w1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / denom
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            zz = w0 * z0 + w1 * z1 + w2 * z2

            sub_z = z_buf[min_iy:max_iy + 1, min_ix:max_ix + 1]
            mask = inside & (zz > sub_z)
            if np.any(mask):
                sub_z[mask] = zz[mask]
                sub_c = col_buf[min_iy:max_iy + 1, min_ix:max_ix + 1]
                sub_c[mask, :3] = shaded * 255.0
                sub_c[mask, 3] = 255.0

    fg = Image.fromarray(np.clip(col_buf, 0, 255).astype(np.uint8), mode='RGBA')
    alpha = fg.split()[3]
    shadow_alpha = alpha.filter(ImageFilter.GaussianBlur(radius=6))
    shadow = Image.new('RGBA', (size, size), (25, 20, 12, 0))
    shadow_data = np.array(shadow)
    shadow_data[:, :, 3] = (np.array(shadow_alpha) * 0.24).astype(np.uint8)
    shadow = Image.fromarray(shadow_data, mode='RGBA')

    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(shadow, (3, 5))
    canvas.alpha_composite(fg, (0, 0))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, 'PNG')


def main():
    scene, meshes = build_brooch_scene()
    GLB_OUT.parent.mkdir(parents=True, exist_ok=True)
    glb_bytes = trimesh.exchange.gltf.export_glb(scene)
    GLB_OUT.write_bytes(glb_bytes)
    render_thumbnail_png(meshes, PNG_OUT, size=256)
    print(f'Generated {GLB_OUT} ({len(glb_bytes)} bytes, {len(meshes)} meshes)')
    print(f'Generated {PNG_OUT} ({PNG_OUT.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
