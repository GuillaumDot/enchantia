// www/src/body.js — La loi du corps, la même pour tous (pur, headless, aucun aléa hors hachage de la graine). Le héros n'est pas un élu :
// son corps obéit aux mêmes chiffres que celui des 500 habitants. Une fois par heure de jeu : faim (même pas que needs.js), soif, fatigue
// (veille / sommeil), froid (saison, météo, nuit, vêtements, feu, toit), ivresse qui retombe, maladie qui couve ou guérit, plaies qui se
// referment quand on est nourri, au chaud et reposé. Ce qui change entre le héros et un habitant, ce n'est pas la loi, c'est qui décide :
// l'habitant boit au puits et rentre se chauffer tout seul (son IA), le héros et son escouade doivent y penser.
// Les dégâts de privation (faim, soif, froid > seuil) et l'hémorragie restent dans life.stepAmbientLife, pour tous, toutes les 10 minutes.
import { MATH_CAPS, LOCATIONS } from './data_world.js';
import { ARMOR_MATRIX, COOKING_MATRIX } from './data_gear.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { getPhysique } from './ecology.js';
import { NEEDS } from './needs.js';
import { fireNear } from './beast_mood.js';
import { airTemp, windOf } from './climate.js';
import { roomAt } from './interiors.js';
import { gearStats } from './inventory.js'; import { clothWarm } from './textile.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, NONE = Object.freeze({});
export const BODY = Object.freeze({
  hunger: NEEDS.human, thirst: 8, tire: 8, sleep: 26, lie: 6, sober: 6, // par heure de jeu (1 h = 1 min réelle)
  warn: 128, bad: 190, harm: 240, chill: 150, npcCap: 200, wet: 8, // paliers (les mêmes que la fiche et le HUD) ; hors hiver le froid ne tue pas ; trempé : huit degrés de moins
  coin: 4, heavy: 1, over: 1.5, pinned: 2.2, // grammes par pièce de cuivre ; charge portée / charge max : chargé, surchargé, cloué sur place
  drunk: 90, wasted: 200, collapse: 250, // ivre ; ivre mort (on s'écroule) ; épuisé au point de tomber
  ILL: ['', 'Fièvre', 'Flux de ventre', 'Plaie infectée'], grave: 7, npcIll: 5 // gravité 1-9 ; à 7 le mal ronge la vie ; un habitant hors-champ n'en meurt pas
});
const WARM = { gambeson: 7, leather: 5, mail: 3, plate: 2, shield: 0 }, HEAD = { hood: 3, cap: 2, skullcap: 1, nasal: 1, kettle: 1, horned: 1 };
const clamp = (v) => Math.max(0, Math.min(255, v));
const lvl = (v) => (v >= BODY.harm ? 3 : v > BODY.bad ? 2 : v > BODY.warn ? 1 : 0);
const roll = (s, i, salt, n) => (hash2D(i * 31 + salt, s.day * 24 + Math.floor(s.minute / 60), s.seed ^ 0xb0d1) >>> 0) % n === 0;

// Maladie logée dans l'octet `disease` : 2 bits hauts = nature (1 fièvre, 2 flux, 3 plaie infectée), 6 bits bas = gravité. { kind, sev, name }.
export function illOf(n) { const sev = n.disease & 63, kind = sev ? Math.min(3, (n.disease >> 6) || 1) : 0; return { kind, sev, name: BODY.ILL[kind] }; }
const illByte = (kind, sev) => (sev > 0 ? (kind << 6) | Math.min(9, sev) : 0);

// Attrape (ou aggrave) un mal. Retourne la gravité obtenue. Un mal déjà installé d'une autre nature garde sa nature.
export function catchIll(s, i, kind, sev = 1) {
  const n = getNpc(s, i, O), cur = illOf(n), to = Math.min(9, cur.sev + sev);
  setNpc(s, i, { disease: illByte(cur.kind || kind, to) });
  if (!cur.sev) s.events.push({ t: 'body', idx: i, k: 'ill', kind, tick: s.tick });
  return to;
}
// Soigne : retire `sev` crans de gravité (tisane, potion, nuit au chaud). Retourne la gravité restante.
export function cureIll(s, i, sev = 1) {
  const n = getNpc(s, i, O), cur = illOf(n); if (!cur.sev) return 0;
  const to = Math.max(0, cur.sev - sev); setNpc(s, i, { disease: illByte(cur.kind, to) });
  if (!to) s.events.push({ t: 'body', idx: i, k: 'cured', tick: s.tick });
  return to;
}

