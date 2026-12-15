// www/src/ui_menus.js — 4 fenêtres symétriques avec pause GPU : Personnage & Livre Ancien | Quêtes, Carte au Fusain & Registre du Fief |
// Compagnons & Famille/Foyer (fiche miroir) | Réglages, Sauvegarde .enc & Diagnostic (ui_system.js).
import { I18N, MILESTONES } from './data_world.js';
import { renderSheet, classFr } from './ui_sheet.js';
import { renderInventory } from './ui_inventory.js';
import { renderQuestJournal } from './ui_quests.js'; import { renderDisciplines } from './ui_disc.js'; import { renderForge } from './ui_forge.js'; import { renderAlchemy, renderCircle } from './ui_alchemy.js';
import { renderSystem, renderSaveTab, renderDiag, renderMates } from './ui_system.js';
import { startNotes } from './hero_start.js';
import { lineage } from './dynasty.js';
import { renderRepute } from './ui_society.js'; import { renderAlmanac } from './world_fx.js'; import { renderRealm } from './ui_realm.js';
import { renderCraftMatrix, renderCharcoalMap, renderDomainRegistry, renderFamilyPanel, renderFieldGuide } from './ui_views.js';

const T = I18N.fr;
// Quatre fenêtres symétriques (vision, section 8) : vous, le monde, les vôtres, le système. Les anciens noms restent des raccourcis.
// Un onglet porte un rendu, ou plusieurs pages [[nom, rendu]…] présentées par une rangée de pastilles : la barre d'onglets tient sur un téléphone.
const TABS = {
  character: [['Fiche', [['Fiche', (b, app) => renderSheet(b, app, (k, t) => openWindow(app, k, t))], ['Disciplines', (b, app) => renderDisciplines(b, app)], ['Renommée', (b, app) => renderRepute(b, app)]]], ['Sac', (b, app) => renderInventory(b, app)],
    ['Atelier', [['Recettes', (b, app) => renderCraftMatrix(b, app.state, app.state.playerIdx, app)], ['Forge', (b, app) => renderForge(b, app)], ['Alchimie', (b, app) => renderAlchemy(b, app)], ['Cercle', (b, app) => renderCircle(b, app, () => openWindow(app, null))]]],
    ['Livre Ancien', [['Chronique', (b, app) => renderRoadBook(b, app.state)], ['Almanach', (b, app) => renderAlmanac(b, app.state)]]], ['Herbier & Bestiaire', (b, app) => renderFieldGuide(b, app.state)]],
  map: [['Carte au Fusain', (b, app) => renderCharcoalMap(b, app.state, app)], ['Quêtes', (b, app) => renderQuestJournal(b, app.state)], ['Royaume', (b, app) => renderRealm(b, app.state)], ['Registre du Fief', (b, app) => renderDomainRegistry(b, app.state)]],
  kin: [['Compagnons', (b, app) => renderMates(b, app)], ['Famille & Foyer', (b, app) => renderFamilyPanel(b, app.state, app.state.playerIdx)]],
  sys: [['Réglages', (b, app) => renderSystem(b, app)], ['Sauvegarde', (b, app) => renderSaveTab(b, app)], ['Diagnostic', (b, app) => renderDiag(b, app)]]
};
const NAMES = { character: 'Personnage', map: 'Monde', kin: 'Compagnons', sys: 'Système' };
const ALIAS = { inv: ['character', 1], craft: ['character', 2], book: ['character', 3], quests: ['map', 1], family: ['kin', 1], settings: ['sys', 0],
  disc: ['character', 0, 1], repute: ['character', 0, 2], forge: ['character', 2, 1], alchemy: ['character', 2, 2], circle: ['character', 2, 3], almanac: ['character', 3, 1], realm: ['map', 2] }; // [fenêtre, onglet, page]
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

