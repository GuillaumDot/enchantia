// www/src/scribes.js — Les gens de plume (pur, 0 DOM/Three/aléa). Chaque bourg a qui sait écrire, et chacun écrit ce que sa vie lui
// fait écrire : le clerc du fisc de Brumeval tient le rôle de la dîme, l'écrivain public la supplique de ceux qui ne savent pas signer
// (et vit de leurs lettres : quelques cuivres pris dans leurs bourses), le copiste du temple l'abécédaire et la chronique, le mage son
// grimoire, l'herboriste ses recettes, le marchand ses comptes, le sergent du guet ses avis de recherche, le chasseur son journal.
// Rien n'est stocké tant que l'écrit reste chez son auteur : docsOf le déduit à la demande de l'état réel (économie, crises, tanières,
// trésor, justice). Le papier et le fusain sont de vraies choses : roseaux coupés au bord de l'eau, bois pris au stock du bourg et payé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { npcRole, deriveNpcLook } from './npc_look.js';
import { transientOf } from './climate.js';
import { townOf, goodPrice, townPay } from './economy.js';
import { discLevel, D } from './disciplines.js';
import { CIRCLES } from './circle.js';
import { literacy, witOf } from './letters.js';
import { KINDS, writeDoc, giveDoc, authorName } from './wr_store.js';
import { densNear } from './wr_maps.js';
import { aP } from './wr_tale.js';
import { explorerDocs } from './explorers.js';
import { ask } from './wr_links.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const PEN = Object.freeze({ clerk: 'clerc du fisc', scribe: 'écrivain public', copyist: 'copiste du temple', chronicler: 'chroniqueur', herbalist: 'herboriste',
  merchant: 'marchand', hunter: 'chasseur', guard: 'sergent du guet', explorer: 'éclaireur', mapper: 'cartographe' });
const PEN_F = { scribe: 'écrivaine publique', chronicler: 'chroniqueuse', merchant: 'marchande', hunter: 'chasseuse', explorer: 'éclaireuse' }; // au féminin, quand il change
const penFr = (s, i, k) => (PEN_F[k] && deriveNpcLook.sexOf(getNpc(s, i, N), s.ext[i]) === 1 ? PEN_F[k] : PEN[k]);
const SEAT = 0, TAX = [0, 5, 9, 12, 16], LEDGER = [0, 1, 2, 4, 5, 8], STOCK = { paper: 6, charcoal: 4, leather: 2 };
const BOOKISH = { clerk: 1, scribe: 1, copyist: 1, chronicler: 1, explorer: 1, mapper: 1 };
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);

// Qui tient la plume, et pour quoi (cache du jour) : index -> clé de PEN.
function roles(s) {
  const T = transientOf(s); if (T.pen && T.pen.d === s.day && T.pen.n === s.npcCount) return T.pen.m;
  const m = new Map(), best = {}, cop = {};
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || i === s.playerIdx || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || (n.ageLife & 7) < 3) continue;
    if (e.av) { m.set(i, 'explorer'); continue; } // aventurier qui voit du pays (explorers.js)
    if (e.mp) { m.set(i, 'mapper'); continue; } // cartographe d'un bourg : ses cartes se vendent à l'atelier (mapper.js, map_talk.js)
    const role = npcRole(n, e), L = literacy(s, i);
    if (role === 'hunter' && L >= 1 && (e.grp == null || e.lead === -1)) { m.set(i, 'hunter'); continue; } // chasseur du bourg, chef d'un camp
    if (e.town === undefined || e.site !== undefined || n.bitFlags & FL.HOSTILE) continue;
    if (role === 'scholar' && L >= 3) { m.set(i, 'chronicler'); continue; }
    if (role === 'priest' && L >= 3 && cop[e.town] === undefined) { cop[e.town] = i; m.set(i, 'copyist'); continue; }
    if (role === 'priest' && L >= 2) { m.set(i, 'herbalist'); continue; }
    if (role === 'guard' && L >= 2) { m.set(i, 'guard'); continue; }
    if (role === 'merchant' && L >= 2) m.set(i, 'merchant');
    if (L >= 2 && role !== 'priest' && role !== 'scholar' && role !== 'guard') { const sc = L * 100 + witOf(s, i), b = best[e.town]; if (!b || sc > b[1]) best[e.town] = [i, sc]; }
  }
  for (const t in best) m.set(best[t][0], +t === SEAT ? 'clerk' : 'scribe'); // le meilleur lettré du bourg prête sa plume aux autres
  T.pen = { d: s.day, n: s.npcCount, m }; return m;
}
export const penOf = (s, i) => { const k = roles(s).get(i); return k ? { k, fr: penFr(s, i, k), town: (s.ext[i] || {}).town } : null; };
export const pensIn = (s, town) => [...roles(s)].filter(([i]) => (s.ext[i] || {}).town === town).map(([i, k]) => ({ i, k, fr: penFr(s, i, k) }));

