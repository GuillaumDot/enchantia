// www/src/zone_ledger.js — Le registre de la boucle des zones (pur, 0 DOM/Three/aléa) : ce que zone_loop.js et ses voisins gardent d'un jour à
// l'autre, et les pertes de chaque bourg, lues dans les vrais méfaits (attelage dépouillé, grenier rançonné, bourse volée, maison vidée).
//   s.w.zl = { f: [par foyer (rang de Z.f) : { n têtes au plus fort, from bourg pillé en dernier ou -1, l { bien: unités }, it { objet: n }, p tas posé [x, y, total], h heure
//       où il ne se pose pas, lo déjà compté pillé, k dernière heure où le héros ou les siens y ont tué, ou apaisé un mort }],
//     h { lieu: { bien: unités } } réserves des Farms éloignées et gerbes des champs (farm_haul.js) ; w { lieu: heure } ouvriers apeurés jusque-là ;
//     o { lieu: [groupe, foyer, heure] } Farms occupées, v { groupe: [lieu, heure du retour] } descentes sous les yeux du héros (zone_threat.js) ; t { bourg: [pertes, groupe] } ; b primes affichées (zone_bounty.js) ;
//     m troupes en marche (zone_raid.js) ; c porteurs en route { i, p lieu, k bien, q, t bourg, w trajet, b 1 au retour } ;
//     e { attelage: [garde, heure, bourg] } escortes ; g voleurs qui n'ont pas encore déposé leur sac }
// Lieu : 'f<bourg>.<rang>' un champ, 's<rang>' un lieu-dit, 'm<clé>' une mine (farm_haul.farmPlaces).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { worldOf } from './climate.js';
import { BEAST_TRAITS } from './data_gear.js';
import { faunaTraits } from './fauna.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { FI } from './zone_state.js';

const FL = MATH_CAPS.FLAGS, N = {}, KEY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t.id]));
export const LEDGER = Object.freeze({ fade: 0.9, food: 2, house: 25, worker: 30, tomb: 14 }); // ce qui reste d'une perte le lendemain ; cuivres d'une ration, d'une maison vidée, d'un ouvrier tombé ; cases autour d'un foyer où l'on apaise ses morts
export const r1 = (v) => Math.round(v * 10) / 10;

export function loopOf(s) { const W = worldOf(s); return W.zl || (W.zl = { f: [], h: {}, w: {}, o: {}, t: {}, b: [], m: [], c: [], e: {}, g: [] }); }
export const loopAt = (s) => (s.w && s.w.zl) || null;
// Le foyer (rang dans Z.f) du groupe gid, ou -1.
export function homeOf(s, gid) { const Z = s.w && s.w.zn; return Z && gid >= 0 ? Z.f.findIndex((f) => f[FI.GRP] === gid) : -1; }

// Le bourg town perd v cuivres de biens par la faute du groupe gid (-1 : on ne sait pas).
export function lose(s, town, v, gid = -1) {
  if (!SETTLEMENTS[town] || !(v > 0)) return 0;
  const T = loopOf(s).t, r = T[town] || (T[town] = [0, -1]); r[0] = r1(r[0] + v); if (gid >= 0) r[1] = gid;
  return r[0];
}
export const lossOf = (s, town) => { const Q = loopAt(s), r = Q && Q.t[town]; return r ? r[0] : 0; };
lose.day = (s) => { const T = loopOf(s).t; for (const id in T) { T[id][0] = r1(T[id][0] * LEDGER.fade); if (T[id][0] < 1) delete T[id]; } };

// Écoute du cœur (s.taps) : les méfaits réels du jour, et d'où vient le butin de chaque repaire.
export function lossTap(s, evs) {
  const Q = loopAt(s); if (!Q) return;
  for (const e of evs) {
    if (e.t === 'death' || e.t === 'ghost_rest') heroAt(s, Q, e); // seul le héros apaise un mort (ghosts.appease)
    else if (e.t === 'cause' && (e.k === 'rob' || e.k === 'racket' || e.k === 'theft')) {
      const v = (e.food || 0) * LEDGER.food + (e.coins || 0), gang = e.k === 'theft'; let at = e.town;
      if (e.k === 'rob') { const R = ROADS[e.road]; if (R) { for (const k of [R.a, R.b]) lose(s, KEY[k], v / 2, e.g); at = KEY[R.a]; } else { at = nearTown(e.x, e.y); lose(s, at, v, e.g); } } // l'attelage manque aux deux bouts de sa route ; un passant détroussé, au bourg voisin
      else lose(s, at, v, gang ? -1 : e.g); // la pègre est du bourg même : ni repaire à prendre, ni prime
      const i = homeOf(s, e.g); if (i >= 0 && Q.f[i]) Q.f[i].from = at ?? -1;
    } else if (e.t === 'ward' && e.k === 'burgled' && e.idx >= 0) { const g = (s.ext[e.idx] || {}).grp; lose(s, e.p, LEDGER.house, g ?? -1); if (g !== undefined) { Q.g.push(e.idx); const i = homeOf(s, g); if (i >= 0 && Q.f[i]) Q.f[i].from = e.p; } }
  }
}

