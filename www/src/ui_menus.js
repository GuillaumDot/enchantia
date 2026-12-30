// www/src/ui_menus.js — 4 fenêtres symétriques avec pause GPU : Personnage & Livre Ancien | Quêtes, Carte au Fusain & Registre du Fief |
// Compagnons & Famille/Foyer (fiche miroir) | Réglages, Sauvegarde .enc & Diagnostic (ui_system.js).
import { renderWays } from './ui_ways.js'; import { I18N, MILESTONES } from './data_world.js';
import { renderSheet, classFr } from './ui_sheet.js';
import { renderInventory } from './ui_inventory.js';
import { renderQuestJournal } from './ui_quests.js'; import { renderDisciplines } from './ui_disc.js'; import { renderForge } from './ui_forge.js'; import { renderAlchemy, renderCircle } from './ui_alchemy.js';
import { renderSystem, renderSaveTab, renderDiag, renderMates } from './ui_system.js';
import { renderCredits } from './ui_credits.js';
import { lineage } from './dynasty.js';
import { renderRepute } from './ui_society.js'; import { renderAlmanac } from './world_fx.js'; import { renderRealm } from './ui_realm.js';
import { renderZones } from './ui_zones.js'; import { renderGuests } from './ui_guests.js';
import { renderCraftMatrix, renderCharcoalMap, renderDomainRegistry, renderFamilyPanel, renderFieldGuide } from './ui_views.js';
import { attachSeal, petalInfo } from './ui_seal.js'; import { bindBook, leaf, engrave } from './ui_book.js'; import { turnPage } from './ui_flick.js'; import { renderBonds } from './ui_bonds.js'; import { renderLegends } from './ui_legends.js';

const T = I18N.fr;
// Quatre fenêtres symétriques (vision, section 8) : vous, le monde, les vôtres, le système. Les anciens noms restent des raccourcis.
// Un onglet porte un rendu, ou plusieurs pages [[nom, rendu]…] présentées par une rangée de pastilles : la barre d'onglets tient sur un téléphone.
const TABS = {
  character: [['Fiche', [['Fiche', (b, app) => renderSheet(b, app, (k, t) => openWindow(app, k, t))], ['Disciplines', (b, app) => renderDisciplines(b, app)], ['Renommée', (b, app) => renderRepute(b, app)]]], ['Sac', (b, app) => renderInventory(b, app)],
    ['Atelier', [['Recettes', (b, app) => renderCraftMatrix(b, app.state, app.state.playerIdx, app)], ['Forge', (b, app) => renderForge(b, app)], ['Alchimie', (b, app) => renderAlchemy(b, app)], ['Cercle', (b, app) => renderCircle(b, app, () => openWindow(app, null))], ['Chemins', (b, app) => renderWays(b, app, () => openWindow(app, null))]]],
    ['Livre Ancien', [['Chronique', (b, app) => renderRoadBook(b, app.state)], ['Almanach', (b, app) => renderAlmanac(b, app.state)], ['Légendes', (b, app) => renderLegends(b, app.state)], ['Pays', (b, app) => renderZones(b, app, (n, tab) => openWindow(app, n, tab))]]], ['Herbier & Bestiaire', (b, app) => renderFieldGuide(b, app.state)]],
  map: [['Carte au Fusain', (b, app) => renderCharcoalMap(b, app.state, app, (n, q) => { renderZones.show = q; openWindow(app, n); })], ['Quêtes', (b, app) => renderQuestJournal(b, app.state)], ['Royaume', (b, app) => renderRealm(b, app.state)], ['Registre du Fief', (b, app) => renderDomainRegistry(b, app.state)]],
  kin: [['Compagnons', (b, app) => renderMates(b, app)], ['Famille & Foyer', (b, app) => renderFamilyPanel(b, app.state, app.state.playerIdx)],
    ['Liens', [['Ennemis jurés', (b, app) => renderBonds(b, app, -1)], ['Alliés jurés', (b, app) => renderBonds(b, app, 1)], ['Visages connus', (b, app) => renderBonds(b, app, 0)]]], ['Invités', (b, app) => renderGuests(b, app)]], // Némésis dans les deux sens (ui_bonds.js) ; l'île ouverte aux amis (ui_guests.js)
  sys: [['Réglages', (b, app) => renderSystem(b, app)], ['Sauvegarde', (b, app) => renderSaveTab(b, app)], ['Diagnostic', (b, app) => renderDiag(b, app)], ['Crédits', (b) => renderCredits(b)]] // licences des sons, de la police (ui_credits.js)
};
const GUEST = { character: [['Fiche', TABS.character[0][1].slice(0, 2)], TABS.character[1], ['Recettes', TABS.character[2][1][0][1]]], map: TABS.map.slice(0, 1), kin: TABS.kin.slice(-1), sys: TABS.sys.slice(0, 1) }; // chez un ami : ce que l'hôte sait refaire pour son invité
const tabsOf = (app, name) => (app.state && app.state.net ? GUEST : TABS)[name];
const NAMES = { character: 'Personnage', map: 'Monde', kin: 'Compagnons', sys: 'Système' };
const ALIAS = { sheet: ['character', 0, 0], inv: ['character', 1], craft: ['character', 2], book: ['character', 3], zones: ['character', 3, 3], quests: ['map', 1], family: ['kin', 1], bonds: ['kin', 2], guests: ['kin', 3], settings: ['sys', 0],
  disc: ['character', 0, 1], repute: ['character', 0, 2], forge: ['character', 2, 1], alchemy: ['character', 2, 2], circle: ['character', 2, 3], almanac: ['character', 3, 1], legends: ['character', 3, 2], realm: ['map', 2] }; // [fenêtre, onglet, page]
