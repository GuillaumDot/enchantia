// www/src/ui_menus.js — 4 Fenêtres (Personnage, Livre Ancien, Atelier, Carte) avec pause GPU, Réglages.
import { I18N, MILESTONES, CLASSES, QUALITY_TIERS } from './data_world.js';
import { getNpc } from './state.js';
import { renderInventory } from './ui_inventory.js';
import { renderStatusRow } from './ui_status.js';
import { renderQuestJournal } from './ui_quests.js';
import { renderCraftMatrix, renderCharcoalMap, renderDomainRegistry, renderFamilyPanel, renderFieldGuide } from './ui_views.js';

const T = I18N.fr;
const TABS = {
  character: [['Fiche', (b, app) => renderCharacterSheet(b, app.state, app.state.playerIdx)], ['Réglages', (b, app) => renderSettings(b, app)]],
  inv: [['Sac', (b, app) => renderInventory(b, app)]],
  book: [['Quêtes', (b, app) => renderQuestJournal(b, app.state)], ['Chronique', (b, app) => renderRoadBook(b, app.state)], ['Herbier & Bestiaire', (b, app) => renderFieldGuide(b, app.state)]],
  craft: [['Recettes', (b, app) => renderCraftMatrix(b, app.state, app.state.playerIdx, app)]],
  map: [['Carte', (b, app) => renderCharcoalMap(b, app.state, app)], ['Fief', (b, app) => renderDomainRegistry(b, app.state)], ['Famille', (b, app) => renderFamilyPanel(b, app.state, app.state.playerIdx)]]
};
let win = null;
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

function shell() {
  if (win) return win;
  const root = h('div', 'win hidden', document.body);
  const bar = h('div', 'win-bar', root);
  const nav = h('div', 'win-nav', bar);
  const tabs = h('div', 'win-tabs', root);
  const body = h('div', 'win-body', root);
  const close = h('button', 'win-close', bar, '✕'); close.setAttribute('aria-label', 'Fermer');
  win = { root, nav, tabs, body, close, current: null };
  return win;
}

export function openWindow(app, name, tab = 0) {
  const w = shell();
  if (!name) { // fermeture
    w.root.classList.add('hidden'); w.body.replaceChildren(); w.current = null;
    if (app.pauseGpuForMenu) app.pauseGpuForMenu(false);
    return null;
  }
  const tabs = TABS[name];
  if (!tabs) return null;
  if (app.pauseGpuForMenu) app.pauseGpuForMenu(true);
  w.current = name;
  w.nav.replaceChildren();
  for (const k of Object.keys(TABS)) {
    const b = h('button', k === name ? 'on' : '', w.nav, T['win_' + k]); b.dataset.k = k;
    b.onclick = () => openWindow(app, k);
  }
  w.tabs.replaceChildren();
  tabs.forEach(([label], i) => { const b = h('button', i === tab ? 'on' : '', w.tabs, label); b.onclick = () => openWindow(app, name, i); });
  w.close.onclick = () => openWindow(app, null);
  w.body.replaceChildren(); w.body.className = 'win-body'; // un onglet (carte) peut avoir changé la mise en page
  tabs[Math.min(tab, tabs.length - 1)][1](w.body, app);
  w.root.classList.remove('hidden');
  return w;
}

export function renderCharacterSheet(el, s, idx) {
  el.replaceChildren();
  if (idx < 0) return el;
  const n = getNpc(s, idx), e = s.ext[idx] || { perks: [], traits: [], inv: {}, gear: {} };
  const rows = [
    ['Classe', CLASSES[n.primaryDisc % CLASSES.length].key + ' / ' + CLASSES[n.secondaryDisc % CLASSES.length].key], ['Niveau', n.level],
    ['PV', `${n.hp} / ${n.maxHp}`], ['Faim · Soif · Froid · Fatigue', `${n.hunger} · ${n.thirst} · ${n.cold} · ${n.fatigue}`],
    ['Ivresse', n.intox], ['Moral · Estime · Effroi', `${n.moral} · ${n.esteem} · ${n.dread}`], ['Cuivre', n.copper],
    ['Charge', (n.carryGrams / 1000).toFixed(1) + ' kg'], ['Blessures', injuries(n.injuryFlags)], ['Arme', e.gear.weapon || '—'], ['Armure', e.gear.armor || '—'],
    ['Perks', e.perks.join(', ') || '—'], ['Traits vécus', e.traits.join(', ') || '—'], ['Dette / Prime', n.bountyOrDebt]
  ];
  renderStatusRow(el, s, idx); // faction, réputation, statuts (icônes Bloc 5)
  const tb = h('table', 'sheet', el);
  for (const [k, v] of rows) { const tr = h('tr', '', tb); h('th', '', tr, k); h('td', '', tr, String(v)); }
  const inv = h('div', 'inv', el);
  h('h4', '', inv, 'Sac');
  for (const k in e.inv) if (e.inv[k] > 0) h('span', 'chip', inv, `${k} ×${e.inv[k]}`);
  return el;
}

