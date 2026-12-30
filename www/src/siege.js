// www/src/siege.js — Le siège d'un bourg clos (pur). L'ost campe devant une porte, hors de portée des arcs, abat un arbre et en fait un bélier ; la place
// ferme ses portes et vit sur son grenier (siege_cut.js coupe routes et champs). Chaque matin le chef tient conseil : attendre, offrir la vie sauve, donner
// l'assaut ou lever le camp ; la nuit, les assiégés peuvent sortir brûler le bélier, ou l'un d'eux ouvrir la porte. Une porte a une solidité (ost.gt, seules
// les portes abîmées sont écrites), que le bourg répare une fois libre. Ost au camp : z [x, y, porte], e avance du bélier (0 à 1), as minute de l'assaut,
// so minute de la sortie, tr traître, x mot du dernier conseil.
import { hash2D, getNpc } from './state.js';
import { getCell, checkClearance } from './grid.js';
import { SETTLEMENTS, townCell, TC } from './settlement.js';
import { GATES } from './interiors.js';
import { roadNear } from './habitat.js';
import { heightAt } from './relief.js';
import { campSpot } from './merc.js';
import { useEnv } from './interact_env.js';
import { solidAt } from './collide.js';
import { inView } from './cause_acts.js';
import { upOf } from './ward_wall.js';
import { transientOf } from './climate.js';
import { townOf, townWage } from './economy.js';
import { r1 } from './zone_ledger.js';
import { chiefMind, AIM } from './chief.js';
import { sour } from './clans.js';
import { PH, OST, ostW, ostAt, ostsOf, menOf, powerOf, nowMin, grip, loose } from './ost.js';
import { fileOf, lie, stride, nightAt, daysLeft, rest } from './ost_march.js'; import { walkPath } from './wr_roads.js';
import { engage, battle, hurt, homeward, inFight } from './battle.js';

const N = {}, roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x51e6) >>> 0) % 1000) / 1000, hourOf = (s) => (s.minute / 60) | 0;
// wood, stone : solidité d'une porte de pieux, de pierre ; ram : heures d'ouvrage du bélier ; blow : ce qu'un homme au bélier en ôte par minute ; crew : bras
// qu'il faut ; bare : part du coup sans bélier, à la hache ; hold : force que donnent des pieux, des murs ; late : minutes d'assaut avant de renoncer ;
// ranks : hommes au bélier pendant l'assaut ; open : combien les portes ouvertes de nuit étourdissent les assiégés ; mend : solidité rendue par jour
export const SIEGE = Object.freeze({ wood: 220, stone: 360, ram: 10, blow: 1.2, crew: 3, bare: 0.25, hold: [1.3, 1.55], gap: 1.12, late: 200, open: 0.75, mend: 90, ranks: 6, shot: 0.45, hurt: 8, yield: 4, crush: 2.6 });

export const closed = (T) => !!T && T.walls.length > 0;
const gateById = (id) => GATES.find((g) => g.id === id) || null, gKey = (g) => g.cells[0][0] * 4096 + g.cells[0][1];
export const gateMax = (g) => (SETTLEMENTS[g.town] && SETTLEMENTS[g.town].pal ? SIEGE.wood : SIEGE.stone);
export function gatePv(s, g) { const O = ostAt(s), v = O && O.gt[gKey(g)]; return v === undefined ? gateMax(g) : v; }
export const besieger = (s, id) => ostsOf(s).find((o) => o.ph === PH.camp && o.to === id) || null;
export function gatePoint(g, r) { const T = SETTLEMENTS[g.town], dx = g.x - T.x, dy = g.y - T.y, d = Math.hypot(dx, dy) || 1; return [Math.round(g.x + dx / d * r), Math.round(g.y + dy / d * r)]; } // r > 0 dehors, r < 0 dedans

