// www/src/cause_tick.js — L'horloge des raisons d'être (pur, 0 DOM/Three ; aléa = graine). installCauses(s) ouvre le registre une
// fois par partie : chaque meute, harde, ours, monstre, bande, camp de chasseurs ou ermite déjà là reçoit sa fiche et sa cause (un monde
// d'avant cette version est repris tel quel). stepCauses(s, clk) fait tourner, au pas de l'horloge et en rattrapant les heures sautées
// (nuit au feu de camp) : la chaîne alimentaire et les bandes chaque heure, les embuscades chaque minute, le sort des groupes chaque jour.
// Ce qui pèse vraiment sur un bourg passe au journal des crises (s.eventLog), là où le crieur et le Livre le lisent déjà.
import { LOCATIONS } from './data_world.js';
import { hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { worldOf } from './climate.js';
import { townOf } from './economy.js';
import { CAUSE, causesOn, registry, groupsOf, tally } from './causes.js';
import { gameNear, roadNear, townNear, bestRange } from './habitat.js';
import { relocate } from './cause_acts.js';
import { stepFoodChain } from './food_chain.js';
import { stepWildFate } from './wild_fate.js';
import { seedOutlaws, stepOutlawsMinute, stepOutlawsHour, stepOutlawsDay } from './outlaws.js';
import { seedRetreats, stepRetreatsHour, stepRetreatsDay } from './retreats.js';
import { seedFauna, settle, NICHE } from './fauna_seed.js';
import { FAUNA } from './fauna.js'; import { updateFieldGuide } from './explore.js';
import { WILD, populateWild } from './wild_life.js';
import { adoptStrays } from './wild_adopt.js';
import { stepFaunaHour } from './fauna_life.js';
import { stepFaunaDay } from './fauna_fate.js';
import { ghoulTap } from './fauna_ghoul.js';
import { wildReturn } from './wild_return.js';
import { denOk } from './zone_lairs.js';
import { stepBandRanks } from './band_rank.js';
import { stepBandViews } from './band_view.js';
import { stepNpcTame } from './npc_tame.js';
import { stepHomesDay } from './wild_home.js';
import { stepLegends, lgdTap } from './lgd_life.js';
import { seedThreats, stepThreatsHour, stepThreatsDay } from './zone_threats.js';

const MEAT = 2; // index de la viande dans les stocks d'un bourg (economy.GOODS)
const ORIGINS = ['ruin', 'hunger', 'banned'];

function kindOf(s, g, e) { // nature de la cause d'un groupe vivant (null : bétail d'une ferme, attelage, habitants d'un bourg)
  if (g.farm !== undefined) return null;
  if (!g.hum) return e.boss || e.kind === 'wyrm' || e.kind === 'eel' ? 'apex' : e.kind ? null : g.sp === 'wolf' ? 'pack' : g.sp === 'bear' ? 'bear' : 'herd';
  if (g.host) return e.site === 'ecorcheurs' ? 'hold' : 'band'; // les Écorcheurs complotent contre le roi (unrest.js) : un seul repaire retranché
  return e.site === 'ermitage' || e.hermit ? 'hermit' : e.town === undefined ? 'camp' : null;
}

function seed(s, I, g, k, e) { // la fiche d'un groupe déjà là au moment où le registre s'ouvre
  const r = { k, st: { herd: 'graze', pack: 'hunt', bear: 'forage', apex: 'den', band: 'ambush', hold: 'plot', camp: 'hunt', hermit: 'train' }[k], d: s.day, p: [g.x, g.y] };
  if (k === 'pack') { const q = gameNear(I, g.x, g.y, 60, -1).list[0]; if (q) r.t = ['g', q.id]; }
  if (k === 'band' || k === 'hold') {
    const T = (townNear(g.x, g.y, null) || {}).T, h = hash2D(g.x, g.y, s.seed ^ 0xba5d) >>> 0;
    r.o = [e.site === 'vieuxguet' ? 'desert' : e.site === 'ecorcheurs' ? 'banned' : ORIGINS[h % 3], T ? T.id : 0];
    r.f = g.n * 6; r.c = 0;
    if (k === 'hold') { r.o = ['banned', 0]; r.pl = 'king'; r.f = g.n * 9; } // retranchés au fond des bois, ils en veulent au roi (fil « royaume vivant »)
    else { const w = roadNear(g.x, g.y); r.t = ['r', w.r]; r.w = [w.x, w.y]; } // la route qu'ils guettent, et le point d'embuscade
  }
  if (k === 'camp') { r.f = g.n * 4; r.c = 0; }
  if (k === 'hermit') { r.q = 0; r.f = 6; if (e.site) r.site = 1; } // l'ermitage est un lieu : ses gens ne le quittent pas
  return r;
}

function adopt(s, C) { // bêtes et brigands d'une partie v22.3 à v22.5 : une place au registre pour ceux que le pays peut nourrir, les autres repartent
  if (!adoptStrays.any(s)) return;
  const room = {}, have = {}; for (const g of groupsOf(s, true).G.values()) if (g.farm === undefined) have[g.sp] = (have[g.sp] | 0) + 1;
  for (const w of WILD) room[w.k] = Math.round(w.n * (populateWild.more[w.k] || 1)) - (have[w.k] | 0);
  for (const k in FAUNA) room[k] = (NICHE[k] | 0) - (have[k] | 0);
  const A = adoptStrays(s, C, room), I = groupsOf(s, true);
  for (const id of A.ids) { const g = I.G.get(id), e = g && s.ext[g.lead]; if (g) C.g[id] = FAUNA[g.sp] ? settle.rec(s, g.sp, g) : seed(s, I, g, kindOf(s, g, e), e); }
  s.czi = null;
}

// Ouvre le registre (une fois par partie, après le peuplement et installWorld). Sans effet s'il est déjà ouvert.
export function installCauses(s) {
  if (!(s.taps || (s.taps = [])).includes(ghoulTap)) s.taps.push(ghoulTap); // chaque mort compte pour les goules (fauna_ghoul.js), aussi dans un monde repris
  if (!s.taps.includes(lgdTap)) s.taps.push(lgdTap); // bêtes légendaires : leurs signes, leur mort (lgd_life.js)
  if (!s.taps.includes(updateFieldGuide.feed)) s.taps.push(updateFieldGuide.feed); // la bête que le héros combat entre à son bestiaire (explore.js)
  const W = worldOf(s); if (W.cz) { adopt(s, W.cz); return W.cz; }
  const C = registry(s);
  for (let i = 0; i < s.npcCount; i++) { // gens des lieux-dits (repaires, ermitage) : un groupe par lieu
    const e = s.ext[i]; if (!e || e.site === undefined || e.grp !== undefined) continue;
    const k = SITES.findIndex((t) => t.key === e.site), t = SITES[k];
    if (t && (t.kind === 'bandit' || t.kind === 'ruin' || t.kind === 'hermit')) { e.grp = CAUSE.site + k; if (!e.den) e.den = [t.x, t.y]; }
  }
  const I = groupsOf(s, true);
  for (const g of I.G.values()) { const e = s.ext[g.lead], k = kindOf(s, g, e); if (k && !C.g[g.id]) C.g[g.id] = seed(s, I, g, k, e); }
  for (const g of I.G.values()) { // un prédateur sans gibier à portée va d'abord là où il y en a (il ne reste pas à mourir de faim)
    const r = C.g[g.id]; if (!r || (r.k !== 'pack' && r.k !== 'bear') || gameNear(I, g.x, g.y, 60, -1).n >= 3) continue;
    const c = denOk.as(s, g.ids, () => bestRange(s, I, C.g, g.sp, g.x, g.y, 60, 3, g.id) || stepWildFate.farms(s, I, C.g, g), true); if (c && relocate(s, g.ids, c.x, c.y)) { for (const i of g.ids) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y] }); g.x = c.x; g.y = c.y; r.p = [c.x, c.y]; }
  }
  C.s0 = {}; for (const id in I.stock) C.s0[id] = I.stock[id]; // bétail de chaque bourg au départ (ce qu'il perd lui coûte)
  seedOutlaws(s, I); seedRetreats(s, I); seedFauna(s, I); seedThreats(s, I); // renards, lynx, chamois, goules : chacun dans sa niche (fauna_seed.js) ; puis ce qui rôde dans chaque zone (zone_threats.js)
  s.czi = null;
  return C;
}

