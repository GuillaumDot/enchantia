// www/src/climb.js — La grimpe (pur, headless) : la même loi pour le héros et pour tous les autres. Tout ce que climb_site décrit se
// grimpe, dans la limite du souffle : une réserve en « mètres de paroi facile » tirée de l'endurance du corps (ecology.getPhysique),
// du niveau de Grimpe, des membres valides, de la charge portée, de la fatigue, de la faim, du froid. Monter la vide, se tenir sur un
// appui la refait ; à zéro on lâche. Le niveau de Grimpe s'entraîne en grimpant (ext.clm, même courbe que les disciplines) ; un
// habitant sans mémoire propre tient le sien de son métier et de son rang (un roublard ou un brigand grimpe, un mage non).
// Pendant la grimpe l'être reste, pour la simulation, sur la case libre au pied de la paroi (x0, y0) ; s.up.on[idx] dit sur quelle
// case pleine il s'appuie, à quelle hauteur, dans quelle phase (up / top / down). Franchir = redescendre de l'autre côté.
// Le poids compte : ce que porte la prise (cap) se compare au poids de tous ceux qui s'y tiennent ; au-delà, elle cède.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getPhysique } from './ecology.js';
import { BODY as LAW, loadOf, illOf } from './body.js';
import { xpFor, levelFor } from './disciplines.js';
import { morphOfNpc, addEffort } from './physique.js';
import { gearStats } from './inventory.js';
import { prosOf, harm } from './combat_body.js';
import { frozen } from './climate.js';
import { occupantAt } from './collide.js';
import { thingAt } from './thing_at.js'; import { CLIMB, cellKey, faceAt, siteAt, massOf, landing } from './climb_site.js';
import { stepSide, SIDE_FALL, SIDE_DROP } from './climb_side.js';
import { lookStep, LOOK } from './climb_look.js';

const FL = MATH_CAPS.FLAGS, CM = MATH_CAPS.CELL_M, N = {}, M = {}, DT = 0.1, r1 = (v) => Math.round(v * 10) / 10;
const CLS = [[4, 2], [6, 4], [1, 0.5], [1, 0.5], [2, 1], [2, 1], [6, 3], [10, 6]]; // Grimpe par métier : socle + par rang (guerrier, rôdeur, mage, prêtre, forgeron, paysan, chasseur, roublard)
const mine = (s, i) => i === s.playerIdx || !!(s.ext[i] && s.ext[i].follow);

export const up = (s) => s.up || (s.up = { on: {}, wind: {}, snap: {}, n: 0 });
export const aloft = (s, i) => (s.up && s.up.on[i]) || null;

// Niveau de Grimpe (1-100 ; 0 = ne grimpe pas). Héros et recrues : ce qu'ils ont appris. Les autres : métier, rang, vie hors la loi.
export function climbLevel(s, i, n = getNpc(s, i, N)) {
  const e = s.ext[i], f = n.bitFlags;
  if (f & FL.BEAST) return !(e && e.kind) && (n.beastVar & 3) === 2 ? 30 : 0; // seul l'ours monte aux arbres
  if (e && e.clm != null) return levelFor(e.clm);
  const c = CLS[((e && e.cls) ?? n.primaryDisc) & 7], age = n.ageLife & 7;
  let v = Math.round(c[0] + c[1] * Math.max(1, n.level | 0)) + (f & FL.HOSTILE ? 8 : 0) + (hash2D(n.entityId | 0, 77, 0xC11B) >>> 0) % 4;
  if (age < 2) v = 14; else if (e && e.age > 46) v >>= 1; // un enfant grimpe à tout ; un vieillard moitié moins
  return Math.max(1, Math.min(100, v));
}

// L'entraînement : m mètres de paroi (pondérés par sa difficulté) valent de l'XP de Grimpe, de l'effort du jour (physique.js) et de la fatigue.
export function trainClimb(s, i, m) {
  if (!(m > 0)) return 0;
  const n = getNpc(s, i, N); setNpc(s, i, { fatigue: Math.min(255, n.fatigue + Math.round(m / CLIMB.fatigue)) });
  const e = s.ext[i]; if (!e || !mine(s, i)) return 0;
  const l0 = climbLevel(s, i, n); if (e.clm == null) e.clm = xpFor(l0);
  e.clm = r1(e.clm + m * CLIMB.xp); addEffort(s, i, Math.max(1, Math.round(m / CLIMB.effort)));
  const l1 = levelFor(e.clm); if (l1 > l0) s.events.push({ t: 'climb_lvl', idx: i, lvl: l1, tick: s.tick });
  return l1;
}