// Faits d'un écrit de sorte k sous la plume de i, tirés de l'état du monde à cet instant.
function facts(s, i, k) {
  const e = s.ext[i] || {}, tn = e.town ?? -1, T = tn >= 0 ? townOf(s, tn) : null, h = hash2D(getNpc(s, i, N).entityId | 0, 0x7e1, 5) >>> 0;
  if (k === 'cpt' && T) return { f: [tn, Math.round(T.c), ...LEDGER.flatMap((g) => [g, Math.round(T.g[g]), Math.round(goodPrice(s, tn, g))])] };
  if (k === 'dime') {
    const R = s.w && s.w.rk, towns = SETTLEMENTS.filter((t) => townOf(s, t.id)).sort((a, b) => townOf(s, b.id).pop - townOf(s, a.id).pop).slice(0, 6);
    if (R) return { f: [R.tax | 0, Math.round(R.c), ...towns.flatMap((t) => [t.id, Math.round(TAX[R.tax | 0] * townOf(s, t.id).pop / 10)])], v: alive(s, R.k) ? authorName(s, R.k) : '' };
    return { f: [-1, 0, ...towns.flatMap((t) => [t.id, Math.round(townOf(s, t.id).c)])] };
  }
  if (k === 'sup' && T) {
    const days = Math.floor(T.g[0] / Math.max(1, T.pop * 0.25)), u = ask('unrestOf', s, tn), ire = typeof u === 'number' ? (u >= 60 ? 3 : u >= 30 ? 2 : 0) : u && typeof u === 'object' ? Math.min(3, (u.lvl ?? u.l ?? 0) | 0) : (T.want >= 2 ? 2 : 0) + (T.c < 10 ? 1 : 0);
    return { f: [tn, Math.min(99, days), T.want | 0, Math.round(T.c), Math.min(3, ire)] };
  }
  if (k === 'chro') {
    const ev = (s.eventLog || []).filter((x) => x.t === 'crisis').slice(-6), line = (s.settings && s.settings.line) || [], R = s.w && s.w.rk;
    const f = [1 + Math.floor((s.day - 1) / 30), ...ev.flatMap((x) => [x.day | 0, x.id | 0]), -1]; line.slice(-3).forEach((l, j) => f.push(l.d | 0, line.length - Math.min(3, line.length) + j));
    return { f, v: R && alive(s, R.k) ? authorName(s, R.k) : '' };
  }
  if (k === 'grim') { const L = discLevel(s, i, D.CERCLE), el = Object.keys(CIRCLES), ok = el.filter((x) => CIRCLES[x].lvl <= Math.max(1, L)); return { f: [el.indexOf(ok[h % ok.length]), L >= 40 ? 2 : 1] }; }
  if (k === 'rec') return { f: [(h % 8) * 60 + ((h >>> 3) % 2) * 10 + ((h >>> 5) % 10)] };
  if (k === 'abc') return { f: [] };
  if (k === 'jrn') {
    const n = getNpc(s, i, N), c = e.hearth || e.home || [n.gridX, n.gridY], f = [0, tn];
    densNear(s, c[0], c[1], 70, 6).forEach((g, j) => f.push(Math.max(1, s.day - j), g.k === 9 ? 2 : g.k === 10 ? 3 : 1, g.k <= 4 ? g.k : 0, g.x, g.y, g.n));
    return { f };
  }
  if (k === 'avis') {
    const law = s.soc && s.soc.law && s.soc.law[tn]; if (law && law[0] > 0) return { f: [0, tn, Math.min(4, law[0] | 0), Math.round((law[1] | 0) / 2)] };
    let chief = -1; for (let j = 0; j < s.npcCount; j++) { const x = s.ext[j]; if (x && x.site === 'ecorcheurs' && alive(s, j) && (chief < 0 || getNpc(s, j, N).level > getNpc(s, chief, N).level)) chief = j; }
    return chief >= 0 ? { f: [1, tn, 4, 40 + getNpc(s, chief, N).level * 5], v: authorName(s, chief) } : null;
  }
  return null;
}
const WRITES = { clerk: ['dime', 'sup'], scribe: ['sup'], copyist: ['abc', 'chro'], chronicler: ['chro', 'grim'], herbalist: ['rec'], merchant: ['cpt'], hunter: ['jrn'], guard: ['avis'] };

