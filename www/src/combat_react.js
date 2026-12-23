// www/src/combat_react.js — Orientation et réaction hors tour (pur, 0 DOM/Three). Avant : le bonus de flanc lisait la posture furtive de
// la cible (debout / accroupi) au lieu de son regard : +20 pour quiconque frappait depuis le nord. Ici chaque combattant regarde là où il
// a marché ou frappé en dernier ; de flanc +10, dans le dos +20, et un bouclier ne pare rien dans le dos.
// Une réaction par tour de table, rendue au début de son propre tour, dépensée par le premier déclencheur :
//   attaque d'opportunité : un ennemi au contact s'éloigne (arme de mêlée, ni sonné ni en garde) -> un coup gratuit ;
//   vigilance (geste payé au prix d'une attaque) : le premier ennemi qui entre à portée de tir, ou au contact, reçoit le coup ;
//   parade (geste « garde » de combat_env) : le premier coup reçu de face ou de flanc est amorti de moitié.
// État du combat dans s.combat.rx = { face, used, watch } par index d'être (les places de la bulle changent avec l'initiative).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { foes, stillFighting } from './relations.js';
import { armOf, bodyTurn } from './combat_body.js';
import { guarding, staggered, sight } from './combat_env.js';
import { previewAction, execAction } from './combat.js';
import { chemTurn, chemEnter } from './combat_chem.js';
import { guardUp } from './guard_up.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, O = {}, T = {};
export const REACT = Object.freeze({ flank: 10, back: C.FLANK, parry: 0.5 });
const DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]; // même ordre que grid.isFlanking
const rx = (cb) => cb.rx || (cb.rx = { face: {}, used: {}, watch: {} });
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
export const dirOf = (dx, dy) => Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) & 7;

// Direction du regard (0-7). Au premier appel : vers l'ennemi le plus proche (personne n'est pris de dos à l'ouverture).
export function faceOf(s, idx) {
  const cb = s.combat; if (!cb) return 0;
  const R = rx(cb); if (R.face[idx] !== undefined) return R.face[idx];
  const me = getNpc(s, idx, O); let bd = 1e9, f = 0;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (i === idx || !foes(s, idx, i)) continue;
    const n = getNpc(s, i, T), d = cheb(n, me.gridX, me.gridY);
    if (n.bitFlags & FL.ALIVE && d && d < bd) { bd = d; f = dirOf(n.gridX - me.gridX, n.gridY - me.gridY); }
  }
  return (R.face[idx] = f);
}
// idx se tourne vers t (il le frappe, le vise ou le pousse).
export function face(s, idx, t) {
  const cb = s.combat; if (!cb) return;
  const a = getNpc(s, idx, O), d = getNpc(s, t, T); if (a.gridX !== d.gridX || a.gridY !== d.gridY) rx(cb).face[idx] = dirOf(d.gridX - a.gridX, d.gridY - a.gridY);
}
// D'où vient l'attaquant a pour la cible ti (d = son état) : 0 de face, 1 de flanc, 2 dans le dos.
export function arcOf(s, a, d, ti) {
  const vx = a.gridX - d.gridX, vy = a.gridY - d.gridY; if (!s.combat || (!vx && !vy)) return 0;
  const f = DIRS[faceOf(s, ti)], c = (f[0] * vx + f[1] * vy) / (Math.hypot(f[0], f[1]) * Math.hypot(vx, vy));
  return c < -0.35 ? 2 : c < 0.35 ? 1 : 0;
}
// Bonus de précision de l'attaquant (positif), raison lisible ajoutée à notes.
export function flankMods(s, a, d, ti, notes) {
  const arc = arcOf(s, a, d, ti); if (!arc) return 0;
  const b = arc === 2 ? REACT.back : REACT.flank; notes.push(arc === 2 ? `Dans le dos +${b}` : `De flanc +${b}`);
  return b;
}

// État de la réaction de idx pour l'interface : 0 dépensée, 1 prête (attaque d'opportunité), 2 vigilance, 3 parade.
export function reactState(s, idx) {
  const cb = s.combat; if (!cb) return 0;
  const R = rx(cb); return R.used[idx] ? 0 : R.watch[idx] ? 2 : guarding(s, idx) ? 3 : 1;
}

function strike(s, cb, r, t, k) { // coup gratuit de r sur t ; false si t est hors d'atteinte (la réaction n'est pas dépensée)
  const slot = cb.slots.indexOf(r), act = { kind: 'attack', targetIdx: t, part: 0, react: k }, pv = previewAction(s, r, act);
  if (slot < 0 || (pv.reason && pv.reason !== 'ap')) return false;
  const R = rx(cb); R.used[r] = 1; R.watch[r] = 0; cb.ap[slot] += pv.ap;
  s.events.push({ t: 'react', a: r, d: t, k, tick: s.tick });
  if (!execAction(s, r, act).ok) cb.ap[slot] -= pv.ap;
  return true;
}
const up = (s, i) => (getNpc(s, i, O).bitFlags & FL.ALIVE) !== 0;