// Souffle entier de i, en mètres de paroi facile. 0 : son corps ne grimpe pas (un bras de moins, surchargé, bête).
export function breathOf(s, i, n = getNpc(s, i, N)) {
  const lvl = climbLevel(s, i, n); if (n.bitFlags & FL.BEAST) return lvl ? 9 : 0;
  const e = s.ext[i], inj = n.injuryFlags | 0, bone = (e && e.bone) | 0, sp = (e && e.splint) | 0, L = loadOf(n);
  const limb = (k) => ((inj >> k) & 1 ? (prosOf(e, inj, k) ? 0.5 : 0) : (bone >> k) & 1 ? ((sp >> k) & 1 ? 0.5 : 0.25) : 1);
  const arms = limb(0) + limb(1), legs = limb(2) + limb(3);
  if (arms < 0.75 || L.lvl >= 2) return 0;
  let v = (CLIMB.base + Math.max(0, getPhysique(n).endurance) / CLIMB.perEnd + CLIMB.perLvl * lvl) * (1 + morphOfNpc(n).wind * 2);
  v *= (0.4 + 0.3 * arms) * (0.6 + 0.2 * legs) * (1 - 0.5 * Math.min(1, L.ratio));
  if (n.fatigue > CLIMB.tired) v *= Math.max(0.4, 1 - (n.fatigue - CLIMB.tired) / 265);
  if (n.hunger >= LAW.harm || n.thirst >= LAW.harm) v *= 0.8;
  if (n.cold > LAW.bad) v *= 0.8;
  if (illOf(n).sev >= 4) v *= 0.7;
  if (n.intox > LAW.drunk) v *= 0.7;
  return r1(v);
}

// Souffle qu'il lui reste : on le refait au sol (CLIMB.rest pas pour tout retrouver).
function windNow(s, i, max) { const w = up(s).wind[i]; return w ? Math.min(max, w[0] + ((s.tick - w[1]) * max) / CLIMB.rest) : max; }
// Pour la jauge : { st, max } de i, en l'air comme au sol.
export function breathNow(s, i) { const c = aloft(s, i); if (c && c.ph !== 'fly') return { st: Math.max(0, c.st), max: c.max }; const max = breathOf(s, i); return { st: windNow(s, i, max), max }; }
const sky = (s, o) => { const k = frozen(s) ? CLIMB.ice : s.weather === 2 || s.weather === 3 ? CLIMB.rain : 1; return o.k === 'tree' || o.k === 'dead' ? 1 + (k - 1) * 0.4 : k; }; // paroi mouillée ou gelée ; le feuillage abrite
// Poids de tous ceux qui se tiennent sur la prise (x, y), sauf skip.
function weightOn(s, x, y, skip) { let kg = 0; const on = up(s).on; for (const k in on) if (+k !== skip && on[k].x === x && on[k].y === y && on[k].ph !== 'fly') kg += on[k].kg; return kg; }
const breakAt = (o, kg) => (o.cap && kg > o.cap ? (o.k === 'roof' ? o.top : Math.max(0.8, r1(o.top * (o.cap / kg) ** 2))) : 0); // hauteur où ça cède (0 : ça tient)

// La case libre d'où aborder ce qui se dresse sur (x, y) quand il y est déjà : celle d'où il vient (à l'opposé de son regard), sinon la première.
const AROUND = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function footBy(s, i, x, y, face) {
  let b = null, bd = -9; for (const [dx, dy] of AROUND) { if (s.blocked(x + dx, y + dy, i)) continue; const d = face ? -(dx * face[0] + dy * face[1]) : 0; if (d > bd) { bd = d; b = [x + dx, y + dy]; } }
  return b;
}

