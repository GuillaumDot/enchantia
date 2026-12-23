// www/src/wr_store.js — Les écrits comme objets du monde (pur, 0 DOM/Three/aléa). Un écrit n'existe en mémoire que lorsqu'il a quitté
// la main de son auteur : acheté, volé, trouvé sur un mort, tombé d'une charrette. Tant qu'il reste chez son auteur, il est déduit de
// ce que l'auteur est et sait (scribes.js, explorers.js) et ne coûte rien à la sauvegarde. Sorti, il devient un objet unique du sac :
// clé « wr_<sorte>_<numéro> », un petit enregistrement (auteur, jour, lieu, faits) d'où le texte est recomposé à chaque lecture
// (wr_text.js). Il pèse son papier, se pose au sol, se vend, se vole, brûle avec le tas où il gît, et s'oublie quand il n'est plus nulle part.
// Mémoire : s.w.wr = { n: prochain numéro, L: [{ i, k, a, e, n, r, d, t, f, c?, q? }] } (auteur idx / entityId / nom / qualité, jour, bourg,
// faits, copiste, précision d'une carte). Plafond WR.cap enregistrements (les plus vieux écrits hors du sac du héros cèdent la place).
import { getNpc, hash2D } from './state.js';
import { itemInfo, useItem } from './inventory.js';
import { barterTrade } from './locations.js';
import { worldOf } from './climate.js';
import { groundOf, prunePile } from './ground.js';
import { burningAt } from './fire.js';
import { ask } from './wr_links.js';

const N = {};
export const WR = Object.freeze({ cap: 96, day: 6 });
// Sortes d'écrits : nom, support, grammes, prix de base (c), dessin (icône et forme au sol), matières pour l'écrire.
const K = (fr, sup, g, v, ico, need) => Object.freeze({ fr, sup, g, v, ico, need: Object.freeze(need) });
const LEAF = { paper: 1, charcoal: 1 }, ROLL = { paper: 2, charcoal: 1 }, NOTE = { paper: 4, charcoal: 2, leather: 1 }, BOOK = { paper: 8, charcoal: 3, leather: 1 };
export const KINDS = Object.freeze({
  bon: K('Bon de livraison', 'feuille', 6, 1, 'scroll', LEAF), cpt: K('Livre de comptes', 'carnet', 220, 6, 'book', NOTE),
  dime: K('Rôle de la dîme', 'rouleau', 40, 4, 'scroll', ROLL), sup: K('Supplique au roi', 'feuille', 8, 2, 'scroll', LEAF),
  chro: K('Chronique', 'livre', 650, 30, 'book', BOOK), abc: K('Abécédaire', 'livret', 160, 9, 'book', { paper: 3, charcoal: 1 }),
  grim: K('Grimoire', 'livre', 800, 60, 'book', BOOK), rec: K('Recette d\'herboriste', 'feuille', 6, 6, 'scroll', LEAF),
  jrn: K('Journal de route', 'carnet', 300, 8, 'book', NOTE), map: K('Carte', 'feuille', 12, 6, 'map', LEAF),
  avis: K('Avis de recherche', 'feuille', 5, 0, 'scroll', LEAF), let: K('Lettre', 'feuille', 5, 1, 'scroll', LEAF)
});

export function wrOf(s) { const W = worldOf(s); wrOf.cur = s; return W.wr || (W.wr = { n: 1, L: [] }); }
export const keyOf = (r) => `wr_${r.k}_${r.i}`;
export const isDoc = (key) => typeof key === 'string' && key.startsWith('wr_');
export function docOf(s, key) {
  const m = /^wr_([a-z]+)_(\d+)$/.exec(key || ''); if (!m) return null;
  const id = +m[2]; return wrOf(s).L.find((r) => r.i === id && r.k === m[1]) || null;
}

// Nom complet d'un être (fil « parole des PNJ » s'il est là, sinon le nom de toujours) et son nom de famille.
export function authorName(s, i) {
  if (!(i >= 0 && i < s.npcCount)) return 'un inconnu';
  const p = ask('personOf', s, i); if (p && p.full) return p.full;
  const e = s.ext[i] || {}; if (i === s.playerIdx && e.name) return e.name;
  const nm = ask('nameOf', getNpc(s, i, N), e); // interact_npc.js, lié à part : l'importer ici bouclerait les imports
  return nm ? nm + (e.fam ? ' ' + e.fam : '') : e.fam ? 'un ' + e.fam : 'un inconnu';
}

// Couche sur le papier un écrit sorti des mains de son auteur. o = { t: bourg, r: qualité de l'auteur, c: copiste, q: précision, d: jour }.
export function writeDoc(s, k, a, f, o = {}) {
  if (!KINDS[k]) return null;
  const W = wrOf(s), n = a >= 0 ? getNpc(s, a, N) : null;
  if (W.L.length >= WR.cap) gcDocs(s);
  if (W.L.length >= WR.cap) { const hero = heroKeys(s), j = W.L.findIndex((r) => !hero.has(keyOf(r))); if (j >= 0) W.L.splice(j, 1); else return null; }
  const r = { i: W.n++, k, a: a | 0, e: n ? n.entityId | 0 : 0, n: o.n || authorName(s, a), d: o.d ?? s.day, t: o.t ?? -1, f: f || [] };
  if (o.r) r.r = o.r; if (o.c) r.c = o.c; if (o.q != null) r.q = o.q; if (o.g && o.g.length) r.g = o.g; if (o.x) r.x = o.x; // cartes : lieux sauvages de sa main (g), ou édition d'un atelier (x : atlas.js)
  W.L.push(r);
  return r;
}
// Copie d'un écrit par la main de i : mêmes faits, même auteur, le copiste signe en bas. Une carte copiée perd en justesse.
export function copyDoc(s, r, i, q = r.q) {
  return writeDoc(s, r.k, r.a, r.f.slice(), { n: r.n, r: r.r, t: r.t, d: r.d, c: authorName(s, i), q: r.k === 'map' ? Math.min(r.q | 0, q | 0) : undefined, g: r.g, x: r.x });
}
export function giveDoc(s, r, idx) { const e = s.ext[idx]; if (!r || !e) return null; const key = keyOf(r); e.inv[key] = 1; return key; }

