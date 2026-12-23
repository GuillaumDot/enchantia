// www/src/lookout.js — Repérer de loin (pur, 0 DOM/Three/aléa). Du chemin de ronde ou de la plate-forme d'une tour, le guetteur voit plus loin
// que la portée où il sonne l'alerte (ward_watch.js) : des brigands ou des loups en lisière, une maison qui brûle dans le bourg, une
// charrette ou un voyageur sur la route. Il s'arrête, montre du doigt, crie ce qu'il voit et de quel côté ; les autres gardes du mur
// tournent la tête, les gens restés dehors près du danger courent s'abriter, le guet se fait plus attentif. Si le danger approche, c'est
// l'alerte. Le héros là-haut voit de même (stepLookout.from) et peut la donner. Tout est transitoire (s.wd.sp), rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { FAUNA, faunaName } from './fauna.js';
import { TC, townCell } from './settlement.js';
import { wd, placeById, raiseWard } from './ward.js';
import { visOf, seeRange } from './light.js';
import { eachBlaze } from './fire.js';
import { REACT } from './npc_react.js';

const FL = MATH_CAPS.FLAGS, T = {}, Q = {};
// Portée à pleine lumière (cases) depuis le mur, depuis une tour ; ce qu'en ôtent brume et pluie ; pas avant de redire la même chose, de
// signaler un autre voyageur ; durée où l'on montre du doigt ; cases autour du danger où les gens rentrent, autour du guetteur où l'on tourne la tête.
export const LOOK = Object.freeze({ wall: 20, tower: 24, fog: 7, again: 1200, see: 2400, hold: 40, flee: 9, near: 14 });
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
export const dirFr = (dx, dy) => DIRS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
const cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const farOf = (s, u) => (u.k < 0 || u.hi ? LOOK.tower : LOOK.wall) - (s.weather >= 1 && s.weather <= 3 ? LOOK.fog : 0);
const walled = (t, x, y) => townCell(x, y) !== TC.NONE && Math.hypot(x - t.x, y - t.y) < t.r + 4; // dans le lieu : ce n'est plus « au loin »

// Ce qu'on crie : « Des loups, au nord ! ».
function lineOf(s, what, tg, n, dir) {
  if (what === 'fire') return `Au feu ! Une maison brûle ${dir} !`;
  if (what === 'cart') return `Une charrette sur la route, ${dir}.`;
  if (what === 'hero') return `Un voyageur, ${dir}.`;
  if (what === 'bandit') return n > 1 ? `Des brigands, ${dir} !` : `Un homme en armes, ${dir} !`;
  const q = getNpc(s, tg, Q), e = s.ext[tg] || {}, k = e.kind || (e.boss ? 'wyrm' : ['wolf', '', 'bear', ''][q.beastVar & 3]), [one, many] = FAUNA[k] ? [faunaName.un(k).replace('u', 'U'), 'Des ' + FAUNA[k].frs] : k === 'wolf' ? ['Un loup', 'Des loups'] : k === 'bear' ? ['Un ours', 'Des ours'] : k === 'wyrm' ? ['Le wyrm', 'Le wyrm'] : ['Une bête', 'Des bêtes'];
  return `${n > 1 ? many : one}, ${dir} !`;
}

// Il s'arrête et regarde là-bas (x, y) ; les gardes du mur proches tournent la tête.
function stare(s, i, x, y, all) {
  const W = wd(s), u0 = W.up[i], n0 = getNpc(s, i, Q), ox = n0.gridX, oy = n0.gridY;
  for (const k in W.up) {
    const j = +k, u = W.up[k]; if (j === s.playerIdx || u.p !== u0.p || u.out || (j !== i && !all)) continue;
    if (j !== i) { const n = getNpc(s, j, Q); if (cheb(n.gridX, n.gridY, ox, oy) > LOOK.near) continue; }
    const r = s.rt && s.rt[j]; if (r) { r.face = 1; r.fx = x; r.fy = y; }
    if (!(u.w > 0) || u.ps) { u.ps = 1; u.w = Math.max(u.w, j === i ? LOOK.hold : LOOK.hold >> 1); u.ch = s.tick + u.w; }
  }
}

