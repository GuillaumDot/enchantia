// www/src/cine_scenes.js — Les scènes hors dialogue et hors coups (pur : ni moteur 3D ni page) : la première arrivée dans un lieu habité
// (la caméra s'élève dans le dos du héros et découvre l'endroit, son nom s'inscrit), le panorama d'un point remarquable, le vainqueur
// debout quand le combat finit, la grue qui s'élève au-dessus du héros mort, et la caméra contemplative quand on pose le téléphone :
// elle flâne autour de lui et s'arrête sur la vie des voisins jusqu'au prochain toucher. Ce module dit quoi montrer (des plans de
// cine_shots.js, en file) ; gfx_scene.js le joue. Rien ne change le monde : seuls les lieux déjà vus sont notés (s.settings.vu, des indices).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { PLACES } from './repute.js';
import { revealFog } from './explore.js';
import { MARK_FR } from './settle_marks.js';
import { foes } from './relations.js'; import { roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const SCENE = Object.freeze({
  NEAR: 7, // cases au-delà de l'enceinte où l'on arrive dans un lieu
  ARRIVE: 5.2, PANO: 7.5, WIN: 2.8, DEAD: 16, // durées (s)
  WIN_S: 14, // dernier ennemi tombé depuis moins de tant de secondes : la fin du combat est une victoire
  LAST_S: 120, // le dernier debout, lui : le combat ne se ferme qu'au bout du tour du héros, qui prend son temps
  IDLE: 25, CALM: 10, // secondes sans toucher l'écran avant la caméra contemplative ; durée d'un de ses plans
  ALONE: 9, NB: 10 // cases : aucun ennemi plus près pour flâner ; voisins montrés
});
export const PLACE_FR = Object.freeze({ city: 'cité', town: 'bourg', village: 'village', hamlet: 'hameau', inn: 'relais', lumber: 'camp de bûcherons', shrine: 'lieu de prière', mine: 'mine', fisher: 'cabanes de pêcheurs',
  ruin: 'ruines', tower: 'péage', hermit: 'ermitage', nomad: 'camp de rouliers', stones: 'pierres levées', hunt: 'pavillon de chasse', graves: 'cimetière', hut: 'cabane des bois', coron: 'coron de mineurs' });

// Lieux déjà vus. Partie d'avant ce module : ceux dont la carte est déjà dévoilée au cœur ne se redécouvrent pas.
export function seenPlaces(s) {
  if (Array.isArray(s.settings.vu)) return s.settings.vu;
  return (s.settings.vu = (s.day | 0) > 1 && s.fog ? PLACES.filter((t) => revealFog.isRevealed(s, t.x, t.y)).map((t) => t.id) : []);
}

// Lieu où le héros en (x, y) arrive pour la première fois : { id, x, y, name, sub } ou null. Ne note rien : markSeen, une fois montré.
export function arriveAt(s, x, y) {
  let best = null, bd = SCENE.NEAR;
  for (const t of PLACES) { if (t.kind === 'mark') continue; const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < bd) { bd = d; best = t; } } // points remarquables : l'événement 'mark' (mark_view.js)
  return best && !seenPlaces(s).includes(best.id) ? { id: best.id, x: best.x, y: best.y, name: best.name, sub: PLACE_FR[best.kind] || '', in: bd < 0 } : null;
}
export function markSeen(s, id) { const v = seenPlaces(s); if (!v.includes(id)) v.push(id); return v.length; }

