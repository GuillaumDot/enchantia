// www/src/ground.js — Objets laissés au sol (pur, headless) : ce que le héros pose, ce qu'une récolte, une épave, un désarmement ou
// une dépouille laissent. Un tas par case, rangé dans s.gnd (Map clé de case -> tas), hors de s.structures dont les 255 places
// servent à la construction. Un tas = { kind: 'drop', x, y, inv, d (jour), own? (posé ou produit par le héros), keep?, title?, f? }.
// Ce qu'on voit (lookOf) : un seul objet -> l'objet lui-même ; une seule matière -> la matière en vrac (bois, pierre, minerai,
// lingots, gerbes, peaux, os, pièces, flèches) ; plusieurs choses -> un sac. Le bois, la pierre et le minerai ne tiennent pas dans
// un sac : ils restent en tas à côté. Le monde reprend ce qu'on lui laisse (stepGroundDay) : vivres gâtés en 2 jours hors gel,
// tas du monde effacés en 5 jours, 96 tas au plus (les plus vieux partent d'abord ; ceux du héros en dernier, ses dépouilles jamais).
import { MATH_CAPS } from './data_world.js'; import { GOOD } from './zone_goods.js';
import { COOKING_MATRIX } from './data_gear.js';
import { getNpc, setNpc, nextItemUid } from './state.js'; import { aimAt } from './act_rank.js';

export const GROUND = Object.freeze({ CAP: 96, LIFE: 5, FRESH: 2, BULK: Object.freeze({ wood: 1, stone: 1, ore: 1 }) });
const FL = MATH_CAPS.FLAGS, N = {}, SLOTS = ['weapon', 'off', 'head', 'armor', 'bag'];
const FAM = { log: 'wood', plank: 'wood', stone: 'stone', stone_block: 'stone', charcoal: 'ore', wheat: 'sheaf', reed: 'sheaf', flax: 'sheaf', fodder: 'sheaf', herb: 'sheaf',
  pelt: 'hide', hide: 'hide', leather: 'hide', wool: 'hide', bones: 'bone', antler: 'bone', tusk: 'bone', copper: 'coin', arrow: 'arrows', bolt: 'arrows' };
const RAW = /^(meat|fish|berries|mushroom|egg|milk|turnip|cabbage|fat|heart|rot)$/;
const key = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const empty = (p) => { for (const k in p.inv) if (p.inv[k] > 0) return false; return true; };
export const familyOf = (k) => FAM[k] || (GOOD[k] && GOOD[k].fam) || (k.startsWith('ore_') ? 'ore' : k.startsWith('ingot_') ? 'ingot' : '');

// Tous les tas du monde. Les anciens tas rangés dans s.structures (sauvegardes d'avant, ou module qui y écrit encore) sont repris ici.
export function groundOf(s) {
  const G = s.gnd || (s.gnd = new Map()), L = s.structures;
  if (L.length === G.seen) return G;
  const from = G.seen | 0; G.seen = L.length;
  for (let i = from; i < L.length; i++) {
    const st = L[i]; if (st.kind !== 'drop' || st.taken || st.broken) continue;
    const inv = st.inv || (st.n > 0 ? { [st.key]: st.n } : {});
    st.taken = true; st.inv = {};
    dropAt(s, st.x, st.y, inv, { own: 1, title: st.title, keep: st.title ? 1 : 0 });
  }
  return G;
}

export function pileAt(s, x, y) { return groundOf(s).get(key(x, y)) || null; }

// Pose `items` ({ clé: n }) sur la case ; s'ajoute au tas qui s'y trouve. opts : own (au héros), title, keep, forged (objets suivis).
export function dropAt(s, x, y, items, opts = {}) {
  const G = groundOf(s), k = key(x, y); let p = G.get(k), any = false;
  for (const i in items) if (items[i] > 0) { any = true; break; }
  if (!any && !(opts.forged && opts.forged.length)) return p || null;
  if (!p) { p = { kind: 'drop', x, y, inv: {}, d: s.day | 0, own: opts.own ? 1 : 0 }; G.set(k, p); } else if (opts.own) p.own = 1; // le héros y a posé quelque chose : le tas est sous sa garde
  for (const i in items) if (items[i] > 0) p.inv[i] = (p.inv[i] | 0) + (items[i] | 0);
  for (const it of opts.forged || []) { const o = Object.assign({}, it); delete o.uid; delete o.owner; (p.f || (p.f = [])).push(o); p.inv[o.key] = (p.inv[o.key] | 0) + 1; }
  if (opts.title) p.title = opts.title; if (opts.keep) p.keep = 1;
  p.d = s.day | 0; G.rev = (G.rev | 0) + 1;
  return p;
}

