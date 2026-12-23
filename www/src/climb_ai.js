// www/src/climb_ai.js — Qui grimpe, quand, et ce que le monde en dit (pur, headless). Les PNJ suivent la même loi que le héros
// (climb.js, flight.js) ; ce fichier décide pour eux :
//  - un poursuivant (threat.js, état « traque ») bloqué par une clôture, une palissade, une maison la franchit s'il en a le souffle
//    avec de la marge (climbPlan.cross) : un brigand ou un garde aguerri passe, un paysan non ;
//  - le héros perché n'est plus à portée de main (s.outOfReach) : le poursuivant monte le déloger si la prise les porte tous les
//    deux, sinon il assiège le pied puis se lasse ; l'ours ne monte qu'aux arbres ; ce qui vole (wyrm, mage) vient le chercher ;
//  - une recrue suit le héros par où il est passé (un allié resté en bas lui fait la courte échelle), ou dit qu'elle ne passera pas ; un habitant en fuite se réfugie dans un arbre ;
//  - être vu sur une enceinte ou sur le toit d'autrui est un méfait (repute.js : scale, prowl) : les témoins préviennent la garde ;
//  - un coup reçu en l'air fait lâcher prise ; un combat qui s'ouvre ramène au sol ceux qui étaient perchés.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, dispatchIntent } from './state.js';
import { threatReach } from './threat.js';
import { commit } from './repute.js';
import { homeOf } from './household.js';
import { roomAt } from './interiors.js';
import { CLIMB, siteAt } from './climb_site.js';
import { up, aloft, climbPlan, startClimb, stepClimb, climbDown, fallFrom } from './climb.js';
import { canFly, takeOff, land, stepFlight, shotDown, installAloft } from './flight.js';
import { detourLong, vaultOver } from './climb_path.js';
import { vaulting, vaultOn } from './vault.js';
import { slipOn, SIDE_FALL } from './climb_side.js';
import { feedLook, stepLook } from './climb_look.js';
import { boostBy, boostPlan, boostStart } from './climb_boost.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, CHASE = 3;
export const CLIMB_AI = Object.freeze({ every: 5, stuck: 2, siege: 40, calm: 900, trail: 900, near: 6, flee: 20 }); // pas entre deux décisions ; décisions bloqué avant de grimper ; siège (x 0,5 s) ; trêve et piste (pas)
const xt = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const mem = (s) => up(s).ai || (up(s).ai = { stuck: {}, siege: {}, said: {}, trail: null });
const hunted = (s, x, y, but) => { const on = up(s).on; for (const k in on) if (+k !== but && on[k].hunt && on[k].x === x && on[k].y === y) return true; return false; };

// Le héros en l'air est-il hors d'atteinte de i ? (threat.js le demande avant d'engager le combat) Un tireur l'atteint toujours.
export function outOfReach(s, i) {
  const c = aloft(s, s.playerIdx); if (!c || aloft(s, i)) return false;
  return (c.ph === 'fly' ? c.h > 2 : c.h >= 1.5) && threatReach(s, i) <= 1;
}

function toward(s, i, n, x, y) { // un pas vers (x, y), ou de côté
  const dx = Math.sign(x - n.gridX), dy = Math.sign(y - n.gridY);
  for (const [ax, ay] of dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : dx ? [[dx, 0], [dx, 1], [dx, -1]] : [[0, dy], [1, dy], [-1, dy]]) {
    if (!s.blocked(n.gridX + ax, n.gridY + ay, i)) { dispatchIntent(s, { type: 'move', idx: i, dx: ax, dy: ay }); return true; }
  }
  return false;
}

