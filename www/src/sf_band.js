// www/src/sf_band.js — Le Souffle, 13 : ceux qui se battent ensemble (pur, 0 DOM/Three ; s.rng seulement). Chacun a déjà choisi son geste
// (sf_mind.js) ; quand plusieurs du même bord serrent la même cible, ils s'accordent :
//   la meute : un devant qui danse et occupe, les autres mordent ensemble juste après, dans le dos ;
//   la bande (brigands) : la tenaille, l'un se couvre et parle avec son fer, l'autre prend son temps et frappe fort ;
//   le rang (garde, soldats) : un bouclier devant, le fer du voisin juste derrière ; la horde (goules, morts) : une ruée, coup sur coup ;
//   les vôtres : un compagnon attend votre coup et porte le sien dans l'ouverture (l'attaque à deux, sf_pair) s'il vous connaît assez.
//   bandPlan(s)   sur l'ouverture d'un souffle ; br.band[cible] = { k, L } ; bandPlan.say(s, t) -> ce que l'œil en comprend, ou ''
//   pairUp(s)     au départ, quand la réponse du héros est connue ; fallen(s) en fin de souffle : un chef tombé, les siens vacillent ('sf_lead')
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { armOf } from './combat_body.js';
import { arcOf } from './combat_react.js';
import { guardOf } from './combat_guard.js';
import { inParty, sideOf, SIDE } from './relations.js';
import { opinionOf } from './npc_bonds.js';
import { ATT } from './sf_moves.js';
import { addElan, elanOf } from './sf_mods.js';
import { styleOf } from './sf_mind.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, W = new Map();
export const BAND = Object.freeze({ reach: 2, after: 1.6, step: 0.7, bait: 0.7, trust: 10, wait: 0.24, moral: 45, elan: 3 }); // cases ; temps de retard des seconds, puis entre eux ; chance que le premier occupe ; opinion d'un compagnon qui s'accorde ; s après votre coup ; ce que coûte un chef
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const alive = (s, i) => i >= 0 && !!(getNpc(s, i, B).bitFlags & FL.ALIVE);
const KIND = { wolf: 'pack', ghoul: 'horde' };

function kindOf(s, i) {
  const n = getNpc(s, i, A); if (n.bitFlags & FL.BEAST) return KIND[styleOf(s, i)] || ''; if (inParty(s, i)) return '';
  const sd = sideOf(s, i, n); return sd === SIDE.OUTLAW ? 'gang' : sd === SIDE.TOWN && n.level >= 5 ? 'rank' : '';
}
export function bandPlan(s) {
  const cb = s.combat, br = cb && cb.br; if (!br) return null; W.clear(); br.band = {};
  for (const id in br.A) {
    const i = +id, a = br.A[i]; if (i === s.playerIdx || (a.via && a.k !== 'talk') || !(a.t >= 0) || a.act) continue; const t = getNpc(s, a.t, B); if (cheb(getNpc(s, i, A), t) > BAND.reach || armOf(s, i).ammo) continue;
    const k = kindOf(s, i); if (!k) continue; const key = a.t * 8 + ['pack', 'gang', 'rank', 'horde'].indexOf(k), G = W.get(key) || { t: a.t, k, L: [] }; G.L.push(i); W.set(key, G);
  }
  for (const G of W.values()) {
    if (G.L.length < 2 || (br.band[G.t] && br.band[G.t].L.length >= G.L.length)) continue; const d = Object.assign({}, getNpc(s, G.t, B)), arc = {};
    for (const i of G.L) arc[i] = arcOf(s, getNpc(s, i, A), d, G.t); if (G.k === 'rank') for (const i of G.L) if (guardOf(s, i).shield) arc[i] -= 3; // le bouclier passe devant
    G.L.sort((a, b) => arc[a] - arc[b] || a - b); G.arc = arc; br.band[G.t] = G; tune(s, br, G);
  }
  return br.band;
}
const set = (br, i, k, add) => { const a = br.A[i]; a.k = k; delete a.as; if (k === 'feint') a.as = 'strike'; a.add = add; };
function tune(s, br, G) {
  const [first, ...rest] = G.L, f = br.A[first], hot = elanOf(s, first) >= 4;
  if (G.k === 'horde') { G.L.forEach((i, j) => { if (!br.A[i].via) set(br, i, j % 3 === 2 ? 'heavy' : 'strike', j * BAND.step); }); return; }
  if (f.k !== 'talk' && !f.via && !hot && s.rng() < BAND.bait) set(br, first, G.k === 'pack' ? (s.rng() < 0.6 ? 'feint' : 'dodge') : G.k === 'rank' ? 'guard' : s.rng() < 0.5 ? 'guard' : 'feint', 0); // il occupe
  let j = 0; for (const i of rest) { const a = br.A[i]; if (a.via) continue; set(br, i, G.k === 'gang' && G.arc[i] === 2 ? 'heavy' : ATT[a.k] && a.k !== 'feint' ? a.k : 'strike', BAND.after + j++ * BAND.step); } // les autres dans l'ouverture, l'un après l'autre
}
const SAY = { pack: 'La meute vous tourne autour : un devant, les crocs derrière.', gang: 'Ils vous prennent en tenaille : l\'un occupe, l\'autre frappe.', rank: 'Ils tiennent le rang : le bouclier devant, le fer derrière.', horde: 'Ils se jettent tous ensemble.' };
bandPlan.say = (s, t = s.playerIdx) => { const br = s.combat && s.combat.br, G = br && br.band && br.band[t]; if (!G) return ''; let lv = 0; for (const i of G.L) if (br.rd[i]) lv = Math.max(lv, br.rd[i].lvl); return lv >= 2 || G.L.length > 2 ? SAY[G.k] : ''; }; // un novice ne voit que des gens autour de lui

