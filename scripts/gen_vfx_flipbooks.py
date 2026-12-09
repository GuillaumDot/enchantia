#!/usr/bin/env python3
"""
gen_vfx_flipbooks.py  —  Enchantia, Bloc 1C, VFX V2 ("variété et détail maximum")

Synthèse 100 % procédurale et originale (numpy + Pillow ; aucune image tierce, CC0).
Déterministe : toutes les graines sont fixes, deux exécutions donnent des fichiers identiques.

Produit 10 effets x 3 variantes :
  effets  : spell (vfx_spell_flipbook), fire, frost, shadow, grisou, blood   (flipbooks 256x256 RGBA, grille 4x4 de 64 px,
            ordre ligne par ligne, gauche->droite, haut->bas ; cf. vfx3d.js:28)
            trail_steel, trail_fire, trail_frost, trail_shadow               (traînées 128x32 RGBA ; gauche = tête, droite = queue)
  variantes: main -> www/textures/{nom}.webp                 (nom du code / du prompt, branché)
             v2, v3 -> reserve/textures/{nom}_v2.webp, _v3.webp   (réserve : forme / rythme / graine différents)

Couches V2 d'un flipbook : fumée en couches (2 niveaux, relief éclairé), cœur / corps de l'effet, bord déformé par
bruit (warp de domaine + ondulation angulaire), braises (dérive lente, scintillement), étincelles (traits),
dissipation progressive (masque de bruit à seuil croissant : le motif se troue puis s'effrite).
Traînées : fibres allongées, bord de queue déchiré / effiloché, fragments détachés, grain, éclats.

Garanties : alpha = 0 sur la bordure de chaque frame (flipbooks) et sur lignes haut/bas + dernière colonne (traînées) ;
fondu d'entrée et de sortie ; RGB mis à 0 là où alpha = 0 ; WebP avec perte (qualité réduite automatiquement
pour tenir le budget : flipbooks <= 25 600 o, traînées <= 8 192 o) ; écriture atomique (fichier temporaire + rename).

Usage :
  python gen_vfx_flipbooks.py [--effects spell,fire,...] [--variants main,v2,v3]
                              [--out DIR_textures] [--reserve DIR_reserve] [--report JSON]
  défauts : --out  <bloc1>/www/textures   --reserve <bloc1>/reserve/textures   tous les effets, toutes les variantes
Dépendances : numpy, pillow (venv : /workspace/enchantia/vfx_src/.venv).
"""
import argparse, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
BLOC1 = os.path.normpath(os.path.join(HERE, '..'))
DEF_OUT = os.path.join(BLOC1, 'www', 'textures')
DEF_RES = os.path.join(BLOC1, 'reserve', 'textures')
DEF_REPORT = '/workspace/enchantia/vfx_src/v2_report.json'

F = 64            # taille d'une frame finale
N = 16            # frames
RES = 128         # résolution de travail (réduite x2 en sortie)
PS = 4            # sur-échantillonnage des primitives dessinées
FLIP_BUDGET = 25600
TRAIL_BUDGET = 8192

# ====================================================================== bruit & outils
_LAT = {}
def _lat(seed):
    if seed not in _LAT:
        _LAT[seed] = np.random.default_rng(seed).random((256, 256))
    return _LAT[seed]

def vn(seed, X, Y):
    """Bruit de valeur lissé sur coordonnées arbitraires (période 256)."""
    g = _lat(seed)
    xi = np.floor(X); yi = np.floor(Y)
    fx = X - xi; fy = Y - yi
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    x0 = xi.astype(np.int64) & 255; y0 = yi.astype(np.int64) & 255
    x1 = (x0 + 1) & 255; y1 = (y0 + 1) & 255
    a = g[y0, x0]; b = g[y0, x1]; c = g[y1, x0]; d = g[y1, x1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def fb(seed, X, Y, base=3.0, octv=4):
    s = 0.0; amp = 1.0; tot = 0.0
    for k in range(octv):
        f = base * 2 ** k
        s = s + amp * vn(seed + 37 * k, X * f + 11.7 * k, Y * f - 5.3 * k)
        tot += amp; amp *= 0.5
    return s / tot

def fba(seed, U, V, fx, fy, octv=3):
    """Bruit anisotrope (fibres : fx petit = long, fy grand = fin)."""
    s = 0.0; amp = 1.0; tot = 0.0
    for k in range(octv):
        s = s + amp * vn(seed + 41 * k, U * fx * 2 ** k + 7.1 * k, V * fy * 2 ** k - 3.7 * k)
        tot += amp; amp *= 0.5
    return s / tot

def cn(n, g=2.4):
    return np.clip((n - 0.5) * g + 0.5, 0, 1)

def smooth(a, b, x):
    d = np.asarray(b - a, dtype=float)
    d = np.where(np.abs(d) < 1e-6, 1e-6, d)
    t = np.clip((x - a) / d, 0, 1)
    return t * t * (3 - 2 * t)

_ax = (np.arange(RES) + 0.5) / RES * 2 - 1
GX, GY = np.meshgrid(_ax, _ax)         # y vers le bas, coordonnées unitaires [-1, 1]

def warp(X, Y, seed, amp, base=2.0, tx=0.0, ty=0.0):
    """Déformation de domaine : sert à bruiter les bords."""
    dx = (fb(seed, X + tx, Y + ty, base, 3) - 0.5) * 2
    dy = (fb(seed + 5, X + tx + 5.2, Y + ty + 1.3, base, 3) - 0.5) * 2
    return X + amp * dx, Y + amp * dy

def sample(img, X, Y):
    """Échantillonnage bilinéaire d'une image RES x RES (hors-image = 0)."""
    px = (X + 1) * 0.5 * RES - 0.5; py = (Y + 1) * 0.5 * RES - 0.5
    x0 = np.floor(px).astype(int); y0 = np.floor(py).astype(int)
    fx = px - x0; fy = py - y0
    if img.ndim == 3:
        fx = fx[..., None]; fy = fy[..., None]; pad = ((1, 1), (1, 1), (0, 0))
    else:
        pad = ((1, 1), (1, 1))
    p = np.pad(img, pad)
    xa = np.clip(x0 + 1, 0, RES + 1); xb = np.clip(x0 + 2, 0, RES + 1)
    ya = np.clip(y0 + 1, 0, RES + 1); yb = np.clip(y0 + 2, 0, RES + 1)
    a = p[ya, xa]; b = p[ya, xb]; c = p[yb, xa]; d = p[yb, xb]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def rim(m, dx, dy, gain=1.5):
    """Liseré éclairé : bord du masque côté lumière."""
    return np.clip((m - sample(m, GX + dx, GY + dy)) * gain, 0, 1)

def ramp(stops, t):
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,))
    for (p0, c0), (p1, c1) in zip(stops[:-1], stops[1:]):
        m = (t >= p0) & (t <= p1)
        f = ((t - p0) / max(p1 - p0, 1e-6))[m][:, None]
        out[m] = np.array(c0) * (1 - f) + np.array(c1) * f
    out[t < stops[0][0]] = stops[0][1]
    out[t > stops[-1][0]] = stops[-1][1]
    return out

def over(dst_rgb, dst_a, src_rgb, src_a):
    out_a = src_a + dst_a * (1 - src_a)
    sa = src_a[..., None]; da = dst_a[..., None]; oa = np.maximum(out_a[..., None], 1e-6)
    return (src_rgb * sa + dst_rgb * da * (1 - sa)) / oa, out_a

def solid(col):
    return np.ones((RES, RES, 3)) * np.array(col)

def canvas():
    return np.zeros((RES, RES, 3)), np.zeros((RES, RES))

def diss(t, seed, start, end, scale=3.2, soft=0.13, X=None, Y=None):
    """Dissipation progressive : masque 1 -> 0 par seuil de bruit croissant (le motif se troue, s'effrite)."""
    X = GX if X is None else X; Y = GY if Y is None else Y
    n = cn(fb(seed, X, Y, scale, 3), 2.0)
    thr = -soft + (1 + 2 * soft) * smooth(start, end, t)
    return smooth(thr - soft, thr + soft, n)

def ang_spec(rng, n=6, fmin=2, fmax=11):
    spec = []
    for _ in range(n):
        f = int(rng.integers(fmin, fmax)); spec.append((f, rng.uniform(0, 2 * np.pi), rng.uniform(-1.2, 1.2), rng.uniform(0.4, 1.0) / (1 + 0.12 * f)))
    tot = sum(s[3] for s in spec)
    return [(f, p, w, a / tot) for f, p, w, a in spec]

def ang_wobble(th, spec, t, amp):
    s = 0
    for f, ph, w, a in spec:
        s = s + a * np.sin(f * th + ph + w * t * 2 * np.pi)
    return s * amp

# ---- primitives dessinées (coordonnées unitaires), sortie RES x RES
def _c(v):
    return (v + 1) * 0.5 * RES * PS

def _down(im):
    a = np.asarray(im, float) / 255
    return a.reshape(RES, PS, RES, PS).mean((1, 3))

def draw_polys(items):
    im = Image.new('L', (RES * PS, RES * PS), 0); d = ImageDraw.Draw(im)
    for pts, val in items:
        d.polygon([(_c(x), _c(y)) for x, y in pts], fill=int(round(255 * val)))
    return _down(im)

