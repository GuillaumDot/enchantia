// www/src/ui_status.js — Icônes d'état du Bloc 5 : statuts du personnage (amputation, prothèse, maladie, ivresse, surcharge, recherché),
// faction, réputation, journal de quêtes, repères de carte. Fonctions pures (listes d'icônes) + petits rendus DOM pour la fiche et le Livre.
import { getNpc } from './state.js';
import { BODY, illOf, loadOf } from './body.js';
import { npcChoose, nameOf } from './interact_npc.js';
import { labelOf } from './craft_book.js';
import { DECAY, wetnessOf } from './elem_decay.js'; import { noticedBy } from './npc_sense.js';

const N = {};
export const uiUrl = (k) => `./ui/${k}.webp`;
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const FACTION = [['ui_faction_party', 'Compagnie'], ['ui_faction_civil', 'Habitant'], ['ui_faction_hostile', 'Hostile'], ['ui_faction_beast', 'Bête'], ['ui_faction_militia', 'Milice']];
const REP = [[20, 'ui_rep_hated', 'Haï'], [45, 'ui_rep_disliked', 'Mal vu'], [110, 'ui_rep_neutral', 'Neutre'], [180, 'ui_rep_liked', 'Apprécié'], [256, 'ui_rep_honored', 'Honoré']];
const PROST = ['', 'ui_prost_pegleg', 'ui_prost_hook', 'ui_prost_art_z5'];
export const PIN_ICONS = ['ui_pin_pin', 'ui_pin_danger', 'ui_pin_loot', 'ui_pin_cave', 'ui_pin_camp']; // même ordre que PIN_KINDS (map_data.js)
export const DRUNK = BODY.drunk, HEAVY = BODY.over; // seuils de la loi du corps (body.js) : ivresse (octet intox), charge portée / charge max

export function factionIcon(n, role) { // [icône, nom] ; garde = milice (proposée par le guide, pas encore une faction du cœur)
  const f = n.bitFlags & 256 ? 3 : role === 'guard' ? 4 : Math.min(3, n.faction | 0);
  return FACTION[f] || FACTION[1];
}
export function repIcon(esteem) { for (const [lim, ico, name] of REP) if ((esteem | 0) < lim) return [ico, name]; return REP[4].slice(1); }

export function statusIcons(n, e, wet = 0) { // [[icône, libellé]] dans l'ordre de gravité
  const f = n.injuryFlags | 0, out = [], pr = (f >> 6) & 3;
  if (f & 32) out.push(['ui_status_bleed', 'Hémorragie']);
  if (f & 3) out.push(['ui_status_amputee_arm', 'Bras amputé']);
  if ((f >> 2) & 3) out.push(['ui_status_amputee_leg', 'Jambe amputée']);
  if (e && e.bone) out.push([e.bone & 3 ? 'ui_status_amputee_arm' : 'ui_status_amputee_leg', e.bone & ~(e.splint | 0) ? 'Os brisé' : 'Os brisé (attelle)']);
  if (pr) out.push([PROST[pr], 'Prothèse']);
  const ill = illOf(n), L = loadOf(n).lvl;
  if (ill.sev) out.push(['ui_status_disease', ill.name + (ill.sev >= BODY.grave ? ' (grave)' : ill.sev >= 4 ? ' (forte)' : '')]);
  if (wet > DECAY.soaked) out.push(['ui_need_cold', 'Trempé']);
  if (n.intox > DRUNK) out.push(['ui_status_drunk', n.intox >= BODY.wasted - 30 ? 'Ivre mort' : 'Ivre']);
  if (L) out.push(['ui_status_overburdened', ['Chargé', 'Surchargé', 'Écrasé par sa charge'][L - 1]]);
  if (n.bountyOrDebt > 0) out.push(['ui_status_wanted', 'Recherché']);
  if (e && e.poison > 0) out.push(['ui_status_poisoned', 'Empoisonné']); // réserve : aucun poison sur les PNJ aujourd'hui
  return out;
}