// Où camper devant le bourg T en venant de (fx, fy) : [x, y, porte], sol plat et dégagé, loin des murs et de la chaussée, à pied sec depuis la porte (sinon la campagne échoue sans fin).
// L'eau compte même gelée : le camp doit tenir après le dégel. Un camp gardé est relu avant d'être rendu (un pont tombé depuis).
export function siegeSpot(s, T, fx, fy) {
  const M = transientOf(s), C = M.sgz || (M.sgz = {}), key = T.id + ':' + Math.round(fx / 64) + ':' + Math.round(fy / 64), water = (x, y) => (s.cellAt(x, y) & 15) === 4, away = (x, y) => !T.walls.some((w) => Math.hypot(w.x - x, w.y - y) < 13);
  const dry = (g, x, y) => { if (water(x, y)) return false; const p = walkPath(Math.round(g.x), Math.round(g.y), x, y); for (let j = 0; j < p.length; j += 2) if (water(p[j], p[j + 1])) return false; return true; };
  const hit = C[key], hg = hit && gateById(hit[2]); if (hg && dry(hg, hit[0], hit[1])) return hit; const was = s.grid.sparse; if (!was) getCell.sparse(s.grid, true); let out = null, bd = 1e9;
  const G = GATES.filter((g) => g.town === T.id && g.cells.length > 2), L = (G.length ? G : GATES.filter((g) => g.town === T.id)).sort((a, b) => Math.hypot(a.x - fx, a.y - fy) - Math.hypot(b.x - fx, b.y - fy));
  const ring = (r0) => L.forEach((g, q) => { const a0 = Math.atan2(g.y - T.y, g.x - T.x); for (let r = r0; r <= r0 + 20; r += 4) for (let k = -3; k <= 3; k++) {
    const x = Math.round(g.x + Math.cos(a0 + k * 0.2) * r), y = Math.round(g.y + Math.sin(a0 + k * 0.2) * r); if (townCell(x, y) !== TC.NONE || !checkClearance(s.grid, x, y, 4) || !checkClearance(s.grid, x + 6, y - 1, 1) || roadNear(x, y).d < 3 || !away(x, y)) continue;
    let lo = 1e9, hi = -1e9; for (let m = 0; m < 9; m++) { const [px, py] = m ? campSpot.bed({ x, y }, m - 1) : [x, y], h = heightAt(s.grid, px, py); lo = Math.min(lo, h); hi = Math.max(hi, h); } const v = (hi - lo) * 8 + r + q * 12; if (v < bd && dry(g, x, y)) { bd = v; out = [x, y, g.id]; }
  } });
  const spot = (g, ram) => { const c = campSpot(s, T, g.x, g.y, 3); return c && dry(g, c[0], c[1]) && (!ram || checkClearance(s.grid, c[0] + 6, c[1] - 1, 1)) ? [c[0], c[1], g.id] : null; }, front = (g) => { const c = gatePoint(g, 18); return !s.blocked(c[0], c[1]) && dry(g, c[0], c[1]) ? [c[0], c[1], g.id] : null; };
  ring(14); if (!out && L.length) out = spot(L[0], 1); if (!out) ring(34); for (const g of L) if (!out) out = spot(g, 0) || front(g); // près de la porte ; le pré des compagnies ; plus loin (54 cases au plus) ; puis droit devant la porte, même sur un sol encombré
  if (!out && L.length) { const e = L[0], p = walkPath(Math.round(e.x), Math.round(e.y), Math.round(fx), Math.round(fy)), far = (x, y) => Math.hypot(x - e.x, y - e.y) >= 18 && Math.hypot(x - T.x, y - T.y) >= T.r + 13 && away(x, y); let j = 0; while (j < p.length - 2 && !far(p[j], p[j + 1])) j += 2; out = [p[j], p[j + 1], e.id]; } // en dernier recours sur la route, hors des murs
  if (!was) getCell.sparse(s.grid, false); return (C[key] = out);
}