// Chaleur des vêtements et du corps (points de froid épargnés par heure) : gambison et capuche tiennent chaud, le fer nu non ; e.lined : haillons doublés (start_scene.winter).
export function warmthOf(n, e) {
  const g = (e && e.gear) || NONE, a = g.armor && ARMOR_MATRIX[g.armor], h = g.head ? String(g.head).slice(5) : '';
  return (a ? WARM[a.base] | 0 : (e && e.lined) | 0) + (HEAD[h] | 0) + clothWarm(e, !!(n.bitFlags & 2)) + Math.round(getPhysique(n).coldResist / 12);
}

// Rudesse du dehors à cette heure (points de froid par heure, avant les vêtements) : le thermomètre et le vent de l'almanach (climate.js),
// plus ce qui mouille. Un seul froid pour le corps et pour le monde : mêmes chiffres qu'avant au cœur de l'hiver, mais une nuit de gel d'arrière-saison mord, et le dégel adoucit.
export function exposure(s, wet = 0) { // wet : trempé (0..1, elem_decay.js), l'eau qui sèche sur lui le glace
  return Math.max(0, Math.round((10 - airTemp(s) + windOf(s).f * 1.3 + wet * BODY.wet) * 0.9)) + [0, 1, 4, 5, 6][s.weather | 0];
}

// Abri : 2 = près d'un feu allumé (3 cases), 1 = sous un toit, 0 = dehors.
export function shelterOf(s, x, y) { return fireNear(s, x, y, 3) ? 2 : roomAt(x, y) || x < -1024 ? 1 : 0; }

// Charge portée : { grams, max, ratio, lvl } — lvl 0 libre, 1 chargé, 2 surchargé, 3 cloué sur place. Le cuivre pèse (inventory.carried).
export function loadOf(n) {
  const max = getPhysique(n).carryKg * 1000, r = (n.carryGrams | 0) / max;
  return { grams: n.carryGrams | 0, max, ratio: r, lvl: r > BODY.pinned ? 3 : r > BODY.over ? 2 : r > BODY.heavy ? 1 : 0 };
}

// Allure que le corps permet : k = multiplicateur du temps par case (1 = normal), run = peut courir, stop = ne peut plus avancer.
export function paceOf(n) {
  const L = loadOf(n).lvl, ill = illOf(n).sev;
  let k = [1, 1.25, 1.7, 1.7][L];
  if (n.cold > BODY.bad) k *= 1.15; if (n.hunger >= BODY.harm || n.thirst >= BODY.harm) k *= 1.2; if (ill >= 4) k *= 1.2;
  if (n.injuryFlags & 12) k *= (n.injuryFlags >> 6) & 3 ? 1.25 : 1.8; // jambe perdue : on boite (prothèse) ou on se traîne
  return { k, run: L === 0 && ill < 4 && n.hunger < BODY.harm && n.thirst < BODY.harm && !(n.injuryFlags & 12), stop: L === 3, load: L };
}

