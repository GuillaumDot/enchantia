// www/src/loot.js — Contenu fouillable (pur, headless) : coffre, butin au sol, cadavre, récolte. Une « boîte » liste ce qu'il y a ;
// le joueur prend tout ou à l'unité ; ce qu'il laisse reste dans le coffre, ou retombe au sol en tas fouillable (rien n'est perdu).
// API pour les autres modules (récolte avec outils, cuisine…) :
//   openLoot(s, { title, sub?, x, y, items?, ref? })  -> boîte ; ref = structure (coffre) dont ref.inv EST le contenu (vivant)
//   gainLoot(s, idx, fn) -> { res, items } : exécute fn, retire du sac ce qu'elle y a ajouté et le rend (à mettre dans une boîte)
//   takeLoot(s, idx, box, key?, n?) -> { ok, got } ; key absent = tout prendre
//   closeLoot(s, box) -> restes déposés en tas ('drop' + inv) si la boîte n'a pas de ref
import { getNpc, setNpc, nextItemUid } from './state.js';

const N = {};
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const clean = (o) => { for (const k in o) if (!(o[k] > 0)) delete o[k]; return o; };

export function openLoot(s, src = {}) {
  const ref = src.ref || null, items = ref ? (ref.inv || (ref.inv = {})) : Object.assign({}, src.items || {});
  return { title: src.title || 'Butin', sub: src.sub || '', x: src.x | 0, y: src.y | 0, items: clean(items), ref, took: {} };
}

// Exécute fn() et capture tout gain du sac (inv + cuivre) : les gains sont retirés du sac et rendus dans items.
export function gainLoot(s, idx, fn) {
  const e = ext(s, idx), before = Object.assign({}, e.inv), cu = getNpc(s, idx, N).copper | 0;
  const res = fn(), items = {};
  for (const k in e.inv) { const d = (e.inv[k] | 0) - (before[k] | 0); if (d > 0) { items[k] = d; e.inv[k] -= d; if (!e.inv[k]) delete e.inv[k]; } }
  const dc = (getNpc(s, idx, N).copper | 0) - cu;
  if (dc > 0) { items.copper = dc; setNpc(s, idx, { copper: cu }); }
  return { res, items };
}

// Prend `n` exemplaires de `key` (défaut : toute la pile) ; sans key : tout le contenu.
export function takeLoot(s, idx, box, key, n) {
  if (!box) return { ok: false, got: {} };
  const keys = key ? [key] : Object.keys(box.items), got = {}, e = ext(s, idx);
  for (const k of keys) {
    const have = box.items[k] | 0, q = Math.min(have, n > 0 ? n | 0 : have);
    if (q <= 0) continue;
    if (k === 'copper') setNpc(s, idx, { copper: (getNpc(s, idx, N).copper | 0) + q });
    else e.inv[k] = (e.inv[k] | 0) + q;
    box.items[k] = have - q; got[k] = q; box.took[k] = (box.took[k] | 0) + q;
  }
  clean(box.items);
  if (box.ref && Object.keys(got).length) s.events.push({ t: 'loot', idx, got, x: box.x, y: box.y, tick: s.tick });
  return { ok: Object.keys(got).length > 0, got, empty: !Object.keys(box.items).length };
}

// Ferme la boîte : coffre -> le reste y demeure ; récolte/cadavre -> tas au sol fouillable plus tard (même case).
export function closeLoot(s, box) {
  if (!box || box.closed) return null;
  box.closed = true; clean(box.items);
  if (box.ref || !Object.keys(box.items).length) return null;
  const pile = s.structures.find((m) => m.kind === 'drop' && m.inv && !m.taken && m.x === box.x && m.y === box.y);
  if (pile) { for (const k in box.items) pile.inv[k] = (pile.inv[k] | 0) + box.items[k]; return pile; }
  const st = { uid: nextItemUid(s), kind: 'drop', key: 'pile', n: 1, inv: Object.assign({}, box.items), x: box.x, y: box.y, hp: 1, max: 1, dt: 0, broken: false };
  s.structures.push(st);
  return st;
}