function pasture(s, I, C) { // une ferme qui perd ses bêtes produit moins : la pâture ne donne plus que ce que donnent les bêtes vivantes
  for (const id in C.s0) {
    const T = SETTLEMENTS[+id], t = T && T.spots && T.spots.pasture && townOf(s, +id); if (!t || !C.s0[id]) continue;
    const lost = Math.max(0, 1 - (I.stock[id] | 0) / C.s0[id]); if (lost > 0) t.g[MEAT] = Math.max(0, t.g[MEAT] - 2 * lost);
  }
}

function crisisLog(s, C) { // une meute ou une bande qui frappe fort entre au journal des crises, une fois par épisode
  for (const id in C.g) {
    const r = C.g[id], t = r.t; if (!r.a || tally.of(s, r) < CAUSE.serious || r.lg === r.a[0] - (r.a[0] % CAUSE.window) || !t) continue;
    const T = t[0] === 't' ? SETTLEMENTS[t[1]] : null, at = T ? [T.x, T.y] : r.p || [0, 0];
    let loc = LOCATIONS[0], bd = 1e9; for (const l of LOCATIONS) { const d = Math.hypot(l.x - at[0], l.y - at[1]); if (d < bd) { bd = d; loc = l; } }
    r.lg = r.a[0] - (r.a[0] % CAUSE.window);
    (s.eventLog || (s.eventLog = [])).push({ t: 'crisis', crisis: r.k === 'band' || r.k === 'gang' ? 'bandits' : 'wolves', loc: loc.key, day: s.day, tick: s.tick, g: +id });
    if (s.eventLog.length > 32) s.eventLog.splice(0, s.eventLog.length - 32);
  }
}

