// www/src/pasture.js — Ce que les bêtes font à la prairie (pur, headless). Brouter ronge l'herbe de la maille (8 x 8 cases) où la
// bête se tient ; un pré trop brouté nourrit moins (la harde a faim, elle bouge) et montre la terre nue ; il repousse vite s'il est
// fumé (bouses, cadavres qui pourrissent), lentement en sécheresse, pas du tout l'hiver. Le sanglier retourne le sol : la terre
// fouillée fait germer les graines (forest_life.js). Les saisons de la flore (printemps, été, automne, hiver) sont lues ici aussi.
// État sauvegardé : s.w.pa = { maille: [broutée 0-100, fumée 0-100, fouillée (jours)] } ; rendu : s.grid.pa, s.grid.fs (gfx_flora).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { levelOf } from './fold.js';
import { worldOf, CLIMATE } from './climate.js';

const FL = MATH_CAPS.FLAGS, N = {}, YEAR = MATH_CAPS.DAYS_SUMMER + MATH_CAPS.DAYS_WINTER;
export const PASTURE = Object.freeze({ BITE: 0.3, DUNG: 0.12, ROOT: 4, GROW: 6, DRY: 2, ROT: 5, MIN: 0.6, BARE: 70 });
export const SEASON_FR = Object.freeze(['printemps', 'été', 'automne', 'hiver']);
const key = (x, y) => ((x >> 3) + 2048) * 4096 + ((y >> 3) + 2048);
const map = (s) => { const W = worldOf(s); return W.pa || (W.pa = {}); };

// Saison de la flore : 0 printemps (5 premiers jours), 1 été, 2 automne (arrière-saison), 3 hiver.
export function floraSeason(s) { const dy = (s.day - 1) % YEAR; return dy >= MATH_CAPS.DAYS_SUMMER ? 3 : dy >= CLIMATE.autumn ? 2 : dy < 5 ? 0 : 1; }

// État de la prairie à la case : { g broutée, f fumée, r jours de terre fouillée } (0 partout où aucune bête n'est passée).
export function pastureAt(s, x, y) { const v = s.w && s.w.pa && s.w.pa[key(x, y)]; return v ? { g: v[0], f: v[1], r: v[2] | 0 } : { g: 0, f: 0, r: 0 }; }
pastureAt.key = key;

// Une heure de broutage d'une bête (needs.js). Rend la part de nourriture que le pré donne encore (PASTURE.MIN à 1).
export function graze(s, n, e, winter) {
  const m = map(s), k = key(n.gridX, n.gridY), v = m[k] || (m[k] = [0, 0, 0]), food = 1 - (Math.min(100, v[0]) / 100) * (1 - PASTURE.MIN);
  if (!winter) v[0] = Math.min(100, v[0] + PASTURE.BITE); // l'hiver ils grattent la neige : l'herbe dort, elle n'est pas rongée
  v[1] = Math.min(100, v[1] + PASTURE.DUNG); // bouses et crottins
  if ((e && e.kind === 'pig') || (!(e && e.kind) && (n.beastVar & 3) === 1)) v[2] = PASTURE.ROOT; // sanglier, cochon : le groin retourne la terre
  return food;
}

// Un jour passe : l'herbe repousse (plus vite sur la terre fumée), le fumier s'épuise, la terre fouillée se tasse ; les cadavres
// qui pourrissent engraissent leur maille. Rend le nombre de mailles suivies.
export function stepPastureDay(s) {
  const m = map(s), cl = worldOf(s).cl || {}, fs = floraSeason(s), grow = fs === 3 ? 0.5 : (cl.dry | 0) > 0 ? PASTURE.DRY : PASTURE.GROW * (fs === 0 ? 1.5 : 1);
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.DEAD) || n.bitFlags & FL.ALIVE || (!n.gridX && !n.gridY) || levelOf(n.gridX) !== null) continue;
    const k = key(n.gridX, n.gridY), v = m[k] || (m[k] = [0, 0, 0]); v[1] = Math.min(100, v[1] + PASTURE.ROT); // le corps rend à la terre
  }
  let c = 0;
  for (const k in m) {
    const v = m[k];
    v[0] = Math.max(0, Math.round(v[0] - grow * (1 + v[1] / 100))); v[1] = Math.max(0, Math.round(v[1] - 1.5)); v[2] = Math.max(0, (v[2] | 0) - 1);
    if (v[0] + v[1] + v[2] === 0) delete m[k]; else { if (!v[2]) v.length = 2; c++; }
  }
  const was = s.grid.fs; s.grid.pa = m; s.grid.fs = fs;
  if (was !== undefined && was !== fs) s.events.push({ t: 'season_flora', k: fs, tick: s.tick });
  return c;
}
// Au chargement et au départ : le rendu voit la prairie et la saison tout de suite.
export function installPasture(s) { s.grid.pa = map(s); s.grid.fs = floraSeason(s); }
