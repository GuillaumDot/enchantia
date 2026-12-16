// www/src/ui_bonds.js — Livre des Liens (fenêtre Proches, onglet Liens) : trois pages, Ennemis jurés, Alliés jurés, Visages connus.
// Chaque carte : la tête du PNJ (gfx_portrait), son nom et son titre s'ils sont connus (sinon « Inconnu » : la Némésis peut avoir
// un visage sans nom), son rang, le dernier souvenir daté et situé, et ce que le héros sait de lui selon le niveau de connaissance
// (kin_know.factsOf) : métier, bourg, famille, puis tempérament, origine, arme, force. Rien d'inventé.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { openDialog } from './ui_dialog.js';
import { plateOf, sideClass } from './ui_plate.js';
import { portraitOf } from './gfx_portrait.js';
import { factsOf, KNOW_FR } from './kin_know.js';
import { nemList, recOf, sideOfRec } from './nemesis.js';
import { memoOf } from './nemesis_lines.js';
import { traitsOf } from './hero_traits.js';
import { placeName, placeAt } from './repute.js';
import { itemName } from './interact_env.js';

const FL = MATH_CAPS.FLAGS, N = {}, E0 = {};
const RANK = { '-1': ['Rival', 'Ennemi juré', 'Ennemi juré', 'Légende de haine'], 1: ['Ami', 'Obligé', 'Allié juré', 'Frère de serment'] };
const FEM = { Rival: 'Rivale', Ami: 'Amie', 'Obligé': 'Obligée', 'Ennemi juré': 'Ennemie jurée', 'Allié juré': 'Alliée jurée', 'Frère de serment': 'Sœur de serment' };
const rankFr = (side, rk, fem) => { const w = RANK[side || 1][rk]; return fem ? FEM[w] || w : w; };
const EMPTY = { '-1': 'Personne ne te hait encore. Frapper, voler, tuer : les actes laissent des traces, et ceux qui survivent s\'en souviennent.',
  1: 'Aucun allié juré. Aide, soigne, sauve, bats-toi aux côtés des gens : ils ne l\'oublient pas.', 0: 'Tu ne connais personne. Parle aux gens : c\'est ainsi qu\'on apprend leur nom.' };
const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };

// Qui figure sur la page (side −1, +1 ou 0), du lien le plus fort au plus faible.
export function bondsPage(s, side) {
  const out = [];
  if (side) {
    for (const i of nemList(s)) { const r = recOf(s, i); if (r && sideOfRec(r) === side && getNpc(s, i, N).bitFlags & FL.ALIVE) out.push(i); }
    return out.sort((a, b) => recOf(s, b)[1] - recOf(s, a)[1] || Math.abs(recOf(s, b)[0]) - Math.abs(recOf(s, a)[0]));
  }
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.kn & 3) || i === s.playerIdx || sideOfRec(e.nm)) continue;
    if (getNpc(s, i, N).bitFlags & FL.ALIVE) out.push(i);
  }
  return out.sort((a, b) => (s.ext[b].kt | 0) - (s.ext[a].kt | 0)).slice(0, 40);
}

function facts(s, i, n, fem, noW) { // ce qu'on sait, en mots
  const e = s.ext[i] || E0, f = factsOf(s, i), out = [];
  if (f.includes('role')) { const r = openDialog.roleFr(s, i); const t = e.town != null ? placeName(e.town) : ''; if (r || t) out.push([r, t && 'de ' + t].filter(Boolean).join(' ')); }
  if (f.includes('family')) { const k = (e.children || []).length; const m = fem ? 'mariée' : 'marié'; out.push(e.spouse != null && e.spouse >= 0 ? (k ? `${m}, ${k} enfant${k > 1 ? 's' : ''}` : m) : k ? `${k} enfant${k > 1 ? 's' : ''}` : 'sans famille'); }
  if (f.includes('temper')) { const T = traitsOf(s, i); out.push(`${T.temper.fr} : ${T.temper.line.replace(/\.$/, '')}`, T.origin.fr); }
  if (f.includes('weapon') && !noW) { const w = (e.gear || E0).weapon; out.push(w && w !== 'fists' ? itemName(w) : 'mains nues'); }
  if (f.includes('level')) out.push('niveau ' + n.level);
  return out;
}

function card(list, app, i) {
  const s = app.state, n = getNpc(s, i, N), pl = plateOf(s, i), r = recOf(s, i), side = sideOfRec(r), c = h('article', 'bd-card ' + sideClass(side), list);
  const face = h('i', 'bd-face', c), u = portraitOf(app, i); if (u) face.style.backgroundImage = `url(${u})`; else face.classList.add('none');
  const body = h('div', 'bd-body', c), head = h('header', '', body);
  h('b', 'bd-name', head, pl.known ? pl.name + (pl.title ? ' ' + pl.title : '') : (pl.fem ? 'Inconnue' : 'Inconnu') + (pl.title ? ', ' + pl.title.replace(/^(le|la|l') ?/, '') : ''));
  if (r && r[1]) { const pips = h('span', 'bd-rank', head); pips.title = rankFr(side, r[1], pl.fem); for (let k = 0; k < 3; k++) h('i', k < r[1] ? 'on' : '', pips); }
  h('small', 'bd-sub', body, [side ? rankFr(side, r[1], pl.fem) : 'Tu sais : ' + KNOW_FR[pl.lv].toLowerCase(), pl.lv >= 2 ? 'vu ' + (placeAt(n.gridX, n.gridY) >= 0 ? 'à ' + placeName(placeAt(n.gridX, n.gridY)) : 'dans la campagne') : ''].filter(Boolean).join(' · '));
  if (r) h('p', 'bd-memo', body, memoOf(r));
  const f = facts(s, i, n, pl.fem); if (f.length) h('p', 'bd-facts', body, f.join(' · '));
  return c;
}

// Rendu d'une page : side −1 ennemis, +1 alliés, 0 visages connus.
export function renderBonds(el, app, side) {
  const s = app.state; el.replaceChildren(); if (!s || s.playerIdx < 0) return el;
  const ids = bondsPage(s, side), list = h('div', 'bd-list', el);
  if (!ids.length) h('p', 'bd-empty', list, EMPTY[side]);
  for (const i of ids) card(list, app, i);
  return el;
}
renderBonds.facts = facts; // ce qu'on sait, en mots : aussi pour la fiche du regard (ui_ken.js)
