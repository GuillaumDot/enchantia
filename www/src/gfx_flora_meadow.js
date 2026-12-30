// www/src/gfx_flora_meadow.js — Ce qui pousse au sol d'une case sans arbre, pour gfx_flora (rendu seul : rien ne bloque, rien n'est écrit
// dans la grille) : reconquête ou milieu naturel (gfx_flora_wild.js), cailloux, roseaux et fougères du biome, puis le tapis d'herbe
// (nappes hautes et rases) et les fleurs en taches d'une espèce dominante (flora_patch.js). Le même tapis sert aux lieux entretenus
// (gfx_flora_edge.js : pelouse rase, jardins). Chaque usage a son propre tirage : ni rangs, ni trame de 2 m.
// En lisière (s.k, s.nb), plantes basses et densités glissent vers le biome d'en face (flora_kind.lowBiome), les teintes se mélangent.
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { BIOME } from './biome.js';
import { FEAT, FC } from './biome_feat.js';
import { hydroAt, hydroLook } from './flora_hydro.js';
import { grassLife, seasonGrass, springGrass, FLOWER_K } from './gfx_flora_life.js';
import { wildFlora, naturalFlora, GRASS_H, GRASS_N } from './gfx_flora_wild.js';
import { meadowPatch } from './flora_patch.js';
import { lowBiome } from './flora_kind.js'; import { soilAt } from './soil.js';
import { VAR, variantOf } from './biome_var.js';

const _c = new THREE.Color(), _w = new THREE.Color(1, 1, 1), _h = new THREE.Color(), _n = new THREE.Color(), HL = {}, P = {};
const hi = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const hc = (x, y, k) => hi(x, y, k) / 4294967296;
const GRASS = [0x8a9a48, 0x6a7c3c, 0x587038, 0x84804a, 0x8e8652, 0x968050, 0x94a44e, 0x6c6a44, 0x9a9a84, 0x8f8a58].map((c) => new THREE.Color(c)); /// teinte de l'herbe par biome (linéaire après x0.55 « Dark Diorama »)
const TUFTS = [3, 2, 1, 2, 2, 2, 2, 1, 0, 1]; // touffes par case (palier 1)
const TINT = meadowPatch.SPEC.map((s) => new THREE.Color(s[0])), _hg = new THREE.Color(); let HG = -1; // teintes prêtes : la conversion d'espace de couleur ne se refait pas à chaque touffe
const DRY = new THREE.Color(0xb4a258), LUSH = new THREE.Color(0x587e36); // herbe des sols secs (paille) et des sols frais (vert profond)

// Case sans arbre, hors route et hors roche. fc : code de curiosité, ft : la curiosité ; wet : berge, sol trempé.
export function groundFlora(F, ctx, x, y, gy, b, v, st, ft, fc, cover) {
  const own = b.b, nb = b.nb, bi = lowBiome(b, x, y); if (bi !== own) { b.b = bi; b.nb = own; } // case de lisière gagnée par le biome d'en face
  const surf = v & 15, h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13), jx = (h2 - 0.5) * 1.1, jz = (h3 - 0.5) * 1.1, dark = lowBiome.shade(b);
  const forest = bi === BIOME.PINEWOOD || bi === BIOME.DEEPWOOD || bi === BIOME.BIRCH, wet = b.e < 0.24 || b.w > 0.55 || bi === BIOME.MARSH || bi === BIOME.BOG || fc === FC.SHORE;
  const shade = surf > 1 ? 0 : st < 5 ? (wildFlora(F, ctx, x, y, gy, b, st, cover), 0) : naturalFlora(F, ctx, x, y, gy, b, cover, wet); // reconquête, ou lisière et sous-bois
  const hr = hc(x, y, 14), stones = surf < 2 || surf === 7 ? soilAt.stones(ctx.state ? ctx.state.seed : 0, x, y) : 0; // pierres par amas, au pied des pentes et près des dalles : jamais une ici, une là
  if (hr < ((bi === BIOME.HIGHLAND || bi === BIOME.ALPINE ? 0.05 : bi === BIOME.HEATH || bi === BIOME.SHORE ? 0.03 : 0.008) * 2 + b.s * 0.26) * stones && b.c < 0.5) F.put(ctx, 'rock', x, y, gy - 0.15, 6, 0.3 + h1 * 0.35, 0.3 + h2 * 0.4, 0.3 + h3 * 0.3, jx, jz, _c.setScalar(0.9 + h1 * 0.2)); // + blocs sur les pentes
  else if (forest && st >= 3 && hr > 0.955) F.put(ctx, 'stump', x, y, gy, 6, 0.9 + h1 * 0.4, 0.9 + h2 * 0.3, 0.9 + h1 * 0.4, jx, jz, _w);
  if (wet && cover !== 1 && h3 < 0.3) F.put(ctx, h3 < 0.12 ? 'reedbank' : 'reeds', x, y, gy, 7, 0.7 + h1 * 0.4, 0.7 + h2 * 0.4, 0.7 + h1 * 0.4, (h1 - 0.5) * 1.4, (h2 - 0.5) * 1.4, _w);
  if (forest && cover !== 1 && st >= 2 && h2 < (bi === BIOME.DEEPWOOD ? 0.5 : 0.28)) F.put(ctx, 'fern', x, y, gy, 8, 0.45 + h3 * 0.4, 0.8 + h1 * 0.7, 0.45 + h3 * 0.4, jz, (h1 - 0.5) * 1.3, _c.setScalar(dark));
  if (surf === 1 && h2 < 0.03 + stones * 0.35) F.put(ctx, 'pebble', x, y, gy, 5, 0.8 + h1 * 0.6, 0.8, 0.8 + h3 * 0.6, jx, jz, _w);
  if (surf === 0 || (surf === 1 && wet)) groundFlora.carpet(F, ctx, x, y, gy, b, st, surf, shade, fc === FC.ASH ? -1 : ft && ft.k === FEAT.GLADE ? 1 : 0, ft);
  b.b = own; if (nb !== undefined) b.nb = nb;
}