def draw_lines(items):
    """items : (x0, y0, x1, y1, largeur_unitaire, valeur)."""
    im = Image.new('L', (RES * PS, RES * PS), 0); d = ImageDraw.Draw(im)
    for x0, y0, x1, y1, w, val in items:
        d.line([(_c(x0), _c(y0)), (_c(x1), _c(y1))], fill=int(round(255 * val)), width=max(1, int(round(w * RES / 2 * PS))))
    return _down(im)

def dots(pts):
    """pts : (cx, cy, sigma, valeur, (r,g,b)) -> (alpha, rgb)."""
    A = np.zeros((RES, RES)); C = np.zeros((RES, RES, 3))
    for cx, cy, sg, v, col in pts:
        if v < 0.02:
            continue
        ix = (cx + 1) * 0.5 * RES; iy = (cy + 1) * 0.5 * RES; rad = sg * RES * 0.5 * 3.5 + 1.5
        x0 = int(max(0, ix - rad)); x1 = int(min(RES, ix + rad + 1)); y0 = int(max(0, iy - rad)); y1 = int(min(RES, iy + rad + 1))
        if x0 >= x1 or y0 >= y1:
            continue
        gx = GX[y0:y1, x0:x1]; gy = GY[y0:y1, x0:x1]
        w = v * np.exp(-((gx - cx) ** 2 + (gy - cy) ** 2) / (sg * sg))
        A[y0:y1, x0:x1] += w; C[y0:y1, x0:x1] += w[..., None] * np.array(col)
    C = C / np.maximum(A[..., None], 1e-6)
    return np.clip(A, 0, 1), C

def smoke(X, Y, t, seed, cx, cy, rx, ry, vx=0.0, vy=-0.3, scale=2.2, warp_amp=0.22, thr=0.28, gain=1.4,
          expand=0.0, light=(-0.07, -0.07)):
    """Couche de fumée volumétrique : densité + ombrage (relief éclairé), advectée et déformée."""
    env = np.exp(-(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2))
    k = 1.0 / (1.0 + expand * t)
    sx = (X - cx) * k - vx * t; sy = (Y - cy) * k - vy * t
    wx, wy = warp(sx, sy, seed + 3, warp_amp, 1.6)
    n = fb(seed, wx, wy, scale, 4)
    n2 = fb(seed, wx + light[0], wy + light[1], scale, 4)
    d = np.clip((env * (0.35 + gain * cn(n, 2.2)) - thr) * 2.2, 0, 1)
    shade = np.clip(0.5 + (n - n2) * 10, 0, 1)
    return d, shade, n

def finish(rgb, a):
    pm = rgb * a[..., None]
    pm = pm.reshape(F, 2, F, 2, 3).mean((1, 3)); a2 = a.reshape(F, 2, F, 2).mean((1, 3))
    return np.clip(pm / np.maximum(a2[..., None], 1e-6), 0, 1), np.clip(a2, 0, 1)

def edge_mask_square(px=3.0):
    i = np.arange(F) + 0.5
    d = np.minimum(i, F - i)
    m = smooth(0.5, px, d)
    return np.minimum(m[None, :], m[:, None])

def build_sheet(frames, env=(2.0, 11.5)):
    sheet = np.zeros((256, 256, 4)); em = edge_mask_square()
    for k, (rgb, a) in enumerate(frames):
        e = smooth(-0.6, env[0], k) * (1 - smooth(env[1], 15.3, k))
        a = np.clip(a, 0, 1) * em * e
        gy, gx = divmod(k, 4)
        sheet[gy * F:(gy + 1) * F, gx * F:(gx + 1) * F, :3] = np.clip(rgb, 0, 1)
        sheet[gy * F:(gy + 1) * F, gx * F:(gx + 1) * F, 3] = a
    q = (sheet * 255).round().astype(np.uint8)
    q[q[..., 3] == 0, :3] = 0
    return Image.fromarray(q, 'RGBA')

# ====================================================================== SPELL (blanc neutre, additif ; le code le teinte)
TONE = np.array((0.98, 0.96, 0.92))

def fx_spell(P):
    X, Y = GX, GY; s0 = P['seed']; rng = np.random.default_rng(s0)
    spec = ang_spec(rng, P['nwob'], 2, P['fmax'])
    sparks = [dict(ang=rng.uniform(0, 2 * np.pi), spd=rng.uniform(0.6, 1.25), delay=rng.uniform(0, 0.12),
                   life=rng.uniform(0.3, 0.6), curve=rng.uniform(-0.5, 0.5)) for _ in range(P['nsparks'])]
    embers = [dict(ang=rng.uniform(0, 2 * np.pi), r0=rng.uniform(0.15, 0.7), b=rng.uniform(0.12, 0.5), rise=rng.uniform(0.08, 0.32),
                   sway=rng.uniform(0.02, 0.07), f=rng.uniform(4, 9), ph=rng.uniform(0, 6.28), sz=rng.uniform(0.016, 0.03),
                   life=rng.uniform(0.35, 0.55)) for _ in range(P['nembers'])]
    frames = []
    for k in range(N):
        t = k / 15
        grow = 1 - (1 - smooth(0, P['gt'], t)) ** P['gp']
        wx, wy = warp(X, Y, s0 + 1, P['warp'] * (0.4 + 0.9 * t), 1.8, tx=t * 0.6)      # bord déformé par bruit
        r = np.hypot(wx, wy); th = np.arctan2(wy, wx)
        R = P['r0'] + P['rmax'] * grow; w = P['rw'] * (1 + 1.1 * t)
        rr = r + ang_wobble(th, spec, t, P['wob'] * (0.35 + 0.9 * t))
        fib = 0.5 + 0.5 * cn(fb(s0 + 9, 2.2 * np.cos(th) + t * 0.7, 2.2 * np.sin(th), 1.5, 3), 2.6)
        ring = np.exp(-((rr - R) / w) ** 2) * fib * (1 - t) ** 0.55
        if P['ring2'] > 0:
            ring += P['ring2'] * np.exp(-((rr * 1.0 - R * P['r2f']) / (w * 0.75)) ** 2) * (1 - t) ** 0.9 * smooth(0.08, 0.28, t) * (0.5 + 0.5 * fib)
        n = fb(s0 + 20, wx * 1.3, wy * 1.3, 2.4, 4)
        swirl = np.sin(P['arms'] * th + P['spin'] * r - P['dir'] * 4 * np.pi * t + 3.2 * n) * 0.5 + 0.5
        fw = smooth(0, 0.2, t) * (1 - smooth(0.55, 0.95, t))
        wisps = 0.8 * np.clip(swirl * cn(n, 2.6) * 1.5 - 0.5, 0, 1) * np.exp(-((r - R * 0.78) / 0.34) ** 2) * fw
        core = np.exp(-(r / (0.09 + 0.22 * grow)) ** 2) * (1 - smooth(0.05, 0.45, t)) * 1.2
        dm = diss(t, s0 + 50, P['d0'], 0.98)
        L = np.clip((ring * 0.95 + wisps * 0.85) * dm + core, 0, 1.3)
        rgb, a = canvas()
        # fumée en deux couches (grise neutre, additive -> sombre) : fond large, avant fin
        for (sd, sc, vy, th_, rx, am, tt) in ((s0 + 70, 2.0, -0.12, 0.95, 0.30 + 0.5 * grow, 0.60, 0.0), (s0 + 90, 4.2, -0.35, 1.0, 0.24 + 0.42 * grow, 0.46, 0.4)):
            d, sh, _n = smoke(X, Y, t, sd, 0, 0, rx, rx * 0.9, vx=0.0, vy=vy, scale=sc, warp_amp=0.2, thr=th_, expand=0.7)
            amt = am * smooth(0.04 + tt * 0.05, 0.3, t) * (1 - smooth(0.55, 1.0, t)) * (0.3 + 0.7 * dm)
            rgb, a = over(rgb, a, TONE[None, None] * (0.16 + 0.34 * sh[..., None]), d * amt)
        rgb, a = over(rgb, a, TONE[None, None] * np.clip(0.35 + 0.7 * L, 0, 1)[..., None], np.clip(L * 1.15, 0, 1))
        # braises : dérive lente, scintillement
        pts = []
        for e in embers:
            u = t - e['b']
            if u < 0:
                continue
            x = np.cos(e['ang']) * e['r0'] * (1 + 0.6 * grow) + e['sway'] * np.sin(e['f'] * t + e['ph'])
            y = np.sin(e['ang']) * e['r0'] * (1 + 0.6 * grow) - e['rise'] * u * 2
            v = smooth(0, 0.05, u) * (1 - smooth(e['life'] * 0.4, e['life'], u)) * (0.55 + 0.45 * np.sin(e['f'] * 3 * t + e['ph']))
            pts.append((x, y, e['sz'], v, TONE * 0.92))
        ea, ec = dots(pts)
        rgb, a = over(rgb, a, ec, ea * 0.9)
        # étincelles : traits qui filent
        it = []
        for s in sparks:
            u = t - s['delay']
            if u < 0 or u > s['life']:
                continue
            def pos(uu):
                d = s['spd'] * (1 - np.exp(-4.0 * uu)) * 0.95; ang = s['ang'] + s['curve'] * uu
                return np.cos(ang) * d, np.sin(ang) * d
            x1, y1 = pos(u); x0, y0 = pos(max(0, u - 0.05))
            it.append((x0, y0, x1, y1, 0.014, 1 - smooth(s['life'] * 0.45, s['life'], u)))
        sm = draw_lines(it)
        rgb, a = over(rgb, a, solid(TONE), sm * 0.95)
        frames.append(finish(rgb, a))
    return frames

