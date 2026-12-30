// www/src/job_world.js — Les métiers travaillent un vrai objet du pays, sous les yeux du héros (pur, 0 DOM/Three/aléa).
// Le bûcheron va à un arbre hors du bourg, l'entaille, l'abat (la souche reste, l'arbre repousse : interact_env) et le débite ; le mineur
// ouvre un filon ou une roche ; l'herboriste cueille un buisson ; le fermier passe de case en case dans son blé (farm_crop.js), à la
// houe, à la semaille ou à la faucille selon la pousse. Un chantier ouvert (build_world.js) prend
// d'abord les maçons, à défaut les autres. Les autres métiers gardent leur poste (npc_routine, gesture.js).
// Ce qu'ils rapportent est déjà compté par l'économie (economy.produce) : ici, ni denrée créée, ni stock crédité.
// s.wt.workAct : idx -> { kind, x, y, sx, sy, stage, clip, active, m } (transitoire), lu par life_anim (geste), elem_look (filon, bûches).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { townCell, TC } from './settlement.js';
import { transientOf } from './climate.js';
import { tradeOf } from './livelihood.js';
import { farmCrops, cropStage } from './farm_crop.js';
import { siteOf } from './build_world.js'; import { wayJob } from './way_town.js'; import { cartJob } from './cart_care.js'; import { siteJob, crewOf } from './work_crew.js';
import { useEnv } from './interact_env.js';

const FL = MATH_CAPS.FLAGS, OCC = 1 << 20, N = {}, P = {};
// near : portée autour du héros ; scan : cases fouillées autour du poste ; rest : pause (min) entre deux ouvrages ; late : minutes pour
// rejoindre l'ouvrage ; day : arbres et buissons abattus au plus par bourg et par jour. Étapes : [nom, minutes, geste].
export const JOB_WORLD = Object.freeze({ near: 26, reach: 1.5, scan: 12, rest: 12, late: 45, day: 4,
  stages: Object.freeze({ chop: [['notch', 5, 'chop'], ['fell', 5, 'chop'], ['split', 6, 'chop']], mine: [['chip', 7, 'mine'], ['extract', 7, 'mine']], forage: [['pick', 6, 'gather']],
    till: [['till', 5, 'hoe']], sow: [['sow', 4, 'sow']], tend: [['tend', 5, 'hoe']], harvest: [['harvest', 5, 'harvest']], build: [['dig', 8, 'hoe'], ['lay', 8, 'lay_stone'], ['raise', 8, 'build']],
    clear: [['clear', 4, 'hoe'], ['level', 3, 'dig']], pave: [['level', 3, 'dig'], ['pave', 7, 'lay_stone']],
    cart: [['unhub', 6, 'rummage'], ['saw', 8, 'saw'], ['fit', 10, 'build']],
    wdig: [['trench', 999, 'dig']], whaul: [['load', 3, 'rummage'], ['unload', 2, 'rummage']], wclear: [['clear', 999, 'dig']], wset: [['fetch', 1, 'rummage'], ['set', 999, 'build']] }), hands: 2 }); // hands : bras à la fois sur un chantier ; clear, pave : sentier battu, route ou parvis empierrés (ways.js)
const KIND = { logger: 'chop', woodcutter: 'chop', miner: 'mine', herbalist: 'forage', farmer: 'farm', peasant: 'farm', mason: '' }; // maçon : au chantier, sinon à son poste
const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const HIT = { // la case (v) convient-elle ? 2 : mieux
  chop: (v) => (v & OCC && ((v >> 10) & 3) === 2 ? 1 : 0), mine: (v) => ((v & 15) === 6 ? 2 : (v & 15) === 3 && !(v & OCC) ? 1 : 0), forage: (v) => (((v >> 10) & 3) === 1 && !(v & OCC) ? 1 : 0) };

const SETS = { base: 'lay_stone', wall: 'lay_stone' }, ROADWORK = /^(build|clear|pave|cart|wdig|whaul|wclear|wset)$/; // on y travaille à plusieurs
const works = (s) => { const w = transientOf(s); return w.workAct || (w.workAct = new Map()); };

function stand(s, x, y, i, n) { // où se tenir pour travailler (x, y) : la case libre d'à côté la plus proche
  let b = null, bd = 1e9;
  for (const [dx, dy] of ADJ) { const q = x + dx, w = y + dy, d = (q - n.gridX) ** 2 + (w - n.gridY) ** 2; if (d < bd && !s.blocked(q, w, i)) { bd = d; b = [q, w]; } }
  return b;
}

