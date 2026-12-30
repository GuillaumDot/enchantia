// www/src/backyard.js — L'arrière-cour d'une maison neuve (pur, 0 DOM/Three/aléa) : derrière chaque maison bâtie en cours de partie, le foyer clôt un bout de terrain et en
// vit, selon son métier : potager et poulailler, claies à sécher, bois fendu. Elle pousse de jour en jour : le plessis, la terre bêchée, l'appentis, la récolte ;
// l'hiver, rien ne sort. Ce qu'elle donne va au bourg ; celle du héros, il la cueille. Rien ici n'est inventé par l'image : place, âge et saison suffisent.
// Rien à sauver que q.v0 (dernier jour où le héros a cueilli) : tout se déduit de l'ouvrage (works.js) et du jour.
//   courtOfWork(s, q)     { cells: [[x, y, lx, lz]], w, rows, kind, stage 1 à 4, grow 0 à 1 } ou null        pickCourt(s, idx, q)   le héros cueille
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townTake } from './economy.js';
import { getCell } from './grid.js';
import { transientOf } from './climate.js';
import { tradeOf } from './livelihood.js';
import { plotFits } from './plots.js';
import { worksOf, DIR4 } from './works.js';
import './town_yard.js'; // sa règle plotFits.no d'abord

// rows : rangées derrière la maison (une au moins) ; days : jours après la fin de la maison pour clore, bêcher, bâtir l'appentis, récolter ; crop : jours d'une récolte ; give : ce qu'elle donne au bourg par jour ; pick : au héros, par jour d'attente (jusqu'à cap)
export const COURT = Object.freeze({ rows: 3, min: 1, days: Object.freeze([1, 3, 6, 9]), crop: 6, give: 0.5, pick: 1, cap: 5 });
const N = {}, KIND = { hunter: 'rack', fisher: 'rack', logger: 'wood', woodcutter: 'wood', mason: 'wood', miner: 'wood' }, GOOD = { garden: 'grain', rack: 'fish', wood: 'wood' };
export const COURT_FR = Object.freeze({ garden: 'Potager', rack: 'Claies à sécher', wood: 'Bûcher' });