// Scène née d'un lot d'événements : { q: plans, title?, sub?, keep? } ou null. kill = { b, a, t } dernier tombé (now : même horloge, s).
export function sceneOf(s, ev, kill, now) {
  const me = s.playerIdx; if (me < 0) return null;
  for (const e of ev) {
    if (e.t === 'death' && e.idx === me && !e.late) return { q: [{ k: 'gisant', a: -1, b: me, life: SCENE.DEAD, imp: 3, w: 1.3, punch: -1, dead: 1 }] };
    if (e.t === 'mark' && e.idx === undefined) { // un lieu, pas une marque sur un corps (wounds, sewing : même nom d'événement)
      const t = PLACES.find((p) => p.key === e.key) || e; return { q: [{ k: 'pano', a: -1, b: me, life: SCENE.PANO, imp: 0.6, w: 1.5, punch: -1, walk: 1 }], title: t.name || '', sub: MARK_FR[e.k] || '' }; }
    if (e.t === 'combat_end' && kill && kill.b >= 0 && kill.b !== me && now - kill.t < (kill.last ? SCENE.LAST_S : SCENE.WIN_S) && getNpc(s, me, N).hp > 0 && foes(s, me, kill.b)) return { q: [{ k: 'vainqueur', alt: ['flane', 'loin'], a: kill.b, b: me, life: SCENE.WIN, imp: 1.4, w: 3, punch: -1 }], after: 1 };
  }
  return null;
}
export const arrivalPlan = (s, t) => ({ q: [{ k: 'arrivee', at: { x: t.x * 2, z: t.y * 2 }, a: -1, b: s.playerIdx, life: SCENE.ARRIVE, imp: 0.6, w: 1.7, punch: -1, walk: 1 }], title: t.name, sub: t.sub });

// b vient de tomber : était-ce le dernier ennemi debout du combat ?
export function lastFoe(s, b) {
  const me = s.playerIdx, cb = s.combat; if (me < 0 || b === me || !foes(s, me, b)) return false;
  if (cb) for (let k = 0; k < cb.n; k++) { const i = cb.slots[k]; if (i >= 0 && i !== b && i !== me && getNpc(s, i, O).hp > 0 && foes(s, me, i)) return false; }
  return true;
}

// Un ennemi debout est-il tout près ? (on ne flâne pas sous la menace)
export function threatened(s, r = SCENE.ALONE) {
  const p = getNpc(s, s.playerIdx, N), x = p.gridX, y = p.gridY;
  for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const n = getNpc(s, i, O); if (Math.abs(n.gridX - x) > r || Math.abs(n.gridY - y) > r || !(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.HOSTILE) || roomAt.apart(n.gridX, n.gridY, x, y)) continue; return true; } // un plancher entre eux : pas de menace
  return false;
}

// Voisin à montrer : vivant, paisible, ni trop près ni trop loin ; chacun son tour (n = numéro du plan), -1 si le héros est seul.
export function neighbour(s, n = 0) {
  const p = getNpc(s, s.playerIdx, N), x = p.gridX, y = p.gridY, L = [];
  for (let i = 0; i < s.npcCount; i++) { if (i === s.playerIdx) continue; const q = getNpc(s, i, O), d = Math.max(Math.abs(q.gridX - x), Math.abs(q.gridY - y)); if (d < 2 || d > SCENE.NB || !(q.bitFlags & FL.ALIVE) || q.bitFlags & FL.HOSTILE || roomAt.apart(q.gridX, q.gridY, x, y)) continue; L.push([d, i]); }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return L.length ? L[n % Math.min(4, L.length)][1] : -1;
}

// n-ième plan de la caméra contemplative : lui à hauteur d'homme, le paysage, un voisin, l'aplomb.
export function calmPlan(s, n) {
  const k = ['flane', 'loin', 'voisin', 'aplomb'][n & 3], nb = k === 'voisin' ? neighbour(s, n >> 2) : -1, base = { a: -1, life: SCENE.CALM, imp: 0.2, w: n ? 0.9 : 1.2, punch: -1, calm: 1, swing: 3.2 };
  return nb >= 0 ? { ...base, k, b: nb, alt: ['loin'] } : { ...base, k: k === 'voisin' ? 'flane' : k, b: s.playerIdx, alt: ['loin', 'aplomb', 'flane'] };
}
