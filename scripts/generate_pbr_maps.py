#!/usr/bin/env python3
"""
Enchantia — generate_pbr_maps.py V2 (Bloc 1, offline, PIL + numpy)

Pour chaque www/textures/tex_<mat>_albedo[_vN].webp :
  1. Harmonise le color grading de l'albedo : désaturation (saturation
     conservée 0.55–0.70, défaut 0.62) + tonalité ardoise dans les ombres,
     puis réécrit l'albedo marqué EXIF ENCHANTIA_GRADED_V1 (jamais re-gradé).
  2. Écrit tex_<mat>_normal[_vN].webp : CARTE DE HAUTEUR EN NIVEAUX DE GRIS
     (branchée en bumpMap côté code ; ce n'est PAS une normal map Sobel).
     - V2 : si --height-dir contient tex_<mat>_height[_vN].png (16 bits, le
       champ de hauteur qui a servi à peindre l'albedo), il est utilisé tel quel
       → albedo, relief et rugosité viennent du MÊME champ.
     - sinon, une carte déjà marquée ENCHANTIA_HEIGHT_V2 est conservée ;
     - sinon, repli V1 : hauteur dérivée de la luminance (passe-haut doux).
  3. Écrit tex_<mat>_rough[_vN].webp : rugosité dans le canal G (seul canal
     lu ; R et B en copie), dérivée de la hauteur (creux, arêtes, zones planes)
     et de l'albedo (rouille) : flaques brillantes sur cobble/mud/moss,
     arêtes polies du métal, rouille mate, glace lisse dans la neige.
Tout reste tuilable (filtres périodiques FFT). Chaque WebP est compressé
(method=6) à la qualité la plus haute qui tient sous --max-kb (dichotomie).

Usage :
  python3 scripts/generate_pbr_maps.py                       # dossier www/textures
  python3 scripts/generate_pbr_maps.py --dir www/textures --desat 0.62
  python3 scripts/generate_pbr_maps.py --height-dir ../2d_src/raw_v2
  python3 scripts/generate_pbr_maps.py --no-grade            # cartes seules
"""
import argparse
import glob
import io
import os
import re
import sys

import numpy as np
from PIL import Image

MARK = b'ENCHANTIA_GRADED_V1'
HMARK = b'ENCHANTIA_HEIGHT_V2'
SLATE = np.array([0x0e, 0x10, 0x14], dtype=np.float32) / 255.0
NAME = re.compile(r'tex_([a-z]+)_albedo((?:_v\d+)?)\.webp$')

# (rugosité min, rugosité max) par matériau.
ROUGH = {
    'cobble': (0.12, 0.93), 'mud': (0.08, 0.90), 'grass': (0.78, 0.97),
    'moss': (0.25, 0.95), 'basalt': (0.68, 0.97), 'snow': (0.30, 0.90),
    'wood': (0.62, 0.93), 'stone': (0.70, 0.96), 'metal': (0.22, 0.88),
}
WET_LOWS = {'cobble', 'mud', 'moss'}      # creux humides / flaques brillants


def luma(rgb):
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def periodic_blur(a, sigma):
    """Flou gaussien périodique (préserve la tuilabilité)."""
    h, w = a.shape
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def norm01(a, lo_pct=1, hi_pct=99):
    lo, hi = np.percentile(a, [lo_pct, hi_pct])
    return np.clip((a - lo) / max(hi - lo, 1e-6), 0, 1)