// Le guetteur i (en haut, état u) du lieu id : foes, êtres dangereux de la bulle ; R, portée de l'alerte ; menace(s, j, n, d, R) de ward_watch.
// Rend l'événement émis, ou null. Appelé une fois par seconde, hors alerte ; la distance se teste avant tout le reste.
export function stepLookout(s, i, id, u, foes, R, menace) {
  const W = wd(s), t = placeById(id); if (!t || u.out) return null;
  const n = getNpc(s, i, T), x0 = n.gridX, y0 = n.gridY, F = farOf(s, u), S = (W.sp || (W.sp = {}))[id] || (W.sp[id] = { t: 0, see: 0, key: '' });
  let tg = -1, bd = F + 1, what = '', c = 0, x = 0, y = 0;
  for (const j of foes) {
    const q = getNpc(s, j, Q), d = cheb(q.gridX, q.gridY, x0, y0); if (d > F || d <= R || walled(t, q.gridX, q.gridY) || d > seeRange(F, visOf(s, j))) continue;
    const w = menace(s, j, q, d, F * 2); if (!w) continue; c++; // de loin, tout prédateur compte, affamé ou non
    if (d < bd) { bd = d; tg = j; what = w; x = q.gridX; y = q.gridY; }
  }
  if (tg < 0) eachBlaze(s, (b) => { if (tg < 0 && !what && cheb(b.x, b.y, t.x, t.y) < t.r + 8 && cheb(b.x, b.y, x0, y0) < F * 2) { what = 'fire'; x = b.x; y = b.y; } });
  if (what) {
    const key = what + dirFr(x - t.x, y - t.y); if (S.t > s.tick && (S.key === key || what !== 'fire')) return null;
    S.t = s.tick + LOOK.again; S.key = key; stare(s, i, x, y, true); raiseWard(s, id, 1);
    if (what !== 'fire') for (let j = 0; j < s.npcCount; j++) { // les gens dehors, près du danger, rentrent
      const e = s.ext[j]; if (!e || e.town !== id || e.qt !== undefined || j === s.playerIdx || e.follow) continue;
      const q = getNpc(s, j, Q); if (cheb(q.gridX, q.gridY, x, y) > LOOK.flee || !(q.bitFlags & FL.CIVIL) || (q.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE || (s.rt && s.rt[j] && s.rt[j].in)) continue;
      (s.react || (s.react = {}))[j] = { act: 'shelter', t: s.tick + REACT.shelterT };
    }
    return emit(s, 'spot', i, id, what, tg, x, y, c);
  }
  if (S.see > s.tick) return null; // rien à craindre : qui vient par la route ?
  const p = getNpc(s, s.playerIdx, Q), C = s.wt && s.wt.cartAt;
  if (cheb(p.gridX, p.gridY, x0, y0) <= Math.min(F, seeRange(F, visOf(s, s.playerIdx))) && !walled(t, p.gridX, p.gridY) && Math.hypot(p.gridX - t.x, p.gridY - t.y) > t.r + 5) { what = 'hero'; x = p.gridX; y = p.gridY; tg = s.playerIdx; }
  else if (C) for (const q of C.values()) if (cheb(q.x, q.y, x0, y0) <= F && !walled(t, q.x, q.y) && Math.hypot(q.x - t.x, q.y - t.y) > t.r + 3 && q.st < 2) { what = 'cart'; x = q.x; y = q.y; break; }
  if (!what) return null;
  S.see = s.tick + LOOK.see; stare(s, i, x, y, false);
  return emit(s, 'see', i, id, what, tg, x, y, 1);
}
function emit(s, k, i, id, what, tg, x, y, n) {
  const o = getNpc(s, i, T), t = placeById(id), dir = dirFr(x - (what === 'fire' ? t.x : o.gridX), y - (what === 'fire' ? t.y : o.gridY)), e = { t: 'ward', k, idx: i, p: id, what, tg, n, x, y, dir, line: lineOf(s, what, tg, n, dir), tick: s.tick };
  s.events.push(e); return e;
}

// Le danger le plus proche que le héros voit d'en haut : { tg, what, d } ou null.
stepLookout.from = (s, menace) => {
  const u = s.wd && s.wd.up[s.playerIdx]; if (!u) return null;
  const p = getNpc(s, s.playerIdx, T), x0 = p.gridX, y0 = p.gridY, F = farOf(s, u); let b = null;
  for (let j = 0; j < s.npcCount; j++) { if (j === s.playerIdx) continue; const q = getNpc(s, j, Q), d = cheb(q.gridX, q.gridY, x0, y0); if (d > F || (b && d >= b.d) || !(q.bitFlags & (FL.HOSTILE | FL.BEAST)) || d > seeRange(F, visOf(s, j))) continue; const what = menace(s, j, q, d, F * 2); if (what) b = { tg: j, what, d }; }
  return b;
};
stepLookout.far = farOf;
