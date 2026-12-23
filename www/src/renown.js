// www/src/renown.js — Les héros qui naissent (pur, 0 DOM/Three/aléa). Personne n'est héros par décret : la gloire vient des souvenirs
// (memo.js) — une bête abattue, une vie sauvée, un proche vengé, une parole tenue — et la mauvaise gloire des meurtres, des vols, des
// incendies. Passé un seuil, l'habitant gagne un surnom tiré de ce qu'il a fait le plus (« le Louvetier », « Main-Douce », « le
// Boucher »), monte d'un rang (il se bat mieux, il ose plus) et une nouvelle naît là où c'est arrivé (tidings.js) : elle ne voyage
// qu'avec les gens. Ailleurs, on ne le connaît pas ; ici, tout le monde le salue. Le héros a la même règle, sans nouvelle de plus (ses
// hauts faits ont déjà les leurs). La gloire s'use si l'on ne fait plus rien ; une légende, elle, reste.
// Sauvegardé : s.w.rn = { L: [[idx, gloire, ombre, code dominant, compte, rang, jour, surnom]], p: [prodiges révélés] } (24 au plus).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js'; import { realX } from './fold.js';
import { worldOf } from './climate.js';
import { placeAt } from './repute.js';
import { birth, tidByKey } from './tidings.js';
import { personOf } from './npc_names.js';
import { MKEY } from './memo.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const RENOWN = Object.freeze({ max: 24, rank: [12, 30, 60], fade: 0.985, shade: 0.99, drop: 2, lv: 20 });
// Surnoms (masculin, féminin) par code : 0..5 espèce abattue (memo.SPECIES), 6 bêtes de la faune (fauna.js), 7 bête légendaire, 10 vies sauvées, 11 services, 12 vengeance, 13 parole tenue,
// 20 meurtres, 21 vols, 22 incendies, 23 coups.
export const EPI = Object.freeze({ 0: ['le Louvetier', 'la Louvetière'], 1: ['Brise-Hure', 'Brise-Hure'], 2: ['Abat-l\'Ours', 'Abat-l\'Ours'], 4: ['Fléau-du-Wyrm', 'Fléau-du-Wyrm'],
  5: ['Chasse-Brigands', 'Chasse-Brigands'], 6: ['le Grand Veneur', 'la Grande Veneuse'], 7: ['Tombe-Légende', 'Tombe-Légende'], 10: ['Main-Douce', 'Main-Douce'], 11: ['le Serviable', 'la Serviable'], 12: ['le Vengeur', 'la Vengeresse'],
  13: ['Parole-Tenue', 'Parole-Tenue'], 20: ['le Boucher', 'la Bouchère'], 21: ['le Détrousseur', 'la Détrousseuse'], 22: ['Brûle-Granges', 'Brûle-Granges'], 23: ['Poing-de-Fer', 'Poing-de-Fer'] });
const DID = { 0: 'a abattu plus de loups qu\'on n\'en peut compter', 1: 'a tué des sangliers à l\'épieu', 2: 'a abattu un ours', 4: 'a tenu tête au wyrm', 5: 'a fait le ménage parmi les brigands', 6: 'a débarrassé le pays de ses pires bêtes', 7: 'a eu la tête d\'une bête dont on parlait au coin du feu',
  10: 'a sauvé plus d\'une vie', 11: 'ne refuse jamais un coup de main', 12: 'a vengé les siens', 13: 'tient toujours parole',
  20: 'a du sang sur les mains', 21: 'détrousse les gens', 22: 'met le feu aux granges', 23: 'cogne pour un oui pour un non' };
export const RANK_FR = Object.freeze(['', 'dont on parle', 'héros du pays', 'légende']);
const [I, G, D, TK, TN, RK, DAY, EP] = [0, 1, 2, 3, 4, 5, 6, 7];

export function renOf(s) { const W = worldOf(s); return W.rn || (W.rn = { L: [], p: [] }); }
const rec = (s, i) => (s.w && s.w.rn ? s.w.rn.L.find((r) => r[I] === i) : undefined);
// Ce que vaut le souvenir m pour la gloire de son auteur : [gloire, ombre, code], ou null.
function worth(m, w) {
  const k = m[1];
  if (k === MKEY.slay) return m[6] === 3 ? null : [w, 0, m[6] >= 40 ? 7 : Math.min(6, m[6])]; // 40 et plus : une bête légendaire ; la faune (rangs 7 et plus) : un seul surnom, les codes 10 à 23 sont pris
  if (k === MKEY.save) return [w / 2, 0, 10];
  if (k === MKEY.help) return [0.4, 0, 11];
  if (k === MKEY.avenge) return [5, 0, 12];
  if (k === MKEY.kept) return [1, 0, 13];
  if (k === MKEY.kill) return [0, 6, 20];
  if (k === MKEY.rob || k === MKEY.theft) return [0, k === MKEY.rob ? 3 : 2, 21];
  if (k === MKEY.burn) return [0, 6, 22];
  if (k === MKEY.beat) return [0, 1, 23];
  return null;
}

