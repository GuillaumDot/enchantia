// www/src/ui_fief.js — Registre du Fief et page du Foyer (fenêtre Carte, côté interface). Le registre dit en clair ce que chaque bien a
// produit hier, ce qu'il coûte chaque aube et ce qui lui manque ; sur place on verse ou prélève au trésor, on charge la production, on
// règle les consignes. Le Foyer montre le fiancé, le conjoint (cœur, humeur, ce qu'il fait, le garde-manger), les enfants et ceux dont
// on a touché le cœur. Aucune règle ici : tout vient de fief.js / household.js.
import { CROPS } from './data_world.js';
import { getNpc } from './state.js';
import { iconSvg } from './ui_icons.js';
import { nameOf } from './interact_npc.js';
import { itemName } from './interact_env.js';
import { myDomains, domainNear, fiefView, fund, takeStock, supply, foundDomain } from './fief.js';
import { homeOf, kidsOf, spouseOf, parishOf, homeChoose, HOME } from './household.js';
import { placeName } from './repute.js';
import { socialCss } from './ui_society.js';

const N = {}, STAGE = ['Nourrisson', 'Enfant', 'Adolescent', 'Adulte', 'Aîné'];
const MOOD = { pride: ['fier de toi', 'fière de toi'], worry: ['inquiet', 'inquiète'], reproach: ['plein de reproches', 'pleine de reproches'], '': ['serein', 'sereine'] };
const ACT = { fire: 'entretient le feu', garden: 'travaille au potager', market: 'revient du marché', cook: 'est aux fourneaux', '': 'vaque à la maison' };
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const empty = (el, ico, title, text) => { const b = h('div', 'win-empty', el); h('span', 'inv-ico', b).innerHTML = iconSvg(ico); h('b', '', b, title); h('span', '', b, text); return b; };
const name = (s, i) => nameOf(getNpc(s, i, N), s.ext[i]);
const loyal = (v) => (v >= 150 ? 'dévoué' : v >= 90 ? 'fidèle' : v >= 50 ? 'hésitant' : 'prêt à partir');
function chips(box, list, toggle) { const w = h('div', 'laws', box); list.forEach(([l, on], i) => { const c = h('label', 'chip', w), inp = h('input', '', c); inp.type = 'checkbox'; inp.checked = on; inp.onchange = () => toggle(i); c.append(' ' + l); }); }
function gauge(box, pct, cls = 'e') { const b = h('div', 'so-bar ' + cls, box), f = h('s', '', b); f.style.left = '0'; f.style.width = Math.max(0, Math.min(100, pct)) + '%'; return b; }

// Registre du Fief : un cadre par bien du héros, puis de quoi fonder un domaine là où il se tient.
export function renderFief(el, s, note = '') {
  el.replaceChildren(); socialCss();
  const mine = myDomains(s), near = domainNear(s, 12), me = s.playerIdx, again = (t) => renderFief(el, s, t || '');
  if (note) h('p', 'so-warn', el, note);
  if (!mine.length) empty(el, 'build', 'Aucun bien', 'Parle à un forgeron, un tavernier, un meunier ou un fermier pour racheter son affaire. Ou fonde ton domaine en terre libre, loin des bourgs.');
  for (const d of mine) {
    const v = fiefView(s, d), box = h('div', 'domain', el), here = d === near;
    h('h4', '', box, `${v.title} — trésor ${v.treasury} c`);
    h('p', 'muted', box, `${v.sub} · ${d.employees.length}/12 à l'ouvrage${here ? '' : ' · tu n\'y es pas : le trésor et les stocks se gèrent sur place'}`);
    for (const l of v.lines) h('p', '', box, l);
    for (const m of v.staff) { const r = h('div', 'so-staff', box); h('span', '', r, name(s, m.idx) + (m.steward ? ' (intendant)' : '')); h('i', '', r, `${m.wage} c par jour · ${loyal(m.loy)}`); }
    if (v.stock.length) { const st = h('div', '', box); for (const [fr, n] of v.stock) h('span', 'chip', st, `${fr} ${n}`); }
    const btn = h('div', 'so-btns', box), B = (t, fn, off) => { const b = h('button', '', btn, t); b.disabled = !here || !!off; b.onclick = () => again(fn()); };
    B('Verser 50 c', () => { fund(s, d, 50); }, getNpc(s, me, N).copper < 1);
    B('Prélever 50 c', () => { fund(s, d, -50); }, d.treasury < 1);
    B('Déposer vivres et matières', () => { const g = supply(s, d), k = Object.keys(g); return k.length ? 'Déposé : ' + k.map((q) => `${g[q]} ${itemName(q)}`).join(', ') + '.' : 'Tu ne portes rien d\'utile au domaine.'; });
    B('Charger la production', () => { const g = takeStock(s, d), k = Object.keys(g); return k.length ? 'Dans ton sac : ' + k.map((q) => `${g[q]} ${itemName(q)}`).join(', ') + '.' : ''; }, !v.stock.some((x) => x[2] !== 'food'));
    h('p', 'muted', box, 'Consignes à l\'intendant');
    chips(box, v.flow, (i) => { d.flow ^= 1 << i; });
    h('p', 'muted', box, 'Lois du domaine');
    chips(box, v.laws, (i) => { d.laws ^= 1 << i; });
  }
  const f = h('div', 'domain', el), fb = h('div', 'so-btns', h('div', '', f));
  f.prepend(h('p', 'muted', null, 'Là où tu te tiens, en terre libre : 200 c et une clairière dégagée. La mine veut un filon, au-delà du Foyer.')); f.prepend(h('h4', '', null, 'Fonder'));
  for (const [k, t] of [['hold', 'Un domaine'], ['farm', 'Une ferme'], ['mine', 'Une mine']]) h('button', '', fb, t).onclick = () => again(foundDomain(s, me, k).text);
  return el;
}

