// www/src/ui_ways.js — Page « Chemins » de l'Atelier (rendu) : choisir sentier, route ou parvis et partir tracer ; ses chantiers ouverts, où ils en
// sont, les bras qu'on peut payer pour les finir ; ses chemins faits. Même style que les recettes (ui_craft.js).
import { WAY, WAYS, openWay, ptsOf } from './ways.js';
import { hireHands, hireQuote } from './way_life.js';
import { traceStart, heroWays, dropWay } from './way_hero.js';
import { setWaypoint } from './map_data.js';
import { getNpc } from './state.js';
import { renderPlots } from './ui_plots.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const SAY = {
  trail: ['Deux cases de large, terre battue. Rien à fournir, que ta peine.', 'On y va droit, sans ronces ; il s\'efface si plus personne n\'y passe.'],
  road: ['Trois cases de large, empierrée : une pierre par pas.', 'Les charrettes la prennent si elle relie ou raccourcit leurs routes.'],
  court: ['Des dalles, d\'un coin à l\'autre : une pierre par case.', 'Devant une porte, une place, un puits : au sec, et au goût du bourg.'] };
const V = { msg: '', ok: true };

// close : ferme la fenêtre (le tracé se fait en marchant).
export function renderWays(el, app, close) {
  el.replaceChildren(); const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  const mid = h('div', 'cr-mid', h('div', 'cr-wrap', el)), again = () => renderWays(el, app, close);
  if (V.msg) h('p', 'inv-msg' + (V.ok ? '' : ' bad'), mid, V.msg); V.msg = '';
  for (const k of ['trail', 'road', 'court']) {
    const K = WAY[k], c = h('div', 'cr-row way-card', mid), t = h('div', 'cr-it', c); h('b', '', t, K.label); for (const x of SAY[k]) h('small', '', t, x);
    const b = h('button', 'inv-go', c, 'Tracer'); b.dataset.way = k; b.onclick = () => { const T = traceStart(s, k); if (T) close(); else { V.ok = false; V.msg = s.combat ? 'Pas en plein combat.' : 'Il faut être dehors.'; again(); } };
  }
  renderPlots(mid, app, h, V, again, close); // sa maison (ui_plots.js)
  h('p', 'muted', mid, `Pierres en sac : ${openWay.stones(s, idx)} (un bloc taillé en vaut deux). On les tire des rochers, à la pioche.`);
  const L = heroWays(s); if (!L.length) return el;
  h('div', 'cr-h', mid, 'Mes chemins');
  for (const w of L.slice(0, 12)) {
    const { q } = w, r = h('div', 'cr-row way-row', mid), t = h('div', 'cr-it', r); h('span', '', t, `${WAY[q.k].label}, ${w.m} ${q.k === 'court' ? 'm²' : 'm'}`);
    h('small', '', t, !w.open ? 'Achevé' : q.cw ? `${w.pct} % · une équipe y travaille de 8 h à 17 h` : `${w.pct} % · en chantier`);
    const B = h('div', 'inv-btns', r), go = (label, fn) => { h('button', '', B, label).onclick = fn; };
    if (w.open) { const P = ptsOf(q), p = P[Math.min(P.length - 1, q.a)]; go('Y aller', () => { setWaypoint(s, p[0], p[1], 'Chantier'); close(); }); }
    if (w.open && !q.cw) go(`Payer des bras (${hireQuote(s, q)} cuivres)`, () => { const o = hireHands(s, q.i); V.ok = o.ok; V.msg = o.text; again(); });
    go('Effacer', (e) => { if (e.target.dataset.sure) { V.ok = dropWay(s, q.i); app.ctx && (app.ctx.needsResync = true); V.msg = V.ok ? 'L\'herbe reprend le chemin.' : 'Les charrettes y passent, maintenant : elle reste.'; again(); } else { e.target.dataset.sure = '1'; e.target.textContent = 'Sûr ?'; } });
  }
  h('p', 'muted', mid, `Cuivres : ${getNpc(s, idx, {}).copper}. Un sentier où plus personne ne passe s'efface en ${WAYS.fade} jours.`);
  return el;
}