// Crochet de ward_gate.gateOpenNow : une porte brisée ne ferme plus ; un bourg assiégé n'ouvre à personne.
export function gateHeld(s, g) { const O = ostAt(s); if (!O) return null; if (O.gt[gKey(g)] <= 0) return true; const o = besieger(s, g.town); return o ? !!(o.so || (o.as && o.tr !== undefined && o.z[2] === g.id)) : null; }
export function siegeDay(s) { // les portes se réparent, si le bourg n'est plus serré de près
  const O = ostAt(s); if (!O) return 0; let k = 0; for (const q in O.gt) { const g = GATES.find((x) => gKey(x) === +q); if (!g) { delete O.gt[q]; continue; } if (besieger(s, g.town) || townWage(s, g.town, 4) < 4) continue; O.gt[q] = Math.max(0, O.gt[q]) + SIEGE.mend; k++; if (O.gt[q] >= gateMax(g)) { delete O.gt[q]; s.events.push({ t: 'ost', k: 'mended', town: g.town, x: g.x, y: g.y, tick: s.tick }); } } return k;
}

// Le bélier : un vrai arbre des environs, abattu puis taillé au camp.
function treeNear(s, x, y) { let b = null, bd = 1e9; for (let r = 5; r <= 22 && !b; r++) for (let k = -r; k <= r; k++) for (const [cx, cy] of [[x + k, y - r], [x + k, y + r], [x - r, y + k], [x + r, y + k]]) { const v = getCell(s.grid, cx, cy); if (((v >> 10) & 3) !== 2 || v >>> 24) continue; const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; b = [cx, cy]; } } return b; }
function carve(s, o, L) { if (o.e >= 1 || L.length < SIEGE.crew) return; if (!o.e) { const t = treeNear(s, o.z[0], o.z[1]); if (t) useEnv.fell(s, t[0], t[1], 'tree', 0, L[1] ?? L[0]); o.e = 0.01; s.events.push({ t: 'ost', k: 'fell', town: o.t, to: o.to, x: t ? t[0] : o.z[0], y: t ? t[1] : o.z[1], tick: s.tick }); return; } o.e = Math.min(1, Math.round((o.e + 1 / SIEGE.ram) * 100) / 100); if (o.e === 1) s.events.push({ t: 'ost', k: 'ram', town: o.t, to: o.to, x: o.z[0], y: o.z[1], tick: s.tick }); }
export const ramAt = (o) => (o.z && o.e > 0 ? [o.z[0] + 6, o.z[1] - 1] : null);

// Le conseil du matin -> 'assault' | 'yield' | 'lift' | 'wait'. ask : ce que l'ost a en face (défenseurs b).
export function council(s, o, b) {
  const T = SETTLEMENTS[o.to], m = chiefMind(s, o.t), e = chiefMind(s, o.to), t = townOf(s, o.to) || { want: 0 }, g = gateById(o.z[2]), broke = g && gatePv(s, g) <= 0, days = s.day - o.d, ratio = powerOf(s, o) / Math.max(1, powerOf(s, b) * (broke ? SIEGE.gap : SIEGE.hold[T.pal ? 0 : 1])), bold = 0.8 + m.war * 0.12 + (m.aim === AIM.glory ? 0.15 : 0), food = daysLeft(o);
  const proud = e.aim === AIM.glory || e.war >= 3; if ((t.want >= SIEGE.yield + (proud ? 3 : 0)) || (ratio > SIEGE.crush && days >= 2 && !proud) || !menOf(s, b).length) return 'yield';
  if ((o.e >= 1 || broke) && ratio * bold >= 1) return 'assault'; if (food < 1.3) return o.e >= 1 && ratio * bold >= 0.85 ? 'assault' : 'lift'; if (days > OST.long || o.mo < 25) return 'lift'; return 'wait';
}
export function storm(s, o, tr) { if (o.as) return false; o.as = nowMin(s); delete o.so; if (tr !== undefined) o.tr = tr; s.events.push({ t: 'ost', k: tr !== undefined ? 'betrayed' : 'storm', town: o.t, to: o.to, idx: tr, x: o.z[0], y: o.z[1], tick: s.tick }); return true; }

