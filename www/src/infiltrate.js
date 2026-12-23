// www/src/infiltrate.js — S'infiltrer (pur, 0 DOM ni aléa) : aller quelque part, ou jusqu'à quelqu'un, sans être vu. On confie un être à
// l'ombre (send) : il ne suit plus sa routine, choisit un chemin à couvert (cover.shadePath), marche debout tant que nul œil ne porte,
// s'accroupit dès que quelqu'un pourrait le voir, rampe où accroupi ne suffit pas, se fige et attend quand même couché on le verrait.
// Un regard qui s'attarde le découvre : c'est affaire de forces (perceive), pas de hasard. Même manière pour le cambrioleur, l'assassin,
// le voleur à la tire, l'éclaireur d'une bande. Celui qui l'envoie lit son état (creepOf(s, i).st) et décide de la suite :
//   go il avance · wait il attend, figé · there arrivé · seen découvert (.by : par qui) · late le temps a passé, ou nul passage.
// Transitoire : s.wt.crp (Map être -> fiche) ; ext.go = 1 pendant qu'il s'y emploie (la routine le laisse), ext.sneak (perceive).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { speedOf, sneak } from './perceive.js';
import { heroSees } from './stealth.js';
import { occupied } from './npc_path.js';
import { stoop, rise } from './stance.js';
import { eyesAround, exposure, shadePath, COVER } from './cover.js';

const FL = MATH_CAPS.FLAGS, N = {}, T = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
// eyes, path : pas entre deux coups d'œil, entre deux chemins ; edge : marge voulue avant de rester accroupi (cases) ; prone : pas rampés, en pas
// accroupis ; see : ce qu'un regard ajoute par pas à une case (÷ distance) ; hold : pas d'attente au plus au même endroit ; time : durée
export const CREEP = Object.freeze({ eyes: 8, path: 40, edge: 1, prone: 1.8, see: 0.35, fade: 0.04, hold: 260, time: 2400 });
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
const map = (s) => { const W = transientOf(s); return W.crp || (W.crp = new Map()); };

// i part dans l'ombre vers (x, y) à r cases, ou vers l'être tg (dans son dos). o : { r, tg, time, bold (il tente quand même), why }.
export function send(s, i, x, y, o = {}) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || i === s.playerIdx || !(n.bitFlags & FL.ALIVE)) return null;
  if (!o.unseen) heroSees.keep(s, i);
  if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP });
  const j = { x, y, r: o.r ?? 0, tg: o.tg ?? -1, end: s.tick + (o.time || CREEP.time), bold: o.bold || 0, why: o.why || 'thief', st: 'go', by: -1, see: 0, nx: s.tick, ey: -99, eyes: [], P: null, pi: 0, pt: -99, w: 0, mv: s.tick };
  e.go = 1; sneak(s, i, j.end - s.tick + 20); if (s.rt) delete s.rt[i]; if (s.react) delete s.react[i];
  map(s).set(i, j); return j;
}
export const creepOf = (s, i) => (s.wt && s.wt.crp && s.wt.crp.get(i)) || null;
// Fini : il se relève et reprend sa vie. keep : il reste entre les mains de celui qui l'a envoyé (ext.go).
export function drop(s, i, keep = false) {
  const W = s.wt && s.wt.crp, had = !!(W && W.delete(i)), e = s.ext[i]; if (!had) return false;
  if (e && !keep) { delete e.go; delete e.sneak; } rise(s, i); return true;
}

// Dans le dos de tg : la case voisine opposée à ce qu'il regarde ; sinon la plus proche de i.
export function backOf(s, i, tg) {
  const q = getNpc(s, tg, T), n = getNpc(s, i, N), r = s.rt && s.rt[tg], gx = q.gridX, gy = q.gridY; let fx = 0, fy = 0, best = null, bv = 99;
  if (r) { fx = Math.sign((r.face ? r.fx : r.tx) - gx); fy = Math.sign((r.face ? r.fy : r.ty) - gy); }
  for (const [dx, dy] of D8) {
    const x = gx + dx, y = gy + dy; if ((s.blocked && s.blocked(x, y)) || (!(n.gridX === x && n.gridY === y) && occupied(s, x, y, i))) continue;
    const v = cheb(n, x, y) * 0.5 + (dx * fx + dy * fy) * 2; if (v < bv) { bv = v; best = [x, y]; }
  }
  return best || [gx, gy];
}

