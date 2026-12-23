// www/src/mate_fight.js — Le compagnon au combat (pur, 0 DOM/Three/aléa) : qui frapper selon son ordre et son attitude, qui panser, et
// que faire d'un tour sans cible. Avant : en Défensif ou en Protéger, personne à portée de laisse et la recrue passait son tour, soin
// compris ; en Passif, une statue ; en Repli, elle fuyait loin du héros ; à 8 cases du choc, elle regardait mourir les siens. Ici :
//   pickFoe   la cible : qu'il peut frapper d'abord, la même que ses compagnons, la plus entamée ; jamais qui s'est rendu ;
//   careOf    garrot sur soi, puis le plus mal en point des siens à portée de main, puis le héros à quelques pas ;
//   regroup   sans rien à frapper : il revient près du héros et se couvre ;
//   joinLate  à chaque tour de table, les siens restés en arrière accourent, et la bande d'en face appelle ses veilleurs.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { previewAction, execAction } from './combat.js';
import { walkToward } from './combat_ai.js';
import { guarding } from './combat_env.js';
import { reactState } from './combat_react.js';
import { armOf } from './combat_body.js';
import { foes, inParty, draft, joins, sideOf, stillFighting, SIDE } from './relations.js';
import { mates, stepSquad } from './squad.js'; import { roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {}, M = {};
// PV sous lesquels on panse ; cases pour aller au héros ; à combien du héros on engage, laisse ; menace qui fait lever la garde ;
// poids du choix : un allié au contact, PV restants, proie ou agresseur du héros ; retardataires : distance, cases par tour, entrée ;
// renforts d'en face : distance, combien par tour de table, à partir de quel tour
export const MATE = Object.freeze({ care: 0.4, go: 4, keep: 4, leash: 3, near: 2, guard: 2, ally: 3, hurt: 3, hero: 2, far: 24, run: 6, in: 6, kin: 13, call: 2, from: 2 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

function pressed(s, cb, idx, n) { // un des siens (autre que idx) serre déjà cette cible de près
  for (let k = 0; k < cb.n; k++) { const m = cb.slots[k]; if (m === idx || !inParty(s, m)) continue; const q = getNpc(s, m, M); if (q.bitFlags & FL.ALIVE && cheb(q, n) <= 1) return true; }
  return false;
}

// La cible de la recrue idx (o = son ordre, st = son attitude), ou -1. Tenir : ce qu'il peut frapper de sa place, sinon le plus proche (il guette).
export function pickFoe(s, idx, o, st) {
  const cb = s.combat, me = getNpc(s, idx, A), p = getNpc(s, s.playerIdx, P), tight = o === 'defend' || st === 'def', prey = (p.targetId | 0) - 1;
  let best = -1, bs = 1e9, far = -1, fd = 1e9;
  for (let k = 0; k < cb.n; k++) {
    const t = cb.slots[k]; if (t === idx || !foes(s, idx, t) || stillFighting.quit(cb, t)) continue;
    const n = getNpc(s, t, B); if (!(n.bitFlags & FL.ALIVE)) continue;
    const d = cheb(n, me), dp = cheb(n, p); if (st === 'pas' && !(d <= 1 && n.targetId === idx + 1)) continue; // passif : il rend le coup, il ne le donne pas
    const why = previewAction(s, idx, { kind: 'attack', targetIdx: t, part: 0 }).reason, hit = !why || why === 'ap';
    if (tight && !hit && dp > MATE.keep) continue; // il ne part pas loin du héros ; ce qu'il a en ligne de mire, si
    if (o === 'hold' && !hit) { if (d < fd) { fd = d; far = t; } continue; }
    let v = (hit ? 0 : d) + MATE.hurt * n.hp / Math.max(1, n.maxHp);
    if (o === 'defend') v += dp / 2 - (n.targetId === s.playerIdx + 1 ? MATE.hero : 0);
    if (t === prey) v -= MATE.hero;
    if (d <= 6 && pressed(s, cb, idx, n)) v -= MATE.ally;
    if (v < bs) { bs = v; best = t; }
  }
  return best >= 0 ? best : far;
}

// Ce que la recrue a à soigner avant de se battre : plan.tie (son sang), plan.heal (qui panser), plan.go (courir au héros).
export function careOf(s, idx, plan) {
  const e = s.ext[idx], inv = (e && e.inv) || {}, cb = s.combat, me = getNpc(s, idx, A), band = (inv.bandage | 0) > 0;
  if (plan.flee || me.bitFlags & FL.BEAST) return plan;
  if (me.injuryFlags & 32 && (band || (inv.tourniquet | 0) > 0)) plan.tie = 1;
  if (!band) return plan;
  let best = -1, bs = MATE.care;
  for (let k = 0; k < cb.n; k++) {
    const t = cb.slots[k]; if (!inParty(s, t)) continue; const n = getNpc(s, t, B); if (!(n.bitFlags & FL.ALIVE) || cheb(n, me) > 1) continue;
    const v = n.hp / Math.max(1, n.maxHp) - (t === s.playerIdx ? 0.1 : 0) - (n.injuryFlags & 32 && t !== idx ? 0.5 : 0); // qui saigne d'abord, le héros à égalité
    if (v < bs) { bs = v; best = t; }
  }
  if (best >= 0) plan.heal = best;
  else if (!plan.hold) { const p = getNpc(s, s.playerIdx, P); if (p.bitFlags & FL.ALIVE && p.hp < p.maxHp * MATE.care && cheb(p, me) <= MATE.go) plan.go = 1; }
  return plan;
}

// Un ennemi à r cases ou moins ? ready : collé, et sa réaction prête (partir coûterait un coup).
function threat(s, idx, me, r, ready) {
  const cb = s.combat;
  for (let k = 0; k < cb.n; k++) { const t = cb.slots[k]; if (t === idx || !foes(s, idx, t) || stillFighting.quit(cb, t)) continue; const n = getNpc(s, t, B); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.FLEE) && cheb(n, me) <= r && (!ready || (reactState(s, t) === 1 && !armOf(s, t, n).ammo))) return true; }
  return false;
}

// Rien à frapper : revenir près du héros (en repli, coûte que coûte ; le voilà alors son garde), puis lever sa garde si on le menace. stay : il a quelqu'un au contact.
export function regroup(s, idx, plan, stay = false) {
  const me = getNpc(s, idx, A), p = getNpc(s, s.playerIdx, P), d = cheb(me, p);
  if (!stay && !plan.hold && p.bitFlags & FL.ALIVE && d > (plan.near || MATE.near) && (plan.flee || !threat(s, idx, me, 1, true)) && walkToward(s, idx, p.gridX, p.gridY)) return 'move';
  if (plan.flee && d <= MATE.near) { s.ext[idx].order = 'defend'; plan.flee = false; s.events.push({ t: 'squad_back', idx, tick: s.tick }); }
  return !guarding(s, idx) && threat(s, idx, getNpc(s, idx, A), MATE.guard) && execAction(s, idx, { kind: 'guard' }).ok ? 'guard' : 'done';
}

// Combat ouvert sans eux : à chaque tour de table, les recrues restées en arrière courent (MATE.run cases) et entrent dans la mêlée ; de même les
// hors-la-loi de la même bande, restés à leur poste, à partir du deuxième tour. Un pas sur deux de simulation. Retourne combien viennent d'entrer.
export function joinLate(s) {
  const cb = s.combat; if (!cb) return 0;
  const L = cb.late || (cb.late = { r: 0, q: new Map() }); let k = 0; if (cb.out && cb.out.has(s.playerIdx)) { L.q.clear(); return 0; } // le héros s'est rendu : personne ne relance le combat
  if (L.r !== cb.round) { L.r = cb.round; L.q.clear(); muster(s, cb, L.q); }
  for (const [i, left] of L.q) {
    if ((s.tick + i) % 2) continue;
    const n = getNpc(s, i, A), d = far(cb, n);
    if (!(n.bitFlags & FL.ALIVE) || d > 90) { L.q.delete(i); continue; }
    if (d <= MATE.in) { L.q.delete(i); if (draft(s, i) >= 0) { s.events.push({ t: 'squad_join', idx: i, foe: !inParty(s, i), tick: s.tick }); k++; } continue; }
    if (left <= 0 || !stepSquad.walk(s, i, cb.cx, cb.cy)) L.q.delete(i); else L.q.set(i, left - 1);
  }
  return k;
}
const far = (cb, n) => (roomAt.apart(n.gridX, n.gridY, cb.cx, cb.cy) ? 99 : Math.max(Math.abs(n.gridX - cb.cx), Math.abs(n.gridY - cb.cy))); // dans la rue quand on se bat à l'étage : mêmes cases, trop loin
function muster(s, cb, q) {
  const inn = new Set(cb.slots.subarray(0, cb.n)), off = (n) => far(cb, n);
  for (const i of mates(s)) { const o = s.ext[i].order; if (o === 'hold' || o === 'retreat' || o === 'ride' || inn.has(i) || off(getNpc(s, i, A)) > MATE.far || !joins(s, i)) continue; q.set(i, MATE.run); }
  if (cb.round < MATE.from) return;
  const grp = new Set(); for (const i of inn) { const e = s.ext[i], n = getNpc(s, i, A); if (e && e.grp !== undefined && n.bitFlags & FL.ALIVE && sideOf(s, i, n) === SIDE.OUTLAW && !stillFighting.quit(cb, i)) grp.add(e.grp); }
  if (!grp.size) return; let k = 0;
  for (let i = 0; i < s.npcCount && k < MATE.call; i++) {
    const e = s.ext[i]; if (!e || !grp.has(e.grp) || inn.has(i) || e.calm > s.tick || inParty(s, i)) continue;
    const n = getNpc(s, i, A); if (!(n.bitFlags & FL.ALIVE) || off(n) > MATE.kin || sideOf(s, i, n) !== SIDE.OUTLAW || joins(s, i) !== 1) continue;
    q.set(i, MATE.run); k++;
  }
}
