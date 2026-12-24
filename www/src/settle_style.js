// www/src/settle_style.js — L'allure des bourgs selon le pays de leur zone (pur) : la clé `style` de chaque variante (zone_canon.js) se lit dans les
// murs, les clôtures et la couleur de la pierre. Appelé par settlement.js : un bourg sait son pays dès qu'il est fondé.
//   settleStyle(T, seed)     t.pays (style du pays), t.style (bois, pierre, pilotis : maisons et enceinte), t.fk (clôture par défaut, fence_line.js), t.tint
//                            (teinte des murs, gfx_town.js) ; un bourg fortifié ou une ville close garde son enceinte
//   settleStyle.steps(T)     murets en gradins au fil des courbes de niveau, autour des bourgs en terrasses et des coteaux (avant fitFences)
//   settleStyle.frame(t, P, s)  boisage et chevalement du carreau de mine (settle_feat.mine) au pays des galeries
import { TC, hf, at, put } from './settle_grid.js';
import { probe, wetAt, bank } from './settle_land.js';
import { variantOf } from './zone_canon.js';
import { fenceRun } from './fence_line.js';

export const STYLES = Object.freeze({
  river: {}, harbor: {}, // la vallée est le pays de référence ; le port se lit dans son bassin et son chenal (settle_feat.js)
  terrace: { fence: 'stone', steps: 9 }, timber: { build: 'wood' }, hedge: { fence: 'hedge' }, drystone: { build: 'stone', fence: 'stone', steps: 6 },
  stilts: { build: 'stilt' }, ledge: { build: 'stone', fence: 'stone' }, canopy: { build: 'wood' },
  causeway: { build: 'stilt' }, gallery: { frame: 1 }, crypt: { build: 'stone', fence: 'stone', tint: [0.84, 0.9, 0.82] },
  basalt: { build: 'stone', fence: 'stone', tint: [0.36, 0.35, 0.39] }, ice: { build: 'stone', fence: 'stone', tint: [1.1, 1.24, 1.44] }, scorched: { build: 'stone', tint: [0.5, 0.42, 0.38] }
}); // build : murs des villages et hameaux ; fence : clôtures ; steps : murets de gradin par bourg ; tint : la pierre du pays

export function settleStyle(T, seed) {
  for (const t of T) {
    const key = variantOf.of(seed, t.zone).style, S = STYLES[key], small = t.kind === 'village' || t.kind === 'hamlet', fort = t.o && t.o.wall; t.pays = key; if (!t.r) continue;
    if (S.fence) t.fk = S.fence; if (S.tint) t.tint = S.tint; if (S.frame) t.frame = 1;
    if (!S.build || !small || fort || t.style === 'stilt') continue;
    if (S.build !== 'stilt') { t.style = S.build; continue; } // pilotis : là où le bourg n'a pas déjà son bassin
    if (t.zone === 4 || (t.kind === 'hamlet' && !settleStyle.old(seed))) { t.style = 'stilt'; t.feat = [...t.feat.filter((f) => f === 'mine' || f === 'lumber'), 'stilts', 'dock']; }
  }
}
settleStyle.old = (seed) => variantOf.combo(seed).join('') === '00012'; // le pays historique garde ses bourgs d'eau tels quels

settleStyle.steps = (T) => {
  for (const t of T) { const S = STYLES[t.pays]; if (!S || !S.steps || !t.r) continue; let n = 0;
    for (let k = 0; k < 40 && n < S.steps; k++) {
      const a = (k * 0.382 + hf(t.id, 0x5e1, 3)) * Math.PI * 2, d = t.r + 7 + (k % 5) * 3.2; let x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d; const P = []; let px = 0, py = 0;
      for (let i = 0; i < 9; i++) {
        const X = Math.round(x), Y = Math.round(y); if (at(X, Y) !== 0 || wetAt(X, Y) || bank(x, y) < 3) break; P.push([x, y]);
        const gx = probe(X + 2, Y).e - probe(X - 2, Y).e, gy = probe(X, Y + 2).e - probe(X, Y - 2).e, l = Math.hypot(gx, gy); let ux = -Math.sin(a), uy = Math.cos(a); if (S !== STYLES.terrace && l > 0.004) { ux = -gy / l; uy = gx / l; } // sur la butte, le cercle est la courbe de niveau
        if (px * ux + py * uy < 0) { ux = -ux; uy = -uy; } px = ux; py = uy; x += ux * 1.9; y += uy * 1.9;
      }
      if (P.length < 5 || P.some((p) => T.some((o) => (o.fences || []).some((r) => r.step && Math.hypot(r.p[0] - p[0], r.p[1] - p[1]) < 5)))) continue;
      for (const p of P) put(p[0], p[1], TC.CLEAR); // sa bande dégagée : ni arbre dessus, ni mare ni ruine en travers (biome_feat.js)
      fenceRun(t, P, 'stone').step = 1; n++;
    } }
};
settleStyle.frame = (t, P, s) => { // cadres de bois devant la bouche, étais en réserve, chevalement au-dessus du puits
  for (const u of [1.7, 0.2]) for (const sd of [-1, 1]) P(t, 'int_post', s.x + s.dx * u - s.dy * sd * 1.15, s.y + s.dy * u + s.dx * sd * 1.15);
  P(t, 'watchtower_wood', s.x + s.dx * 0.4 + s.dy * 4.2, s.y + s.dy * 0.4 - s.dx * 4.2, s.a); P(t, 'prop_fresh_logs_pile', s.x - s.dx * 1.4 - s.dy * 3.4, s.y - s.dy * 1.4 + s.dx * 3.4, s.a); P(t, 'woodpile', s.x - s.dx * 3.2 + s.dy * 0.8, s.y - s.dy * 3.2 - s.dx * 0.8, s.a);
};
