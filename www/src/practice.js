// www/src/practice.js — La pratique réelle (pur, headless). Aucun point d'expérience distribué dans un menu : ce fichier écoute ce
// qui s'est VRAIMENT passé dans le monde (les événements de la simulation) et en tire tout le reste : la discipline exercée grandit,
// l'arme tenue se rode et se souvient de ses morts, les exploits sont constatés, le corps se forge, l'escouade se soude, la bête
// s'attache. Branché une fois par installProgress(s) : state.drainSimEvents appelle feedPractice sur chaque lot d'événements.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX, COOKING_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { D, gainXp, learn, discLevel, xpFor } from './disciplines.js';
import { useWeapon, weaponKill, inherit, nameDue } from './weapon_life.js';
import { isRanged } from './mastery.js';
import { feat, featKill, featForge, featMeal } from './feats.js';
import { addEffort } from './physique.js';
import { inSquad, bondKill, bondDown, bondRevive, bondHeal, bondDeath, bondWin, bondCamp } from './squad_bonds.js';
import { tameKill } from './taming.js';
import { feedKnack, knackUse, KN } from './knack.js'; import { jobFx } from './knack_jobs.js'; import { feedTrial, knackFeat } from './knack_trial.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {};
// Ce que vaut un geste. hit/kill montent avec le rang de l'adversaire ; weak = adversaire très inférieur ; dummy = mannequin.
export const XP = Object.freeze({ hit: 6, hitRank: 2, miss: 2, kill: 14, killRank: 6, weak: 0.25, gap: 3, dummy: 0.3, dummyCap: 15, guard: 3, block: 3, shove: 5, toss: 4,
  heal: 14, tourniquet: 10, revive: 24, hunt: 8, huntRank: 3, butcher: 8, tame: 45, trap: 10, chop: 6, gather: 5, mine: 6, fish: 5, cook: 6, ritual: 18, spell: 8,
  craft: { weapon: 30, armor: 30, material: 10, tool: 12, care: 8, potion: 16, food: 6, trap: 10, ammo: 5, build: 6 }, heir: 0.3, campMin: 240 });
const CRAFT_D = { weapon: D.FORGE, armor: D.FORGE, material: D.FORGE, tool: D.FORGE, care: D.REMEDES, potion: D.REMEDES, food: D.TERRE, trap: D.TRAQUE, ammo: D.TIR, build: D.TERRE };
const EFFORT = { weapon: 3, armor: 3, material: 2, tool: 2, build: 2 };
const mem = (s) => s.pr || (s.pr = { gate: {}, by: {}, eff: {} });
const fl = (s, i) => s.dv.getUint32(i * 64 + 32, true);
const weaponOf = (s, i) => { const e = s.ext[i]; return WEAPON_MATRIX[(e && e.gear && e.gear.weapon) || 'fists'] || WEAPON_MATRIX.fists; };
const armDisc = (s, i) => (isRanged(weaponOf(s, i)) ? D.TIR : D.MELEE);

// Catégorie d'un objet fabriqué quand l'événement ne la donne pas (établi de bois ou de pierre).
export function craftCat(out) {
  if (WEAPON_MATRIX[out]) return 'weapon';
  if (ARMOR_MATRIX[out]) return 'armor';
  if (COOKING_MATRIX[out]) return 'food';
  if (/^(ingot_|stone_block|nail)/.test(out)) return 'material';
  if (/^(hatchet|pickaxe|sickle|rod|knife)/.test(out)) return 'tool';
  if (/^(bandage|tourniquet|peg|hook|articulated)$/.test(out)) return 'care';
  if (/^(potion_|prep_)/.test(out)) return 'potion';
  if (/^(snare|bear_trap|spike_pit|tripwire_bell|oil_slick|deadfall)$/.test(out)) return 'trap';
  return out === 'arrow' || out === 'bolt' ? 'ammo' : 'build';
}

// Un geste de métier accompli par i : la discipline d grandit de amt, le corps note l'effort. Retourne l'expérience gagnée.
export function practice(s, i, d, amt, effort = 0) {
  if (effort) addEffort(s, i, effort);
  return gainXp(s, i, d, amt);
}