// L'ouvrage du métier pour l'habitant i, autour de son poste : { kind, x, y, sx, sy }, ou null.
export function findJobTarget(s, i, trade) {
  const k = KIND[trade], e = s.ext[i], n = getNpc(s, i, N), at = (e && (e.work || e.home)) || [n.gridX, n.gridY]; if (k === undefined) return null;
  const Z = trade === 'miner' || !e || e.town === undefined ? null : siteJob(s, i, trade); if (Z || siteJob.held(s, i)) return Z; // une maison à bâtir ou à relever (work_crew.js)
  const B = trade === 'miner' || !e || e.town === undefined ? null : siteOf(s, e.town);
  if (B) { let h = 0; for (const o of works(s).values()) if (o.x === B.x && o.y === B.y) h++; const q = h < JOB_WORLD.hands ? stand(s, B.x, B.y, i, n) : null; if (q) return { kind: 'build', x: B.x, y: B.y, sx: q[0], sy: q[1] }; }
  const Q = trade === 'miner' || !e || e.town === undefined ? null : cartJob(s, e.town); // la charrette que le charron a sur ses tréteaux (cart_care.js)
  if (Q) { let h = 0; for (const r of works(s).values()) if (r.kind === 'cart') h++; const q = h < JOB_WORLD.hands ? stand(s, Q.x, Q.y, i, n) : null; if (q) return { ...Q, sx: q[0], sy: q[1] }; }
  const Y = trade === 'miner' || !e || e.town === undefined ? null : wayJob(s, e.town, i); // le front d'un chemin que le bourg fait faire
  if (Y) { let h = 0; for (const r of works(s).values()) if (r.kind === Y.kind) h++; const q = h < JOB_WORLD.hands && Math.max(Math.abs(Y.x - n.gridX), Math.abs(Y.y - n.gridY)) < JOB_WORLD.near * 2 ? stand(s, Y.x, Y.y, i, n) : null; if (q) return { ...Y, sx: q[0], sy: q[1] }; }
  if (!k) return null;
  if (k === 'farm') {
    let F = null, fd = 400; for (const C of farmCrops()) { const d = (C.x - at[0]) ** 2 + (C.y - at[1]) ** 2; if (d < fd) { fd = d; F = C; } } if (!F) return null;
    const c = F.cells[(i * 5 + Math.floor((s.day * 1440 + s.minute) / 17)) % F.cells.length], st = cropStage(s, F), q = stand(s, c[0], c[1], i, n); // il avance dans la pièce, case après case
    return q && { kind: st >= 0.87 ? 'harvest' : st >= 0.12 ? 'tend' : st > 0 ? 'sow' : 'till', x: c[0], y: c[1], sx: q[0], sy: q[1] };
  }
  const R = JOB_WORLD.scan, ok = HIT[k], L = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = at[0] + dx, y = at[1] + dy, v = getCell(s.grid, x, y), g = v >>> 24 ? 0 : ok(v); if (!g || (k !== 'mine' && townCell(x, y) > TC.CLEAR)) continue; // ni verger, ni jardin, ni haie du bourg
    L.push([dx * dx + dy * dy - (g > 1 ? 400 : 0), x, y]);
  }
  L.sort((a, b) => a[0] - b[0]);
  for (let q = 0; q < L.length && q < 12; q++) { const p = stand(s, L[q][1], L[q][2], i, n); if (p) return { kind: k, x: L[q][1], y: L[q][2], sx: p[0], sy: p[1] }; }
  return null;
}

const spent = (s, town) => { const w = transientOf(s), D = w.jobDay && w.jobDay.d === s.day ? w.jobDay : (w.jobDay = { d: s.day, n: {} }); return (add) => (D.n[town] = (D.n[town] | 0) + add); };
function stop(s, W, i, r, reason) { W.delete(i); if (r.wk !== undefined) { siteJob.end(s, r); const q = s.rt[i], c = q && q.act === 'work' ? crewOf.post(s, i) : null; if (q) q.jobAt = 0; if (c && reason !== 'moved') Object.assign(q, { tx: c[0], ty: c[1], fx: c[2], fy: c[3], path: null }); } s.events.push({ t: 'work_stop', idx: i, kind: r.kind, stage: r.stage, x: r.x, y: r.y, reason, tick: s.tick }); }
const clipOf = (r) => (r.kind === 'wset' && r.k ? SETS[r.part] || 'build' : JOB_WORLD.stages[r.kind][r.k][2]);
function next(s, W, i, r) { // l'étape est finie : l'objet change, puis la suivante
  const S = JOB_WORLD.stages[r.kind], k = r.k + 1, own = spent(s, (s.ext[i] || {}).town ?? -1);
  if (r.stage === 'fell' || r.stage === 'pick') { const q = s.events.length; useEnv.fell(s, r.x, r.y, r.kind === 'chop' ? 'tree' : 'bush', 0, i); own(1); for (let j = q; j < s.events.length; j++) s.events[j].by = i; } // l'abattage est le sien, pas celui du héros
  if (k >= S.length) { stop(s, W, i, r, 'done'); return; }
  Object.assign(r, { k, stage: S[k][0], clip: S[k][2], m: 0 });
  if (r.wk !== undefined) { const q = s.rt[i]; if (!q || !siteJob.go(s, r)) { stop(s, W, i, r, 'done'); return; } r.clip = clipOf(r); Object.assign(r, { active: false, t0: s.day * 1440 + s.minute }); Object.assign(q, { tx: r.sx, ty: r.sy, fx: r.x, fy: r.y, face: 1, path: null, stuck: 0 }); }
  s.events.push({ t: 'work_stage', idx: i, kind: r.kind, stage: r.stage, x: r.x, y: r.y, tick: s.tick }); // sa charge prise, il la porte là où elle va
}

