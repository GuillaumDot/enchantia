// www/src/ui_forge.js — Onglet « Forge » de l'Atelier : composer une arme pièce par pièce. Cinq rangées de puces (forme, alliage,
// profil, garde, enduit) à gauche, l'arme qui en sort à droite : chiffres, qualité attendue, coût, bouton Forger. Une puce grisée
// dit le niveau de Forge qu'il faut. Sans lingot, « Fondre » passe le minerai au bas-fourneau. Même vocabulaire visuel que le Sac.
import { iconSvg } from './ui_icons.js';
import { itemInfo } from './inventory.js';
import { itemName } from './interact_env.js';
import { discLevel, D, tierOf } from './disciplines.js';
import { PART_FR, partCode, partsLabel } from './forge_parts.js';
import { FORGE_BASES, ALLOYS, forgeChoices, forgePlan, forgeCustom, smelt, smeltPlan } from './forge_work.js';
import { ensureProgCss } from './ui_disc.js';
import { wielded, weaponLore, NAME_STAGE } from './weapon_life.js'; import { nameOf } from './interact_npc.js'; import { getNpc } from './state.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const view = { base: 'sword', mat: 'iron', p: 0, g: 0, c: 0, msg: '', ok: true };
const WHY = { level: 'Ta main n\'est pas encore assez sûre', remedes: 'Il faut connaître les poisons (Remèdes 10)', materials: 'Il manque des matériaux' };
const sign = (v, unit = '') => (v > 0 ? '+' : '') + v + unit;

function row(parent, title, opts, cur, pick) { // une rangée de puces ; opts : [{ fr, note, lvl, ok, sub }]
  const box = h('div', 'fg-row', parent); h('span', 'fg-t', box, title);
  const line = h('div', 'fg-chips', box);
  opts.forEach((o, i) => {
    const b = h('button', 'chip' + (i === cur ? ' on' : '') + (o.ok ? '' : ' lock'), line); h('b', '', b, o.fr);
    if (!o.ok) h('small', '', b, o.why || 'Forge ' + o.lvl); else if (o.sub) h('small', '', b, o.sub);
    b.onclick = () => pick(i);
  });
}

function effects(m) { // ce que les pièces déplacent, en clair
  const out = [];
  if (m.dmg) out.push('dégâts ' + sign(Math.round(m.dmg * 100), ' %')); if (m.acc) out.push('précision ' + sign(m.acc));
  if (m.pen) out.push('pénétration ' + sign(Math.round(m.pen * 100), ' %')); if (m.crit) out.push('critique ' + sign(Math.round(m.crit * 100), ' %')); if (m.dr) out.push('parade ' + sign(Math.round(m.dr * 100), ' %'));
  return out.join(' · ');
}

function result(box, el, app, s, idx, key, code) {
  const d = h('div', 'inv-detail fg-out', box), p = forgePlan(s, idx, key, code), info = itemInfo(key), top = h('div', 'inv-dt', d);
  h('span', 'inv-ico big', top).innerHTML = iconSvg(info.icon, info.mat);
  const tt = h('div', '', top); h('b', '', tt, info.label); h('div', 'muted', tt, partsLabel(key, code) || 'pièces de série');
  const st = p.stats, tb = h('div', 'inv-stats', d);
  for (const [k, v] of [['Dégâts', st.dmg], ['Précision', sign(st.acc)], ['Pénétration', st.pen + ' %'], ['Critique', sign(st.crit, ' %')], ['Parade', st.dr + ' %'], ['Qualité', `${p.q[0]} à ${p.q[1]}`]]) { const r = h('div', '', tb); h('span', 'muted', r, k); h('b', '', r, String(v)); }
  const fx = effects(p.mods); if (fx) h('p', 'fg-fx', d, 'Tes pièces : ' + fx);
  const ul = h('div', 'fg-cost', d); // coût en puces : tout tient sans défiler, le bouton reste sous le pouce
  for (const g of p.rows) { const r = h('span', 'fg-c ' + (g.ok ? 'ok' : 'no'), ul); h('span', 'inv-ico', r).innerHTML = iconSvg(itemInfo(g.k).icon); h('b', '', r, `${Math.min(g.have, 99)}/${g.need}`); h('small', '', r, itemName(g.k)); }
  const btns = h('div', 'inv-btns', d), go = h('button', 'inv-go cr-go', btns, p.ok ? 'Forger' : p.why === 'level' ? `Forge ${p.lvl} requise` : WHY[p.why] || 'Impossible');
  go.disabled = !p.ok;
  go.onclick = () => {
    const r = forgeCustom(s, idx, key, code); view.ok = r.ok;
    view.msg = r.ok ? `${info.label} forgée, qualité ${r.item.q}. Ton poinçon et le jour ${s.day} y sont frappés : elle se rodera à l'usage.` : WHY[r.reason] || 'Impossible';
    renderForge(el, app);
  };
  const mat = view.mat, sp = smeltPlan(s, idx, mat); // bas-fourneau : proposé dès que le minerai est là
  if (mat !== 'wood' && sp.known && sp.ok) h('button', '', btns, `Fondre 1 lingot (${ALLOYS[mat].fr.toLowerCase()})`).onclick = () => { const r = smelt(s, idx, mat); view.ok = r.ok; view.msg = r.ok ? `Le bas-fourneau rend ${r.n > 1 ? 'deux lingots' : 'un lingot'} : ${itemName(r.out)}.` : r.reason === 'botched' ? 'La fonte rate : le métal est perdu. La main apprend quand même.' : 'Le fourneau reste froid.'; renderForge(el, app); };
  else if (mat !== 'wood' && p.why === 'materials') h('p', 'muted fg-hint', d, sp.known ? 'Bas-fourneau : ' + sp.rows.map((r) => `${r.need} ${itemName(r.k)}`).join(' + ') + ' donnent 1 lingot.' : `Fondre cet alliage demande Forge ${sp.lvl}.`);
}

