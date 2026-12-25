// www/src/life.js — Horloge 24 h, saisons (20 Belle Saison + 10 Hiver), météo, SimLOD 60 nœuds, besoins, crises, monnaie, cadavres.
import { MATH_CAPS, EVENTS, LOCATIONS, I18N } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { stepNpcRoutines } from './npc_routine.js';
import { townPay } from './economy.js'; import { birdsAt } from './small_life.js';

const C = MATH_CAPS, FL = C.FLAGS, N = {};
const WEATHER = ['clair', 'brume', 'pluie', 'orage', 'neige'];
const YEAR = C.DAYS_SUMMER + C.DAYS_WINTER;

function nodes(s) {
  if (!s.nodes) {
    s.nodes = [];
    for (let i = 0; i < C.LOD_NODES; i++) {
      const h = hash2D(i, 7, s.seed);
      const sv = s.savedNodes && s.savedNodes[i];
      s.nodes.push({ id: i, x: (h & 511) - 256, y: ((h >> 9) & 511) - 256, pop: sv ? sv[0] : 20 + (h >> 18) % 60, food: sv ? sv[1] : 100, unrest: sv ? sv[2] : 0, ashTithe: sv ? sv[3] : 0 });
    }
  }
  return s.nodes;
}

export function stepClockAndWeather(s, minutes = 1) {
  s.minute += minutes;
  let newDay = false;
  while (s.minute >= C.MIN_PER_DAY) { s.minute -= C.MIN_PER_DAY; s.day++; newDay = true; }
  if (newDay) {
    const dy = (s.day - 1) % YEAR;
    const season = dy < C.DAYS_SUMMER ? 0 : 1;
    if (dy === 0 && s.day > 1) s.year++;
    if (season !== s.season) { s.season = season; s.events.push({ t: 'season', season, tick: s.tick }); }
    const r = s.rng();
    s.weather = season === 1 ? (r < 0.45 ? 4 : r < 0.7 ? 1 : 0) : (r < 0.55 ? 0 : r < 0.7 ? 1 : r < 0.92 ? 2 : 3);
  }
  return newDay;
}
stepClockAndWeather.label = (s) => WEATHER[s.weather];
// Rythme : TPM pas de simu (100 ms) par minute de jeu -> 10 = 1 min/s réelle, journée ≈ 24 min.
stepClockAndWeather.TPM = 10;
// Un pas de simu : avance la minute tous les TPM pas. Retourne 0 (rien), 1 (minute) ou 2 (nouveau jour).
stepClockAndWeather.tick = (s) => {
  s.sub = ((s.sub | 0) + 1) % stepClockAndWeather.TPM;
  if (s.sub) return 0;
  return stepClockAndWeather(s, 1) ? 2 : 1;
};
// Heure fractionnaire (lumière/ciel lissés entre deux minutes).
stepClockAndWeather.hour = (s) => (s.minute + (s.sub | 0) / stepClockAndWeather.TPM) / 60;

export function stepAmbientLife(s, minutes = 10) {
  const k = minutes / 60, winter = s.season === 1, ticks = Math.max(1, Math.round(minutes / 10));
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE)) continue;
    // Privations et hémorragie : la même règle pour tous, héros compris, 1 PV par tranche de 10 min. Les besoins eux-mêmes montent
    // à l'heure dans body.js (soif, fatigue, froid, ivresse, maladie) et needs.js (faim, repas) : ici, plus aucun incrément tronqué par l'octet.
    const patch = {}, e = s.ext[i], mine = n.bitFlags & FL.PLAYER || (e && (e.follow || e.tamed));
    let hp = n.hp, why = '';
    if (n.thirst > 240) { hp -= ticks; why = 'thirst'; } else if (n.cold > 230) { hp -= ticks; why = 'cold'; } else if (n.hunger > 240) { hp -= ticks; why = 'hunger'; }
    if (n.injuryFlags & 32) { hp -= ticks; why = why || 'bleed'; } // hémorragie
    if (hp !== n.hp) patch.hp = Math.max(0, hp);
    if (!mine) { // IA ambiante : se nourrir (le héros et les siens doivent y penser : body.js)
      if (n.hunger > 150 && n.copper >= 3 && !(e && e.grp !== undefined && s.w && s.w.cz && s.w.cz.g[e.grp] && s.w.cz.g[e.grp].k !== 'gang')) { patch.hunger = n.hunger - 60; patch.copper = n.copper - 3; if (e && e.town !== undefined) townPay(s, e.town, 3); } // une bande mange ce qu'elle a (outlaws.js) ; le repas payé va à la caisse du bourg
      if (n.thirst > 150 && !(n.bitFlags & FL.BEAST)) patch.thirst = n.thirst - 80; // une bête sauvage boit à l'eau qu'elle trouve, ou meurt de soif (wild_water.js)
    }
    if (!(n.bitFlags & FL.PLAYER)) {
      const zz = (s.bunk && s.bunk.includes(i)) || stepNpcRoutines.sleeps(s, i, n); // horaires du rôle / de l'espèce (garde de nuit, loups nocturnes) ; s.bunk : le bivouac du héros (rest.js)
      patch.bitFlags = zz ? n.bitFlags | FL.ASLEEP : n.bitFlags & ~FL.ASLEEP;
    }
    if (patch.hp === 0) { patch.bitFlags = ((patch.bitFlags ?? n.bitFlags) & ~(FL.ALIVE | FL.ASLEEP)) | FL.DEAD; patch.stateTimer = 0; s.events.push({ t: 'death', idx: i, cause: 'needs', why, tick: s.tick }); }
    setNpc(s, i, patch);
  }
  for (const nd of nodes(s)) { // SimLOD macro
    nd.food += (winter ? -2 : 3) * k - nd.pop * 0.01 * k;
    nd.unrest = Math.max(0, Math.min(100, nd.unrest + (nd.food < 20 ? 2 * k : -k)));
  }
}

