#!/usr/bin/env python3
"""Contrôle d'une livraison d'images et de modèles pour Enchantia (Python 3, numpy, Pillow). N'écrit aucun fichier.
  python3 controle_grok.py [--root .] [--ref CLONE_DE_MAIN] [--nouveaux liste.txt] [sols eau feuilles habits visages decor glb noms | tout]
--ref : clone intact de main (pour noms et glb) ; --nouveaux : fichiers neufs permis, un par ligne. • = information. Code de retour 1 s'il reste un ✗."""
import argparse, filecmp, json, re, struct, sys; from pathlib import Path
import numpy as np; from PIL import Image
SOLS = {'cobble': (53, 52, 50, .0486, 32), 'mud': (47, 40, 35, .0262, 18), 'grass': (46, 49, 35, .0394, 28.5), 'moss': (36, 42, 28, .0256, 20),
        'basalt': (34, 34, 36, .0220, 22), 'snow': (125, 128, 131, .2242, 24), 'wood': (52, 43, 36, .0317, 22), 'stone': (53, 52, 48, .0428, 25.5),
        'metal': (46, 44, 42, .0303, 20), 'grass_dry': (62, 54, 42, .0529, 33), 'leaves_forest': (48, 38, 28, .0292, 25)}  # moyenne sRGB R, V, B ; luminance linéaire ; écart-type au plus
FLOU_HABITS = {1: 5, 2: 5, 4: 12, 5: 5, 7: 5, 8: 5, 13: 10, 15: 8}  # habits : écart-type au plus d'une case réduite 16 fois
CALMES = {1: 10, 6: 4, 9: 8, 10: 12, 11: 8, 14: 8, 15: 10}  # décor : écart-type de R au moins ; 20 pour les autres cases
RENOMS = {'wool_cloth': 'drape_cloth', 'mantel_wood': 'beam_wood', 'burlap': 'sack_cloth', 'glass_bottle': 'clay_bottle', 'glass_green': 'clay_bottle'}  # lot 2.1
PLAFONDS = {'cave_entrance': 1233, 'int_hearth': 900, 'int_sacks': 600, 'int_pillar': 260, 'int_wine_rack': 400, 'int_candelabra': 300, 'statue_broken': 550, 'pillar_broken': 444,
            'rubble_pile': 480, 'castle_wall_walk': 750, 'castle_wall_z5': 900, 'castle_gate_z5': 1450, 'mushroom_cluster_01': 100}  # triangles, lots 2 et 4 ; ailleurs 105 % de main, bâtiments 115 %
NEUFS = [f'textures/tex_{n}_{c}.webp' for n in ('sand', 'ash') for c in ('albedo', 'rough')] + [f'textures/humans/face_adult_{s}4_albedo.webp' for s in 'mf'] + ['textures/decor/atlas_decor.webp']
NEUFS += [f'models/{k}.glb' for k in '''prop_gate_leaf bldg_cottage_02 bldg_shed_02 bldg_cabin_02 bldg_store_02 castle_wall_walk_02 tombstone_02 tombstone_03 tombstone_04
          rock_large_02 rock_large_03 flower_tuft_01 pebble_cluster_01 brush_dry_01'''.split()]  # lots 3 et 7
INTERDITS = {'KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_meshopt_compression', 'KHR_texture_basisu'}
W, rates, lin = np.array([.2126, .7152, .0722]), 0, lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def dit(ok, quoi, mesure, attendu):
    global rates; rates += not ok
    print('✓' if ok else '✗', quoi, ':', mesure, f'(attendu : {attendu})')
def plage(quoi, val, mini, maxi):  # val, mini, maxi : un nombre, ou {case: nombre} ; n'écrit que les cases fautives, sinon l'étendue mesurée
    v = val if isinstance(val, dict) else {'': val}; a, b = ({c: x[c] if isinstance(x, dict) else x for c in v} for x in (mini, maxi))
    faux, n = [c for c in v if not a[c] <= v[c] <= b[c]], lambda s: ' à '.join(dict.fromkeys(f'{x:.3g}' for x in (min(s), max(s))))
    dit(not faux, quoi, ', '.join(f'case {c} = {v[c]:.3g}' for c in faux) if faux and '' not in v else n(v.values()), f'min {n(a.values())}, max {n(b.values())}')
