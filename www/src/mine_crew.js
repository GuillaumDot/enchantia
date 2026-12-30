// www/src/mine_crew.js — L'équipe au fond (pur ; aléa = graine). À l'heure du travail, les mineurs passent la bouche et descendent pour de bon : les
// piqueurs aux fronts de taille (les prochaines cases du plan, mine_map.frontsOf), le herscheur entre le front et la salle, l'après-midi le boiseur le
// long des galeries et le porion dans la salle. À midi, le soir, quand la fosse ferme, ils remontent. La routine ne mène que ceux qui sont près du
// héros, dans la même couche (npc_routine, crochet layer = shift) ; les autres relèves se font ici, une fois par minute, sans que personne reste en
// bas la nuit. Et la mine avance : chaque piqueur abat une case par jour, à ses heures, sous les yeux de qui est là.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { scheduleAct } from './npc_routine.js';
import { ugOf, mineAt, frontsOf, growMine } from './mine_map.js';
import { mouthOf, gateOf, shaftOf, shutOf, landing, pass } from './mine_walk.js';
import { planCell, CK } from './mine_plan.js';
import { depthOf, surfX, underX, UNDER } from './under.js';
import { dwell, stepDwell } from './mine_folk.js'; import { fateOf } from './mine_life.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, OUT = FL.PRISON | FL.HOSTILE | FL.COMBAT | FL.FLEE | FL.DEAD, cheb = (x, y, u, v) => Math.max(Math.abs(x - u), Math.abs(y - v));
export const CREW = Object.freeze({ pace: 1, from: 7, to: 18, noon: 810 }); // cases abattues par piqueur et par jour, heures où l'on abat, l'après-midi

// Qui travaille dans quelle mine : clé -> [indices], refait à chaque minute de jeu. Mine du héros : les gens qu'il y emploie (domaine d.ug).
export function crewBelow(s, U) {
  const t = s.day * 1440 + s.minute; let C = s.ugc;
  if (!C || C.t !== t || C.n !== s.npcCount) {
    C = s.ugc = { t, n: s.npcCount, by: new Map(), of: new Map() }; const add = (key, i, j) => { let L = C.by.get(key); if (!L) C.by.set(key, L = []); C.of.set(i, { key, j, k: L.filter((q) => C.of.get(q).j === j).length }); L.push(i); };
    for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || !e.mj || e.mine === undefined || e.follow || e.unit !== undefined || !/^(hewer|putter|timberman|foreman)$/.test(e.mj)) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & OUT) && n.hp >= n.maxHp * 0.4) add(e.mine, i, e.mj); }
    for (const d of s.domains || []) if (d.ug) d.employees.forEach((m, q) => { const n = getNpc(s, m.idx, N); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & OUT) && !C.of.has(m.idx)) add(d.ug, m.idx, q % 3 === 2 ? 'putter' : 'hewer'); });
  }
  return C.by.get(U.key) || [];
}
const roleOf = (s, i) => (s.ugc && s.ugc.of.get(i)) || null;

// L'être i doit-il être au fond à cette heure ? act : ce que dit son emploi du temps (déjà en bas, la pluie du dehors ne le fait pas remonter).
function below(s, U, r, act, k) { return (act === 'work' || (act === 'shelter' && k > 0)) && !shutOf(s, U) && (r.j === 'hewer' || r.j === 'putter' || s.minute >= CREW.noon); }

// Son poste au fond : { x, y, fx, fy }.
export function postBelow(s, U, r) {
  ugOf.dig(U); let F = U.fr; if (!F || F.rev !== U.rev || F.n !== U.n) { F = U.fr = frontsOf(s, U, 6); F.rev = U.rev; F.n = U.n; }
  const hall = (i) => { const h = ugOf.hall(U, i) || gateOf(U); return { x: h[0], y: h[1], fx: h[0] + 1, fy: h[1] }; };
  if (r.j === 'foreman') return hall(0);
  if (r.j === 'hewer') return F.length ? F[r.k % F.length] : hall(r.k + 1);
  if (r.j === 'putter') { if ((Math.floor(s.minute / 12) + r.k) & 1 && F.length) { const f = F[r.k % F.length], q = { x: f.x - (f.fx - f.x) * 2, y: f.y - (f.fy - f.y) * 2, fx: f.fx, fy: f.fy }; return s.blocked && s.blocked(q.x, q.y) ? f : q; } const h = hall(0), g = gateOf(U, 1); return { ...h, fx: g[0], fy: g[1] }; }
  const W = U.plan.cells, i = (Math.floor(s.minute / 45) * 37 + s.day * 11 + r.k * 53) % Math.max(1, Math.min(U.n, W.length)), c = W[i]; let q = [planCell(U.m, c[0], c[1]), c[2]]; // le boiseur va d'un cadre à l'autre
  const x = underX(q[0][0], q[1]), y = q[0][1]; for (const [dx, dy] of ugOf.dirs) if (!U.at.has(ugOf.K(x + dx, y + dy))) return { x, y, fx: x + dx, fy: y + dy }; return { x, y, fx: x + 1, fy: y };
}

const aim = (r, x, y, fx, fy) => { const k = x * 65536 + y; if (r.mq !== k || (r.tx === r.mx && r.ty === r.my && r.mz !== r.leg)) { r.mq = k; r.mx = r.tx = x; r.my = r.ty = y; r.mz = r.leg; r.path = null; r.stuck = 0; } r.face = fx === undefined ? 0 : 1; if (r.face) { r.fx = fx; r.fy = fy; } };
const hop = (s, i, U, k, r) => { pass(s, i, U, k); r.mq = undefined; s.events.push({ t: 'mine_hop', idx: i, key: U.key, k, tick: s.tick }); return true; };

