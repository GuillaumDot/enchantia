// www/src/toponym.js — Le pays nomme ses lieux (pur, 0 DOM/Three/aléa). Hors des bourgs, un grand fait laisse un nom à l'endroit :
// une bête qui y a tué quelqu'un (« le Bois-aux-Loups »), un meurtre (« la Croix-Berthe »), un ours ou le wyrm abattu (« le Pas-Renaud »),
// un incendie (« le Pré-Brûlé »). Le nom épouse le terrain (gué, bois, roche, combe, pré : lu dans la grille) et vient de ce qui s'est
// vraiment passé : deux parties ne se ressemblent pas. Les gens disent le nom quand ils racontent (memo_say), le héros l'apprend en passant
// près de l'endroit ou en l'entendant raconter, et il s'inscrit alors sur sa carte (map_data.knownPlaces.more).
// Sauvegardé : s.w.tp = [[x, y, nom, genre du souvenir, jour, entendu, auteur, victime]] (24 au plus, jamais effacés).
import { getCell } from './grid.js';
import { getNpc } from './state.js';
import { worldOf } from './climate.js';
import { SETTLEMENTS } from './settlement.js';
import { personOf } from './npc_names.js';
import { MKEY } from './memo.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

const O = {};
export const TOPO = Object.freeze({ max: 24, gap: 20, town: 8, see: 18, maul: 8, kill: 9, burn: 7 });
const SP = ['aux-Loups', 'aux-Sangliers', 'de-l\'Ours', 'du-Cerf', 'du-Wyrm', 'des-Brigands', 'aux-Bêtes', ...FAUNA_KINDS.map((k) => 'aux-' + FAUNA[k].frs.replace(/(^| )(.)/g, (m, a, c) => (a ? '-' : '') + c.toUpperCase()))]; // rang de memo.SPECIES
const ICON = { [MKEY.maul]: '☠', [MKEY.kill]: '✝', [MKEY.slay]: '⚔', [MKEY.burn]: '♨' };
const [TX, TY, NAME, KIND, DAY, HEARD, A, B] = [0, 1, 2, 3, 4, 5, 6, 7];
export const topoList = (s) => (s.w && s.w.tp) || [];
const first = (s, i) => (i >= 0 && i < s.npcCount ? personOf(s, i).first : '');

// Le terrain autour de (x, y) en un mot : 'water' | 'tree' | 'rock' | 'high' | 'field' (7 × 7 cases de la grille).
export function groundOf(s, x, y) {
  if (!s.grid) return 'field';
  let w = 0, t = 0, r = 0, h = 0;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const v = getCell(s.grid, x + dx, y + dy), sf = v & 15; if (sf === 4) w++; else if (sf === 3 || sf === 6) r++;
    if (((v >> 10) & 3) === 2) t++; if (((v >> 12) & 3) >= 2) h++;
  }
  return w >= 3 ? 'water' : t >= 10 ? 'tree' : r >= 8 ? 'rock' : h >= 20 ? 'high' : 'field';
}
const NOUN = { water: 'le Gué', tree: 'le Bois', rock: 'la Roche', high: 'la Combe', field: 'le Pré' };

// Le nom que laisse le souvenir m (force w de l'acte) à l'endroit (x, y), ou '' s'il n'en laisse pas.
export function nameOf(s, m, w, x, y) {
  const k = m[1], g = groundOf(s, x, y);
  if (k === MKEY.maul && w >= TOPO.maul && SP[m[6]] && m[3] >= 0) return `${NOUN[g]}-${SP[m[6]]}`;
  if (k === MKEY.kill && w >= TOPO.kill && first(s, m[3])) return `la Croix-${first(s, m[3])}`;
  if (k === MKEY.slay && (m[6] === 2 || m[6] === 4 || m[6] >= 40) && first(s, m[2])) return `${g === 'water' ? 'le Gué' : g === 'rock' ? 'la Roche' : 'le Pas'}-${first(s, m[2])}`;
  if (k === MKEY.burn && w >= TOPO.burn) return g === 'tree' ? 'le Bois-Brûlé' : g === 'field' ? 'le Pré-Brûlé' : 'la Grange-Brûlée';
  return '';
}

