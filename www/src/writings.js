// www/src/writings.js — Livres et écrits des habitants : la porte d'entrée (pur, 0 DOM/Three/aléa). Branche sur le cœur (sim_core.js)
// les gens de plume (scribes.js), les éclaireurs qui dressent les cartes (explorers.js), les bons qui suivent les attelages, les écrits
// qui brûlent et ceux qu'on oublie ; dit ce que la lecture apprend au lecteur ; laisse le héros écrire s'il sait (carte, copie).
// Lectures pour les autres fils : writingsBy(s, i) (ce qu'un habitant a écrit), literacy(s, i) (0 illettré … 4 lettré).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { ROADS, SETTLEMENTS } from './settlement.js';
import { transientOf, worldOf } from './climate.js';
import { cartsOf } from './caravan.js';
import { dropAt } from './ground.js';
import { gainXp, D } from './disciplines.js';
import { literacy, gainLetters, garble, LIT } from './letters.js';
import { KINDS, wrOf, docOf, writeDoc, copyDoc, giveDoc, gcDocs, burnDocs } from './wr_store.js';
import { compose } from './wr_text.js';
import { applyMap, heroMapFacts } from './wr_maps.js';
import { docsOf, penOf, pensIn, stepScribesDay } from './scribes.js';
import { atlasOf } from './atlas.js';
import { populateExplorers, stepExplorers, explorerDocs } from './explorers.js';
export { literacy } from './letters.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const BY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t.id]));
const near = (s, i, r) => { const a = getNpc(s, i, N), b = getNpc(s, s.playerIdx, P); return Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)) <= r; };

// Ce qu'un habitant a écrit (titres) : lu par la parole des PNJ (« J'ai écrit … »).
export const writingsBy = (s, i) => docsOf(s, i).map((d) => ({ title: d.title, k: d.k }));

export function populateWritings(s) { return populateExplorers(s); } // monde neuf : les éclaireurs (après bourgs et nature)
export function installWritings(s) { if (!worldOf(s).av) populateExplorers(s); const W = wrOf(s); if (W.sd === undefined) W.sd = s.day; if (!s.taps.includes(feedWritings)) s.taps.push(feedWritings); return s; } // sd : jour du dernier pas quotidien

// Une minute : les éclaireurs marchent ; chaque heure, le feu prend le papier et les bons suivent les charrettes ; chaque jour, papier,
// fusain, lettres payées à l'écrivain public, et l'oubli des écrits qui ne sont plus nulle part.
export function stepWritings(s, clk) {
  if (!clk) return 0;
  const W = wrOf(s); if (W.sd === undefined) W.sd = s.day; const nd = clk === 2 || W.sd < s.day; W.sd = s.day; // le jour compté, pas minuit : une nuit dormie saute simTick (rest.passTime), et le papier ne revenait pas
  stepExplorers(s, nd ? 2 : clk);
  if (s.minute % 60 === 0) { burnDocs(s); bons(s); }
  if (nd) { stepScribesDay(s); gcDocs(s); }
  return 1;
}

// Bon de livraison de chaque attelage chargé (mémoire de passage) : qui l'a écrit, d'où, vers où, quoi.
function bons(s) {
  const T = transientOf(s), M = T.bon || (T.bon = new Map());
  for (const c of cartsOf(s)) {
    if (c.st === 2 || c.rot) { continue; }
    const R = ROADS[c.r], from = BY[c.d > 0 ? R.a : R.b], to = BY[c.d > 0 ? R.b : R.a], g = Object.keys(c.g).filter((k) => c.g[k] >= 1).slice(0, 3);
    const f = [c.id, from ?? -1, to ?? -1, ...g.flatMap((k) => [+k, Math.floor(c.g[k])])]; while (f.length < 9) f.push(0, 0); f.length = 9; f.push(Math.floor(c.c | 0));
    const old = M.get(c.id); if (old && old.f.join() === f.join()) continue;
    const w = from != null ? pensIn(s, from).find((p) => p.k === 'merchant' || p.k === 'scribe' || p.k === 'clerk') : null;
    M.set(c.id, { f, a: w ? w.i : -1, t: from ?? -1, r: w ? w.fr : 'roulier', d: s.day });
  }
}

function feedWritings(s, evs) { for (const ev of evs) feedOne(s, ev); }
function feedOne(s, ev) {
  if (ev.t === 'cart_wreck') { // la charrette renversée : son bon gît dans la cargaison
    const b = s.wt && s.wt.bon && s.wt.bon.get(ev.id); if (!b) return;
    const r = writeDoc(s, 'bon', b.a, b.f, { t: b.t, r: b.r, d: b.d, n: b.a < 0 ? 'le roulier' : undefined });
    if (r) dropAt(s, ev.x, ev.y, { ['wr_bon_' + r.i]: 1 });
  } else if (ev.t === 'death' && ev.idx >= 0 && ev.idx !== s.playerIdx && near(s, ev.idx, 60)) { // un homme de plume meurt sous vos yeux : ses écrits sont sur lui
    const p = penOf(s, ev.idx); if (!p || p.k === 'explorer') return;
    for (const d of docsOf(s, ev.idx).slice(0, 2)) { const r = writeDoc(s, d.k, ev.idx, d.f, { t: d.t, r: p.fr, q: d.q }); if (r) { if (d.v) r.v = d.v; giveDoc(s, r, ev.idx); } }
  }
}

