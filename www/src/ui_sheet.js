// www/src/ui_sheet.js — Fiche du personnage façon RPG : portrait + vie + états | besoins en jauges | attributs | équipement porté (icônes peintes) |
// corps et blessures | talents (apprendre en un toucher quand un point est disponible) | traits vécus | bourse. Lecture seule, sauf les talents.
import { portraitOf } from './gfx_portrait.js';
import { CLASSES } from './data_world.js';
import { getNpc } from './state.js';
import { getPhysique } from './ecology.js';
import { getActiveSynergies } from './progression.js';
import { topLevel, tierOf } from './disciplines.js'; import { PERK_FR } from './ui_disc.js';
import { iconSvg } from './ui_icons.js';
import { itemInfo, itemRarity, gearStats } from './inventory.js'; import { wornBag } from './bags.js';
import { renderStatusRow, uiUrl } from './ui_status.js';
import { BODY, illOf, loadOf } from './body.js';
import { prosOf } from './combat_body.js'; import { renderWounds } from './ui_wounds.js';
import { presenceOf } from './presence.js'; import { presenceLines } from './impress_say.js'; import { mettleOf, mettleLine } from './mettle.js'; import { grimeAt, grimeWord } from './grime.js'; // ce que tu dégages

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const img = (parent, key, cls = '') => { const i = h('img', cls, parent); i.src = uiUrl(key); i.alt = ''; return i; };
export const CLASS_FR = { warrior: 'Guerrier', ranger: 'Rôdeur', mage: 'Mage', priest: 'Prêtre', smith: 'Forgeron', farmer: 'Paysan', hunter: 'Chasseur', rogue: 'Roublard' };
const DISC_FR = { blade: 'voie des lames', bow: 'voie de l\'arc', arcane: 'voie des arcanes', medicine: 'voie des soins', forge: 'voie de la forge', soil: 'voie de la terre', trap: 'voie des pièges', dagger: 'voie des coups bas' };
const SLOT_FR = { weapon: 'Main droite', off: 'Main gauche', head: 'Tête', armor: 'Corps', bag: 'Sac' }, SLOT_ICO = { weapon: 'fists', off: 'shield', head: 'helm', armor: 'gambeson', bag: 'satchel' };
const NEEDS = [['hunger', 'Faim', ['Rassasié', 'Faim', 'Affamé']], ['thirst', 'Soif', ['Désaltéré', 'Soif', 'Assoiffé']], ['cold', 'Froid', ['Au chaud', 'Transi', 'Gelé']], ['fatigue', 'Fatigue', ['Reposé', 'Las', 'Épuisé']]];
const SYN_FR = { executioner: 'Bourreau', field_surgeon: 'Chirurgien de campagne', tireless: 'Infatigable', homesteader: 'Colon', deep_delver: 'Fouisseur' };
const PROS_FR = ['', 'Jambe de bois', 'Crochet', 'Prothèse articulée'];
const LIMBS = [['Bras gauche', 'ui_anat_arm'], ['Bras droit', 'ui_anat_arm'], ['Jambe gauche', 'ui_anat_leg'], ['Jambe droite', 'ui_anat_leg']];
const pretty = (k) => String(k).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
export const classFr = (n) => CLASS_FR[CLASSES[n.primaryDisc % CLASSES.length].key];

function bar(parent, cls, ratio, text) { // jauge gravée : remplissage + reflet + texte centré
  const b = h('span', 'sh-bar ' + cls, parent); h('b', '', b).style.width = Math.max(0, Math.min(100, ratio * 100)).toFixed(1) + '%';
  if (text) h('em', '', b, text);
  return b;
}
const section = (parent, title, cls = '') => { const box = h('section', 'sh-box ' + cls, parent); h('h4', '', box, title); return box; };

function identity(col, s, idx, n, app, name) {
  const c1 = CLASSES[n.primaryDisc % CLASSES.length], c2 = CLASSES[n.secondaryDisc % CLASSES.length], box = h('section', 'sh-box sh-id', col), lvl = topLevel(s, idx); // niveau affiché : la meilleure des 7 disciplines
  const face = h('div', 'sh-face', box); face.style.backgroundImage = `url(${portraitOf(app, idx, true) || uiUrl('portrait_01')})`; h('i', 'sh-lvl', face, String(lvl));
  const e = s.ext[idx] || {}, t = h('div', 'sh-who', box); h('b', '', t, name || e.name || CLASS_FR[c1.key]); // nom et statut social choisis / gagnés (hero_start.js)
  h('small', '', t, (e.status ? pretty(e.status) + ' · ' : '') + (name || e.name ? CLASS_FR[c1.key] + ' · ' : '') + `${tierOf(lvl)} · niveau ${lvl} · ${DISC_FR[c1.disc]}` + (c2.key !== c1.key ? ` · initié ${CLASS_FR[c2.key].toLowerCase()}` : ''));
  bar(t, 'hp' + (n.hp < n.maxHp * 0.3 ? ' low' : ''), n.hp / Math.max(1, n.maxHp), `${n.hp} / ${n.maxHp} PV`);
  renderStatusRow(box, s, idx); // faction, réputation, statuts (icônes Bloc 5)
}