# ====================================================================== FIRE
FIRE_RAMP = [(0.00, (0.20, 0.05, 0.02)), (0.30, (0.46, 0.10, 0.03)), (0.60, (0.70, 0.25, 0.05)),
             (0.85, (0.84, 0.42, 0.10)), (1.00, (0.93, 0.60, 0.22))]
SMK_RAMP = [(0.0, (0.12, 0.11, 0.11)), (0.5, (0.27, 0.25, 0.24)), (1.0, (0.48, 0.45, 0.43))]

def fx_fire(P):
    X, Y = GX, GY; s0 = P['seed']; rng = np.random.default_rng(s0)
    n = P['nt']; sp = P['spread']
    bxs = np.linspace(-sp, sp, n) + rng.uniform(-0.05, 0.05, n)
    tongues = [(float(bx), P['hmax'] * (1 - 0.55 * abs(bx) / max(sp, 0.1)) * rng.uniform(0.78, 1.1), rng.uniform(0, 6.28), P['wd'] * rng.uniform(0.8, 1.2)) for bx in bxs]
    embers = [dict(x0=rng.uniform(-sp, sp) * 1.1, b=rng.uniform(0.05, 0.65), vy=rng.uniform(0.5, 1.2), sway=rng.uniform(0.04, 0.14),
                   f=rng.uniform(4, 9), ph=rng.uniform(0, 6.28), sz=rng.uniform(0.024, 0.042), life=rng.uniform(0.3, 0.5), drift=rng.uniform(-0.25, 0.25))
              for _ in range(P['nemb'])]
    sparks = [dict(x0=rng.uniform(-sp, sp), b=rng.uniform(0.06, 0.6), ang=-np.pi / 2 + rng.uniform(-0.7, 0.7), spd=rng.uniform(0.7, 1.3), life=rng.uniform(0.15, 0.3))
              for _ in range(P['nspark'])]
    frames = []
    for k in range(N):
        t = k / 15
        grow = smooth(0, P['gt'], t); die = smooth(P['die0'], 1, t)
        base = P['base']; height = (P['h0'] + P['h1'] * grow) * (1 - 0.65 * die)
        wx, wy = warp(X, Y, s0 + 1, 0.03 + 0.05 * grow, 2.4, ty=t * 1.8)               # silhouette déformée
        inten = np.zeros_like(X)
        for bx, hs, ph, wd in tongues:
            s = (base - wy) / max(height * hs, 1e-3); sc = np.clip(s, 0, 1)
            sway = P['sway'] * np.sin(s * 4.5 - t * 8 + ph) * sc ** 1.2 + 0.04 * np.sin(s * 10 - t * 5 + 2 * ph) * sc + P['lean'] * sc ** 1.5
            w = wd * hs * (1 - sc) ** 0.8 * (0.5 + 0.5 * np.sin(np.pi * np.clip(sc * 1.25 + 0.08, 0, 1)))
            body = np.exp(-((wx - bx - sway) / np.maximum(w, 0.015)) ** 2)
            vert = smooth(-0.1, 0.04, s) * (1 - smooth(0.8, 1.03, s))
            inten += body * vert * (1.0 if hs > 0.9 * P['hmax'] else 0.75)
        nup = fb(s0 + 11, wx, wy + t * P['rise'], 2.4, 4)
        sg = np.clip((base - wy) / max(height * P['hmax'], 1e-3), 0, 1)
        inten = inten * (0.45 + 1.05 * cn(nup, 2.2)) - 0.28 * sg * (1 - cn(nup, 2.0))
        bed = np.exp(-(wx / (0.45 * (sp + 0.3))) ** 2 - ((wy - base + 0.04) / 0.17) ** 2) * (0.6 + 0.4 * grow) * (1 - 0.55 * die)
        I = np.clip((inten + bed * 0.9) / 1.35, 0, 1) * (1 - 0.3 * die)
        rgb, a = canvas()
        halo = np.exp(-(X / (0.32 + sp * 0.8)) ** 2 - ((Y - base + 0.06) / 0.22) ** 2) * 0.2 * (1 - 0.6 * die) * smooth(0, 0.15, t)
        rgb, a = over(rgb, a, solid((0.50, 0.12, 0.03)), halo)
        # fumée en couches : large et sombre derrière, volutes plus claires devant
        cy = max(-0.42, base - height * 0.95 - 0.1)
        amt = 0.28 * smooth(0.1, 0.5, t) + 0.72 * smooth(0.4, 0.9, t)
        d, sh, _n = smoke(X, Y, t, s0 + 30, P['lean'] * 2, cy, 0.36 + sp * 0.6 + 0.2 * t, 0.42, vy=-0.5, scale=2.0, warp_amp=0.25, thr=0.26, expand=0.5)
        rgb, a = over(rgb, a, ramp(SMK_RAMP, 0.15 + 0.6 * sh), d * amt * 0.8)
        rgb, a = over(rgb, a, ramp(FIRE_RAMP, I ** 0.8), np.clip(I * 1.5, 0, 1) ** 0.85)
        d2, sh2, _n = smoke(X, Y, t, s0 + 60, P['lean'] * 3, max(-0.5, cy - 0.12), 0.30 + sp * 0.5, 0.30, vx=0.05, vy=-0.8, scale=4.0, warp_amp=0.2, thr=0.34, expand=0.6)
        rgb, a = over(rgb, a, ramp(SMK_RAMP, 0.35 + 0.6 * sh2), d2 * (0.2 + 0.8 * smooth(0.3, 0.8, t)) * 0.55)
        # braises montantes
        pts = []
        for e in embers:
            u = t - e['b']
            if u < 0:
                continue
            x = e['x0'] + e['sway'] * np.sin(e['f'] * u * 2 + e['ph']) + e['drift'] * u + P['lean'] * u
            y = base - 0.1 - e['vy'] * u * 1.3 + 0.35 * u * u
            age = np.clip(u / e['life'], 0, 1)
            v = smooth(0, 0.04, u) * (1 - smooth(0.55, 1.0, age)) * (0.6 + 0.4 * np.sin(e['f'] * 4 * t + e['ph']))
            pts.append((x, y, e['sz'], v, ramp(FIRE_RAMP, np.array([0.95 - 0.55 * age]))[0]))
        ea, ec = dots(pts)
        rgb, a = over(rgb, a, ec, ea * 0.95)
        it = []
        for s in sparks:
            u = t - s['b']
            if u < 0 or u > s['life']:
                continue
            def pos(uu):
                d_ = s['spd'] * (1 - np.exp(-3.5 * uu)) * 0.8
                return s['x0'] + np.cos(s['ang']) * d_, base - 0.15 + np.sin(s['ang']) * d_ + 0.5 * uu * uu
            x1, y1 = pos(u); x0, y0 = pos(max(0, u - 0.04))
            it.append((x0, y0, x1, y1, 0.012, 1 - smooth(s['life'] * 0.4, s['life'], u)))
        sm_ = draw_lines(it)
        rgb, a = over(rgb, a, solid((0.93, 0.62, 0.24)), sm_ * 0.95)
        frames.append(finish(rgb, a))
    return frames

# ====================================================================== FROST
C_LIT = np.array((0.76, 0.84, 0.90)); C_MID = np.array((0.52, 0.63, 0.73)); C_DEEP = np.array((0.31, 0.41, 0.52))
FOG_RAMP = [(0.0, (0.26, 0.35, 0.45)), (0.5, (0.45, 0.56, 0.66)), (1.0, (0.68, 0.77, 0.84))]

def ice_poly(cx, cy, ang, length, width, skew=0.0):
    ca, sa = np.cos(ang), np.sin(ang); L, W = length / 2, width / 2
    loc = [(-L, .1 * W), (-L * .5, -W * (.95 + skew)), (L * .35, -W * .85), (L, -.1 * W), (L * .3, W * .9), (-L * .45, W * (1 - skew))]
    return [(cx + lx * ca - ly * sa, cy + lx * sa + ly * ca) for lx, ly in loc]

def spike_poly(cx, cy, ang, length, width):
    ca, sa = np.cos(ang), np.sin(ang)
    loc = [(0, -width / 2), (length, 0), (0, width / 2)]
    return [(cx + lx * ca - ly * sa, cy + lx * sa + ly * ca) for lx, ly in loc]

