#!/usr/bin/env python3
"""Générateur reproductible de l'atlas de 16 matières du décor (Lot 3).
Sortie : www/textures/decor/atlas_decor.webp (1024x1024 RGB, WebP sans perte, <= 2,2 Mo).
Licence : CC0 (100 % procédural, graine fixe).
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image

N = 208
PAD = 24
CELL = 256
SEED = 20261224


def pnoise(n: int, fx: int, fy: int, rng: np.random.Generator) -> np.ndarray:
    """Bruit périodique lisse (interpolation quintique) de fréquences entières (fx, fy)."""
    g = rng.random((fy, fx), dtype=np.float64)
    y = np.arange(n, dtype=np.float64) * (fy / n)
    x = np.arange(n, dtype=np.float64) * (fx / n)
    iy0 = np.floor(y).astype(int) % fy
    ix0 = np.floor(x).astype(int) % fx
    iy1 = (iy0 + 1) % fy
    ix1 = (ix0 + 1) % fx
    ty = y - np.floor(y)
    tx = x - np.floor(x)
    sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10)
    sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10)
    v00 = g[np.ix_(iy0, ix0)]
    v10 = g[np.ix_(iy0, ix1)]
    v01 = g[np.ix_(iy1, ix0)]
    v11 = g[np.ix_(iy1, ix1)]
    top = v00 + (v10 - v00) * sx[None, :]
    bot = v01 + (v11 - v01) * sx[None, :]
    return top + (bot - top) * sy[:, None]


def fbm(n: int, fx: int, fy: int, octaves: int, rng: np.random.Generator, pers: float = 0.5) -> np.ndarray:
    acc = np.zeros((n, n), dtype=np.float64)
    amp = 1.0
    norm = 0.0
    for k in range(octaves):
        acc += amp * pnoise(n, max(1, fx * (1 << k)), max(1, fy * (1 << k)), rng)
        norm += amp
        amp *= pers
    return acc / norm


def blur_periodic(a: np.ndarray, radius: int = 1) -> np.ndarray:
    out = a.copy()
    for _ in range(radius):
        out = (
            out * 4.0
            + np.roll(out, 1, 0) + np.roll(out, -1, 0)
            + np.roll(out, 1, 1) + np.roll(out, -1, 1)
            + 0.5 * (
                np.roll(np.roll(out, 1, 0), 1, 1) + np.roll(np.roll(out, 1, 0), -1, 1)
                + np.roll(np.roll(out, -1, 0), 1, 1) + np.roll(np.roll(out, -1, 0), -1, 1)
            )
        ) / 10.0
    return out


def periodic_worley(n: int, count_x: int, count_y: int, jitter: float, rng: np.random.Generator):
    """Voronoï périodique sur [0,1)^2 : retourne (d1, d2, cell_id) normalisés."""
    yy, xx = np.mgrid[0:n, 0:n] / float(n)
    pts = []
    for j in range(count_y):
        for i in range(count_x):
            px = (i + 0.5 + (rng.random() - 0.5) * jitter) / count_x
            py = (j + 0.5 + (rng.random() - 0.5) * jitter) / count_y
            pts.append((px % 1.0, py % 1.0))
    pts = np.array(pts)
    d1 = np.full((n, n), 1e9)
    d2 = np.full((n, n), 1e9)
    cid = np.zeros((n, n), dtype=np.int32)
    for idx, (px, py) in enumerate(pts):
        dx = np.abs(xx - px)
        dx = np.minimum(dx, 1.0 - dx)
        dy = np.abs(yy - py)
        dy = np.minimum(dy, 1.0 - dy)
        dist = np.hypot(dx * count_x, dy * count_y)
        m1 = dist < d1
        d2 = np.where(m1, d1, np.minimum(d2, dist))
        d1 = np.where(m1, dist, d1)
        cid = np.where(m1, idx, cid)
    return d1, d2, cid


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_grid_coords(n: int):
    v, u = np.mgrid[0:n, 0:n] / float(n)
    return u, v


def add_down_shadow(h: np.ndarray, strength: float = 0.35, shifts=(1, 2, 3)) -> np.ndarray:
    """Ombre tombant vers le bas (row croissant) quand le dessus est plus haut."""
    sh = np.zeros_like(h)
    for s in shifts:
        diff = np.maximum(0.0, np.roll(h, s, axis=0) - h)
        sh += diff / s
    return -strength * sh


HEIGHTS = []


def finalize_case(h: np.ndarray, shade_extra: np.ndarray, target_std: float, norm_strength: float) -> np.ndarray:
    """Construit une case 256x256 RGB à partir de la carte de hauteur h (208x208)."""
    h_n = (h - h.mean()) / (h.std() + 1e-9)
    HEIGHTS.append(h_n.astype(np.float32))  # essai Nanite : relief de chaque case, pour le déplacement (scripts/nanite/build.mjs)
    # Normales exactes depuis h_n (+X droite, +Y HAUT => +dH/drow)
    dh_dx = (np.roll(h_n, -1, axis=1) - np.roll(h_n, 1, axis=1)) * 0.5
    dh_dy = (np.roll(h_n, -1, axis=0) - np.roll(h_n, 1, axis=0)) * 0.5
    nx = -dh_dx * norm_strength
    ny = dh_dy * norm_strength
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + 1.0)
    g = np.clip(np.round(128.0 + nx * inv * 127.5), 1, 254).astype(np.uint8)
    b = np.clip(np.round(128.0 + ny * inv * 127.5), 1, 254).astype(np.uint8)

    # Canal R : hauteur + ombre vers le bas + variations fines, centré à 128 et écart-type calibré
    r_raw = h_n + shade_extra
    r_raw = (r_raw - r_raw.mean()) / (r_raw.std() + 1e-9)
    r = np.clip(np.round(128.0 + r_raw * target_std), 24, 232).astype(np.uint8)
    # Ajustement fin de moyenne à 128 +- 0.5
    drift = int(round(128.0 - float(r.mean())))
    if drift != 0:
        r = np.clip(r.astype(np.int16) + drift, 16, 240).astype(np.uint8)

    tile = np.stack([r, g, b], axis=-1)
    return np.pad(tile, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="wrap")


# === LES 16 CASES ===

def case_0_planks(rng):
    """0 : planches (1,6 m) - 8 planches verticales de ~20 cm, largeurs un peu inégales, joints 2 cm, nœuds et clous."""
    u, v = make_grid_coords(N)
    # 8 planches de largeurs légèrement inégales, décalées d'une demi-planche (joint loin du bord)
    w = np.array([0.118, 0.131, 0.122, 0.129, 0.120, 0.132, 0.123, 0.125])
    w /= w.sum()
    edges = np.cumsum(np.concatenate([[0.0], w]))
    u_s = (u + 0.062) % 1.0
    pid = np.clip(np.searchsorted(edges, u_s, side="right") - 1, 0, 7)
    x0 = edges[pid]
    pw = w[pid]
    lx = (u_s - x0) / pw  # 0..1 dans chaque planche
    dist_edge = np.minimum(lx, 1.0 - lx) * pw  # distance en fraction de tuile
    joint = smoothstep(0.005, 0.015, dist_edge)  # joint ~2 cm (1.25% de 1.6m)
    # Bombé léger de chaque planche
    crown = 0.22 * np.sin(lx * np.pi)
    # Fil vertical du bois par planche (déphasé)
    grain = fbm(N, 24, 4, 3, rng, 0.55)
    fine = fbm(N, 48, 8, 2, rng, 0.5)
    # Quelques petits nœuds discrets
    knots = np.zeros((N, N))
    for k in range(5):
        kx = (edges[(k * 3 + 1) % 8] + 0.5 * w[(k * 3 + 1) % 8] - 0.062) % 1.0
        ky = (0.17 + k * 0.19) % 1.0
        dx = np.minimum(np.abs(u - kx), 1.0 - np.abs(u - kx))
        dy = np.minimum(np.abs(v - ky), 1.0 - np.abs(v - ky))
        r = np.hypot(dx * 2.2, dy * 1.0)
        knots -= 0.45 * np.exp(-(r / 0.024) ** 2)
    # Clous discrets alignés sur 2 traverses (loin du bord vertical)
    nails = np.zeros((N, N))
    for ny_pos in (0.27, 0.77):
        for p in range(8):
            for frac in (0.28, 0.72):
                nx_pos = (edges[p] + frac * w[p] - 0.062) % 1.0
                dx = np.minimum(np.abs(u - nx_pos), 1.0 - np.abs(u - nx_pos))
                dy = np.minimum(np.abs(v - ny_pos), 1.0 - np.abs(v - ny_pos))
                nails -= 0.35 * np.exp(-(np.hypot(dx, dy) / 0.008) ** 2)
    # Légère variation entre planches (<= 6%)
    plank_val = (rng.uniform(-0.18, 0.18, 8))[pid]
    h = 0.85 * joint + crown + 0.25 * grain + 0.10 * fine + knots + nails
    h = blur_periodic(h, 1)
    shade = plank_val + add_down_shadow(h, 0.25)
    return finalize_case(h, shade, target_std=27.0, norm_strength=0.95)


def case_1_beam(rng):
    """1 : bois équarri, poutre (1,2 m) - fil vertical, fentes longues, coups d'herminette, aucun joint."""
    u, v = make_grid_coords(N)
    grain = fbm(N, 26, 3, 4, rng, 0.55)
    # Coups d'herminette : légers creux allongés transversalement
    adze = fbm(N, 6, 14, 2, rng, 0.5)
    # 2 fentes verticales fines et longues
    cracks = np.zeros((N, N))
    for cx, cy, length in [(0.31, 0.42, 0.28), (0.74, 0.68, 0.22)]:
        warp = 0.008 * np.sin(v * 2 * np.pi * 2 + cx * 10)
        dx = np.minimum(np.abs(u - (cx + warp)), 1.0 - np.abs(u - (cx + warp)))
        dy = np.minimum(np.abs(v - cy), 1.0 - np.abs(v - cy))
        cracks -= 0.9 * np.exp(-(dx / 0.006) ** 2) * np.exp(-(dy / length) ** 2)
    h = 0.55 * grain + 0.35 * adze + cracks
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.2), target_std=16.0, norm_strength=0.75)


