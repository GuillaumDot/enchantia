// www/src/trial_end.js — La peine, une fois dite (pur, 0 DOM/Three/aléa). Libre ou à l'amende, on repart chez soi ; le pilori jusqu'au soir, sur la
// place ; la geôle pour quelques jours ; l'exil : on est mené aux portes, et l'on refait sa vie dans un autre bourg ; la corde, le lendemain à huit
// heures (trial_rope.js). Celui que le héros regarde marche jusqu'à sa cellule ou jusqu'à la porte ; ailleurs, il y est. Un brigand gracié redevient
// un habitant. Un juge qui épargne ou qui pend un affamé le porte sur sa conscience, et le bourg s'en souvient (colère, nouvelles).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { TOWNS_LAW, LAWS } from './laws.js';
import { npcSentence, FINE } from './law_npc.js';
import { townPay } from './economy.js';
import { toCivil } from './cause_acts.js';
import { sway, soulOf, SOUL } from './soul.js';
import { personOf } from './npc_names.js';
import { cellNear } from './theft_law.js';
import { birth } from './tidings.js';
import { placeName } from './repute.js';
import { freeAt } from './crown.js';
import { bookMoot, mootSpot, personIs, personOfIdx, MOOT } from './moot.js';

const FL = MATH_CAPS.FLAGS, N = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
export const CRIMES = Object.freeze(['blood', 'theft', 'brawl', 'blade', 'curfew', 'stock', 'magic', 'faith', 'raid', 'treason', 'revolt', 'example', 'arson', 'escape', 'extort']);
export const CRIME_FR = Object.freeze({ blood: 'avoir versé le sang', theft: 'vol', brawl: 'rixe', blade: 'avoir tiré sa lame dans l\'enceinte', curfew: 'avoir bravé le couvre-feu', stock: 'avoir tué la bête d\'un autre', magic: 'sorcellerie', faith: 'blasphème',
  raid: 'brigandage', treason: 'trahison', revolt: 'avoir soulevé le bourg', example: 'mendicité et insolence', arson: 'avoir mis le feu', escape: 'avoir fui la geôle', extort: 'avoir rançonné les gens' });
export const PENS = Object.freeze(['free', 'fine', 'post', 'jail', 'exile', 'rope']);
export const SENTENCE = Object.freeze({ days: [0, 1, 3, 6, 8], fine: 25, post: 1110, walk: 60 }); // jours de geôle selon la peine prévue, amende d'un crime sans tarif, fin du pilori (18 h 30), minutes pour aller à sa cellule
const fem = (s, i, a, b) => (personOf(s, i).sex === 1 ? b : a);

