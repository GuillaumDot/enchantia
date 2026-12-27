// www/src/online_pass.js — Le passeport d'un joueur en ligne (pur) : ce que les autres voient de lui, rien de plus. Un nom, un corps,
// l'équipement porté, une carrure. Écrit par packPass depuis le héros de la partie, relu par readPass : tout ce qui vient du réseau est
// inconnu, donc borné ou refusé (index dans des listes connues, clés d'objets qui existent, nom nettoyé par cleanHero). Jamais une clé libre.
//   packPass(s, i) -> { v, n, b: [sexe, teint, coiffure, couleur, barbe], g: [arme, armure, main gauche, tête], c: [niveau, PV max, forme, graisse, classe] }
//   readPass(x)    -> le même, propre, ou null ;  readPass.wear(s, i, p) l'applique à l'être i (le héros de l'île, ou un joueur distant)
import { getNpc, setNpc } from './state.js';
import { HERO_OPTS, cleanHero, heroExt } from './hero_start.js';
import { itemInfo } from './inventory.js';
import { DISC, D, classDisc, xpFor, RANK_STEP } from './disciplines.js';

export const PASS = Object.freeze({ V: 1, SLOTS: ['weapon', 'armor', 'off', 'head'], HP: [60, 220], LVL: 15 });
const N = {};
const near = (list, v) => Math.max(0, list.indexOf(v)), keyAt = (list, k) => Math.max(0, list.findIndex((o) => o[0] === k));
const int = (v, a, z, d = a) => (Number.isFinite(+v) ? Math.max(a, Math.min(z, Math.trunc(+v))) : d);

function piece(slot, k) { // une pièce portée : elle existe et va bien là ; sinon rien
  if (typeof k !== 'string' || !/^[a-z0-9_]{1,40}$/.test(k) || k in Object.prototype) return null;
  try { const i = itemInfo(k); return i && i.slot === slot ? k : null; } catch (e) { return null; }
}

export function packPass(s, i = s.playerIdx) {
  const e = s.ext[i] || {}, n = getNpc(s, i, N), L = e.look || {}, g = e.gear || {};
  return { v: PASS.V, n: String(e.name || '').slice(0, 16), b: [e.sex & 1, near(HERO_OPTS.skin, L.skin), keyAt(HERO_OPTS.hair, L.hair), near(HERO_OPTS.hairCol, L.hc), keyAt(HERO_OPTS.beard, L.beard)],
    g: PASS.SLOTS.map((k) => piece(k, g[k])), c: [n.level | 0, n.maxHp | 0, n.bodyFitness | 0, n.bodyFat | 0, n.primaryDisc | 0] };
}

export function readPass(x) {
  if (!x || typeof x !== 'object' || x.v !== PASS.V || !Array.isArray(x.b) || !Array.isArray(x.g) || !Array.isArray(x.c)) return null;
  const b = [int(x.b[0], 0, 1), int(x.b[1], 0, 5), int(x.b[2], 0, HERO_OPTS.hair.length - 1), int(x.b[3], 0, 8), int(x.b[4], 0, HERO_OPTS.beard.length - 1)];
  const n = cleanHero({ name: typeof x.n === 'string' ? x.n.slice(0, 40) : '', sex: b[0] }, b[1] * 7 + b[3]).name;
  const g = PASS.SLOTS.map((k, i) => piece(k, x.g[i])); if (g[2] && g[0] && itemInfo(g[0]).two) g[2] = null; // une arme à deux mains et rien d'autre
  return { v: PASS.V, n, b, g, c: [int(x.c[0], 1, PASS.LVL), int(x.c[1], ...PASS.HP, 100), int(x.c[2], 40, 200, 104), int(x.c[3], 40, 200, 88), int(x.c[4], 0, 7)] };
}

const skills = (lv, cls) => DISC.map((_, d) => xpFor(Math.min(100, d === classDisc(cls) ? RANK_STEP * lv - 2 : d === D.MELEE ? RANK_STEP * lv >> 1 : lv))); // ce qu'il sait faire vient de sa classe et de son niveau : le même calcul sur tous les téléphones
readPass.wear = (s, i, p) => { // nom, corps, équipement, carrure ; le reste de ext (sac, métier, passé) reste vide : rien d'autre ne voyage
  const e = s.ext[i] || (s.ext[i] = {}), [lv, hp, fit, fat, cls] = p.c, look = heroExt({ name: p.n, sex: p.b[0], skin: p.b[1], hair: HERO_OPTS.hair[p.b[2]][0], hairCol: p.b[3], beard: HERO_OPTS.beard[p.b[4]][0] });
  Object.assign(e, { perks: [], traits: [], spells: {}, points: 0, inv: {}, age: 30, cls, dx: skills(lv, cls) }, look, { gear: { weapon: p.g[0] || 'fists', armor: p.g[1], off: p.g[2], head: p.g[3] } });
  setNpc(s, i, { level: lv, maxHp: hp, hp, bodyFitness: fit, bodyFat: fat, primaryDisc: cls, hunger: 0, thirst: 0, fatigue: 0, cold: 0, injuryFlags: 0, posture: 0, moral: 128 });
  return e;
};
