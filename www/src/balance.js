// www/src/balance.js — L'équilibre de chacun (pur : ni rendu, ni aléa libre). Une bousculade, un pavé glissant, un verre de trop : selon
// la force du choc, le poids des deux corps, l'âge, la fatigue, l'ivresse, une jambe blessée, la charge et le sol, on ne bronche pas, on
// vacille, on fait un pas pour se reprendre, on se rattrape au mur ou à quelqu'un, ou l'on tombe ; puis on se relève. Le héros vacille et
// trébuche, il ne tombe jamais de ce seul fait : la main reste au joueur. Au combat, rien d'ici ne part tout seul (o.fight le demande).
//   jolt(s, i, force, { by, dx, dy, why, run, fight }) → '' | sway | step | grab | fall ; force 1 = un marcheur vous rentre dedans, 2 = un coureur.
//   Événement tumble { idx, how: sway|step|grab|fall|up, by, why, x, y, dx, dy, on: 'wall'|indice de l'être|-1 }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { BODY, loadOf } from './body.js';
import { bodyKg } from './heft.js';
import { transientOf, groundHolds, iceAt } from './climate.js';
import { solidAt, occupantAt } from './collide.js';
import { slopeAt } from './relief.js';
import { getCell } from './grid.js';
import { putDown } from './tote.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}, FT = {}, OUT = FL.DEAD | FL.CARCASS | FL.PRISON | FL.ASLEEP | FL.GHOST | FL.BEAST, STAGE = [0.45, 0.65, 0.95, 1, 0.68];
export const BALANCE = Object.freeze({ sway: 0.5, step: 0.95, grab: 1.45, fall: 2.3, down: 22, more: 26, step_t: 5, grab_t: 9, cool: 60, near: 24, trip: 0.34 });
const st = (s) => { const w = transientOf(s); return w.bal || (w.bal = { dn: new Map(), last: new Map(), at: new Map() }); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Ce qui se dérobe sous les pieds en (x, y) : { k: 0 sûr … 1 glace vive, why }.
export function footing(s, x, y, o = {}) {
  o.k = 0; o.why = ''; if (x < -1024 || !s.grid) return o; // sous un toit, sous terre
  const v = getCell(s.grid, x, y), f = v & 15, rain = (s.weather | 0) === 2 || (s.weather | 0) === 3; // pluie, orage
  if (f === 4) { if (iceAt(s, x, y, v)) { o.k = 1; o.why = 'ice'; } return o; }
  if (f === 8) return o;
  const g = groundHolds(s, x, y, v);
  if (g === 1) { o.k = 0.35; o.why = 'mud'; } else if (g === 2) { o.k = 0.3; o.why = 'snow'; } else if (rain && (f === 3 || f === 9)) { o.k = 0.25; o.why = 'wet'; }
  if (!o.k && footing.spill && (o.k = footing.spill(s, x, y))) o.why = 'spill'; // une flaque de bière (traces.js)
  if (o.k) o.k = Math.min(0.9, o.k + Math.min(0.4, slopeAt(s.grid, x, y) * 0.8)); // en pente, c'est pire
  return o;
}

// Aplomb de l'être i, 0,15 (un ivrogne chargé sur la glace) à 1,25 (un soldat reposé, pieds nus sur la terre sèche).
export function steadyOf(s, i, run = false) {
  const n = getNpc(s, i, N), L = loadOf(n).lvl; let k = STAGE[Math.min(4, n.ageLife & 7)] * (0.85 + (n.bodyFitness | 0) / 640);
  if (n.fatigue >= BODY.harm) k *= 0.6; else if (n.fatigue > BODY.bad) k *= 0.8;
  if (n.intox > BODY.wasted) k *= 0.4; else if (n.intox > BODY.drunk) k *= 0.6;
  if (n.injuryFlags & 12) k *= (n.injuryFlags >> 6) & 3 ? 0.8 : 0.55; // une jambe en moins
  if ((n.disease & 63) >= 4) k *= 0.8;
  k *= [1, 0.9, 0.7, 0.6][L]; if (run) k *= 0.85;
  return clamp(k * (1 - footing(s, n.gridX, n.gridY, FT).k * 0.45), 0.15, 1.25);
}

// De quoi se rattraper du côté où l'on part (dx, dy) : une paroi, puis quelqu'un d'éveillé qui tient debout. 'wall', son indice, ou -1.
function holdBy(s, i, x, y, dx, dy, by) {
  const a = Math.sign(dx), b = Math.sign(dy), D = a || b ? [[a, b], [a || b, b || a], [a || -b, b || -a]] : [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const [p, q] of D) if (solidAt(s, x + p, y + q) && (getCell(s.grid, x + p, y + q) & 15) !== 4) return 'wall';
  for (const [p, q] of D) { const o = occupantAt(s, x + p, y + q, i); if (o >= 0 && o !== by && !(getNpc(s, o, B).bitFlags & OUT) && !downOf(s, o)) return o; }
  return -1;
}

// Un choc ou un faux pas : ce que le corps en fait. o.by : qui pousse (son poids et son élan comptent), o.dx/dy : vers où il part.
export function jolt(s, i, force, o = {}) {
  const n = getNpc(s, i, N), P = i === s.playerIdx, T = st(s), e = s.ext[i], by = o.by ?? -1, x = n.gridX, y = n.gridY;
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & OUT || downOf(s, i) || (e && (e.on || e.ride || e.cart !== undefined || e.ko > s.tick)) || (s.up && s.up.on[i])) return '';
  if (n.bitFlags & FL.COMBAT && !o.fight) return '';
  let f = force, dx = o.dx || 0, dy = o.dy || 0; const kg = bodyKg(n, e);
  if (by >= 0) { getNpc(s, by, B); f *= clamp(Math.sqrt((bodyKg(B, s.ext[by]) + (B.carryGrams | 0) / 1000) / kg), 0.5, 2.2); if (!dx && !dy) { dx = Math.sign(x - B.gridX); dy = Math.sign(y - B.gridY); } }
  const luck = 0.8 + ((hash2D(i * 7 + (s.tick | 0), s.day, s.seed ^ 0xba1a) >>> 0) % 1000) / 2500, k = f * luck / steadyOf(s, i, !!o.run);
  let how = k < BALANCE.sway ? '' : k < BALANCE.step ? 'sway' : k < BALANCE.grab ? 'step' : k < BALANCE.fall ? 'grab' : 'fall', on = -1;
  if (!how) return '';
  if (how === 'grab' || how === 'fall') { on = holdBy(s, i, x, y, dx, dy, by); if (how === 'grab' && on === -1) how = k < (BALANCE.grab + BALANCE.fall) / 2 ? 'step' : 'fall'; else if (how === 'fall' && on !== -1 && k < BALANCE.fall * 1.4) how = 'grab'; }
  if (P && how === 'fall') how = on === -1 ? 'step' : 'grab'; // le héros se reprend toujours
  const t = how === 'fall' ? BALANCE.down + Math.round(BALANCE.more * (1.25 - steadyOf(s, i))) : how === 'grab' ? BALANCE.grab_t : how === 'step' ? BALANCE.step_t : 0;
  if (t && !P) T.dn.set(i, { t: s.tick + t, how });
  if (how === 'fall') { const d = putDown(s, i, [dx, dy], 'fall'); if (!d.ok && jolt.drop) jolt.drop(s, i); } // ce qu'il portait lui échappe
  T.last.set(i, s.tick); s.events.push({ t: 'tumble', idx: i, how, by, why: o.why || 'bump', x, y, dx, dy, on, tick: s.tick });
  return how;
}