export function removePile(s, p) { const G = groundOf(s); if (p && G.get(key(p.x, p.y)) === p) { G.delete(key(p.x, p.y)); p.taken = true; G.rev = (G.rev | 0) + 1; return true; } return false; }
export function prunePile(s, p) { // à appeler après avoir pris dans p.inv : nettoie, et retire le tas vidé
  for (const k in p.inv) if (!(p.inv[k] > 0)) delete p.inv[k];
  if (p.f) { p.f = p.f.filter((it) => p.inv[it.key] > 0); if (!p.f.length) delete p.f; }
  groundOf(s).rev = (s.gnd.rev | 0) + 1;
  return empty(p) ? removePile(s, p) : false;
}
export function movePile(s, x0, y0, x1, y1) { // l'épave poussée sur le bas-côté emporte sa cargaison (caravan.js)
  const p = pileAt(s, x0, y0); if (!p) return null;
  removePile(s, p); p.taken = false;
  return dropAt(s, x1, y1, p.inv, { own: p.own, title: p.title, keep: p.keep, forged: p.f });
}

// Les objets forgés du tas (nom, facture, poinçon gardés) reviennent à idx avant les exemplaires ordinaires ; retourne combien.
export function liftForged(s, idx, p, k, q) {
  let n = 0; if (!p.f) return 0;
  for (let i = p.f.length - 1; i >= 0 && n < q; i--) if (p.f[i].key === k) { const it = p.f.splice(i, 1)[0]; it.uid = nextItemUid(s); it.owner = idx; s.items.push(it); n++; }
  return n;
}

// Ce que le tas donne à voir : parts = [{ shape, key, n, mix }] (shape : 'item', 'sack' ou une matière), units, name (étiquette ou '').
export function lookOf(p) {
  const fam = {}, rest = []; let units = 0, loose = 0;
  for (const k in p.inv) {
    const n = p.inv[k] | 0; if (n <= 0) continue; units += n;
    const f = familyOf(k);
    if (!f) { rest.push(k); loose += n; continue; }
    const g = fam[f] || (fam[f] = { shape: f, key: k, n: 0, mix: {} }); g.n += n; g.mix[k] = n; if (n > g.mix[g.key]) g.key = k;
  }
  const heaps = [], light = [];
  for (const f in fam) (GROUND.BULK[f] ? heaps : light).push(fam[f]);
  const parts = [];
  if (!rest.length && light.length === 1) parts.push(light[0]); // une seule matière légère : on la voit telle quelle
  else if (!light.length && rest.length === 1 && loose === 1) parts.push({ shape: 'item', key: rest[0], n: 1, mix: { [rest[0]]: 1 } }); // un objet seul
  else if (rest.length || light.length) { const mix = {}; for (const k of rest) mix[k] = p.inv[k]; for (const g of light) Object.assign(mix, g.mix); parts.push({ shape: 'sack', key: rest[0] || light[0].key, n: loose + light.reduce((a, g) => a + g.n, 0), mix }); }
  for (const g of heaps) parts.push(g);
  return { parts, units, one: parts.length === 1 ? parts[0] : null };
}

// Tas le plus proche à portée de main (case du héros + 8 voisines) : intention 'pickup' ({ x, y, dist, units }), ou null.
export function findPile(s, p) {
  const G = groundOf(s); let best = null, bd = 9, ba = 9; if (!G.size) return null;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const q = G.get(key(p.gridX + dx, p.gridY + dy)); if (!q || empty(q)) continue;
    const a = aimAt(p, q.x, q.y); if (a < ba) { ba = a; bd = Math.max(Math.abs(dx), Math.abs(dy)); best = q; } // le tas visé : sous les pieds, puis devant (act_rank.js)
  }
  return best ? { kind: 'pickup', x: best.x, y: best.y, dist: bd, units: lookOf(best).units } : null;
}

