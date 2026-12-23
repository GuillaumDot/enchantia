// www/src/fauna_fate.js — Le sort des renards, lynx et goules, une fois par jour (pur, 0 DOM/Three ; aléa : tirages par hachage). Pas de
// quota : une portée naît au printemps d'un couple de renards repu, d'une lynx repue, d'un nid de goules qui a des tombes à ronger ;
// le petit grandit en huit jours, puis le jeune adulte part chercher son territoire — une niche libre (fauna_seed.niches), sinon il
// reste avec les siens : aucune bête ne quitte le pays ni ne s'efface. Deux jours de famine font changer de gîte ; le renard seul rejoint le plus proche, ou
// une compagne vient le trouver au printemps. Les chamois vivent en harde : wild_fate.herdDay les mène comme les cerfs. Enfin, une niche
// vide reçoit un arrivant (fauna_seed.faunaArrivals).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { registry, setState, note } from './causes.js';
import { bring, relocate } from './cause_acts.js';
import { FAUNA, faunaOf, faunaNpc, GROW } from './fauna.js';
import { niches, faunaArrivals } from './fauna_seed.js';
import { ghoulTap } from './fauna_ghoul.js';
import { floraSeason } from './pasture.js';

const FL = MATH_CAPS.FLAGS, N = {}, KINDS = { fox: 1, lynx: 1, ghoul: 1 };
export const FFATE = Object.freeze({ famine: 2, full: 100, ghoulFull: 80, feast: 3, lone: 90, mate: 8 });
const roll = (s, a, b, k) => (hash2D(a, s.day * 11 + b, s.seed ^ 0xfa7a) >>> 0) % k;

// Les petits de la faune grandissent (populateHerds.breed ne fait grandir que les bêtes d'avant). Retourne le nombre devenu adulte.
export function growFauna(s) {
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], F0 = faunaOf(e); if (!F0 || e.cub == null || s.day - e.cub < GROW) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    setNpc(s, i, { stage: 1, hp: F0.hp[1], maxHp: F0.hp[1], level: F0.lvl }); delete e.cub; k++;
  }
  return k;
}

function litter(s, g, sp, n) { // n petits naissent au gîte
  let k = 0;
  for (let m = 0; m < n; m++) {
    const i = bring(s, g.x, g.y, faunaNpc(sp, true, 60), { kind: sp, den: [g.x, g.y], home: [g.x, g.y], grp: g.id, lead: g.lead, cub: s.day });
    if (i >= 0) { g.ids.push(i); g.n++; k++; }
  }
  if (k) note(s, 'born', g.id, { n: k, x: g.x, y: g.y, sp });
  return k;
}

function leave(s, I, R, g, sp) { // un jeune adulte part : vers une niche libre, sinon hors du pays
  const go = g.ids.filter((i) => i !== g.lead && (getNpc(s, i, N).stage | 0) >= 1 && s.ext[i].cub == null).slice(-1); if (!go.length) return 0;
  const taken = [...I.G.values()].map((q) => [q.x, q.y]), c = niches(s, I, R, sp, taken)[0];
  if (c) {
    const id = registry(s).n++; R[id] = { k: FAUNA[sp].cause, sp, st: 'roam', d: s.day, p: [c.x, c.y] }; if (c.farm !== undefined) R[id].t = ['t', c.farm];
    for (const i of go) Object.assign(s.ext[i], { grp: id, den: [c.x, c.y], home: [c.x, c.y], lead: -1 });
    relocate(s, go, c.x, c.y); note(s, 'split', g.id, { to: id, n: 1, x: c.x, y: c.y }); return 1;
  }
  return 0; // plus un coin libre où s'établir : il reste avec les siens (la famille grossit, la faim et les prédateurs feront le compte)
}

function famine(s, I, R, g, r, sp) { // deux jours de faim : un autre gîte, s'il y en a un
  r.f = g.hun >= 160 ? (r.f | 0) + 1 : 0;
  if (r.f < FFATE.famine || g.near) return false;
  const c = niches(s, I, R, sp, [...I.G.values()].filter((q) => q !== g).map((q) => [q.x, q.y]))[0];
  if (c && relocate(s, g.ids, c.x, c.y)) { for (const i of g.ids) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y] }); if (c.farm !== undefined) r.t = ['t', c.farm]; setState(s, g.id, 'roam'); r.f = 0; note(s, 'move', g.id, { x: c.x, y: c.y }); return true; }
  setState(s, g.id, 'starve');
  return false;
}

