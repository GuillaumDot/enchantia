// www/src/ui_zones.js — « Pays », page du Livre Ancien (DOM) : la fiche de chaque pays dont le héros connaît le nom, telle qu'il la connaît
// (zone_sheet.js). Même cuir et mêmes jetons que l'Almanach ; on y vient aussi de la carte, et la carte s'ouvre d'ici sur le pays.
//   renderZones(el, app, open)   open(nom, onglet, page) : ouvre une autre page du Livre      renderZones.show = { z, pv } : le pays à montrer
import { zonesKnown, zoneSheet } from './zone_sheet.js';
import { renderWorldMap } from './ui_map.js';
import { mapScan } from './map_scan.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

export function renderZones(el, app, open) {
  const s = app.state, L = zonesKnown(s); el.replaceChildren(); el.classList.add('zn-page');
  if (!L.length) { h('p', 'muted', el, 'Tu n\'as encore vu aucun pays.'); return el; }
  const c = s.dv.getUint16(s.playerIdx * 64 + 8, true), here = { z: c & 255, pv: c >> 15 }, w = renderZones.show || here, q = L.find((a) => a.z === w.z && a.pv === w.pv) || L.find((a) => a.z === here.z && a.pv === here.pv) || L[0];
  renderZones.show = null;
  const bar = h('div', 'zn-bar', el);
  for (const a of L) { const b = h('button', a === q ? 'on' : '', bar, a.name); b.style.setProperty('--zn', `rgb(${mapScan.tint[a.z]})`); if (a.z === here.z && a.pv === here.pv) b.classList.add('here'); b.onclick = () => { renderZones.show = a; renderZones(el, app, open); }; }
  sheet(h('div', 'zn-sheet', el), s, zoneSheet(s, q.z, q.pv), () => { renderWorldMap.show = { z: q.z, pv: q.pv }; open('map', 0); });
  const on = bar.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  return el;
}
renderZones.show = null;

function sheet(el, s, Z, toMap) {
  const box = (t) => { const b = h('div', 'guide', el); if (t) h('h4', '', b, t); return b; }, A = box(Z.name), st = h('p', '', A);
  h('span', 'muted', st, Z.kind + ' · '); if (Z.state) { h('b', '', st, Z.state.name); h('span', 'muted', st, ' ' + Z.state.line); if (!Z.dangers.includes(Z.state.say)) h('p', '', A, Z.state.say); } else h('span', 'muted', st, Z.pv ? 'personne n\'y fait la loi' : Z.been ? 'tu n\'en sais pas l\'état' : 'tu n\'en sais presque rien');
  if (Z.throne) h('p', '', A, Z.throne);
  for (const q of Z.subs) if (q.seen) { const p = h('p', 'zn-sub', A); h('i', '', p, q.icon); h('b', '', p, q.name); h('span', 'muted', p, q.place ? ' · ' + q.place : ' · son cœur reste à trouver'); }
  const left = Z.subs.filter((q) => !q.seen).length; if (left) h('p', 'muted', A, Z.been ? `Tu n'as pas encore vu ${left === 1 ? 'un de ses coins' : left + ' de ses coins'}.` : 'Tu n\'y as jamais mis les pieds.');
  h('button', '', A, 'Voir sur la carte').onclick = toMap;
  const B = box('Ce qu\'on y trouve'); if (Z.gives) for (const r of Z.gives) h('span', 'chip', B, r); else h('p', 'muted', B, Z.pv ? 'Personne n\'en est revenu avec un inventaire.' : 'Tu n\'as vu ni ses champs, ni son marché.');
  const R = box('Ce qui y rôde'); if (Z.roams.length) for (const r of Z.roams) h('span', 'chip', R, r); else h('p', 'muted', R, 'Tu n\'y as croisé aucune bête.');
  const D = box('Dangers connus'); if (Z.dangers.length) for (const d of Z.dangers) h('p', '', D, d); else h('p', 'muted', D, 'Rien dont tu aies entendu parler.');
  const M = box('Marchés'); if (Z.markets.length) for (const m of Z.markets) { const p = h('p', '', M); h('b', '', p, m.name); h('span', 'muted', p, ` ${m.line} : `); h('span', '', p, m.rows.map((r) => `${r.fr} ${r.price} c${r.stock >= 0 ? ` (${r.stock} en réserve)` : ''}`).join(', ') + '.'); } else h('p', 'muted', M, 'Passe dans un bourg de ce pays : tu noteras ses prix.');
  if (Z.bounties.length) { const P = box('Primes lues au panneau'); for (const b of Z.bounties) h('p', '', P, `${b.ti} : ${b.rw} cuivres, ${b.pay} (${b.line}).`); }
  if (Z.news.length) { const N = box('Ce qu\'on en raconte'); for (const n of Z.news) h('p', '', N, n); }
}
