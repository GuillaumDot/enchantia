// www/src/gfx_flora_life.js — Ce que la vie fait au décor, pour gfx_flora (rendu seul) :
// - prés broutés (pasture.js) : herbe rase et jaunie, terre nue au-delà de PASTURE.BARE ; terre fumée : herbe drue, vert profond ;
//   terre fouillée par les sangliers : boue retournée et mottes ;
// - forêt vivante (forest_life.js) : chablis (souche arrachée, tronc couché, pousses dans la trouée), semis qui grandissent, chicot
//   noirci par la foudre ;
// - saisons de la flore (s.grid.fs) : printemps vert tendre et vergers en fleurs, automne roux et doré, hiver des feuillus brun gris.
import * as THREE from '../vendor/three.module.min.js';
import { PASTURE, pastureAt } from './pasture.js';

const _c = new THREE.Color(), _w = new THREE.Color(1, 1, 1), REG = [0, 0.09, 0.16, 0.27, 0.46];
const AUT = [new THREE.Color(0xc8762a), new THREE.Color(0xd9a432), new THREE.Color(0xa8402a), new THREE.Color(0x9a8a3a)]; // roux, or, pourpre, jaune passé
const SPRING = new THREE.Color(0xa8d070), BLOOM = new THREE.Color(0xf2dce6), BARE = new THREE.Color(0x6a5a48);
export const FLOWER_K = [2.2, 1, 0.35, 0]; // fleurs par saison de la flore

// Chablis, semis, chicot (s.cut tenu par forest_life.js) : sap = espèce pionnière (saplingOf de gfx_flora_wild).
export function natureCut(F, ctx, rc, x, y, gy, sap, h1, h2, h3, jx, jz) {
  const left = rc[2] - (ctx.grid.day | 0);
  if (rc[0] === 'snag') { F.put(ctx, 'dead', x, y, gy, 1, 0.85 + h1 * 0.3, 0.9 + h2 * 0.4, 0.85 + h1 * 0.3, jx, jz, _c.setRGB(0.2, 0.18, 0.17)); return; } // chicot fendu, noirci
  const span = rc[0] === 'fall' ? 14 : 12, e = Math.max(0, Math.min(4, Math.ceil((1 - left / span) * 4)));
  if (rc[0] === 'fall') { // le vieil arbre couché : souche arrachée, tronc en travers, mousse qui gagne
    F.put(ctx, 'stump', x, y, gy, 1, 1.1 + h1 * 0.3, 0.7 + h2 * 0.3, 1.1 + h1 * 0.3, jx, jz, _w);
    F.put(ctx, 'log', x, y, gy - 0.05, 66, 1 + h3 * 0.3, 1, 1 + h3 * 0.3, -jz, jx, _c.setRGB(0.86, 0.92, 0.8));
  }
  if (e >= 1) F.put(ctx, sap, x, y, gy, 2, REG[e], REG[e], REG[e], -jz * 0.6, jx * 0.6, _w); // la trouée se referme, le semis grandit
}

// Herbe d'une case selon la prairie : { dn touffes en plus/moins, hk facteur de hauteur, dry, lush, kind sol (-1 inchangé) }.
// Les mailles de 8 cases sont fondues entre elles (bilinéaire depuis leurs centres) et la terre nue tirée case à case : pas de carrés.
const OUT = { dn: 0, hk: 1, dry: 0, lush: 0, kind: -1, clods: false };
const at = (pa, tx, ty, i) => { const v = pa[(tx + 2048) * 4096 + (ty + 2048)]; return v ? v[i] | 0 : 0; };
function blend(pa, x, y, i) {
  const fx = (x - 3.5) / 8, fy = (y - 3.5) / 8, tx = Math.floor(fx), ty = Math.floor(fy), ax = fx - tx, ay = fy - ty;
  return (at(pa, tx, ty, i) * (1 - ax) + at(pa, tx + 1, ty, i) * ax) * (1 - ay) + (at(pa, tx, ty + 1, i) * (1 - ax) + at(pa, tx + 1, ty + 1, i) * ax) * ay;
}
export function grassLife(ctx, x, y) {
  const pa = ctx.grid && ctx.grid.pa;
  OUT.dn = 0; OUT.hk = 1; OUT.dry = 0; OUT.lush = 0; OUT.kind = -1; OUT.clods = false;
  if (!pa) return OUT;
  const gr = blend(pa, x, y, 0), fe = blend(pa, x, y, 1); if (gr < 1 && fe < 1) return OUT;
  const g = gr / 100, f = fe / 100, h = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 100;
  OUT.dn = (f > 0.5 ? 1 : 0) - (g > 0.7 ? 2 : g > 0.4 ? 1 : 0); OUT.hk = 1 - g * 0.55 + f * 0.25; OUT.dry = g * 0.35; OUT.lush = f * 0.4;
  if (h < (gr - PASTURE.BARE + 15) * 3) OUT.kind = 1; else if (h < (gr - PASTURE.BARE * 0.5) * 2.5) OUT.kind = 9; // terre nue, herbe pelée, tirées case à case
  const r = pa[pastureAt.key(x, y)]; if (r && r[2] && h % 3 === 0) { OUT.kind = 1; OUT.clods = true; } // boutis des sangliers
  return OUT;
}

// Teinte de saison d'un feuillage (arbre feuillu, buisson) ; orchard : arbre entretenu (verger, rue) qui fleurit au printemps.
export function seasonLeaf(c, fs, h, orchard) {
  if (fs === 2) return c.lerp(AUT[(h * 4) | 0], 0.55 + h * 0.25);
  if (fs === 3) return c.lerp(BARE, 0.55);
  if (fs === 0) return c.lerp(orchard ? BLOOM : SPRING, orchard ? 0.6 : 0.3);
  return c;
}
// Herbe de saison : jaunie l'automne, tendre au printemps.
export const seasonGrass = (fs) => (fs === 2 ? 0.25 : 0);
export const springGrass = (fs) => (fs === 0 ? 0.18 : 0);