def fx_frost(P):
    X, Y = GX, GY; s0 = P['seed']; rng = np.random.default_rng(s0)
    nb = P['nb']; cone = P['cone']; d0 = P['dir']
    burst = []
    for i in range(nb):
        ang = d0 + (-cone + 2 * cone * (i + 0.5) / nb) + rng.uniform(-0.18, 0.18) if cone < 3 else 2 * np.pi * i / nb + rng.uniform(-0.3, 0.3)
        burst.append(dict(ang=ang, tip=rng.uniform(*P['tiprange']), W=rng.uniform(*P['wrange']), delay=rng.uniform(0, 0.15), skew=rng.uniform(-0.25, 0.25), root=rng.uniform(0.03, 0.12)))
    shards = [dict(ang=d0 + rng.uniform(-cone, cone) if cone < 3 else rng.uniform(0, 2 * np.pi), spd=rng.uniform(0.75, 1.1), L=rng.uniform(0.12, 0.26), W=rng.uniform(0.04, 0.08),
                   spin=rng.uniform(-2.5, 2.5), delay=rng.uniform(0.05, 0.25), skew=rng.uniform(-0.25, 0.25)) for _ in range(P['nsh'])]
    spikes = [dict(ang=2 * np.pi * i / P['nspk'] + rng.uniform(-0.1, 0.1), L=rng.uniform(0.08, 0.2), W=rng.uniform(0.04, 0.08), rad=rng.uniform(0.35, 0.8), delay=rng.uniform(0.1, 0.45)) for i in range(P['nspk'])]
    dust = [(rng.uniform(0, 2 * np.pi) if cone >= 3 else d0 + rng.uniform(-cone, cone), rng.uniform(0.5, 1.1), rng.uniform(0.012, 0.024), rng.uniform(0, 6.28)) for _ in range(P['ndust'])]
    glints = [(rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8), rng.uniform(0.02, 0.05), rng.uniform(0, 6.28), rng.uniform(0.1, 0.5)) for _ in range(P['nglint'])]
    frames = []
    for k in range(N):
        t = k / 15
        grow = 1 - (1 - smooth(0, P['gt'], t)) ** 2
        dm = diss(t, s0 + 40, P['d0'], 0.97, scale=4.0)
        rgb, a = canvas()
        # brume froide en deux couches (rampante + montante)
        for (sd, sc, vy, rx, am, th_) in ((s0 + 60, 2.0, -0.10, 0.25 + 0.55 * grow, 0.62, 0.22), (s0 + 80, 4.0, -0.30, 0.20 + 0.40 * grow, 0.45, 0.30)):
            d, sh, _n = smoke(X, Y, t, sd, 0, 0.08, rx * P['fogx'], rx * 0.8, vy=vy, scale=sc, warp_amp=0.22, thr=th_, expand=0.5)
            amt = am * smooth(0.02, 0.2, t) * (1 - 0.65 * smooth(0.55, 1.0, t))
            rgb, a = over(rgb, a, ramp(FOG_RAMP, 0.15 + 0.7 * sh), d * amt)
        # pointes de givre au sol (couronne dentelée)
        it = []
        for s in spikes:
            g = smooth(s['delay'], s['delay'] + 0.35, t)
            if g > 0.02:
                it.append((spike_poly(np.cos(s['ang']) * s['rad'] * grow, np.sin(s['ang']) * s['rad'] * grow * 0.9, s['ang'], s['L'] * g, s['W']), 0.85))
        sp_m = draw_polys(it) * dm
        rgb, a = over(rgb, a, solid(C_MID * 0.9), sp_m * 0.8)
        # cristaux (composés puis bord déformé par bruit)
        cra = np.zeros((RES, RES)); crc = np.zeros((RES, RES, 3))
        crc, cra = canvas()
        for c in burst:
            g = smooth(c['delay'], c['delay'] + 0.45, t)
            tip = c['tip'] * g * (1 - 0.25 * smooth(0.6, 1, t))
            if tip - c['root'] < 0.05:
                continue
            ln = tip - c['root']; mid = c['root'] + ln / 2
            cx, cy = np.cos(c['ang']) * mid, np.sin(c['ang']) * mid
            outer = draw_polys([(ice_poly(cx, cy, c['ang'], ln, c['W'], c['skew']), 1.0)])
            off = c['W'] * 0.28
            half = draw_polys([(ice_poly(cx - np.sin(c['ang']) * off, cy + np.cos(c['ang']) * off, c['ang'], ln * 0.9, c['W'] * 0.45, c['skew']), 1.0)])
            lit = 0.5 + 0.5 * np.cos(c['ang'] + 2.3)
            fa = C_DEEP * (1 - lit) + C_MID * lit; fbc = C_MID * (1 - lit) + C_LIT * lit
            col = fa[None, None] * (1 - half[..., None]) + fbc[None, None] * half[..., None]
            col = col * (1 - 0.18 * np.clip(fb(s0 + 7, X * 2, Y * 2, 3, 3) - 0.4, 0, 1)[..., None])   # givre / impuretés
            crc, cra = over(crc, cra, col, outer * 0.97)
        for c in shards:
            g = smooth(c['delay'], c['delay'] + 0.6, t)
            dd = 0.42 + c['spd'] * g * 0.5
            ln = c['L'] * smooth(0, 0.2, t) * (1 - 0.5 * smooth(0.62, 1, t))
            if ln < 0.03:
                continue
            a2 = c['ang'] + c['spin'] * t; cx, cy = np.cos(c['ang']) * dd, np.sin(c['ang']) * dd
            outer = draw_polys([(ice_poly(cx, cy, a2, ln, c['W'], c['skew']), 1.0)])
            half = draw_polys([(ice_poly(cx - np.sin(a2) * c['W'] * .25, cy + np.cos(a2) * c['W'] * .25, a2, ln * .85, c['W'] * .45, c['skew']), 1.0)])
            col = C_MID[None, None] * (1 - half[..., None]) + C_LIT[None, None] * half[..., None]
            crc, cra = over(crc, cra, col, outer * 0.95 * smooth(0.05, 0.2, t))
        jx, jy = warp(X, Y, s0 + 90, 0.018 + 0.012 * t, 7.0)
        cra2 = sample(cra, jx, jy) * dm; crc2 = sample(crc * cra[..., None], jx, jy) / np.maximum(sample(cra, jx, jy)[..., None], 1e-6)
        lit_e = rim(cra2, -0.03, -0.03, 2.0)
        crc2 = np.clip(crc2 + lit_e[..., None] * 0.28, 0, 1)
        rgb, a = over(rgb, a, crc2, cra2 * (1 - 0.3 * smooth(0.6, 1, t)))
        # poussière de glace et éclats de lumière (croix)
        pts = []
        for ang, spd, sz, ph in dust:
            dd = (0.1 + spd * grow * 0.85); u = np.cos(ang * 3 + t * 4 + ph)
            pts.append((np.cos(ang) * dd, np.sin(ang) * dd - 0.12 * t, sz, smooth(0.05, 0.25, t) * (1 - smooth(0.55, 0.95, t)) * (0.6 + 0.4 * u), C_LIT))
        da, dc = dots(pts)
        rgb, a = over(rgb, a, dc, da * 0.85)
        it = []
        for gx_, gy_, gl, ph, tb in glints:
            v = np.clip(np.sin((t - tb) * 9 + ph), 0, 1) * smooth(tb - 0.05, tb + 0.05, t) * (1 - smooth(0.7, 1.0, t))
            if v > 0.1:
                it += [(gx_ - gl, gy_, gx_ + gl, gy_, 0.011, v), (gx_, gy_ - gl, gx_, gy_ + gl, 0.011, v)]
        rgb, a = over(rgb, a, solid((0.9, 0.95, 0.98)), draw_lines(it) * dm * 0.9)
        frames.append(finish(rgb, a))
    return frames

# ====================================================================== SHADOW
SHADOW_RAMP = [(0.0, (0.05, 0.03, 0.08)), (0.45, (0.17, 0.10, 0.25)), (0.8, (0.31, 0.21, 0.42)), (1.0, (0.45, 0.34, 0.56))]
HAZE_RAMP = [(0.0, (0.04, 0.02, 0.07)), (0.5, (0.11, 0.06, 0.17)), (1.0, (0.23, 0.14, 0.33))]

def spiral(a0, turns, r0, r1, phase, n=48, jitter=None):
    s = np.linspace(0, 1, n)
    ang = a0 + phase + turns * 2 * np.pi * s
    rr = r0 + (r1 - r0) * s
    if jitter is not None:
        rr = rr * (1 + jitter * np.sin(s * 17 + a0))
    return np.stack([np.cos(ang) * rr, np.sin(ang) * rr], -1)

def ribbon_items(pts, w0, w1, val=1.0):
    items = []; n = len(pts)
    for i in range(n - 1):
        w = w1 + (w0 - w1) * (1 - i / (n - 1)) ** 0.6
        items.append((pts[i, 0], pts[i, 1], pts[i + 1, 0], pts[i + 1, 1], w, val * (1 - 0.35 * i / n)))
    return items

