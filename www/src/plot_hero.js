// www/src/plot_hero.js — Le héros trace sa maison en marchant (pur, 0 DOM/Three/aléa) : la case où il commence est un coin, celle où il va est l'autre. Le tracé
// s'accorde seul : largeurs que tient une vraie charpente, façade vers la rue la plus proche, décalé d'un pas ou resserré si un arbre ou un voisin gêne. Le devis suit.
// La maison est un ouvrage comme les autres (works.js) : il la monte de ses mains, engage une équipe, ou les deux. Le bourg lui vend le terrain et la matière,
// au prix du jour, à chaque charretée ; plus un cuivre, plus de matière. Finie, elle est à lui (entropy : s.w.deeds).
//   homePlan(s, A, x, y)   { plan, ok, why } d'après les deux coins      hireCrew(s, id) · leavePlot(s, id) · heroPlots(s)   (page Chemins de l'Atelier, ui_plots.js)
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townTake, goodPrice, GOODS } from './economy.js';
import { PIECE, frameOf, nextPieces } from './frame.js';
import { plotFits, housePlan, PLOT } from './plots.js';
import { DIR4, worksOf, workById, openWork, dropWork, liveOf } from './works.js';
import { draw, isOpenWork } from './work_crew.js';
import { quoteWork, feedWorks } from './work_town.js';
import { startHelp, siteLine, stopHelp, helpOf } from './work_use.js';
import { yardStone } from './town_yard.js';
import { YUSE } from './yard_use.js';
import { traceStart } from './way_hero.js';
import { SLIFE, hireOn, payCrew, closePay } from './site_life.js';
import { lotKey } from './entropy.js';

// w, p : largeurs et profondeurs possibles (cases) ; street : cases jusqu'à la rue ; land : cuivres la case de terrain, dans un bourg ; reach : d'où une équipe accepte de venir ; hands : ses bras ; mine : chantiers du héros à la fois
export const HPLOT = Object.freeze({ w: [3, 7], p: [3, 5], street: 7, land: 1, reach: 45, hands: 4, mine: 2, back: 0.5 });
const SNAP = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) SNAP.push([i, j]); SNAP.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); // le tracé glisse de deux pas au plus
const N = {}, OCC = 1 << 20, WAYB = 1 << 22, clamp = (v, [a, b]) => Math.max(a, Math.min(b, v)), WHY = { taken: 'Quelque chose gêne ici : arbre, rocher, eau ou mur.', tight: 'Trop près d\'un mur ou d\'une porte : laisse le pas.', steep: 'Le terrain est trop pentu.' };
const townNear = (x, y) => { let b = null, bd = 1e9; for (const T of SETTLEMENTS) if (T.r > 0) { const d = Math.hypot(T.x - x, T.y - y) - T.r; if (d < bd) { bd = d; b = T; } } return [b, bd]; };
const street = (s, x, y, d) => { for (let k = 1; k <= HPLOT.street; k++) { const v = getCell(s.grid, x + d[0] * k, y + d[1] * k); if (v & WAYB && !(v & OCC)) return k; if (v & OCC || (v & 15) === 4) return 99; } return 50; };

export function homePlan(s, A, x, y) {
  const ex = Math.abs(x - A[0]) + 1, ey = Math.abs(y - A[1]) + 1, [T] = townNear(x, y), Q = [];
  for (let r = 0; r < 4; r++) for (let w = clamp((DIR4[r][0] ? ey : ex) - 1 | 1, HPLOT.w), w1 = w; w >= HPLOT.w[0]; w -= 2) for (let p = clamp(DIR4[r][0] ? ex : ey, HPLOT.p), p1 = p; p >= HPLOT.p[0]; p--) {
    const d = DIR4[r], W = d[0] ? p : w, H = d[0] ? w : p, x0 = x >= A[0] ? A[0] : A[0] - W + 1, y0 = y >= A[1] ? A[1] : A[1] - H + 1, h = (w - 1) / 2;
    const fx = d[0] ? (d[0] > 0 ? x0 + W - 1 : x0) : x0 + h, fy = d[1] ? (d[1] > 0 ? y0 + H - 1 : y0) : y0 + h; Q.push({ r, w, p, x: fx - d[0], y: fy - d[1], c: (w1 * p1 - w * p) * 1000 + street(s, fx, fy, d) * 100 - Math.round((d[0] * (T.x - fx) + d[1] * (T.y - fy)) / 8) });
  }
  Q.sort((a, b) => a.c - b.c); let why = ''; const mk = (q, i, j) => housePlan(s, q.x + i, q.y + j, q.r, q.w, q.p, T.id);
  for (const q of Q) for (const [i, j] of SNAP) { const f = plotFits(s, q.x + i, q.y + j, q.r, q.w, q.p); if (f.ok) { const plan = mk(q, i, j); if (plan) return { plan, ok: true, why: '' }; } if (!why) why = f.why; }
  return { plan: mk(Q[0], 0, 0), ok: false, why: why || 'taken' };
}
const rect = (q) => { const d = DIR4[q.r], h = (q.w - 1) / 2, a = [q.x + d[0], q.y + d[1]], b = [q.x + d[0] * (2 - q.p), q.y + d[1] * (2 - q.p)], [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]; return d[0] ? { x: x0, y: y0 - h, w: x1 - x0 + 1, h: q.w } : { x: x0 - h, y: y0, w: q.w, h: y1 - y0 + 1 }; };
const unit = (s, tid, j) => (j === 2 ? YUSE.stone : goodPrice(s, tid, GOODS.indexOf(j === 1 ? 'plank' : 'wood')) * (j === 3 ? 0.25 : 1)); // cuivres la pièce de MATS[j]

