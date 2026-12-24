#!/usr/bin/env python3
"""Générateur reproductible de l'atlas PBR des habits (Lot 5.2).
Sorties : www/textures/gear/atlas_hm_{albedo,normal,orm}.webp (1024x1024 RGB, 4x4 cases de 256, zone utile 208x208, marge 24 px).
Licence : CC0 (100 % procédural, graine fixe).
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image

N = 208
PAD = 24
CELL = 256
SEED = 20261225

# Moyennes G (rugosité) et B (métal) cibles de l'ORM actuel par case
ORM_TARGETS = {
    0:  (243.0, 139.0,   1.0),  # peau (0.138 m)
    1:  (224.0, 233.0,   3.0),  # lin (0.276 m)
    2:  (216.0, 236.0,   5.0),  # laine sergée (0.346 m)
    3:  (220.0, 130.0,   4.0),  # cuir (0.276 m)
    4:  (210.0, 112.0,   4.0),  # cheveux mèches verticales (0.276 m)
    5:  (220.0, 235.0,   4.0),  # drap ras (0.346 m)
    6:  (244.0,  70.0, 235.0),  # plates rivetées (0.230 m)
    7:  (212.0, 236.0,   5.0),  # gros drap uni de cape (0.461 m)
    8:  (222.0, 245.0,   4.0),  # feutre lisse (0.276 m)
    9:  (214.0, 170.0,  16.0),  # galon (0.099 m)
    10: (222.0, 191.0,   4.0),  # bois fil vertical (0.230 m)
    11: (174.0, 141.0, 126.0),  # mailles (0.126 m)
    12: (226.0, 222.0,   3.0),  # matelassé (0.230 m)
    13: (206.0, 234.0,   5.0),  # fourrure couchée vers le bas (0.346 m)
    14: (222.0, 182.0,   4.0),  # paille tressée (0.154 m)
    15: (226.0, 104.0,   2.0),  # corne (0.126 m)
}


def pnoise(n: int, fx: int, fy: int, rng: np.random.Generator) -> np.ndarray:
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


def highpass_macro(a: np.ndarray, strength: float = 0.85) -> np.ndarray:
    """Supprime les taches basse fréquence (évite toute grille au loin sur les capes/robes)."""
    low = a.reshape(13, 16, 13, 16).mean((1, 3))
    low_up = np.repeat(np.repeat(low, 16, axis=0), 16, axis=1)
    low_up = blur_periodic(low_up, 4)
    return a - strength * (low_up - low_up.mean())


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def grid():
    v, u = np.mgrid[0:N, 0:N] / float(N)
    return u, v


def make_case(idx: int, rng: np.random.Generator):
    """Retourne (h, albedo_std, norm_str, ao_amp, rough_var, metal_mask_or_None) en orientation endroit."""
    u, v = grid()

    if idx == 0:  # peau (0.138 m) - pores très fins, grain doux
        h = 0.5 * fbm(N, 26, 26, 2, rng) + 0.5 * fbm(N, 52, 52, 2, rng)
        h = highpass_macro(h, 0.9)
        return h, 3.5, 0.25, 4.0, 6.0, None

    if idx == 1:  # lin (0.276 m) - armure toile régulière sans taches
        warp = np.sin(u * 2 * np.pi * 52)
        weft = np.sin(v * 2 * np.pi * 52)
        weave = 0.55 * (warp * np.cos(v * 2 * np.pi * 26) + weft * np.cos(u * 2 * np.pi * 26))
        slub = 0.18 * (fbm(N, 52, 6, 2, rng) + fbm(N, 6, 52, 2, rng))
        h = highpass_macro(weave + slub, 0.95)
        return h, 14.0, 0.55, 14.0, 6.0, None

    if idx == 2:  # laine sergée (0.346 m) - diagonale sergée nette, zéro tache
        twill = np.sin((u * 39 + v * 39) * 2 * np.pi) * 0.55 + np.sin((u * 52 - v * 26) * 2 * np.pi) * 0.25
        fuzz = 0.25 * fbm(N, 26, 26, 2, rng)
        h = highpass_macro(twill + fuzz, 0.95)
        return h, 16.0, 0.65, 16.0, 6.0, None

    if idx == 3:  # cuir (0.276 m) - grain de peau souple, fines craquelures
        grain = fbm(N, 26, 26, 3, rng, 0.55)
        creases = 1.0 - np.abs(2.0 * fbm(N, 13, 13, 2, rng) - 1.0)
        h = highpass_macro(0.65 * grain + 0.35 * creases, 0.75)
        return h, 15.0, 0.60, 14.0, 12.0, None

    if idx == 4:  # cheveux mèches verticales (0.276 m)
        warp = 0.015 * np.sin(v * 2 * np.pi * 3 + 1.2)
        strands = np.sin(((u + warp) * 52) * 2 * np.pi) * 0.45 + np.sin(((u + warp) * 26) * 2 * np.pi) * 0.35
        fine = 0.35 * fbm(N, 52, 6, 3, rng, 0.55)
        h = highpass_macro(strands + fine, 0.85)
        return h, 24.0, 0.85, 22.0, 8.0, None

    if idx == 5:  # drap ras (0.346 m) - tissage serré très homogène
        weave = 0.45 * np.sin(u * 2 * np.pi * 52) * np.sin(v * 2 * np.pi * 52)
        nap = 0.55 * fbm(N, 39, 39, 2, rng)
        h = highpass_macro(weave + nap, 0.95)
        return h, 10.0, 0.45, 12.0, 6.0, None

    if idx == 6:  # plates rivetées (0.230 m) - tôle brossée + 1 joint horizontal décalé + rivets doux
        # Décalé de 0.5 pour éviter tout joint sur le bord
        vs = (v + 0.5) % 1.0
        seam = smoothstep(0.015, 0.045, np.minimum(vs, 1.0 - vs))
        brush = 0.18 * fbm(N, 8, 52, 2, rng) + 0.12 * fbm(N, 26, 26, 2, rng)
        rivets = np.zeros((N, N))
        for rx in (0.125, 0.375, 0.625, 0.875):
            dx = np.minimum(np.abs(u - rx), 1.0 - np.abs(u - rx))
            dy = np.minimum(np.abs(v - 0.57), 1.0 - np.abs(v - 0.57))
            r = np.hypot(dx, dy)
            rivets += 0.9 * np.exp(-(r / 0.024) ** 2)
        h = 0.65 * seam + brush + rivets
        h = blur_periodic(h, 1)
        metal = np.clip(235.0 + 14.0 * (seam - 0.85) + 10.0 * rivets, 175, 252)
        return h, 14.0, 0.70, 14.0, 10.0, metal

    if idx == 7:  # gros drap uni de cape (0.461 m) - trame épaisse, ZÉRO tache macro
        warp = np.sin(u * 2 * np.pi * 40)
        weft = np.sin(v * 2 * np.pi * 40)
        weave = 0.5 * (warp * np.cos(v * 2 * np.pi * 20) + weft * np.cos(u * 2 * np.pi * 20))
        wool = 0.35 * fbm(N, 26, 26, 2, rng)
        h = highpass_macro(weave + wool, 0.96)
        return h, 14.0, 0.60, 16.0, 6.0, None

    if idx == 8:  # feutre lisse (0.276 m) - fibres feutrées très uniformes
        fibers = 0.6 * fbm(N, 39, 39, 2, rng) + 0.4 * fbm(N, 26, 13, 2, rng)
        h = highpass_macro(fibers, 0.96)
        return h, 9.0, 0.40, 10.0, 5.0, None

    if idx == 9:  # galon (0.099 m) - bordure brodée géométrique périodique (losanges + lisières)
        # Motif périodique en X (4 losanges) et Y (4 répétitions), centré loin des bords
        dx = np.abs(((u * 4.0 + 0.5) % 1.0) - 0.5)
        dy = np.abs(((v * 4.0 + 0.5) % 1.0) - 0.5)
        diam = np.abs(dx + dy - 0.32)
        emb = 1.0 - smoothstep(0.03, 0.11, diam)
        inner = 1.0 - smoothstep(0.08, 0.15, dx + dy)
        weave = 0.25 * np.sin(u * 2 * np.pi * 52) * np.sin(v * 2 * np.pi * 52)
        h = highpass_macro(0.65 * emb + 0.45 * inner + weave, 0.85)
        metal = np.clip(6.0 + 42.0 * emb, 2, 70)
        return h, 24.0, 0.85, 22.0, 14.0, metal

    if idx == 10:  # bois à fil vertical (0.230 m)
        grain = fbm(N, 39, 6, 3, rng, 0.55)
        rings = 0.3 * np.sin((u * 13 + 0.3 * fbm(N, 6, 6, 2, rng)) * 2 * np.pi)
        h = highpass_macro(0.7 * grain + 0.3 * rings, 0.85)
        return h, 16.0, 0.65, 14.0, 12.0, None

    if idx == 11:  # mailles (0.126 m) - anneaux de cotte de mailles imbriqués 13x13 périodiques
        nx_r, ny_r = 13, 13
        # Décalage d'un demi-anneau
        vs = (v * ny_r + 0.5) % ny_r
        row = np.floor(vs).astype(int)
        fv = vs - row - 0.5
        us = (u * nx_r + 0.5 * (row % 2) + 0.5) % nx_r
        fu = us - np.floor(us) - 0.5
        r1 = np.hypot(fu, fv)
        ring1 = 1.0 - smoothstep(0.08, 0.16, np.abs(r1 - 0.34))
        # Seconde couche décalée verticalement de 0.5 pour imbrication
        vs2 = (v * ny_r) % ny_r
        row2 = np.floor(vs2).astype(int)
        fv2 = vs2 - row2 - 0.5
        us2 = (u * nx_r + 0.5 * (row2 % 2) + 0.5) % nx_r
        fu2 = us2 - np.floor(us2) - 0.5
        r2 = np.hypot(fu2, fv2)
        ring2 = 1.0 - smoothstep(0.08, 0.16, np.abs(r2 - 0.34))
        rings = np.maximum(ring1, ring2 * 0.88)
        h = blur_periodic(rings, 1)
        metal = np.clip(12.0 + 205.0 * h, 4, 240)
        return h, 42.0, 1.15, 48.0, 18.0, metal

    if idx == 12:  # matelassé (0.230 m) - losanges rembourrés (gambison), décalés de 0.5
        p1 = ((u * 4.0 + v * 4.0 + 0.5) % 1.0) - 0.5
        p2 = ((u * 4.0 - v * 4.0 + 0.5) % 1.0) - 0.5
        d_seam = np.minimum(np.abs(p1), np.abs(p2))
        puff = smoothstep(0.0, 0.18, d_seam) ** 0.7
        cloth = 0.12 * np.sin(u * 2 * np.pi * 52) * np.sin(v * 2 * np.pi * 52)
        h = highpass_macro(puff + cloth, 0.85)
        return h, 22.0, 0.90, 24.0, 8.0, None

    if idx == 13:  # fourrure couchée vers le bas (0.346 m)
        # Mèches qui pointent vers le bas (row croissant)
        tufts = fbm(N, 39, 13, 3, rng, 0.6)
        fine = fbm(N, 65, 13, 2, rng, 0.55)
        # Légère pente vers le bas dans chaque touffe
        wave = 0.25 * np.sin((v * 13 + 0.35 * fbm(N, 13, 6, 2, rng)) * 2 * np.pi)
        h = highpass_macro(0.55 * tufts + 0.35 * fine + wave, 0.90)
        return h, 22.0, 0.85, 22.0, 8.0, None

    if idx == 14:  # paille tressée (0.154 m) - tresses horizontales/obliques périodiques (13x13)
        cols, rows = 13, 13
        vs = (v * rows + 0.5) % rows
        row = np.floor(vs).astype(int)
        fv = vs - row
        us = (u * cols + 0.5 * (row % 2) + 0.5) % cols
        fu = us - np.floor(us)
        # Chevron de tressage
        arch = np.sin(fu * np.pi) * np.sin(fv * np.pi)
        fib = 0.18 * fbm(N, 52, 13, 2, rng)
        h = highpass_macro(arch + fib, 0.90)
        return h, 22.0, 0.85, 22.0, 10.0, None

    # idx == 15 : corne (0.126 m) - stries fines de croissance + grain lisse
    striations = 0.5 * fbm(N, 13, 52, 3, rng, 0.55) + 0.3 * np.sin((v * 26 + 0.4 * fbm(N, 6, 6, 2, rng)) * 2 * np.pi)
    h = highpass_macro(striations, 0.90)
    return h, 14.0, 0.55, 14.0, 8.0, None


def finalize_case(idx: int, h: np.ndarray, alb_std: float, norm_str: float, ao_amp: float, rough_var: float, metal_override):
    h_n = (h - h.mean()) / (h.std() + 1e-9)

    # 1. Albedo gris neutre, moyenne 128 exacte
    alb_v = np.clip(np.round(128.0 + h_n * alb_std), 20, 236).astype(np.uint8)
    drift = int(round(128.0 - float(alb_v.mean())))
    if drift != 0:
        alb_v = np.clip(alb_v.astype(np.int16) + drift, 16, 240).astype(np.uint8)
    albedo = np.stack([alb_v, alb_v, alb_v], axis=-1)

    # 2. Normale OpenGL (+X droite, +Y HAUT = -drow) sur la case dessinée à l'endroit
    dh_dx = (np.roll(h_n, -1, axis=1) - np.roll(h_n, 1, axis=1)) * 0.5
    dh_dy = (np.roll(h_n, -1, axis=0) - np.roll(h_n, 1, axis=0)) * 0.5
    nx = -dh_dx * norm_str
    ny = dh_dy * norm_str
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + 1.0)
    nr = np.clip(np.round(128.0 + nx * inv * 127.5), 1, 254).astype(np.uint8)
    ng = np.clip(np.round(128.0 + ny * inv * 127.5), 1, 254).astype(np.uint8)
    nb = np.clip(np.round(128.0 + inv * 127.5), 128, 255).astype(np.uint8)
    normal = np.stack([nr, ng, nb], axis=-1)

    # 3. ORM : R=AO, G=rugosité, B=métal (calés sur les moyennes actuelles)
    ao_m, rough_m, met_m = ORM_TARGETS[idx]
    ao = np.clip(np.round(ao_m + h_n * ao_amp), 40, 255).astype(np.uint8)
    rough = np.clip(np.round(rough_m - h_n * rough_var), 20, 255).astype(np.uint8)
    # Recaler exactement la moyenne G sur rough_m
    g_drift = int(round(rough_m - float(rough.mean())))
    if g_drift != 0:
        rough = np.clip(rough.astype(np.int16) + g_drift, 16, 255).astype(np.uint8)
    if metal_override is not None:
        met = np.clip(np.round(metal_override), 0, 255).astype(np.uint8)
        m_drift = int(round(met_m - float(met.mean())))
        if abs(m_drift) > 2:
            met = np.clip(met.astype(np.int16) + m_drift, 0, 255).astype(np.uint8)
    else:
        met = np.clip(np.round(met_m + np.maximum(0.0, h_n) * 1.5), 0, 255).astype(np.uint8)
    orm = np.stack([ao, rough, met], axis=-1)

    # 4. Sens : retourner chaque case de haut en bas dans les 3 cartes, SANS toucher au canal vert de la normale
    albedo = albedo[::-1, :, :]
    normal = normal[::-1, :, :]
    orm = orm[::-1, :, :]

    # 5. Marge de 24 px = suite périodique exacte du motif
    pad = ((PAD, PAD), (PAD, PAD), (0, 0))
    return (
        np.pad(albedo, pad, mode="wrap"),
        np.pad(normal, pad, mode="wrap"),
        np.pad(orm, pad, mode="wrap"),
    )


def build_cloth_atlases(out_dir: Path):
    alb = np.zeros((1024, 1024, 3), dtype=np.uint8)
    nrm = np.zeros((1024, 1024, 3), dtype=np.uint8)
    orm = np.zeros((1024, 1024, 3), dtype=np.uint8)
    for idx in range(16):
        rng = np.random.default_rng(SEED + idx * 1013)
        h, a_std, n_str, ao_a, r_var, m_ov = make_case(idx, rng)
        ca, cn, co = finalize_case(idx, h, a_std, n_str, ao_a, r_var, m_ov)
        r, c = divmod(idx, 4)
        alb[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = ca
        nrm[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = cn
        orm[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = co

    out_dir.mkdir(parents=True, exist_ok=True)
    p_alb = out_dir / "atlas_hm_albedo.webp"
    p_nrm = out_dir / "atlas_hm_normal.webp"
    p_orm = out_dir / "atlas_hm_orm.webp"
    Image.fromarray(alb, "RGB").save(p_alb, "WEBP", quality=93, method=6)
    Image.fromarray(nrm, "RGB").save(p_nrm, "WEBP", lossless=True, method=6)
    Image.fromarray(orm, "RGB").save(p_orm, "WEBP", quality=94, method=6)
    tot = (p_alb.stat().st_size + p_nrm.stat().st_size + p_orm.stat().st_size) / 1024
    print(f"albedo={p_alb.stat().st_size/1024:.1f} Ko, normal={p_nrm.stat().st_size/1024:.1f} Ko, orm={p_orm.stat().st_size/1024:.1f} Ko | total={tot:.1f} Ko")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", default="www/textures/gear")
    args = ap.parse_args()
    build_cloth_atlases(Path(args.out_dir))
