// www/src/ui_legends.js — Livre Ancien, page Légendes : ce que le héros sait de la mémoire du monde, et rien de plus. Ce qu'on raconte
// de lui (ses actes, de la bouche d'un témoin, grossis s'il le faut : tales.js) et son surnom ; les héros du pays et les prodiges dont la
// nouvelle est arrivée là où il se tient (renown.fameAt, tidings) ; les lieux baptisés qu'il a entendu nommer (toponym.js) ; les savoirs
// appris en parlant (lore.js) ; ses apprentissages (apprentice_hero.js) ; l'expédition à laquelle il s'est joint.
import { getNpc } from './state.js';
import { personOf } from './npc_names.js';
import { placeAt, placeName } from './repute.js';
import { tidByKey } from './tidings.js';
import { memLine, agoFr } from './memo_say.js';
import { strength } from './memo.js';
import { epithetOf, heroesAt, RANK_FR } from './renown.js';
import { revealed, giftSay, giftOf } from './prodigy.js';
import { topoKnown, atTopo } from './toponym.js';
import { LORE, loreOf } from './lore.js';
import { heroCrafts } from './apprentice_hero.js';
import { expLine } from './expedition.js';
import { beastLines } from './lgd_trail.js';

const N = {};
export const LEG = Object.freeze({ deeds: 5, heroes: 6, gifts: 4, places: 12 });
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const part = (el, title) => { const d = h('div', 'book-ms', el); h('h4', '', d, title); return d; };
const row = (d, t, on = true) => h('div', on ? 'ms done' : 'ms', d, t);

// Les actes du héros que l'on raconte : les plus forts d'abord, dits par le dernier à l'avoir appris (de bouche en bouche, il en rajoute).
export function deedsOf(s, max = LEG.deeds) {
  const p = s.playerIdx; if (!s.w || !s.w.mo || p < 0) return [];
  const by = (m) => m.slice(7).reverse().find((j) => j !== p && j >= 0) ?? -1;
  return s.w.mo.L.filter((m) => m[2] === p && by(m) >= 0).sort((a, b) => strength(s, b) - strength(s, a)).slice(0, max).map((m) => memLine(s, by(m), m, p)).filter(Boolean);
}
// Les prodiges dont la nouvelle est arrivée là où se tient le héros (ou qu'il a vus de ses yeux : il les connaît).
export function giftsKnown(s, x, y, max = LEG.gifts) {
  const P = (s.w && s.w.rn && s.w.rn.p) || [], at = placeAt(x, y), out = [];
  for (const i of P) {
    if (!revealed(s, i) || !(getNpc(s, i, N).bitFlags & 1)) continue; const t = tidByKey(s, `pd:${i}`), kw = ((s.ext[i] || {}).kw | 0) & 3;
    if (kw || (t && at >= 0 && t.kn[at] !== undefined)) out.push(`${personOf(s, i).first} a un don pour ${giftSay(giftOf(s, i))}.`);
    if (out.length >= max) break;
  }
  return out;
}

export function renderLegends(el, s) {
  el.replaceChildren(); const p = s.playerIdx; if (p < 0) return el;
  const me = getNpc(s, p, N), E = epithetOf(s, p), D = deedsOf(s);
  const a = part(el, 'Ce qu\'on raconte de toi');
  if (E && E.ep) row(a, `On t'appelle ${E.ep}${E.dark ? ', et on baisse la voix' : ''} : ${RANK_FR[E.rank]}.`);
  if (!D.length) h('p', 'note', a, '« Personne ne parle encore de toi. Les actes font les histoires. »');
  for (const t of D) h('p', 'note', a, '« ' + t + ' »');
  const H = heroesAt(s, me.gridX, me.gridY, LEG.heroes), G = giftsKnown(s, me.gridX, me.gridY);
  const b = part(el, 'Héros du pays' + (placeAt(me.gridX, me.gridY) >= 0 ? ' (ce qu\'on en dit à ' + placeName(placeAt(me.gridX, me.gridY)) + ')' : ''));
  if (!H.length && !G.length) h('p', 'note', b, '« Ici, on ne te parle d\'aucun héros. Les nouvelles vont de bourg en bourg. »');
  for (const x of H) row(b, `${personOf(s, x.i).first} ${x.ep}, ${RANK_FR[x.rank]}${x.did ? ' : ' + x.did : ''}.`, !x.dark);
  for (const t of G) row(b, '✧ ' + t);
  const B = beastLines(s), v = part(el, 'Bêtes légendaires'); if (!B.length) h('p', 'note', v, '« Il y a au fond des bois des bêtes que personne n\'a su prendre. Écoute les chasseurs, regarde le sol. »');
  for (const x of B) row(v, x.t, !!x.end);
  const T = topoKnown(s).slice(-LEG.places).reverse(), c = part(el, 'Lieux nommés');
  if (!T.length) h('p', 'note', c, '« Les grands faits donnent leur nom aux lieux. Écoute les gens. »');
  for (const t of T) row(c, `${t.name[0].toUpperCase() + t.name.slice(1)} — baptisé ${agoFr(s, t.day)}${t.a >= 0 ? ', pour ' + personOf(s, t.a).first : ''} (on dit « ${atTopo(t.name)} »).`);
  const L = loreOf(s, p), K = LORE.filter((l, k) => (L >>> k) & 1), d = part(el, 'Savoirs');
  if (!K.length) h('p', 'note', d, '« Les anciens savent des choses qu\'aucun livre ne dit. Parle-leur. »');
  for (const l of K) row(d, `${l[3][0].toUpperCase() + l[3].slice(1)} : ${l[1]}`);
  const C = heroCrafts(s);
  if (C.now || C.done.length) { const f = part(el, 'Apprentissages'); if (C.now) row(f, `En cours : ${C.now.c} chez ${personOf(s, C.now.m).first} (épreuve ${C.now.k}/${C.now.n}).`, false); for (const t of C.done) row(f, `Appris : ${t}.`); }
  const Q = (s.w && s.w.ex ? s.w.ex.L : []).find((x) => x[8] & 1); if (Q) { const g = part(el, 'Expédition'); row(g, expLine(s, Q[0]), false); }
  return el;
}