export function openWindow(app, name, tab = 0, page = 0) {
  const w = shell();
  if (!name) { // fermeture
    w.root.classList.add('hidden'); w.body.replaceChildren(); w.current = null;
    if (app.pauseGpuForMenu) app.pauseGpuForMenu(false);
    return null;
  }
  if (ALIAS[name]) { const a = ALIAS[name]; tab = tab || a[1]; page = page || a[2] | 0; name = a[0]; }
  const tabs = TABS[name];
  if (!tabs) return null;
  if (app.pauseGpuForMenu) app.pauseGpuForMenu(true);
  w.current = name;
  w.nav.replaceChildren();
  for (const k of Object.keys(TABS)) {
    const b = h('button', k === name ? 'on' : '', w.nav, NAMES[k]); b.dataset.k = k;
    b.onclick = () => openWindow(app, k);
  }
  w.tabs.replaceChildren();
  tabs.forEach(([label], i) => { const b = h('button', i === tab ? 'on' : '', w.tabs, label); b.onclick = () => openWindow(app, name, i); });
  w.close.onclick = () => openWindow(app, null);
  w.body.replaceChildren(); w.body.className = 'win-body'; // un onglet (carte) peut avoir changé la mise en page
  const cur = tabs[Math.min(tab, tabs.length - 1)][1];
  if (typeof cur === 'function') cur(w.body, app);
  else { // plusieurs pages sous le même onglet
    const bar = h('div', 'win-pages', w.body), box = h('div', 'win-page', w.body), k = Math.min(page, cur.length - 1);
    cur.forEach(([label], i) => { const b = h('button', i === k ? 'on' : '', bar, label); b.onclick = () => openWindow(app, name, tab, i); });
    cur[k][1](box, app);
  }
  w.root.classList.remove('hidden');
  return w;
}

openWindow.heroName = (n, s) => { const e = s && s.ext[s.playerIdx]; return (e && e.name) || classFr(n); }; // nom choisi à la création, sinon la classe (héritier, anciennes sauvegardes)

export function renderCharacterSheet(el, s, idx) { return renderSheet(el, { state: s }, null, idx); } // fiche complète : ui_sheet.js

export function renderRoadBook(el, s) {
  el.replaceChildren();
  const notes = h('div', 'book-notes', el);
  h('h4', '', notes, 'Notes de survie');
  for (const l of (s.dv && s.playerIdx >= 0 ? startNotes(s) : ['note1', 'note2', 'note3'].map((k) => T[k]))) h('p', 'note', notes, '« ' + l + ' »'); // repères concrets, calculés là où vous êtes (hero_start.js)
  for (const t of ['Couché, on peut dormir n\'importe où. Près d\'un feu, c\'est mieux.', 'Qui porte trop n\'avance plus.', 'Une escouade affamée ne suit pas longtemps.']) h('p', 'note', notes, '« ' + t + ' »');
  const line = lineage(s); // ceux qui ont porté le flambeau avant (dynasty.js)
  if (line.length) { const lg = h('div', 'book-ms', el); h('h4', '', lg, 'Lignée'); for (const t of line) h('div', 'ms done', lg, '✝ ' + t); }
  const ms = h('div', 'book-ms', el);
  h('h4', '', ms, 'Grands Accomplissements');
  MILESTONES.forEach((m, i) => h('div', (s.milestones >> i) & 1 ? 'ms done' : 'ms', ms, ((s.milestones >> i) & 1 ? '✦ ' : '· ') + m.replace(/_/g, ' ')));
  const log = h('div', 'book-log', el);
  h('h4', '', log, 'Chronique');
  for (const e of (s.eventLog || []).slice(-6).reverse()) h('p', '', log, `J${e.day} — ${(e.crisis || e.t).replace(/_/g, ' ')} ${e.loc ? '(' + e.loc + ')' : ''}`);
  return el;
}

export function renderSettings(el, app) { return renderSystem(el, app); } // Réglages : ui_system.js