function step(s, i, j) {
  const n = getNpc(s, i, N), x0 = n.gridX, y0 = n.gridY, cur = (n.posture | 0) % 3;
  if (s.tick > j.end) return 'late';
  if (j.tg >= 0) { const b = backOf(s, i, j.tg); if (b[0] !== j.x || b[1] !== j.y) { j.x = b[0]; j.y = b[1]; if (s.tick - j.pt > 10) j.P = null; } }
  if (s.tick - j.ey >= CREEP.eyes) { j.ey = s.tick; j.eyes = eyesAround(s, i, COVER.look, j.tg); if (j.tg >= 0) { const q = getNpc(s, j.tg, T); if (!(q.bitFlags & FL.ALIVE)) return 'late'; if (!(q.bitFlags & FL.ASLEEP)) j.eyes.unshift({ o: j.tg, x: q.gridX, y: q.gridY, d: cheb(q, x0, y0), R: 5 }); } }
  const E = j.eyes, near = E.length > 0, dt = Math.max(1, s.tick - j.mv); j.mv = s.tick;
  // un œil le tient déjà ? il s'aplatit, se fige ; si le regard s'attarde, il est découvert
  const now = near ? exposure(s, i, x0, y0, cur, E) : -99, by = exposure.by;
  if (now >= 0) {
    j.see += CREEP.see * dt / Math.max(1, cheb(getNpc(s, by, T), x0, y0)) * (cur === 2 ? 0.5 : 1); j.by = by;
    if (j.see >= 1) return 'seen';
    if (cur < 2 && exposure(s, i, x0, y0, 2, E) < now) { stoop(s, i, 2, 60, j.why); j.nx = s.tick + 6; return 'wait'; }
  } else j.see = Math.max(0, j.see - CREEP.fade * dt);
  if (cheb(n, j.x, j.y) <= j.r) return 'there';
  if (!j.P || j.pi >= j.P.length || s.tick - j.pt > CREEP.path) { j.P = shadePath(s, i, x0, y0, j.x, j.y, E); j.pi = 0; j.pt = s.tick; if (!j.P.length) { j.nx = s.tick + 10; return (j.w += 10) > CREEP.hold ? 'late' : 'wait'; } }
  const x = j.P[j.pi], y = j.P[j.pi + 1];
  if (cheb(n, x, y) > 1 || (s.blocked && s.blocked(x, y))) { j.P = null; j.nx = s.tick + 2; return 'go'; }
  if (occupied(s, x, y, i)) { j.P = null; j.nx = s.tick + 5; return (j.w += 5) > CREEP.hold ? 'late' : 'wait'; }
  let p = 0; if (near) p = exposure(s, i, x, y, 1, E) < -CREEP.edge ? 1 : exposure(s, i, x, y, 2, E) < 0 ? 2 : 3;
  if (p === 3 && now < 0) { // là-bas, même couché, on le verrait : il attend que ce regard se tourne
    j.w += 8; j.P = j.w % 48 ? j.P : null; stoop(s, i, Math.max(1, cur), 60, j.why); j.nx = s.tick + 8;
    if (j.w <= CREEP.hold) return 'wait';
    if (!j.bold) return 'late'; j.w = 0; // l'audacieux tente sa chance
  }
  if (p) stoop(s, i, Math.min(2, p), 80, j.why); else rise(s, i);
  const v = speedOf(s, i, p ? 'sneak' : 'walk'); j.nx = s.tick + Math.max(2, Math.round((10 / v) * (p >= 2 ? CREEP.prone : 1)));
  setNpc(s, i, { gridX: x, gridY: y }); j.pi += 2; j.w = Math.max(0, j.w - 4); return 'go';
}

// À chaque pas (sneak_life.js) : chacun de ceux qui se glissent. Rend leur nombre.
export function stepCreeps(s) {
  const W = s.wt && s.wt.crp; if (!W || !W.size || s.combat) return 0;
  for (const [i, j] of W) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.PRISON)) { drop(s, i); continue; }
    if (s.tick < j.nx || j.st === 'seen' || j.st === 'late' || (j.st === 'there' && j.tg < 0)) { if (s.tick >= j.nx) { j.t0 = j.t0 || s.tick; if (s.tick - j.t0 > 600) drop(s, i); } continue; } // celui qui l'a envoyé tranche ; oublié, il reprend sa vie
    j.t0 = 0; j.st = step(s, i, j);
  }
  return W.size;
}