let win = null; const LAST = {}; // dernière page lue de chaque fenêtre : les signets rouvrent là où on l'avait laissée
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

function shell(app) {
  if (win) { win.app = app; return win; }
  const root = h('div', 'win hidden', document.body);
  const bar = h('div', 'win-bar', root);
  const nav = h('div', 'win-nav', bar);
  const tabs = h('div', 'win-tabs', root);
  const body = h('div', 'win-body', root);
  const close = h('button', 'win-close', bar); close.setAttribute('aria-label', 'Fermer');
  win = { root, nav, tabs, body, close, current: null, app, at: null };
  const go = (k) => (k === 'photo' ? (openWindow(win.app, null), win.app.hud && win.app.hud.seal && win.app.hud.seal.pick('photo')) : openWindow(win.app, k));
  win.seal = attachSeal(close, { onPick: go, onTap: () => !openWindow(win.app, null), info: (k) => petalInfo(win.app.state, k) }); // le même Sceau : toucher = refermer le livre, glisser = aller ailleurs
  bindBook(win, (d) => { const a = win.at, nx = a && turnPage(tabsOf(win.app, a[0]).map((x) => (typeof x[1] === 'function' ? 1 : x[1].length)), a[1], a[2], d); return !!nx && !!openWindow(win.app, a[0], nx[0], nx[1]); }, () => openWindow(win.app, null));
  return win;
}