// Un poursuivant i face au héros (p, son état en l'air hc). true : il a agi.
function pursue(s, i, hero, p, hc, A) {
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.ASLEEP)) return false;
  const c = aloft(s, i), d = cheb(n.gridX, n.gridY, p.gridX, p.gridY);
  if (c && c.ph === 'fly') { // il vole : droit sur lui, deux cases par décision
    if (c.land) return true;
    if (d <= 1) { if (hc && hc.ph !== 'fly') fallFrom(s, hero, hc.h, 'grab'); else if (hc) shotDown(s, hero, 'grab'); land(s, i); return true; }
    for (let k = 0; k < 2; k++) { const q = getNpc(s, i, N); if (cheb(q.gridX, q.gridY, p.gridX, p.gridY) > 1) setNpc(s, i, { gridX: q.gridX + Math.sign(p.gridX - q.gridX), gridY: q.gridY + Math.sign(p.gridY - q.gridY) }); }
    return true;
  }
  if (c) { // il grimpe : arrivé à sa hauteur il l'arrache à sa prise ; plus personne là-haut : il redescend
    if (hc && hc.ph !== 'fly' && hc.x === c.x && hc.y === c.y) { if (c.h >= hc.h - 1.2) { fallFrom(s, hero, hc.h, 'grab'); climbDown(s, i); } }
    else if (c.ph === 'top' || (c.hunt && c.ph === 'up')) { climbDown(s, i); A.stuck[i] = { x: c.x0, y: c.y0, n: -120 }; } // passage manqué : il n'y revient pas de sitôt
    return true;
  }
  if (hc && hc.ph !== 'fly' && hc.h >= 1.5) { // le héros est perché
    if (threatReach(s, i) > 1) return false; // un tireur n'a pas besoin de monter (threat.js engage)
    const ds = cheb(n.gridX, n.gridY, hc.x, hc.y);
    if (ds > 1) { if (d > 1 || ds > 2) return toward(s, i, n, hc.x, hc.y); }
    else if (!hunted(s, hc.x, hc.y, i)) { const pl = climbPlan(s, i, hc.x, hc.y, n); if (pl && pl.safe) { const k = startClimb(s, i, hc.x, hc.y); if (k) { k.hunt = 1; delete A.siege[i]; return true; } } }
    if (canFly(s, i, n) && takeOff(s, i)) return true;
    if ((A.siege[i] = (A.siege[i] | 0) + 1) > CLIMB_AI.siege) { // il se lasse : trêve, il s'en va
      delete A.siege[i]; xt(s, i).calm = s.tick + CLIMB_AI.calm;
      s.events.push({ t: 'climb_giveup', idx: i, tick: s.tick });
    }
    return true;
  }
  if (hc && hc.ph === 'fly') return !!(canFly(s, i, n) && takeOff(s, i));
  const st = A.stuck[i] || (A.stuck[i] = { x: n.gridX, y: n.gridY, n: 0 }); // au sol : bloqué derrière quelque chose ?
  if (st.x === n.gridX && st.y === n.gridY) st.n++; else { st.x = n.gridX; st.y = n.gridY; st.n = 0; }
  if (st.n < CLIMB_AI.stuck || d <= 1 || d > 9) return false;
  const dx = Math.sign(p.gridX - n.gridX), dy = Math.sign(p.gridY - n.gridY);
  for (const [ax, ay] of dx && dy ? [[dx, 0], [0, dy]] : [[dx, dy]]) {
    const pl = s.blocked(n.gridX + ax, n.gridY + ay) && siteAt(s, n.gridX + ax, n.gridY + ay, n.gridX, n.gridY) ? climbPlan(s, i, n.gridX + ax, n.gridY + ay, n) : null;
    if (pl && pl.cross && startClimb(s, i, n.gridX + ax, n.gridY + ay, [ax, ay])) { st.n = 0; return true; }
  }
  if (st.n >= CLIMB_AI.stuck * 3 && canFly(s, i, n) && takeOff(s, i)) { st.n = 0; return true; }
  return false;
}

