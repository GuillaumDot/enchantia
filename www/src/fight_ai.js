// www/src/fight_ai.js — Ce que décide un combattant IA à son tour (pur, 0 DOM/Three/aléa) : les recrues suivent leur ordre (squad.js) et
// pansent le héros blessé ; le gibier et le bétail qu'on attaque détalent au lieu de se battre ; le loup blessé ou resté seul décroche,
// l'ours blessé s'acharne ; le brigand amoché ou sans chef prend la fuite, le garde trop touché rompt. Qui fuit sort de la bulle : le
// combat s'arrête quand il n'y a plus personne à combattre, et le fuyard reste calme un moment (plus de combat sans fin).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { previewAction, execAction } from './combat.js'; import { walkToward, guardFirst } from './combat_ai.js';
import { squadPlan } from './squad.js'; import { armOf } from './combat_body.js';
import { occupied } from './npc_path.js';
import { isPrey } from './beast_mood.js'; import { tameKind, faunaOf } from './fauna.js'; import { lgdSheet } from './lgd_data.js';
import { foes, inParty, sideOf, stillFighting, REL, SIDE } from './relations.js'; import { careOf, regroup } from './mate_fight.js';
import { RESTRAIN, restraintOf } from './restraint.js'; import { armUp } from './afflict.js'; import { comboAct } from './combo_ai.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, P = {}, OUT = C.BUBBLE_OUT_M / C.CELL_M;
export const FIGHT = Object.freeze({ run: 6, limp: 4, alone: 0.7 }); // cases par tour en fuite (valide / blessé), seuil de PV
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const alive = (s, i) => i >= 0 && (getNpc(s, i, B).bitFlags & FL.ALIVE) !== 0;

function nearestFoe(s, idx, me) { // on ne frappe pas qui s'est rendu (cb.out)
  const cb = s.combat; let best = -1, bd = 1e9;
  for (let k = 0; k < cb.n; k++) { const t = cb.slots[k]; if (t === idx || !alive(s, t) || !foes(s, idx, t) || stillFighting.spared(cb, idx, t)) continue; const d = cheb(getNpc(s, t, B), me); if (d < bd) { bd = d; best = t; } }
  return best;
}

function rout(s, idx, e, steps) { // décroche : calme un moment après le combat (threat.isThreat le laisse tranquille)
  if (!(e.calm > s.tick)) { e.calm = s.tick + REL.routT; e.rest = e.calm; s.events.push({ t: 'rout', idx, tick: s.tick }); }
  return { target: -1, run: steps, n: 0 };
}

// Plan du tour de idx : null = IA normale (ennemi le plus proche), sinon { target, hold, flee, leash } (recrue) ou { run } (fuite).
export function fightPlan(s, idx) {
  const cb = s.combat; if (!cb) return null;
  const sp = squadPlan(s, idx);
  if (sp) return careOf(s, idx, cb.out && cb.out.has(idx) ? { target: -1, near: 1, mate: 1, n: 0 } : sp); // le héros a cédé : les siens aussi, ils se serrent autour de lui
  if (idx === s.playerIdx) return null;
  if (cb.out && cb.out.has(idx)) return { target: -1, run: FIGHT.limp, n: 0 }; // il a renoncé : il s'éloigne
  const n = getNpc(s, idx, A), e = s.ext[idx] || (s.ext[idx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }); armUp(s, idx); // fiole sortie, lame enduite (afflict.js)
  const low = n.hp / Math.max(1, n.maxHp), t0 = low >= RESTRAIN.serious ? nearestFoe(s, idx, n) : -1, R = t0 >= 0 ? restraintOf(s, idx, t0) : null; // le plus fort retient ses coups (restraint.js)
  if (R) return R.k === 'leave' ? { target: -1, run: FIGHT.limp, n: 0 } : { target: t0, stance: R.k, n: 0 };
  if (n.bitFlags & FL.BEAST) {
    if (e.boss || e.tamed || (e.lgd && lgdSheet(n, e).war)) return null; // la légende qui fait face ne rompt jamais
    if (tameKind(e) || isPrey(n, e) || (faunaOf(e) && faunaOf(e).flee)) return { target: -1, run: low < 0.6 ? FIGHT.limp : FIGHT.run, n: 0 }; // gibier, bétail, renard : la fuite (le lynx et la goule se battent)
    if (e.grp === undefined || (n.beastVar & 3) === 2) return null; // bête « à l'ancienne », ours : jusqu'au bout
    if (low < REL.hurt) return rout(s, idx, e, FIGHT.limp);
    if ((n.beastVar & 3) === 0 && low < FIGHT.alone) { // loup entamé dont la meute est tombée : il ne reste pas seul
      for (let k = 0; k < cb.n; k++) { const t = cb.slots[k]; if (t !== idx && alive(s, t) && s.ext[t] && s.ext[t].grp === e.grp) return null; }
      return rout(s, idx, e, FIGHT.run);
    }
    return null;
  }
  const side = sideOf(s, idx, n);
  if (side === SIDE.OUTLAW && n.level < 9) { // le chef tient ; les autres lâchent prise amochés, ou dès que le chef tombe
    if (low < REL.quit || (e.lead >= 0 && low < FIGHT.alone && !alive(s, e.lead))) return rout(s, idx, e, FIGHT.limp);
  } else if (side === SIDE.TOWN && low < REL.quit) return { target: -1, run: FIGHT.limp, n: 0 };
  return null;
}