// Prononce et applique la peine v.pen ; J : le juge (-1 : personne). Rend la parole du juge.
export function passSentence(s, it, v, J) {
  const i = personIs(s, it.a); if (i < 0) return null; if (i === s.playerIdx) return passSentence.hero ? passSentence.hero(s, it, v) : null; // trial_me.js
  const nm = personOf(s, i).first, key = CRIMES[it.c], e = s.ext[i], pen = v.pen, tn = it.t, top = v.why && v.why.find((w) => w[1] < 0); let say = '', tone = '';
  if (pen !== 'rope' && J >= 0 && it.l >= 4) sway(s, J, 'spare'); if (pen === 'rope' && J >= 0 && (getNpc(s, i, N).copper | 0) < 5 && key !== 'blood') sway(s, J, 'cruel');
  if (pen === 'free') { release(s, i, it); say = top && top[0] === 'hero' ? `On a répondu de toi, ${nm}. ${'Va, et ne me le fais pas regretter.'}` : top && top[0] === 'poor' ? 'On ne juge pas la faim. Va manger quelque chose.' : top && top[0] === 'young' ? 'À ton âge… Rentre chez toi. Et ne reviens pas ici.' : `Va, ${nm}. Que je ne t'y reprenne pas.`; tone = 'cheer'; }
  else if (pen === 'fine') { const n = getNpc(s, i, N), c = Math.min(n.copper | 0, FINE[key] || SENTENCE.fine); if (c) { setNpc(s, i, { copper: (n.copper | 0) - c }); townPay(s, tn, c); } release(s, i, it); say = c ? `Tu paieras. ${c} cuivres, à la caisse du bourg.` : 'Tu n\'as rien, alors tu travailleras pour le bourg.'; }
  else if (pen === 'post') { say = 'Au pilori, jusqu\'au soir. Que chacun voie ta tête.'; tone = 'boo'; e.jl = s.day + 1; it.next = 'post'; }
  else if (pen === 'jail') { const d = SENTENCE.days[it.l] || 3; say = `${d} jours de geôle. Ça laisse le temps de réfléchir.`; if (d === 1) say = 'Un jour de geôle. Ne reviens pas.'; if (key === 'raid') { const T = SETTLEMENTS[tn]; toCivil(s, i, T.x, T.y); } toCell(s, i, tn, d); } // le brigand qui purge sa peine sortira habitant, pas brigand
  else if (pen === 'exile') { say = `Tu quittes ${placeName(tn)}. Si on te revoit ici, ce sera la corde.`; tone = 'gasp'; banish(s, i, tn); }
  else { say = `${nm}, tu seras ${fem(s, i, 'pendu', 'pendue')} demain, à huit heures.`; tone = 'gasp'; e.cv = s.day; const r = bookMoot(s, { t: tn, k: 'rope', d: s.day + 1, m: MOOT.rope, a: it.a, c: it.c, l: it.l, ...(it.b ? { b: it.b } : {}) }); if (r) toCell(s, i, tn, 30); else { toCell(s, i, tn, 2); e.rope = 1; } }
  if (pen !== 'free' && pen !== 'fine') e.cv = s.day; // déjà condamné : la prochaine fois pèsera plus lourd
  mood(s, it, pen, v); it.v = PENS.indexOf(pen);
  if (s.w.nv && (pen === 'exile' || pen === 'rope' || (pen === 'free' && it.l >= 4) || pen === 'jail')) birth(s, 'verdict', { u: `vd:${it.i}`, at: tn, lv: pen === 'rope' ? 2 : 1, a: [i, it.c, it.v] });
  if (LAWS.includes(key)) s.events.push({ t: 'judged', idx: i, law: key, lvl: pen === 'rope' ? 4 : pen === 'jail' || pen === 'exile' ? 2 : pen === 'free' ? 0 : 1, town: tn, by: J, pub: 1, tick: s.tick });
  bookMoot.tell(s, it, 'judged', { idx: i, by: J, pen, law: key }); return { say, tone, to: i, k: 'verdict' };
}
function mood(s, it, pen, v) { // le bourg juge le juge : trop dur, il gronde ; trop doux pour du sang, il gronde aussi
  const u = s.w.rk && s.w.rk.ur && s.w.rk.ur[it.t]; if (!u) return; const k = CRIMES[it.c], grave = k === 'blood' || k === 'raid', poor = v.why && v.why.some((w) => w[0] === 'poor' && w[1] < 0);
  const d = pen === 'rope' ? (grave ? -3 : k === 'example' || k === 'revolt' ? 9 : poor ? 7 : 3) : pen === 'free' ? (grave ? 5 : -3) : poor && pen === 'exile' ? 3 : -1; u[0] = Math.max(0, Math.min(100, u[0] + d));
}
// Rendu à la vie de tous les jours : plus de cellule, plus de peine ; un brigand gracié prend un métier au bourg le plus proche.
export function release(s, i, it) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || !(n.bitFlags & FL.ALIVE)) return; for (const k of ['jl', 'go', 'rope']) delete e[k]; setNpc(s, i, { bitFlags: getNpc(s, i, N).bitFlags & ~FL.PRISON }); delete e.wtd;
  const m = it && mootSpot(it); if (it && CRIMES[it.c] === 'raid') { toCivil(s, i, m ? m.x : n.gridX, m ? m.y : n.gridY); if (s.ext[i]) s.ext[i].town ??= it.t; } if (s.rt) s.rt[i] = undefined;
  if (n.bitFlags & FL.PRISON && m) { const c = freeAt(s, ...m.at(1, 2)); setNpc(s, i, { gridX: c[0], gridY: c[1] }); } // jugé loin du héros : il n'a pas quitté sa cellule
}
const led = (s) => { const T = bookMoot.tr(s); return T.led || (T.led = new Map()); }; // qui l'on mène : i -> { x, y, end, cell [bourg, jours] | home [x, y] }
const seen = (s, x, y) => { if (s.playerIdx < 0) return false; const p = getNpc(s, s.playerIdx, {}); return Math.max(Math.abs(p.gridX - x), Math.abs(p.gridY - y)) <= NEAR; };
function toCell(s, i, tn, days) {
  const n = getNpc(s, i, N), r = cellNear(tn), jailed = n.bitFlags & FL.PRISON; s.ext[i].jl = s.day + days;
  if (jailed || s.ext[i].peer || !seen(s, n.gridX, n.gridY) || !r || !r.out) { // un invité ne se laisse pas mener : on l'y porte
    npcSentence.jail(s, i, tn, days); return; }
  const at = Math.hypot(r.out[0] - n.gridX, r.out[1] - n.gridY) < 48 ? r.out : gate(tn, n); led(s).set(i, { x: at[0], y: at[1], end: bookMoot.clock(s) + SENTENCE.walk, cell: [tn, days] });
}
const gate = (tn, n) => { const T = SETTLEMENTS[tn], G = (T.gates || []).map((g) => [Math.round(g.x ?? g[0]), Math.round(g.y ?? g[1])]).filter((g) => Number.isFinite(g[0])); return G.length ? G.reduce((a, g) => (Math.hypot(g[0] - n.gridX, g[1] - n.gridY) < Math.hypot(a[0] - n.gridX, a[1] - n.gridY) ? g : a)) : [Math.round(T.x), Math.round(T.y + T.r)]; };
// Banni du bourg tn : il refait sa vie dans le bourg d'à côté, sans toit au début.
export function banish(s, i, tn) {
  const T = SETTLEMENTS[tn], O = TOWNS_LAW.filter((o) => o.id !== tn), to = O.reduce((a, o) => (Math.hypot(o.x - T.x, o.y - T.y) < Math.hypot(a.x - T.x, a.y - T.y) ? o : a)), e = s.ext[i], n = getNpc(s, i, N), was = n.bitFlags & FL.PRISON;
  release(s, i, null); if (n.faction !== 1 || e.job === 'merc') { toCivil(s, i, to.x, to.y); } const at = freeAt(s, Math.round(to.x) + 1, Math.round(to.y) + 2), x = s.ext[i] || e;
  for (const k of ['house', 'wf', 'grp', 'lead', 'mcTo']) delete x[k]; x.nat ??= tn; Object.assign(x, { town: to.id, home: at, work: at, hearth: at });
  if (was || !seen(s, n.gridX, n.gridY)) { setNpc(s, i, { gridX: at[0], gridY: at[1] }); return; } const g = gate(tn, n); led(s).set(i, { x: g[0], y: g[1], end: bookMoot.clock(s) + SENTENCE.walk * 2, home: at });
}
// Chaque minute : ceux que l'on mène arrivent, ou sont déjà loin des yeux du héros.
export function stepLed(s) {
  const T = s._moot, M = T && T.led; if (!M || !M.size) return 0; const c = bookMoot.clock(s); let k = 0;
  for (const [i, q] of [...M]) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) { M.delete(i); continue; } const close = Math.max(Math.abs(n.gridX - q.x), Math.abs(n.gridY - q.y)) <= 1; if (!close && c < q.end && seen(s, n.gridX, n.gridY)) continue;
    if (q.back) { M.delete(i); k++; if (!close && !seen(s, n.gridX, n.gridY)) setNpc(s, i, { gridX: q.x, gridY: q.y }); if (s.rt) s.rt[i] = undefined; continue; } // l'orateur est rentré (moot_go.js)
    if (q.home && close && seen(s, n.gridX, n.gridY) && c < q.end) continue; // au seuil de la porte : il s'éloigne dès qu'on ne le voit plus
    M.delete(i); k++; if (q.cell) npcSentence.jail(s, i, q.cell[0], q.cell[1]); else setNpc(s, i, { gridX: q.home[0], gridY: q.home[1] }); if (s.rt) s.rt[i] = undefined;
  }
  return k;
}
// Pris sous les yeux du héros, il marche jusqu'à la geôle : on le remet où il était (at), et on l'y mène.
stepLed.walk = (s, i, at, tn) => {
  const n = getNpc(s, i, N), r = cellNear(tn), e = s.ext[i]; if (!(n.bitFlags & FL.PRISON) || e.peer || !r || !r.out || !seen(s, at[0], at[1])) return false;
  setNpc(s, i, { gridX: at[0], gridY: at[1], bitFlags: n.bitFlags & ~FL.PRISON }); delete e.go; toCell(s, i, tn, Math.max(1, e.jl - s.day)); return true;
};
stepLed.to = (s, i) => { const M = s._moot && s._moot.led, q = M && M.get(i); return q ? { x: q.x, y: q.y, fx: q.x, fy: q.y + 1 } : null; };
stepLed.free = (s, i) => { const M = s._moot && s._moot.led; return !!M && M.delete(i); };

