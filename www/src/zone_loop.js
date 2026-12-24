// www/src/zone_loop.js — La boucle vivante d'une zone : ses foyers (repaires, tanières, ruines hantées) et le cercle Farm → Troc → Loot → Mobs.
// Pur ; appelé par zone_tick.js, jamais ailleurs. Écrit Z.f, la réserve, la pression et les pertes de Z.n (forme : zone_state.js), et son
// registre s.w.zl (zone_ledger.js). Chaque règle a son module : foyer.js (cycle), foyer_loot.js (trésor), zone_threat.js (attaques, occupation),
// farm_haul.js (transport des récoltes, feu aux champs), zone_bounty.js (primes), zone_raid.js (troupes, escortes), zone_walk.js (trajets).
//   stepZoneLoop(s, G, Z, beat, t)   G : zoneGraph.of(s) ; Z : s.w.zn ; beat : BEAT (MIN chaque minute, HOUR, DAY) ; t : { h, d, hour, live }, l'heure
//                                    qu'on joue (live 0 : une heure sautée qu'on rattrape, le héros dormait : tout avance de même, rien ne se montre)
//   stepZoneLoop.install(s, G, Z)    un monde neuf reçoit ses foyers et ceux qui les tiennent ; un monde repris les garde. Sans effet la deuxième fois
//   stepZoneLoop.check(s, G, Z)      '' ou le premier défaut (sim_check.worldCheck)
import { townOf } from './economy.js';
import { transientOf } from './climate.js';
import { groupsOf } from './causes.js';
import { stepOutlawsDay } from './outlaws.js';
import { stepWildFate } from './wild_fate.js';
import { registerNeedSource } from './world_quests.js';
import { chooseGoal } from './mind_goals.js';
import { inRaid } from './expedition.js';
import { SUB } from './zone_canon.js';
import { mineState, MN } from './mine.js';
import { MINES } from './settle_coron.js';
import { zoneGraph } from './zone_graph.js';
import { ZI, NI, BEAT, FI } from './zone_state.js';
import { loopOf, loopAt, lossTap, lossOf, lose } from './zone_ledger.js';
import { gather, keepShare, leaveCamp, tendHoard } from './foyer_loot.js';
import { peopleFoyers, stepFoyers, holderOf } from './foyer.js';
import { stepThreat } from './zone_threat.js';
import { stepBounties, bountyNeeds } from './zone_bounty.js';
import { stepRaids } from './zone_raid.js';
import { walkGoal, walkLine } from './zone_walk.js';
import { mindLine } from './mind.js';
import { stepHaul, farmPlaces } from './farm_haul.js';

const FMAX = 40; // foyers au plus dans la sauvegarde

export function stepZoneLoop(s, G, Z, beat, t) {
  const W = transientOf(s); W.zh = t.h; // l'heure qu'on joue (farm_haul.workRate)
  if (beat === BEAT.DAY) {
    for (const r of Z.z) r[ZI.DAYS]++;
    const I = groupsOf(s, true), L = gather.bodies(s); W.zg = t.h; lose.day(s);
    Z.f.forEach((F, i) => { tendHoard.back(s, i, t.h); const { g, r } = holderOf(s, i, I); if (r) gather(s, i, g, r, t.d, L); });
    stepHaul.day(s, t); stepThreat.day(s, Z, t, I); stepBounties(s, Z, t, I); stepRaids.day(s, Z, t, I);
  } else if (beat === BEAT.HOUR) {
    const I = groupsOf(s, W.zg !== t.h); stepFoyers(s, Z, t, I); // à minuit, le jour vient de les compter
    stepThreat(s, Z, t, I); stepRaids(s, Z, t); stepHaul(s, t); mindLine.chain(walkLine); // à l'heure, pas à l'installation : life_tick.js, posé après, repart de sa propre phrase
    if (t.live) stocks(s, G, Z);
  } else { stepFoyers.minute(s, Z, t); stepHaul.fire(s); }
}

