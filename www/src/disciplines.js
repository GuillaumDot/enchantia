// www/src/disciplines.js — Les 7 disciplines, du niveau 1 au niveau 100 (pur, headless, 0 aléa). On ne « monte » pas un héros : on
// devient ce qu'on fait. Chaque geste réel nourrit sa discipline (practice.js) ; quatre paliers ferment la route tant qu'on ne les a
// pas mérités : 25 = la leçon d'un Maître vivant, 50 = un exploit réel, 75 = la leçon d'un Grand Maître, 100 = un exploit de légende.
// Franchir 50 engage une Voie ; un personnage n'a que deux Voies, ses autres disciplines s'arrêtent à 49 (profils uniques).
// Mémoire : ext.dx = expérience des 7 disciplines, ext.dg = paliers ouverts (4 bits par discipline), ext.dw = les deux Voies. Seuls le
// héros et les siens les portent ; les 350 autres habitants tirent leurs niveaux de leur métier et de leur rang (rien à sauvegarder).
import { MATH_CAPS } from './data_world.js';
import { PERKS } from './data_gear.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { unlockPerk } from './progression.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const DISC = Object.freeze([
  { k: 'melee', fr: 'Mêlée', ico: 'sword', by: 'frapper au contact, bousculer, tenir sa garde' },
  { k: 'tir', fr: 'Tir', ico: 'bow', by: 'tirer à l\'arc, à l\'arbalète, à la fronde' },
  { k: 'forge', fr: 'Forge', ico: 'ingot:iron', by: 'fondre, forger, tailler, extraire le minerai' },
  { k: 'remedes', fr: 'Remèdes', ico: 'potion', by: 'panser, garrotter, distiller, préparer' },
  { k: 'terre', fr: 'Terre', ico: 'wheat', by: 'abattre, cueillir, pêcher, cuisiner' },
  { k: 'traque', fr: 'Traque', ico: 'pelt', by: 'chasser, dépecer, piéger, apprivoiser' },
  { k: 'cercle', fr: 'Cercle', ico: 'campfire', by: 'tracer les cercles, mener les rituels' }
]);
export const D = Object.freeze({ MELEE: 0, TIR: 1, FORGE: 2, REMEDES: 3, TERRE: 4, TRAQUE: 5, CERCLE: 6 });
export const TIERS = Object.freeze([[100, 'Légende'], [75, 'Maître'], [50, 'Expert'], [25, 'Compagnon'], [1, 'Apprenti']]);
// Paliers : niveau fermé tant que la condition n'est pas remplie. need = niveau minimum du maître qui enseigne.
export const GATES = Object.freeze([{ lvl: 25, kind: 'master', need: 50 }, { lvl: 50, kind: 'feat' }, { lvl: 75, kind: 'master', need: 80 }, { lvl: 100, kind: 'feat' }]);
export const WAYS = 2, WAY_LVL = 50, RANK_STEP = 7, RANK_MAX = 15;
const CLASS_DISC = [0, 1, 6, 3, 2, 4, 5, 5]; // guerrier, rôdeur, mage, prêtre, forgeron, paysan, chasseur, roublard
// Talents : chacun demande un niveau dans sa discipline (et un point, gagné tous les 10 niveaux de n'importe quelle discipline).
export const PERK_REQ = Object.freeze({ hardy: [0, 10], piercer: [0, 20], quickstep: [0, 30], banker: [0, 40], steady_hand: [1, 10], keen_eye: [1, 20],
  miner: [2, 10], sapper: [2, 20], forgemaster: [2, 30], bonesetter: [3, 20], iron_lungs: [4, 10], green_thumb: [4, 10], angler: [4, 20], steward: [4, 30], butcher: [5, 10] });

const clamp = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const mem = (s) => s.pr || (s.pr = { gate: {}, by: {}, eff: {} }); // mémoire de travail, jamais sauvegardée

// Expérience totale pour atteindre le niveau L, et son inverse exact (la racine d'un carré parfait est exacte).
export const xpFor = (L) => 5 * (L - 1) * (L + 2);
export const levelFor = (xp) => clamp(1, 100, 1 + Math.floor((Math.sqrt(225 + 20 * Math.max(0, xp)) - 15) / 10));
export const tierOf = (lvl) => TIERS.find((t) => lvl >= t[0])[1];
export const classDisc = (cls) => CLASS_DISC[(cls | 0) % CLASS_DISC.length];

// Niveau tiré du métier et du rang (habitant sans mémoire propre) : sa discipline de métier suit son rang, la seconde est à mi-chemin.
function derived(n, d) {
  if (n.bitFlags & FL.BEAST) return 0;
  const L = Math.max(1, n.level | 0), h = hash2D(n.entityId | 0, d, 0xD15C) >>> 0, top = RANK_STEP * L - 3 + (h % 3);
  if (d === classDisc(n.primaryDisc)) return clamp(1, 100, top);
  if (d === classDisc(n.secondaryDisc)) return clamp(1, 60, (top >> 1) + (h % 3));
  return clamp(1, 30, 1 + (h >>> 4) % Math.max(1, L));
}

