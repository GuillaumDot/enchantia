// www/src/npc_bonds.js — Liens et mémoire des PNJ (pur, 0 DOM/Three/aléa). Chaque habitant garde une opinion du joueur (ext.op, -100..100,
// sauvegardée avec ext) nourrie par ce qu'il a VU : tuer un loup près du bourg, abattre un brigand, frapper un villageois ou une bête de
// ferme. Les ragots font le reste : chaque nuit l'opinion de chacun glisse vers celle de son bourg. Entre eux, les PNJ sont parents, amis,
// rivaux ou simples voisins (déterministe), ce qui colore leurs bavardages. L'opinion change l'accueil (npc_barks) et vaut un cadeau.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { isPredator } from './beast_mood.js';
import { provide, handOver } from './outfit.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {};
export const DEEDS = Object.freeze({ slay_beast: 6, slay_bandit: 9, slay_civil: -45, slay_stock: -16, gift: 10, help: 12, theft: -20 });
export const TONE = Object.freeze({ warm: 30, cold: -20, fear: -60, gift: 50 });
const clamp = (v) => Math.max(-100, Math.min(100, v));
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

export const opinionOf = (s, i) => (s.ext[i] && s.ext[i].op) | 0;
export function addOpinion(s, i, d) { const e = ext(s, i); e.op = clamp((e.op | 0) + d); return e.op; }

// Ton de l'accueil selon l'opinion : 'warm' (ami du bourg), 'cold' (on se méfie), 'fear' (on a peur de lui), '' (neutre).
export const toneOf = (op) => (op <= TONE.fear ? 'fear' : op <= TONE.cold ? 'cold' : op >= TONE.warm ? 'warm' : '');

// Nature de l'acte quand le joueur (ou les siens) tue idx : clé de DEEDS, ou null si personne n'en pense rien.
export function deedOfDeath(s, idx) {
  const n = getNpc(s, idx, V), e = s.ext[idx] || {};
  if (e.follow || e.tamed || n.faction === 0) return null;
  if (n.bitFlags & FL.BEAST) return e.farm !== undefined || e.cart !== undefined || (e.mst >= 0 && e.mst !== s.playerIdx) ? 'slay_stock' : isPredator(n, e) || e.boss || (n.beastVar & 3) === 1 ? 'slay_beast' : null;
  return n.bitFlags & FL.HOSTILE || n.faction >= 2 ? 'slay_bandit' : 'slay_civil';
}

// Les témoins (habitants éveillés à moins de r cases de x, y) ajustent leur opinion. Retourne { n, d } : nombre de témoins et variation.
export function witness(s, kind, x, y, r = 10) {
  const d = DEEDS[kind] | 0; let k = 0;
  if (!d) return { n: 0, d: 0 };
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & FL.ASLEEP || (s.rt && s.rt[i] && s.rt[i].in)) continue;
    if (Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) > r) continue;
    addOpinion(s, i, d); k++;
    if (d < 0) setNpc(s, i, { moral: n.moral - 20 });
  }
  return { n: k, d };
}

// Lien entre deux PNJ : 'kin' (même foyer), 'friend', 'rival', 'neighbour' (même bourg), 'stranger'.
export function bondOf(s, a, b) {
  const A = s.ext[a] || {}, B = s.ext[b] || {};
  if (A.spouse === b || B.spouse === a || A.kin === b || B.kin === a || A.sib === b || B.sib === a || (A.fam !== undefined && A.fam === B.fam && A.town === B.town)) return 'kin';
  if (A.town === undefined || A.town !== B.town) return A.grp !== undefined && A.grp === B.grp ? 'friend' : 'stranger';
  const h = (hash2D(Math.min(a, b), Math.max(a, b), s.seed ^ 0x0b0d) >>> 0) % 7;
  return h === 0 ? 'rival' : h <= 2 ? 'friend' : 'neighbour';
}

// Opinion moyenne d'un bourg (habitants vivants).
export function townOpinion(s, town) {
  let sum = 0, k = 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === town && getNpc(s, i, N).bitFlags & FL.ALIVE) { sum += e.op | 0; k++; } }
  return k ? sum / k : 0;
}

// Chaque nouveau jour : les ragots. L'opinion de chacun fait un quart du chemin vers celle du bourg ; les rancunes légères s'effacent.
export function stepBondsDay(s) {
  const sum = {}, cnt = {};
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town !== undefined && getNpc(s, i, N).bitFlags & FL.ALIVE) { sum[e.town] = (sum[e.town] | 0) + (e.op | 0); cnt[e.town] = (cnt[e.town] | 0) + 1; } }
  let moved = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || !cnt[e.town]) continue;
    const op = e.op | 0, avg = sum[e.town] / cnt[e.town], next = clamp(Math.round(op + (avg - op) * 0.25 - (Math.abs(op) < 12 ? Math.sign(op) : 0)));
    if (next !== op) { e.op = next; moved++; }
    if (e.gift) e.gift = 0; // un cadeau par jour
  }
  return moved;
}

// Un habitant qui estime le joueur lui glisse de quoi manger, une fois par jour. Retourne la clé de l'objet donné ou null.
export function greetGift(s, i) {
  const e = s.ext[i], n = getNpc(s, i, N);
  if (!e || e.gift || (e.op | 0) < TONE.gift || !(n.bitFlags & FL.CIVIL) || (n.ageLife & 7) < 3 || s.playerIdx < 0) return null;
  const key = ['bread', 'cheese', 'bandage'][(hash2D(i, s.day, s.seed) >>> 0) % 3];
  if (!((e.inv || {})[key] > 0) && !provide(s, i, key, 1, { keep: 4 })) return null; // de son sac, sinon acheté de sa bourse au bourg : pas de pain, pas de cadeau
  if (s.rt && s.rt[i]) s.rt[i].gvT = s.tick + 45; // il s'arrête pour le donner (npc_routine.js)
  e.gift = 1; ext(s, s.playerIdx); handOver(s, i, key, 1); s.events.push({ t: 'hand', idx: i, from: i, to: s.playerIdx, k: 'gift', key, pay: 0, tick: s.tick }); // de la main à la main (duo_fx.js)
  return key;
}