// Un pas de simulation (clk : 0, 1 minute passée, 2 jour nouveau). Retourne le nombre d'heures traitées.
export function stepCauses(s, clk) {
  if (!clk || !causesOn(s)) return 0;
  const C = s.w.cz, h = s.day * 24 + Math.floor(s.minute / 60);
  stepOutlawsMinute(s);
  if (C.h >= h) { stepHomesDay.scout(s); return 0; }
  const I = groupsOf(s, true); let done = 0;
  for (let n = Math.min(36, h - C.h); n > 0; n--, done++) { const hour = (h - n + 1) % 24; stepFoodChain(s, I, C.g, hour); stepFaunaHour(s, I, C.g, hour); stepOutlawsHour(s, I, C.g, hour); stepRetreatsHour(s, I, C.g, hour); stepThreatsHour(s, I, C.g, hour); }
  C.h = h;
  if (C.d !== s.day) { stepWildFate(s, I, C.g); stepHomesDay(s, I, C.g); stepFaunaDay(s, I, C.g); stepOutlawsDay(s, I, C.g); stepBandRanks(s, I, C.g); stepBandViews(s, I, C.g); stepNpcTame(s, I, C.g); stepRetreatsDay(s, I, C.g); wildReturn(s, I, C.g); stepLegends(s, I, C.g); stepThreatsDay(s, I, C.g); pasture(s, I, C); C.d = s.day; s.czi = null; } // une espèce éteinte revient de loin (wild_return.js) ; chef, lieutenant, essaimage des bandes (band_rank.js) ; qui les rejoint, les ravitaille, les dénonce, les trahit (band_view.js) ; chasseurs, éclaireurs, chefs de bande, enfants prennent un petit (npc_tame.js)
  crisisLog(s, C);
  return done;
}