def sstep(t, a, b):
    t = np.clip((t - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save_webp(img, path, max_kb, exif=None):
    """Qualité la plus haute (method=6) sous max_kb, par dichotomie."""
    limit = int(max_kb * 1024 * 0.996)

    def enc(q):
        buf = io.BytesIO()
        kw = dict(quality=q, method=6)
        if exif:
            kw['exif'] = exif
        img.save(buf, 'WEBP', **kw)
        return buf.getvalue()
    best = None
    b = enc(100)
    if len(b) <= limit:
        best = (100, b)
    else:
        lo, hi = 1, 99
        while lo <= hi:
            mid = (lo + hi) // 2
            b = enc(mid)
            if len(b) <= limit:
                best, lo = (mid, b), mid + 1
            else:
                hi = mid - 1
        best = best or (1, enc(1))
    with open(path, 'wb') as f:
        f.write(best[1])
    return len(best[1]), best[0]


def grade(rgb, k):
    y = luma(rgb)[..., None]
    out = y + (rgb - y) * k                    # désaturation
    shadow = np.clip(1 - y * 3.0, 0, 1)        # ombres légèrement ardoise
    out = out * (1 - 0.18 * shadow) + SLATE * 0.18 * shadow
    return np.clip(out, 0, 1)


def height_from_luma(rgb, name):
    """Repli V1 (pas de champ de hauteur source)."""
    y = luma(rgb)
    if name == 'snow':
        return norm01(periodic_blur(y, 1.0))
    hp = y - periodic_blur(y, 24) * 0.6
    return norm01(periodic_blur(hp, 0.6))


def roughness(h, rgb, name):
    rmin, rmax = ROUGH.get(name, (0.6, 0.95))
    curv = h - periodic_blur(h, 2.0)
    cav = np.clip(periodic_blur(h, 8.0) - h, 0, 1)
    hb = periodic_blur(h, 1.0)
    gx = np.roll(hb, -1, 1) - np.roll(hb, 1, 1)
    gy = np.roll(hb, -1, 0) - np.roll(hb, 1, 0)
    flat = 1 - sstep(np.sqrt(gx ** 2 + gy ** 2), 0.002, 0.012)
    t = 0.5 + cav * 4.0 - sstep(curv, 0.0, 0.05) * 0.3 + (h - 0.5) * -0.15          # crasse mate dans les creux, arêtes usées
    if name in WET_LOWS:
        p10, p45 = np.percentile(h, [8, 45])
        low = 1 - sstep(h, p10, p45)
        t = t - low * 0.45 - low * flat * 0.6                          # creux humides, flaques planes très brillantes
    if name == 'metal':
        y = luma(rgb) + 0.03
        rust = sstep((rgb[..., 0] - rgb[..., 2]) / y, 0.18, 0.45)
        t = 0.45 + rust * 0.55 - sstep(curv, 0.0, 0.05) * 0.45 * (1 - rust) - sstep(h, 0.6, 0.95) * 0.15
    if name == 'snow':
        p10, p40 = np.percentile(h, [5, 35])
        t = t - (1 - sstep(h, p10, p40)) * flat * 0.6                  # glace lisse au fond des creux
    if name == 'wood':
        t = t + (1 - sstep(h, 0.05, 0.2)) * 0.3                        # interstices mats
    t = periodic_blur(np.clip(t, 0, 1), 0.8)                         # pas de bruit haute fréquence (mipmaps)
    return rmin + (rmax - rmin) * np.clip(t, 0, 1)


def process(path, args):
    m = NAME.search(os.path.basename(path))
    name, suf = m.group(1), m.group(2)
    img = Image.open(path)
    already = MARK in (img.info.get('exif') or b'')
    rgb = np.asarray(img.convert('RGB'), dtype=np.float32) / 255.0

    if args.grade and not already:
        rgb = grade(rgb, args.desat)
        out = Image.fromarray((rgb * 255 + 0.5).astype(np.uint8), 'RGB')
        sz, q = save_webp(out, path, args.max_kb, exif=MARK)
        print(f'  albedo  {os.path.basename(path):30s} {sz/1024:5.1f} Ko (q{q}, gradé k={args.desat})')
    else:
        print(f'  albedo  {os.path.basename(path):30s} inchangé ({"déjà gradé" if already else "--no-grade"})')

    hp_path = path.replace('_albedo', '_normal')
    rp = path.replace('_albedo', '_rough')
    src = os.path.join(args.height_dir, f'tex_{name}_height{suf}.png') if args.height_dir else None
    keep = False
    if src and os.path.exists(src):
        height = np.asarray(Image.open(src), dtype=np.float64) / 65535.0
        origin = 'champ source V2'
    elif os.path.exists(hp_path) and HMARK in (Image.open(hp_path).info.get('exif') or b''):
        height = np.asarray(Image.open(hp_path).convert('L'), dtype=np.float64) / 255.0
        origin, keep = 'conservée (V2)', True
    else:
        height = height_from_luma(rgb, name)
        origin = 'dérivée de la luminance (repli V1)'

    if keep:
        print(f'  height  {os.path.basename(hp_path):30s} {origin}')
    else:
        himg = Image.fromarray((np.clip(height, 0, 1) * 255 + 0.5).astype(np.uint8), 'L').convert('RGB')
        sz, q = save_webp(himg, hp_path, args.max_kb, exif=HMARK)
        print(f'  height  {os.path.basename(hp_path):30s} {sz/1024:5.1f} Ko (q{q}, gris → bumpMap, {origin})')

    if keep and os.path.exists(rp) and HMARK in (Image.open(rp).info.get('exif') or b''):
        print(f'  rough   {os.path.basename(rp):30s} conservée (V2)')
        return
    rough = roughness(height, rgb, name)
    r8 = (np.clip(rough, 0, 1) * 255 + 0.5).astype(np.uint8)
    rimg = Image.fromarray(np.dstack([r8, r8, r8]), 'RGB')
    sz, q = save_webp(rimg, rp, args.max_kb, exif=HMARK)
    print(f'  rough   {os.path.basename(rp):30s} {sz/1024:5.1f} Ko (q{q}, G={rough.mean():.2f} moy.)')


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--dir', default=os.path.join(here, '..', 'www', 'textures'))
    ap.add_argument('--desat', type=float, default=0.62, help='saturation conservée (0.55–0.70)')
    ap.add_argument('--no-grade', dest='grade', action='store_false')
    ap.add_argument('--max-kb', type=float, default=25)
    ap.add_argument('--height-dir', default=None, help='dossier des champs de hauteur sources 16 bits (optionnel)')
    args = ap.parse_args()
    if not 0.55 <= args.desat <= 0.70:
        sys.exit('--desat doit rester entre 0.55 et 0.70 (STYLE ANCHOR)')
    files = sorted(f for f in glob.glob(os.path.join(args.dir, 'tex_*_albedo*.webp')) if NAME.search(os.path.basename(f)))
    if not files:
        sys.exit(f'Aucun albedo tex_*_albedo*.webp dans {args.dir}')
    for f in files:
        print(os.path.basename(f))
        process(f, args)


if __name__ == '__main__':
    main()