// Dépecer la carcasse c : la Traque grandit, et un chasseur qui a du métier prélève ce que les autres laissent (os, crocs, bile).
export function butcherYield(s, i, c, loot) {
  const L = discLevel(s, i, D.TRAQUE), n = getNpc(s, c, B), v = n.beastVar & 3, inv = s.ext[i].inv, kind = (s.ext[c] || {}).kind;
  const more = kind ? (L >= 5 ? { bones: 1 } : {}) : Object.assign(L >= 5 ? { bones: 1 } : {}, L >= 10 && v === 0 ? { fang: 1 + (n.stage | 0) } : {}, L >= 20 && v === 2 ? { gall: 1 } : {});
  for (const k in more) { inv[k] = (inv[k] | 0) + more[k]; if (loot) loot[k] = (loot[k] | 0) + more[k]; }
  const kx = jobFx(s, i, 'knife', 'more'), hk = kx > 0 ? 'meat' : 'hide'; // doué : un morceau de plus ; novice : la peau abîmée (knack_jobs.js)
  if (kx > 0 || (kx < 0 && loot && (loot.hide | 0) > 0)) { inv[hk] = Math.max(0, (inv[hk] | 0) + kx); if (loot) loot[hk] = (loot[hk] | 0) + kx; more[hk] = (more[hk] | 0) + kx; }
  gainXp(s, i, D.TRAQUE, XP.butcher + 2 * (n.stage | 0)); knackUse(s, i, 'knife', KN.pts.tool); if ((n.level | 0) >= 6) knackFeat(s, i, 'knife'); // la main du dépeceur ; une grande bête = l'épreuve (knack_trial.js)
  return more;
}

// La Terre rend plus à qui la connaît : bois et cueillette en plus par geste (interact_env.js).
export const yieldBonus = (s, i) => { const L = discLevel(s, i, D.TERRE); return L >= 50 ? 2 : L >= 25 ? 1 : 0; };

// Ce que vaut un coup porté par a sur t : rien contre un mannequin passé le niveau 15, peu contre bien plus faible que soi.
function worth(s, a, t, d, base, perRank) {
  const x = getNpc(s, a, A), y = getNpc(s, t, B);
  if (y.bitFlags & FL.DUMMY) return discLevel(s, a, d) >= XP.dummyCap ? 0 : base * XP.dummy;
  return (base + perRank * y.level) * (y.level < x.level - XP.gap ? XP.weak : 1);
}

function onHit(s, M, e) {
  const a = e.a, t = e.d; if (a == null || t == null || a === t) return;
  if (M.by[t] !== undefined && M.by[t] !== a) M.as = { t, by: M.by[t] }; // celui qui l'avait entamé juste avant
  M.by[t] = a;
  if (e.env) { gainXp(s, a, D.MELEE, XP.shove); return; }
  const d = armDisc(s, a); M.last = { t, ranged: d === D.TIR, part: e.part | 0 };
  gainXp(s, a, d, worth(s, a, t, d, XP.hit, XP.hitRank) * (e.crit ? 1.5 : 1));
  if (!(fl(s, t) & FL.DUMMY)) addEffort(s, a, 1);
  useWeapon(s, a, t);
}

function onDeath(s, M, e) {
  const v = e.idx, k = e.by >= 0 ? e.by : M.by[v]; // by absent ou −1 (hémorragie, feu) : le dernier à l'avoir touché
  delete M.by[v];
  if (s.ext[v] && s.ext[v].follow) bondDeath(s, v);
  if (k === undefined || k === v || k < 0 || !(v >= 0 && v < s.npcCount)) return;
  const d = armDisc(s, k), beast = !!(fl(s, v) & FL.BEAST);
  gainXp(s, k, d, worth(s, k, v, d, XP.kill, XP.killRank));
  if (beast) gainXp(s, k, D.TRAQUE, worth(s, k, v, D.TRAQUE, XP.hunt, XP.huntRank)); // tuer une bête, c'est aussi chasser
  if (fl(s, v) & FL.DUMMY) return;
  weaponKill(s, k, v);
  featKill(s, k, v, M.last && M.last.t === v ? M.last : { ranged: d === D.TIR, part: 0 });
  if (inSquad(s, k)) { bondKill(s, k, v, M.as && M.as.t === v ? M.as.by : -1); tameKill(s, k); }
}

function onCare(s, M, a, t, k) { // un soin par personne et par instant, quel que soit le nombre d'événements qui le racontent
  const key = a + ':' + s.tick; if (a == null || M.care === key) return; M.care = key;
  gainXp(s, a, D.REMEDES, k === 'tourniquet' ? XP.tourniquet : XP.heal);
  if (t != null && t !== a) bondHeal(s, a, t);
}