export function stepDemography(s) {
  let births = 0, deaths = 0;
  for (const nd of nodes(s)) {
    if (nd.food > 60 && s.rng() < 0.05) { nd.pop++; births++; }
    if ((nd.food < 0 || nd.unrest > 80) && nd.pop > 5 && s.rng() < 0.1) { nd.pop--; deaths++; }
    nd.food = Math.max(-20, Math.min(200, nd.food));
  }
  return { births, deaths };
}

export function stepEvents(s) {
  const out = [];
  if (s.rng() < 0.35) {
    const id = (s.rng() * EVENTS.total) | 0, crisis = EVENTS.crises[id % EVENTS.crises.length], loc = LOCATIONS[(id / EVENTS.crises.length) | 0];
    if (s.w && s.w.cz && (crisis === 'bandits' || crisis === 'wolves')) return out; // loups et brigands ne frappent plus au hasard : cause_tick.js les inscrit quand ils frappent pour de bon
    const ev = { t: 'crisis', id, crisis, loc: loc.key, day: s.day, tick: s.tick };
    out.push(ev); s.events.push(ev);
    const nd = nodes(s)[id % C.LOD_NODES];
    nd.unrest += 10;
    if (crisis === 'famine' || crisis === 'blight' || crisis === 'locusts') nd.food -= 30;
  }
  if (s.day % YEAR === 0) { // Roi des Cendres : dîme annuelle
    for (const nd of nodes(s)) { const tithe = Math.floor(nd.pop / 10); nd.ashTithe += tithe; nd.food -= tithe; }
    const ev = { t: 'ash_king', day: s.day, tick: s.tick };
    out.push(ev); s.events.push(ev);
  }
  (s.eventLog || (s.eventLog = [])).push(...out);
  if (s.eventLog.length > 32) s.eventLog.splice(0, s.eventLog.length - 32);
  return out;
}

export function stepCoinValve(s, target = 40000) {
  if (s.w && s.w.eco) return { total: 0, ratio: 1 }; // économie matérielle (economy.js) : plus de taxe ni de subside tombés du ciel
  let total = 0;
  for (let i = 0; i < s.npcCount; i++) total += s.dv.getUint32(i * 64 + 36, true);
  const ratio = total / Math.max(1, target);
  if (ratio > 1.2 || ratio < 0.8) {
    const k = ratio > 1.2 ? 0.98 : 1.02; // CoinCirculationValve : taxe ou subside
    for (let i = 0; i < s.npcCount; i++) {
      const f = s.dv.getUint32(i * 64 + 32, true);
      if (f & FL.PLAYER || !(f & FL.ALIVE)) continue;
      const c = s.dv.getUint32(i * 64 + 36, true);
      s.dv.setUint32(i * 64 + 36, Math.max(0, Math.round(c * k + (k > 1 ? 1 : 0))), true);
    }
  }
  return { total, ratio };
}

export function stepCorpseCleanup(s) {
  let buried = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.DEAD) || n.bitFlags & FL.ALIVE) continue;
    const t = n.stateTimer + (s.weather === 2 || s.weather === 3 ? 2 : 1) + (n.bitFlags & FL.BEAST && birdsAt(s, n.gridX, n.gridY) > 0.6 ? 1 : 0); // la pluie accélère la décomposition ; corbeaux et renards nettoient une charogne (small_life.js)
    if (t >= C.CORPSE_DAYS) { setNpc(s, i, { stateTimer: 0, bitFlags: n.bitFlags & ~(FL.DEAD | FL.CARCASS), gridX: 0, gridY: 0 }); buried++; }
    else setNpc(s, i, { stateTimer: t });
  }
  if (buried) s.events.push({ t: 'gravediggers', n: buried, tick: s.tick });
  return buried;
}

export function getHeraldRumors(s, n = 3) {
  const t = I18N.fr, out = [];
  const log = s.eventLog || [];
  for (let i = log.length - 1; i >= 0 && out.length < n; i--) {
    const e = log[i];
    out.push(t.rumor(e.t === 'ash_king' ? 'le Roi des Cendres réclame sa dîme' : `${e.crisis.replace(/_/g, ' ')} près de ${e.loc.replace(/_/g, ' ')}`));
  }
  const worst = nodes(s).reduce((a, b) => (b.unrest > a.unrest ? b : a));
  if (out.length < n && worst.unrest > 40) out.push(t.rumor(`le hameau ${worst.id} gronde`));
  return out;
}
