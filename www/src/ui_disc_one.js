// www/src/ui_disc_one.js — Une compétence, dite simplement (volet droit de ui_disc.js), de haut en bas : ce qu'elle t'apporte aujourd'hui, la
// SEULE chose à faire pour progresser (pratiquer, voir tel maître, réussir tel exploit), la route de 1 à 100 avec ses quatre portes, les
// talents à apprendre d'un toucher, puis ta main objet par objet (ui_knack.js, replié). Aucun terme de règle sans son explication.
import { PERKS } from './data_gear.js';
import { getNpc } from './state.js';
import { GATES, PERK_REQ, perkState, learnPerk, waysOf, gateOpen, DISC } from './disciplines.js';
import { FEATS } from './feats.js';
import { nearestMaster } from './masters.js';
import { TAME } from './taming.js';
import { nameOf } from './interact_npc.js';
import { iconSvg } from './ui_icons.js'; import { knackBox } from './ui_knack.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
// Ce qu'un niveau précis ouvre, en clair : [niveau, gain]. Le reste (précision, dégâts, réussite) monte un peu à chaque niveau.
const ARMS = [[25, 'Critique +5 %'], [50, 'Pénétration +5 %'], [75, 'Chaque coup coûte 1 PA de moins'], [100, 'Critique +10 %']];
const GAIN = [ARMS, ARMS, [], [], [[25, 'Bois et cueillette : +1 par geste'], [50, 'Bois et cueillette : +2 par geste']],
  [[5, 'Dépecer donne les os'], [10, 'Dépecer donne les crocs'], [20, 'Dépecer donne la bile'], ...Object.values(TAME).map((t) => [t.lvl[1], `Apprivoiser : ${t.fr.toLowerCase()} adulte`])], []];
export const nextGain = (d, lvl) => GAIN[d].filter((x) => x[0] > lvl).sort((a, b) => a[0] - b[0])[0] || null;
const GATE_FR = ['Leçon d\'un maître', 'Un exploit', 'Leçon d\'un grand maître', 'Exploit de légende'];

// La prochaine chose à faire : { cls, ico, title, text, ratio? }.
export function nextStep(s, idx, row) {
  const g = row.gate, stop = g && row.lvl >= g.lvl - 1;
  if (row.lvl >= 100) return { cls: 'done', ico: row.ico, title: 'Tu es au sommet', text: 'Personne ne peut t\'en apprendre plus.' };
  if (row.shut && row.lvl >= 49) return { cls: 'shut', ico: 'key', title: 'Bloquée au niveau 49', text: `Deux compétences seulement peuvent dépasser 49, et tu les as choisies : ${waysOf(s, idx).map((d) => DISC[d].fr).join(' et ')}.` };
  if (!stop) return { cls: '', ico: row.ico, title: `Vers le niveau ${row.lvl + 1}`, text: `Pratique, rien d'autre : ${row.by}.`, ratio: row.ratio };
  if (g.kind === 'feat') return { cls: 'feat', ico: 'scroll', title: `Bloquée au niveau ${row.lvl} : réussis cet exploit`, text: FEATS[row.d][g.g === 1 ? 0 : 1] + '.' };
  const m = nearestMaster(s, row.d, g.need), me = getNpc(s, idx, {}), title = `Bloquée au niveau ${row.lvl} : trouve un ${g.g ? 'grand maître' : 'maître'}`;
  if (!m) return { cls: 'master', ico: 'book', title, text: `Il en faut un de niveau ${g.need} ou plus. Aucun n'est en vie dans la région pour l'instant.` };
  const n = getNpc(s, m.idx, {}), e = s.ext[m.idx] || {}, dir = DIRS[((Math.round(Math.atan2(n.gridY - me.gridY, n.gridX - me.gridX) / (Math.PI / 4)) % 8) + 8) % 8];
  return { cls: 'master', ico: 'book', title, text: `Va voir ${nameOf(n, e)} (niveau ${m.lvl}), ${e.follow ? 'qui marche avec toi' : `à ${Math.round(m.dist * 2 / 10) * 10} m ${dir}`}, et demande-lui une leçon.` };
}

