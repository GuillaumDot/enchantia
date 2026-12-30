// www/src/loot.js — Contenu fouillable (pur, headless) : coffre, butin au sol, cadavre, récolte. Une « boîte » liste ce qu'il y a ;
// le joueur prend tout ou à l'unité ; ce qu'il laisse reste dans le coffre, ou retombe au sol en tas fouillable (rien n'est perdu).
// API pour les autres modules (récolte avec outils, cuisine…) :
//   openLoot(s, { title, sub?, x, y, items?, ref?, live? })  -> boîte ; ref = coffre ou tas au sol dont ref.inv EST le contenu (vivant) ;
//     live : la récolte est posée au sol tout de suite (ground.js), on la voit par terre et on se sert dedans
//   gainLoot(s, idx, fn) -> { res, items } : exécute fn, retire du sac ce qu'elle y a ajouté et le rend (à mettre dans une boîte)
//   takeLoot(s, idx, box, key?, n?) -> { ok, got } ; key absent = tout prendre
//   closeLoot(s, box) -> restes posés au sol (tas de ground.js) si la boîte n'a pas de ref
import { getNpc, setNpc } from './state.js';
import { dropAt, pileAt, liftForged, prunePile } from './ground.js'; import { wornBag } from './bags.js';

const N = {};
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const clean = (o) => { for (const k in o) if (!(o[k] > 0)) delete o[k]; return o; };

export function openLoot(s, src = {}) {
  let ref = src.ref || null; const x = src.x | 0, y = src.y | 0;
  if (!ref && src.live) ref = dropAt(s, x, y, clean(Object.assign({}, src.items || {})), { own: 1 });
  const items = ref ? (ref.inv || (ref.inv = {})) : Object.assign({}, src.items || {});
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
  const room = takeLoot.room, keys = key ? [key] : Object.keys(box.items), got = {}, left = {}, e = ext(s, idx), pile = box.ref && box.ref.kind === 'drop' ? box.ref : null;
  for (const k of keys) {
    const have = box.items[k] | 0, w = Math.min(have, n > 0 ? n | 0 : have), q = w > 0 && room && k !== 'copper' ? room(s, idx, k, w) : w; // ce qui n'a pas de case au sac reste là (bag_fit.js)
    if (q < w) left[k] = w - q; if (q <= 0) continue;
    const own = pile ? liftForged(s, idx, pile, k, q) : 0; // objets forgés posés au sol : ils reviennent avec leur nom et leur facture
    if (k === 'copper') setNpc(s, idx, { copper: (getNpc(s, idx, N).copper | 0) + q });
    else if (q > own) e.inv[k] = (e.inv[k] | 0) + q - own;
    box.items[k] = have - q; got[k] = q; wornBag.gain(e, k); box.took[k] = (box.took[k] | 0) + q;
  }
  clean(box.items);
  if (pile) prunePile(s, pile); // tas vidé : il disparaît du sol
  if (box.ref && Object.keys(got).length) s.events.push({ t: pile ? 'pickup' : 'loot', idx, got, x: box.x, y: box.y, tick: s.tick }); // ramassé au sol / pris dans un coffre (vol possible : society.js)
  return { ok: Object.keys(got).length > 0, got, left, full: Object.keys(left).length > 0, empty: !Object.keys(box.items).length };
}

// Ferme la boîte : coffre ou tas -> le reste y demeure ; récolte/cadavre -> posé au sol, visible et fouillable plus tard (même case).
export function closeLoot(s, box) {
  if (!box || box.closed) return null;
  box.closed = true; clean(box.items);
  if (box.ref) return box.ref.kind === 'drop' && !box.ref.taken ? pileAt(s, box.x, box.y) : null;
  return dropAt(s, box.x, box.y, box.items, { own: 1 });
}