def fx_shadow(P):
    X, Y = GX, GY; s0 = P['seed']; rng = np.random.default_rng(s0)
    arms = [(rng.uniform(0, 6.28), rng.uniform(*P['turns']), rng.uniform(0.7, 1.0), rng.uniform(0.7, 1.15)) for _ in range(P['narms'])]
    fils = [(rng.uniform(0, 6.28), rng.uniform(1.0, 2.2) * P['fturn'], rng.uniform(0.5, 0.98), rng.uniform(0, 6.28)) for _ in range(P['nfil'])]
    motes = [dict(ang=rng.uniform(0, 6.28), r0=rng.uniform(0.1, 0.75), b=rng.uniform(0.1, 0.55), rise=rng.uniform(0.05, 0.3), sz=rng.uniform(0.016, 0.03), f=rng.uniform(3, 8),
                  ph=rng.uniform(0, 6.28), life=rng.uniform(0.35, 0.55)) for _ in range(P['nmote'])]
    sparks = [dict(ang=rng.uniform(0, 6.28), spd=rng.uniform(0.5, 1.0), delay=rng.uniform(0.05, 0.3), life=rng.uniform(0.2, 0.4), curve=rng.uniform(-1.2, 1.2)) for _ in range(P['nspark'])]
    frames = []
    for k in range(N):
        t = k / 15
        grow = smooth(0, P['gt'], t); recede = smooth(0.62, 1.0, t)
        R = P['r0'] + P['rmax'] * grow - 0.28 * recede
        dm = diss(t, s0 + 40, P['d0'], 0.98, scale=3.5)
        rgb, a = canvas()
        # brume violette en deux couches
        for (sd, sc, vy, rx, am, th_) in ((s0 + 60, 1.8, -0.06, 0.3 + 0.6 * grow, 0.7, 0.2), (s0 + 80, 3.6, -0.22, 0.24 + 0.46 * grow, 0.5, 0.3)):
            d, sh, _n = smoke(X, Y, t, sd, 0, 0, rx, rx, vy=vy, scale=sc, warp_amp=0.25, thr=th_, expand=0.6)
            rgb, a = over(rgb, a, ramp(HAZE_RAMP, 0.1 + 0.8 * sh), d * am * smooth(0, 0.2, t) * (0.25 + 0.75 * dm))
        # vrilles principales + filaments (rubans effilés), bord bruité par déformation d'image
        its = []; itf = []
        for j, (a0, turns, rm, wm) in enumerate(arms):
            pts = spiral(a0 * P['rot'], turns * (0.55 + 0.45 * grow), 0.05, R * rm * 0.98, phase=P['dir'] * t * 3.2 + 0.3 * np.sin(t * 6 + j), jitter=0.06)
            its += ribbon_items(pts, P['w0'] * wm * (0.4 + 0.6 * grow), 0.012)
        for (a0, turns, rm, ph) in fils:
            pts = spiral(a0, turns * (0.5 + 0.5 * grow), 0.08, R * rm * 1.02, phase=-P['dir'] * t * 2.0 + ph * 0.1, jitter=0.1)
            itf += ribbon_items(pts, 0.022, 0.006, 0.8)
        m_main = draw_lines(its); m_fil = draw_lines(itf)
        jx, jy = warp(X, Y, s0 + 90, 0.02 + 0.03 * t, 5.0, ty=t * 0.5)
        m_main = sample(m_main, jx, jy) * dm * (1 - 0.3 * recede); m_fil = sample(m_fil, jx, jy) * dm
        mm = np.clip(m_main * (0.75 + 0.5 * fb(s0 + 15, X, Y, 4, 3)), 0, 1)
        rgb, a = over(rgb, a, ramp(SHADOW_RAMP, np.clip(0.3 + 0.35 * m_main, 0, 1)), np.clip(m_fil * 0.75, 0, 1))
        rgb, a = over(rgb, a, ramp(SHADOW_RAMP, np.clip(0.15 + 0.4 * fb(s0 + 3, X, Y, 4, 3), 0, 1)), mm * 0.97)
        lit = rim(mm, -0.035, -0.035, 2.2) * 0.9
        rgb, a = over(rgb, a, solid((0.45, 0.34, 0.56)), lit)
        # cœur sombre avec liseré, bord ondulé
        r = np.hypot(*warp(X, Y, s0 + 33, 0.03, 3.0, tx=t * 0.7))
        coreR = P['core'] * (0.7 + 0.5 * grow) * (1 - 0.5 * recede)
        core_m = 1 - smooth(coreR * 0.8, coreR, r)
        rgb, a = over(rgb, a, solid((0.04, 0.02, 0.07)), core_m * 0.95 * smooth(0, 0.15, t))
        rimc = np.exp(-((r - coreR * 1.05) / 0.025) ** 2) * smooth(0, 0.2, t) * (1 - recede)
        rgb, a = over(rgb, a, solid((0.38, 0.27, 0.50)), rimc * 0.7)
        # lucioles / braises d'ombre et étincelles
        pts = []
        for e in motes:
            u = t - e['b']
            if u < 0:
                continue
            x = np.cos(e['ang']) * e['r0'] * (1 + 0.4 * grow) + 0.05 * np.sin(e['f'] * u * 2 + e['ph']); y = np.sin(e['ang']) * e['r0'] * (1 + 0.4 * grow) - e['rise'] * u * 2
            v = smooth(0, 0.05, u) * (1 - smooth(e['life'] * 0.4, e['life'], u)) * (0.55 + 0.45 * np.sin(e['f'] * 3 * t + e['ph']))
            pts.append((x, y, e['sz'], v, (0.55, 0.42, 0.68)))
        ea, ec = dots(pts)
        rgb, a = over(rgb, a, ec, ea * 0.9)
        it = []
        for s in sparks:
            u = t - s['delay']
            if u < 0 or u > s['life']:
                continue
            def pos(uu):
                d_ = s['spd'] * (1 - np.exp(-3.5 * uu)) * 0.9; ang = s['ang'] + s['curve'] * uu
                return np.cos(ang) * d_, np.sin(ang) * d_
            x1, y1 = pos(u); x0, y0 = pos(max(0, u - 0.06))
            it.append((x0, y0, x1, y1, 0.013, 1 - smooth(s['life'] * 0.4, s['life'], u)))
        rgb, a = over(rgb, a, solid((0.58, 0.46, 0.72)), draw_lines(it) * 0.9)
        frames.append(finish(rgb, a))
    return frames

# ====================================================================== GRISOU
GAS_RAMP = [(0.0, (0.22, 0.25, 0.09)), (0.5, (0.40, 0.43, 0.16)), (1.0, (0.58, 0.58, 0.25))]
BLAST_RAMP = [(0.0, (0.30, 0.09, 0.03)), (0.5, (0.58, 0.26, 0.07)), (1.0, (0.78, 0.45, 0.15))]
GSMK_RAMP = [(0.0, (0.10, 0.09, 0.08)), (0.5, (0.22, 0.20, 0.18)), (1.0, (0.40, 0.36, 0.32))]

def fx_grisou(P):
    X, Y = GX, GY; s0 = P['seed']; rng = np.random.default_rng(s0)
    src = P['sources']        # (x, y, t0, vitesse du front)
    embers = [dict(ang=rng.uniform(0, 6.28), spd=rng.uniform(0.5, 1.0), b=P['eb0'] + rng.uniform(0, 0.25), sz=rng.uniform(0.022, 0.04), rise=rng.uniform(0.1, 0.4),
                   f=rng.uniform(4, 9), ph=rng.uniform(0, 6.28), life=rng.uniform(0.3, 0.55)) for _ in range(P['nemb'])]
    sparks = [dict(ang=rng.uniform(0, 6.28), spd=rng.uniform(0.7, 1.3), b=P['eb0'] + rng.uniform(0, 0.2), life=rng.uniform(0.15, 0.3)) for _ in range(P['nspark'])]
    frames = []
    for k in range(N):
        t = k / 15
        gas_grow = smooth(0, P['gt'], t)
        # front de flamme : max sur les sources de (temps écoulé * vitesse - distance)
        fr = np.full_like(X, -9.0)
        for sx_, sy_, t0, v in src:
            fr = np.maximum(fr, (t - t0) * v - np.hypot((X - sx_) / P['ax'], (Y - sy_) / P['ay']))
        wx, wy = warp(X, Y, s0 + 1, 0.05, 2.0, tx=t * 0.5)
        frw = np.full_like(X, -9.0)
        for sx_, sy_, t0, v in src:
            frw = np.maximum(frw, (t - t0) * v - np.hypot((wx - sx_) / P['ax'], (wy - sy_) / P['ay']))
        frw = frw + 0.15 * (fb(s0 + 9, wx * 2.2, wy * 2.2 + t, 1.0, 3) - 0.5) * 2
        fr = frw
        rgb, a = canvas()
        # nuage de gaz : enveloppe + billows
        envs = np.zeros_like(X)
        for sx_, sy_, t0, v in src:
            envs = np.maximum(envs, np.exp(-(((X - sx_) / (P['gx'] * (0.3 + 0.7 * gas_grow))) ** 2 + ((Y - sy_) / (P['gy'] * (0.3 + 0.7 * gas_grow))) ** 2)))
        n1 = fb(s0 + 2, wx * 1.3 + t * 0.15, wy * 1.3, 2.6, 4); n1b = fb(s0 + 2, wx * 1.3 + t * 0.15 - 0.06, wy * 1.3 - 0.06, 2.6, 4)
        gas = np.clip((envs * (0.35 + 1.4 * cn(n1, 2.2)) - 0.3) * 1.5, 0, 1)
        unburnt = 1 - smooth(-0.04, 0.05, fr)
        sh = np.clip(0.5 + (n1 - n1b) * 10, 0, 1)
        rgb, a = over(rgb, a, ramp(GAS_RAMP, 0.1 + 0.85 * sh), gas * unburnt * 0.9 * smooth(0, 0.12, t))
        # fumée : zone brûlée qui gonfle et monte (deux couches)
        burnt = smooth(0.12, 0.55, fr)
        for (sd, sc, vy, am, th_) in ((s0 + 20, 2.0, -0.35, 0.85, 0.22), (s0 + 40, 4.0, -0.6, 0.55, 0.30)):
            d, shs, _n = smoke(X, Y, t, sd, P['smx'], P['smy'] - 0.1 * t, P['gx'] * 1.15, P['gy'] * 1.4, vy=vy, scale=sc, warp_amp=0.25, thr=th_, expand=0.7)
            rgb, a = over(rgb, a, ramp(GSMK_RAMP, 0.1 + 0.85 * shs), d * burnt * am * (1 - 0.3 * smooth(0.8, 1, t)))
        # boule de feu : bande derrière le front, déchiquetée par le bruit
        band = smooth(-0.02, 0.06, fr) * (1 - smooth(0.14, 0.50, fr))
        nf = fb(s0 + 8, wx * 1.6, wy * 1.6 + t * 0.8, 2.4, 4)
        gas_pocket = np.clip(envs * 1.25, 0, 1)
        fire = np.clip(band * gas_pocket * (0.05 + 1.35 * cn(nf, 3.6)) - 0.1, 0, 1)
        fire_c = np.exp(-(np.hypot(X - P['smx'], Y - P['smy']) / 0.2) ** 2) * smooth(0.0, 0.3, fr.max() * 0 + (t - src[0][2]) * 2) * (1 - smooth(0.5, 0.8, t))
        fire = np.clip(fire + 0.25 * fire_c * band.max() * (0.4 + 0.8 * cn(nf, 3.0)), 0, 1)
        rgb, a = over(rgb, a, ramp(BLAST_RAMP, np.clip(0.05 + fire * 0.95, 0, 1)), np.clip(fire * 1.2, 0, 1) * 0.95)
        # onde de choc : anneau fin au front, bord bruité
        shock = np.exp(-((fr - 0.02) / 0.028) ** 2) * smooth(-0.02, 0.05, fr) * (1 - smooth(0.2, 0.6, t)) * (0.4 + 0.6 * cn(nf))
        rgb, a = over(rgb, a, solid((0.62, 0.50, 0.38)), shock * 0.55 * (gas_pocket > 0.05))
        # braises et étincelles lancées par l'explosion
        pts = []
        for e in embers:
            u = t - e['b']
            if u < 0:
                continue
            d_ = e['spd'] * (1 - np.exp(-3.0 * u)) * 0.85
            x = P['smx'] + np.cos(e['ang']) * d_ * P['gx'] / 0.45 + 0.03 * np.sin(e['f'] * u * 2 + e['ph']); y = P['smy'] + np.sin(e['ang']) * d_ * P['gy'] / 0.45 - e['rise'] * u
            age = np.clip(u / e['life'], 0, 1)
            v = smooth(0, 0.03, u) * (1 - smooth(0.5, 1, age)) * (0.6 + 0.4 * np.sin(e['f'] * 4 * t + e['ph']))
            pts.append((x, y, e['sz'], v, ramp(BLAST_RAMP, np.array([0.95 - 0.6 * age]))[0]))
        ea, ec = dots(pts)
        rgb, a = over(rgb, a, ec, ea * 0.95)
        it = []
        for s in sparks:
            u = t - s['b']
            if u < 0 or u > s['life']:
                continue
            def pos(uu):
                d_ = s['spd'] * (1 - np.exp(-4 * uu)) * 0.8
                return P['smx'] + np.cos(s['ang']) * d_, P['smy'] + np.sin(s['ang']) * d_ + 0.4 * uu * uu
            x1, y1 = pos(u); x0, y0 = pos(max(0, u - 0.04))
            it.append((x0, y0, x1, y1, 0.012, 1 - smooth(s['life'] * 0.4, s['life'], u)))
        rgb, a = over(rgb, a, solid((0.86, 0.52, 0.18)), draw_lines(it) * 0.95)
        frames.append(finish(rgb, a))
    return frames