// Ce que coûterait à i la paroi de la case voisine (x, y) : { site, ok, why, cost, max, st, kg, brk, short, safe, cross }.
// ok : il peut s'y lancer (why 'skill' : trop peu de métier pour ces prises). foot : d'où il part (sa case, ou celle d'à côté quand la chose est
// sur la sienne : un tronc qu'il longe ; face : où il regarde). short : son souffle n'ira pas au bout. brk : hauteur où la prise cédera sous lui. safe : un PNJ sensé y va.
export function climbPlan(s, i, x, y, n = getNpc(s, i, N), face = null) {
  const F = n.gridX === x && n.gridY === y ? footBy(s, i, x, y, face) : [n.gridX, n.gridY], o = F && faceAt(s, F[0], F[1], x, y); if (!o || (F[0] !== n.gridX || F[1] !== n.gridY) && !siteAt.solo(o)) return null;
  const max = breathOf(s, i, n), st = r1(windNow(s, i, max)), kg = massOf(s, i, n), cost = r1(o.top * o.grip * sky(s, o) * (o.dir < 0 ? CLIMB.downCost : 1));
  const p = { site: o, foot: F, ok: false, why: '', cost, max, st, kg, brk: breakAt(o, kg + weightOn(s, x, y, i)), short: cost > st, safe: false, cross: false };
  if (o.sheer) p.why = 'sheer'; else if (n.bitFlags & FL.BEAST && !(max && (o.k === 'tree' || o.k === 'dead'))) p.why = 'beast'; else if (o.lv > climbLevel(s, i, n)) p.why = 'skill';
  else if (!max) p.why = loadOf(n).lvl >= 2 ? 'load' : 'body'; else if (n.bitFlags & (FL.COMBAT | FL.ASLEEP | FL.PRISON)) p.why = 'busy';
  else p.ok = true;
  p.safe = p.ok && !p.brk && cost * CLIMB.margin <= st; p.cross = p.safe && cost * (1 + CLIMB.downCost) * CLIMB.margin <= st + (o.hold ? cost : 0); // franchir : il faut aussi redescendre (un appui en haut laisse souffler)
  return p;
}

// Où est la chose vue du pied : ax à côté (tronc hors du milieu de sa case), al devant (m, du milieu de la case du pied au corps contre elle) ; px, pz, stand : où l'on se tient en haut (climb_fx.js).
function aim(c, o, top) {
  const wx = c.x - c.x0, wy = c.y - c.y0, wl = Math.hypot(wx, wy) || 1; c.ax = o ? r1((o.cz * wx - o.cx * wy) / wl) : 0;
  c.al = o && o.r ? Math.max(0.2, r1(wl * CM + (o.cx * wx + o.cz * wy) / wl - o.r - 0.3)) : 0; c.px = o ? o.px : 0; c.pz = o ? o.pz : 0; c.stand = o ? o.stand : top; return c;
}

// i se lance sur la paroi de la case voisine (x, y). over = [dx, dy] : arrivé en haut, il franchit dans ce sens sans attendre.
export function startClimb(s, i, x, y, over = null, face = null) {
  const U = up(s); if (U.on[i]) return null;
  let n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || Math.max(Math.abs(x - n.gridX), Math.abs(y - n.gridY)) > 1) return null;
  if (mine(s, i)) { gearStats(s, i); n = getNpc(s, i, N); } // le poids réel du sac, à l'instant
  const p = climbPlan(s, i, x, y, n, face); if (!p || !p.ok) return null;
  if (p.foot[0] !== n.gridX || p.foot[1] !== n.gridY) { setNpc(s, i, { gridX: p.foot[0], gridY: p.foot[1] }); n = getNpc(s, i, N); }
  const o = p.site, lvl = climbLevel(s, i, n), grip = r1(o.grip * sky(s, o)), dn = o.dir < 0;
    const c = U.on[i] = aim({ x0: n.gridX, y0: n.gridY, x, y, h: dn ? o.top : 0, top: o.top, k: o.k, grip, hold: o.hold, cap: o.cap, town: o.town, room: o.room | 0, ph: dn ? 'down' : 'up',
    st: p.st, max: p.max, v: r1(((CLIMB.speed + CLIMB.speedLvl * lvl) / Math.sqrt(grip)) * (o.top <= CLIMB.ledge ? CLIMB.hoist : 1)), kg: p.kg, m: 0, warn: 0, over, dn: dn ? 1 : 0, cliff: o.k === 'cliff' ? 1 : 0, lvl, wet: grip > o.grip ? 1 : 0 }, o, o.top); if (!dn && c.al > 1.2) c.go = Math.ceil((c.al - 0.9) / CLIMB.walk / DT); // plus loin qu'un pas : il marche d'abord jusqu'au pied
  U.n++; delete U.wind[i];
  s.events.push({ t: 'climb', idx: i, x, y, k: o.k, top: o.top, tick: s.tick });
  return c;
}

function credit(s, i, c) { if (c.m > 0) { trainClimb(s, i, c.m); c.m = 0; } }
function release(s, i, c) { const U = up(s); credit(s, i, c); delete U.on[i]; U.n = Math.max(0, U.n - 1); if (c.st < c.max) U.wind[i] = [Math.max(0, c.st), s.tick]; }