// Les recrues suivent par où le héros a franchi (piste fraîche), si leur souffle le permet ; sinon elles le disent une fois.
function followTrail(s, hero, A) {
  const T = A.trail; if (!T) return 0;
  if (s.tick - T.tick > CLIMB_AI.trail) { A.trail = null; A.said = {}; return 0; }
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.follow || i === hero || (e.order && e.order !== 'follow') || aloft(s, i)) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.COMBAT | FL.ASLEEP)) continue;
    const d0 = cheb(n.gridX, n.gridY, T.from[0], T.from[1]); if (d0 > CLIMB_AI.near || d0 > cheb(n.gridX, n.gridY, T.to[0], T.to[1])) continue;
    if (vaulting(s, i)) continue; if (T.v && vaultOn(s, i, n, T.dx, T.dy, true)) { k++; continue; } // une barrière : d'un bond, comme lui
    if (cheb(n.gridX, n.gridY, T.sx, T.sy) !== 1) { if (toward(s, i, n, T.from[0], T.from[1])) k++; continue; }
    if (T.v) continue; // pas de bond pour ce corps-là : il prend le chemin
    const pl = climbPlan(s, i, T.sx, T.sy, n), bj = pl && !pl.cross ? boostBy(s, i, T.sx, T.sy) : -1, bp = bj >= 0 ? boostPlan(pl) : null; let c = null;
    if (pl && pl.cross && startClimb(s, i, T.sx, T.sy, [T.dx, T.dy])) k++;
    else if (bp && bp.cross && (c = startClimb(s, i, T.sx, T.sy, [T.dx, T.dy]))) { boostStart(s, i, c, bj); k++; } // un autre lui fait la courte échelle (climb_boost.js)
    else if (A.said[i] !== T.tick) { A.said[i] = T.tick; s.events.push({ t: 'climb_refuse', idx: i, why: !pl ? 'none' : pl.why || (pl.brk ? 'weight' : 'short'), tick: s.tick }); }
  }
  return k;
}

// Un habitant qui fuit (près du héros) se réfugie dans l'arbre voisin s'il sait grimper ; le danger passé, il redescend.
function refuge(s, p) {
  const on = up(s).on; let k = 0;
  for (const key in on) { const c = on[key]; if (c.flee && c.ph === 'top' && !(s.dv.getUint32(+key * 64 + 32, true) & FL.FLEE)) climbDown(s, +key); }
  for (let i = 0; i < s.npcCount; i++) {
    const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & FL.FLEE) || !(f & FL.ALIVE) || f & (FL.BEAST | FL.COMBAT | FL.PLAYER) || on[i]) continue;
    const n = getNpc(s, i, N); if (cheb(n.gridX, n.gridY, p.gridX, p.gridY) > CLIMB_AI.flee) continue;
    for (const [ax, ay] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { // l'arbre qu'il longe d'abord
      const o = siteAt(s, n.gridX + ax, n.gridY + ay, n.gridX, n.gridY); if (!o || o.k !== 'tree') continue;
      const pl = climbPlan(s, i, n.gridX + ax, n.gridY + ay, n), c = pl && pl.safe ? startClimb(s, i, n.gridX + ax, n.gridY + ay) : null;
      if (c) { c.flee = 1; k++; break; }
    }
  }
  return k;
}

// Les décisions (deux fois par seconde). Retourne le nombre d'êtres qui ont agi.
export function stepClimbAi(s) {
  const hero = s.playerIdx; if (hero < 0) return 0;
  const p = getNpc(s, hero, P), hc = aloft(s, hero), A = mem(s); let k = 0;
  if (!(p.bitFlags & FL.ALIVE) || s.combat) return 0;
  if (s.th) for (const key in s.th) { if (s.th[key].st === CHASE && pursue(s, +key, hero, p, hc, A)) k++; }
  for (const key in up(s).on) { const c = up(s).on[key]; if (c.hunt && !(s.th && s.th[key] && s.th[key].st === CHASE) && c.ph !== 'down') climbDown(s, +key); } // traque finie : on redescend
  k += followTrail(s, hero, A);
  if (s.tick % (CLIMB_AI.every * 2) === 0) k += refuge(s, p);
  return k;
}

function bringDown(s, i) { // un combat s'ouvre : au sol. Sur un appui on se laisse glisser ; sur la paroi on saute.
  const c = aloft(s, i); if (!c) return;
  if (c.ph === 'fly') { shotDown(s, i, 'jump'); return; }
  fallFrom(s, i, c.ph === 'top' && c.hold ? 0 : Math.max(0, c.h - CLIMB.jump), 'jump');
}

