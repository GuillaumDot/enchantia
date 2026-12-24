#!/usr/bin/env python3
"""Dalle de neige du jeu, reprise de celle de la v23.0.0 (photo-réaliste, mais couture tous les 4 m, taches mauves, brindilles répétées).
  python3 scripts/make_snow_tile.py <dossier de la v23.0.0 : tex_snow_albedo.webp, tex_snow_rough.webp> <dossier de sortie>
Le shader ne lit que u = 0,03 à 0,97 (gfx_materials atlasUv) : c'est cette zone de 482 px qui est rendue périodique, pas l'image entière."""
import sys; from pathlib import Path
import numpy as np; from PIL import Image
N, A, B = 512, 15, 497; Z = B - A; src, out = map(Path, sys.argv[1:3])
f = np.fft.fftfreq(Z); W = np.array([.2126, .7152, .0722])
def flou(x, s): g = np.exp(-2 * (np.pi * s) ** 2 * (f ** 2 + f[:, None] ** 2)); return np.stack([np.fft.ifft2(np.fft.fft2(x[..., i]) * g).real for i in range(x.shape[-1])], -1)
def boucle(x, axe):  # bords repris au milieu de la dalle, contraste gardé dans le fondu
    m = x.mean((0, 1)); t = np.minimum(np.arange(Z), Z - 1 - np.arange(Z)) / 90; w = np.clip(t, 0, 1); w = w * w * (3 - 2 * w); w = w[None, :, None] if axe else w[:, None, None]
    return m + ((x - m) * w + (np.roll(x, Z // 2, axe) - m) * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)
def lire(n): return np.asarray(Image.open(src / n).convert('RGB').resize((N, N), Image.LANCZOS)).astype(float)[A:B, A:B]
def propre(x):  # brindilles et cailloux (seuls points vraiment sombres et ternes) : 1 là où la neige d'à côté les remplace
    L = (x @ W)[..., None]; return np.clip(flou(((L < 78) & (L - flou(L, 12) < -28)).astype(float), 2.5) * 6, 0, 1)
def etaler(x, axe):  # période exacte du shader : 0,94 x 512 = 481,28 px, posée à u = 0,03 (Catmull-Rom)
    p = ((np.arange(N) + .5 - .03 * N) % (.94 * N)) * Z / (.94 * N) - .5; i = np.floor(p).astype(int); t = (p - i).reshape((-1, 1, 1) if axe == 0 else (1, -1, 1)); v = [np.take(x, (i + k) % Z, axe) for k in (-1, 0, 1, 2)]
    return v[1] + .5 * t * (v[2] - v[0] + t * (2 * v[0] - 5 * v[1] + 4 * v[2] - v[3] + t * (3 * (v[1] - v[2]) + v[3] - v[0])))
def ecrire(x, n, q):
    im = np.clip(etaler(etaler(x, 0), 1), 0, 255).round().astype(np.uint8); ex = Image.Exif(); ex[0x010E] = 'ENCHANTIA_GRADED_V1'
    Image.fromarray(im).save(out / n, 'WEBP', quality=q, method=6, exif=ex)
a, r = lire('tex_snow_albedo.webp'), lire('tex_snow_rough.webp'); t = propre(a)
def boucher(x):  # niveau des alentours (trous exclus) + relief pris un peu plus loin
    bas = flou(x * (1 - t), 9) / np.maximum(flou(1 - t, 9), .05); dehors = np.roll(t, (37, 61), (0, 1)); return x * (1 - t) + (bas + np.roll(x - bas, (37, 61), (0, 1)) * (1 - dehors)) * t
a, r = boucher(a), boucher(r)
a, r = (boucle(boucle(x, 1), 0) for x in (a, r)); a -= .97 * (flou(a, 32) - a.mean((0, 1)))
L = (a @ W)[..., None]; a = L + (a - L - (a - L).mean((0, 1))) * .3; L = a @ W  # la teinte suit le relief, sans plaques mauves
a = (a - a.mean((0, 1))) * min(1, 19 / L.std()) + (125, 128, 131); a = a + (L[..., None] - L.mean()) * np.array([.02, 0, -.04])
G = r[..., 1:2]; G = 206 + (G - flou(G, 32)) * min(1, 9 / G.std()); r = np.repeat(np.clip(G, 184, 226), 3, 2)
ecrire(a, 'tex_snow_albedo.webp', 93); ecrire(r, 'tex_snow_rough.webp', 84)
