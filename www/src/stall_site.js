// www/src/stall_site.js — Les étals du monde, vus comme des stands de vente (pur, 0 DOM/Three/aléa). Chaque étal d'un bourg ou d'un
// lieu-dit a un côté marchand (derrière le comptoir), un côté client (devant) et de la place pour la file. Tout se lit sur le plan du
// lieu (t.props) et sur l'objet déplaçable (movables.js) : un étal poussé ailleurs sert là où il est ; porté à bras, il ne sert plus.
//   stallsOf(t)          les étals du lieu t : [{ id, t, x, y, rot, ux, uy }] (x, y : cases, fractions comprises ; (ux, uy) : vers le client)
//   stallAt(s, id)       l'étal là où il est, avec ses cases : { …, cx, cy, back: [x, y], front: [[x, y], …] }, ou null s'il ne sert pas
//   stallAt.local(S, px, pz)   le point (px, pz) (m) dans le repère de l'étal : { lx (le long du comptoir), lz (> 0 : côté client) }
//   stallAt.point(S, lx, lz)   l'inverse : [x, z] (m)
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { objById, MOVE } from './movables.js';
import { transientOf } from './climate.js';
import { solidAt } from './collide.js';

// behind, ahead : où se tient chacun, en cases depuis le milieu de l'étal ; wide : au plus de côté ; far : cases où l'on cherche une place
export const SITE = Object.freeze({ behind: 0.85, ahead: 0.85, wide: 0.95, line: 1.7, far: 2 });
const CM = 2, BY = new Map(), OF = new Map(); let built = false;
function cat() { // au premier usage, pas à l'import (cycles)
  if (built) return; built = true;
  for (const t of [...SETTLEMENTS, ...SITES]) {
    const L = []; if (t.kind !== 'mark') t.props.forEach((p, i) => { if (p.k !== 'market_stall') return; const rot = p.rot || 0, o = Object.freeze({ id: t.id * 1024 + i, t: t.id, x: p.x, y: p.y, rot, ux: Math.sin(rot), uy: Math.cos(rot) }); L.push(o); BY.set(o.id, o); });
    if (L.length) OF.set(t.id, L);
  }
}
const NONE = Object.freeze([]);
export function stallsOf(t) { cat(); return OF.get(t) || NONE; }
stallsOf.towns = () => { cat(); return [...OF.keys()]; };
stallsOf.all = () => { cat(); return [...BY.values()]; };

// Les cases libres d'un côté (dir : 1 devant, -1 derrière), de la mieux placée à la moins bonne.
function side(s, o, x, y, dir, want) {
  const L = [], R = SITE.far, cx = Math.round(x), cy = Math.round(y);
  for (let j = cy - R; j <= cy + R; j++) for (let i = cx - R; i <= cx + R; i++) {
    const dx = i - x, dy = j - y, lz = (dx * o.ux + dy * o.uy) * dir, lx = dx * o.uy - dy * o.ux;
    if (lz < 0.4 || lz > 1.5 || Math.abs(lx) > SITE.wide || solidAt(s, i, j)) continue;
    L.push([Math.hypot(lx * 0.8, lz - want), i, j]);
  }
  return L.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map((q) => [q[1], q[2]]);
}
// Rangé pour la journée ; refait si on l'a déplacé ou si le décor a bouché la place du marchand.
export function stallAt(s, id) {
  cat(); const c = BY.get(id), o = c && s.grid ? objById(s, id) : null; if (!o || (o.rec && o.rec[4] & (MOVE.HELD | MOVE.GONE))) return null;
  const T = transientOf(s), M = T.stA || (T.stA = new Map()), k = s.day * 1e6 + (o.x & 0x3ff) * 1024 + (o.y & 0x3ff); let S = M.get(id);
  if (S && S.k === k && !(S.back && solidAt(s, S.back[0], S.back[1]))) return S.back && S.front.length ? S : null;
  const x = c.x + o.x - o.hx, y = c.y + o.y - o.hy;
  S = { id, k, t: c.t, x, y, rot: c.rot, ux: c.ux, uy: c.uy, cx: o.x, cy: o.y, back: side(s, c, x, y, -1, SITE.behind)[0] || null, front: side(s, c, x, y, 1, SITE.ahead) };
  M.set(id, S); return S.back && S.front.length ? S : null;
}
stallAt.local = (S, px, pz) => { const dx = px - S.x * CM, dz = pz - S.y * CM; return { lx: dx * S.uy - dz * S.ux, lz: dx * S.ux + dz * S.uy }; };
stallAt.point = (S, lx, lz) => [S.x * CM + lx * S.uy + lz * S.ux, S.y * CM - lx * S.ux + lz * S.uy];
// La case (x, y) est-elle à qui tient un étal du lieu t (un pas autour) ou à ses clients ? On ne s'installe pas là (jour de marché).
stallAt.uses = (s, t, x, y) => stallsOf(t).some((o) => { const S = stallAt(s, o.id); return !!S && (Math.max(Math.abs(S.back[0] - x), Math.abs(S.back[1] - y)) <= 1 || S.front.some((c) => c[0] === x && c[1] === y)); });