// À terre, ou qui se reprend : pas de simulation restants (0 : libre de ses pas). downOf.lies : couché au sol.
export function downOf(s, i) { const d = s.wt && s.wt.bal && s.wt.bal.dn.get(i); return d && d.t > s.tick ? d.t - s.tick : 0; }
downOf.lies = (s, i) => { const d = s.wt && s.wt.bal && s.wt.bal.dn.get(i); return !!d && d.how === 'fall' && d.t > s.tick; };
downOf.wait = (s, i, k) => { const d = s.wt && s.wt.bal && s.wt.bal.dn.get(i); if (d && d.how === 'fall') d.t = Math.max(d.t, s.tick + k); }; // on vient l'aider : il attend la main tendue
downOf.up = (s, i, by = -1) => { const d = s.wt && s.wt.bal && s.wt.bal.dn.get(i); if (d && d.how === 'fall') { d.t = Math.min(d.t, s.tick + 4); d.by = by; } }; // une main tendue : debout plus vite

// Écoute du cœur (s.taps) : bousculé par qui court, poussé d'une bourrade.
export function feedBalance(s, evs) {
  for (const e of evs) {
    if (e.t === 'nudge') { if (e.run) { jolt(s, e.idx, e.how === 'past' ? 0.8 : 1.5, { by: e.by, why: 'run' }); jolt(s, e.by, 0.6, { by: e.idx, why: 'run', run: true }); } } // au pas, on s'efface : personne ne vacille ; en courant, le choc est pour les deux
    else if (e.t === 'shove' && e.ok && !e.into) jolt(s, e.d, 1.7, { by: e.a, why: 'shove' });
  }
}