// remember.after : un grand fait hors des bourgs baptise l'endroit (s'il n'y a pas déjà un nom tout près).
export function topoAfter(s, m, w) {
  if (!s.w || (m[1] !== MKEY.maul && m[1] !== MKEY.kill && m[1] !== MKEY.slay && m[1] !== MKEY.burn)) return null;
  const who = m[1] === MKEY.slay || m[1] === MKEY.burn ? m[2] : m[3]; if (who < 0 || who >= s.npcCount) return null;
  const n = getNpc(s, who, O); return topoMark(s, n.gridX, n.gridY, (x, y) => nameOf(s, m, w, x, y), m[1], m[2], m[3]);
}
// Baptise (x, y) du nom que rend name(x, y) — hors des bourgs, loin d'un autre nom, 24 au plus. k, a, b : le souvenir d'origine.
export function topoMark(s, x, y, name, k, a = -1, b = -1) {
  if (!s.w) return null;
  for (const t of SETTLEMENTS) if (Math.hypot(t.x - x, t.y - y) <= (t.r || 3) + TOPO.town) return null; // dans un bourg : le bourg a déjà son nom
  const W = worldOf(s), L = W.tp || (W.tp = []);
  if (L.length >= TOPO.max || L.some((t) => Math.hypot(t[TX] - x, t[TY] - y) < TOPO.gap)) return null;
  const nm = typeof name === 'function' ? name(x, y) : name; if (!nm || L.some((t) => t[NAME] === nm)) return null;
  const t = [x, y, nm, k, s.day, 0, a, b]; L.push(t);
  s.events.push({ t: 'topo', k: 'born', name: nm, x, y, tick: s.tick });
  return t;
}
// Un nom tiré du terrain : « le Bois » + « -des-Braves ».
export const topoNoun = (s, x, y, tail) => `${NOUN[groundOf(s, x, y)]}-${tail}`;
// Le héros apprend le nom : en passant à TOPO.see cases, ou quand on le lui raconte (memo_say). Rend true si c'est du neuf.
export function hearTopo(s, t) { if (!t || t[HEARD]) return false; t[HEARD] = 1; s.events.push({ t: 'topo', k: 'heard', name: t[NAME], x: t[TX], y: t[TY], tick: s.tick }); return true; }
export function stepTopo(s) {
  if (s.playerIdx < 0 || !s.w || !s.w.tp) return 0; const p = getNpc(s, s.playerIdx, O); let k = 0;
  for (const t of s.w.tp) if (!t[HEARD] && Math.max(Math.abs(t[TX] - p.gridX), Math.abs(t[TY] - p.gridY)) <= TOPO.see && hearTopo(s, t)) k++;
  return k;
}
// « au Bois-aux-Loups », « à la Croix-Berthe ».
export const atTopo = (name) => (name.startsWith('le ') ? 'au ' + name.slice(3) : 'à ' + name);
// memo_say (memLine.place) : le souvenir qui a nommé un lieu se dit avec ce nom, et le héros qui l'entend l'apprend.
export function topoPlace(s, m, to = -1) {
  const t = topoList(s).find((q) => q[KIND] === m[1] && q[A] === m[2] && q[B] === m[3] && Math.abs(m[0] - q[DAY]) <= 1); if (!t) return ''; // le même fait, pas un autre du même auteur
  if (to === s.playerIdx) hearTopo(s, t);
  return atTopo(t[NAME]);
}
// map_data (knownPlaces.more) : les lieux nommés que le héros connaît.
export function topoPlaces(s, out) { for (const t of topoList(s)) if (t[HEARD]) out.push({ x: t[TX], y: t[TY], kind: 'topo', name: t[NAME].replace(/^(le|la) /, ''), full: t[NAME], icon: ICON[t[KIND]] || '✦' }); return out; }
// Pour la chronique : [{ name, day, k, x, y }] des lieux dont le héros a entendu parler.
export const topoKnown = (s) => topoList(s).filter((t) => t[HEARD]).map((t) => ({ name: t[NAME], day: t[DAY], k: t[KIND], x: t[TX], y: t[TY], a: t[A], b: t[B] }));