// Tapis d'herbe et fleurs d'une case. spot : -1 cendre (rien), 1 clairière fleurie, 2 jardin fleuri (gd : { hue, hue2 }), 3 pelouse entretenue.
groundFlora.carpet = (F, ctx, x, y, gy, b, st, surf, shade = 0, spot = 0, gd = null) => {
  const bi = b.b, tier = ctx.tier | 0, winter = GLOBAL_UNIFORMS.uWinterFactor.value > 0.45, fs = ctx.grid.fs | 0; if (spot < 0 || bi === BIOME.ALPINE) return; // sol brûlé, névés : rien ne pousse
  const L = grassLife(ctx, x, y); if (L.kind >= 0 && surf === 0) ctx.floraKind = L.kind; else if (fs === 2 && ctx.floraKind < 0 && surf === 0 && (st >= 4 || bi === BIOME.PINEWOOD || bi === BIOME.DEEPWOOD || bi === BIOME.BIRCH)) ctx.floraKind = 10; // pré brouté, boutis ; feuilles mortes d'automne
  if (L.clods) F.put(ctx, 'pebble', x, y, gy, 5, 1.2 + hc(x, y, 11), 0.9, 1.2 + hc(x, y, 12), hc(x, y, 12) - 0.5, hc(x, y, 13) - 0.5, _c.setRGB(0.42, 0.33, 0.24)); // mottes retournées
  const p = meadowPatch(ctx.state ? ctx.state.seed : 0, x, y, P), va = variantOf(b), ve = va ? variantOf.edge(b) : 0, wild = st >= 3 ? 1 : st === 2 ? 0.6 : 0, tall = p.tall * wild * (va === VAR.OLD || va === VAR.SCREE ? 1 - ve : 1);
  const more = va === VAR.SCREE ? -2 * ve : va === VAR.ALP || va === VAR.FLOWERS ? ve : va === VAR.OLD || va === VAR.THICKET ? -0.6 * ve : 0; // variantes : pierrier presque nu, alpage et pré fleuri drus, sous-bois clair
  const dens = (spot > 0 && spot < 3 ? 3 : TUFTS[bi]) - (tier === 0 ? 1 : 0) + (tier === 2 ? 1 : 0) + GRASS_N[st] - shade + L.dn + more + (st >= 2 ? p.dn : p.dn * 0.5);
  const hy = hydroAt(ctx.state, x, y), hk = hy < 0 ? 0 : hydroLook(hy, HL).w * 0.4; if (hk) { if (HL.grass !== HG) _hg.setHex(HG = HL.grass); _h.copy(_hg).multiplyScalar(1.82); } // l'eau nourrit l'herbe (flora_hydro.js) : teinte, hauteur, densité ; 1,82 = 1 / 0,55 (recette Dark Diorama)
  const nd = Math.floor((hk && dens > 0 ? dens * (1 + (HL.dk - 1) * 0.7) : dens) + hc(x, y, 110)), gh = GRASS_H[st] * L.hk * (hk ? 1 + (HL.hk - 1) * 0.6 : 1) * (wild ? 0.86 + tall * 0.95 : 1);
  const dry = Math.min(0.75, Math.max(0, (0.42 - b.m) * 1.6 + b.s * 0.3) + L.dry + seasonGrass(fs) + tall * 0.16), lush = Math.min(0.5, (st === 0 ? 0.25 : Math.min(0.4, Math.max(0, (b.m - 0.58) * 1.5))) + L.lush + springGrass(fs)); // fauché court près des hommes ; paille sur sol sec et sur les nappes montées en graine, vert profond sur sol frais
  const mt = lowBiome.t(b); _n.copy(GRASS[bi]); if (mt) _n.lerp(GRASS[b.nb], bi === b.b ? mt : 1 - mt);
  for (let i = 0; i < nd; i++) { // une touffe : un tirage pour la place et la taille, un autre pour la teinte, la hauteur et le modèle
    const u = hi(x, y, 120 + i), w = hi(x, y, 140 + i), a = (w & 1023) / 1023, c2 = ((w >>> 10) & 1023) / 1023, s = 0.8 + ((u >>> 20) & 1023) / 1023 * 0.7;
    if (winter && a < 0.5) continue;
    _c.copy(_n).multiplyScalar(0.85 + c2 * 0.35).lerp(DRY, dry * (0.6 + a * 0.4)).lerp(LUSH, lush); if (hk) _c.lerp(_h, hk);
    F.put(ctx, w >>> 31 ? 'grass1' : 'grass2', x, y, gy, 120 + i, s, (0.72 + c2 * 0.76) * gh, s, ((u & 1023) / 1023 - 0.5) * 2, (((u >>> 10) & 1023) / 1023 - 0.5) * 2, _c);
  }
  if (winter || FLOWER_K[fs] <= 0) return;
  let rate = spot === 1 ? 1.5 : spot === 2 ? 2.4 : meadowPatch.rate(bi, fs) * (st < 2 ? 0.45 : 1), fl = p.fl;
  if (spot === 1) { fl = 1; p.hue = ft_hue(gd); p.mix = 0.3; } else if (spot === 2) { fl = 0.6 + 0.4 * hc(x, y, 111); p.hue = gd.hue; p.hue2 = gd.hue2; p.mix = 0.4; }
  else if (va === VAR.FLOWERS || va === VAR.BLOOM || va === VAR.ALP) { fl = Math.min(1, fl + (va === VAR.ALP ? 0.35 : 0.6) * ve); rate = Math.max(rate, ve * (va === VAR.ALP ? 0.7 : 1)); } // pré fleuri, lande en fleurs, alpage : les taches se rejoignent
  const n = Math.min(3, Math.floor(rate * (fl * 1.55 + 0.05) * FLOWER_K[fs] * (tier === 0 ? 0.8 : 1) + hc(x, y, 112))); // le cœur d'une tache en porte 1 à 3 par case ; hors des taches, une fleur çà et là
  for (let i = 0; i < n; i++) groundFlora.flower(F, ctx, x, y, gy, 150 + i, spot === 2 ? 0 : bi, meadowPatch.pick(p, hc(x, y, 113 + i)), 0, 0, 1, 2);
};
const ft_hue = (f) => (f ? (f.h >>> 5) % 5 : 0);

