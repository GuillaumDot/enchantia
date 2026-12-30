// www/src/ui_laws.js — Les lois et l'âme rendues lisibles (côté interface, aucune règle ici : tout vient de laws / soul / law_npc).
// Bandeaux d'une ligne : un édit proclamé dans un lieu que le héros connaît, ce qui change en lui (âme, remords), ce que la garde fait
// sous ses yeux (on emmène, on gracie, on se laisse acheter, on se dénonce), et, en entrant dans un bourg, ce que sa loi a de particulier.
// Page « Renommée » : « Ton âme » (une phrase, sans chiffre) et « Lois du lieu » (le seigneur et chaque loi avec sa peine).
import { getNpc } from './state.js';
import { soc, placeName } from './repute.js';
import { LAW_FR, PEN_FR, TOWNS_LAW, lawList, lordOf } from './laws.js';
import { soulLine, SOUL_FR } from './soul.js';
import { personOf } from './npc_names.js';

const N = {}, P = {}, NEAR = 14, LORD_FR = { king: 'le roi', mayor: 'le maire', '': 'la coutume' };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const hero = (s) => (s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null);
export function townHere(s) { const p = hero(s); if (!p) return -1; const T = TOWNS_LAW.find((t) => cheb(t.x, t.y, p.gridX, p.gridY) <= t.r); return T ? T.id : -1; }
const near = (s, i) => { const p = hero(s); if (!p || !(i >= 0) || i === s.playerIdx) return false; const n = getNpc(s, i, N); return cheb(n.gridX, n.gridY, p.gridX, p.gridY) <= NEAR; };
const knows = (s, tn) => { const S = soc(s); return S.seen[tn] !== undefined || !!S.rep[tn] || townHere(s) === tn; };
const who = (s, i) => personOf(s, i).first;
const low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
// « couvre-feu la nuit, sous peine d'amende » ; « le vol : la corde » ; « les rixes : plus punies ».
export function lawWords(key, lvl) {
  if (key === 'curfew') return lvl ? `couvre-feu la nuit (${PEN_FR[lvl]})` : 'plus de couvre-feu';
  return `${low(LAW_FR[key])} : ${lvl ? PEN_FR[lvl] : 'plus puni'}`;
}

export const LAW_LINE = {
  edict: (s, e) => (knows(s, e.town) ? `${placeName(e.town)} : ${LORD_FR[e.lord] || 'le seigneur'} proclame ${e.lvl > e.was ? 'une loi plus dure' : 'une loi plus douce'}, ${lawWords(e.law, e.lvl)}.` : ''),
  remorse: (s, e) => (e.idx === s.playerIdx ? 'Ce que tu as fait te pèse. Un prêtre saurait t\'entendre.' : ''),
  soul: (s, e) => (e.idx === s.playerIdx && SOUL_FR[e.k] ? `Quelque chose a changé en toi : ${low(SOUL_FR[e.k])}.` : ''),
  judged: (s, e) => (!e.pub && near(s, e.idx) ? `La garde emmène ${who(s, e.idx)} : ${low(LAW_FR[e.law] || 'méfait')}, ${PEN_FR[e.lvl] || 'amende'}.` : ''),
  settled: (s, e) => (e.n > 0 ? `${placeName(e.town)} : c'est réglé, et toute la garde le sait.` : ''),
  blood_price: (s, e) => (near(s, e.idx) ? `${who(s, e.idx)} reçoit ${e.c} c, le prix du sang.` : ''),
  law_wanted: (s, e) => (near(s, e.idx) || townHere(s) === e.town ? `${who(s, e.idx)}${e.of >= 0 ? ` a tué ${who(s, e.of)}` : ' a versé le sang'}. La garde le cherche.` : ''),
  captured: (s, e) => (near(s, e.idx) || townHere(s) === e.town ? `La garde a pris ${who(s, e.idx)}. ${e.rope ? 'La corde l\'attend' : `${placeName(e.town)} va juger`}.` : ''),
  law_pardon: (s, e) => (near(s, e.idx) ? `Le garde laisse filer ${who(s, e.idx)}. « Que je ne t'y reprenne pas. »` : ''),
  law_bribe: (s, e) => (near(s, e.idx) ? `${who(s, e.idx)} glisse quelques pièces au garde, qui regarde ailleurs.` : ''),
  confess: (s, e) => (e.idx !== s.playerIdx && (near(s, e.idx) || (e.town >= 0 && townHere(s) === e.town)) ? `${who(s, e.idx)} s'est dénoncé au guet : le remords était trop lourd.` : '')
};

// La première fois qu'il entre dans un bourg, puis seulement si sa loi a changé : ce que sa loi punit de particulier (ce qu'il risque ; le reste est au Livre). Rend la ligne ou ''.
export function lawEnter(s, U) {
  const tn = townHere(s); if (tn === U.lt) return ''; U.lt = tn;
  if (tn < 0) return ''; U.lp = tn;
  const seen = U.la || (U.la = {}), L = lawList(s, tn).filter((x) => x.lvl > 0), line = L.length ? `Loi ${placeName.of(tn)} : ${L.slice(0, 3).map((x) => lawWords(x.key, x.lvl)).join(' ; ')}.` : '';
  if (seen[tn] === line) return ''; seen[tn] = line; return line;
}

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
// Page « Renommée » : l'âme du héros, puis la loi du bourg où il est (ou du dernier traversé).
export function renderLaws(el, s, U = {}) {
  const box = h('div', 'domain', el);
  h('h4', '', box, 'Ton âme'); h('p', 'muted', box, soulLine(s));
  const tn = townHere(s) >= 0 ? townHere(s) : U.lp >= 0 ? U.lp : -1; if (tn < 0) return el;
  const lw = h('div', 'domain', el), lord = lordOf(s, tn);
  h('h4', '', lw, `Lois ${placeName.of(tn)}`);
  h('p', 'muted', lw, lord.idx >= 0 ? `Ici, la loi est celle ${lord.k === 'king' ? 'du roi' : 'du maire'}, ${who(s, lord.idx)}.` : 'Nul ne tient ce lieu : on y suit la coutume.');
  for (const x of lawList(s, tn, true)) { const r = h('div', 'so-staff', lw); h('span', '', r, x.fr); h('i', '', r, x.lvl ? PEN_FR[x.lvl] + (x.why && x.lvl !== x.was ? ` · ${x.why}` : '') : 'permis'); }
  return el;
}