function runStep(s, idx, plan) { // un pas de fuite : la case libre voisine la plus loin de l'ennemi le plus proche ; acculé, on mord
  const me = getNpc(s, idx, A), cb = s.combat;
  if (plan.n++ >= plan.run || Math.abs(me.gridX - cb.cx) > OUT || Math.abs(me.gridY - cb.cy) > OUT) return 'done';
  const f = nearestFoe(s, idx, me); if (f < 0) return 'done';
  const q = getNpc(s, f, B), x0 = me.gridX, y0 = me.gridY, fx = q.gridX, fy = q.gridY, d0 = Math.hypot(x0 - fx, y0 - fy);
  const opts = D8.map(([dx, dy]) => [Math.hypot(x0 + dx - fx, y0 + dy - fy), x0 + dx, y0 + dy]).filter((o) => o[0] > d0).sort((a, b) => b[0] - a[0]);
  for (const [, x, y] of opts) if (execAction(s, idx, { kind: 'move', x, y }).ok) return 'move';
  return !plan.bit && cheb(me, q) <= 1 && execAction(s, idx, comboAct(s, idx, f)).ok ? (plan.bit = 1, 'attack') : 'done'; // acculé : un coup par tour
}

// Contourner l'obstacle : premier pas d'un parcours en largeur borné (rayon 7) qui évite décor ET êtres, jusqu'au contact de la cible t.
// Avant, un mur, un meuble ou un villageois figé entre deux combattants les laissait face à face jusqu'à la fin des temps (pas direct
// ou sur un axe seulement). leash : cases max autour du héros (recrues en défense).
export function approach(s, idx, t, leash = 0) {
  const me = getNpc(s, idx, A), q = getNpc(s, t, B), x0 = me.gridX, y0 = me.gridY, gx = q.gridX, gy = q.gridY, R = 7, W = 2 * R + 1;
  approach.found = false; if (!s.blocked || Math.max(Math.abs(gx - x0), Math.abs(gy - y0)) > R + 1) return false; // found : un passage existe, même si les PA manquent pour le premier pas
  const seen = new Int8Array(W * W), qx = [x0], qy = [y0], p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY, far = leash ? Math.max(leash, cheb(me, p) - 1) : 0; seen[R * W + R] = 9;
  for (let h = 0; h < qx.length; h++) {
    const x = qx[h], y = qy[h], first = seen[(x - x0 + R) * W + y - y0 + R];
    if (h && Math.max(Math.abs(gx - x), Math.abs(gy - y)) <= 1) { approach.found = true;
      return execAction(s, idx, { kind: 'move', x: x0 + D8[first - 1][0], y: y0 + D8[first - 1][1] }).ok;
    }
    for (let k = 0; k < 8; k++) {
      const nx = x + D8[k][0], ny = y + D8[k][1], c = (nx - x0 + R) * W + ny - y0 + R;
      if (Math.abs(nx - x0) > R || Math.abs(ny - y0) > R || seen[c] || s.blocked(nx, ny) || occupied(s, nx, ny, idx)) continue;
      if (D8[k][0] && D8[k][1] && (s.blocked(x, ny) || s.blocked(nx, y))) continue; // pas d'angle coupé le long d'un obstacle (collide.js)
      if (far && Math.max(Math.abs(nx - px), Math.abs(ny - py)) > far) continue; // la laisse borne tout le chemin : un autre détour reste possible
      seen[c] = h ? first : k + 1; qx.push(nx); qy.push(ny);
    }
  }
  return false;
}