# ====================================================================== BLOOD
BLOOD_RAMP = [(0.0, (0.20, 0.02, 0.02)), (0.5, (0x5a / 255, 0x09 / 255, 0x09 / 255)), (0.85, (0.46, 0.07, 0.06)), (1.0, (0.56, 0.11, 0.08))]
MIST_RAMP = [(0.0, (0.16, 0.02, 0.02)), (1.0, (0.36, 0.06, 0.05))]

def droplet_poly(cx, cy, ang, length, width):
    ca, sa = np.cos(ang), np.sin(ang); pts = []
    for i in range(11):
        ph = -np.pi / 2 + np.pi * i / 10
        pts.append((length * 0.25 + np.cos(ph) * width / 2, np.sin(ph) * width / 2))
    pts.append((-length * 0.75, 0))
    return [(cx + lx * ca - ly * sa, cy + lx * sa + ly * ca) for lx, ly in pts]

def fx_blood(P):
    X, Y = GX, GY; s0 = P['seed']; rng = np.random.default_rng(s0)
    dr, cone = P['dir'], P['cone']; c0 = P['c0']
    def rang_(w=1.0):
        return dr + rng.uniform(-cone, cone) * w if cone < 3 else rng.uniform(0, 2 * np.pi)
    drops = [dict(ang=rang_(), spd=rng.uniform(0.55, 1.1), size=rng.uniform(0.05, 0.10), delay=rng.uniform(0, 0.1), curve=rng.uniform(-0.2, 0.2), grav=rng.uniform(0, 0.25)) for _ in range(P['nd'])]
    fine = [(rang_(1.2), rng.uniform(0.4, 1.15), rng.uniform(0.012, 0.02), rng.uniform(0, 0.25)) for _ in range(P['nfine'])]
    fall = [dict(x0=rng.uniform(-0.45, 0.45) + c0[0], y0=rng.uniform(-0.3, 0.2) + c0[1], b=rng.uniform(0.3, 0.7), sz=rng.uniform(0.02, 0.035), g=rng.uniform(0.6, 1.2), life=rng.uniform(0.25, 0.4)) for _ in range(P['nfall'])]
    fils = [rang_() for _ in range(P['nfil'])]
    spec = ang_spec(rng, 6, 3, 12)
    frames = []
    for k in range(N):
        t = k / 15
        burst = 1 - (1 - smooth(0, 0.33, t)) ** 2; late = smooth(0.5, 1, t)
        wx0, wy0 = warp(X, Y, s0 + 1, 0.03 + 0.05 * burst, 3.0)
        wx = wx0 - c0[0]; wy = wy0 - c0[1]
        r = np.hypot(wx, wy); th = np.arctan2(wy, wx)
        dm = diss(t, s0 + 40, P['d0'], 0.97, scale=4.5)
        rgb, a = canvas()
        # brume de fines gouttelettes (aérosol) en deux couches
        for (sd, sc, vy, rx, am, th_) in ((s0 + 60, 2.2, -0.05, 0.22 + 0.5 * burst, 0.34, 0.30), (s0 + 80, 4.2, -0.12, 0.18 + 0.38 * burst, 0.26, 0.36)):
            d, sh, _n = smoke(X, Y, t, sd, c0[0] * 0.5, c0[1] * 0.5, rx * P['mistx'], rx * 0.9, vy=vy, scale=sc, warp_amp=0.22, thr=th_, expand=0.5)
            rgb, a = over(rgb, a, ramp(MIST_RAMP, 0.1 + 0.85 * sh), d * am * smooth(0.02, 0.2, t) * (1 - 0.85 * smooth(0.45, 1.0, t)))
        # gerbe centrale lobée + filaments
        lump = ang_wobble(th, spec, 0, 0.16 + 0.1 * burst) + 0.25 * (fb(s0 + 9, wx0, wy0, 3.0, 3) - 0.5)
        Rc = 0.08 + 0.36 * burst
        mass = np.clip(1 - smooth(Rc * 0.5, Rc * (1 + lump), r), 0, 1) * dm
        fil = np.zeros_like(r)
        for i, ang in enumerate(fils):
            u = wx * np.cos(ang) + wy * np.sin(ang); v = -wx * np.sin(ang) + wy * np.cos(ang)
            Lt = (0.35 + 0.45 * (0.5 + 0.5 * np.sin(i * 1.7))) * burst
            along = smooth(0.02, 0.1, u) * (1 - smooth(Lt * 0.65, Lt, u))
            taper = 0.035 * (1 - np.clip(u / max(Lt, 1e-3), 0, 1)) ** 0.8 + 0.004
            fil = np.maximum(fil, np.exp(-(v / taper) ** 2) * along)
        fil *= (1 - 0.85 * late) * dm
        ma = np.clip(mass * 0.97 + fil * 0.9, 0, 1)
        nvar = fb(s0 + 12, X, Y, 4, 3)
        col = ramp(BLOOD_RAMP, np.clip(0.36 + 0.4 * ma + 0.45 * (nvar - 0.5) + 0.12, 0, 1))
        rgb, a = over(rgb, a, col, ma * (1 - 0.3 * late))
        gl = rim(ma, -0.03, -0.035, 2.0) * (1 - late) * 0.7
        rgb, a = over(rgb, a, solid((0.62, 0.16, 0.13)), gl * (ma > 0.3))
        # gouttes en forme de goutte + traînée de mouvement
        polys = []; trl = []
        for d_ in drops:
            tt = smooth(d_['delay'], 1.0, t)
            def posd(q):
                dist = 0.06 + d_['spd'] * (1 - (1 - q) ** 1.7) * 0.86; ang = d_['ang'] + d_['curve'] * q
                return c0[0] + np.cos(ang) * dist, c0[1] + np.sin(ang) * dist + d_['grav'] * q * q
            cx, cy = posd(tt); px_, py_ = posd(max(0, tt - 0.2))
            ang = d_['ang'] + d_['curve'] * tt; sz = d_['size'] * (1 - 0.3 * late)
            polys.append((droplet_poly(cx, cy, ang, sz * 2.4, sz * 1.3), 1.0))
            trl.append((px_, py_, cx, cy, sz * 0.5, 0.8))
        dm_ = draw_polys(polys); tm_ = draw_lines(trl)
        dfade = (1 - smooth(0.62, 1.0, t)) * smooth(0, 0.1, t)
        rgb, a = over(rgb, a, solid(BLOOD_RAMP[1][1]), tm_ * dfade * 0.7)
        rgb, a = over(rgb, a, solid(np.clip(np.array(BLOOD_RAMP[1][1]) + (0.05, 0.005, 0.0), 0, 1)), dm_ * 0.97 * dfade)
        rgb, a = over(rgb, a, solid((0.60, 0.17, 0.14)), rim(dm_, -0.02, -0.02, 2.0) * dfade * 0.5)
        # fin crachin ("braises" de sang) et gouttes qui retombent
        pts = []
        for ang, spd, sz, dl in fine:
            q = np.clip(t - dl, 0, 1); dd = 0.08 + spd * (1 - (1 - q) ** 1.7) * 0.85
            v = smooth(0.04 + dl, 0.2 + dl, t) * (1 - smooth(0.55, 0.95, t))
            pts.append((c0[0] + np.cos(ang) * dd, c0[1] + np.sin(ang) * dd + 0.12 * q * q, sz, v, BLOOD_RAMP[2][1]))
        for f_ in fall:
            u = t - f_['b']
            if u < 0 or u > f_['life']:
                continue
            pts.append((f_['x0'], f_['y0'] + f_['g'] * u * u * 2.0, f_['sz'], 1 - smooth(f_['life'] * 0.5, f_['life'], u), BLOOD_RAMP[2][1]))
        fa, fc = dots(pts)
        rgb, a = over(rgb, a, fc, fa * 0.9)
        frames.append(finish(rgb, a))
    return frames