// Le devis : { ok, text, min, bill, mat (cuivres de matière), land, pay (une équipe) }.
export function quoteHome(s, H) {
  if (!H.plan) return { ok: false, text: WHY.taken }; const q = H.plan, F = frameOf(q.k, q.w, q.p, q.c), a = new Uint8Array(F.N), [T, far] = townNear(q.x, q.y), bill = nextPieces.bill(F, a).map(Math.ceil); let min = F.n * 10;
  for (let i = 0; i < F.N; i++) { const D = PIECE[F.mat][F.part[i]]; min += D.min * D.hands; } const land = far < PLOT.out ? Math.round(q.w * q.p * HPLOT.land) : 0, mat = Math.round(bill.reduce((n, c, j) => n + c * unit(s, T.id, j), 0));
  const o = { ok: H.ok, text: WHY[H.why] || '', min, bill, mat, land, town: T.id, far }; if (!o.ok) return o; if (worksOf(s).filter((w) => w.o === s.playerIdx && isOpenWork.raw(w)).length >= HPLOT.mine) return { ...o, ok: false, text: 'Finis d\'abord ce que tu as commencé.' };
  if (land > getNpc(s, s.playerIdx, N).copper) return { ...o, ok: false, text: `Le terrain coûte ${land} cuivres.` };
  return { ...o, say: `${q.w} × ${q.p} cases · ${bill[0]} poutres, ${bill[1]} planches, ${bill[2]} pierres (${mat} c au bourg) · ${Math.round(min / 60)} h d'ouvrage${land ? ` · terrain ${land} c` : ''}` };
}
traceStart.house = { // le tracé en marchant (way_hero.js) : même corde, mêmes piquets que les chemins
  label: 'Maison',
  tick(s, T, x, y) { const H = homePlan(s, T.P[0], x, y); T.plan = H.plan; T.t = H.plan ? { k: 'court', ...rect(H.plan) } : null; T.quote = quoteHome(s, H); T.door = H.plan ? [H.plan.x + DIR4[H.plan.r][0] * 2, H.plan.y + DIR4[H.plan.r][1] * 2] : null; },
  open(s, T) {
    const Q = T.quote, p = s.playerIdx; if (!Q || !Q.ok || !T.plan) return { ok: false, text: (Q && Q.text) || '' }; const q = openWork(s, T.plan, { b: 1, o: p }); if (!q) return { ok: false, text: 'Trop de chantiers sur l\'île : attends qu\'un d\'eux finisse.' };
    if (Q.land) { setNpc(s, p, { copper: getNpc(s, p, N).copper - Q.land }); townOf(s, Q.town).c += Q.land; } startHelp(s, q.i); return { ok: true, q, text: 'Le cordeau est tendu : à la tranchée !' };
  },
};

