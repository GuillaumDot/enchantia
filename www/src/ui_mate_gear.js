// www/src/ui_mate_gear.js — Fiche d'un compagnon : toucher un emplacement ouvre ce qu'on peut lui faire porter (son sac et le tien, le mieux
// d'abord, l'écart affiché) ; « Reprendre » le rend ; sous la fiche, son sac et ce qu'on peut y glisser. Règles : mate_gear.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { itemInfo, listInventory } from './inventory.js';
import { iconSvg } from './ui_icons.js';
import { nameOf } from './interact_npc.js';
import { petName } from './interact_beast.js';
import { handWhy, handOver, dressMate, choicesFor, sparesOf } from './mate_gear.js';

const N = {}, BEAST = MATH_CAPS.FLAGS.BEAST, SLOT = { weapon: ['Arme', 'sword'], off: ['Bouclier', 'shield'], head: ['Casque', 'helm_cap'], armor: ['Armure', 'leather'], bag: ['Sac', 'satchel'] };
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const icon = (parent, r) => { h('span', 'inv-ico', parent).innerHTML = iconSvg(r.icon, r.mat); };
export const mateLabel = (s, i) => { const n = getNpc(s, i, N); return n.bitFlags & BEAST ? petName(n) : nameOf(n, s.ext[i]); };

// La liste d'un emplacement, à la place de la fiche. back(message) : revenir à la fiche.
export function gearPick(el, app, m, slot, back) {
  const s = app.state, me = s.playerIdx, cur = s.ext[m].gear && s.ext[m].gear[slot], has = cur && cur !== 'fists', list = choicesFor(s, m, slot), main = slot === 'weapon' ? 'Dégâts' : slot === 'bag' ? 'Cases' : 'Seuil';
  el.replaceChildren(); const box = h('section', 'sh-box mg-pick', el);
  h('h4', '', box, `${SLOT[slot][0]} · ${mateLabel(s, m)}`); h('p', 'muted sh-tip', box, has ? `Porte : ${itemInfo(cur).label}` : slot === 'weapon' ? 'Se bat à mains nues' : 'Ne porte rien ici');
  const why = handWhy(s, me, m), rows = h('div', 'mg-rows', box);
  for (const r of list) {
    const b = h('button', 'mg-row' + (r.from === 'me' && why ? ' off' : ''), rows); icon(b, r);
    const t = h('span', 'sh-st', b); h('b', '', t, r.label + (r.n > 1 ? ' ×' + r.n : '')); h('small', '', t, `${main} ${r.stats[main] ?? 0} · ${r.from === 'bag' ? 'dans son sac' : r.equipped ? 'tu le portes' : 'dans ton sac'}`);
    h('i', r.up > 0 ? 'good' : r.up < 0 ? 'bad' : 'muted', b, r.up > 0 ? '▲ +' + r.up : r.up < 0 ? '▼ ' + r.up : '=');
    b.onclick = () => { const x = dressMate(s, m, r.key, r.from); back(x.ok ? `${mateLabel(s, m)} porte maintenant : ${x.text}.` : x.text, x.ok); };
  }
  if (!list.length) h('p', 'note', box, 'Rien qui aille là, ni dans ton sac, ni dans le sien.');
  if (why) h('p', 'sh-warn', box, why);
  const acts = h('div', 'set-actions', box);
  if (has && !why) h('button', '', acts, `Reprendre : ${itemInfo(cur).label}`).onclick = () => { const x = handOver(s, m, me, cur); back(x.ok ? `${x.text} : dans ton sac.` : x.text, x.ok); };
  h('button', '', acts, 'Retour').onclick = () => back('');
  return box;
}

// Sous la fiche : son sac (toucher pour reprendre) et ce que le héros peut lui glisser (toucher pour donner).
export function sackBox(el, app, m, back) {
  const s = app.state, me = s.playerIdx, why = handWhy(s, me, m), box = h('section', 'sh-box mg-sack', el);
  const line = (title, list, a, b, empty) => {
    h('h4', '', box, title); const row = h('div', 'mg-chips', box); if (!list.length) h('span', 'muted', row, empty);
    for (const r of list) { const c = h('button', 'mg-chip' + (why ? ' off' : ''), row); icon(c, r); h('span', '', c, r.label + (r.n > 1 ? ' ×' + r.n : '')); c.onclick = () => { const x = handOver(s, a, b, r.key); back(x.ok ? (b === me ? `${x.text} : dans ton sac.` : `${x.text} : donné à ${mateLabel(s, m)}.`) : x.text, x.ok); }; }
  };
  line('Son sac', listInventory(s, m).filter((r) => !r.equipped), m, me, 'Vide');
  line('Lui donner', sparesOf(s, me), me, m, 'Ni soin ni vivre dans ton sac');
  if (why) h('p', 'sh-warn', box, why);
  return box;
}
