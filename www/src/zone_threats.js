// www/src/zone_threats.js — Ce qui rôde dans chaque zone (pur, 0 DOM/Three ; aléa = graine) : le tableau de zone_canon (ZONES[].threats)
// tenu par les mécanismes du monde, sans rien faire naître à l'écran. Une menace = une raison, un gîte, un but :
//   Z1 la pègre (outlaws) · Z2 loups, brigands (wild_life) · Z3 ours (wild_life), clans et nomades (zone_folk) · Z4 golems et vampires (fauna,
//   zone_night), esprits (ruin_past, ghost_mind), cénacles du Cercle (zone_folk) · Z5 alphas (ici), dragon (herd, food_chain), maîtres
//   cachés (zone_master). threatsOf(s, z) les compte pour les tests et les outils.
// Alpha (ext.alf) : le meneur d'une meute ou l'ours qui tient la Z5. Il naît de la zone : là où rien ne chasse les bêtes, elles vieillissent.
// Plus fort (stade 2, PV et rang), plus rusé : sa meute ne craint plus le feu (beast_mood.ledByAlpha). Il tombe : la meute redevient une
// meute, et il faut ALPHA.rise jours pour qu'un des siens prenne sa taille.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { BEAST_TRAITS } from './data_gear.js';
import { registry, groupsOf, recOf } from './causes.js';
import { gameNear } from './habitat.js';
import { livable, wetFor } from './wild_water.js';
import { bring } from './cause_acts.js';
import { settle } from './fauna_seed.js';
import { zoneAt } from './biome.js';
import { variantOf } from './zone_canon.js';
import { wildSpots } from './zone_lairs.js';
import { ruinList } from './ruin_past.js';
import { SETTLEMENTS } from './settlement.js';
import { seedFolk, stepFolkHour, stepFolkDay } from './zone_folk.js';
import { stepBlood } from './zone_night.js';
import { stepVeils } from './zone_master.js';

const FL = MATH_CAPS.FLAGS, N = {};
// march : ours des Marches (Z3) au moins ; first : têtes de la meute des Terres Basses (Z2) quand le peuplement n'y en a mis aucune ; packs, size : meutes de la Z5, têtes ; herds : hardes qui les nourrissent ; reach : du gîte au gibier ; hp, lvl : ce que l'alpha a de plus ;
// rise : jours avant qu'une meute sans alpha en ait un nouveau.
export const ALPHA = Object.freeze({ march: 2, first: 3, packs: 2, size: 4, bears: 1, herds: 4, reach: 55, hp: 1.25, lvl: 14, rise: 12 });
const GAME = [['tarpan', 'chamois'], ['chamois', 'elk'], ['tarpan', 'aurochs']]; // ce qui paît encore en Z5 : caldeira, glacier, terres foudroyées
const free = (c, taken, d) => !taken.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < d);

export function crownAlpha(s, i) { // la bête i prend la tête et la taille d'un alpha
  const n = getNpc(s, i, N), T = BEAST_TRAITS[(n.beastVar & 3) === 2 ? 'bear' : 'wolf'], hp = Math.round(T.hp[2] * ALPHA.hp);
  setNpc(s, i, { stage: 2, hp, maxHp: hp, level: Math.max(n.level, ALPHA.lvl + ((n.beastVar & 3) === 2 ? 2 : 0)) }); s.ext[i].alf = 1; return i;
}
function pack(s, c, v, n, alpha = true) { // une meute (v 0) ou un ours (v 2) ; en Z5, menés par leur alpha
  const C = registry(s), id = C.n, ids = [], T = BEAST_TRAITS[v === 2 ? 'bear' : 'wolf'], den = [c.x, c.y];
  for (let m = 0; m < n; m++) {
    const i = bring(s, c.x, c.y, { faction: 3, bitFlags: FL.BEAST, beastVar: v, stage: 1, hp: T.hp[1], maxHp: T.hp[1], level: 9, hunger: 70 }, { den, home: den, grp: id, lead: ids.length ? ids[0] : -1 });
    if (i >= 0) ids.push(i);
  }
  if (!ids.length) return 0;
  C.n++; C.g[id] = { k: v === 2 ? 'bear' : 'pack', st: v === 2 ? 'forage' : 'hunt', d: s.day, p: den }; if (alpha) crownAlpha(s, ids[0]); return ids.length;
}