# ====================================================================== TRAÎNÉES 128x32
STEEL_RAMP = [(0, (0.46, 0.49, 0.54)), (0.55, (0.74, 0.77, 0.81)), (1, (0.91, 0.92, 0.95))]
TFIRE_RAMP = FIRE_RAMP
TFROST_RAMP = [(0.0, (0.34, 0.43, 0.52)), (0.5, (0.58, 0.68, 0.77)), (1.0, (0.84, 0.90, 0.94))]

def fx_trail(kind, P):
    s0 = P['seed']; rng = np.random.default_rng(s0)
    W2, H2 = 256, 64
    yy, xx = np.mgrid[0:H2, 0:W2] + 0.5
    u = xx / W2; v = yy / H2 * 2 - 1
    cl = P['curve'] * np.sin(u * P['cf'] * np.pi + P['cph']) * (0.3 + u)
    e = (fba(s0 + 1, u, v, 7, 5, 3) - 0.5) * 2
    vv = v - cl + P['fray'] * e * (0.15 + 1.2 * u ** 1.2)                      # bord de queue déchiré
    width = P['w0'] * (1 - P['taper'] * u ** P['tp'])
    prof = np.clip(1 - (vv / np.maximum(width, 0.05)) ** 2, 0, 1) ** P['pp']
    lon = (1 - smooth(0.02, P['len'], u)) ** P['lp']
    head = smooth(0.0, 0.035, u)
    fib = cn(fba(s0 + 2, u, v, P['fibx'], P['fiby'], 3), 3.0)                     # fibres allongées
    fib2 = cn(fba(s0 + 6, u, v, P['fibx'] * 1.7, P['fiby'] * 1.8, 3), 3.0)
    strands = (0.40 + 0.75 * fib) * (0.7 + 0.5 * fib2)
    tn = cn(fba(s0 + 3, u, v, 9, 20, 3), 2.8)
    thr = 0.04 + 0.78 * smooth(0.22, 1.0, u) ** 1.1
    torn = smooth(thr - 0.14, thr + 0.14, tn)
    torn = 1 - (1 - torn) * smooth(0.18, 0.55, u)                                 # la queue se désagrège en fibres
    cut = np.ones_like(u)
    if P['gaps'] > 0:
        gp = np.sin((u * P['gaps'] + 0.4 * fba(s0 + 4, u, v, 2, 3, 2)) * 2 * np.pi)
        cut = smooth(-0.55, -0.1, gp) * 0.85 + 0.15 * smooth(0.0, 0.3, u) * 0 + 0.15
        cut = np.clip(cut + (1 - smooth(0.0, 0.2, u)), 0, 1)
    body = prof * lon * head * strands * torn * cut
    core = np.exp(-((v - cl) / 0.2) ** 2) * (1 - smooth(0.15, 0.85, u)) * head
    if kind == 'steel':
        I = np.clip(body * 0.85 + core * 0.55 * lon, 0, 1)
        rgb = ramp(STEEL_RAMP, I * (0.85 + 0.3 * fib)); a = np.clip(I * 1.1, 0, 1)
    elif kind == 'fire':
        I = np.clip(body * (0.55 + 0.7 * cn(fba(s0 + 8, u, v, 4, 10, 3), 2.5)) + core * 0.4 * lon, 0, 1)
        rgb = ramp(TFIRE_RAMP, I ** 0.85); a = np.clip(I * 1.3, 0, 1)
        smk = prof * smooth(0.5, 1.0, u) * fib2 * 0.25 * lon
        rgb, a = over(np.ones_like(rgb) * np.array((0.2, 0.18, 0.17)), smk, rgb, a)
    elif kind == 'frost':
        gl = cn(fba(s0 + 8, u, v, 12, 24, 2), 3.2)
        I = np.clip(body * (0.65 + 0.5 * gl) + core * 0.35 * lon, 0, 1)
        rgb = ramp(TFROST_RAMP, I); a = np.clip(I * 1.1, 0, 1)
    else:
        sw = np.sin((v - cl) * 6 + u * 14 + fba(s0 + 8, u, v, 3, 4, 2) * 5) * 0.5 + 0.5
        I = np.clip(body * (0.45 + 0.7 * sw ** 2) + core * 0.3 * lon, 0, 1)
        rgb = ramp(SHADOW_RAMP[1:], np.clip(I * 1.25, 0, 1)); a = np.clip(body * 1.15 + core * 0.4 * lon, 0, 1)
    rgb = rgb.reshape(32, 2, 128, 2, 3).mean((1, 3)); a = a.reshape(32, 2, 128, 2).mean((1, 3))
    u1 = (np.arange(128) + 0.5) / 128
    # grain (par pixel final), croissant vers la queue ; éclats détachés
    g = rng.random((32, 128))
    a = np.clip(a * (1 + P['grain'] * (0.25 + 1.0 * u1[None, :]) * (g - 0.5) * 2), 0, 1)
    sp = np.zeros((32, 128))
    for _ in range(P['nspeck']):
        sx = int(rng.integers(8, 118)); sy = int(rng.integers(5, 27)); w = rng.uniform(0.3, 0.8)
        sp[sy, sx] = max(sp[sy, sx], w * (1 - smooth(0.2, 0.95, sx / 128)))
    prox = np.zeros_like(a)
    for dy in (-3, -2, -1, 0, 1, 2, 3):
        prox = np.maximum(prox, (np.abs(np.roll(a, dy, 0)) > 0.02).astype(float))
    SPK = {'steel': (0.88, 0.90, 0.93), 'fire': (0.93, 0.60, 0.22), 'frost': (0.85, 0.92, 0.96), 'shadow': (0.52, 0.40, 0.64)}[kind]
    spa = np.clip(sp * prox * 0.8, 0, 1)
    rgb, a = over(rgb, a, np.ones_like(rgb) * np.array(SPK), spa)
    vm = smooth(0.5, 3.0, np.minimum(np.arange(32) + 0.5, 32 - np.arange(32) - 0.5)); vm[0] = vm[-1] = 0
    a = a * vm[:, None]; a[:, -1] = 0; a[:, -2] *= 0.4
    out = np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)])
    q = (out * 255).round().astype(np.uint8); q[q[..., 3] == 0, :3] = 0
    return Image.fromarray(q, 'RGBA')