const place = (s, q) => { // le terrain, cherché une fois quand la maison est finie
  const W = transientOf(s), M = W.courts || (W.courts = new Map()); if (M.has(q.i)) return M.get(q.i); for (const o of worksOf(s)) if (o !== q && o.i < q.i && o.b && o.d !== undefined && !M.has(o.i)) place(s, o); // toujours dans le même ordre : deux cours ne se disputent pas un coin
  M.set(q.i, null); const d = DIR4[q.r], h = (q.w - 1) / 2, L = [];
  for (let k = 0; k < COURT.rows; k++) { const lz = 1 - q.p - k, R = []; for (let lx = -h; lx <= h; lx++) R.push([q.x + lx * d[1] + lz * d[0], q.y - lx * d[0] + lz * d[1], lx, k]); if (!R.every((c) => plotFits.bare(s, c[0], c[1]))) break; L.push(...R); }
  if (L.length < q.w * COURT.min) return null; const o = { cells: L, w: q.w, rows: L.length / q.w }; M.set(q.i, o); return o;
};
export function courtOfWork(s, q) {
  if (!q.b || q.d === undefined) return null; const age = s.day - q.d; if (age < COURT.days[0]) return null; const P = place(s, q); if (!P) return null; let stage = 0; while (stage < 4 && age >= COURT.days[stage]) stage++;
  const i = q.o === s.playerIdx ? -1 : q.f, e = i >= 0 ? s.ext[i] : null, kind = (e && KIND[tradeOf(s, i, getNpc(s, i, N), e)]) || 'garden', t = q.o === s.playerIdx ? s.day - (q.v0 || q.d + COURT.days[2]) : age % COURT.crop; return { ...P, kind, stage, grow: stage < 2 || s.season === 1 ? 0 : Math.max(0.12, Math.min(1, t / (COURT.crop - 1))) };
}
export const courtNear = (s, x, y, r = 1) => { for (const q of worksOf(s)) { if (!q.b || q.d === undefined || Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) > 12) continue; const C = courtOfWork(s, q); if (C && C.cells.some((c) => Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)) <= r)) return { q, C }; } return null; };
// Le héros cueille chez lui : des œufs et des légumes, autant que de jours d'attente. Retourne { ok, text }.
export function pickCourt(s, idx, q) {
  const C = courtOfWork(s, q); if (!C || q.o !== idx) return { ok: false, text: 'Ce n\'est pas ton potager.' }; if (C.stage < 3) return { ok: false, text: 'La terre est bêchée, rien n\'a encore levé.' }; if (s.season === 1) return { ok: false, text: 'L\'hiver, la terre dort.' };
  const n = Math.min(COURT.cap, Math.floor((s.day - (q.v0 || q.d + COURT.days[2])) * COURT.pick)); if (n < 1) return { ok: false, text: 'Rien de mûr aujourd\'hui.' }; q.v0 = s.day; const inv = s.ext[idx].inv; const eg = Math.floor(n / 2); inv.turnip = (inv.turnip | 0) + n - eg; if (eg) inv.egg = (inv.egg | 0) + eg; s.events.push({ t: 'court', k: 'pick', id: q.i, n, x: q.x, y: q.y, idx, tick: s.tick }); return { ok: true, text: `+ ${n - eg} navet${n - eg > 1 ? 's' : ''}${eg ? `, + ${eg} œuf${eg > 1 ? 's' : ''}` : ''}` };
}
// Chaque jour (sim_core.simDay) : ce que les arrière-cours donnent au bourg.
export function stepCourtsDay(s) {
  let k = 0; for (const q of worksOf(s)) { if (!q.b || q.d === undefined || q.o !== undefined || s.day - q.d < COURT.days[3]) continue; const C = courtOfWork(s, q), T = SETTLEMENTS[q.t]; if (!C || !T || !townOf(s, q.t) || (C.kind !== 'wood' && s.season === 1)) continue; townTake(s, q.t, GOOD[C.kind], -COURT.give); k++; } return k;
}
// Au changement de minute, près du héros : la terre bêchée, l'appentis qui barre le pas.
export function stepCourts(s, clk) {
  if (!clk || s.playerIdx < 0 || !s.grid) return 0; const p = getNpc(s, s.playerIdx, N), W = transientOf(s), on = W.courtOn || (W.courtOn = new Map()), px = p.gridX, py = p.gridY; let n = 0;
  for (const q of worksOf(s)) {
    if (!q.b || q.d === undefined || Math.max(Math.abs(q.x - px), Math.abs(q.y - py)) > 60) { on.delete(q.i); continue; } const C = courtOfWork(s, q); if (!C) continue; n++; const sig = C.stage; if (on.get(q.i) === sig) continue; on.set(q.i, sig);
    for (const c of C.cells) getCell.raise(s.grid, c[0], c[1], C.stage >= 3 && shed(C, c) ? 3 : 1);
  } return n;
}
const shed = (C, c) => c[2] === (C.w - 1) / 2 && c[3] === C.rows - 1; courtOfWork.shed = shed; // l'appentis : l'angle du fond
const was = plotFits.no; plotFits.no = (s, x, y, id) => { if (id !== undefined) for (const q of worksOf(s)) if (q.b && q.d !== undefined) place(s, q); return (was && was(s, x, y, id)) || taken(s, x, y); }; // on n'y bâtit plus
const taken = (s, x, y) => { const M = s.wt && s.wt.courts; if (M) for (const o of M.values()) if (o && Math.abs(o.cells[0][0] - x) < 9 && Math.abs(o.cells[0][1] - y) < 9 && o.cells.some((c) => c[0] === x && c[1] === y)) return true; return false; };