def case_2_flat_tile(rng):
    """2 : tuile plate (2,0 m) - 10 tuiles x 8 rangs de 25 cm, demi-décalage, bas arrondi, 3-4 ébréchées."""
    u, v = make_grid_coords(N)
    cols, rows = 10, 8
    # Décalage d'un demi-rang et demi-colonne pour éviter toute couture sur le bord
    vs = (v * rows + 0.5) % rows
    row = np.floor(vs).astype(int)
    fv = vs - row  # 0 (haut du rang) -> 1 (bas du rang)
    us = (u * cols + 0.5 * (row % 2) + 0.35) % cols
    col = np.floor(us).astype(int)
    fu = us - col  # 0..1 dans la tuile

    # Bas arrondi de la tuile (en bas du rang, fv proche de 1)
    arch = 0.14 * (2.0 * fu - 1.0) ** 2
    eff_fv = fv + arch
    # Recouvrement : la tuile du rang monte de haut en bas (pente) puis chute net au bas arrondi
    slope = 0.25 + 0.75 * np.clip(fv, 0.0, 1.0)
    # Joint vertical entre tuiles voisines
    v_gap = smoothstep(0.03, 0.11, np.minimum(fu, 1.0 - fu))
    # Bord bas de la tuile (transition vers le rang dessous)
    h_gap = 1.0 - smoothstep(0.86, 0.99, eff_fv)
    # Remontée douce juste sous le recouvrement
    top_shadow = smoothstep(0.0, 0.18, fv)
    # 3 petites ébréchures subtiles réparties loin du centre exact
    chips = np.ones((N, N))
    for rc, cc in [(1, 2), (4, 7), (6, 3)]:
        m = (row == rc) & (col == cc) & (fv > 0.72) & (fu > 0.65)
        chips[m] *= 0.62

    # Variation douce par tuile (<= 6%)
    t_var = rng.uniform(-0.14, 0.14, (rows, cols))[row, col]
    clay = fbm(N, 16, 16, 3, rng, 0.5)
    h = (slope * v_gap * (0.35 + 0.65 * h_gap) * (0.65 + 0.35 * top_shadow) * chips) + 0.12 * clay
    h = blur_periodic(h, 1)
    shade = t_var + add_down_shadow(h, 0.55, shifts=(1, 2, 3, 4))
    return finalize_case(h, shade, target_std=30.0, norm_strength=0.65)