function needs(col, n) {
  const box = section(col, 'Besoins', 'sh-needs');
  for (const [k, label, words] of NEEDS) {
    const v = n[k] | 0, lvl = v > 190 ? 2 : v > 128 ? 1 : 0, row = h('div', 'sh-need l' + lvl, box);
    img(row, 'ui_need_' + k); h('span', '', row, label); bar(row, 'need', v / 255); h('em', '', row, words[lvl]);
  }
  const L = loadOf(n), row = h('div', 'sh-need l' + Math.min(2, L.lvl), box); // poids réel porté, cuivre compris (body.js)
  img(row, 'ui_status_overburdened'); h('span', '', row, 'Charge'); bar(row, 'need', Math.min(1, L.ratio / BODY.over)); h('em', '', row, `${(L.grams / 1000).toFixed(1)} / ${Math.round(L.max / 1000)} kg`);
  const ill = illOf(n); if (ill.sev) h('p', 'sh-warn', box, `${ill.name} : du repos au chaud, une tisane d'herbes ou une potion.`);
}

function attributes(col, s, idx, n) {
  const ph = getPhysique(n), g = gearStats(s, idx), box = section(col, 'Attributs', 'sh-attr'), grid = h('div', 'sh-tiles', box);
  for (const [ico, label, v] of [['fists', 'Force', ph.strength], ['helm_cap', 'Endurance', ph.endurance], ['pelt', 'Résist. froid', ph.coldResist], ['weight', 'Charge max', ph.carryKg + ' kg'],
    ['sword', 'Attaque', g.dmg], ['shield', 'Défense', g.dt], ['bow', 'Précision', (g.acc > 0 ? '+' : '') + g.acc], ['coin', 'Cuivre', n.copper | 0]]) {
    const t = h('div', 'sh-tile', grid); h('span', 'inv-ico', t).innerHTML = iconSvg(ico); h('b', '', t, String(v)); h('small', '', t, label);
  }
  for (const [label, v, cls] of [['Moral', n.moral, 'good'], ['Estime', n.esteem, 'good'], ['Effroi', n.dread, 'bad'], ['Ivresse', n.intox, 'bad']]) {
    if (cls === 'bad' && !(v | 0)) continue; // ni effroi ni ivresse : la jauge vide se tait
    const row = h('div', 'sh-meter', box); h('span', '', row, label); bar(row, cls, (v | 0) / 255); h('em', '', row, String(v | 0));
  }
  const P = presenceOf(s, idx), g0 = grimeAt(s, idx); // ce que les autres voient de toi (presence.js, mettle.js, grime.js)
  for (const t of [...presenceLines(P, true), mettleLine(mettleOf(s, idx), P && P.fem, true), g0 >= 0 ? `Tu es ${grimeWord(g0, P && P.fem)}${g0 >= 0.55 ? ' : on te regarde de travers. Lave-toi à la rivière.' : ''}` : '']) if (t) h('p', 'sh-look', box, t);
  if (n.bountyOrDebt > 0) h('p', 'sh-warn', box, `Prime sur votre tête : ${n.bountyOrDebt} cuivres`);
  else if (n.bountyOrDebt < 0) h('p', 'sh-warn', box, `Dette : ${-n.bountyOrDebt} cuivres`);
}