// Monde neuf (cause_tick.installCauses, après la faune) : les gens des zones lointaines, puis la chaîne de la Z5 : l'herbe, les hardes, les
// meutes. Retourne le nombre d'êtres placés.
export function seedThreats(s, I) {
  const taken = [...groupsOf(s, true).G.values()].map((g) => [g.x, g.y]); let k = seedFolk(s, taken);
  const lie = (z, sp, calm, far) => wildSpots(s, z, sp, (x, y) => (wetFor(s, sp, x, y) ? livable(s, sp, x, y) : -1), calm, far);
  const hunting = (z, far) => { const J = groupsOf(s, true); return lie(z, 'wolf', 14, far).map((c) => ({ ...c, g: gameNear(J, c.x, c.y, ALPHA.reach, -1).n })).sort((a, b) => b.g - a.g || b.v - a.v); }; // là où il y a du gibier d'abord
  let bears = [...groupsOf(s, true).G.values()].filter((g) => g.sp === 'bear' && +zoneAt(s.seed, g.x, g.y) === 3).length; // le premier peuplement ne va qu'à 180 cases du départ : les Marches ont leurs ours, même plus loin
  for (const c of lie(3, 'bear', 14, 70)) { if (bears >= ALPHA.march) break; if (free(c, taken, 24)) { taken.push([c.x, c.y]); k += pack(s, c, 2, 1, false); bears++; } }
  if (![...groupsOf(s, true).G.values()].some((g) => g.sp === 'wolf' && +zoneAt(s.seed, g.x, g.y) === 2)) for (const c of hunting(2, 70)) if (free(c, taken, 24)) { taken.push([c.x, c.y]); k += pack(s, c, 0, ALPHA.first, false); break; } // … et les Terres Basses leurs premiers loups
  const sp = GAME[variantOf(s.seed, 5)], P = lie(5, sp[0], 10, 90); let h = 0;
  for (const c of P) { if (h >= ALPHA.herds) break; if (!free(c, taken, 24)) continue; const g = settle(s, sp[h % 2], c, 5, 1); if (g) { taken.push([c.x, c.y]); k += g.ids.length; h++; } }
  const D = hunting(5, 90), own = [];
  for (let m = 0; m < ALPHA.packs + ALPHA.bears; m++) { const c = D.find((o) => o.g > 0 && free(o, taken, 14) && free(o, own, m < ALPHA.packs ? 46 : 30)) || D.find((o) => free(o, taken, 14) && free(o, own, 46)); if (!c) break; own.push([c.x, c.y]); taken.push([c.x, c.y]); k += m < ALPHA.packs ? pack(s, c, 0, ALPHA.size) : pack(s, c, 2, 1); }
  s.czi = null; return k;
}

export function stepThreatsHour(s, I, R, hour) { return stepBlood(s, I, R, hour) + stepFolkHour(s, I, R, hour); }

export function stepThreatsDay(s, I, R) {
  let k = stepFolkDay(s, I, R) + stepVeils(s);
  for (const g of I.G.values()) { // la Z5 fait ses alphas : une meute qui n'en a plus en gagne un avec le temps
    const r = R[g.id]; if (!r || (r.k !== 'pack' && r.k !== 'bear') || !g.n || g.near || g.lgd || g.x < -1024 || +zoneAt(s.seed, g.x, g.y) !== 5) { if (r && r.al) delete r.al; continue; }
    if (g.ids.some((i) => s.ext[i].alf)) { delete r.al; continue; }
    r.al = (r.al | 0) + 1; if (r.al > ALPHA.rise && (getNpc(s, g.lead, N).stage | 0) >= 1) { crownAlpha(s, g.lead); delete r.al; k++; }
  }
  return k;
}

// Ce qui rôde dans la zone z, aujourd'hui : { menace: nombre de groupes (esprits : de ruines hantées) }, avec les clés de zone_canon.
export function threatsOf(s, z) {
  const out = {}, add = (k) => { out[k] = (out[k] | 0) + 1; }, in5 = (x, y) => x > -1024 && !zoneAt.pvp(s.seed, x, y) && +zoneAt(s.seed, x, y) === z;
  for (const g of groupsOf(s, true).G.values()) {
    const r = recOf(s, g.id); if (r && g.n && r.k === 'gang') { if (SETTLEMENTS[r.t[1]].zone === z) add('gang'); continue; } // la pègre est de sa ville, où que soient ses hommes ce soir
    if (!r || !g.n || !in5(g.x, g.y)) continue;
    if (r.k === 'band' || r.k === 'hold') { add('bandit'); if (z === 3) add('clan'); } else if (r.k === 'nomad') { add('nomad'); if (z === 3) add('clan'); }
    else if (r.k === 'pack') add('wolf'); else if (r.k === 'bear') add('bear'); else if (r.k === 'circle') add('circle'); else if (r.k === 'apex' && g.sp === 'wyrm') add('dragon'); else if (g.sp === 'golem' || g.sp === 'vampire') add(g.sp);
    if (g.ids.some((i) => s.ext[i].alf)) add('alpha');
  }
  for (const p of ruinList(s.seed)) if (p.ghosts.some((q) => q.mood >= 2) && in5(p.x, p.y)) add('spirit');
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.hm && getNpc(s, i, N).bitFlags & FL.ALIVE && in5(N.gridX, N.gridY)) add('master'); }
  return out;
}