def case_3_slate(rng):
    """3 : ardoise (2,0 m) - 10 x 10, bords nets, éclats."""
    u, v = make_grid_coords(N)
    cols, rows = 10, 10
    vs = (v * rows + 0.5) % rows
    row = np.floor(vs).astype(int)
    fv = vs - row
    us = (u * cols + 0.5 * (row % 2) + 0.25) % cols
    col = np.floor(us).astype(int)
    fu = us - col

    v_gap = smoothstep(0.02, 0.08, np.minimum(fu, 1.0 - fu))
    h_step = 0.35 + 0.65 * fv
    bot_drop = 1.0 - smoothstep(0.88, 0.99, fv)
    # Clivage horizontal subtil de l'ardoise
    cleave = fbm(N, 12, 24, 3, rng, 0.5)
    # Petits éclats aux coins de quelques ardoises
    chip = np.ones((N, N))
    for rc, cc in [(2, 1), (5, 8), (8, 4), (3, 6)]:
        m = (row == rc) & (col == cc) & (fv > 0.78) & (fu < 0.28)
        chip[m] *= 0.68

    s_var = rng.uniform(-0.15, 0.15, (rows, cols))[row, col]
    h = h_step * v_gap * (0.4 + 0.6 * bot_drop) * chip + 0.10 * cleave
    h = blur_periodic(h, 1)
    shade = s_var + add_down_shadow(h, 0.5, shifts=(1, 2, 3))
    return finalize_case(h, shade, target_std=28.0, norm_strength=0.65)