// Chute de i d'une hauteur h (m). Dégâts selon la hauteur, le sol, son poids, son adresse ; os brisés au-delà de 3,5 m. Retourne les dégâts.
export function fallFrom(s, i, h, why = 'fall') {
  const n = getNpc(s, i, N), c = aloft(s, i), x = n.gridX, y = n.gridY;
  if (c) release(s, i, c);
  const d = Math.max(0, h - CLIMB.safe), dmg = Math.round(CLIMB.fall * d ** CLIMB.pow * landing(s, x, y) * (0.85 + massOf(s, i, n) / 250) * (1 - climbLevel(s, i, n) / 250));
  s.events.push({ t: 'climb_fall', idx: i, h: r1(h), dmg, why, x, y, tick: s.tick });
  if (!(dmg > 0) || !(n.bitFlags & FL.ALIVE)) return 0;
  const r = hash2D(i * 31 + s.tick, (h * 10) | 0, (s.seed ^ 0xFA11) >>> 0) >>> 0;
  if (!(n.bitFlags & FL.BEAST) && (n.ageLife & 7) >= 2) {
    if (h >= CLIMB.leg && r % 100 < (h - 3) * 18) harm.bone(s, i, 2 + ((r >> 8) & 1), false);
    if (h >= CLIMB.arm && (r >> 12) % 100 < (h - 5) * 15) harm.bone(s, i, (r >> 20) & 1, false);
  }
  const e0 = s.events.length;
  if (harm(s, -1, i, dmg, 'fall')) for (let k = e0; k < s.events.length; k++) if (s.events[k].t === 'death' && s.events[k].idx === i) s.events[k].why = 'fall';
  return dmg;
}

// La prise cède sous le poids : tous ceux qui s'y tiennent à cette hauteur ou plus haut tombent ; l'arbre garde sa branche cassée.
function snap(s, c, brk) {
  const on = up(s).on, x = c.x, y = c.y, tree = c.k === 'tree' || c.k === 'dead';
  if (tree) up(s).snap[cellKey(x, y)] = Math.max(0.8, r1(brk * 0.8));
  s.events.push({ t: 'climb_snap', x, y, k: c.k, h: brk, tick: s.tick });
  for (const k in on) { const q = on[k]; if (q.x === x && q.y === y && q.ph !== 'fly' && q.h >= brk - 0.05) fallFrom(s, +k, q.h, 'snap'); }
}

// Arrivé sur l'appui du haut. Une falaise : on prend pied sur la case d'en haut (ou d'en bas) et la grimpe est finie.
function arrive(s, i, c) {
  credit(s, i, c);
  if (c.cliff) { if (occupantAt(s, c.x, c.y, i) >= 0) return; setNpc(s, i, { gridX: c.x, gridY: c.y }); release(s, i, c); s.events.push({ t: 'climb_end', idx: i, x: c.x, y: c.y, k: c.k, tick: s.tick }); return; }
  c.ph = 'top'; c.h = c.top;
  s.events.push({ t: 'climb_top', idx: i, x: c.x, y: c.y, k: c.k, town: c.town, room: c.room, tick: s.tick });
  if (c.over) { const v = c.over; c.over = null; if (!climbOver(s, i, v[0], v[1]) && i !== s.playerIdx && !(s.th && s.th[i])) climbDown(s, i); } // la place d'en face vient d'être prise : un passant redescend de son côté, il ne reste pas perché
}