// Ivre : un pas sur trois part de travers (déterministe : graine, pas, être). Rend [dx, dy] à suivre.
export function stagger(s, i, n, dx, dy) {
  if (n.intox <= BODY.drunk) return [dx, dy];
  const h = hash2D(i, s.tick, s.seed ^ 0xd2c) >>> 0; if (h % 3) return [dx, dy];
  const a = Math.atan2(dy, dx) + (h & 8 ? 0.7854 : -0.7854);
  return [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
}

// État du corps en clair, du plus grave au plus bénin (fiche, HUD, réveil) : [[clé, libellé, niveau 1-3]].
export function bodyState(n, e) {
  const out = [], ill = illOf(n), L = loadOf(n).lvl;
  const add = (k, v, words) => { const l = lvl(v); if (l) out.push([k, words[l - 1], l]); };
  add('hunger', n.hunger, ['Faim', 'Affamé', 'Meurt de faim']); add('thirst', n.thirst, ['Soif', 'Assoiffé', 'Meurt de soif']);
  add('cold', n.cold, ['Transi', 'Gelé', 'Meurt de froid']); add('fatigue', n.fatigue, ['Las', 'Épuisé', 'À bout de forces']);
  if (ill.sev) out.push(['ill', ill.name + (ill.sev >= BODY.grave ? ' (grave)' : ill.sev >= 4 ? ' (forte)' : ''), ill.sev >= BODY.grave ? 3 : ill.sev >= 4 ? 2 : 1]);
  if (n.intox > BODY.drunk) out.push(['drunk', n.intox >= BODY.wasted - 30 ? 'Ivre mort' : 'Ivre', n.intox >= BODY.wasted - 30 ? 2 : 1]);
  if (L) out.push(['load', ['Chargé', 'Surchargé', 'Écrasé par sa charge'][L - 1], L]);
  return out.sort((a, b) => b[2] - a[2]);
}

function human(s, i, n, e, mine, expo, hour) {
  const f = n.bitFlags, asleep = !!(f & FL.ASLEEP), ill = illOf(n), p = {}, rt = s.rt && s.rt[i];
  const home = !mine && (asleep || (rt && rt.in)), sh = home ? 1 : shelterOf(s, n.gridX, n.gridY);
  // soif : l'habitant boit à la cruche de sa maison, au puits, à la rivière (stepBody.quench, water_home.js) ; le héros et les siens doivent trouver à boire
  let thirst = n.thirst + BODY.thirst + (n.intox > BODY.drunk ? 3 : 0) + (ill.kind === 2 ? ill.sev * 2 : ill.kind === 1 ? ill.sev : 0);
  if (!mine) thirst = stepBody.quench ? stepBody.quench(s, i, n, e, thirst) : thirst >= 96 ? 0 : thirst; // sans foyer au puits : il boit à ses réserves
  p.thirst = clamp(thirst);
  if (mine) p.hunger = clamp(n.hunger + BODY.hunger + (ill.kind === 2 ? ill.sev : 0)); // les habitants : needs.js, au même pas
  if (mine && i !== s.playerIdx && !e.peer) mess(s, i, n, e, p, hour);
  // fatigue : la veille use (plus vite chargé, transi ou malade), le sommeil répare (mal, si l'on a froid ou faim)
  const L = mine ? loadOf(n).lvl : 0;
  if (asleep) p.fatigue = clamp(n.fatigue - Math.round(BODY.sleep * (sh ? 1 : 0.7) * (n.cold > BODY.warn ? 0.6 : 1) * (n.hunger > BODY.bad ? 0.8 : 1)));
  else if (n.posture === 2 && mine) p.fatigue = clamp(n.fatigue - BODY.lie);
  else if (!mine && n.fatigue >= BODY.bad - 10) p.fatigue = n.fatigue - BODY.lie; // l'habitant qui veille trop finit par somnoler à son poste
  else p.fatigue = clamp(n.fatigue + Math.round(BODY.tire * [1, 1.4, 2, 2][L]) + (n.cold > BODY.warn ? 2 : 0) + (ill.sev >> 1));
  // froid : le feu et le toit réchauffent, sinon la rudesse du dehors moins ce qu'on porte
  const wt = s.wt && s.wt.wet && s.wt.wet.get(i), d = (wt ? exposure(s, wt) : expo) - warmthOf(n, e), cap = !mine ? BODY.npcCap : s.season === 1 ? 255 : BODY.chill;
  let cold = n.cold;
  if (sh === 2) cold -= 60; else if (sh) cold -= 30;
  else if (d > 0) cold = cold >= cap ? Math.max(cap, cold - 12) : Math.min(cap, cold + Math.round(d * (asleep ? 1.4 : 1)));
  else cold -= 12 - d;
  p.cold = clamp(cold);
  p.intox = clamp(n.intox - BODY.sober * (asleep ? 2 : 1));
  // maladie : elle se déclare (froid mordant, plaie ouverte, voisin fiévreux, hiver), puis couve ou guérit toutes les 6 heures
  let sev = ill.sev, kind = ill.kind;
  if (!sev) {
    if (p.cold > BODY.bad && roll(s, i, 1, mine ? 5 : 40)) { kind = 1; sev = 1; }
    else if ((n.injuryFlags & 32 || n.hp < n.maxHp * 0.3) && roll(s, i, 2, 10)) { kind = 3; sev = 1; }
    else if (mine && roll(s, i, 3, 6) && sickNear(s, i, n)) { kind = 1; sev = 1; }
    else if (!mine && s.season === 1 && hour === 3 && roll(s, i, 4, 40)) { kind = 1; sev = 3; } // l'hiver, la fièvre court les chaumières
    if (sev) s.events.push({ t: 'body', idx: i, k: 'ill', kind, tick: s.tick });
  } else if (hour % 6 === 0) {
    const well = n.hunger < BODY.bad && p.cold <= BODY.warn && p.fatigue < BODY.bad && !(n.injuryFlags & 32);
    sev = Math.max(0, Math.min(mine ? 9 : BODY.npcIll, sev + (well ? (asleep || sh ? -2 : -1) : 1)));
    if (!sev) s.events.push({ t: 'body', idx: i, k: 'cured', tick: s.tick });
  }
  p.disease = illByte(kind, sev);
  // la vie : le mal grave la ronge ; nourri, abreuvé, au chaud, sans plaie ouverte, le corps se répare (mieux en dormant)
  let hp = n.hp;
  if (sev >= BODY.grave) hp -= mine ? 3 : 0;
  else if (hp < n.maxHp && n.hunger < BODY.warn && p.thirst < BODY.warn && p.cold < BODY.warn && !(n.injuryFlags & 32) && sev < 4) hp = Math.min(n.maxHp, hp + (asleep ? 4 : 1));
  if (hp !== n.hp) p.hp = Math.max(0, hp);
  if (mine) { // le moral du héros glisse comme celui de tout le monde (needs.js)
    const want = 150 - (p.hunger > NEEDS.hungry ? 70 : p.hunger > 110 ? 25 : 0) - (p.cold > 150 ? 30 : 0) - (p.fatigue > 190 ? 25 : 0) - (sev ? 20 : 0) + (p.intox > 30 ? 15 : 0) + (e.spouse != null ? 10 : 0);
    p.moral = clamp(n.moral + Math.sign(want - n.moral) * Math.min(8, Math.abs(want - n.moral)));
    for (const k of ['hunger', 'thirst', 'cold', 'fatigue']) if (lvl(p[k]) > lvl(n[k])) s.events.push({ t: 'body', idx: i, k, lvl: lvl(p[k]), tick: s.tick });
    if (!asleep && (p.fatigue >= BODY.collapse || p.intox >= BODY.wasted)) s.events.push({ t: 'body', idx: i, k: p.intox >= BODY.wasted ? 'passout' : 'collapse', tick: s.tick });
  }
  if (p.hp === 0) { p.bitFlags = (f & ~(FL.ALIVE | FL.ASLEEP)) | FL.DEAD; p.stateTimer = 0; s.events.push({ t: 'death', idx: i, cause: 'needs', why: 'ill', tick: s.tick }); }
  setNpc(s, i, p);
}

function sickNear(s, i, n) { // un fiévreux à portée de souffle (1 case)
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i) continue;
    const o = getNpc(s, j, O);
    if (o.bitFlags & FL.ALIVE && !(o.bitFlags & FL.BEAST) && (o.disease & 63) >= 2 && (o.disease >> 6) === 1 && Math.max(Math.abs(o.gridX - n.gridX), Math.abs(o.gridY - n.gridY)) <= 1) return true;
  }
  return false;
}