def case_4_shingle(rng):
    """4 : bardeau de bois (2,0 m) - largeurs de 12 à 28 cm, 8 rangs de 25 cm, bas inégaux, fil dans le sens de la pente."""
    u, v = make_grid_coords(N)
    rows = 8
    vs = (v * rows + 0.5) % rows
    row = np.floor(vs).astype(int)
    fv = vs - row

    # Largeurs variables par rang (10 bardeaux en moyenne, 12 à 28 cm)
    v_gap = np.ones((N, N))
    bot_jit = np.zeros((N, N))
    s_var = np.zeros((N, N))
    for r in range(rows):
        n_sh = 10
        ws = rng.uniform(0.65, 1.35, n_sh)
        ws /= ws.sum()
        edges = np.cumsum(np.concatenate([[0.0], ws]))
        off = rng.random()
        ur = (u + off) % 1.0
        cid = np.clip(np.searchsorted(edges, ur, side="right") - 1, 0, n_sh - 1)
        x0 = edges[cid]
        pw = ws[cid]
        lx = (ur - x0) / pw
        de = np.minimum(lx, 1.0 - lx) * pw
        mask = (row == r)
        v_gap[mask] = smoothstep(0.004, 0.012, de[mask])
        b_j = rng.uniform(-0.08, 0.08, n_sh)[cid]
        bot_jit[mask] = b_j[mask]
        s_var[mask] = rng.uniform(-0.14, 0.14, n_sh)[cid][mask]

    fv_eff = np.clip(fv + bot_jit, 0.0, 1.0)
    slope = 0.25 + 0.75 * fv_eff
    bot = 1.0 - smoothstep(0.85, 0.99, fv_eff)
    grain = fbm(N, 32, 6, 3, rng, 0.55)
    h = slope * v_gap * (0.35 + 0.65 * bot) + 0.22 * grain
    h = blur_periodic(h, 1)
    shade = s_var + add_down_shadow(h, 0.5, shifts=(1, 2, 3))
    return finalize_case(h, shade, target_std=29.0, norm_strength=1.05)


def case_5_thatch(rng):
    """5 : chaume (2,0 m) - brins dans le sens de la pente, 4 couches à bord flou tous les 50 cm, AUCUN carreau."""
    u, v = make_grid_coords(N)
    # 4 couches horizontales ondulées (tous les 50 cm), décalées de 0.5 couche
    wave = 0.035 * np.sin(u * 2 * np.pi * 3 + 0.8) + 0.02 * np.sin(u * 2 * np.pi * 7 + 2.1)
    vs = (v * 4.0 + 0.5 + wave * 4.0) % 4.0
    fv = vs - np.floor(vs)
    # Bord flou entre couches (pas de ligne rigide)
    layer_prof = 0.35 + 0.65 * smoothstep(0.0, 0.82, fv) * (1.0 - 0.55 * smoothstep(0.80, 1.0, fv))
    # Brins serrés verticaux (haute fréquence en X, basse en Y)
    strands_fine = fbm(N, 52, 6, 3, rng, 0.6)
    strands_med = fbm(N, 26, 4, 3, rng, 0.55)
    clumps = fbm(N, 10, 4, 2, rng, 0.5)
    h = 0.55 * layer_prof + 0.45 * strands_fine + 0.35 * strands_med + 0.20 * clumps
    h = blur_periodic(h, 1)
    shade = add_down_shadow(h, 0.45, shifts=(1, 2, 3, 4))
    return finalize_case(h, shade, target_std=28.0, norm_strength=1.0)