// Lire : le texte (brouillé selon les lettres du lecteur) et, la première fois, ce que la lecture apprend vraiment.
export function readDoc(s, i, key, heard = 0) { // heard : quelqu'un vous le lit (vous savez ce qu'il dit, sans progresser en lettres)
  const r = docOf(s, key); if (!r) return null;
  const lit = heard ? Math.max(2, literacy(s, i)) : literacy(s, i), t = compose(s, r), seed = docOf.hash(r), e = s.ext[i], fx = [];
  const out = { r, lit, title: garble(t.title, Math.max(1, lit), seed), lines: t.lines.map((l, j) => garble(l, lit, seed + j)), sign: garble(t.sign || '', lit, seed + 99), copy: t.copy || '', fx };
  if (!lit && r.k !== 'map') { fx.push('Vous ne savez pas lire : un lettré pourrait vous le lire.'); return out; } // rien d'appris, rien de perdu
  const rd = e.rd || (e.rd = []); if (rd.includes(r.i)) return out;
  rd.push(r.i); if (rd.length > 40) rd.shift();
  if (r.k === 'map') { const m = applyMap(s, r, lit); if (m.towns + m.pins) fx.push(`Reporté sur votre carte : ${m.towns + m.pins} repère${m.towns + m.pins > 1 ? 's' : ''}.`); }
  if (lit >= 1) {
    if (r.k === 'jrn') { const f = [0]; for (let j = 2; j + 6 <= r.f.length; j += 6) if (r.f[j + 1] >= 1 && r.f[j + 1] <= 3) f.push(r.f[j + 3], r.f[j + 4], r.f[j + 1] === 1 ? r.f[j + 2] : r.f[j + 1] === 2 ? 9 : 10); const m = applyMap(s, { i: r.i, d: r.d, f, q: 1 }, lit); if (m.pins) fx.push(`Croix reportées sur votre carte : ${m.pins}.`); }
    if (heard) { /* lu par un autre : pas de progrès en lettres */ } else if (r.k === 'abc' && e.abd !== s.day) { e.abd = s.day; const g = gainLetters(s, i, LIT.abc, LIT.alone); fx.push(g.up ? 'Les lettres prennent sens : vous progressez.' : 'Vous ânonnez l\'alphabet, ligne après ligne.'); }
    else if (r.k !== 'abc') { const g = gainLetters(s, i, LIT.read); if (g.up) fx.push('À force de lire, vous lisez mieux.'); }
  }
  if (lit >= 2 && r.k === 'rec') { const id = r.f[0] | 0, pk = e.pk || (e.pk = []); if (!pk.includes(id)) { pk.push(id); fx.push('Vous connaissez désormais cette préparation.'); } }
  if (lit >= 2 && r.k === 'grim') { gainXp(s, i, D.CERCLE, 30); fx.push('Le Cercle vous est un peu moins étranger.'); }
  if (r.k === 'avis' && !r.f[0] && i === s.playerIdx && lit >= 1) fx.push('C\'est vous qu\'on recherche.');
  if (lit === 0) fx.push('Les noms vous échappent : vous ne savez pas lire.');
  s.events.push({ t: 'doc_read', idx: i, key, tick: s.tick });
  return out;
}

// Écrire soi-même (3 lettres au moins) : une carte de ce qu'on sait du pays, ou la copie d'un écrit qu'on a sous la main.
const HAVE = (e, need) => Object.keys(need).every((m) => (e.inv[m] | 0) >= need[m]);
export function canWrite(s, i, what, key) {
  const e = s.ext[i], lit = literacy(s, i); if (lit < 3) return { ok: false, why: 'Il faut savoir écrire.' };
  const need = what === 'copy' ? (KINDS[(docOf(s, key) || {}).k] || KINDS.let).need : KINDS.map.need;
  if (what === 'copy' && !docOf(s, key)) return { ok: false, why: 'Rien à copier.' };
  if (what === 'copy' && docOf(s, key).k === 'grim' && lit < 4) return { ok: false, why: 'Un grimoire ne se copie que d\'une main lettrée.' };
  return HAVE(e, need) ? { ok: true, need } : { ok: false, why: 'Il manque ' + Object.keys(need).map((m) => `${need[m]} ${{ paper: 'papier', charcoal: 'fusain', leather: 'cuir' }[m]}`).join(', ') + '.', need };
}
export function writeOwn(s, i, what, key) {
  const c = canWrite(s, i, what, key); if (!c.ok) return c;
  const e = s.ext[i], q = literacy(s, i) >= 4 ? 2 : 1;
  for (const m in c.need) e.inv[m] -= c.need[m];
  const r = what === 'copy' ? copyDoc(s, docOf(s, key), i, q) : writeDoc(s, 'map', i, heroMapFacts(s), { q, r: 'de sa main', g: i === s.playerIdx ? atlasOf(s).h.slice(-12) : [] });
  if (!r) return { ok: false, why: 'Plus de place.' };
  gainLetters(s, i, LIT.write); s.events.push({ t: 'doc_written', idx: i, k: r.k, tick: s.tick });
  return { ok: true, key: giveDoc(s, r, i), r };
}
writingsBy.explorer = explorerDocs; writingsBy.near = near;