// Page du Foyer : fiançailles, conjoint, enfants, cœurs touchés.
export function renderHome(el, s, idx) {
  el.replaceChildren(); socialCss();
  if (idx < 0) return el;
  const e = s.ext[idx] || {}, H = homeOf(s), sp = spouseOf(s), kids = kidsOf(s), fi = e.fiance != null && getNpc(s, e.fiance, N).bitFlags & 1 ? e.fiance : -1, loved = [];
  for (let i = 0; i < s.npcCount; i++) { const x = s.ext[i], a = x && x.affection ? x.affection[idx] | 0 : 0; if (a > 0 && i !== sp && i !== fi && getNpc(s, i, N).bitFlags & 1) loved.push([a, i]); }
  if (sp < 0 && fi < 0 && !kids.length && !loved.length) empty(el, 'wheat', 'Sans famille', `Offre un présent à quelqu'un qui te plaît, puis reviens le voir jour après jour. À ${HOME.love} d'affection, demande sa main : la noce se dit à l'autel d'un temple.`);
  if (fi >= 0) {
    const n = getNpc(s, fi, N), r = parishOf(n.gridX, n.gridY), box = h('div', 'domain', el), d = ((s.ext[fi] || {}).wed | 0) - s.day;
    h('h4', '', box, `Promis à ${name(s, fi)}`);
    h('p', '', box, `La noce se dit de jour, à l'autel${r ? ' du temple ' + placeName.of(r.town) : ''}${d > 0 ? ', à partir de demain' : ' : c\'est quand tu veux'}.`);
  }
  if (sp >= 0 && H) {
    const f = ((s.ext[sp] || {}).sex | 0) === 1 ? 1 : 0, box = h('div', 'domain', el);
    h('h4', '', box, `${name(s, sp)} — ${f ? 'ton épouse' : 'ton époux'}`);
    h('p', '', box, `Cœur ${H.heart}/100 · ${(MOOD[H.mood] || MOOD[''])[f]} · ${f ? 'elle' : 'il'} ${ACT[(s.ext[sp] || {}).homeAct || '']}${H.fire ? ' · le feu est allumé' : ''}`);
    gauge(box, H.heart);
    h('p', 'muted', box, H.h ? homeChoose(s, 'h_state').text : 'Vous n\'avez pas de toit à vous.');
    h('p', 'muted', box, 'Rentre souvent, garnis le garde-manger, rentre du bois avant le gel : parle-lui de « la maison ».');
  }
  if (kids.length) {
    const box = h('div', 'domain', el); h('h4', '', box, `Enfants (${kids.length}/${HOME.kids})`);
    for (const c of kids) { const k = getNpc(s, c, N), ek = s.ext[c] || {}; h('div', 'so-staff', box, `${name(s, c)} · ${STAGE[k.ageLife & 7]}${ek.born != null ? ' · ' + (s.day - ek.born) + ' jours' : ''}${(k.ageLife & 7) >= 3 ? ' · héritier' : ''}`); }
  }
  if (loved.length) {
    const box = h('div', 'domain', el); h('h4', '', box, 'Cœurs touchés');
    for (const [a, i] of loved.sort((x, y) => y[0] - x[0]).slice(0, 4)) { const r = h('div', 'so-staff', box), tn = (s.ext[i] || {}).town; h('span', '', r, name(s, i) + (tn !== undefined ? ` (${placeName(tn)})` : '')); h('i', '', r, `${a}/100${a >= HOME.love ? ' · prêt à t\'épouser' : ''}`); }
  }
  const fields = s.fields.filter((q) => q.crop !== null);
  if (fields.length) h('p', 'muted', el, 'Champs : ' + fields.map((q) => `${CROPS[q.crop].key} ${(q.stage * 100) | 0}%`).join(', '));
  return el;
}