// Écoute de memo.remember (chaque acte, même quand il renforce un souvenir) : l'auteur gagne de la gloire (ou de l'ombre), w = force de l'acte.
export function feedRenown(s, m, w = m[5]) {
  const a = m[2], v = worth(m, w); if (!v || !(a >= 0 && a < s.npcCount)) return null;
  const n = getNpc(s, a, N); if (n.bitFlags & FL.BEAST || !(n.bitFlags & FL.ALIVE)) return null;
  const R = renOf(s); let r = rec(s, a);
  if (!r) { if (R.L.length >= RENOWN.max) evict(R); r = [a, 0, 0, v[2], 0, 0, s.day, -1]; R.L.push(r); }
  r[G] += v[0]; r[D] += v[1];
  if (r[TK] === v[2]) r[TN]++; else if (r[TN] <= 1) { r[TK] = v[2]; r[TN] = 1; } else r[TN]--; // ce qu'il fait le plus (vote majoritaire)
  rise(s, r);
  return r;
}
function evict(R) { let w = 0; for (let j = 1; j < R.L.length; j++) if (R.L[j][RK] * 100 + R.L[j][G] + R.L[j][D] < R.L[w][RK] * 100 + R.L[w][G] + R.L[w][D]) w = j; R.L.splice(w, 1); }

// Passe-t-il un rang ? Surnom, niveau, nouvelle.
function rise(s, r) {
  const v = Math.max(r[G], r[D]), to = RENOWN.rank.filter((x) => v >= x).length;
  if (to <= r[RK]) return false;
  r[RK] = to; r[EP] = r[D] > r[G] ? (r[TK] >= 20 ? r[TK] : 20) : r[TK] < 20 ? r[TK] : 11; r[DAY] = s.day;
  const i = r[I], n = getNpc(s, i, N), me = i === s.playerIdx;
  if (!me) { setNpc(s, i, { level: Math.min(RENOWN.lv, (n.level | 0) + 1) }); birth(s, 'renown', { at: placeAt(realX(n.gridX), n.gridY), x: realX(n.gridX), y: n.gridY, lv: Math.min(2, to - 1), a: [i, r[EP], to], u: `rn:${i}:${to}` }); }
  s.events.push({ t: 'renown', idx: i, rank: to, ep: r[EP], dark: r[D] > r[G] ? 1 : 0, tick: s.tick });
  return true;
}

// Chaque nuit : la gloire s'use (pas celle d'une légende) ; on oublie ceux qui ne font plus parler d'eux.
export function stepRenownDay(s) {
  if (!s.w || !s.w.rn) return 0; const L = s.w.rn.L;
  for (const r of L) { if (r[RK] < 3) { r[G] *= RENOWN.fade; r[D] *= RENOWN.shade; } r[G] = Math.round(r[G] * 10) / 10; r[D] = Math.round(r[D] * 10) / 10; }
  const keep = L.filter((r) => r[RK] > 0 || (r[G] + r[D] >= RENOWN.drop && getNpc(s, r[I], N).bitFlags & FL.ALIVE)); // un mort sans rang s'oublie ; une légende morte reste
  const k = L.length - keep.length; s.w.rn.L = keep; return k;
}

// Surnom de i ('' s'il n'en a pas), avec son rang.
export function epithetOf(s, i) { const r = rec(s, i); if (!r || r[RK] < 1 || r[EP] < 0) return null; const f = personOf(s, i).sex === 1; return { ep: EPI[r[EP]] ? EPI[r[EP]][f ? 1 : 0] : '', rank: r[RK], dark: r[D] > r[G], did: DID[r[EP]] || '' }; }
// Le surnom est-il connu là où se tient (x, y) ? Chez lui, là où sa nouvelle est arrivée, et partout pour une légende ; le héros, par ceux qui l'ont vu.
export function fameAt(s, i, x, y) {
  const E = epithetOf(s, i); if (!E) return null;
  if (i === s.playerIdx || E.rank >= 3) return E;
  const p = placeAt(x, y); if (p < 0) return null;
  for (let k = E.rank; k >= 1; k--) { const t = tidByKey(s, `rn:${i}:${k}`); if (t && t.kn[p] !== undefined) return E; }
  return null;
}
// Les héros (et les noirs) que l'on connaît à (x, y), du plus grand au moins grand : [{ i, ep, rank, dark, did }].
export function heroesAt(s, x, y, max = 3) {
  if (!s.w || !s.w.rn) return [];
  return s.w.rn.L.filter((r) => r[RK] > 0 && r[I] !== s.playerIdx).map((r) => ({ i: r[I], ...(fameAt(s, r[I], x, y) || {}) })).filter((h) => h.ep).sort((a, b) => b.rank - a.rank).slice(0, max);
}
// Ce qu'on en dit (nouvelle 'renown' : tid_say.factLine.more).
export function renownLine(s, t) {
  if (t.k !== 'renown') return ''; const [i, ep, rk] = t.a, P = personOf(s, i), f = P.sex === 1, E = EPI[ep];
  if (!E) return ''; const alive = !!(getNpc(s, i, N).bitFlags & FL.ALIVE);
  return `${P.first} ${E[f ? 1 : 0]}${alive ? '' : ', paix à son âme,'} ${DID[ep] || 'fait parler de lui'}. ${rk >= 3 ? 'On en fera des chansons.' : rk >= 2 ? 'Tout le pays en parle.' : 'C\'est ce qu\'on raconte.'}`;
}