// Un pas (100 ms) pour tous ceux qui grimpent. Retourne leur nombre.
export function stepClimb(s) {
  const U = up(s); if (!U.n) { for (const k in U.wind) if (s.tick - U.wind[k][1] > CLIMB.rest) delete U.wind[k]; return 0; }
  for (const k in U.on) {
    const i = +k, c = U.on[k]; if (!c || c.ph === 'fly') continue;
    const n = getNpc(s, i, M);
    if (!(n.bitFlags & FL.ALIVE) || n.gridX !== c.x0 || n.gridY !== c.y0) { release(s, i, c); s.events.push({ t: 'climb_end', idx: i, x: n.gridX, y: n.gridY, k: c.k, cut: 1, tick: s.tick }); continue; } // mort, emmené, déplacé par une autre règle
    if (n.bitFlags & FL.ASLEEP) { fallFrom(s, i, c.h, 'spent'); continue; }
    const brk = c.cap ? breakAt(c, weightOn(s, c.x, c.y, -1)) : 0;
    if (brk && c.h >= brk - 0.05) { snap(s, c, brk); continue; }
    if (brk && !c.warn && c.h >= brk * CLIMB.warn) { c.warn = 1; s.events.push({ t: 'climb_crack', idx: i, x: c.x, y: c.y, k: c.k, tick: s.tick }); }
    const lk = lookStep(c), sd = stepSide(s, i, c); // un regard par-dessus l'épaule (climb_look.js) ; de côté, glissade, jeté, saut du bas (climb_side.js)
    if (sd === SIDE_FALL) { fallFrom(s, i, c.h, 'slip'); continue; } else if (sd === SIDE_DROP) { fallFrom(s, i, Math.max(0, c.h - CLIMB.jump), 'jump'); continue; } else if (sd) continue;
    if (lk && c.ph === 'up') { c.st -= CLIMB.hang * LOOK.cost * DT; continue; } // il regarde : la montée attend
    if (c.go > 0) { c.go--; continue; } // il va jusqu'au pied de la chose
    if (c.ph === 'up') {
      const d = Math.min(c.v * DT, c.top - c.h); c.h += d; c.st -= d * c.grip; c.m += d * c.grip;
      if (c.st <= 0) { fallFrom(s, i, c.h, 'spent'); continue; }
      if (c.h >= c.top - 1e-6) arrive(s, i, c);
    } else if (c.ph === 'down') {
      if (c.wait > 0) { c.wait--; continue; }
      const d = Math.min(c.v * CLIMB.down * DT, c.h); c.h -= d; c.st -= d * c.grip * CLIMB.downCost;
      if (c.st <= 0 && c.h > CLIMB.safe) { fallFrom(s, i, c.h, 'spent'); continue; }
      if (c.h <= 1e-6) {
        if (c.dn) { if (occupantAt(s, c.x, c.y, i) >= 0) continue; setNpc(s, i, { gridX: c.x, gridY: c.y }); }
        release(s, i, c); s.events.push({ t: 'climb_end', idx: i, x: c.dn ? c.x : c.x0, y: c.dn ? c.y : c.y0, k: c.k, tick: s.tick });
      }
    } else if (c.hold) c.st = Math.min(c.max, c.st + c.max / CLIMB.restTop); // perché sur un appui : on souffle
    else { c.st -= CLIMB.hang * DT; if (c.st <= 0) fallFrom(s, i, c.h, 'spent'); } // à cheval sur des pieux : on ne tient pas longtemps
  }
  return U.n;
}

// Du haut, franchir dans le sens (dx, dy) : on traverse le faîte (4 cases au plus, sans marche de plus d'1,5 m) jusqu'à la première
// case libre et l'on redescend de ce côté. false : rien de franchissable par là (trop large, trop haut, eau, quelqu'un en bas).
export function climbOver(s, i, dx, dy) {
  const c = aloft(s, i); if (!c || c.ph !== 'top' || c.cliff || (!dx && !dy)) return false;
  let x = c.x, y = c.y, top = c.top, o = null, w = null;
  for (let k = 0; k < 5; k++) {
    const qx = x + dx, qy = y + dy; o = s.blocked(qx, qy) ? siteAt(s, qx, qy, x, y) : null; // une case où l'on tient debout (à côté d'un tronc) : on y descend
    if (!o) {
      if ((qx === c.x0 && qy === c.y0) || s.blocked(qx, qy) || occupantAt(s, qx, qy, i) >= 0 || thingAt.apart(c.x0, c.y0, qx, qy, s)) return false;
      const from = [c.x0, c.y0]; setNpc(s, i, { gridX: qx, gridY: qy });
      w = siteAt(s, x, y, qx, qy); if (w && w.top > top) top = w.top; // de l'autre côté : par-dessus le parapet
      c.x0 = qx; c.y0 = qy; c.x = x; c.y = y; c.top = c.h = top; aim(c, w, top); c.ph = 'down'; c.wait = 4 + k * 8; // le temps de passer le faîte
      s.events.push({ t: 'climb_over', idx: i, k: c.k, town: c.town, room: c.room, from, to: [qx, qy], tick: s.tick });
      return true;
    }
    if (k === 4 || o.sheer || o.k === 'tree' || o.k === 'dead' || Math.abs(o.top - top) > 1.5) return false;
    x = qx; y = qy; top = o.top;
  }
  return false;
}

// Redescendre du côté d'où l'on vient ; remonter (si l'on descendait) ; lâcher prise (on se suspend d'abord : 1,5 m de chute en moins).
export function climbDown(s, i) { const c = aloft(s, i); if (!c || c.ph === 'fly' || c.dn) return false; c.ph = 'down'; c.over = null; return true; }
export function climbUp(s, i) { const c = aloft(s, i); if (!c || c.ph !== 'down' || c.dn) return false; c.ph = 'up'; return true; }
export function letGo(s, i, why = 'jump') { const c = aloft(s, i); if (!c || c.ph === 'fly') return -1; return fallFrom(s, i, Math.max(0, c.h - (why === 'jump' ? CLIMB.jump : 0)), why); }