function foxDay(s, I, R, g, r, winter) { // renards, rats géants : la famille qui vit de sa lisière ou de son trou
  const sp = g.sp, F0 = FAUNA[sp];
  if (famine(s, I, R, g, r, sp)) return;
  if (g.n === 1 && !g.near) { // seul : il rejoint le renard seul le plus proche, ou une compagne vient au printemps
    let o = null, bd = FFATE.lone;
    for (const q of I.G.values()) { if (q === g || q.sp !== sp || q.n !== 1 || q.near || !R[q.id]) continue; const d = Math.hypot(q.x - g.x, q.y - g.y); if (d < bd) { bd = d; o = q; } }
    if (o && relocate(s, g.ids, o.x, o.y)) { Object.assign(s.ext[g.ids[0]], { grp: o.id, den: [o.x, o.y], home: [o.x, o.y], lead: o.lead }); note(s, 'merge', g.id, { to: o.id }); return; }
    if (!winter && !roll(s, g.id, 1, FFATE.mate)) { const i = bring(s, g.x, g.y, faunaNpc(sp), { kind: sp, den: [g.x, g.y], home: [g.x, g.y], grp: g.id, lead: g.lead }); if (i >= 0) { g.ids.push(i); g.n++; g.ad++; note(s, 'come', g.id, { sp, n: 1 }); } }
    return;
  }
  if (g.n > (sp === 'fox' ? 2 : F0.room - 1) && !g.near && leave(s, I, R, g, sp)) return;
  if (!floraSeason(s) && g.ad >= 2 && g.hun < FFATE.full && g.n < F0.room && !roll(s, g.id, 2, F0.birth)) litter(s, g, sp, Math.min(F0.room - g.n, F0.litter[0] + roll(s, g.id, 3, 2))); // une portée au printemps
}

function lynxDay(s, I, R, g, r, winter) { // lynx, basilic, troll : le solitaire et son petit
  const sp = g.sp, F0 = FAUNA[sp];
  if (famine(s, I, R, g, r, sp)) return;
  if (g.n > 1 && !g.near && leave(s, I, R, g, sp)) return;
  if (!floraSeason(s) && g.n === 1 && g.hun < FFATE.full && !roll(s, g.id, 4, F0.birth)) litter(s, g, sp, F0.litter[0] + roll(s, g.id, 5, F0.litter[1] - F0.litter[0] + 1)); // au printemps
}

function ghoulDay(s, I, R, g, r) { // un nid repu qui a encore des tombes à ronger grossit ; affamé, il dépérit (life.js à 240)
  r.f = g.hun >= 160 ? (r.f | 0) + 1 : 0;
  if (r.st === 'feed' || r.st === 'dig') setState(s, g.id, 'den');
  if (g.hun < FFATE.ghoulFull && (r.gv | 0) >= FFATE.feast && g.n < FAUNA.ghoul.room && !roll(s, g.id, 6, FAUNA.ghoul.birth)) { r.gv -= 2; litter(s, g, 'ghoul', 1); }
}

// Un jour de jeu pour toute la faune de fauna.js. Retourne le nombre d'êtres nés ou arrivés.
export function stepFaunaDay(s, I, R) {
  const winter = s.season === 1; let born = 0;
  ghoulTap.day(s); growFauna(s);
  for (const g of [...I.G.values()]) {
    const r = R[g.id]; if (!r || !g.n || !KINDS[r.k]) continue;
    const n0 = g.n;
    if (r.k === 'fox') foxDay(s, I, R, g, r, winter); else if (r.k === 'lynx') lynxDay(s, I, R, g, r, winter); else ghoulDay(s, I, R, g, r);
    if (g.n > n0) born += g.n - n0;
  }
  return born + faunaArrivals(s, I, R);
}
