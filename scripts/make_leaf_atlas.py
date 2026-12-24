#!/usr/bin/env python3
"""Bouquets de feuilles de l'atlas veg_leaf_atlas.webp (cases 0 à 4 et 6 ; 3 = houx) : des feuilles pointues qui se chevauchent, bord dentelé
par leurs pointes, cœur sombre, jour en haut à gauche. Les autres cases (aiguilles, écorce, lianes, palme, herbe, paille) sont gardées.
  python3 scripts/make_leaf_atlas.py www/textures/veg_leaf_atlas.webp <sortie.webp>
Couverture 0,52 à 0,72 et moyennes linéaires : celles du contrôleur (tools/controle_grok.py feuilles), pour que les mips gardent leur clarté."""
import sys, math
import numpy as np; from PIL import Image, ImageDraw
K, C = 8, 128  # dessin 8 fois plus grand, réduit ensuite
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
CASES = {0: ((.055, .075, .022), 11), 1: ((.118, .027, .013), 12), 2: ((.090, .120, .035), 13), 3: ((.034, .046, .020), 14), 4: ((.030, .042, .013), 15), 6: ((.140, .055, .016), 16)}
def feuille(d, x, y, a, L, l, c, dents):  # contour : ovale pointu, ou houx (dents)
    n = 9; P = []; ca, sa = math.cos(a), math.sin(a)
    for s in (1, -1):
        for i in range(n + 1):
            t = i / n if s > 0 else 1 - i / n; w = l * math.sin(math.pi * min(1, t ** .8)) ** .8 * (1 if not dents else (1.2 if i % 2 else .72)); u = t * L; P.append((x + ca * u - sa * w * s, y + sa * u + ca * w * s))
    d.polygon([(p * K, q * K) for p, q in P], fill=tuple(c)); o = tuple(int(v * .62) for v in c)
    d.line([(x * K, y * K), ((x + ca * L * .86) * K, (y + sa * L * .86) * K)], fill=o, width=int(1.3 * K)); d.line([(p * K, q * K) for p, q in P + P[:1]], fill=tuple(int(v * .74) for v in c), width=int(.7 * K))
def bouquet(k, but, graine):
    r = np.random.default_rng(graine); im = Image.new('RGBA', (C * K, C * K), (0, 0, 0, 0)); d = ImageDraw.Draw(im); m = C / 2; base = srgb(np.array(but) * 1.25) * 255
    def ton(v, dx, dy): j = 1 + r.uniform(-.09, .09); return [int(np.clip(b * v * j * (1 + r.uniform(-.05, .05)) * (1 - .0042 * (dx + dy)), 4, 250)) for b in base]
    d.ellipse([(m - 42) * K, (m - 42) * K, (m + 42) * K, (m + 42) * K], fill=tuple(ton(.4, 0, 0))); o = r.uniform(0, 6.28)
    for i in range(20):  # pourtour : pointes inégales, dans l'ombre
        a = o + (i + r.uniform(-.4, .4)) * 6.2832 / 20; q = r.uniform(30, 36) * (1 + .07 * abs(math.sin(2 * a))); feuille(d, m + math.cos(a) * q, m + math.sin(a) * q, a + r.uniform(-.45, .45), min(r.uniform(21, 29), 55.5 * (1 + .07 * abs(math.sin(2 * a))) - q), r.uniform(10, 12.5), ton(.62, math.cos(a) * q, math.sin(a) * q), k == 3)
    brins = [(m + math.cos(o + z * 1.257) * r.uniform(19, 25), m + math.sin(o + z * 1.257) * r.uniform(19, 25)) for z in range(5)] + [(m + r.uniform(-5, 5), m + r.uniform(-5, 5))]
    for bx, by in sorted(brins, key=lambda b: -(b[0] + b[1])):  # rameaux : rosettes décentrées, celles du jour (haut gauche) par-dessus
        n, o2 = int(r.integers(6, 9)), r.uniform(0, 6.28)
        for v, q0, f in ((.84, 5, 1), (1.18, 1, .74)):
            for i in range(n if f == 1 else 4):
                a = o2 + (i + r.uniform(-.35, .35)) * 6.2832 / (n if f == 1 else 4) + (.4 if f < 1 else 0); x, y = bx + math.cos(a) * q0, by + math.sin(a) * q0; L = r.uniform(19, 26) * f; far = math.hypot(x + math.cos(a) * L - m, y + math.sin(a) * L - m)
                feuille(d, x, y, a, L * min(1, 55 / far), r.uniform(7, 9) * (.6 + .4 * f), ton(v, x + math.cos(a) * L * .5 - m, y + math.sin(a) * L * .5 - m), k == 3)
    if k == 3:  # baies
        for i in range(8):
            a = i * 2.399 + .4; q = 9 + 4.6 * i; x, y = m + math.cos(a) * q, m + math.sin(a) * q
            d.ellipse([(x - 5) * K, (y - 5) * K, (x + 5) * K, (y + 5) * K], fill=(150, 24, 22, 255)); d.ellipse([(x - 3) * K, (y - 3.4) * K, (x - .4) * K, (y - .8) * K], fill=(214, 84, 70, 255))
    a = np.asarray(im).astype(float) / 255; a[..., :3] = lin(a[..., :3]) * a[..., 3:]; a = a.reshape(C, K, C, K, 4).mean((1, 3)); A = a[..., 3]; rgb = a[..., :3] / np.maximum(A, 1e-6)[..., None]
    A[:8] = A[-8:] = 0; A[:, :8] = A[:, -8:] = 0; plein = A >= .5; rgb *= np.array(but) / rgb[plein].mean(0) if k != 3 else (np.array(but) @ [.2126, .7152, .0722]) / (rgb[plein].mean(0) @ [.2126, .7152, .0722])
    ok = A > .35; c = np.where(ok[..., None], rgb, 0); w = ok.astype(float)  # la couleur déborde sous le vide : pas de liseré dans les mips
    for _ in range(40):
        s = sum(np.roll(c, z, (0, 1)) for z in ((1, 0), (-1, 0), (0, 1), (0, -1))); n = sum(np.roll(w, z, (0, 1)) for z in ((1, 0), (-1, 0), (0, 1), (0, -1))); f = (w == 0) & (n > 0); c[f] = s[f] / n[f][:, None]; w[f] = 1
    c[w == 0] = np.array(but); return np.dstack([srgb(np.clip(c, 0, 1)), A])
src = Image.open(sys.argv[1]).convert('RGBA'); a = np.asarray(src).astype(float) / 255
for k, (but, g) in CASES.items():
    b = bouquet(k, but, g); y, x = k // 4 * C, k % 4 * C; a[y:y + C, x:x + C] = b; q = b[..., 3] >= .5; print(k, 'couverture', round(q.mean(), 3), 'moyenne', lin(b[q][:, :3]).mean(0).round(3).tolist())
Image.fromarray((a * 255).round().astype(np.uint8), 'RGBA').save(sys.argv[2], 'WEBP', quality=88, method=6, exact=True)