def case_6_plaster(rng):
    """6 : enduit, torchis (2,4 m) - presque lisse : taloche, 2-3 fissures fines, bosses larges. std R in [4, 14]."""
    u, v = make_grid_coords(N)
    bumps = fbm(N, 3, 3, 3, rng, 0.5)
    trowel = fbm(N, 8, 5, 3, rng, 0.55)
    grain = fbm(N, 24, 24, 2, rng, 0.5)
    # 2 fines fissures organiques loin des bords
    cracks = np.zeros((N, N))
    for cx, cy, ang, ln in [(0.34, 0.38, 0.6, 0.18), (0.68, 0.66, -0.5, 0.15)]:
        dx = u - cx
        dy = v - cy
        rx = dx * np.cos(ang) + dy * np.sin(ang)
        ry = -dx * np.sin(ang) + dy * np.cos(ang)
        ry += 0.015 * np.sin(rx * 28.0)
        cracks -= 0.45 * np.exp(-(ry / 0.005) ** 2) * np.exp(-(rx / ln) ** 2)
    h = 0.55 * bumps + 0.35 * trowel + 0.12 * grain + cracks
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.15), target_std=9.0, norm_strength=0.55)


def case_7_rubble(rng):
    """7 : moellon (1,6 m) - pierres irrégulières de 15 à 35 cm, joints creux de 2 à 3 cm."""
    u, v = make_grid_coords(N)
    # Voronoï périodique 6x7 (~23-27 cm par pierre) + légère distorsion
    d1, d2, cid = periodic_worley(N, 6, 7, 0.72, rng)
    edge = d2 - d1
    # Joint creux de ~2.5 cm
    mortar = smoothstep(0.06, 0.20, edge)
    # Bombé irrégulier de chaque pierre
    rock_tex = fbm(N, 12, 12, 4, rng, 0.55)
    s_var = rng.uniform(-0.16, 0.16, 42)[cid % 42]
    h = mortar * (0.65 + 0.35 * np.clip(edge * 1.4, 0.0, 1.0)) + 0.22 * rock_tex * mortar
    h = np.roll(blur_periodic(h, 1), (11, 17), axis=(0, 1))
    shade = np.roll(s_var * mortar, (11, 17), axis=(0, 1)) + add_down_shadow(h, 0.45, shifts=(1, 2, 3))
    return finalize_case(h, shade, target_std=30.0, norm_strength=1.15)


def case_8_ashlar(rng):
    """8 : pierre de taille (2,0 m) - rangs de 25 cm (8 rangs), blocs de 35 à 60 cm, joints 1,5 cm, coins usés."""
    u, v = make_grid_coords(N)
    rows = 8
    vs = (v * rows + 0.5) % rows
    row = np.floor(vs).astype(int)
    fv = vs - row
    h_mortar = smoothstep(0.03, 0.09, np.minimum(fv, 1.0 - fv))

    v_mortar = np.ones((N, N))
    b_var = np.zeros((N, N))
    for r in range(rows):
        n_b = 4  # ~50 cm moyen (35-60 cm)
        ws = rng.uniform(0.72, 1.28, n_b)
        ws /= ws.sum()
        edges = np.cumsum(np.concatenate([[0.0], ws]))
        off = 0.5 / n_b * (r % 2) + 0.13
        ur = (u + off) % 1.0
        cid = np.clip(np.searchsorted(edges, ur, side="right") - 1, 0, n_b - 1)
        x0 = edges[cid]
        pw = ws[cid]
        lx = (ur - x0) / pw
        de = np.minimum(lx, 1.0 - lx) * pw
        mask = (row == r)
        v_mortar[mask] = smoothstep(0.004, 0.014, de[mask])
        b_var[mask] = rng.uniform(-0.15, 0.15, n_b)[cid][mask]

    # Coins légèrement usés (produit des deux marges)
    block = h_mortar * v_mortar
    stone = fbm(N, 10, 10, 4, rng, 0.55)
    h = block * (0.75 + 0.25 * stone) + 0.10 * stone
    h = blur_periodic(h, 1)
    shade = b_var * block + add_down_shadow(h, 0.4, shifts=(1, 2, 3))
    return finalize_case(h, shade, target_std=27.0, norm_strength=1.0)