// Le héros, ou l'un des siens, a frappé un foyer : s'il en tombe, c'est à lui qu'on le doit (foyer.js : événement « by », lu par zone_mood.js).
function heroAt(s, Q, e) {
  const p = s.playerIdx, F = s.w.zn ? s.w.zn.f : []; let i = -1; if (p < 0) return;
  if (e.t === 'ghost_rest') i = F.findIndex((f) => Math.hypot(f[FI.X] - e.x, f[FI.Y] - e.y) <= LEDGER.tomb);
  else if (e.by === p || (e.by >= 0 && s.ext[e.by] && s.ext[e.by].follow)) i = homeOf(s, (s.ext[e.idx] || {}).grp ?? -1);
  if (i >= 0 && Q.f[i]) Q.f[i].k = s.day * 24 + Math.floor(s.minute / 60);
}
// Vrai si le foyer i vient de tomber par la main du héros (dans le jour) ; la marque est lue une fois.
export function heroTook(s, i, h) { const X = loopOf(s).f[i], k = X ? X.k : undefined; if (k === undefined) return false; delete X.k; return h - k <= 24; }

export function nearTown(x, y) { let b = -1, bd = 1e9; for (const T of SETTLEMENTS) if (T.r > 0) { const d = Math.hypot(T.x - x, T.y - y); if (d < bd) { bd = d; b = T.id; } } return b; }
export const living = (s, i) => i >= 0 && i < s.npcCount && !!(s.dv.getUint8(i * 64 + 32) & FL.ALIVE);
// Le héros et les siens (conjoint, promis, enfants, ceux qui le suivent) : le monde ne les prend pas à la barre, au chantier ou dans une troupe sans lui.
export function heroKin(s, i) { const p = s.playerIdx, h = p >= 0 ? s.ext[p] : null, e = s.ext[i]; return i === p || !!(e && e.follow) || !!(h && (h.spouse === i || h.fiance === i || (h.children || []).includes(i))); }
// Le héros reprend la vie de i (dynasty.js) : plus aucune tâche du monde ne le mène. Batelier, il est débarqué chez lui ; les autres registres le perdent.
export function release(s, i) {
  const e = s.ext[i], Q = loopAt(s); if (!e) return; if (e.bh) { setNpc(s, i, { gridX: e.bh[0], gridY: e.bh[1] }); e.home = e.bh; } if (e.walk) delete e.goal;
  for (const k of ['bh', 'afloat', 'cart', 'walk', 'bw', 'ugp', 'ugq', 'mh', 'bp', 'm0', 'dn']) delete e[k]; if (!Q) return;
  for (const m of Q.m) m.id = m.id.filter((j) => j !== i); Q.c = Q.c.filter((c) => c.i !== i); Q.g = Q.g.filter((j) => j !== i); for (const k in Q.e) if (Q.e[k][0] === i) delete Q.e[k];
}
// La force d'un être au combat, hors de la vue : son rang, ses points de vie, son arme ou ses crocs et son cuir, ses blessures ; celle d'une troupe, leur somme.
const WILD = Object.values(BEAST_TRAITS), teeth = (e, n) => { const T = faunaTraits(e) || WILD[n.beastVar % 5], k = Math.min(2, n.stage | 0); return T.dmg[k] + T.dt[k] * 4; }; // sans quoi un ours pesait le tiers d'un paysan
export function mightOf(s, i) { const n = getNpc(s, i, N), st = n.bitFlags & FL.BEAST ? (n.stage | 0) >= 1 : (n.ageLife & 7) >= 3; return !st ? 2 : (n.level | 0) * 8 + n.hp / 4 + (n.bitFlags & FL.BEAST ? teeth(s.ext[i], n) : s.ext[i] && s.ext[i].gear && s.ext[i].gear.weapon && s.ext[i].gear.weapon !== 'fists' ? 12 : 0) - (n.injuryFlags ? 12 : 0); }
export const forceOf = (s, ids) => ids.reduce((a, i) => a + (living(s, i) ? Math.max(4, mightOf(s, i)) : 0), 0);