// Écoute des événements du cœur (s.taps) : coups reçus en l'air, combats, méfaits du héros, piste pour les recrues.
export function feedClimb(s, ev) {
  if (!s.up || !ev.length) return 0;
  const hero = s.playerIdx, U = up(s), fx = U.fx || (U.fx = []); let k = 0;
  for (const e of ev) {
    if (e.t.charCodeAt(0) === 99 ? e.t.startsWith('climb') : e.t.startsWith('fly')) { fx.push(e); if (fx.length > 32) fx.shift(); } // pour l'image et le son (climb_fx.js)
    if (e.t === 'climb_fall' && e.idx === hero && e.dmg > 0) s.events.push({ t: 'shake', k: Math.min(0.5, 0.1 + e.dmg / 60) }, { t: 'haptic', style: 'heavy' });
    if (e.t === 'hit' || e.t === 'pain') {
      const i = e.t === 'hit' ? e.d : e.idx, c = aloft(s, i); if (!c || e.why === 'fall') continue;
      const part = e.dmg / Math.max(1, getNpc(s, i, N).maxHp);
      if (c.ph === 'fly') { if (part >= 0.1) { shotDown(s, i); k++; } } else if (part >= (c.ph === 'top' ? (c.hold ? 0.15 : 0) : 0.04)) { fallFrom(s, i, c.h, 'hit'); k++; }
      else if (part > 0 && slipOn(s, i, c, 'hit') === SIDE_FALL) { fallFrom(s, i, c.h, 'hit'); k++; } // le coup ne fait pas lâcher : il glisse et se rattrape (climb_side.js)
    } else if (e.t === 'combat_start' && s.combat) { for (let j = 0; j < s.combat.n; j++) bringDown(s, s.combat.slots[j]); }
    else if (e.idx !== hero) continue;
    else if (e.t === 'climb_top' || e.t === 'fly_over') {
      const p = getNpc(s, hero, P), H = homeOf(s), mine = e.room && H && H.h && (roomAt(H.h[0], H.h[1]) || {}).id === e.room;
      if (e.town >= 0 && /^(pal|wall|tower)$/.test(e.k)) { commit(s, 'scale', p.gridX, p.gridY, { town: e.town }); k++; }
      else if (e.k === 'roof' && e.room && !mine) { commit(s, 'prowl', p.gridX, p.gridY); k++; }
    } else if (e.t === 'vault') { if (e.h > 0.6) mem(s).trail = { from: e.from, to: e.to, sx: e.x, sy: e.y, dx: e.to[0] - e.from[0], dy: e.to[1] - e.from[1], tick: s.tick, v: 1 };
    } else if (e.t === 'climb_over') {
      const dx = Math.sign(e.to[0] - e.from[0]), dy = Math.sign(e.to[1] - e.from[1]);
      mem(s).trail = { from: e.from, to: e.to, sx: e.from[0] + dx, sy: e.from[1] + dy, dx, dy, tick: s.tick };
    }
  }
  return k;
}

// Branche la grimpe et le vol sur l'état (monde neuf ou rechargé) ; sans effet la deuxième fois.
export function installClimb(s) {
  up(s); installAloft(s);
  s.outOfReach = (i) => outOfReach(s, i);
  s.vault = (S, i, n, dx, dy, P, tx, ty, run) => vaultOn(S, i, n, tx - n.gridX, ty - n.gridY, run, detourLong.of(P, n.gridX, n.gridY, tx, ty)) || (detourLong(P, n.gridX, n.gridY, tx, ty) && (vaultOver(S, i, n, dx, 0) || vaultOver(S, i, n, 0, dy))); // npc_path : par-dessus plutôt qu'un long détour ; d'un bond (vault.js), sinon en grimpant
  s.hop = (i, n, dx, dy) => vaultOn(s, i, n, dx, dy, true); // qui court après quelqu'un, ou après une proie (threat.js, eco_hunt.js) : il ne s'arrête pas devant une barrière
  if (s.taps && !s.taps.includes(feedClimb)) s.taps.push(feedClimb);
  if (s.taps && !s.taps.includes(feedLook)) s.taps.push(feedLook); // le regard par-dessus l'épaule (climb_look.js)
  return s;
}

// Un pas du cœur (sim_core.simTick) : ceux qui grimpent, ceux qui volent, puis les décisions.
export function stepClimbWorld(s) {
  if (!s.outOfReach || (s.blocked && !s.blocked.aloft)) installClimb(s);
  stepClimb(s); stepFlight(s); stepLook(s);
  return s.tick % CLIMB_AI.every === 0 ? stepClimbAi(s) : 0;
}