// Dépouille d'un humain à portée, pas encore fouillée et qui porte quelque chose : intention 'search' ({ idx, x, y, dist }), ou null.
export function findCorpse(s, p) {
  let best = null, ba = 9;
  for (let i = 0; i < s.npcCount; i++) {
    const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & FL.DEAD) || f & (FL.ALIVE | FL.BEAST) || i === s.playerIdx) continue;
    const n = getNpc(s, i, N), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)), a = d > 1 ? 9 : aimAt(p, n.gridX, n.gridY);
    if (a >= ba || (n.ageLife & 7) < 2 || !carries(s, i, n)) continue;
    ba = a; best = { kind: 'search', idx: i, label: 'Fouiller', x: n.gridX, y: n.gridY, dist: d };
  }
  return best;
}
function carries(s, i, n) {
  const e = s.ext[i]; if (!e || e.bare) return false;
  if (n.copper > 0 || (e.gear && SLOTS.some((k) => e.gear[k] && e.gear[k] !== 'fists'))) return true;
  for (const k in e.inv) if (e.inv[k] > 0) return true;
  return false;
}
export const heldWeapon = (s, i) => { const e = s.ext[i], w = e && !e.bare && e.gear && e.gear.weapon; return w && w !== 'fists' ? w : ''; }; // arme tombée près du corps (rendu)

// Le mort rend ce qu'il portait : sac, arme, bouclier, casque, armure, bourse et objets forgés passent au sol sur sa case, une seule fois.
export function stripCorpse(s, idx, title) {
  const e = ext(s, idx), n = getNpc(s, idx, N), items = {}, forged = [];
  if (e.bare) return pileAt(s, n.gridX, n.gridY);
  for (const k in e.inv) if (e.inv[k] > 0) items[k] = e.inv[k];
  for (let i = s.items.length - 1; i >= 0; i--) if (s.items[i].owner === idx) forged.push(s.items.splice(i, 1)[0]);
  for (const k of SLOTS) { const g = k === 'bag' && stripCorpse.bag ? stripCorpse.bag(s, idx) : e.gear && e.gear[k]; if (g && g !== 'fists' && !(items[g] > 0) && !forged.some((it) => it.key === g)) items[g] = 1; }
  if (n.copper > 0) items.copper = n.copper;
  if (stripCorpse.keys) Object.assign(items, stripCorpse.keys(s, idx)); // ses clés (keys.keysOn) : maison, poterne
  e.inv = {}; e.gear = { weapon: 'fists', armor: null }; e.bare = 1; setNpc(s, idx, { copper: 0, carryGrams: 0 });
  return dropAt(s, n.gridX, n.gridY, items, { title, forged });
}

// Chaque jour : les vivres laissés dehors se gâtent (le gel les garde), les tas du monde s'effacent, le plus vieux cède la place.
export function stepGroundDay(s) {
  const G = groundOf(s), frost = s.season === 1; let gone = 0;
  for (const p of [...G.values()]) {
    const age = (s.day | 0) - p.d;
    if (!frost && age >= GROUND.FRESH) for (const k in p.inv) if (RAW.test(k) || (COOKING_MATRIX[k] && !COOKING_MATRIX[k].drink)) delete p.inv[k];
    if (!p.own && !p.keep && age >= GROUND.LIFE) p.inv = {};
    if (prunePile(s, p)) gone++;
  }
  if (G.size > GROUND.CAP) {
    const L = [...G.values()].filter((p) => !p.keep).sort((a, b) => (a.own - b.own) || (a.d - b.d));
    for (let i = 0; G.size > GROUND.CAP && i < L.length; i++) if (removePile(s, L[i])) gone++;
  }
  return gone;
}

// Sauvegarde compacte : [x, y, jour, inv, drapeaux (1 au héros, 2 gardé), titre, forgés] ; les champs vides de fin sont omis.
export function groundSave(s) {
  return [...groundOf(s).values()].filter((p) => !empty(p)).map((p) => {
    const r = [p.x, p.y, p.d, p.inv, (p.own ? 1 : 0) | (p.keep ? 2 : 0), p.title || 0, p.f || 0];
    while (r.length > 4 && !r[r.length - 1]) r.pop();
    return r;
  });
}
export function groundLoad(s, rows) {
  s.gnd = new Map(); const G = groundOf(s);
  for (const r of rows || []) { const p = { kind: 'drop', x: r[0], y: r[1], inv: r[3] || {}, d: r[2] | 0, own: r[4] & 1 ? 1 : 0 }; if (r[4] & 2) p.keep = 1; if (r[5]) p.title = r[5]; if (r[6]) p.f = r[6]; G.set(key(p.x, p.y), p); }
  return G;
}
