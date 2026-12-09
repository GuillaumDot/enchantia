#!/usr/bin/env python3
"""make_vfx_planche.py — planche comparative V1/V2 + réserves, et tableau des poids (VFX_V2_POIDS.md).
Usage : python make_vfx_planche.py [--v1 DIR] [--v2 DIR] [--res DIR] [--out PNG] [--md MD] [--report JSON]"""
import argparse, json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ap = argparse.ArgumentParser()
ap.add_argument('--v1', default='/workspace/enchantia/vfx_src/v1_backup/textures')
ap.add_argument('--v2', default='/workspace/enchantia/livrables/bloc1/www/textures')
ap.add_argument('--res', default='/workspace/enchantia/livrables/bloc1/reserve/textures')
ap.add_argument('--out', default='/workspace/enchantia/vfx_src/planche_v1_v2.png')
ap.add_argument('--md', default='')
ap.add_argument('--report', default='/workspace/enchantia/vfx_src/v2_report.json')
a = ap.parse_args()
FL = ['vfx_spell_flipbook', 'vfx_flip_fire', 'vfx_flip_frost', 'vfx_flip_shadow', 'vfx_flip_grisou', 'vfx_flip_blood']
TR = ['vfx_trail_steel', 'vfx_trail_fire', 'vfx_trail_frost', 'vfx_trail_shadow']
BG = (34, 32, 36)
font = ImageFont.truetype('DejaVuSans.ttf', 14); fsm = ImageFont.truetype('DejaVuSans.ttf', 11)
def comp(im):
    b = Image.new('RGBA', im.size, BG + (255,)); b.alpha_composite(im.convert('RGBA')); return b.convert('RGB')
def ld(p): return Image.open(p).convert('RGBA')
FR = [1, 2, 4, 6, 8, 10, 12, 14]; CS = 80; GAP = 3
def flip_row(im):
    row = Image.new('RGB', (len(FR) * (CS + GAP), CS), BG)
    for i, k in enumerate(FR):
        gy, gx = divmod(k, 4)
        row.paste(comp(im.crop((gx * 64, gy * 64, gx * 64 + 64, gy * 64 + 64)).resize((CS, CS), Image.LANCZOS)), (i * (CS + GAP), 0))
    return row
def variants(name):
    return [('V1', a.v1, name + '.webp'), ('V2', a.v2, name + '.webp'), ('réserve v2', a.res, name + '_v2.webp'), ('réserve v3', a.res, name + '_v3.webp')]
LW = 74
bw = LW + len(FR) * (CS + GAP); bh = 22 + 4 * (CS + GAP)
tw = LW + 128 * 4; th = 22 + 4 * (32 * 4 + GAP + 2)
W = 2 * bw + 3 * 14; H = 14 + 3 * (bh + 12) + 2 * (th + 12) + 30
sh = Image.new('RGB', (W, H), (26, 25, 28)); d = ImageDraw.Draw(sh)
d.text((14, 6), 'VFX V1 vs V2 (fond gris sombre) — frames 1,2,4,6,8,10,12,14 ; lignes : V1 / V2 / réserve v2 / réserve v3', fill=(220, 215, 210), font=font)
for i, nm in enumerate(FL):
    x = 14 + (i % 2) * (bw + 14); y = 28 + (i // 2) * (bh + 12)
    d.text((x, y), nm, fill=(230, 225, 215), font=font)
    for r, (lab, dr, fn) in enumerate(variants(nm)):
        yy = y + 22 + r * (CS + GAP)
        d.text((x, yy + CS // 2 - 6), lab, fill=(170, 165, 160) if r else (200, 160, 120), font=fsm)
        p = os.path.join(dr, fn)
        if os.path.exists(p): sh.paste(flip_row(ld(p)), (x + LW, yy))
y0 = 28 + 3 * (bh + 12)
for i, nm in enumerate(TR):
    x = 14 + (i % 2) * (tw + 40); y = y0 + (i // 2) * (th + 12)
    d.text((x, y), nm, fill=(230, 225, 215), font=font)
    for r, (lab, dr, fn) in enumerate(variants(nm)):
        yy = y + 22 + r * (32 * 4 + GAP + 2)
        d.text((x, yy + 50), lab, fill=(170, 165, 160) if r else (200, 160, 120), font=fsm)
        p = os.path.join(dr, fn)
        if os.path.exists(p): sh.paste(comp(ld(p)).resize((128 * 4, 32 * 4), Image.LANCZOS), (x + LW, yy))
sh = sh.crop((0, 0, W, y0 + 2 * (th + 12)))
sh.save(a.out)
print('planche', sh.size)
if a.md:
    rep = json.load(open(a.report)) if os.path.exists(a.report) else {}
    sz = lambda p: os.path.getsize(p) if os.path.exists(p) else None
    L = ['# VFX V2 — poids des fichiers', '', 'Budgets : flipbooks 256x256 ≤ 25 600 o ; traînées 128x32 ≤ 8 192 o. Tous les WebP sont RGBA avec perte (qualité/alpha_quality ajustées automatiquement).', '',
         '## Fichiers livrés (www/textures/) : V1 → V2', '', '| Fichier | Dim. | V1 (o) | V2 (o) | Δ | Budget | WebP q / alpha_q |', '|---|---|---:|---:|---:|---:|---|']
    for nm in FL + TR:
        fl = nm in FL; bud = 25600 if fl else 8192
        v1 = sz(os.path.join(a.v1, nm + '.webp')); v2 = sz(os.path.join(a.v2, nm + '.webp'))
        r = rep.get(nm + '.webp', {})
        L.append(f"| {nm}.webp | {'256x256' if fl else '128x32'} | {v1:,} | {v2:,} | {v2 - v1:+,} | {bud:,} | q{r.get('q', '?')} / a{r.get('aq', '?')} |".replace(',', ' '))
    L += ['', '## Variantes de réserve (reserve/textures/)', '', '| Fichier | Dim. | Taille (o) | Budget | WebP q / alpha_q |', '|---|---|---:|---:|---|']
    tot = 0
    for nm in FL + TR:
        fl = nm in FL; bud = 25600 if fl else 8192
        for v in ('v2', 'v3'):
            fn = f'{nm}_{v}.webp'; s = sz(os.path.join(a.res, fn)); r = rep.get(fn, {}); tot += s or 0
            L.append(f"| {fn} | {'256x256' if fl else '128x32'} | {s:,} | {bud:,} | q{r.get('q', '?')} / a{r.get('aq', '?')} |".replace(',', ' '))
    t1 = sum(sz(os.path.join(a.v1, n + '.webp')) for n in FL + TR); t2 = sum(sz(os.path.join(a.v2, n + '.webp')) for n in FL + TR)
    L += ['', f'**Totaux** — V1 : {t1:,} o ; V2 : {t2:,} o ; réserves (20 fichiers) : {tot:,} o ; V2 + réserves : {t2 + tot:,} o.'.replace(',', ' '), '',
          'Sauvegarde V1 : `/workspace/enchantia/vfx_src/v1_backup/` (textures + générateurs).']
    open(a.md, 'w').write('\n'.join(L) + '\n'); print('md', a.md)
