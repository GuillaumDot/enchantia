// www/src/mine_folk.js — Qui vit au fond (pur ; aléa = graine), à l'étage où l'on arrive comme au fond, dans une vieille mine comme dans une mine
// en activité. Chacun a sa raison d'être là : les rats géants vivent des restes ; dans une veine tarie, des glaneurs grattent les derniers piliers ;
// là où la paie a manqué, d'anciens mineurs piochent sans permis ce qui n'a jamais été remonté ; un basilic ou un troll tient le noir des mines des
// terres dures ; le cheval de fond tire les berlines et dort à l'écurie du bas. Les gens du fond vendent leur minerai et achètent leur pain
// (needs.js) ; les bêtes ont de l'eau qui suinte et de quoi ronger. Tout se pose quand le héros va descendre (mine_life.peopleMine), aussi dans une
// mine déjà vue avant cette version ; une mine vidée se repeuple avec les jours, hors de vue.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { generateUniqueNpcProfile } from './progression.js';
import { outfitNpc } from './outfit.js';
import { registry, causesOn } from './causes.js';
import { bring } from './cause_acts.js';
import { settle } from './fauna_seed.js';
import { ugOf, ugState, mineAt, UGS } from './mine_map.js';
import { gateOf, shaftOf } from './mine_walk.js';
import { UNDER, depthOf } from './under.js';

const FL = MATH_CAPS.FLAGS, N = {}, D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]], cheb = (x, y, u, v) => Math.max(Math.abs(x - u), Math.abs(y - v));
// seen, lamp : bits de l'état de la mine (peuplée ; des gens y ont pendu leurs lampes) ; big : cases d'une mine assez grande pour que des bêtes y vivent ;
// wild : zone à partir de laquelle un monstre tient le fond ; back : une chance sur back, chaque jour, qu'une mine vidée soit reprise ; full, wet : faim et soif des bêtes du fond.
export const DWELL = Object.freeze({ seen: 2, lamp: 4, big: 40, wild: 3, back: 7, full: 60, wet: 40 });
const roll = (s, U, k) => hash2D(U.m.x * 5 + k, U.m.y * 3 - k, s.seed ^ 0x3f0d) >>> 0;

// n cases libres de l'étage k, à peu près à d pas de l'entrée (de la descenderie, au fond), à deux pas au moins l'une de l'autre et de taken : { x, y, fx, fy }
// (fx, fy) : la roche à côté. wall : seulement contre la roche.
function spots(s, U, k, d, n, wall, taken = []) {
  ugOf.dig(U); const o = k === 1 ? gateOf(U) : shaftOf(U, k), L = [], out = [];
  for (const q of U.at.keys()) {
    const x = (q | 0) >> 16, y = (q << 16) >> 16; if (depthOf(x) !== k || s.blocked(x, y)) continue; const f = D4.find(([a, b]) => !U.at.has(ugOf.K(x + a, y + b))); if (wall && !f) continue;
    const c = cheb(x, y, o[0], o[1]); if (c < 3) continue; L.push([Math.abs(c - d) * 4 + (hash2D(x, y, s.seed ^ 0x51c) >>> 0) % 7, x, y, f || [1, 0]]);
  }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  for (const [, x, y, f] of L) { if (out.length >= n) break; if ([...taken, ...out].every((c) => cheb(c.x, c.y, x, y) >= 2)) out.push({ x, y, fx: x + f[0], fy: y + f[1] }); }
  return out;
}

// n mineurs sans maître s'établissent à l'étage d'entrée (st : 'glean', les restes d'une veine tarie ; 'poach', ce que l'ancienne équipe n'a jamais remonté).
function diggers(s, U, st, n, at) {
  const P = spots(s, U, 1, 7, n, true, at), H = P.length ? spots(s, U, 1, 11, n + 1, false, [...at, ...P]) : []; if (H.length < 2) return 0; at.push(...P, ...H);
  const C = registry(s), id = C.n, den = [H[0].x, H[0].y], ids = [];
  P.forEach((w, m) => {
    const h = H[1 + (m % (H.length - 1))], more = { grp: id, den, hearth: den, home: [h.x, h.y], work: [w.x, w.y], wf: [w.fx, w.fy], mj: 'hewer', pit: U.key, cls: 4 };
    const i = bring(s, w.x, w.y, { faction: 1, bitFlags: FL.CIVIL, level: 3 + (U.m.zone | 0) + (m ? 0 : 1), copper: 6 + roll(s, U, 20 + m) % 12 }, more); if (i < 0) return;
    generateUniqueNpcProfile(s, i); const e = Object.assign(s.ext[i], more, { lead: ids.length ? ids[0] : -1 }), a = getNpc(s, i, N).ageLife; if ((a & 7) < 3) setNpc(s, i, { ageLife: (a & ~7) | 3 }); // jamais un enfant seul au fond
    e.inv = Object.assign(e.inv || {}, { pickaxe: 1, torch: 1 }); setNpc(s, i, { primaryDisc: 4 }); outfitNpc(s, i); ids.push(i);
  });
  if (!ids.length) return 0; C.n++; C.g[id] = { k: 'pit', st, d: s.day, p: den }; ugState(s, U)[UGS.seen] |= DWELL.lamp; U.pr = null; return ids.length;
}
// tame : là où des gens vivent, les rats se sont faits à eux ; ils ne chargent personne et ne font fuir personne (threat.isThreat, npc_react.js).
const beasts = (s, U, sp, n, k, d, at, tame) => { const c = spots(s, U, k, d, 1, false, at)[0]; if (!c) return 0; at.push(c); const g = settle(s, sp, c, n); if (!g) return 0; if (tame) for (const i of g.ids) s.ext[i].calm = 1e12; return g.ids.length; };