function gear(col, e, open, pick) {
  const box = section(col, 'Équipement porté', 'sh-gear'), g = e.gear || {};
  for (const slot of ['head', 'armor', 'weapon', 'off', 'bag']) {
    const key = slot === 'bag' ? wornBag(e) || null : g[slot] && g[slot] !== 'fists' ? g[slot] : null, info = key && itemInfo(key), r = info && itemRarity(info), b = h('button', 'sh-slot' + (info ? ' full' : ''), box);
    if (r) b.style.setProperty('--rar', r.color);
    h('span', 'inv-ico' + (info ? '' : ' ghost'), b).innerHTML = iconSvg(info ? info.icon : SLOT_ICO[slot], info && info.mat);
    const t = h('span', 'sh-st', b); h('small', '', t, SLOT_FR[slot]); h('b', '', t, info ? info.label : slot === 'weapon' ? 'Poings nus' : '—');
    if (open || pick) b.onclick = () => (pick ? pick(slot) : open('inv'));
  }
  if (open || pick) h('p', 'muted sh-tip', box, pick ? 'Touchez un emplacement pour l\'équiper.' : 'Touchez un emplacement pour ouvrir le Sac.');
}

function body(col, n, e, day) { // membre par membre : amputé, prothèse posée, os brisé, attelle (combat_body.js)
  const f = n.injuryFlags | 0, box = section(col, 'Corps', 'sh-body'), bone = (e && e.bone) | 0, sp = (e && e.splint) | 0; let tip = '';
  LIMBS.forEach(([label, ico], i) => {
    const lost = (f >> i) & 1, pr = prosOf(e, f, i), brk = !lost && (bone >> i) & 1, c = h('div', 'sh-limb' + (lost ? (pr ? ' pro' : ' lost') : brk ? ' lost' : ''), box);
    img(c, ico); h('span', '', c, label); h('em', '', c, lost ? (pr ? PROS_FR[pr] : 'Amputé') : brk ? ((sp >> i) & 1 ? 'Os brisé, attelle' : 'Os brisé') : 'Indemne');
    if (lost && !pr) tip = i < 2 ? 'Un crochet de forge rend la main : il se pose depuis le Sac.' : 'Une jambe de bois vous remet debout : elle se pose depuis le Sac.';
  });
  if (f & 32) h('p', 'sh-warn', box, 'Hémorragie : posez un bandage ou un garrot.');
  else if (bone & ~sp) h('p', 'sh-warn', box, 'Os brisé : un bandage sert d\'attelle et hâte la guérison.');
  else if (bone) h('p', 'sh-warn', box, `Os en train de se ressouder : encore ${Math.max(1, (e.boneD | 0) - day)} jour(s).`);
  else if (tip) h('p', 'sh-warn', box, tip);
}

function talents(col, el, app, idx, e, open) {
  const box = section(col, 'Talents', 'sh-perks'), pts = e.points | 0, own = e.perks || [];
  if (pts > 0) h('p', 'sh-pts', box, `${pts} point${pts > 1 ? 's' : ''} de talent à dépenser`);
  const list = h('div', 'sh-plist', box);
  for (const k of own) { const p = PERK_FR[k] || [pretty(k), '']; const c = h('div', 'sh-perk on', list); h('b', '', c, p[0]); h('small', '', c, p[1]); }
  for (const syn of getActiveSynergies(own)) { const c = h('div', 'sh-perk syn', list); h('b', '', c, '✦ ' + (SYN_FR[syn.key] || pretty(syn.key))); h('small', '', c, 'Synergie active'); }
  if (pts > 0 && open) { const go = h('button', 'sh-perk buy', list); h('b', '', go, 'Apprendre un talent'); h('small', '', go, 'Page Compétences'); go.onclick = () => open('disc'); }
  const tr = e.traits || [];
  if (tr.length) { h('h4', '', box, 'Traits vécus'); const row = h('div', 'sh-traits', box); for (const t of tr) h('span', 'chip', row, pretty(t)); }
  if (!own.length && !pts && !tr.length) box.remove(); // rien encore : pas de cadre vide
}

export function renderSheet(el, app, open, idx = app.state.playerIdx, o = {}) { // open(nom de fenêtre) : navigation fournie par ui_menus (pas d'import croisé) ; o : { name, pick(emplacement) } pour un compagnon
  el.replaceChildren();
  const s = app.state; if (idx < 0) return el;
  const n = getNpc(s, idx), e = s.ext[idx] || { perks: [], traits: [], inv: {}, gear: {} }, wrap = h('div', 'sh-wrap', el);
  const a = h('div', 'sh-col', wrap), b = h('div', 'sh-col', wrap), c = h('div', 'sh-col', wrap);
  identity(a, s, idx, n, app, o.name); needs(a, n);
  attributes(b, s, idx, n); body(b, n, e, s.day | 0); renderWounds(b, app, idx, () => renderSheet(el, app, open, idx, o)); // sang, plaies, accrocs (ui_wounds.js)
  gear(c, e, open, o.pick); talents(c, el, app, idx, e, open);
  return el;
}