# ====================================================================== paramètres des variantes
PARAMS = {
 'spell': {
  'main': dict(seed=7, nsparks=18, nembers=16, gt=0.65, gp=2.0, r0=0.14, rmax=0.68, rw=0.05, wob=0.07, nwob=6, fmax=10, warp=0.05, arms=3, spin=6, dir=1, ring2=0.5, r2f=0.62, d0=0.30),
  'v2':   dict(seed=211, nsparks=30, nembers=9, gt=0.50, gp=2.6, r0=0.10, rmax=0.78, rw=0.034, wob=0.10, nwob=7, fmax=13, warp=0.07, arms=5, spin=9, dir=-1, ring2=0.8, r2f=0.50, d0=0.25),
  'v3':   dict(seed=389, nsparks=7, nembers=28, gt=0.90, gp=1.4, r0=0.20, rmax=0.60, rw=0.085, wob=0.05, nwob=5, fmax=7, warp=0.09, arms=2, spin=3, dir=1, ring2=0.0, r2f=0.6, d0=0.45),
 },
 'fire': {
  'main': dict(seed=3, nt=5, spread=0.36, hmax=1.2, wd=0.17, nemb=22, nspark=9, gt=0.42, die0=0.55, base=0.64, h0=0.40, h1=1.10, sway=0.11, lean=0.0, rise=1.6),
  'v2':   dict(seed=44, nt=9, spread=0.62, hmax=0.85, wd=0.12, nemb=34, nspark=12, gt=0.50, die0=0.58, base=0.70, h0=0.30, h1=0.75, sway=0.08, lean=0.0, rise=1.2),
  'v3':   dict(seed=91, nt=3, spread=0.15, hmax=1.45, wd=0.20, nemb=18, nspark=6, gt=0.30, die0=0.50, base=0.62, h0=0.45, h1=1.0, sway=0.15, lean=0.22, rise=2.2),
 },
 'frost': {
  'main': dict(seed=12, nb=8, cone=9, dir=0, tiprange=(0.60, 0.88), wrange=(0.15, 0.24), nsh=8, nspk=14, ndust=22, nglint=8, gt=0.50, d0=0.55, fogx=1.0),
  'v2':   dict(seed=58, nb=6, cone=0.95, dir=-1.57, tiprange=(0.70, 1.0), wrange=(0.13, 0.21), nsh=10, nspk=8, ndust=30, nglint=10, gt=0.40, d0=0.50, fogx=0.72),
  'v3':   dict(seed=203, nb=13, cone=9, dir=0, tiprange=(0.42, 0.72), wrange=(0.08, 0.14), nsh=14, nspk=24, ndust=16, nglint=14, gt=0.60, d0=0.60, fogx=0.9),
 },
 'shadow': {
  'main': dict(seed=5, narms=4, turns=(0.75, 1.15), fturn=1.0, nfil=7, nmote=16, nspark=7, gt=0.55, r0=0.2, rmax=0.7, w0=0.15, rot=1.0, dir=1, core=0.14, d0=0.5),
  'v2':   dict(seed=77, narms=6, turns=(0.45, 0.8), fturn=1.3, nfil=12, nmote=26, nspark=5, gt=0.45, r0=0.2, rmax=0.78, w0=0.12, rot=1.0, dir=-1, core=0.10, d0=0.45),
  'v3':   dict(seed=143, narms=3, turns=(1.3, 1.8), fturn=0.8, nfil=4, nmote=10, nspark=12, gt=0.70, r0=0.2, rmax=0.62, w0=0.20, rot=1.0, dir=1, core=0.20, d0=0.40),
 },
 'grisou': {
  'main': dict(seed=21, sources=[(0, 0.05, 0.30, 2.2)], ax=1, ay=1, gx=0.72, gy=0.62, gt=0.34, smx=0.0, smy=0.05, eb0=0.38, nemb=16, nspark=9),
  'v2':   dict(seed=66, sources=[(-0.58, 0.12, 0.26, 1.7)], ax=1.7, ay=0.8, gx=0.80, gy=0.30, gt=0.36, smx=0.05, smy=0.08, eb0=0.36, nemb=18, nspark=7),
  'v3':   dict(seed=105, sources=[(-0.45, 0.28, 0.26, 1.9), (0.42, -0.08, 0.36, 1.9), (0.02, 0.42, 0.44, 1.9)], ax=1, ay=1, gx=0.50, gy=0.44, gt=0.34, smx=0.0, smy=0.12, eb0=0.34, nemb=20, nspark=12),
 },
 'blood': {
  'main': dict(seed=31, dir=0, cone=9, c0=(0, 0), nd=20, nfine=26, nfall=6, nfil=9, d0=0.5, mistx=1.0),
  'v2':   dict(seed=96, dir=-0.55, cone=0.8, c0=(-0.38, 0.32), nd=24, nfine=36, nfall=5, nfil=7, d0=0.55, mistx=0.8),
  'v3':   dict(seed=157, dir=0, cone=9, c0=(0, 0.08), nd=30, nfine=14, nfall=12, nfil=13, d0=0.45, mistx=1.1),
 },
}
TRAIL_BASE = dict(curve=0.0, cf=2.0, cph=0.0, fray=0.16, w0=0.78, taper=0.55, tp=1.3, pp=1.4, len=0.97, lp=1.2, fibx=2.5, fiby=26, gaps=0, grain=0.35, nspeck=14)
TRAIL_VAR = {
 'main': dict(),
 'v2':   dict(w0=0.95, taper=0.30, fray=0.26, fiby=40, fibx=2.0, curve=0.10, cf=2.0, cph=1.0, grain=0.45, nspeck=24, lp=1.0),
 'v3':   dict(w0=0.50, taper=0.70, len=0.93, curve=0.20, cf=3.5, cph=2.0, gaps=4, fray=0.12, grain=0.55, nspeck=10, fiby=18, fibx=3.2, pp=1.0),
}
TRAIL_SEED = {'steel': 1000, 'fire': 1100, 'frost': 1200, 'shadow': 1300}
VSEED = {'main': 0, 'v2': 5000, 'v3': 9000}

EFFECTS = [  # (clé, nom de fichier, type, fonction/kind)
 ('spell', 'vfx_spell_flipbook', 'flip', fx_spell), ('fire', 'vfx_flip_fire', 'flip', fx_fire), ('frost', 'vfx_flip_frost', 'flip', fx_frost),
 ('shadow', 'vfx_flip_shadow', 'flip', fx_shadow), ('grisou', 'vfx_flip_grisou', 'flip', fx_grisou), ('blood', 'vfx_flip_blood', 'flip', fx_blood),
 ('trail_steel', 'vfx_trail_steel', 'trail', 'steel'), ('trail_fire', 'vfx_trail_fire', 'trail', 'fire'),
 ('trail_frost', 'vfx_trail_frost', 'trail', 'frost'), ('trail_shadow', 'vfx_trail_shadow', 'trail', 'shadow'),
]

# ====================================================================== encodage / vérification / écriture atomique
ENC_STEPS = [(84, 100), (76, 100), (68, 100), (60, 100), (80, 80), (74, 75), (68, 72), (62, 70), (56, 70), (50, 70), (44, 70), (40, 66), (36, 62), (32, 58)]

def border_ok(arr, kind):
    if kind == 'flip':
        for k in range(16):
            gy, gx = divmod(k, 4); f = arr[gy * F:(gy + 1) * F, gx * F:(gx + 1) * F, 3]
            if f[0].max() or f[-1].max() or f[:, 0].max() or f[:, -1].max():
                return False
        return True
    return not (arr[0, :, 3].max() or arr[-1, :, 3].max() or arr[:, -1, 3].max())

def encode(img, kind):
    budget = FLIP_BUDGET if kind == 'flip' else TRAIL_BUDGET
    best = None
    for q, aq in ENC_STEPS:
        bio = io.BytesIO(); img.save(bio, 'WEBP', quality=q, alpha_quality=aq, method=6, exact=True)
        data = bio.getvalue()
        arr = np.asarray(Image.open(io.BytesIO(data)).convert('RGBA'))
        if not border_ok(arr, kind):
            continue
        best = (data, q, aq)
        if len(data) <= budget:
            return best
    return best

def write_atomic(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as fh:
        fh.write(data); fh.flush(); os.fsync(fh.fileno())
    os.replace(tmp, path)

def verify(path, kind):
    size = os.path.getsize(path)
    im = Image.open(path); im.load(); arr = np.asarray(im.convert('RGBA'))
    dims = (256, 256) if kind == 'flip' else (128, 32)
    budget = FLIP_BUDGET if kind == 'flip' else TRAIL_BUDGET
    res = dict(size=size, dims=im.size, mode=im.mode, ok_nonempty=size > 0, ok_dims=im.size == dims and im.mode == 'RGBA', ok_budget=size <= budget, ok_border=border_ok(arr, kind))
    if kind == 'flip':
        m = [float(arr[(k // 4) * F:(k // 4 + 1) * F, (k % 4) * F:(k % 4 + 1) * F, 3].mean()) for k in range(16)]
        res['fade'] = m[0] < 6 and m[15] < 2 and max(m) > 12
    else:
        res['fade'] = float(arr[:, :6, 3].mean()) > float(arr[:, -24:, 3].mean()) * 3
    res['ok'] = all(res[k] for k in ('ok_nonempty', 'ok_dims', 'ok_budget', 'ok_border', 'fade'))
    return res

def render(key, kind, fn, variant):
    if kind == 'flip':
        P = dict(PARAMS[key][variant])
        return build_sheet(fn(P))
    P = dict(TRAIL_BASE); P.update(TRAIL_VAR[variant]); P['seed'] = TRAIL_SEED[fn] + VSEED[variant]
    return fx_trail(fn, P)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--effects', default='all'); ap.add_argument('--variants', default='main,v2,v3')
    ap.add_argument('--out', default=DEF_OUT); ap.add_argument('--reserve', default=DEF_RES); ap.add_argument('--report', default=DEF_REPORT)
    args = ap.parse_args()
    want = None if args.effects == 'all' else set(args.effects.split(','))
    report = {}
    for key, name, kind, fn in EFFECTS:
        if want and key not in want:
            continue
        for var in args.variants.split(','):
            img = render(key, kind, fn, var)
            r = encode(img, kind)
            data, q, aq = r
            fname = name + '.webp' if var == 'main' else f'{name}_{var}.webp'
            path = os.path.join(args.out if var == 'main' else args.reserve, fname)
            write_atomic(path, data)
            v = verify(path, kind); v.update(q=q, aq=aq, path=path)
            report[fname] = v
            print(f"{fname:34s} {v['size']:6d} B  q{q}/a{aq}  {'OK' if v['ok'] else 'FAIL ' + str({k: v[k] for k in v if k.startswith('ok_') or k == 'fade'})}", flush=True)
    os.makedirs(os.path.dirname(args.report), exist_ok=True)
    with open(args.report, 'w') as fh:
        json.dump(report, fh, indent=1, default=str)

if __name__ == '__main__':
    main()
