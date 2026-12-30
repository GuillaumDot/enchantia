// www/src/ui_plots.js — « Bâtir » dans la page Chemins de l'Atelier (rendu) : partir tracer sa maison, suivre ses chantiers, engager une équipe, renoncer.
import { traceStart } from './way_hero.js';
import { HPLOT, heroPlots, hireCrew, leavePlot } from './plot_hero.js';
import { setWaypoint } from './map_data.js';

// h : fabrique d'éléments ; V : le mot du dernier geste ; again : redessine la page ; close : ferme la fenêtre (le tracé se fait en marchant).
export function renderPlots(mid, app, h, V, again, close) {
  const s = app.state, c = h('div', 'cr-row way-card', mid), t = h('div', 'cr-it', c), say = (o) => { V.ok = o.ok; V.msg = o.text; again(); }; h('b', '', t, 'Maison');
  h('small', '', t, 'Marche d\'un coin à l\'autre : de 3 à 7 cases de façade, la porte se tourne vers la rue.'); h('small', '', t, 'Monte-la de tes mains ou paie une équipe ; le bourg te vend la matière. Finie, elle est à toi.');
  const b = h('button', 'inv-go', c, 'Tracer'); b.dataset.way = 'house'; b.onclick = () => { if (traceStart(s, 'house')) close(); else say({ ok: false, text: s.combat ? 'Pas en plein combat.' : 'Il faut être dehors.' }); };
  const L = heroPlots(s); if (!L.length) return 0; h('div', 'cr-h', mid, 'Mes maisons');
  for (const o of L) {
    const { q } = o, r = h('div', 'cr-row way-row', mid), d = h('div', 'cr-it', r); h('span', '', d, `Maison, ${q.w} × ${q.p} cases`); h('small', '', d, o.line + (o.open && q.cw && !o.strike ? ' Une équipe y travaille de 7 h à 18 h.' : '') + (o.spent ? ` Matière payée : ${o.spent} c.` : ''));
    const B = h('div', 'inv-btns', r), go = (label, fn) => { h('button', '', B, label).onclick = fn; }; go('Y aller', () => { setWaypoint(s, q.x, q.y, o.open ? 'Chantier' : 'Ma maison'); close(); }); if (!o.open) continue;
    if (o.pay) go(`${HPLOT.hands} ouvriers : ${o.pay} cuivres, dont ${hireCrew.first(o.pay)} d'avance`, () => say(hireCrew(s, q.i))); if (o.owe) go(`Régler la paie (${o.owe} cuivres)`, () => say(hireCrew.pay(s, q.i)));
    if (o.raw) go('Renoncer', (e) => { if (e.target.dataset.sure) say(leavePlot(s, q.i)); else { e.target.dataset.sure = '1'; e.target.textContent = 'Sûr ?'; } });
  }
  return L.length;
}