export function discLevel(s, i, d) {
  const e = s.ext[i];
  return e && e.dx ? levelFor(e.dx[d]) : e && e.trn && e.trn[d] > 0 && d <= D.TIR ? levelFor(xpOf(s, i, d)) : derived(getNpc(s, i, N), d);
}
// Expérience de i dans d : la sienne, ou celle de son métier plus ce que l'exercice lui a donné (ext.trn, train.js).
function xpOf(s, i, d) { const e = s.ext[i]; return e && e.dx ? e.dx[d] : xpFor(Math.max(1, derived(getNpc(s, i, N), d))) + ((e && e.trn && d <= D.TIR && e.trn[d]) | 0); }
export function discLevels(s, i) { const out = []; for (let d = 0; d < DISC.length; d++) out.push(discLevel(s, i, d)); return out; }
export function topLevel(s, i) { let m = 0; for (let d = 0; d < DISC.length; d++) { const l = discLevel(s, i, d); if (l > m) m = l; } return m; } // le « niveau » affiché : la meilleure discipline (sans allocation : lu par le HUD à chaque image)

// Donne une mémoire propre au personnage (héros, recrue) : ses niveaux tirés du métier deviennent son expérience de départ.
export function learn(s, i) {
  const e = ext(s, i); if (e.dx) return e.dx;
  const n = getNpc(s, i, N), lv = []; for (let d = 0; d < DISC.length; d++) lv.push(derived(n, d));
  e.dx = lv.map((L, d) => xpFor(Math.max(1, L)) + ((e.trn && d <= D.TIR && e.trn[d]) | 0)); if (e.trn) e.trn[0] = e.trn[1] = 0; // ce qu'il devait à l'exercice lui reste
  const w = lv.map((L, d) => [L, d]).filter((x) => x[0] >= WAY_LVL).sort((a, b) => b[0] - a[0]).slice(0, WAYS).map((x) => x[1]);
  if (w.length) e.dw = w;
  let g = 0; lv.forEach((L, d) => GATES.forEach((G, k) => { if (L >= G.lvl) g |= 1 << (d * 4 + k); })); // un vétéran a déjà passé ses paliers
  if (g) e.dg = g;
  return e.dx;
}

export const waysOf = (s, i) => { const e = s.ext[i]; if (e && e.dx) return e.dw || []; const n = getNpc(s, i, N), p = classDisc(n.primaryDisc); return derived(n, p) >= WAY_LVL ? [p] : []; };
export const gateOpen = (s, i, d, g) => { const e = s.ext[i]; return !!e && !!(((e.dg | 0) >> (d * 4 + g)) & 1); };

// Prochain palier fermé de la discipline d : { g, lvl, kind, need } ; null si la route est libre jusqu'à 100.
export function nextGate(s, i, d) {
  const lvl = discLevel(s, i, d);
  for (let g = 0; g < GATES.length; g++) if (lvl < GATES[g].lvl && !gateOpen(s, i, d, g)) return { g, ...GATES[g] };
  return null;
}

// Plus haut niveau atteignable aujourd'hui : borné par le prochain palier fermé et par la règle des deux Voies.
export function ceilOf(s, i, d) {
  const g = nextGate(s, i, d), w = waysOf(s, i);
  return Math.min(g ? g.lvl - 1 : 100, w.length >= WAYS && !w.includes(d) ? WAY_LVL - 1 : 100);
}

// Ouvre un palier (leçon reçue, exploit accompli). Un exploit compte même s'il est accompli avant d'atteindre le palier.
export function openGate(s, i, d, g) {
  if (gateOpen(s, i, d, g)) return false;
  const e = ext(s, i); learn(s, i); e.dg = (e.dg | 0) | (1 << (d * 4 + g));
  s.events.push({ t: 'disc_gate', idx: i, d, g, open: 1, tick: s.tick });
  return true;
}

const grows = (s, i) => { const e = s.ext[i], f = s.dv.getUint32(i * 64 + 32, true); return !!(f & FL.ALIVE) && !(f & FL.BEAST) && (i === s.playerIdx || !!(e && (e.follow || e.dx))); };

function rankSync(s, i, top) { // le rang (n.level, lu par le combat et les relations) suit la meilleure discipline ; +6 PV par rang
  const n = getNpc(s, i, N), want = clamp(1, RANK_MAX, 1 + Math.floor(top / RANK_STEP));
  if (want <= n.level) return 0;
  const hp = Math.min(MATH_CAPS.HP_HUMAN[1], n.maxHp + 6 * (want - n.level));
  setNpc(s, i, { level: want, maxHp: hp, hp: Math.min(hp, n.hp + (hp - n.maxHp)) });
  return want;
}