def image(rel, cote, mode, ko, exige=''):  # format, taille, canaux, poids, encodage ; rend les valeurs 0-255, ou None
    f = ROOT / 'www/textures' / rel
    if not f.exists(): return dit(False, rel, 'absent', 'présent')
    im, p, perte = Image.open(f), f.stat().st_size / 1024, 'sans perte' if b'VP8L' in f.read_bytes()[:64] else 'avec perte'
    bon = (im.format, im.size, im.mode) == ('WEBP', (cote, cote), mode)
    dit(bon and p <= ko and exige in perte, rel, f'{im.format} {im.size[0]} x {im.size[1]} {im.mode} {perte}, {p:.0f} Ko', f'WEBP {cote} x {cote} {mode} {exige}, {ko} Ko au plus')
    return np.asarray(im).astype(float) if bon else None

def sols():
    fx = np.fft.fftfreq(482); passe_bas = np.exp(-2 * (np.pi * 32) ** 2 * (fx ** 2 + fx[:, None] ** 2))  # flou gaussien périodique de 32 px
    lit = lambda M, y: M[int(y)] * (1 - y % 1) + M[int(y) + 1] * (y % 1)  # lecture bilinéaire, comme le shader
    for nom, (*rvb, lum, sd) in SOLS.items():
        for c, ko in (('albedo', 90), ('rough', 70)):
            f = f"tex_{nom}_{c}{'_v4' if nom == 'mud' else ''}.webp"; a = image(f, 512, 'RGB', ko)
            if a is None: continue
            L = a @ W; z = a[15:497, 15:497]; l = z @ W; ecart = lambda M, d: max(np.abs(M[d:] - M[:-d]).mean(), 2.5)  # z : la zone que le jeu lit
            plage(f'{f} couture : u = 0,03 contre 0,97', max(np.abs(lit(M, .03 * 512 - .5) - lit(M, .97 * 512 - .5)).mean() / ecart(M, 1) for M in (L, L.T)), 0, .8)
            if c == 'rough': plage(f'{f} part du canal G entre 0,65 et 0,95', ((z[..., 1] >= 165) & (z[..., 1] <= 243)).mean(), .95, 1); continue
            m = z.mean((0, 1)); dit(np.abs(m - rvb).max() <= 5, f'{f} moyenne sRGB', m.round(1).tolist(), f'{rvb} à 5 près')
            plage(f'{f} saut peint à u = 0,03 (source non périodique, ou recalée 2 fois)', max(np.abs(M[16] - M[14]).mean() / ecart(M, 2) for M in (L, L.T)), 0, 1.4)
            plage(f'{f} luminance linéaire', (lin(z / 255) @ W).mean(), lum * .95, lum * 1.05); plage(f'{f} écart-type', l.std(), 9, sd)
            plage(f'{f} grandes taches (flou 32 px)', np.fft.ifft2(np.fft.fft2(l) * passe_bas).real.std(), 0, 4 if nom == 'snow' else 3.5)
            marque = b'ENCHANTIA_GRADED_V1' in (ROOT / 'www/textures' / f).read_bytes(); dit(marque, f'{f} marque EXIF', 'présente' if marque else 'absente', 'ENCHANTIA_GRADED_V1')

def eau():
    f = 'tex_water_normal_v22.webp'; a = image(f, 256, 'RGB', 65, 'sans perte')
    if a is None: return
    n = a / 127.5 - 1; E = sum(np.abs(np.fft.fft2(n[..., i] - n[..., i].mean())) ** 2 for i in (0, 1)); E /= E.sum(); sx, sy = n[..., 0].std(), n[..., 1].std()
    k = np.fft.fftfreq(256) * 256; r = np.hypot(k, k[:, None]); ang = np.degrees(np.arctan2(k[:, None], k)) % 180
    plage(f'{f} énergie de la plus forte onde', 2 * E.max(), 0, .06); plage(f'{f} énergie du pire secteur de 30 degrés', max(E[(ang - d) % 180 < 30].sum() for d in range(0, 180, 10)), 0, .30)
    plage(f'{f} énergie des ondes de 12 à 70 px', E[(r >= 256 / 70) & (r <= 256 / 12)].sum(), .9, 1); plage(f'{f} longueur des normales', np.linalg.norm(n, axis=2).mean(), .97, 1.03)
    plage(f'{f} écart-type x', sx, .20, .25); plage(f'{f} écart-type y', sy, .20, .25); plage(f'{f} rapport x/y', sx / sy, .9, 1.1)
    plage(f'{f} raccord bord à bord (période 1,0)', max(np.abs(M[0] - M[-1]).mean() / np.abs(np.diff(M, axis=0)).mean() for M in (n, n.swapaxes(0, 1))), 0, 1.3)