// L'histoire d'une arme pour sa fiche du Sac : nom gagné, vécu, poinçon, pièces. [[classe, texte]] ; [] pour une pile anonyme.
export function weaponStory(s, idx, key) {
  const it = wielded(s, idx, key), L = weaponLore(it), out = []; if (!it) return out;
  if (L.name) out.push(['wl-name', `« ${L.name} »`]);
  out.push(['wl-life', `${L.stageFr}${L.kills ? ` · ${L.kills} mort${L.kills > 1 ? 's' : ''}` : ''}${L.stage < NAME_STAGE ? ' · un nom l\'attend au stade Éprouvée' : ''}`]);
  const mk = L.maker ? L.maker - 1 : -1, me = mk === idx;
  out.push(['wl-mark', L.maker ? `Poinçon : ${me ? 'le tien' : mk < s.npcCount ? nameOf(getNpc(s, mk), s.ext[mk]) : 'un forgeron oublié'}, jour ${L.day}` : 'Sans poinçon : arme de série']);
  const pl = partsLabel(key, L.parts); if (pl) out.push(['wl-parts', pl.charAt(0).toUpperCase() + pl.slice(1)]);
  return out;
}

export function renderForge(el, app) {
  ensureProgCss(); el.replaceChildren();
  const s = app.state, idx = s.playerIdx; if (idx < 0) return el;
  if (!s.ext[idx]) s.ext[idx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 };
  const ch = forgeChoices(s, idx, view.base), L = discLevel(s, idx, D.FORGE), redraw = () => renderForge(el, app), set = (k) => (i) => { view[k] = i; view.msg = ''; redraw(); };
  if (!ch.mats.some((m) => m.mat === view.mat)) view.mat = ch.mats[0].mat;
  const key = `${view.base}_${view.mat}`, code = partCode(view.p, view.g, view.c), wrap = h('div', 'cr-wrap fg-wrap', el), mid = h('div', 'cr-mid', wrap), fr = PART_FR[ch.kind];
  const head = h('div', 'fg-head', mid); h('b', '', head, `Forge · ${tierOf(L)}, niveau ${L}`); h('small', 'muted', head, 'Chaque pièce déplace les chiffres ; aucune n\'est la meilleure partout.');
  if (view.msg) h('p', 'inv-msg' + (view.ok ? '' : ' bad'), mid, view.msg);
  const bases = h('div', 'fg-row', mid); h('span', 'fg-t', bases, 'Forme'); const bl = h('div', 'fg-chips', bases);
  for (const b of FORGE_BASES) { const c = h('button', 'chip fg-base' + (b === view.base ? ' on' : ''), bl); h('span', 'inv-ico', c).innerHTML = iconSvg(b, view.mat); c.onclick = () => { view.base = b; view.msg = ''; redraw(); }; }
  row(mid, 'Alliage', ch.mats.map((m) => ({ fr: m.fr, lvl: m.lvl, ok: m.ok, sub: m.have ? '×' + m.have : '' })), ch.mats.findIndex((m) => m.mat === view.mat), (i) => { view.mat = ch.mats[i].mat; view.msg = ''; redraw(); });
  row(mid, fr[0], ch.profiles, view.p, set('p')); row(mid, fr[1], ch.guards, view.g, set('g')); row(mid, 'Enduit', ch.coats, view.c, set('c'));
  const cur = [ch.profiles[view.p], ch.guards[view.g], ch.coats[view.c]].filter((x, i) => [view.p, view.g, view.c][i]);
  h('p', 'muted fg-hint', mid, cur.length ? cur.map((x) => `${x.fr} : ${x.note.toLowerCase()}`).join(' · ') : 'Touchez une pièce pour voir ce qu\'elle change.');
  result(h('div', 'cr-right', wrap), el, app, s, idx, key, code);
  return el;
}
renderForge.view = view;