def case_9_dressed_stone(rng):
    """9 : pierre dressée (1,2 m) - un seul bloc : grain, coups de ciseau, éclats, AUCUN joint. std R >= 8."""
    u, v = make_grid_coords(N)
    base = fbm(N, 6, 6, 4, rng, 0.55)
    # Coups de ciseau parallèles légèrement obliques
    chisel = 0.5 + 0.5 * np.sin((u * 38.0 + v * 12.0) * 2 * np.pi + 1.8 * fbm(N, 4, 4, 2, rng))
    chisel_mask = fbm(N, 5, 5, 2, rng)
    pitting = fbm(N, 24, 24, 2, rng)
    h = 0.60 * base + 0.22 * chisel * chisel_mask + 0.18 * pitting
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.25), target_std=14.0, norm_strength=0.75)


def case_10_raw_rock(rng):
    """10 : roche brute (2,4 m) - cassures et strates inclinées, sans grande tache repérable. std R >= 12."""
    u, v = make_grid_coords(N)
    warp = fbm(N, 4, 4, 3, rng, 0.55)
    # Strates inclinées périodiques (vecteur entier (2, 5))
    strata = np.sin((u * 2.0 + v * 5.0 + 0.45 * warp) * 2 * np.pi)
    strata = np.abs(strata) ** 0.75
    crags = fbm(N, 8, 8, 4, rng, 0.58)
    ridge = 1.0 - np.abs(2.0 * fbm(N, 6, 6, 3, rng, 0.5) - 1.0)
    h = 0.40 * strata + 0.35 * crags + 0.30 * ridge
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.35, shifts=(1, 2, 3)), target_std=22.0, norm_strength=0.95)


def case_11_wrought_iron(rng):
    """11 : fer forgé (0,8 m) - martelage doux, 2 ou 3 rayures, piqûres. std R >= 8."""
    u, v = make_grid_coords(N)
    # Martelage doux (alvéoles Voronoï très adoucies)
    d1, _, _ = periodic_worley(N, 7, 7, 0.65, rng)
    hammer = 1.0 - np.clip(d1, 0.0, 1.0) ** 1.6
    hammer = blur_periodic(hammer, 2)
    pits = np.minimum(0.0, fbm(N, 28, 28, 2, rng) - 0.30) * 1.4
    # 2 fines rayures
    scratch = np.zeros((N, N))
    for sx, sy, ang, ln in [(0.35, 0.42, 0.4, 0.16), (0.68, 0.65, -0.7, 0.14)]:
        dx = u - sx
        dy = v - sy
        rx = dx * np.cos(ang) + dy * np.sin(ang)
        ry = -dx * np.sin(ang) + dy * np.cos(ang)
        scratch -= 0.35 * np.exp(-(ry / 0.005) ** 2) * np.exp(-(rx / ln) ** 2)
    h = 0.55 * hammer + 0.25 * fbm(N, 10, 10, 3, rng) + pits + scratch
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.2), target_std=14.0, norm_strength=0.75)


def case_12_bark(rng):
    """12 : écorce, rondin (1,0 m) - plaques et fentes verticales de 4 à 8 cm."""
    u, v = make_grid_coords(N)
    # Fentes verticales sinueuses (16 plaques sur 1 m => ~6 cm)
    warp = 0.025 * fbm(N, 6, 4, 3, rng)
    ridges = np.abs(np.sin(((u + warp) * 16.0) * np.pi))
    fissures = smoothstep(0.10, 0.42, ridges)
    # Fractures transversales en plaques
    plates = fbm(N, 16, 6, 4, rng, 0.6)
    coarse = fbm(N, 8, 3, 3, rng, 0.55)
    h = 0.60 * fissures * (0.55 + 0.45 * plates) + 0.25 * coarse + 0.15 * plates
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.35, shifts=(1, 2)), target_std=30.0, norm_strength=1.15)