function onCraft(s, e) {
  const cat = e.cat || craftCat(e.out), n = Math.max(1, e.n | 0);
  practice(s, e.idx, CRAFT_D[cat] !== undefined ? CRAFT_D[cat] : D.TERRE, (XP.craft[cat] || XP.craft.build) * Math.min(n, 5), EFFORT[cat] | 0);
  if (cat === 'food') featMeal(s, e.idx, e.out);
  if (e.uid) featForge(s, e.idx, s.items.find((it) => it.uid === e.uid));
}

function onHeir(s, from, to) { // l'héritier reprend les armes du défunt et une part de ce qu'il savait (ce qu'on apprend en regardant)
  inherit(s, from, to);
  const old = s.ext[from] && s.ext[from].dx; if (!old) return;
  const dx = learn(s, to);
  for (let d = 0; d < dx.length; d++) dx[d] = Math.max(dx[d], Math.min(Math.round(old[d] * XP.heir), xpFor(25) - 1)); // jamais au-delà du premier palier
}

// Lit un lot d'événements de la simulation (appelé par state.drainSimEvents, une fois par image).
export function feedPractice(s, ev) {
  const M = mem(s), p = s.playerIdx;
  for (const e of ev) {
    switch (e.t) {
      case 'hit': onHit(s, M, e); break;
      case 'miss': if (e.a != null) gainXp(s, e.a, armDisc(s, e.a), XP.miss); break;
      case 'death': onDeath(s, M, e); break;
      case 'scuffle': if (e.dead && s.ext[e.a] && s.ext[e.a].tamed) tameKill(s, e.a); break; // la bête apprivoisée a chassé seule
      case 'guard': gainXp(s, e.idx, D.MELEE, XP.guard); break;
      case 'block': gainXp(s, e.d, D.MELEE, XP.block); break;
      case 'shove': gainXp(s, e.a, D.MELEE, e.ok ? XP.shove : XP.miss); break;
      case 'throw': gainXp(s, e.a, D.TIR, XP.toss); break;
      case 'care': onCare(s, M, e.a, e.d, e.k); break;
      case 'ally_heal': onCare(s, M, e.idx, e.of, 'heal'); break;
      case 'use': if (e.key === 'bandage' || e.key === 'tourniquet') onCare(s, M, e.idx, null, e.key); break;
      case 'down': bondDown(s, e.idx); break;
      case 'revive': gainXp(s, e.by, D.REMEDES, XP.revive); bondRevive(s, e.by, e.idx); break;
      case 'crafted': onCraft(s, e); break;
      case 'placed': if (e.kind === 'harvest' && p >= 0 && (e.by == null || e.by === p)) { if (e.sub === 'tree') practice(s, p, D.TERRE, XP.chop, 3); else if (e.sub === 'bush') practice(s, p, D.TERRE, XP.gather, 1); else practice(s, p, D.FORGE, XP.mine, 3); } break;
      case 'tamed': if (p >= 0) { gainXp(s, p, D.TRAQUE, XP.tame); if (e.adult) feat(s, p, D.TRAQUE, 0); } break;
      case 'beast_stage': if (e.st >= 3 && p >= 0) feat(s, p, D.TRAQUE, 1); break;
      case 'trap': if (p >= 0 && e.idx !== p) gainXp(s, p, D.TRAQUE, XP.trap); break;
      case 'spell': if (e.ok) gainXp(s, e.idx, D.CERCLE, XP.spell + (e.held | 0) * 4); break;
      case 'ritual': gainXp(s, e.idx, D.CERCLE, XP.ritual * (e.ok ? 1 : 0.5)); break;
      case 'succession': onHeir(s, e.from, e.to); break;
      case 'combat_end': M.by = {}; M.as = M.last = null; nameDue(s); if (p >= 0 && fl(s, p) & FL.ALIVE) bondWin(s); break;
      case 'sleep': if (e.idx === p && e.mins >= XP.campMin && M.camp !== s.day) { M.camp = s.day; bondCamp(s); } break;
      default:
    }
  }
}

// Branche la pratique sur la simulation (une fois par partie, nouvelle ou chargée).
export function installProgress(s) {
  if (!s.taps) s.taps = [];
  if (!s.taps.includes(feedPractice)) s.taps.push(feedPractice);
  if (!s.taps.includes(feedKnack)) s.taps.push(feedKnack); // rangs de maîtrise des gestes, novice à génie (knack.js)
  if (!s.taps.includes(feedTrial)) s.taps.push(feedTrial); // épreuves du génie : les exploits que le monde a vus (knack_trial.js)
  if (s.playerIdx >= 0) learn(s, s.playerIdx);
  return s;
}