// Un compagnon qui vous connaît porte son coup juste après le vôtre, sur la même cible.
export function pairUp(s) {
  const br = s.combat && s.combat.br, me = s.playerIdx, h = br && br.A[me]; if (!h || !ATT[h.k] || !(h.t >= 0)) return 0; let n = 0;
  for (const id in br.A) {
    const i = +id, a = br.A[i]; if (i === me || !inParty(s, i) || a.t !== h.t || !ATT[a.k] || a.act || opinionOf(s, i) < BAND.trust && !(s.ext[i] && s.ext[i].tamed) || cheb(getNpc(s, i, A), getNpc(s, h.t, B)) > BAND.reach) continue;
    a.syn = me; n++;
  }
  return n;
}
// Quand part le second d'une attaque à deux : après le coup du premier (sf_core.beatOf). Rend l'instant voulu, ou 0.
pairUp.at = (s, i, a) => { const br = s.combat.br, h = br.A[a.syn]; if (!h) return 0; if (h.st === 'blow') return h.at + BAND.wait; if (br.last && br.last.i === a.syn) return br.last.at + BAND.wait; return 0; };

// Un chef tombe : les siens le voient. Ils perdent l'élan et le cœur ; les plus tièdes rompront (combat_ai.routed, fight_ai).
export function fallen(s) {
  const cb = s.combat; if (!cb) return 0; const D = cb.ld || (cb.ld = {}); let n = 0;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k], e = s.ext[i] || {}, L = e.lead >= 0 && e.lead !== i ? e.lead : -1; if (L < 0 || !alive(s, i) || inParty(s, i)) continue; const in0 = D[L]; if (alive(s, L)) { D[L] = 1; continue; } if (in0 !== 1) continue; // il était debout parmi eux
    n++; addElan(s, i, -BAND.elan, 'chef'); const b = getNpc(s, i, A); setNpc(s, i, { moral: Math.max(0, (b.moral | 0) - BAND.moral) });
  }
  if (n) for (const L in D) if (D[L] === 1 && !alive(s, +L)) { D[L] = 2; s.events.push({ t: 'sf_lead', d: +L, n, tick: s.tick }); }
  return n;
}