// Une fleur : espèce hue de la palette du biome bi, à (ox, oz) du centre de la case, écart tiré dans un carré de côté span.
groundFlora.flower = (F, ctx, x, y, gy, k, bi, hue, ox = 0, oz = 0, sc = 1, span = 0.4) => {
  const u = hi(x, y, k + 40), s = meadowPatch.species(bi, hue), a = (u & 1023) / 1023, q = ((u >>> 20) & 1023) / 1023, w = sc * s[2] * (0.9 + q * 0.6);
  F.put(ctx, 'flower', x, y, gy, k, w, sc * s[1] * (0.75 + a * 0.6), w, ox + (a - 0.5) * span, oz + (((u >>> 10) & 1023) / 1023 - 0.5) * span, _c.copy(TINT[meadowPatch.SPEC.indexOf(s)]).multiplyScalar(0.72 + q * 0.18));
};

// Une touffe isolée des lieux habités (pied de mur, poteau, bord de chemin), teinte du pays et de la saison ; s : largeur, h : hauteur.
groundFlora.tuft = (F, ctx, x, y, gy, k, b, ox, oz, s, h) => {
  const u = hc(x, y, k + 60), fs = ctx.grid.fs | 0; _c.copy(GRASS[b.b]).multiplyScalar(0.84 + u * 0.3).lerp(DRY, Math.min(0.7, seasonGrass(fs) + u * 0.12)).lerp(LUSH, 0.3 + springGrass(fs));
  F.put(ctx, u < 0.5 ? 'grass1' : 'grass2', x, y, gy, k, s, h, s, ox, oz, _c);
};