function road(box, s, idx, row) { // la route : une jauge de 1 à 100, une porte tous les 25 niveaux
  const r = h('div', 'cp-road', box), line = h('div', 'cp-line', r); h('b', '', line).style.width = row.lvl + '%';
  GATES.forEach((g, k) => {
    const past = row.lvl >= g.lvl, open = past || gateOpen(s, idx, row.d, k), next = !past && row.gate && row.gate.g === k, c = h('div', 'cp-gate' + (past ? ' past' : open ? ' open' : next ? ' next' : ''), r); c.style.left = g.lvl + '%';
    h('i', '', c, past || open ? '✓' : String(g.lvl)); h('small', '', c, past || open ? `Niveau ${g.lvl}` : GATE_FR[k]);
  });
  const me = h('div', 'cp-me', r, String(row.lvl)); me.style.left = Math.max(2, row.lvl) + '%';
}

function talents(box, app, idx, row, frOf, redraw) {
  const s = app.state, pts = (s.ext[idx] || {}).points | 0, L = Object.keys(PERKS).filter((k) => (PERK_REQ[k] || [0])[0] === row.d).sort((a, b) => PERK_REQ[a][1] - PERK_REQ[b][1]); if (!L.length) return;
  const hd = h('h4', '', box, 'Talents'); h('small', '', hd, pts ? `${pts} point${pts > 1 ? 's' : ''} à dépenser` : 'un point tous les 10 niveaux');
  const list = h('div', 'cp-tal', box);
  for (const k of L) {
    const st = perkState(s, idx, k), p = frOf[k] || [k, ''], far = st.have < st.lvl, c = h(st.ok ? 'button' : 'div', 'cp-t' + (st.own ? ' own' : st.ok ? ' buy' : far ? ' far' : ''), list);
    h('b', '', c, p[0]); h('span', '', c, p[1]); h('em', '', c, st.own ? 'Appris' : far ? `Au niveau ${st.lvl}` : st.ok ? 'Apprendre' + (st.cost > 1 ? ` · ${st.cost} points` : '') : `Il faut ${st.cost} point${st.cost > 1 ? 's' : ''}`);
    if (st.ok) c.onclick = () => { if (!learnPerk(s, idx, k)) return; if (s.net) s.net.tell({ k: 'perk', key: k }); redraw(); };
  }
}

// Le volet entier. gives : texte de ce qu'elle apporte ; frOf : noms des talents ; view : { knack } déplié ou non.
export function drawSkill(col, app, idx, row, gives, frOf, view, redraw) {
  const s = app.state, box = h('section', 'sh-box cp-one', col), hd = h('div', 'cp-hd', box); h('span', 'inv-ico', hd).innerHTML = iconSvg(row.ico);
  const t = h('div', '', hd); h('b', '', t, row.fr); h('small', '', t, gives); const lv = h('span', 'cp-lv', hd, String(row.lvl)); h('small', '', lv, row.tier);
  const st = nextStep(s, idx, row), n = h('div', 'cp-next ' + st.cls, box); h('span', 'inv-ico', n).innerHTML = iconSvg(st.ico);
  const x = h('div', '', n); h('b', '', x, st.title); h('span', '', x, st.text); if (st.ratio != null) { const b = h('i', 'cp-bar', x); h('u', '', b).style.width = Math.round(st.ratio * 100) + '%'; }
  const g = nextGain(row.d, row.lvl); if (row.shut && row.lvl < 49) h('p', 'cp-gain', box, 'S\'arrêtera au niveau 49 : tes deux voies sont choisies.'); if (g && !(row.shut && g[0] > 49)) h('p', 'cp-gain', box, `Au niveau ${g[0]} : ${g[1][0].toLowerCase() + g[1].slice(1)}.`);
  road(box, s, idx, row); talents(box, app, idx, row, frOf, redraw);
  if (row.d !== 6) { const b = h('button', 'cp-more', box, view.knack ? 'Masquer ta main, objet par objet' : 'Ta main, objet par objet'); b.onclick = () => { view.knack = !view.knack; redraw(); }; if (view.knack) knackBox(box, s, idx, row.d); }
}