// La gamelle de l'escouade : une recrue boit seule si l'eau est proche (ou un toit : il y a un puits), mange à l'heure des repas dans
// son sac puis dans celui du chef. Rien à manger ni à boire : elle le dit, sa loyauté s'effrite, et elle finit par quitter un chef qui l'affame.
function mess(s, i, n, e, p, hour) {
  if (p.thirst > 60 && (roomAt(n.gridX, n.gridY) || waterNear(s, n.gridX, n.gridY))) p.thirst = 0;
  const bags = [e, s.ext[s.playerIdx] || NONE];
  for (const drink of [true, false]) {
    if (drink ? p.thirst <= BODY.warn : !(MEALS.includes(hour) && p.hunger > 50) && p.hunger <= BODY.bad) continue;
    let best = null, bag = null;
    for (const b of bags) for (const k in b.inv || NONE) { const c = COOKING_MATRIX[k]; if (c && !!c.drink === drink && b.inv[k] > 0 && (!best || (c.kcal | 0) < (COOKING_MATRIX[best].kcal | 0))) { best = k; bag = b; } }
    if (!best) continue;
    const c = COOKING_MATRIX[best]; bag.inv[best]--; if (!bag.inv[best]) delete bag.inv[best];
    p.hunger = clamp(p.hunger - (c.hunger | 0) * 2); p.thirst = clamp(p.thirst - (c.thirst | 0) * 2);
  }
  const need = p.hunger > BODY.bad ? 'hunger' : p.thirst > BODY.bad ? 'thirst' : '';
  if (!need) { if (n.loyalty < 128 && hour === 20) p.loyalty = n.loyalty + 4; return; }
  p.loyalty = Math.max(0, n.loyalty - 6);
  if (p.loyalty < 40) { delete e.follow; delete e.order; e.hired = 0; p.faction = 1; p.bitFlags = (n.bitFlags | FL.CIVIL) & ~FL.HOSTILE; s.events.push({ t: 'body', idx: i, k: 'mate_left', tick: s.tick }); } // un simple habitant : plus dans ton camp, plus à ta solde
  else if (hour % 4 === 0) s.events.push({ t: 'body', idx: i, k: 'mate_' + need, tick: s.tick });
}
const MEALS = [7, 12, 19]; function waterNear(s, x, y, r = 8) { for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) if ((getCell(s.grid, x + dx, y + dy) & 15) === 4) return true; return false; }

