// www/src/letters.js — Lire et écrire (pur, 0 DOM/Three/aléa). Savoir ses lettres n'est donné qu'à une partie du monde : le clerc,
// le prêtre, le mage et l'éclaireur qui dresse les cartes écrivent ; le marchand et l'aubergiste lisent leurs comptes ; la plupart des
// paysans ne lisent pas. Rien n'est tiré au hasard : le métier, l'origine et le tempérament (hero_traits.js) et la vivacité d'esprit de
// chacun (déduite de la graine) font ses lettres. Rien n'est sauvegardé pour les habitants ; le héros seul garde son apprentissage
// (ext.lt, points de lettres), nourri par les leçons d'un lettré, l'abécédaire, la lecture et l'écriture.
// Échelle : 0 illettré (des signes), 1 déchiffre (un mot sur deux), 2 lit, 3 écrit (lettres, copies, cartes), 4 lettré (livres).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const LIT = Object.freeze({ xp: Object.freeze([0, 10, 40, 90, 160]), lesson: 12, price: 4, abc: 6, read: 2, write: 3, alone: 2 }); // alone : niveau qu'on atteint sans maître
export const LIT_FR = Object.freeze(['illettré', 'déchiffre', 'lit', 'écrit', 'lettré']);
const ROLE = { scholar: 4, priest: 3, scout: 3, merchant: 2, warlord: 2, cultist: 2, guard: 1, smith: 1, hunter: 1, wanderer: 1, farmer: 0, beggar: 0, bandit: 0, raider_bow: 0 };
const ORI = { novice: 2, bastard: 2, peddler: 1, pilgrim: 1, jester: 1 }; // un passé qui a croisé les livres (même déchu : le mendiant défroqué lit encore)
const HERO = { novice: 90, bastard: 90, peddler: 40, pilgrim: 10, jester: 10 }; // points de lettres du héros selon l'origine choisie
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const litLevel = (xp) => { let l = 0; while (l < 4 && xp >= LIT.xp[l + 1]) l++; return l; };
export const witOf = (s, i) => (hash2D(getNpc(s, i, N).entityId | 0, 0x1e77, 3) >>> 0) % 100; // vivacité d'esprit (0-99), stable
// Lettres d'un habitant, déduites de ce qu'il est (rien de sauvegardé).
function derived(s, i, n, e) {
  const role = npcRole(n, e);
  if (role === 'child') { const p = e && e.parents; return p && (e.age | 0) >= 9 && p.some((j) => j >= 0 && j !== i && literacy(s, j) >= 3) ? 1 : 0; } // l'enfant du clerc ânonne déjà
  const t = traitsOf(s, i), w = witOf(s, i);
  let l = (ROLE[role] ?? 1) + (ORI[t.origin.k] | 0) + (t.temper.k === 'curious' ? 1 : 0);
  if (e && e.job === 'innkeeper') l = Math.max(l, 2); // l'ardoise des comptes
  if (w >= 85) l++; else if (w < 20) l--;
  return clamp(l, 0, 4);
}
// Points de lettres : appris (ext.lt), sinon l'origine choisie par le héros, sinon ce que l'être est (héritier, recrue, habitant).
export function lettersXp(s, i) {
  const e = s.ext[i]; if (e && e.lt != null) return e.lt;
  if (i === s.playerIdx && e && e.ori != null && e.ori >= 0) return HERO[traitsOf(s, i).origin.k] | 0;
  return LIT.xp[derived(s, i, getNpc(s, i, N), e)];
}

// Lettres d'un être : 0 à 4.
export function literacy(s, i) {
  if (!(i >= 0 && i < s.npcCount) || getNpc(s, i, N).bitFlags & FL.BEAST) return 0;
  return litLevel(lettersXp(s, i));
}
literacy.fr = (s, i) => LIT_FR[literacy(s, i)];

// Gagne des points de lettres (héros, recrue). cap : niveau qu'on ne dépasse pas par ce moyen. { lvl, up }
export function gainLetters(s, i, xp, cap = 4) {
  const e = s.ext[i] || (s.ext[i] = { inv: {}, gear: { weapon: 'fists', armor: null } }), was = literacy(s, i), base = lettersXp(s, i);
  if (was >= cap) { if (e.lt == null) e.lt = base; return { lvl: was, up: false }; }
  e.lt = Math.min(base + xp, LIT.xp[Math.min(4, cap)] + (cap >= 4 ? 99 : 0));
  const lvl = litLevel(e.lt), up = lvl > was;
  if (up) s.events.push({ t: 'letters', idx: i, lvl, tick: s.tick });
  return { lvl, up };
}

// Leçon de lettres chez un lettré (prêtre, clerc, mage, scribe) : une par jour, payée au maître, jamais au-delà de ses lettres à lui.
export function lessonLetters(s, t, i = s.playerIdx) {
  const L = literacy(s, t), me = literacy(s, i), e = s.ext[i] || {}, p = getNpc(s, i, P), m = getNpc(s, t, N);
  if (L < 3) return { ok: false, text: 'Moi ? Je ne saurais pas t\'apprendre ce que je sais à peine.' };
  if (me >= L) return { ok: false, text: 'Tu en sais autant que moi. Va lire.' };
  if (e.lsd === s.day) return { ok: false, text: 'Une leçon par jour. Les lettres entrent mieux après une nuit.' };
  if (p.copper < LIT.price) return { ok: false, text: `La leçon coûte ${LIT.price} cuivres. Le papier n'est pas gratuit.` };
  setNpc(s, i, { copper: p.copper - LIT.price }); setNpc(s, t, { copper: m.copper + LIT.price });
  e.lsd = s.day; const r = gainLetters(s, i, LIT.lesson, L);
  s.events.push({ t: 'lesson_letters', idx: i, by: t, tick: s.tick });
  return { ok: true, up: r.up, lvl: r.lvl, text: r.up ? `Bien. Tu ${['ne sais rien', 'déchiffres', 'lis', 'écris', 'es lettré'][r.lvl]} désormais.` : 'Encore. Trace ces lettres jusqu\'à ce que ta main les sache.' };
}

// Ce qu'un lecteur tire d'une ligne : tout (2+), un mot sur deux (1), des signes (0). Les nombres se lisent dès qu'on déchiffre.
export function garble(line, lvl, seed = 0) {
  if (lvl >= 2 || !line) return line;
  let k = 0;
  return line.replace(/[A-Za-zÀ-ÿ'’-]+/g, (w) => {
    k++;
    if (lvl === 1) return w.length <= 3 || ((hash2D(seed, k, 0x6a7b) >>> 0) % 100) < 55 ? w : '…';
    return '〰'.repeat(Math.max(1, Math.round(w.length / 3)));
  }).replace(/\d/g, (d) => (lvl ? d : '·'));
}