// La réserve du Troc est celle, réelle, des bourgs de la zone (s.w.eco) ; celle du Loot, les trésors de ses foyers : rien d'inventé.
function stocks(s, G, Z) {
  for (const q of G.zones) {
    let v = 0, l = 0, h = 0; for (const id of q.towns) { const T = townOf(s, id); if (T) for (const g of T.g) v += g; l += lossOf(s, id); }
    for (const F of Z.f) if (F[FI.Z] === q.z) h += F[FI.PURSE] + F[FI.FOOD] + F[FI.GOODS];
    const T = Z.n[zoneGraph.node(q.z, SUB.TROC)], L = Z.n[zoneGraph.node(q.z, SUB.LOOT)]; T[NI.STOCK] = Math.round(v); L[NI.STOCK] = Math.round(h); if (T[NI.LOSS] !== Math.round(l)) T[NI.LOSS] = Math.round(l);
  }
  const F = [0, 0, 0, 0, 0], H = loopOf(s).h, seen = {}; // la Farm : ce qui attend sur place (réserves, gerbes, tas des mines) ; les Mobs : ceux qui tiennent les foyers
  for (const p of farmPlaces()) { const k = p.kind === 'field' ? 'f' + p.town : p.key; if (seen[k]) continue; seen[k] = 1; if (p.mine) F[p.z - 1] += mineState(s, MINES.find((m) => m.key === p.mine))[MN.heap]; else for (const g in H[k] || {}) F[p.z - 1] += H[k][g]; }
  const I = groupsOf(s), M = [0, 0, 0, 0, 0]; Z.f.forEach((f, i) => { M[f[FI.Z] - 1] += holderOf(s, i, I).n; });
  for (let z = 1; z <= 5; z++) { Z.n[zoneGraph.node(z, SUB.FARM)][NI.STOCK] = Math.round(F[z - 1]); Z.n[zoneGraph.node(z, SUB.MOBS)][NI.STOCK] = M[z - 1]; }
}

const onRaid = (s, i) => { const Q = loopAt(s); return !!Q && Q.m.some((m) => m.ph === 1 && m.id.includes(i)); }; // en troupe, on ose et on se bat
stepZoneLoop.install = (s, G, Z) => {
  if (!(s.taps || (s.taps = [])).includes(lossTap)) s.taps.push(lossTap);
  if (!chooseGoal.more.includes(walkGoal)) chooseGoal.more.push(walkGoal);
  registerNeedSource(bountyNeeds); stepOutlawsDay.keep = keepShare; stepWildFate.gone = leaveCamp; inRaid.more = onRaid;
  loopOf(s); const fresh = !Z.f.length; peopleFoyers(s, G, Z); stepHaul.install(s); if (fresh) stocks(s, G, Z); // une partie reprise garde ses comptes : l'heure suivante les refait
};

stepZoneLoop.check = (s, G, Z) => {
  if (Z.f.length > FMAX) return `${Z.f.length} foyers`;
  for (const f of Z.f) if (!(f[0] >= 1 && f[0] <= 5) || !(f[2] >= 0 && f[2] <= 3) || f[FI.PURSE] < 0 || f[FI.FOOD] < 0 || f[FI.GOODS] < 0) return `foyer ${f.join()}`;
  const Q = loopAt(s); if (!Q) return ''; const held = Z.f.map((f) => f[FI.GRP]).filter((g) => g >= 0);
  if (new Set(held).size !== held.length) return 'un groupe tient deux foyers';
  for (const k in Q.h) for (const g in Q.h[k]) if (!(Q.h[k][g] >= 0)) return `réserve ${k} ${g} : ${Q.h[k][g]}`;
  return Q.b.length > 4 || Q.m.length > 4 || Q.c.length > 60 ? `primes ${Q.b.length}, troupes ${Q.m.length}, porteurs ${Q.c.length}` : '';
};
