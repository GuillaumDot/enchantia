// www/src/ui_alchemy.js — Deux onglets de l'Atelier. « Alchimie » : trois rangées de puces (plante, minéral, organe), ce que chacun
// apporte dit en clair, la préparation qui en sort (son nom n'apparaît qu'une fois découverte), chance de réussite, Distiller.
// « Cercle » : les six cercles, ce qu'ils demandent à la terre, leur risque de contrecoup, et Tracer (le cercle part là où l'on est).
import { iconSvg } from './ui_icons.js';
import { itemInfo } from './inventory.js';
import { itemName } from './interact_env.js';
import { discLevel, D, tierOf } from './disciplines.js';
import { PLANTS, MINERALS, ORGANS, ALCH, prepId, prepName, prepPower, knows, knownCount, brewChance, brew } from './alchemy.js';
import { CIRCLES, RITE, ritePlan, riteOf, riteName, castCircle } from './circle.js';
import { READY, readyRite, riteReady, releaseRite } from './rite_ready.js';
import { lifeToast } from './life_fx.js';
import { ensureProgCss } from './ui_disc.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const view = { p: 0, m: 0, o: 0, msg: '', ok: true };

function row(parent, title, list, cur, inv, pick) {
  const box = h('div', 'fg-row', parent); h('span', 'fg-t', box, title);
  const line = h('div', 'fg-chips wrap', box);
  list.forEach((x, i) => { const n = inv[x.k] | 0, b = h('button', 'chip' + (i === cur ? ' on' : '') + (n ? '' : ' none'), line); h('b', '', b, x.fr); h('small', '', b, n ? '×' + n : '—'); b.onclick = () => pick(i); });
}

export function renderAlchemy(el, app) {
  ensureProgCss(); el.replaceChildren();
  const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  const e = s.ext[idx], inv = e.inv, L = discLevel(s, idx, D.REMEDES), redraw = () => renderAlchemy(el, app), set = (k) => (i) => { view[k] = i; view.msg = ''; redraw(); };
  const { p, m, o } = view, pl = PLANTS[p], mn = MINERALS[m], org = ORGANS[o], known = knows(s, idx, prepId(p, m, o)), w = prepPower(p, m, o, L), can = [pl, mn, org].every((x) => (inv[x.k] | 0) > 0);
  const wrap = h('div', 'cr-wrap fg-wrap', el), mid = h('div', 'cr-mid', wrap), head = h('div', 'fg-head', mid);
  h('b', '', head, `Remèdes · ${tierOf(L)}, niveau ${L}`); h('small', 'muted', head, `${knownCount(s, idx)} préparations découvertes sur ${ALCH.total}`);
  if (view.msg) h('p', 'inv-msg' + (view.ok ? '' : ' bad'), mid, view.msg);
  row(mid, 'Plante', PLANTS, p, inv, set('p')); row(mid, 'Minéral', MINERALS, m, inv, set('m')); row(mid, 'Organe', ORGANS, o, inv, set('o'));
  h('p', 'muted fg-hint', mid, 'La plante donne l\'effet, le minéral le règle, l\'organe y ajoute sa vertu. Les plantes se cueillent, les organes se prélèvent en dépeçant.');
  const d = h('div', 'inv-detail fg-out', h('div', 'cr-right', wrap)), top = h('div', 'inv-dt', d); h('span', 'inv-ico big', top).innerHTML = iconSvg('potion');
  const tt = h('div', '', top); h('b', '', tt, known ? prepName(p, m, o) : 'Préparation inconnue'); h('div', 'muted', tt, known ? 'Déjà distillée' : 'À découvrir : distille-la une fois');
  for (const [a, b] of [[pl.fr, pl.does], [mn.fr, mn.does], [org.fr, org.does]]) { const r = h('p', 'al-line', d); h('b', '', r, a + ' : '); h('span', '', r, b); }
  const tb = h('div', 'inv-stats', d);
  for (const [k, v] of [['Puissance', known ? w.pow : '?'], ['Toxicité', known ? w.tox : '?'], ['Réussite', brewChance(s, idx) + ' %'], ['Durée', known ? Math.round(w.dur / 600) + ' h' : '?']]) { const r = h('div', '', tb); h('span', 'muted', r, k); h('b', '', r, String(v)); }
  const go = h('button', 'inv-go cr-go', h('div', 'inv-btns', d), can ? 'Distiller' : 'Il manque un ingrédient'); go.disabled = !can;
  go.onclick = () => {
    const r = brew(s, idx, p, m, o); view.ok = r.ok;
    view.msg = r.ok ? `${r.name}${r.n > 1 ? ' ×' + r.n : ''} → rangé dans le Sac` + (r.isNew ? ' — nouvelle préparation découverte !' : '') : r.reason === 'spoiled' ? 'La cuve a tourné : tout est perdu, et tu as respiré les vapeurs.' : 'Il manque un ingrédient.';
    redraw();
  };
  return el;
}
renderAlchemy.view = view;

export function renderCircle(el, app, close) {
  ensureProgCss(); el.replaceChildren();
  const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  const L = discLevel(s, idx, D.CERCLE), box = h('div', 'ci-wrap', el), head = h('div', 'fg-head', box);
  h('b', '', head, `Cercle · ${tierOf(L)}, niveau ${L}`); h('small', 'muted', head, `Tracé là où tu te tiens, il porte à ${RITE.radius} cases. Rare et risqué : un cercle peut se refermer sur toi.`);
  const grid = h('div', 'ci-grid', box);
  for (const elem in CIRCLES) {
    const c = CIRCLES[elem], p = ritePlan(s, idx, elem), sp = riteOf(s, idx, elem), card = h('section', 'sh-box ci-card' + (p.why === 'level' ? ' lock' : ''), grid);
    h('b', 'ci-name', card, riteName(elem, sp) ? `« ${riteName(elem, sp)} »` : c.fr); h('small', 'muted', card, (riteName(elem, sp) ? c.fr + ' · ' : '') + c.does + '.');
    const cost = h('div', 'fg-cost', card);
    for (const g of p.rows) { const r = h('span', 'fg-c ' + (g.ok ? 'ok' : 'no'), cost); h('span', 'inv-ico', r).innerHTML = iconSvg(itemInfo(g.k).icon); h('b', '', r, `${Math.min(g.have, 99)}/${g.need}`); h('small', '', r, itemName(g.k)); }
    h('em', 'ci-risk', card, p.why === 'level' ? `Cercle ${c.lvl} requis` : `Contrecoup ${p.risk} % · puissance ${p.power}` + (sp.stage ? ` · rodé ${sp.stage}/4` : ''));
    const go = h('button', 'inv-go', card, p.why === 'ap' ? 'Pas ton tour' : 'Tracer'); go.disabled = !p.ok;
    go.onclick = () => { const r = castCircle(s, idx, elem); if (close) close(); lifeToast(app, r.text); };
    const rd = riteReady(s, idx), mine = rd && rd[0] === elem, pre = h('button', 'inv-go', card, mine ? (s.combat ? `Libérer (${READY.ap} PA)` : 'Tracé, il attend') : 'Tracer d\'avance'); // sort préparé (rite_ready.js)
    pre.disabled = mine ? !s.combat : !!s.combat || !!rd || p.why === 'level' || p.why === 'materials';
    pre.onclick = () => { const r = mine ? releaseRite(s, idx) : readyRite(s, idx, elem); if (close) close(); lifeToast(app, r.text); };
  }
  return el;
}