// Épidémie : une crise du jour (peste, fièvre, puits empoisonné) rend malades des habitants autour du lieu touché. Retourne leur nombre.
export function outbreak(s, crisis, locKey) {
  const kind = crisis === 'poisoned_well' ? 2 : crisis === 'plague' || crisis === 'fever' ? 1 : 0, l = LOCATIONS.find((q) => q.key === locKey);
  if (!kind || !l) return 0;
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, O);
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || i === s.playerIdx || (n.disease & 63) || Math.max(Math.abs(n.gridX - l.x), Math.abs(n.gridY - l.y)) > 16) continue;
    if ((hash2D(i, s.day, s.seed ^ 0xfe7) >>> 0) % (crisis === 'plague' ? 2 : 3) === 0) { setNpc(s, i, { disease: illByte(kind, crisis === 'plague' ? 5 : 4) }); k++; }
  }
  if (k) s.events.push({ t: 'outbreak', crisis, loc: locKey, n: k, tick: s.tick });
  return k;
}

function pet(s, i, n, e) { // bête apprivoisée : elle mange la viande du sac de son maître, sinon elle finit par repartir chasser pour de bon
  let h = n.hunger + NEEDS.hunter;
  const m = s.playerIdx >= 0 && s.ext[s.playerIdx];
  if (h > NEEDS.hungry && m && (m.inv.meat | 0) > 0) { m.inv.meat--; h = Math.max(0, h - 90); s.events.push({ t: 'body', idx: i, k: 'pet_fed', tick: s.tick }); }
  else if (h >= NEEDS.cap) { delete e.tamed; delete e.follow; h = 120; s.events.push({ t: 'body', idx: i, k: 'pet_left', tick: s.tick }); }
  else if (h > NEEDS.starving - 15 && n.hunger <= NEEDS.starving - 15) s.events.push({ t: 'body', idx: i, k: 'pet_hungry', tick: s.tick });
  setNpc(s, i, { hunger: h });
}

// Une heure de jeu vient de passer : la loi s'applique à tout humain vivant (et aux bêtes apprivoisées). Retourne le nombre d'êtres traités.
export function stepBody(s) {
  const hour = Math.floor(s.minute / 60) % 24, expo = exposure(s);
  let k = 0;
  if (hour === 6) for (const ev of s.eventLog || []) if (ev.day === s.day && ev.crisis) outbreak(s, ev.crisis, ev.loc);
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.ALIVE) || f & FL.COMBAT) continue;
    const e = s.ext[i] || NONE, mine = i === s.playerIdx || !!(e.follow || e.tamed || e.peer); // peer : l'invité d'une île ouverte (online_host.js)
    if (f & FL.BEAST) { if (e.tamed) { (stepBody.pet || pet)(s, i, n, e); k++; } continue; }
    if (mine) gearStats(s, i); // poids réel porté, en grammes (carryGrams), cuivre compris
    human(s, i, mine ? getNpc(s, i, N) : n, e, mine, expo, hour); k++;
  }
  return k;
}
stepBody.clock = (s, clk) => (clk && s.minute % 60 === 0 ? stepBody(s) : 0); // à brancher sur l'horloge, comme stepNeeds.clock