// Expérience gagnée par la pratique. Retourne ce qui a réellement été appris (0 si un palier ou la règle des Voies ferme la route).
export function gainXp(s, i, d, amt) {
  if (!(amt > 0) || d < 0 || d >= DISC.length || i < 0 || !grows(s, i)) return 0;
  const e = ext(s, i), dx = learn(s, i), lv = levelFor(dx[d]), top = ceilOf(s, i, d);
  const got = Math.max(0, Math.min(Math.round(amt), xpFor(top + 1) - 1 - dx[d]));
  if (!got) {
    const M = mem(s), key = i + ':' + d;
    if (top < 100 && M.gate[key] !== s.day) { M.gate[key] = s.day; const g = nextGate(s, i, d); s.events.push({ t: 'disc_gate', idx: i, d, g: g && g.lvl - 1 === top ? g.g : -1, lvl: top, tick: s.tick }); }
    return 0;
  }
  dx[d] += got;
  const nl = levelFor(dx[d]);
  if (nl === lv) return got;
  for (let L = lv + 1; L <= nl; L++) if (L % 10 === 0) { e.points = (e.points | 0) + 1; s.events.push({ t: 'talent', idx: i, tick: s.tick }); }
  if (nl >= WAY_LVL && !(e.dw || []).includes(d)) e.dw = (e.dw || []).concat(d); // une Voie s'engage en franchissant 50
  rankSync(s, i, Math.max(...dx.map(levelFor)));
  s.events.push({ t: 'disc_up', idx: i, d, lvl: nl, tier: tierOf(nl) !== tierOf(lv) ? tierOf(nl) : '', tick: s.tick });
  return got;
}

// L'exercice au mannequin et à la cible (train.js) : le héros et les siens apprennent comme d'habitude ; un habitant sans mémoire propre garde
// ces points à part (ext.trn), au-dessus de ce que donne son métier. Les paliers valent pour lui aussi : l'exercice seul n'en passe aucun.
// Quand les armes sont son métier, son rang suit : il monte dès qu'il vaut l'homme du rang au-dessus, et les points déjà comptés s'effacent.
gainXp.slow = (s, i, d, amt) => {
  const e = s.ext[i]; if (!e || !(amt > 0) || d > D.TIR) return 0; if (grows(s, i)) return gainXp(s, i, d, amt);
  const n = getNpc(s, i, N), b = derived(n, d); if (!(n.bitFlags & FL.ALIVE) || !b) return 0;
  const t = e.trn || (e.trn = [0, 0, 0, 0]), x0 = xpFor(b), g = GATES.find((q) => q.lvl > b), lv = levelFor(x0 + t[d]), got = Math.max(0, Math.min(Math.round(amt), xpFor(g ? g.lvl : 100) - 1 - x0 - t[d])); if (!got) return 0;
  t[d] += got; const nl = levelFor(x0 + t[d]); if (nl === lv) return got;
  if (d === classDisc(n.primaryDisc) && n.level < RANK_MAX) {
    const up = derived({ ...n, level: Math.max(1, n.level | 0) + 1 }, d);
    if (nl >= up) { t[d] = Math.max(0, x0 + t[d] - xpFor(up)); const hp = Math.min(MATH_CAPS.HP_HUMAN[1], n.maxHp + 6); setNpc(s, i, { level: Math.max(1, n.level | 0) + 1, maxHp: hp, hp: Math.min(hp, n.hp + hp - n.maxHp) }); }
  }
  s.events.push({ t: 'trained', idx: i, d, lvl: nl, tick: s.tick });
  return got;
};

// État d'un talent pour le personnage i : { ok, d, lvl, have, cost, own } (ok = niveau requis atteint et points suffisants).
export function perkState(s, i, k) {
  const p = PERKS[k], e = s.ext[i] || {}, r = PERK_REQ[k] || [0, 1];
  if (!p) return null;
  const have = discLevel(s, i, r[0]), own = (e.perks || []).includes(k);
  return { ok: !own && have >= r[1] && (e.points | 0) >= p.cost, d: r[0], lvl: r[1], have, cost: p.cost, own };
}
export function learnPerk(s, i, k) { const st = perkState(s, i, k); return !!st && st.ok && unlockPerk(s, i, k); }

// Résumé pour la fiche : une ligne par discipline { d, fr, ico, by, lvl, tier, ratio (vers le niveau suivant), cap, way, gate }.
export function discSummary(s, i) {
  const e = s.ext[i] || {}, w = waysOf(s, i);
  return DISC.map((x, d) => {
    const lvl = discLevel(s, i, d), xp = xpOf(s, i, d), a = xpFor(lvl), b = xpFor(lvl + 1);
    return { d, fr: x.fr, ico: x.ico, by: x.by, lvl, tier: tierOf(lvl), ratio: lvl >= 100 ? 1 : (xp - a) / (b - a), cap: ceilOf(s, i, d), way: w.includes(d), shut: w.length >= WAYS && !w.includes(d), gate: nextGate(s, i, d) };
  });
}