// Chaque pas : ceux qui étaient à terre se relèvent. Chaque minute, près du héros : ceux qui marchent mal ou sur un sol traître font un faux pas.
export function stepBalance(s, clk) {
  const T = st(s);
  for (const [i, d] of T.dn) if (d.t <= s.tick) { T.dn.delete(i); if (d.how === 'fall') { const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE) s.events.push({ t: 'tumble', idx: i, how: 'up', by: d.by ?? -1, why: '', x: n.gridX, y: n.gridY, dx: 0, dy: 0, on: -1, tick: s.tick }); } }
  if (!clk || !s.rt || s.combat) return;
  const p = getNpc(s, s.playerIdx, B), px = p.gridX, py = p.gridY;
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt[i], P = i === s.playerIdx; if (!P && !(r && s.tick - r.seen <= 20 && !r.in)) continue;
    const n = getNpc(s, i, N); if (Math.abs(n.gridX - px) > BALANCE.near || Math.abs(n.gridY - py) > BALANCE.near) continue;
    const was = T.at.get(i), fx = was ? n.gridX - was[0] : 0, fy = was ? n.gridY - was[1] : 0; if (!was) T.at.set(i, [n.gridX, n.gridY]); else { was[0] = n.gridX; was[1] = n.gridY; } if ((!fx && !fy) || n.bitFlags & (OUT | FL.COMBAT) || s.tick - (T.last.get(i) ?? -999) < BALANCE.cool * (P ? 5 : 2)) continue;
    const G = footing(s, n.gridX, n.gridY, FT), g = G.k, why = G.why, L = loadOf(n).lvl, run = !!(n.bitFlags & FL.FLEE);
    const h = g * 0.3 + (n.intox > BODY.drunk ? 0.2 : 0) + (n.fatigue >= BODY.harm ? 0.12 : 0) + (L > 1 ? 0.08 : 0) + (run ? 0.05 : 0); if (!h) continue;
    const q = (hash2D(i, s.day * 1440 + s.minute, s.seed ^ 0x7219) >>> 0) % 1000 / 1000; if (q >= h * BALANCE.trip * (P ? 0.5 : 1)) continue;
    jolt(s, i, 0.7 + q / (h * BALANCE.trip) * 1.1, { dx: Math.sign(fx), dy: Math.sign(fy), why: n.intox > BODY.drunk ? 'drunk' : why || (L > 1 ? 'load' : 'tired'), run });
  }
}