export function openWindow(app, name, tab, page) {
  const w = shell(app);
  if (!name) { // fermeture
    if (!w.root.classList.contains('hidden')) leaf.seal(w); // le livre se rescelle dans le cachet (240 ms), le monde reprend ses couleurs
    w.body.replaceChildren(); w.current = null; w.at = null; engrave(false); w.seal.close();
    if (app.pauseGpuForMenu) app.pauseGpuForMenu(false);
    return null;
  }
  if (ALIAS[name]) { const a = ALIAS[name]; tab = tab ?? a[1]; page = page ?? (a[2] | 0); name = a[0]; }
  if (app.creating && name !== 'sys') return null; // reprise ouverte : Réglages seuls, le héros dort
  if (name !== 'sys') app.acted = 1; // première interaction : l'indice (hints.js)
  if (tab == null) { const l = LAST[name] || [0, 0]; tab = l[0]; page = page ?? l[1]; } // fenêtre seule : la page où on l'avait laissée
  page = page | 0;
  const tabs = tabsOf(app, name);
  if (!tabs) return null;
  if (app.pauseGpuForMenu) app.pauseGpuForMenu(true);
  tab = Math.min(tab | 0, tabs.length - 1); const prev = w.at, dir = prev && prev[0] === name ? Math.sign(tab - prev[1] || page - prev[2]) : 0, K = Object.keys(TABS), sig = prev && prev[0] !== name ? Math.sign(K.indexOf(name) - K.indexOf(prev[0])) : 0;
  leaf.unseal(w);
  w.current = name; w.at = [name, tab, page]; LAST[name] = [tab, page]; engrave(true);
  w.nav.replaceChildren();
  for (const k of app.creating ? ['sys'] : Object.keys(TABS)) {
    const b = h('button', k === name ? 'on' : '', w.nav, NAMES[k]); b.dataset.k = k;
    b.onclick = () => openWindow(app, k);
  }
  w.tabs.replaceChildren();
  const paged = typeof tabs[tab][1] !== 'function'; w.root.classList.toggle('paged', paged); // pages sur la ligne des onglets : noms courts (« Livre », « Herbier »), le nom entier en titre
  tabs.forEach(([label], i) => { const b = h('button', i === tab ? 'on' : '', w.tabs, i === tab && !paged ? label : label.split(' ')[0]); b.title = label; b.setAttribute('aria-label', label); b.onclick = () => openWindow(app, name, i); });
  w.body.replaceChildren(); w.body.className = 'win-body'; // un onglet (carte) peut avoir changé la mise en page
  const cur = tabs[tab][1];
  if (typeof cur === 'function') cur(w.body, app);
  else { // plusieurs pages sous le même onglet
    const bar = h('div', 'win-pages', w.body), box = h('div', 'win-page', w.body), k = Math.min(page, cur.length - 1); bar.classList.toggle('many', cur.length > 4);
    cur.forEach(([label], i) => { const b = h('button', i === k ? 'on' : '', bar, label); b.onclick = () => openWindow(app, name, tab, i); });
    cur[k][1](box, app); w.at[2] = LAST[name][1] = k;
  }
  w.root.classList.remove('hidden'); const lit = w.body.querySelector('.win-pages .on'); if (lit && lit.scrollIntoView) lit.scrollIntoView({ inline: 'center', block: 'nearest' }); // la page ouverte se voit dans la rangée, même la dernière
  if (dir) leaf(w, dir); else if (sig) leaf(w, sig, false, true); // onglet ou page voisine : la feuille tourne ; autre signet : la page glisse
  return w;
}

openWindow.heroName = (n, s) => { const e = s && s.ext[s.playerIdx]; return (e && e.name) || classFr(n); }; // nom choisi à la création, sinon la classe (héritier, anciennes sauvegardes)

export function renderCharacterSheet(el, s, idx) { return renderSheet(el, { state: s }, null, idx); } // fiche complète : ui_sheet.js

export function renderRoadBook(el, s) {
  el.replaceChildren();
  const notes = h('div', 'book-notes', el);
  h('h4', '', notes, 'Notes de survie');
  for (const k of ['note1', 'note2', 'note3']) h('p', 'note', notes, '« ' + T[k] + ' »'); // la page 1 : trois notes de survie, rien d'autre ; le reste se découvre
  const line = lineage(s); // ceux qui ont porté le flambeau avant (dynasty.js)
  if (line.length) { const lg = h('div', 'book-ms', el); h('h4', '', lg, 'Lignée'); for (const t of line) h('div', 'ms done', lg, '✝ ' + t); }
  const ms = h('div', 'book-ms', el);
  h('h4', '', ms, 'Grands Accomplissements');
  MILESTONES.forEach((m, i) => h('div', (s.milestones >> i) & 1 ? 'ms done' : 'ms', ms, ((s.milestones >> i) & 1 ? '✦ ' : '· ') + (MILESTONES.fr[m] || m.replace(/_/g, ' '))));
  const log = h('div', 'book-log', el);
  h('h4', '', log, 'Chronique');
  for (const e of (s.eventLog || []).slice(-6).reverse()) h('p', '', log, `J${e.day} — ${(e.crisis || e.t).replace(/_/g, ' ')} ${e.loc ? '(' + e.loc + ')' : ''}`);
  return el;
}

export function renderSettings(el, app) { return renderSystem(el, app); } // Réglages : ui_system.js