// Une minute de siège. b : ceux qui tiennent la place (ost_plan.defend).
export function stepSiege(s, o, b) {
  const L = fileOf(s, o), h = hourOf(s), top = s.minute % 60 === 0; if (!L.length || !o.z) return null; if (o.bt) return null; if (o.as) return attack(s, o, b, L);
  if (o.so) { if (nowMin(s) - o.so > 25) { delete o.so; for (const i of b.m) loose(s, i); } return null; }
  if (top) {
    if (h >= 7 && h < 19) { if (menOf(s, o).length >= SIEGE.crew) carve(s, o, L); if (o.f < o.m.length * 3) forage(s, o); } if (h === 0) b.mo = Math.max(10, r1(b.mo - 3 - ((townOf(s, o.to) || {}).want | 0)));
    if (h === 6) { o.x = council(s, o, b); if (o.x === 'yield' && stepSiege.fall) return stepSiege.fall(s, o, b, 1); if (o.x === 'lift') { s.events.push({ t: 'ost', k: 'lift', town: o.t, to: o.to, tick: s.tick }); return homeward(s, o); } }
    if (h === 7 && o.x === 'assault' && !o.pause) { storm(s, o); return null; }
    if (h === 2 && sortie(s, o, b)) return null; if (h === 3 && !o.pause) { const i = turncoat(s, o, b); if (i >= 0) { storm(s, o, i); return null; } }
  }
  if (nightAt(h) || h >= OST.dusk) lie(s, o, L, o.z[0], o.z[1]); else posts(s, o, L); return null;
}
function forage(s, o) { const t = townOf(s, o.to); if (!t || s.season === 1) return; let k = -1; t.f.forEach((v, j) => { if (v > 8 && (k < 0 || v > t.f[k])) k = j; }); if (k >= 0) { t.f[k] = r1(t.f[k] - 6); o.f = r1(o.f + 4); } else o.f = r1(o.f + 0.5); } // on fauche les champs de l'ennemi
function posts(s, o, L) { // de jour : le chef au feu, deux ou trois au bélier, deux en vue de la porte, les autres vont et viennent au camp
  const [x, y, gid] = o.z, g = gateById(gid), P = g ? gatePoint(g, 12) : [x, y], R = ramAt(o), q = (s.minute / 20) | 0; L.forEach((i, m) => { grip(s, i); const down = s.ext[i].ko > s.tick; rest(s, i, down); if (down) return;
    if (m === 0) stride(s, i, x + 1, y + 1); else if (R && o.e < 1 && m <= 3) stride(s, i, R[0] + (m & 1 ? -1 : 1), R[1] + (m === 3 ? 1 : 0)); else if (m === 4 || m === 5) stride(s, i, P[0] + (m & 1), P[1]); else { const b = campSpot.bed({ x, y }, (m + q) % 12); stride(s, i, b[0], b[1]); } });
}
function sortie(s, o, b) { // ceux de la place sortent de nuit brûler le bélier et tailler dans le camp endormi
  if (!(o.e > 0.3) || o.pause || inFight(s, o) || menOf(s, b).length < 3 || chiefMind(s, o.to).war < 2 || powerOf(s, b) < powerOf(s, o) * 0.45 || roll(s, o.id, s.day) > 0.3) return false;
  o.so = nowMin(s); o.e = Math.round(o.e * 40) / 100; for (const i of b.m) grip(s, i); for (const i of o.m) rest(s, i, false); engage(s, o, b, o.z[0] + 2, o.z[1] + 1); s.events.push({ t: 'ost', k: 'sortie', town: o.t, to: o.to, x: o.z[0], y: o.z[1], tick: s.tick }); return true;
}
function turncoat(s, o, b) { // la faim et la rancune finissent par ouvrir une porte
  const t = townOf(s, o.to); if (!t || t.want < 3 || !(sour(s, o.to, 4) || sour(s, o.to, 3)) || roll(s, o.id * 31, s.day) > 0.12) return -1; for (const i of b.m) if (s.ext[i] && s.ext[i].levy && !(s.ext[i].ko > s.tick)) return i; return -1;
}