const inHand = (s, idx, t) => { const r = previewAction(s, idx, { kind: 'attack', targetIdx: t, part: 0 }).reason; return !r || r === 'ap'; }; // à portée de coup, là où il est
// Une action du plan : 'attack' | 'move' | 'heal' | 'done'.
fightPlan.step = function (s, idx, plan) {
  if (plan.run) return runStep(s, idx, plan);
  if (plan.stance) return stanceStep(s, idx, plan);
  if (plan.tie) { plan.tie = 0; if (execAction(s, idx, { kind: 'tourniquet', targetIdx: idx }).ok) return 'care'; } // son sang d'abord
  if (plan.go) { const p = getNpc(s, s.playerIdx, P); if (cheb(getNpc(s, idx, A), p) > 1 && walkToward(s, idx, p.gridX, p.gridY)) return 'move'; plan.go = 0; if (cheb(getNpc(s, idx, A), p) <= 1) plan.heal = s.playerIdx; } // il court au héros mal en point
  if (plan.heal !== undefined) { const t = plan.heal; plan.heal = undefined; if (execAction(s, idx, { kind: 'heal', targetIdx: t }).ok) { s.events.push({ t: 'ally_heal', idx, of: t, tick: s.tick }); return 'heal'; } }
  if (plan.mate && (plan.flee || !alive(s, plan.target))) return regroup(s, idx, plan);
  if (plan.back && !inHand(s, idx, plan.target)) return regroup(s, idx, plan); // il est revenu près du héros : il y reste (sinon un pas vers l'ennemi, un pas vers toi, jusqu'au dernier PA)
  if (plan.detour && alive(s, plan.target)) { // il contourne un obstacle : il garde son chemin (sinon aller-retour au pied du mur)
    if (execAction(s, idx, comboAct(s, idx, plan.target)).ok) return 'attack';
    if (cheb(getNpc(s, idx, A), getNpc(s, plan.target, B)) > 1 && approach(s, idx, plan.target, plan.leash)) return 'move'; // déjà au contact (plus de PA pour frapper) : il ne bouge pas
  }
  const pv = plan.mate && alive(s, plan.target) ? previewAction(s, idx, { kind: 'attack', targetIdx: plan.target, part: 0 }) : null; // Protéger, Défensif : la garde avant le coup
  if (pv && pv.ok && !armOf(s, idx).ammo && guardFirst(s, idx, s.combat.ap[s.combat.slots.indexOf(idx)], pv.ap, !!plan.leash)) return 'guard';
  const r = squadPlan.step(s, idx, plan);
  if (r !== 'done' || !alive(s, plan.target)) return r;
  const touch = cheb(getNpc(s, idx, A), getNpc(s, plan.target, B)) <= 1;
  if (!touch && !plan.hold && !plan.pas && approach(s, idx, plan.target, plan.leash)) { plan.detour = 1; return 'move'; }
  const g = plan.mate ? regroup(s, idx, plan, touch || !plan.leash) : 'done'; if (g === 'move') plan.back = 1; return g; // plus de quoi frapper, ou hors d'atteinte : il se couvre, au plus près du héros s'il le garde
};
// Fin d'un tour IA : acted = il a frappé ou bougé. Deux tours de suite (quatre s'il est tout près) sans pouvoir ni atteindre ni approcher
// sa cible, ou sans pouvoir fuir (ravin, mur, fourré infranchissable) : il renonce et ne compte plus dans le combat (relations.stillFighting lit cb.out), au lieu d'un face-à-face sans fin.
fightPlan.idle = function (s, idx, acted, target) {
  const cb = s.combat; if (!cb || inParty(s, idx)) return false;
  const st = cb.stall || (cb.stall = {});
  if (acted) { st[idx] = 0; return false; }
  const close = target >= 0 && alive(s, target) && cheb(getNpc(s, idx, A), getNpc(s, target, B)) <= 3; // gêné par la mêlée ? il patiente plus longtemps
  if ((st[idx] = (st[idx] | 0) + 1) < (close ? 4 : 2)) return false;
  (cb.out || (cb.out = new Set())).add(idx); rout(s, idx, s.ext[idx] || (s.ext[idx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }), 0);
  return true;
};

// Un geste de retenue : raisonner (épargner), narguer puis pousser (se moquer), un tour du Cercle (se jouer), fausse charge et coup de patte
// sans griffes (intimider) ; au contact, il lève sa garde, et celui qui épargne recule d'un pas plutôt que de frapper.
function stanceStep(s, idx, plan) {
  const t = plan.target; if (!alive(s, t)) return 'done';
  const k = plan.stance, d = cheb(getNpc(s, idx, A), getNpc(s, t, B)), act = (kind) => execAction(s, idx, kind === 'guard' ? { kind } : { kind, targetIdx: t }).ok;
  if (!plan.said) { plan.said = 1; if (d <= RESTRAIN.voice && act(k === 'spare' ? 'reason' : k === 'mock' ? 'mock' : k === 'toy' ? 'trick' : 'bluff')) return 'attack'; }
  if (k === 'toy' && !plan.m2) { plan.m2 = 1; if (d <= RESTRAIN.voice && act('mock')) return 'attack'; }
  if ((k === 'mock' || k === 'bluff') && !plan.hit) {
    if (d <= 1) { plan.hit = 1; if (act('shove')) return 'attack'; } else if (!plan.ch) { plan.ch = 1; if (approach(s, idx, t)) return 'move'; } // il vient le bousculer
  }
  if (d <= 1 && !plan.g) { plan.g = 1; if (act('guard')) return 'attack'; }
  if (k === 'spare' && d <= 1 && !plan.back) { plan.back = 1; return runStep(s, idx, { run: 1, n: 0, bit: 1 }) === 'move' ? 'move' : 'done'; } // il esquive
  return 'done';
}