def feuilles():
    f = 'veg_leaf_atlas.webp'; a = image(f, 512, 'RGBA', 110); marge, mips, couv, rv, gris, clair = {}, {}, {}, {}, {}, {}
    if a is None: return
    for c in range(12):
        x, y, h = c % 4 * 128, (2 if c > 7 else c // 4) * 128, 256 if c > 7 else 128; z = a[y:y + h, x:x + 128] / 255; A = z[..., 3]
        q = np.dstack([lin(z[..., :3]), A]); couv[c] = (A >= .5).mean(); moy = lambda q: q[q[..., 3] >= .5][:, :3].mean(0) if (q[..., 3] >= .5).any() else np.zeros(3)
        col = moy(q); mips[c] = 1  # mips calculés en linéaire, comme la puce ; on garde le plus mauvais des trois
        for _ in range(3): q = (q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4; mips[c] = max(mips[c], moy(q) @ W / (col @ W + 1e-9), key=lambda v: abs(v - 1))
        if c == 7: marge[c] = 1 - A[:, :80].min(); continue  # l'écorce est pleine jusqu'au bord ; au-delà de x = 464 la case est libre
        marge[c] = max(A[:8].max(), A[:, :8].max(), A[:, -8:].max(), 0 if c > 7 else A[-8:].max())  # le pied des cases hautes touche le bas
        if c in (0, 2, 4): rv[c] = col[0] / (col[1] + 1e-9)
        if c > 9 and np.ptp(col) < .6 * col.max(): gris[c], clair[c] = np.ptp(col) / col.max(), col @ W  # case refaite en neutre (0,8 aujourd'hui)
    plage(f'{f} luminance des mips 1 à 3 / mip 0', mips, .9, 1.1); plage(f"{f} alpha dans les 8 px de marge (case 7 : trou dans l'écorce)", marge, 0, .02)
    plage(f'{f} couverture', couv, {c: {0: .52, 2: .52, 4: .52, 9: .25}.get(c, .15) for c in couv}, {c: 1 if c == 7 else .72 for c in couv})
    plage(f'{f} rapport R/V linéaire', rv, .70, .80)
    if gris: plage(f'{f} herbe et paille refaites : saturation', gris, 0, .04); plage(f'{f} herbe et paille refaites : clarté linéaire', clair, .45, .55)
def cases(a): return {c: a[c // 4 * 256:c // 4 * 256 + 256, c % 4 * 256:c % 4 * 256 + 256] for c in range(16)}
def utile(Q): return {c: q[24:232, 24:232] for c, q in Q.items()}
def raccords(f, Q, relief):  # bords opposés de la zone utile (voisins une fois la case répétée), et marge = suite périodique du motif
    cout, marge = {c: 0 for c in Q}, {}
    for c, z in utile(Q).items():
        for M in (z, z.swapaxes(0, 1)): d = np.abs(np.diff(M, axis=0)).mean((1, 2)); cout[c] = max(cout[c], np.abs(M[0] - M[-1]).mean() / max(d.max() if relief else d.mean(), 2))
        marge[c] = np.abs(np.pad(z, ((24, 24), (24, 24), (0, 0)), 'wrap') - Q[c]).sum() / (256 ** 2 - 208 ** 2) / z.shape[2]
    plage(f"{f} raccord / écart {'maximal' if relief else 'moyen'} entre voisins", cout, 0, 1.2 if relief else 2); plage(f'{f} marge, écart à la suite du motif', marge, 0, 3)
def habits():
    for n, ko in (('albedo', 750), ('normal', 1300), ('orm', 1120)):
        f = f'gear/atlas_hm_{n}.webp'; a = image(f, 1024, 'RGB', ko, 'sans perte' if n == 'normal' else '')
        if a is None: continue
        raccords(f, cases(a), n != 'albedo'); Z = utile(cases(a))
        if n != 'albedo': continue
        plage(f'{f} moyenne du canal le plus écarté', {c: max(z.mean((0, 1)), key=lambda v: abs(v - 128)) for c, z in Z.items()}, 127, 129)
        plage(f'{f} écart-type après réduction x16', {c: (Z[c] @ W).reshape(13, 16, 13, 16).mean((1, 3)).std() for c in FLOU_HABITS}, 0, FLOU_HABITS)
def visages():
    for k in ('adult_m', 'adult_f', 'child', 'child_f', 'infant'):
        f = f'humans/face_{k}_albedo.webp'; a = image(f, 256 if k == 'infant' else 512, 'RGB', 12)
        if a is None: continue
        b = np.ones(a.shape[:2], bool); b[12:-12, 12:-12] = False; v = a[..., :3].mean(2); peau = v[~b] # la peau seule, sans alpha : sourcils, yeux et bouche sont dessinés par le shader (gfx_face.js)
        plage(f'{f} écart à 128 sur les 12 px de bord', np.abs(a[b][:, :3] - 128).max(), 0, 3)
        plage(f'{f} part de peau éclairée (> 145)', (peau > 145).mean(), .03, .35); plage(f'{f} clarté de peau au plus (99,9 %)', np.percentile(peau, 99.9), 145, 190)
        plage(f'{f} aucun trait peint (sourcil, œil, bouche) : clarté au moins', peau.min(), 55, 128)

def decor():
    f = 'decor/atlas_decor.webp'; a = image(f, 1024, 'RGB', 2200, 'sans perte')
    if a is None: return
    raccords(f + ' R', cases(a[..., :1]), False); raccords(f + ' G et B', cases(a[..., 1:]), True); Z, sens = utile(cases(a)), {}
    for i, t in ((0, 1), (1, 2), (2, 2)): plage(f"{f} moyenne de {'RGB'[i]}", {c: z[..., i].mean() for c, z in Z.items()}, 128 - t, 128 + t)
    plage(f'{f} écart-type de R', {c: z[..., 0].std() for c, z in Z.items()}, {c: CALMES.get(c, 20) for c in Z}, {c: 14 if c == 6 else 40 for c in Z})
    for c, z in Z.items():  # vrai relief : la pente en X varie en Y comme la pente en Y varie en X, si B pointe vers le HAUT de l'image
        x, y = (z[..., 1] - 128) / 127.5, (z[..., 2] - 128) / 127.5; n = np.sqrt(np.clip(1 - x * x - y * y, .01, 1)); d = lambda v, ax: np.roll(v, -1, ax) - np.roll(v, 1, ax)
        sens[c] = np.corrcoef(-d(x / n, 0).ravel(), d(y / n, 1).ravel())[0, 1] if min(x.std(), y.std()) > 0 else 0
    plage(f"{f} normales tirées d'un relief (-1 : B à l'envers, 0 : pas un relief)", sens, .5, 1)
CT, NC = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}, {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def lire(f): b = f.read_bytes(); n = struct.unpack_from('<I', b, 12)[0]; return json.loads(b[20:20 + n]), b[28 + n:]
def acc(g, i):  # accesseur -> tableau (nombre, composantes)
    a = g[0]['accessors'][i]; v = g[0]['bufferViews'][a['bufferView']]; t, c = np.dtype(CT[a['componentType']]), NC[a['type']]
    return np.ndarray((a['count'], c), t, g[1], v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * c), t.itemsize))
def pieces(g): return [p for n in g[0]['nodes'] if 'mesh' in n for p in g[0]['meshes'][n['mesh']]['primitives']]
def coins(g, p, k): return acc(g, p['attributes'][k])[acc(g, p['indices'])[:, 0].reshape(-1, 3)].astype(float)  # (triangles, 3 coins, composantes)
def compare(g, r, nom):  # modèle du décor contre celui de main
    lieu = lambda q: {n['name']: n.get('translation', [0, 0, 0]) + n.get('rotation', [0, 0, 0, 1]) for n in q[0]['nodes']}; a, b = lieu(g), lieu(r)
    neuf = lambda q: sorted(json.dumps({**m, 'name': RENOMS.get(m['name'], m['name'])}, sort_keys=True) for m in q[0]['materials'])
    for t, x, y in (('pièces', len(pieces(g)), len(pieces(r))), ('matières', neuf(g), neuf(r)), ('asset', g[0]['asset'], r[0]['asset']), ('nœuds', sorted(a), sorted(b))):
        if x != y: yield 'main', f'({t})'  # asset : le fichier ne sort plus de make_decor.mjs
    for n in set(a) & set(b):
        if np.abs(np.subtract(a[n], b[n])).max() > (.3 if n == 'sock_perch' else .02): yield 'lieux', n
    A, B = ([coins(q, p, k) for p in pieces(q) for k in ('POSITION', 'NORMAL', 'COLOR_0')] for q in (g, r)); na, nb = (sum(map(len, X)) // 3 for X in (A, B))
    haut = PLAFONDS.get(nom, nb * (1.15 if nom.startswith('bldg_') else 1.05))
    if na > haut: yield 'triangles', f'{na} pour {haut:.0f}'
    if len(A) != len(B) or not all(x.shape == y.shape and np.allclose(x, y, atol=1e-4) for x, y in zip(A, B)): yield 'refait', ''
def matiere(g, nom, bati, tout=0, bon=0):  # COLOR_0 et _SURF de chaque pièce
    for p in pieces(g):
        A = p['attributes']; C = acc(g, A['COLOR_0']) if 'COLOR_0' in A else np.zeros((1, 1)); s = g[0]['accessors'][A['_SURF']] if '_SURF' in A else None
        if C.dtype != '<u2' or C.shape[1] != 4 or C[:, 3].min() < 65535: yield 'couleur', ''
        if s is None and 'TEXCOORD_0' in A: continue  # carte de feuilles ou braise : elle a sa propre image
        if s is None: continue  # normal : _SURF sera posé par Claude
        if (s['type'], s['componentType'], s.get('normalized', False)) != ('VEC4', 5123, False): yield 'surf', ''; continue
        S, T = coins(g, p, '_SURF'), coins(g, p, 'POSITION'); x = S[:, 0, 0]; aire = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
        if S[..., 0].max() > 18 or np.ptp(S[..., 0], axis=1).any(): yield 'case', ''
        e, h = (S[:, 1] - S[:, 0]) / 512, (S[:, 2] - S[:, 0]) / 512; m = (x >= 1) & (x <= 16) & (aire > 1e-3); tout += aire[m].sum()
        k = (e[:, 1] * h[:, 2] - e[:, 2] * h[:, 1])[m] / aire[m]  # surface en u, v / surface réelle ; négative = image retournée ; remparts : u x 2,05
        bon += aire[m][(k > .5) & (k < (2.4 if nom in ('castle_wall_walk', 'castle_wall_z5') else 1.2))].sum()
        if re.match('bldg_|house_|hall_|tavern_|castle_', nom): bati += [aire[x > 0].sum(), aire.sum()]
    if tout and bon < .95 * tout: yield 'echelle', f'{bon / tout:.0%}'
def glb():
    REGLES = {'nombres': ('ni NaN ni infini', 'aucun fautif'), 'formats': ('lisible, ni Draco, ni meshopt, ni KTX2', 'aucun fautif'), 'triangles': ('décor : triangles', '105 % de main, bâtiments 115 %, ou le plafond du lot'),
              'main': ('décor : recette, nœuds, matières, nombre de pièces', 'ceux de main'), 'lieux': ('décor : sock_ et pivots en place', '2 cm au plus, sock_perch 30 cm'),
              'couleur': ('décor : COLOR_0 en VEC4 16 bits', 'alpha 65535 partout'), 'surf': ('décor : _SURF, seulement si présent', 'VEC4 UNSIGNED_SHORT non normalisé'),
              'case': ('décor : _SURF x', '0 à 18, le même sur les 3 sommets'), 'echelle': ('décor : _SURF y et z', '512 par mètre, image non retournée, sur 95 % de la surface')}
    pb, n, nd, bati = {k: {} for k in [*REGLES, 'refait']}, 0, 0, np.zeros(2)
    for f in sorted((ROOT / 'www/models').glob('**/*.glb')):
        n += 1; r = REF and REF / f.relative_to(ROOT); r = lire(r) if r and r.exists() else None
        try:
            g = lire(f); flottants = [i for i, a in enumerate(g[0]['accessors']) if a['componentType'] == 5126 and 'bufferView' in a]
            if INTERDITS & {*g[0].get('extensionsUsed', [])}: pb['formats'][f.stem] = ''; continue
            if not all(np.isfinite(acc(g, i)).all() for i in flottants): pb['nombres'][f.stem] = ''; continue
            if 'make_decor' not in (r or g)[0]['asset'].get('generator', ''): continue  # la suite ne vise que le décor
            nd += 1; pb.update({k: {**pb[k], f.stem: t} for k, t in [*(compare(g, r, f.stem) if r else ()), *matiere(g, f.stem, bati)]})
        except Exception as e: pb['formats'][f.stem] = f'illisible ({e!r})'
    for k, (quoi, attendu) in REGLES.items():
        dit(not pb[k], f'glb {quoi}', f"{len(pb[k])} fautif(s) sur {nd if 'décor' in quoi else n} {', '.join(f'{m} {t}'.strip() for m, t in [*pb[k].items()][:8])}", attendu)
    if bati[0]: plage('glb bâtiments : part de la surface qui a une case (_SURF x > 0)', bati[0] / bati[1], .9, 1)
    print('• glb :', f"{len(pb['refait'])} modèle(s) du décor de forme ou de couleur changée {', '.join(pb['refait'])}" if REF else "sans --ref, rien n'est comparé à main")
def noms():
    if not REF: return dit(False, 'noms', 'pas de --ref', 'un clone de main')
    liste = lambda d: {f.relative_to(d).as_posix() for f in d.rglob('*') if f.is_file() and not {'.git', 'node_modules', '__pycache__'} & {*f.relative_to(d).parts}}
    a, b = liste(ROOT), liste(REF); modif = {f for f in a & b if not filecmp.cmp(ROOT / f, REF / f, False)}
    for quoi, L in (('fichiers supprimés', b - a), ('noms neufs en _v2, _v3, _v4', {f for f in a - b if re.search(r'_v\d+(\.|_)', Path(f).name)}),
                    ('fichiers modifiés hors zone', {f for f in modif if not re.match(r'www/(models|textures)/|scripts/|www/src/(foot|shape|body|gear)_data\.js$', f)}),
                    ('fichiers neufs non permis', {f for f in a - b if not f.startswith(('scripts/', 'livraison/')) and f != 'controle_grok.py'} - NOUVEAUX)): dit(not L, f'noms : {quoi}', f'{len(L)} ' + ', '.join(sorted(L)[:12]), 'aucun')
    ko = lambda d, L: sum((d / f).stat().st_size for f in L if f.startswith('www/')) / 1024
    plage(f'noms : {len(modif)} fichier(s) modifié(s), {len(a - b)} neuf(s) ; Ko ajoutés à www', ko(ROOT, a) - ko(REF, b), -1e4, 5000)
TOUT = {f.__name__: f for f in (sols, eau, feuilles, habits, visages, decor, glb, noms)}
if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument('--root', default='.')
    p.add_argument('quoi', nargs='*', default='tout', choices=[*TOUT, 'tout']); p.add_argument('--ref'); p.add_argument('--nouveaux')
    sys.stdout.reconfigure(encoding='utf-8'); o = p.parse_args(); ROOT, REF = Path(o.root).resolve(), o.ref and Path(o.ref).resolve()
    NOUVEAUX = {*('www/' + f for f in NEUFS), *(open(o.nouveaux, encoding='utf-8').read().split() if o.nouveaux else ())}
    for n in TOUT if 'tout' in o.quoi else o.quoi: print('---', n); TOUT[n]()
    print(f'--- {rates} ✗' if rates else '--- tout est ✓'); sys.exit(rates > 0)