const heroKeys = (s) => { const e = s.ext[s.playerIdx], out = new Set(); if (e) for (const k in e.inv) if (isDoc(k) && e.inv[k] > 0) out.add(k); return out; };
// Où sont les écrits ? (sacs, tas au sol, coffres) : clé -> 1.
function present(s) {
  const out = new Set(), add = (inv) => { if (inv) for (const k in inv) if (inv[k] > 0 && isDoc(k)) out.add(k); };
  for (const e of s.ext) if (e) add(e.inv);
  for (const p of groundOf(s).values()) add(p.inv);
  for (const st of s.structures || []) if (st && st.inv) add(st.inv);
  return out;
}
// Oublie les écrits qui ne sont plus nulle part (brûlés, pourris au sol, partis avec un mort qu'on a enterré).
export function gcDocs(s) {
  const W = wrOf(s), here = present(s), n = W.L.length;
  W.L = W.L.filter((r) => here.has(keyOf(r)));
  return n - W.L.length;
}
// Le feu prend le papier : un tas au sol sur une case en flammes perd ses écrits.
export function burnDocs(s) {
  let n = 0;
  for (const p of groundOf(s).values()) {
    let hit = false; for (const k in p.inv) if (isDoc(k)) { hit = true; break; }
    if (!hit || !burningAt(s, p.x, p.y)) continue;
    for (const k in p.inv) if (isDoc(k)) { delete p.inv[k]; n++; s.events.push({ t: 'doc_burnt', key: k, x: p.x, y: p.y, tick: s.tick }); }
    prunePile(s, p);
  }
  return n;
}
// Écrits portés par i (clés du sac).
export const docsIn = (s, i) => { const e = s.ext[i]; return e ? Object.keys(e.inv).filter((k) => isDoc(k) && e.inv[k] > 0) : []; };

// Branchements dans le sac et le commerce : nom, poids, prix, geste « Lire ». Prix : base, plus une carte vaut ce qu'elle montre.
itemInfo.wr = (key) => {
  if (key === 'paper') return { key, kind: 'material', label: 'Papier', icon: 'scroll', grams: 4, use: 'Écrire', stats: { Matière: 'roseau battu', Usage: 'écrire, dresser une carte' } };
  const m = /^wr_([a-z]+)_/.exec(key), K0 = KINDS[m && m[1]] || KINDS.let, s = wrOf.cur, r = s && docOf(s, key);
  const stats = { Support: K0.sup }; if (r) { stats.Auteur = r.n; stats.Jour = 'J' + r.d; if (r.x) stats['Édition'] = String(r.x[3]); if (r.c) stats.Copie = r.c; }
  return { key, kind: 'material', label: r ? docOf.fr(r) : K0.fr, icon: K0.ico, grams: K0.g, use: 'Lire', stats };
};
barterTrade.valueOf.wr = (key) => {
  const m = /^wr_([a-z]+)_/.exec(key), K0 = KINDS[m && m[1]] || KINDS.let, s = wrOf.cur, r = s && docOf(s, key);
  if (r && r.k === 'map') { let b = 0; for (let v = r.f[0] >>> 0; v; v >>>= 1) b += v & 1; return r.x ? editionValue(s, r, b) : Math.max(2, Math.round((b + (r.g ? r.g.length : 0)) * (1 + (r.q | 0)) / 2)); }
  return K0.v || 1;
};
docOf.maps = Object.freeze(['Grande carte du pays', 'Carte des routes', 'Carte des terres sauvages']); // les trois éditions d'un atelier de cartographe (mapper.js)
// Édition d'atelier : [fonds, prix d'un lieu, d'une découverte] ; chaque édition plus récente en rabat un sixième ; la copie d'une main moins sûre vaut moins.
const EDV = [[8, 0.5, 0.4], [3, 0.3, 0], [3, 0, 0.3]];
function editionValue(s, r, b) {
  const c = s.w && s.w.at && s.w.at.c[r.x[0]], [v0, vp, vw] = EDV[r.x[2]] || EDV[0], old = c ? Math.max(0, c.no - r.x[3]) : 0;
  return Math.max(2, Math.round((v0 + b * vp + r.x[1] * vw + (r.f.length - 1) / 3 * 0.5) * Math.max(0.35, 1 - old / 6) * (1 + (r.q | 0)) / 4));
}
docOf.fr = (r) => (r.x ? docOf.maps[r.x[2]] || KINDS.map.fr : r.k === 'jrn' && !r.f[0] ? 'Journal de chasse' : (KINDS[r.k] || KINDS.let).fr); // nom de l'écrit (le journal d'un chasseur n'est pas celui d'un éclaireur)
docOf.hash = (r) => hash2D(r.i | 0, r.d | 0, 0x5c71) >>> 0; // graine de lecture d'un écrit (mots déchiffrés, tremblé d'une carte)
useItem.wr = 1; // useItem rend { read } pour un écrit : la fenêtre de lecture s'ouvre (ui_read.js), rien n'est consommé