// L'assaut : le bélier roule jusqu'à la porte sous les traits, la porte cède, on se bat dans la brèche.
function attack(s, o, b, L) {
  const g = gateById(o.z[2]); if (!g) return homeward(s, o); const near = inView(s, g.x, g.y), open = gatePv(s, g) <= 0 || o.tr !== undefined, [ox, oy] = gatePoint(g, 2), [ix, iy] = gatePoint(g, -4); let at = 0;
  L.forEach((i, m) => { grip(s, i); const down = s.ext[i].ko > s.tick; rest(s, i, down); if (down) return; const crew = m < SIEGE.ranks, p = gatePoint(g, crew ? 2 + (m >> 1) : 5 + ((m - SIEGE.ranks) >> 2)), w = crew ? (m & 1 ? 1 : -1) : [0, 2, -2, 1][m & 3], T = SETTLEMENTS[g.town], a = Math.atan2(g.y - T.y, g.x - T.x) + Math.PI / 2, x = Math.round(p[0] + Math.cos(a) * w), y = Math.round(p[1] + Math.sin(a) * w), q = solidAt(s, x, y) ? p : [x, y]; stride(s, i, q[0], q[1]); const n = getNpc(s, i, N); if (Math.max(Math.abs(n.gridX - ox), Math.abs(n.gridY - oy)) <= 4) at++; });
  b.m.forEach((i, m) => { if (upOf(s, i) !== undefined && near && !open) return; grip(s, i); rest(s, i, s.ext[i].ko > s.tick); stride(s, i, ix + (m % 3) - 1, iy + ((m / 3) | 0) % 3 - 1); });
  if (open) { if (at >= Math.min(2, menOf(s, o).length)) { if (o.tr !== undefined) b.mo = Math.max(24, r1(b.mo * SIEGE.open)); engage(s, o, b, ...gatePoint(g, -1)); } return null; }
  if (at >= Math.min(SIEGE.crew, menOf(s, o).length)) { const O = ostW(s), k = gKey(g), v = gatePv(s, g) - SIEGE.blow * Math.min(6, at) * (o.e >= 1 ? 1 : SIEGE.bare); O.gt[k] = Math.max(0, Math.round(v)); s.events.push({ t: 'ost', k: v <= 0 ? 'breach' : 'ram_hit', town: o.t, to: o.to, x: g.x, y: g.y, tick: s.tick }); if (v <= 0) { o.mo = Math.min(95, o.mo + 8); b.mo = Math.max(5, b.mo - 8); } }
  const A = menOf(s, b).slice(0, 6), on = menOf(s, o); for (let j = 0; j < Math.ceil(A.length / 3) && on.length && at; j++) { const h = roll(s, nowMin(s), j * 7 + o.id), i = on[Math.floor(roll(s, nowMin(s) * 3, j) * on.length)], by = A[(j * 3 + s.minute) % A.length], hit = h < SIEGE.shot; if (near) s.events.push({ t: 'ward', k: 'shot', idx: by, tg: i, hit, tick: s.tick }); if (hit) hurt(s, i, SIEGE.hurt, near ? by : -1); }
  if (menOf(s, o).length < Math.max(2, o.n * 0.4) || o.mo < 20 || nowMin(s) - o.as > SIEGE.late) { s.events.push({ t: 'ost', k: 'repelled', town: o.t, to: o.to, x: g.x, y: g.y, tick: s.tick }); if (battle.after) battle.after(s, { win: b, lose: o, x: g.x, y: g.y, had: o.n, tired: 1 }); return homeward(s, o, 1); }
  return null;
}
stepSiege.fall = null; // f(s, ost, défenseurs, clémence) : la place est prise (occupy.js)