// Crochet de la routine (stepNpcRoutines.layer), avant de marcher : mène un mineur jusqu'à son poste, d'une couche à l'autre. Vrai : il vient de passer.
export function shift(s, i, n, r, act) {
  const e = s.ext[i]; if (!e || (!e.mj && !(n.bitFlags & FL.EMPLOYEE))) return false; if (e.pit !== undefined) { if (!dwell.out(s, i, n) && act === 'work' && !r.dv) aim(r, e.work[0], e.work[1], e.wf[0], e.wf[1]); return false; } // il vit au fond (mine_folk.js) : à l'heure du travail, sa case de roche
  const q = roleOf(s, i), U = q && ugOf(s).by.get(q.key), k = depthOf(n.gridX); if (!U) return false;
  const x = n.gridX, y = n.gridY, dn = below(s, U, q, r.dv ? actOf(s, i) : act, k); /* mené par un but (mind.js), son acte dit toujours « work » : l'heure décide */ if (!k && !dn) { if (r.mq !== undefined) { r.mq = undefined; r.act = ''; } return false; }
  const go = (c, w) => { if (cheb(x, y, c[0], c[1]) <= 1) return hop(s, i, U, w, r); if (r.tx === x && r.ty === y) r.mq = undefined; aim(r, c[0], c[1]); return false; };
  if (!k) return go(mouthOf(s, U), 'in');
  if (!dn) return k > 1 ? go(shaftOf(U, 2), 'up') : go(gateOf(U), 'out');
  const w = postBelow(s, U, q); if (depthOf(w.x) !== k) return go(shaftOf(U, k), k > 1 ? 'up' : 'down');
  aim(r, w.x, w.y, w.fx, w.fy); return false;
}

const actOf = (s, i) => scheduleAct('civil', s.minute, i, s.seed | 0, 0);
// Le héros vient de passer : l'équipe qu'il ne voyait pas est à son poste (mine_walk.useMine.after).
export function manStations(s, U, k) {
  for (const i of crewBelow(s, U)) {
    const q = roleOf(s, i), n = getNpc(s, i, N), d = depthOf(n.gridX); if (!below(s, U, q, actOf(s, i), 1)) continue; const w = postBelow(s, U, q); if (d === k && depthOf(w.x) === k) continue;
    const c = landing(s, i, w.x, w.y); setNpc(s, i, { gridX: c[0], gridY: c[1], bitFlags: getNpc(s, i, N).bitFlags & ~FL.ASLEEP }); if (s.rt && s.rt[i]) Object.assign(s.rt[i], { path: null, mq: undefined, in: 0 });
  }
}

// Personne ne reste au fond sans raison : le mineur blessé sorti de l'équipe, le commis qui a quitté la mine du héros, le poursuivant semé dans les
// galeries. Toutes les dix minutes, hors de la mine où se tient le héros, ils retrouvent le jour à la bouche. Les bêtes du fond y restent.
function strays(s, px, py, pk) {
  const here = pk ? mineAt(s, px, py) : null, C = s.ugc; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (s.dv.getInt16(i * 64 + 4, true) >= UNDER.EDGE || i === s.playerIdx) continue; const n = getNpc(s, i, N), e = s.ext[i] || {}; // d'abord la case : presque tout le monde est au jour
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.DEAD) || e.follow || e.tamed || e.peer || e.pit !== undefined || (C && C.of.has(i))) continue; const U = mineAt(s, n.gridX, n.gridY); if (!U || U === here) continue;
    const o = mouthOf(s, U), c = landing(s, i, o[0], o[1]); setNpc(s, i, { gridX: c[0], gridY: c[1] }); if (s.rt && s.rt[i]) s.rt[i] = null; k++;
  }
  return k;
}

// Une fois par minute de jeu : les relèves hors de vue, et l'avancement.
export function stepMineCrew(s, clk) {
  if (!clk || s.playerIdx < 0 || s.combat) return 0; const p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY, pk = depthOf(px), H = Math.floor(s.minute / 60); let cut = 0;
  stepDwell(s, fateOf);
  if (s.minute % 10 === 0 && ugOf(s).list.length) { crewBelow(s, ugOf(s).list[0]); strays(s, px, py, pk); }
  for (const U of ugOf(s).list) {
    if (U.wild) continue; const L = crewBelow(s, U); if (!L.length) continue; const inn = pk > 0 && surfX(px) >= U.x0 && surfX(px) <= U.x1 && py >= U.y0 && py <= U.y1, up = !pk && cheb(px, py, U.m.cave[0], U.m.cave[1]) <= NEAR + 6; let one = 0, hew = 0;
    for (const i of L) {
      const q = roleOf(s, i), n = getNpc(s, i, N), k = depthOf(n.gridX), dn = below(s, U, q, actOf(s, i), k); if (q.j === 'hewer') hew++;
      if (k && !dn && !(inn && pk === k)) { // l'heure est passée : on remonte
        if (up || inn) { if (!one) { one = 1; pass(s, i, U, inn && k > pk ? 'up' : 'out'); } } else { const e = s.ext[i], h = e.home || mouthOf(s, U), c = landing(s, i, h[0], h[1]); setNpc(s, i, { gridX: c[0], gridY: c[1] }); if (s.rt && s.rt[i]) s.rt[i] = null; }
      } else if (inn && !k && dn && !one) { one = 1; pass(s, i, U, 'in'); }
    }
    if (s.minute % 60 === 0 && H >= CREW.from && H < CREW.to && hew && !shutOf(s, U)) { const D = Math.max(1, Math.round(hew * CREW.pace)), h = H - CREW.from, T = CREW.to - CREW.from, c = Math.floor(((h + 1) * D) / T) - Math.floor((h * D) / T); if (c) cut += growMine(s, U, c, L[0]).length; }
  }
  return cut;
}