// idx va quitter sa case pour (nx, ny) : il tourne la tête, et chaque ennemi qu'il laisse derrière lui peut frapper. false s'il tombe.
// by : celui qui l'a poussé (il n'a pas de coup gratuit ; le poussé recule sans tourner la tête, mais les autres en profitent).
export function leave(s, cb, idx, nx, ny, by = -1) {
  const R = rx(cb), me = getNpc(s, idx, A), x0 = me.gridX, y0 = me.gridY;
  if (by < 0 && (nx !== x0 || ny !== y0)) R.face[idx] = dirOf(nx - x0, ny - y0);
  for (let k = 0; k < cb.n; k++) {
    const r = cb.slots[k]; if (r === idx || r === by || R.used[r]) continue;
    const n = getNpc(s, r, B);
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.FLEE || cheb(n, x0, y0) !== 1 || cheb(n, nx, ny) <= 1) continue;
    if (!foes(s, r, idx) || stillFighting.still(cb, r, idx) || staggered(s, r) || guarding(s, r) || armOf(s, r, n).ammo) continue; // on ne frappe pas dans le dos qui s'est rendu
    if (strike(s, cb, r, idx, 'opp') && !up(s, idx)) return false;
  }
  return true;
}
// idx vient d'arriver sur sa case : tirs et coups de vigilance, puis le sol (feu, huile). false s'il tombe.
export function arrive(s, cb, idx) {
  const R = rx(cb);
  for (let k = 0; k < cb.n; k++) {
    const r = cb.slots[k]; if (r === idx || !R.watch[r] || R.used[r]) continue;
    const n = getNpc(s, r, B); if (!(n.bitFlags & FL.ALIVE) || !foes(s, r, idx) || stillFighting.still(cb, r, idx) || staggered(s, r)) continue;
    if (strike(s, cb, r, idx, 'watch') && !up(s, idx)) return false;
  }
  return !chemEnter(s, idx);
}
// Coup reçu par t de la part de a : la parade amortit le premier, sauf dans le dos. Retourne les dégâts restants.
export function parry(s, a, t, dmg) {
  const cb = s.combat; if (!cb || !(dmg > 0) || !guarding(s, t) || rx(cb).used[t]) return dmg;
  if (arcOf(s, getNpc(s, a, A), getNpc(s, t, B), t) === 2) return dmg;
  const g = guardUp(s, t), left = Math.floor(dmg * g.keep); rx(cb).used[t] = 1; // bouclier 30 %, lame 50 %, à mains nues 60 % (guard_up.js)
  s.events.push({ t: 'react', a: t, d: a, k: 'parry', g: g.k, saved: dmg - left, tick: s.tick });
  return left;
}

// Geste « vigilance » : même forme que les gestes de combat_env (aperçu / exécution), coût = une attaque de l'arme tenue.
export function watchPreview(s, idx, act, apLeft, res) {
  const cb = s.combat, w = armOf(s, idx); res.ap = Math.max(C.AP_FLOOR_ACTION, w.ap); res.ranged = !!w.ammo;
  res.reason = !cb ? 'target' : rx(cb).used[idx] ? 'spent' : rx(cb).watch[idx] ? 'done' : apLeft < res.ap ? 'ap' : '';
  res.ok = !res.reason; return res;
}
export function watchExec(s, idx) {
  rx(s.combat).watch[idx] = 1; s.events.push({ t: 'watch', idx, tick: s.tick });
  return { ok: true, kind: 'watch' };
}

// Début du tour d'un combattant (combat.endTurn) : sa réaction lui revient, puis le corps (hémorragie, alliés à terre) et le sol.
export function turnStart(s, cb) {
  const R = rx(cb), i = cb.slots[cb.turn]; R.used[i] = 0; R.watch[i] = 0;
  bodyTurn(s, cb); chemTurn(s, cb);
}

// Ce que risque idx en suivant ces pas ([[x, y], …]) : { opp: attaques d'opportunité, watch: tirs ou coups de vigilance }.
export function moveRisk(s, idx, steps) {
  const cb = s.combat, out = { opp: 0, watch: 0 }; if (!cb || !steps) return out;
  const R = rx(cb), me = getNpc(s, idx, A), seen = {}; let x0 = me.gridX, y0 = me.gridY;
  for (const [x, y] of steps) {
    for (let k = 0; k < cb.n; k++) {
      const r = cb.slots[k]; if (r === idx || R.used[r] || seen[r]) continue;
      const n = getNpc(s, r, B); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.FLEE || !foes(s, r, idx) || stillFighting.still(cb, r, idx) || staggered(s, r)) continue;
      const w = armOf(s, r, n), d1 = cheb(n, x, y);
      if (R.watch[r]) { if (w.ammo ? d1 <= w.range && sight(s, n.gridX, n.gridY, x, y, T).clear : d1 <= 1) { seen[r] = 1; out.watch++; } }
      else if (cheb(n, x0, y0) === 1 && d1 > 1 && !guarding(s, r) && !w.ammo) { seen[r] = 1; out.opp++; }
    }
    x0 = x; y0 = y;
  }
  return out;
}