def case_13_flagstone(rng):
    """13 : dalle (2,0 m) - 4 rangs de 50 cm, dalles inégales, joints de 2 cm."""
    u, v = make_grid_coords(N)
    rows = 4
    vs = (v * rows + 0.5) % rows
    row = np.floor(vs).astype(int)
    fv = vs - row
    h_mortar = smoothstep(0.02, 0.06, np.minimum(fv, 1.0 - fv))

    v_mortar = np.ones((N, N))
    d_var = np.zeros((N, N))
    for r in range(rows):
        n_d = 3
        ws = rng.uniform(0.75, 1.25, n_d)
        ws /= ws.sum()
        edges = np.cumsum(np.concatenate([[0.0], ws]))
        off = 0.5 / n_d * (r % 2) + 0.17
        ur = (u + off) % 1.0
        cid = np.clip(np.searchsorted(edges, ur, side="right") - 1, 0, n_d - 1)
        x0 = edges[cid]
        pw = ws[cid]
        lx = (ur - x0) / pw
        de = np.minimum(lx, 1.0 - lx) * pw
        mask = (row == r)
        v_mortar[mask] = smoothstep(0.006, 0.018, de[mask])
        d_var[mask] = rng.uniform(-0.15, 0.15, n_d)[cid][mask]

    slab = h_mortar * v_mortar
    wear = fbm(N, 8, 8, 4, rng, 0.55)
    h = slab * (0.78 + 0.22 * wear) + 0.08 * wear
    h = blur_periodic(h, 1)
    shade = d_var * slab + add_down_shadow(h, 0.35, shifts=(1, 2, 3))
    return finalize_case(h, shade, target_std=26.0, norm_strength=0.95)


def case_14_canvas(rng):
    """14 : toile (0,5 m) - gros tissage, un pli doux. std R >= 8."""
    u, v = make_grid_coords(N)
    # Gros tissage toile (chaîne et trame périodiques, ~1 cm par fil => 48 fils/0.5m)
    warp_t = np.sin(u * 2 * np.pi * 44)
    weft_t = np.sin(v * 2 * np.pi * 44)
    weave = 0.5 * (warp_t * np.cos(v * 2 * np.pi * 22) + weft_t * np.cos(u * 2 * np.pi * 22))
    # Un pli doux diagonal périodique (vecteur entier (1, 1))
    fold = 0.5 * np.sin((u + v) * 2 * np.pi + 0.4) + 0.25 * fbm(N, 4, 4, 2, rng)
    h = 0.45 * weave + 0.55 * fold
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.2), target_std=14.0, norm_strength=0.75)


def case_15_moss(rng):
    """15 : gazon, mousse (2,0 m) - touffes de 8 à 20 cm, serrées. std R >= 10."""
    # Touffes Voronoï 14x14 (~14 cm) + bruit haute fréquence de brins
    d1, _, _ = periodic_worley(N, 14, 14, 0.78, rng)
    tufts = np.clip(1.0 - d1 * 0.9, 0.0, 1.0) ** 1.3
    blades = fbm(N, 32, 32, 3, rng, 0.6)
    undul = fbm(N, 5, 5, 2, rng, 0.5)
    h = 0.50 * tufts + 0.35 * blades + 0.25 * undul
    h = blur_periodic(h, 1)
    return finalize_case(h, add_down_shadow(h, 0.35, shifts=(1, 2)), target_std=20.0, norm_strength=0.9)


CASES = [
    case_0_planks, case_1_beam, case_2_flat_tile, case_3_slate,
    case_4_shingle, case_5_thatch, case_6_plaster, case_7_rubble,
    case_8_ashlar, case_9_dressed_stone, case_10_raw_rock, case_11_wrought_iron,
    case_12_bark, case_13_flagstone, case_14_canvas, case_15_moss,
]


def build_atlas(out_path: Path) -> None:
    atlas = np.zeros((1024, 1024, 3), dtype=np.uint8)
    for idx, fn in enumerate(CASES):
        rng = np.random.default_rng(SEED + idx * 1009)
        cell = fn(rng)
        r, c = divmod(idx, 4)
        atlas[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = cell
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(atlas, mode="RGB").save(out_path, "WEBP", lossless=True, method=6)
    print(f"Écrit {out_path} ({out_path.stat().st_size / 1024:.1f} Ko)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="www/textures/decor/atlas_decor.webp")
    ap.add_argument("--heights", default="", help="écrit aussi les 16 reliefs 208x208 (float32) dans ce fichier")
    args = ap.parse_args()
    build_atlas(Path(args.out))
    if args.heights:
        assert len(HEIGHTS) == 16, len(HEIGHTS)
        np.stack(HEIGHTS).tofile(args.heights)