function injuries(f) {
  const out = [];
  ['bras G', 'bras D', 'jambe G', 'jambe D'].forEach((l, i) => { if ((f >> i) & 1) out.push(l + ((f >> 6) & 3 ? ' (prothèse)' : '')); });
  if (f & 32) out.push('hémorragie');
  return out.join(', ') || 'aucune';
}

export function renderRoadBook(el, s) {
  el.replaceChildren();
  const notes = h('div', 'book-notes', el);
  h('h4', '', notes, 'Notes de survie');
  for (const k of ['note1', 'note2', 'note3']) h('p', 'note', notes, '« ' + T[k] + ' »');
  const ms = h('div', 'book-ms', el);
  h('h4', '', ms, 'Grands Accomplissements');
  MILESTONES.forEach((m, i) => h('div', (s.milestones >> i) & 1 ? 'ms done' : 'ms', ms, ((s.milestones >> i) & 1 ? '✦ ' : '· ') + m.replace(/_/g, ' ')));
  const log = h('div', 'book-log', el);
  h('h4', '', log, 'Chronique');
  for (const e of (s.eventLog || []).slice(-6).reverse()) h('p', '', log, `J${e.day} — ${(e.crisis || e.t).replace(/_/g, ' ')} ${e.loc ? '(' + e.loc + ')' : ''}`);
  return el;
}

export function renderSettings(el, app) {
  el.replaceChildren();
  const s = app.state;
  const row = (label) => { const r = h('div', 'set-row', el); h('label', '', r, label); return r; };
  const gore = h('select', '', row('Niveau de gore'));
  ['Aucun', 'Modéré', 'Cru'].forEach((t, i) => { const o = h('option', '', gore, t); o.value = i; if (i === s.settings.gore) o.selected = true; });
  gore.onchange = () => { s.settings.gore = +gore.value; };
  const q = h('select', '', row('Qualité graphique'));
  QUALITY_TIERS.forEach((t) => { const o = h('option', '', q, ['Économie', 'Équilibré', 'Haute'][t.id]); o.value = t.id; if (t.id === s.settings.tier) o.selected = true; });
  q.onchange = () => { s.settings.tier = +q.value; if (app.setQuality) app.setQuality(+q.value); };
  const shake = h('input', '', row('Micro-secousses'));
  shake.type = 'checkbox'; shake.checked = s.settings.shake !== false; shake.onchange = () => { s.settings.shake = shake.checked; };
  const off = h('input', '', row('Décalage du réticule (pt)'));
  off.type = 'range'; off.min = 0; off.max = 72; off.value = s.settings.touchOffset ?? 36;
  off.onchange = () => { s.settings.touchOffset = +off.value; if (app.setTouchOffset) app.setTouchOffset(+off.value); };
  const acts = h('div', 'set-actions', el);
  h('button', '', acts, 'Exporter .enc').onclick = () => app.exportSave && app.exportSave();
  const file = h('input', '', acts); file.type = 'file'; file.accept = '.enc'; file.style.display = 'none';
  file.onchange = () => file.files[0] && app.importSave && app.importSave(file.files[0]);
  h('button', '', acts, 'Importer .enc').onclick = () => file.click();
  h('button', 'danger', acts, 'Recommencer').onclick = () => { if (confirmTwice(acts, 'reset')) app.reset && app.reset(); };
  h('button', 'danger', acts, 'Supprimer le compte en ligne').onclick = () => { if (confirmTwice(acts, 'del')) app.deleteAccount && app.deleteAccount(); };
  return el;
}

function confirmTwice(node, key) { // double tap sans boîte de dialogue bloquante
  if (node.dataset.armed === key) { node.dataset.armed = ''; return true; }
  node.dataset.armed = key;
  setTimeout(() => { if (node.dataset.armed === key) node.dataset.armed = ''; }, 3000);
  return false;
}