// Le cheval de fond : descendu poulain, il ne revoit le jour que vieux ; il tire les berlines de la taille à la bouche.
function pony(s, U, at) {
  const c = spots(s, U, 1, 8, 1, false, at)[0]; if (!c) return 0; at.push(c); const lv = 1 + roll(s, U, 5) % 3;
  return bring(s, c.x, c.y, { faction: 3, bitFlags: FL.BEAST, beastVar: 3, stage: 0, copper: 0, level: lv, hp: 100 + lv * 15, maxHp: 100 + lv * 15 }, { kind: 'horse', lv, calm: 1e12, home: [c.x, c.y], den: [c.x, c.y], pit: U.key }) >= 0 ? 1 : 0;
}

// Peuple la mine U, une fois (fate : ce qui a fermé une vieille mine, '' en activité). Retourne { folk, beasts } ou null si c'est déjà fait.
export function dwell(s, U, fate) {
  if (!U || !causesOn(s) || (U.st && U.st[UGS.seen] & DWELL.seen)) return null; ugOf.dig(U); if (U.n < DWELL.big) return null; // une galerie à peine ouverte : la vermine viendra plus tard
  ugState(s, U)[UGS.seen] |= DWELL.seen; s.czi = null; const at = [], deep = spots(s, U, 2, 9, 1, false).length > 0, hard = U.wild && deep && U.m.zone >= DWELL.wild; let folk = 0, b = 0;
  if (!U.wild) { if (!U.made) b += pony(s, U, at); b += beasts(s, U, 'rat', 2, deep ? 2 : 1, deep ? 6 : 18, at, true); if (deep) b += beasts(s, U, 'rat', 1, 1, 14, at, true); return { folk, beasts: b }; }
  if (fate === 'dead') b += beasts(s, U, 'rat', 2 + roll(s, U, 2) % 2, 1, 8, at);
  else {
    folk = diggers(s, U, fate === 'dry' ? 'glean' : 'poach', fate === 'dry' ? 2 : 3, at); b += beasts(s, U, 'rat', 2, 1, 15, at, true);
    if (hard) b += beasts(s, U, fate === 'dry' ? 'basilisk' : 'troll', 1, 2, 12, at); else if (deep) b += beasts(s, U, 'rat', 2, 2, 8, at, true);
  }
  return { folk, beasts: b };
}

// Un jour : les bêtes du fond mangent et boivent sur place (rien à chasser là-dessous : elles partiraient ou mourraient) ; une mine vidée est reprise,
// par la vermine ou par d'autres mineurs sans maître, jamais sous les yeux du héros. fateOf : mine_life.js. Retourne le nombre d'arrivants.
export function stepDwell(s, fateOf) {
  if (s.ugd === s.day || !causesOn(s)) return 0; const first = s.ugd === undefined; s.ugd = s.day; const live = new Set(), p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N).gridX : 0, here = p < UNDER.EDGE ? mineAt(s, p, N.gridY) : null; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (s.dv.getInt16(i * 64 + 4, true) >= UNDER.EDGE || i === s.playerIdx) continue; const n = getNpc(s, i, N), e = s.ext[i] || {}; if (!(n.bitFlags & FL.ALIVE) || e.follow || e.tamed) continue;
    if (n.bitFlags & FL.BEAST) { const h = Math.min(n.hunger, DWELL.full), t = Math.min(n.thirst, DWELL.wet); if (h !== n.hunger || t !== n.thirst) setNpc(s, i, { hunger: h, thirst: t }); }
    if (e.grp !== undefined || e.pit !== undefined || e.peer) { const U = mineAt(s, n.gridX, n.gridY); if (U) live.add(U.key); }
  }
  if (first) return 0; s.czi = null;
  for (const U of ugOf(s).list) {
    if (U === here || live.has(U.key) || !U.st || !(U.st[UGS.seen] & DWELL.seen) || (hash2D(U.m.x + s.day, U.m.y - s.day, s.seed ^ 0x2bac) >>> 0) % DWELL.back) continue;
    const f = U.wild ? fateOf(s, U) : ''; k += f && f !== 'dead' && roll(s, U, s.day) % 2 ? diggers(s, U, f === 'dry' ? 'glean' : 'poach', 2, []) : beasts(s, U, 'rat', 2, 1, 9, [], f !== 'dead');
  }
  return k;
}

// Un habitant du fond quitte la mine (il suit le héros, on l'en a sorti) : il refait sa vie au jour, là où il est. Vrai s'il vient de le faire.
dwell.out = (s, i, n) => { const e = s.ext[i]; if (!e || e.pit === undefined || depthOf(n.gridX) || e.follow || e.tamed) return false; const c = [n.gridX, n.gridY]; for (const k of ['pit', 'mj', 'wf', 'grp', 'lead']) delete e[k]; Object.assign(e, { home: c, work: c, den: c, hearth: c }); return true; };