// La matière d'une maison du héros : le bourg la lui vend au tas. -1 : plus de quoi payer.
draw.buy = (s, q, j, n) => {
  if (q.o === undefined || !(n > 0)) return n; const m = getNpc(s, q.o, N), due = Math.max(1, Math.round(n * unit(s, q.t, j))), t = townOf(s, q.t); if (m.copper < due) { if (j === 2) yardStone(s, q.t, -n); else townTake(s, q.t, j === 1 ? 'plank' : 'wood', -n * (j === 3 ? 0.25 : 1)); return -1; }
  setNpc(s, q.o, { copper: m.copper - due }); if (t) t.c += due; q.spent = (q.spent | 0) + due; return n;
};
export function hireCrew(s, id) {
  const q = workById(s, id), p = s.playerIdx; if (!q || q.o !== p || !isOpenWork(s, q)) return { ok: false, text: '' }; if (q.cw) return { ok: false, text: 'Une équipe y est déjà.' }; if (townNear(q.x, q.y)[1] > HPLOT.reach) return { ok: false, text: 'Trop loin de tout bourg : personne ne viendra.' };
  const all = quoteWork(s, q).pay, pay = hireCrew.first(all), n = getNpc(s, p, N); if (n.copper < pay) return { ok: false, text: `L'équipe demande ${pay} cuivres d'avance.` }; hireOn(s, q, all); q.cw = HPLOT.hands; return { ok: true, text: `${HPLOT.hands} ouvriers y seront dès 7 h. ${pay} cuivres d'avance, le reste chaque soir : garde ta bourse garnie.` };
}
hireCrew.first = (all) => Math.max(1, Math.round(all * SLIFE.first));
// Régler ce qu'on doit à l'équipe : elle reprend ses outils.
hireCrew.pay = (s, id) => { const q = workById(s, id), k = q && q.o === s.playerIdx ? payCrew(s, q) : 0; return k ? { ok: q.st === undefined, text: q.st === undefined ? `${k} cuivres : l'équipe reprend ses outils.` : `${k} cuivres, il en manque ${q.wg[3]}.` } : { ok: false, text: 'Plus un cuivre en poche.' }; };
// Renoncer : le bourg reprend la matière posée ou au tas, à moitié prix ; le terrain retourne à l'herbe.
export function leavePlot(s, id) {
  const q = workById(s, id), p = s.playerIdx; if (!q || q.o !== p || !q.b || q.d !== undefined) return { ok: false, text: '' }; const H = helpOf(s); if (H && H.id === id) stopHelp(s, 'left'); const { F, a } = liveOf(s, q), m = q.m.slice();
  for (let i = 0; i < F.N; i++) if (a[i] >= 2) PIECE[F.mat][F.part[i]].cost.forEach((c, j) => { m[j] += c * 0.7; }); const left = closePay(s, q); let due = left; const t = townOf(s, q.t);
  m.forEach((n, j) => { n = Math.floor(n); if (!n) return; due += Math.round(n * unit(s, q.t, j) * HPLOT.back); if (j === 2) yardStone(s, q.t, -n); else townTake(s, q.t, j === 1 ? 'plank' : 'wood', -n * (j === 3 ? 0.25 : 1)); });
  const pay = Math.min(due, Math.floor(left + (t ? t.c : 0))); if (t) t.c -= Math.max(0, pay - left); if (!dropWork(s, q)) return { ok: false, text: '' }; if (pay) setNpc(s, p, { copper: getNpc(s, p, N).copper + pay }); return { ok: true, text: `On démonte tout.${pay ? ` Le bourg rachète la matière : + ${pay} cuivres.` : ''}` };
}
export const heroPlots = (s) => worksOf(s).filter((q) => q.o === s.playerIdx && q.b).map((q) => ({ q, open: isOpenWork(s, q), raw: isOpenWork.raw(q), line: isOpenWork(s, q) ? siteLine(s, q) : 'Achevée', pay: isOpenWork(s, q) && !q.cw ? quoteWork(s, q).pay : 0, owe: q.wg ? Math.max(0, q.wg[3]) : 0, strike: q.st !== undefined, spent: q.spent | 0 }));
// La maison finie est à lui : l'acte, sans rien racheter.
feedWorks.mine = (s, q) => { const D = s.w.deeds || (s.w.deeds = {}); D[lotKey({ x: q.x, y: q.y })] = s.day; if (q.o === s.playerIdx) s.events.push({ t: 'work_mine', id: q.i, x: q.x, y: q.y, town: q.t, idx: q.o, tick: s.tick }); return 1; };
// Le héros meurt : l'héritier reprend ses chantiers et ses maisons ; sans héritier, le bourg finit ce qui est commencé et y loge qui n'a pas de toit.
feedWorks.heir = (s, e) => { let k = 0; for (const q of [...worksOf(s)]) { if (q.o !== e.from) continue; k++; if (e.tie !== 'stranger') { q.o = e.to; continue; } closePay(s, q); delete q.o; if (s.w.deeds) delete s.w.deeds[lotKey(q)]; if (isOpenWork(s, q)) { q.cw = HPLOT.hands; hireOn(s, q, quoteWork(s, q).pay); } } return k; };
