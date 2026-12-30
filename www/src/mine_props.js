// www/src/mine_props.js — Ce qui se trouve dans une galerie (pur ; aléa = graine) : cadres de bois tous les trois pas, là où la roche est des deux
// côtés, une lanterne à un cadre sur deux où l'on travaille (aucune dans une vieille mine : le noir), la voie des berlines dans l'axe, et dans les
// salles, au coin, de quoi vivre et travailler : berline, caisses, tonneau, éboulis, vieux os. Seul le coin d'une salle est occupé, jamais un
// passage : la case d'un objet est fermée (mine_map.cellAt), et l'objet s'en va quand une galerie s'ouvre à cet endroit. Refait quand la mine change.
import { hash2D } from './state.js';
import { ugOf, mineAt, UGS } from './mine_map.js';
import { planCell, CK } from './mine_plan.js';
import { underX, depthOf } from './under.js';

const WORK = ['wagon', 'prop_crate', 'prop_barrel', 'wagon', 'int_sacks'], WILD = ['rubble_pile', 'bones', 'prop_barrel', 'rubble_pile', 'prop_crate', 'wagon'], D4 = ugOf.dirs;
const dug = (U, x, y) => U.at.has(ugOf.K(x, y));
export const decode = (q) => [(q | 0) >> 16, (q << 16) >> 16]; // clé de U.at -> [x, y] du fond

// { frames: [[x, y, dx, dy, w, lampe]], rails: [[x, y, dx, dy, n]], things: [{ x, y, k, kind, rot }] } ; x, y : cases du fond ; frames : milieu du cadre.
export function propsOf(U) {
  if (U.pr && U.pr.rev === U.rev && U.pr.n === U.n) return U.pr; ugOf.dig(U);
  const R = U.pr = { rev: U.rev, n: U.n, frames: [], rails: [], things: [], solid: new Set() }, m = U.m, C = U.plan.cells, dir = (da, db) => [m.in[0] * da - m.in[1] * db, m.in[1] * da + m.in[0] * db];
  U.plan.parts.forEach((p, pi) => {
    if (p.at >= U.n) return; const h = hash2D(p.at * 7 + m.x, p.n * 3 + m.y, 0x71ab) >>> 0;
    if (p.kind === CK.way) {
      const [dx, dy] = dir(p.da, p.db), [sx, sy] = dir(p.db ? 1 : 0, p.da ? 1 : 0);
      for (let i = 1; i < p.len; i += 3) {
        const c = planCell(m, p.a + p.da * i, p.b + p.db * i), x = underX(c[0], p.k), y = c[1]; if (!dug(U, x, y) || !dug(U, x + sx * (p.w - 1), y + sy * (p.w - 1)) || dug(U, x - sx, y - sy) || dug(U, x + sx * p.w, y + sy * p.w)) continue; // la roche des deux côtés
        if (U.wild && (h >>> (i % 13)) % 4 === 0) continue; // dans les vieilles mines, il en manque
        R.frames.push([x + sx * (p.w - 1) / 2, y + sy * (p.w - 1) / 2, dx, dy, p.w, U.wild ? 0 : (((i / 3) | 0) + pi) % 2 === 0 ? 1 : 0]);
      }
    } else if (p.kind === CK.hall && p.at + p.n <= U.n && p.n >= 9) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = p.at; i < p.at + p.n; i++) { a0 = Math.min(a0, C[i][0]); a1 = Math.max(a1, C[i][0]); b0 = Math.min(b0, C[i][1]); b1 = Math.max(b1, C[i][1]); }
      [[a0, b0], [a0, b1], [a1, b0], [a1, b1]].forEach(([a, b], q) => {
        if ((h >>> (q * 4)) % 5 > 2) return; const [X, y] = planCell(m, a, b), x = underX(X, p.k); if (U.at.get(ugOf.K(x, y)) !== CK.hall) return;
        const open = D4.filter(([dx, dy]) => dug(U, x + dx, y + dy)); if (open.length !== 2 || !dug(U, x + open[0][0] + open[1][0], y + open[0][1] + open[1][1]) || nearShaft(U, x, y)) return; // un vrai coin, et loin de la descenderie
        const L = U.wild ? WILD : WORK; R.things.push({ x, y, k: p.k, kind: L[((h >>> 9) + q) % L.length], rot: Math.atan2(open[0][0] + open[1][0], open[0][1] + open[1][1]) }); R.solid.add(ugOf.K(x, y));
      });
      if (!U.wild || (p.k === 1 && !R.lit && U.st && U.st[UGS.seen] & 4)) { R.lit = 1; const c = planCell(m, (a0 + a1) / 2, (b0 + b1) / 2); R.frames.push([underX(c[0], p.k), c[1], ...dir(1, 0), 0, 2]); } // une lampe pend au milieu de la salle
    }
  });
  let n = 0; for (; n < 40; n++) { const a = planCell(m, n, 0), b = planCell(m, n, 1), t = [a, b].map((c) => U.at.get(ugOf.K(underX(c[0], 1), c[1]))); if (!t[0] || !t[1] || t[0] === CK.shaft || t[1] === CK.shaft) break; } // la voie, de la bouche au bout de la galerie de roulage
  if (n > 3) { const c = planCell(m, 0, 0.5); R.rails.push([underX(c[0], 1), c[1], m.in[0], m.in[1], n]); }
  return R;
}
const nearShaft = (U, x, y) => { const [X, Y] = planCell(U.m, U.plan.shaft[0], U.plan.shaft[1]); return Math.max(Math.abs(underX(X, depthOf(x)) - x), Math.abs(Y - y)) <= 1; };
propsOf.shut = (U, q) => !!U.plan && propsOf(U).solid.has(q); // ugOf.shut (posé par sim_core) : la grille ferme la case d'un objet (mine_map.cellAt)
// Ce qui éclaire autour de (x, y), rangé dans L (light.stepLight.mine) : les lanternes de l'équipe, et le jour qui entre par la bouche (sky 0..1).
propsOf.lamps = (s, x, y, sky, L) => {
  const U = mineAt(s, x, y); if (!U) return; for (const f of propsOf(U).frames) if (f[5] && Math.max(Math.abs(f[0] - x), Math.abs(f[1] - y)) <= 24) L.push([f[0], f[1], f[5] > 1 ? 5 : 4, 0.8, -1]);
  const c = planCell(U.m, 0, 0.5); if (depthOf(x) === 1) L.push([underX(c[0], 1), c[1], 6, sky, -1]);
};