// Le pilori : jusqu'au soir devant tout le monde ; les passants ont leur mot.
const JEER = ['Alors, on fait moins le malin ?', 'Regardez-moi cette tête !', 'Tiens bon. Ce soir, c\'est fini.', 'Voleur !', 'Ça t\'apprendra.', 'Tu veux de l\'eau ?'];
bookMoot.kind.post = {
  open(s, it) {
    const i = personIs(s, it.a); if (i < 0) return null; const left = Math.max(1, Math.floor((SENTENCE.post - it.m) / MOOT.gap)), B = [];
    for (let k = 0; k < left; k++) B.push({ i, say: '', k: 'jeer', run: k % 7 === 3 ? () => { const m = mootSpot(it), j = passer(s, m, i, it); return j >= 0 ? { i: j, to: i, say: JEER[(j + k) % JEER.length] } : null; } : null }); return B;
  },
  end(s, it) { const i = personIs(s, it.a); if (i >= 0) release(s, i, it); }, miss() {}, cast: () => ({ only: 1 }) };
function passer(s, m, i, it) { if (!m || !m.post) return -1; for (let j = 0; j < s.npcCount; j++) { if (j === i || j === s.playerIdx) continue; const n = getNpc(s, j, N); if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.ASLEEP | FL.BEAST)) === (FL.ALIVE | FL.CIVIL) && Math.max(Math.abs(n.gridX - m.post[0]), Math.abs(n.gridY - m.post[1])) <= 5 && (s.ext[j] || {}).town === it.t) return j; } return -1; }
