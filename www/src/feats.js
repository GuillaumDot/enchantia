// www/src/feats.js — Les exploits réels qui ouvrent les paliers 50 et 100 (pur, headless). Pas de compteur à remplir dans un menu :
// un fait, accompli dans le monde, constaté par le jeu. Un exploit accompli trop tôt reste acquis pour le jour où on atteint le palier.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { openGate, D } from './disciplines.js'; import { tameKind } from './fauna.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {};
// [exploit du palier 50 (une Voie s'engage), exploit du palier 100 (Légende)] par discipline.
export const FEATS = Object.freeze([
  ['Vaincre au contact un adversaire d\'un rang supérieur au tien', 'Abattre au contact un grand prédateur : ours adulte, troll ou wyrm'],
  ['Abattre une cible à 8 cases ou plus', 'Tuer d\'un trait à la tête, à 10 cases ou plus'],
  ['Forger une pièce de qualité 75 ou plus', 'Forger un chef-d\'œuvre : qualité 95, en acier ou mieux'],
  ['Découvrir 12 préparations', 'Découvrir 60 préparations'],
  ['Cuisiner 5 plats différents', 'Fonder un fief'],
  ['Apprivoiser une bête adulte', 'Mener une bête jusqu\'au stade Apex'],
  ['Mener trois rituels de suite sans contrecoup', 'Avoir mené les six cercles']
]);
export const FEAT = Object.freeze({ far: 8, veryFar: 10, fine: 75, master: 95, preps: 12, manyPreps: 60, meals: 5, streak: 3, circles: 6 });
const mine = (s, i) => i === s.playerIdx || !!(s.ext[i] && s.ext[i].follow);

// Constate l'exploit g (0 = palier 50, 1 = palier 100) de la discipline d pour i. Vrai s'il vient d'être accompli.
export function feat(s, i, d, g) {
  if (i < 0 || !mine(s, i) || !openGate(s, i, d, g ? 3 : 1)) return false;
  s.events.push({ t: 'feat', idx: i, d, g, text: FEATS[d][g], tick: s.tick });
  return true;
}

// k vient de tuer v. info = { ranged, part } du dernier coup porté.
export function featKill(s, k, v, info) {
  const a = getNpc(s, k, A), t = getNpc(s, v, B), e = s.ext[v] || {}, dist = Math.max(Math.abs(a.gridX - t.gridX), Math.abs(a.gridY - t.gridY));
  if (info.ranged) {
    if (dist >= FEAT.far) feat(s, k, D.TIR, 0);
    if (dist >= FEAT.veryFar && info.part === 1) feat(s, k, D.TIR, 1);
    return;
  }
  if (t.level > a.level && !(t.bitFlags & FL.DUMMY)) feat(s, k, D.MELEE, 0);
  if (t.bitFlags & FL.BEAST && (e.boss || e.lgd || ((t.beastVar & 3) === 2 && !tameKind(e) && (t.stage | 0) >= 1))) feat(s, k, D.MELEE, 1);
}

// i vient de forger it (objet de s.items).
export function featForge(s, i, it) {
  if (!it) return;
  if (it.q >= FEAT.fine) feat(s, i, D.FORGE, 0);
  if (it.q >= FEAT.master && /_(steel|silver|starsteel)$/.test(it.key)) {
    if (feat(s, i, D.FORGE, 1) && !(s.milestones & 64)) { s.milestones |= 64; s.events.push({ t: 'milestone', key: 'master_craft', tick: s.tick }); }
  }
}

// Compteurs simples : n préparations découvertes, plats différents cuisinés (ext.fm = un bit par plat), rituels, bêtes.
export function featCount(s, i, d, n) {
  if (d === D.REMEDES) { if (n >= FEAT.preps) feat(s, i, d, 0); if (n >= FEAT.manyPreps) feat(s, i, d, 1); }
  if (d === D.CERCLE) { if (n >= FEAT.circles) feat(s, i, d, 1); }
}
const MEALS = ['bread', 'stew', 'fish', 'cheese', 'porridge', 'pie', 'roast', 'jerky', 'ale', 'wine', 'mead'];
export function featMeal(s, i, key) {
  const k = MEALS.indexOf(key), e = s.ext[i]; if (k < 0 || !e || !mine(s, i)) return 0;
  e.fm = (e.fm | 0) | (1 << k);
  let n = 0; for (let b = e.fm; b; b >>= 1) n += b & 1;
  if (n >= FEAT.meals) feat(s, i, D.TERRE, 0);
  return n;
}
// Chaque matin : le fief fondé vaut l'exploit de Terre (le fief se fonde ailleurs, domain.js).
export function featDay(s) {
  const p = s.playerIdx; if (p < 0) return;
  if ((s.domains || []).some((d) => d.owner === p)) feat(s, p, D.TERRE, 1);
}