const chip = (parent, ico, label, cls = '') => { const c = h('span', 'st-chip ' + cls, parent); const i = h('img', '', c); i.src = uiUrl(ico); i.alt = ''; h('span', '', c, label); return c; };

export function renderStatusRow(el, s, idx) { // fiche personnage : faction, réputation, statuts
  const n = getNpc(s, idx, N), row = h('div', 'st-row', el), [fi, fn] = factionIcon(n, npcChoose.roleOf(s, idx)), [ri, rn] = repIcon(n.esteem);
  chip(row, fi, fn); chip(row, ri, rn);
  const st = statusIcons(n, s.ext[idx], wetnessOf(s, idx));
  if (!st.length) h('span', 'st-ok', row, 'Aucune affection');
  for (const [ico, label] of st) chip(row, ico, label, 'bad');
  if (idx !== s.playerIdx) { const k = noticedBy(s, idx), [si, sn] = statusIcons.senseBadge(k === 1 ? 'ear' : 'eye', k > 0); chip(row, si, sn, k ? 'bad' : ''); } // ses sens : vous a vu, entendu, ou rien (npc_sense)
  return row;
}
// Badges v22.2 (icônes ui_food_*, ui_sense_*) : seuils de fraîcheur du moteur (elem_decay.DECAY), sens d'après npc_sense.noticedBy.
statusIcons.foodBadge = (fresh01) => (fresh01 > DECAY.freshMin ? ['ui_food_fresh', 'Frais'] : fresh01 > DECAY.staleMin ? ['ui_food_stale', 'Entamé'] : ['ui_food_rotten', 'Avarié']);
statusIcons.senseBadge = (kind, alert) => (kind === 'ear' ? (alert ? ['ui_sense_ear_alert', 'T\'a entendu'] : ['ui_sense_ear_idle', 'N\'a rien entendu']) : (alert ? ['ui_sense_eye_alert', 'T\'a vu'] : ['ui_sense_eye_idle', 'Ne t\'a pas vu']));

export function renderQuestLog(el, s) { // onglet Quêtes du Livre : demandes en cours (prêtes à rendre en tête) puis accomplies
  el.replaceChildren();
  const box = h('div', 'q-log', el), head = h('h4', 'q-head', box, 'Quêtes'), hi = h('img', '', head); hi.src = uiUrl('ui_quest_journal'); hi.alt = ''; head.prepend(hi);
  const all = s.quests || [], open = all.filter((q) => !q.done).map((q) => [q, npcChoose.questState(s, q.idx) === 3]).sort((a, b) => b[1] - a[1]);
  if (!open.length) { const e = h('div', 'win-empty', box); h('b', '', e, 'Aucune demande en cours'); h('span', '', e, 'Parlez aux habitants : « Tu as du travail ? »'); }
  const line = (q, ico, state) => {
    const g = getNpc(s, q.idx, N), row = h('div', 'q-row ' + state, box), im = h('img', '', row); im.src = uiUrl(ico); im.alt = '';
    const t = h('span', '', row); h('b', '', t, `${q.n} × ${labelOf(q.key === 'ore_' ? 'ore_iron' : q.key)}`);
    h('small', '', t, ` pour ${g.entityId === q.giver ? nameOf(g, s.ext[q.idx]) : 'un habitant'} · ${q.reward} cuivre · jour ${q.day}`);
    return row;
  };
  for (const [q, ready] of open) line(q, ready ? 'ui_quest_ready' : 'ui_quest_active', ready ? 'ready' : 'active');
  for (const q of all.filter((q) => q.done).slice(-8).reverse()) line(q, 'ui_quest_done', 'done');
  return el;
}

const IMG = new Map();
export function uiImage(key) { // image préchargée pour les canvas (carte) ; null tant qu'elle n'est pas décodée
  let im = IMG.get(key);
  if (!im && typeof Image !== 'undefined') { im = new Image(); im.src = uiUrl(key); IMG.set(key, im); }
  return im && im.complete && im.naturalWidth ? im : null;
}
