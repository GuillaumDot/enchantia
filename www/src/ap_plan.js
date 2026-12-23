// www/src/ap_plan.js — Les points d'action, dits avant d'agir (pur, 0 DOM) : ce qu'un geste coûtera en tout, marche comprise, et ce qu'on
// pourra encore faire après. « Aller frapper » compte les pas ET le coup ; si les PA n'y suffisent pas, le bouton dit « S'approcher », jamais
// « Frapper ». Le trajet est celui que le héros suivra (combat_flow : F.queue.path), le moins cher en PA (montée, neige, eau,
// boiterie, sac trop lourd), sans passer sur personne. Lu par ui_tactics (gestes, cases au sol), ui_ap (les dix points) et combat_flow (aperçu d'un trajet).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { previewAction, getMasteryModifiers } from './combat.js';
import { moveCost, reach } from './combat_env.js';
import { armOf } from './combat_body.js';
import { heftMods } from './arm_heft.js';
import { pathTo } from './collide.js';

const C = MATH_CAPS, P = {}, T = {}, V = {}, FAR = 16;

// Coût d'un coup, même de trop loin (previewAction ne le dit qu'au contact) : arme, maîtrise, poids en main.
export function strikeCost(s, me, tg) {
  const p = getNpc(s, me, P), w = armOf(s, me, p); if (tg < 0) return Math.max(C.AP_FLOOR_ACTION, w.ap);
  const pv = previewAction(s, me, { kind: 'attack', targetIdx: tg, part: 0 }); if (pv.ap) return pv.ap;
  const e = s.ext[me], m = getMasteryModifiers(s, me, e && e.gear ? e.gear.weapon : 'fists'), r = { min: 1, max: 1, hit: 50 }; heftMods(s, me, tg, w, r, 0);
  return Math.max(C.AP_FLOOR_ACTION, w.ap - m.apRed + (r.apHeft | 0));
}

const way = (s, me, x0, y0, x, y) => pathTo.clear(s, x0, y0, x, y, FAR, me, (a, b, c, d) => moveCost(s, a, b, c, d, me)); // le moins cher en PA, sans passer sur personne : les mêmes coûts que les cases au sol (combat_ai.reachable)
// Le long d'un trajet, tant que les PA paient : { path: cases franchies, n, walk: PA dépensés, all: PA du trajet entier, done: arrivé }.
// stop(x, y) : s'arrêter dès que cette case suffit (on peut frapper de là).
function along(s, me, path, ap, stop = null) {
  const p = getNpc(s, me, P), r = { path: [], n: 0, walk: 0, all: 0, done: !path.length }; let x0 = p.gridX, y0 = p.gridY, open = true;
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i]; r.all += moveCost(s, x0, y0, x, y, me); x0 = x; y0 = y;
    if (open && r.all <= ap) { r.path.push(path[i]); r.n++; r.walk = r.all; } else open = false;
    if (stop ? stop(x, y) : i === path.length - 1) { r.done = open; break; }
  }
  return r;
}

// Ce que fera vraiment le gros bouton contre tg avec ap points :
//   k 'strike' (à portée) | 'join' (y aller puis frapper) | 'near' (s'approcher seulement) | 'none' (rien à faire : pas de cible, pas de chemin)
//   ap = coût total du geste, strike = coût du coup seul, n = cases à marcher, left = PA restants après.
export function planStrike(s, me, tg, ap) {
  const strike = strikeCost(s, me, tg), out = { k: 'none', ap: strike, strike, walk: 0, n: 0, path: [], left: ap }; if (tg < 0) return out;
  const why = previewAction(s, me, { kind: 'attack', targetIdx: tg, part: 0 }).reason;
  if (!why || why === 'ap') { out.k = 'strike'; out.left = ap - strike; return out; }
  if (why !== 'range' && why !== 'sight') return out;
  const p = getNpc(s, me, P), t = getNpc(s, tg, T), w = armOf(s, me, p), px = p.gridX, py = p.gridY; Object.assign(V, p);
  const r = along(s, me, way(s, me, px, py, t.gridX, t.gridY), ap, (x, y) => { V.gridX = x; V.gridY = y; return !reach(s, V, t, w); });
  out.n = r.n; out.walk = r.walk; out.path = r.path; if (!r.n) return out;
  out.k = r.done && r.walk + strike <= ap ? 'join' : 'near'; out.ap = out.k === 'join' ? r.walk + strike : r.walk; out.left = ap - out.ap;
  return out;
}

// Un trajet jusqu'à une case, ou jusqu'à near cases d'elle : { path, n, ap: PA dépensés, all: ce qu'il faudrait pour tout le trajet, done, left }.
export function planMove(s, me, x, y, ap, near = 0) {
  const p = getNpc(s, me, P), w = way(s, me, p.gridX, p.gridY, x, y), r = along(s, me, w, ap, near ? (a, b) => Math.max(Math.abs(a - x), Math.abs(b - y)) <= near : null);
  return { x, y, path: r.path, n: r.n, ap: r.walk, all: r.all, done: r.done && w.length > 0, left: ap - r.walk };
}

const many = (n, one, more = one + 's') => `${n}\u202f${n > 1 ? more : one}`;
// « 3 coups ou 10 pas » : ce que valent les points qui restent, en gestes plutôt qu'en chiffres. bare : « 1 coup », pour finir une phrase.
export function worth(ap, strike, bare = false) {
  const k = strike > 0 ? Math.floor(ap / strike) : 0; if (ap <= 0) return bare ? 'plus rien' : 'Plus de points';
  if (bare) return k ? many(k, 'coup') : many(ap, 'pas', 'pas');
  return (k ? many(k, 'coup') + ' ou ' : 'Plus de coup\u00a0: ') + many(ap, 'pas', 'pas');
}
// Après un geste : « Il restera 4 PA (1 coup) ». Dernier geste : ce qui se garde pour le tour suivant (combat.endTurn).
worth.after = (left, strike) => (left > 0 ? `Il restera ${left}\u202fPA (${worth(left, strike, true)})` : 'C\'est tout votre tour');
worth.kept = (s, me, ap) => Math.max(0, Math.min(ap, getMasteryModifiers(s, me, 'fists').bank));