// Une fois par minute : chacun, à son heure de travail, rejoint son ouvrage et le mène à bien. Retourne le nombre d'ouvrages en cours.
export function stepJobWorld(s, clk) {
  if (!clk || !s.grid || !s.rt || s.playerIdx < 0 || !s.blocked) return 0;
  const W = works(s), p = getNpc(s, s.playerIdx, P), now = s.day * 1440 + s.minute, px = p.gridX, py = p.gridY;
  const busy = (i) => !!(s.mind && s.mind[i]); // il a une course à lui (marché, malade à veiller : mind.js) : l'ouvrage attend
  for (const [i, r] of W) { if (r.hero) continue; const q = s.rt[i], f = getNpc(s, i, N).bitFlags; if (!q || busy(i) || q.act !== 'work' || q.in || !(f & FL.ALIVE) || f & (FL.COMBAT | FL.FLEE | FL.ASLEEP | FL.PRISON)) stop(s, W, i, r, 'left'); }
  for (let i = 0; i < s.npcCount; i++) {
    const q = s.rt[i]; if (!q || q.act !== 'work' || q.in || i === s.playerIdx || busy(i)) continue;
    const n = getNpc(s, i, N), e = s.ext[i], r = W.get(i); if (!(n.bitFlags & FL.CIVIL) || !(n.bitFlags & FL.ALIVE) || Math.abs(n.gridX - px) > JOB_WORLD.near || Math.abs(n.gridY - py) > JOB_WORLD.near) { if (r) stop(s, W, i, r, 'far'); continue; }
    if (!r) {
      if (q.jobAt > now || !e || e.follow || e.jb !== undefined || e.bs !== undefined) continue; q.jobAt = now + JOB_WORLD.rest;
      const k = KIND[tradeOf(s, i, n, e)]; if (k === undefined || ((k === 'chop' || k === 'forage') && spent(s, e.town ?? -1)(0) >= JOB_WORLD.day)) continue;
      const t = findJobTarget(s, i, tradeOf(s, i, getNpc(s, i, N), e)); if (!t || t.wk !== undefined) { if (s.w && s.w.wk && crewOf(s).has(i)) q.jobAt = now + 2; if (!t) continue; }
      if (!ROADWORK.test(t.kind)) for (const o of W.values()) if (o.x === t.x && o.y === t.y) { t.kind = ''; break; } if (!t.kind) continue; // chacun son arbre
      const k0 = t.k0 | 0, S = JOB_WORLD.stages[t.kind][k0]; W.set(i, { idx: i, ...t, k: k0, stage: S[0], clip: clipOf({ ...t, k: k0 }), m: 0, t0: now, active: false });
      Object.assign(q, { tx: t.sx, ty: t.sy, fx: t.x, fy: t.y, face: 1, path: null, stuck: 0 }); continue;
    }
    if (r.live && !r.live()) { stop(s, W, i, r, 'done'); continue; } // elle a repris la route
    if (q.tx !== r.sx || q.ty !== r.sy) { stop(s, W, i, r, 'moved'); continue; } // la routine l'a repris
    r.active = n.gridX === r.sx && n.gridY === r.sy;
    if (!r.active) { if (now - r.t0 > JOB_WORLD.late) stop(s, W, i, r, 'late'); continue; }
    if (++r.m >= JOB_WORLD.stages[r.kind][r.k][1]) { next(s, W, i, r); if (!W.has(i)) q.jobAt = now + JOB_WORLD.rest * (r.kind === 'chop' || r.kind === 'mine' ? 2 : r.kind === 'forage' ? 1 : 0); }
  }
  return W.size;
}