// Ce que i a écrit et garde chez lui (rien de stocké) : [{ k, title, f, v?, q?, t, price }].
export function docsOf(s, i) {
  const p = penOf(s, i); if (!p || ((s.ext[i] || {}).wrl | 0) > s.day) return [];
  if (p.k === 'explorer') return explorerDocs(s, i);
  const out = [];
  for (const k of WRITES[p.k] || []) {
    if (k === 'grim' && discLevel(s, i, D.CERCLE) < 1) continue;
    const x = facts(s, i, k); if (!x) continue;
    out.push(Object.assign(x, { k, t: p.town ?? -1, title: titleOf(k, x, p.town), price: KINDS[k].v }));
  }
  return out;
}
const titleOf = (k, x, tn) => (k === 'chro' ? `Chronique ${tn >= 0 ? 'tenue ' + aP(tn) : 'du pays'}, tome ${x.f[0]}` : k === 'grim' ? `Grimoire du ${CIRCLES[Object.keys(CIRCLES)[x.f[0]]].fr.toLowerCase()}`
  : k === 'jrn' && !x.f[0] ? 'Journal de chasse' : KINDS[k].fr);

// L'écrit sort des mains de son auteur : vendu, offert (la copie coûte son papier et son fusain), pris sur lui (how 'take' : rien à payer).
export function obtainDoc(s, i, k, to, how = 'buy') {
  const d = docsOf(s, i).find((x) => x.k === k); if (!d) return { ok: false, why: 'none' };
  const e = s.ext[i], need = KINDS[k].need, p = penOf(s, i);
  if (how !== 'take') { for (const m in need) if ((e.inv[m] | 0) < need[m]) return { ok: false, why: 'materials', need: m }; for (const m in need) e.inv[m] -= need[m]; }
  else e.wrl = s.day + 3; // ses écrits pris, il lui faut trois jours pour les refaire
  const r = writeDoc(s, k, i, d.f, { t: d.t, r: p.fr + (d.t >= 0 ? ' ' + aP(d.t) : ''), v: d.v, q: d.q, g: d.g });
  if (!r) return { ok: false, why: 'full' };
  if (d.v) r.v = d.v;
  return { ok: true, key: giveDoc(s, r, to), r, price: d.price };
}

// Chaque matin : papier (roseaux), fusain (bois du bourg, payé), cuir de reliure (peaux du bourg, payées) ; l'écrivain public vit des lettres.
export function stepScribesDay(s) {
  let w = 0;
  for (const [i, k] of roles(s)) {
    const e = s.ext[i], tn = e.town, T = tn != null ? townOf(s, tn) : null, n = getNpc(s, i, N);
    if (!BOOKISH[k] && k !== 'merchant') continue;
    e.inv.paper = Math.max(e.inv.paper | 0, Math.min(STOCK.paper, (e.inv.paper | 0) + 2));
    if ((e.inv.charcoal | 0) < 2 && T && T.g[5] >= 1) { T.g[5] -= 1; e.inv.charcoal = (e.inv.charcoal | 0) + 3; if (n.copper > 0) { setNpc(s, i, { copper: n.copper - 1 }); townPay(s, tn, 1); } }
    if ((k === 'copyist' || k === 'chronicler' || k === 'explorer') && (e.inv.leather | 0) < 1 && T && T.g[10] >= 1) { T.g[10] -= 1; e.inv.leather = 1; const c = Math.min(getNpc(s, i, N).copper, Math.ceil(goodPrice(s, tn, 10))); setNpc(s, i, { copper: getNpc(s, i, N).copper - c }); townPay(s, tn, c); }
    if (k === 'scribe' || k === 'clerk') w += letters(s, i, tn);
  }
  return w;
}
function letters(s, i, tn) { // un habitant qui ne sait pas écrire paie une lettre (1 à 2 c) : papier et fusain s'en vont avec
  const e = s.ext[i]; if ((e.inv.paper | 0) < 1 || (e.inv.charcoal | 0) < 1) return 0;
  const h = hash2D(i, s.day, s.seed ^ 0x1e7) >>> 0, pay = 1 + (h & 1);
  for (let j = h % s.npcCount, c = 0; c < 40; c++, j = (j + 7) % s.npcCount) {
    const x = s.ext[j], n = getNpc(s, j, N); if (!x || j === i || x.town !== tn || x.site !== undefined || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE) || j === s.playerIdx) continue;
    if (n.copper < pay + 3 || literacy(s, j) >= 2) continue;
    setNpc(s, j, { copper: n.copper - pay }); setNpc(s, i, { copper: getNpc(s, i, N).copper + pay }); e.inv.paper--; e.inv.charcoal--;
    return 1;
  }
  return 0;
}
