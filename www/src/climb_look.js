// www/src/climb_look.js — Un regard par-dessus l'épaule en grimpant (pur, headless ; même loi pour le héros et les autres). Un bruit ou
// une menace sous le grimpeur ou dans son dos l'arrête 1,2 à 2 s (0,6 s à bout de souffle) : un poursuivant au pied de la paroi, une
// recrue qui crie qu'elle ne passera pas, un témoin qui voit le méfait d'un mur escaladé ; perché, il se retourne une fois vers d'où il
// vient (celui qui fuit, vers le héros). Au plus une fois par 6 s. Pendant ce temps la montée attend (climb.js : lookStep), les quatre
// appuis restent posés, le souffle coûte la moitié de l'accroché sans appui. Le rendu (climb_look_fx.js) lit c.lk, c.lkW, c.lkx, c.lky.
// Champs de l'état en l'air (s.up.on[i], non sauvé) : lk (pas de regard restants), lkW (attente avant), lkx/lky (case de la source),
// lkN (pas avant le prochain). Événement { t: 'climb_look', idx, x, y, d, why }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, CHASE = 3;
export const LOOK = Object.freeze({ min: 12, max: 20, tired: 6, low: 0.35, every: 60, perch: 8, near: 5, see: 8, back: 4, cost: 0.5, scan: 5 });
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const on = (s, i) => (s.up && s.up.on[i]) || null;

// i se retourne vers la case (x, y) ; wait : pas d'attente avant (perché, il souffle d'abord). false : il ne peut pas (pas en paroi,
// en traversée, rattrapage, jeté, déjà regardé il y a moins de 6 s).
export function lookOn(s, i, x, y, why, wait = 0) {
  const c = on(s, i); if (!c || !(c.ph === 'up' || c.ph === 'top') || c.dn || c.tr || c.slip > 0 || c.dyn > 0) return false;
  if ((c.lkN | 0) > s.tick) return false;
  const r = c.max > 0 ? Math.max(0, c.st) / c.max : 1, d = r < LOOK.low ? LOOK.tired : LOOK.min + (hash2D(i, s.tick, 0x100C) >>> 0) % (LOOK.max - LOOK.min + 1);
  c.lk = d; c.lkW = wait; c.lkx = x; c.lky = y; c.lkN = s.tick + wait + LOOK.every;
  s.events.push({ t: 'climb_look', idx: i, x, y, d, why, tick: s.tick });
  return true;
}

// Un pas (climb.stepClimb) : true tant qu'il regarde (la montée attend). Une traversée, une glissade, un jeté coupent le regard.
export function lookStep(c) {
  if (!(c.lk > 0)) return false;
  if (c.tr || c.slip > 0 || c.dyn > 0) { c.lk = 0; return false; }
  if (c.lkW > 0) { c.lkW--; return false; }
  c.lk--; return true;
}

// Le plus proche qui voit (case à au plus see, éveillé, pas une bête), hors i : vers lui se tourne celui dont le méfait est vu.
function witness(s, i, x, y) {
  let b = -1, bd = LOOK.see + 1;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i) continue; const n = getNpc(s, j, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.BEAST)) continue;
    const d = cheb(n.gridX, n.gridY, x, y); if (d < bd) { bd = d; b = j; }
  }
  return b;
}

// Écoute des événements du cœur (s.taps, branché par climb_ai.installClimb).
export function feedLook(s, ev) {
  if (!s.up || !ev.length) return 0;
  const hero = s.playerIdx; let k = 0;
  for (const e of ev) {
    if (e.t === 'climb_top') { // perché : un regard en arrière ; celui qui fuit regarde le héros
      const c = on(s, e.idx); if (!c || !c.hold) continue;
      const p = c.flee && hero >= 0 ? getNpc(s, hero, P) : null, bx = c.x0 + (c.x0 - c.x) * LOOK.back, by = c.y0 + (c.y0 - c.y) * LOOK.back;
      if (lookOn(s, e.idx, p ? p.gridX : bx, p ? p.gridY : by, p ? 'flee' : 'perch', LOOK.perch)) k++;
    } else if (e.t === 'climb_refuse' && hero >= 0 && on(s, hero)) { // la recrue appelle d'en bas
      const n = getNpc(s, e.idx, N); if (lookOn(s, hero, n.gridX, n.gridY, 'call')) k++;
    } else if (e.t === 'deed' && e.n > 0 && (e.kind === 'scale' || e.kind === 'prowl') && hero >= 0 && on(s, hero)) { // vu sur le mur
      const p = getNpc(s, hero, P), w = witness(s, hero, p.gridX, p.gridY); if (w < 0) continue;
      const n = getNpc(s, w, N); if (lookOn(s, hero, n.gridX, n.gridY, 'seen')) k++;
    }
  }
  return k;
}

// Tous les scan pas (climb_ai.stepClimbWorld) : un poursuivant au pied de la paroi, ou qui monte derrière, se fait regarder.
export function stepLook(s) {
  if (!s.up || s.tick % LOOK.scan) return 0;
  const U = s.up.on; let k = 0;
  for (const key in U) {
    const i = +key, c = U[key]; if (!c || c.hunt || !(c.ph === 'up' || c.ph === 'top') || (c.lkN | 0) > s.tick) continue;
    let bx = 0, by = 0, bd = LOOK.near + 1;
    for (const o in U) { const d = U[o]; if (+o !== i && d.hunt && d.x === c.x && d.y === c.y && d.h < c.h - 0.5) { bx = d.x0; by = d.y0; bd = 0; } } // il monte derrière lui
    if (bd && i === s.playerIdx && s.th) for (const j in s.th) { // la traque du héros, au pied
      if (s.th[j].st !== CHASE) continue; const n = getNpc(s, +j, N); if (!(n.bitFlags & FL.ALIVE)) continue;
      const d = cheb(n.gridX, n.gridY, c.x0, c.y0); if (d < bd) { bd = d; bx = n.gridX; by = n.gridY; }
    }
    if (bd <= LOOK.near && lookOn(s, i, bx, by, 'chase')) k++;
  }
  return k;
}
