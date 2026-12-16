// www/src/found.js — Fondations : chaque construction épouse le relief (relief.js) au lieu de flotter ou de s'enterrer.
// Mur, palissade, clôture : la base suit la pente sur toute sa longueur (cisaillement k), d'un bout au voisin ; bâtiment, tour :
// posé au niveau de son centre (même hauteur que le pas du héros), soubassement de pierre jusqu'au sol en contrebas ;
// petit décor : enfoncé du côté haut pour ne jamais flotter. Emprise lue dans le modèle (gfx_found), en mètres.
import { heightAt } from './relief.js';

const C = 2;
export const FOUND = {
  LINE: /castle_wall|wall_wood|palisade|fence|ruin_wall/, STONE: /castle_wall|ruin_wall/, // la pierre a un soubassement, le bois s'enfonce
  NONE: /stilt_hut|bridge|dock|pier|boat|gate|portcullis|banner|sign|lantern|mushroom|campfire|brazier/, // pilotis, quais, portes, poteaux : posés tels quels
  SMALL: /prop_|int_|market_stall|haystack|woodpile|anvil|laundry|tomb|pillar|bench|shrine|tent|cart|stump|log_|ore_|rubble/,
  KMAX: 0.7, MIN: 0.12, DEEP: 0.3, SINK: 0.45
};

const H = [];
function sample(grid, x, y, rot, X0, X1, Z0, Z1) { // hauteurs du sol sur une grille de l'emprise (u le long, v en travers)
  const c = Math.cos(rot), s = Math.sin(rot), nu = Math.min(6, 2 + Math.ceil((X1 - X0) / 2.5)), nv = Math.min(6, 2 + Math.ceil((Z1 - Z0) / 2.5));
  H.length = 0;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u = X0 + (X1 - X0) * i / (nu - 1), v = Z0 + (Z1 - Z0) * j / (nv - 1);
    H.push(u, heightAt(grid, x + (u * c + v * s) / C, y + (-u * s + v * c) / C));
  }
  return H;
}

// fp : emprise au sol du modèle {x0, x1, z0, z1} (m, non mis à l'échelle). Rend out = { y, k, pl } : base au point de pose,
// pente le long de x local (m/m), soubassement { y0, y1, cx, cz, w, d } (hauteurs au point de pose, suivant k) ou null.
export function fitOf(grid, key, x, y, rot, fp, sx = 1, sz = 1, out = {}) {
  const c0 = heightAt(grid, x, y); out.y = c0; out.k = 0; out.pl = null;
  if (!fp || FOUND.NONE.test(key)) return out;
  const X0 = fp.x0 * sx, X1 = fp.x1 * sx, Z0 = fp.z0 * sz, Z1 = fp.z1 * sz;
  if (FOUND.LINE.test(key) && X1 - X0 > 0.5) {
    const e0 = heightAt(grid, x + X0 * Math.cos(rot) / C, y - X0 * Math.sin(rot) / C), e1 = heightAt(grid, x + X1 * Math.cos(rot) / C, y - X1 * Math.sin(rot) / C);
    const k = Math.max(-FOUND.KMAX, Math.min(FOUND.KMAX, (e1 - e0) / (X1 - X0)));
    out.k = k; out.y = (e0 + e1) / 2 - k * (X0 + X1) / 2; // la ligne de base passe par le sol aux deux bouts : les pans voisins se rejoignent
    const h = sample(grid, x, y, rot, X0, X1, Z0, Z1); let lo = 0;
    for (let i = 0; i < h.length; i += 2) lo = Math.min(lo, h[i + 1] - (out.y + k * h[i]));
    if (!FOUND.STONE.test(key)) { out.y += Math.max(-FOUND.SINK, lo); return out; } // pieux et piquets plantés : rien ne flotte
    if (lo < -FOUND.MIN) out.pl = { y0: out.y + lo - FOUND.DEEP, y1: out.y - 0.02, cx: (X0 + X1) / 2, cz: (Z0 + Z1) / 2, w: (X1 - X0) * 1.01, d: (Z1 - Z0) * 1.04 };
    return out;
  }
  const h = sample(grid, x, y, rot, X0, X1, Z0, Z1); let lo = c0;
  for (let i = 1; i < h.length; i += 2) lo = Math.min(lo, h[i]);
  if (FOUND.SMALL.test(key)) { out.y = c0 - Math.min(FOUND.SINK, (c0 - lo) * 0.8); return out; } // tonneau, étal : enfoncé côté haut
  if (c0 - lo > FOUND.MIN) out.pl = { y0: lo - FOUND.DEEP, y1: c0 - 0.03, cx: (X0 + X1) / 2, cz: (Z0 + Z1) / 2, w: (X1 - X0) * 1.03, d: (Z1 - Z0) * 1.03 };
  return out;
}
