// www/src/ui_disc.js — Onglet « Disciplines » de la fenêtre Personnage : les 7 disciplines (niveau 1 à 100), leurs paliers, les deux
// Voies, ce qu'il reste à accomplir (maître vivant le plus proche, exploit attendu), les talents à apprendre et le corps du héros.
// Lecture d'abord : une ligne par discipline, on touche pour le détail. Seule action : apprendre un talent.
import { PERKS } from './data_gear.js';
import { getNpc } from './state.js';
import { GATES, WAYS, PERK_REQ, discSummary, perkState, learnPerk, waysOf, gateOpen } from './disciplines.js';
import { FEATS } from './feats.js';
import { nearestMaster } from './masters.js';
import { MASTERY } from './mastery.js';
import { morphOfNpc, morphHint, BODY } from './physique.js';
import { HEFT, forceOf, forceWord, trainOf, pushKg, liftKg, loadedKg } from './heft.js';
import { TAME } from './taming.js';
import { PROFILES, GUARDS, COATS } from './forge_parts.js';
import { nameOf } from './interact_npc.js';
import { iconSvg } from './ui_icons.js'; import { knackBox } from './ui_knack.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
export const PERK_FR = { steady_hand: ['Main sûre', 'Précision +5'], iron_lungs: ['Souffle de fer', 'Fatigue −15 %'], butcher: ['Boucher', 'Dépeçage +25 %'], banker: ['Banquier', 'Garde 3 PA d\'un tour à l\'autre'],
  quickstep: ['Pas vif', 'Actions −1 PA'], keen_eye: ['Œil vif', 'Critique +10 %'], bonesetter: ['Rebouteux', 'Soins +10'], hardy: ['Endurci', 'Réduction +5 %'], piercer: ['Perce-armure', 'Pénétration +10 %'],
  sapper: ['Sapeur', 'Dégâts aux portes ×2'], forgemaster: ['Maître-forgeron', 'Qualité de forge +15'], green_thumb: ['Main verte', 'Récoltes +20 %'], angler: ['Pêcheur', 'Pêche +25 %'],
  miner: ['Mineur', 'Minerai +25 %'], steward: ['Intendant', 'Revenus du fief +10 %'] };
let cssDone = false;

export function ensureProgCss() { // feuille de style du fil progression, chargée à la première ouverture
  if (cssDone || typeof document === 'undefined') return; cssDone = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = './ui_prog.css'; document.head.appendChild(l);
}

function bar(parent, cls, ratio, text) {
  const b = h('span', 'sh-bar ' + cls, parent); h('b', '', b).style.width = Math.max(0, Math.min(100, ratio * 100)).toFixed(1) + '%';
  if (text) h('em', '', b, text);
  return b;
}

// Ce que la discipline apporte aujourd'hui, en une ou deux phrases (chiffres tirés des modules de règles).
export function discGives(d, lvl) {
  if (d <= 1) {
    const out = [`Précision +${Math.round(lvl * MASTERY.acc)}`, `dégâts +${Math.round(lvl / 3)} %`];
    if (lvl >= 25) out.push('critique +5 %'); if (lvl >= 50) out.push('pénétration +5 %'); if (lvl >= 75) out.push('coup −1 PA'); if (lvl >= 100) out.push('critique +10 %');
    return out.join(' · ') + (d ? ' avec arcs, arbalètes et frondes.' : ' avec toute arme de contact.');
  }
  if (d === 2) { const n = [...PROFILES.blade, ...GUARDS.blade, ...COATS].filter((p) => p.lvl <= lvl).length; return `Qualité de forge +${lvl >> 1} · ${n} pièces sur ${PROFILES.blade.length + GUARDS.blade.length + COATS.length} à ta portée (profils, gardes, enduits).`; }
  if (d === 3) return `Préparations : puissance +${lvl >> 1} %, ${Math.min(95, 55 + lvl)} % de réussite.`;
  if (d === 4) return lvl >= 50 ? 'Bois et cueillette +2 par geste.' : lvl >= 25 ? 'Bois et cueillette +1 par geste.' : 'Au niveau 25 : bois et cueillette +1 par geste.';
  if (d === 5) {
    const ok = Object.values(TAME).filter((t) => t.lvl[1] <= lvl).map((t) => t.fr.toLowerCase());
    return (ok.length ? `Bêtes adultes à ta portée : ${ok.join(', ')}.` : 'Seul un louveteau te suivrait.') + (lvl >= 20 ? ' Dépeçage : os, crocs, bile.' : lvl >= 10 ? ' Dépeçage : os, crocs.' : lvl >= 5 ? ' Dépeçage : os.' : '');
  }
  return `Rituels : contrecoup ${Math.max(5, 45 - (lvl >> 1))} %, puissance +${lvl} %.`;
}

function gateText(s, idx, row) { // ce qu'il reste à accomplir pour aller plus haut
  const g = row.gate;
  if (row.shut && row.lvl >= 49) return ['shut', `Tes deux Voies sont engagées : cette discipline s'arrête à 49.`];
  if (!g) return ['', row.lvl >= 100 ? 'Sommet atteint.' : 'La route est libre jusqu\'au niveau 100.'];
  if (g.kind === 'feat') return ['feat', `Palier ${g.lvl} — exploit : ${FEATS[row.d][g.g === 1 ? 0 : 1]}.`];
  const m = nearestMaster(s, row.d, g.need), me = getNpc(s, idx);
  if (!m) return ['master', `Palier ${g.lvl} — la leçon d'un ${g.g ? 'Grand Maître' : 'Maître'} (niveau ${g.need}). Plus aucun n'est en vie dans la région.`];
  const n = getNpc(s, m.idx), dir = DIRS[((Math.round(Math.atan2(n.gridY - me.gridY, n.gridX - me.gridX) / (Math.PI / 4)) % 8) + 8) % 8];
  const who = (s.ext[m.idx] || {}).follow ? `${nameOf(n, s.ext[m.idx])}, qui marche avec toi` : `${nameOf(n, s.ext[m.idx])}, à ${Math.round(m.dist * 2 / 10) * 10} m ${dir}`;
  return ['master', `Palier ${g.lvl} — la leçon d'un ${g.g ? 'Grand Maître' : 'Maître'} : ${who} (niveau ${m.lvl}). Parle-lui.`];
}

function talents(box, app, idx, d, redraw) {
  const s = app.state, e = s.ext[idx] || {}, list = h('div', 'sh-plist', box); let n = 0;
  for (const k in PERKS) {
    if ((PERK_REQ[k] || [0])[0] !== d) continue;
    const st = perkState(s, idx, k), p = PERK_FR[k] || [k, '']; n++;
    const c = h(st.ok ? 'button' : 'div', 'sh-perk' + (st.own ? ' on' : st.ok ? ' buy' : ' lock'), list);
    h('b', '', c, p[0]); h('small', '', c, st.own ? p[1] : `${p[1]} · niveau ${st.lvl}` + (st.have >= st.lvl ? ` · ${st.cost} pt` : ''));
    if (st.ok) c.onclick = () => { if (!learnPerk(s, idx, k)) return; if (s.net) s.net.tell({ k: 'perk', key: k }); redraw(); };
  }
  if (!n) h('p', 'muted', box, 'Pas de talent propre à cette discipline.');
  return e;
}

function detail(col, app, idx, row, redraw) {
  const s = app.state, box = h('section', 'sh-box pg-detail', col), head = h('div', 'pg-head', box);
  h('span', 'inv-ico', head).innerHTML = iconSvg(row.ico);
  const t = h('div', '', head); h('b', '', t, `${row.fr} · ${row.tier}`); h('small', '', t, 'On y progresse en pratiquant : ' + row.by + '.');
  h('p', 'pg-gives', box, discGives(row.d, row.lvl));
  const [kind, txt] = gateText(s, idx, row); h('p', 'pg-gate ' + kind, box, txt);
  for (let g = 0; g < GATES.length; g++) if (GATES[g].kind === 'feat' && gateOpen(s, idx, row.d, g) && row.lvl < GATES[g].lvl) h('p', 'pg-gate done', box, `Exploit du palier ${GATES[g].lvl} déjà accompli.`);
  knackBox(box, s, idx, row.d); // rang de chaque objet de la discipline, novice à génie (ui_knack.js)
  h('h4', '', box, 'Talents'); talents(box, app, idx, row.d, redraw);
}

function bodyBox(col, s, idx) {
  const n = getNpc(s, idx), m = morphOfNpc(n), box = h('section', 'sh-box pg-body', col);
  h('h4', '', box, 'Corps · ' + m.fr); h('p', 'pg-gives', box, m.note + '.');
  for (const [label, v] of [['Chair', n.bodyFat], ['Muscle', n.bodyFitness]]) { const r = h('div', 'sh-meter', box); h('span', '', r, label); bar(r, 'good', (v | 0) / BODY.cap); h('em', '', r, String(v | 0)); }
  const fx = [m.dmg ? `dégâts ${m.dmg > 0 ? '+' : ''}${m.dmg}` : '', m.acc ? `précision ${m.acc > 0 ? '+' : ''}${m.acc}` : '', m.kg ? `charge ${m.kg > 0 ? '+' : ''}${m.kg} kg` : '', m.cold ? `froid ${m.cold > 0 ? '+' : ''}${m.cold}` : ''].filter(Boolean);
  if (fx.length) h('p', 'pg-fx', box, fx.join(' · '));
  const f = forceOf(s, idx), r = h('div', 'sh-meter', box); h('span', '', r, 'Force'); bar(r, 'good', Math.min(1, f / 100)); h('em', '', r, String(f)); // heft.js : muscle + métier + gestes de force
  h('p', 'pg-fx', box, `${forceWord(f)} · pousse ${pushKg(s, idx)} kg · soulève ${liftKg(s, idx)} kg · pèse ${Math.round(loadedKg(s, idx))} kg chargé`);
  h('p', 'muted pg-hint', box, morphHint(n) + (trainOf(s, idx) < HEFT.train ? ' Pousser, tirer, porter lourd : la force vient en forçant.' : ''));
}

// Rend l'onglet dans el. el.dataset.d garde la discipline choisie.
export function renderDisciplines(el, app, idx = app.state.playerIdx) {
  ensureProgCss(); el.replaceChildren();
  const s = app.state; if (idx < 0) return el;
  const rows = discSummary(s, idx), e = s.ext[idx] || {}, pts = e.points | 0, ways = waysOf(s, idx), redraw = () => renderDisciplines(el, app, idx);
  const best = rows.reduce((a, r) => (r.lvl > a.lvl ? r : a), rows[0]), sel = el.dataset.d !== undefined ? +el.dataset.d : best.d;
  const wrap = h('div', 'pg-wrap', el), left = h('div', 'sh-col', wrap), right = h('div', 'sh-col', wrap), list = h('section', 'sh-box pg-list', left);
  const top = h('div', 'pg-top', list); h('h4', '', top, 'Disciplines');
  h('span', 'chip' + (ways.length >= WAYS ? ' full' : ''), top, `Voies ${ways.length} / ${WAYS}`);
  if (pts > 0) h('span', 'chip pts', top, `${pts} point${pts > 1 ? 's' : ''} de talent`);
  for (const r of rows) {
    const b = h('button', 'pg-row' + (r.d === sel ? ' on' : '') + (r.way ? ' way' : ''), list); b.dataset.d = r.d;
    h('span', 'inv-ico', b).innerHTML = iconSvg(r.ico);
    const t = h('span', 'pg-name', b); h('b', '', t, r.fr); h('small', '', t, r.tier + (r.way ? ' · Voie' : ''));
    bar(b, r.way ? 'way' : '', r.ratio, `Niveau ${r.lvl}`);
    const g = r.gate, at = g && r.lvl === g.lvl - 1;
    h('em', 'pg-cap' + (at ? ' at' : ''), b, r.shut ? 'plafond 49' : g ? `palier ${g.lvl}` : r.lvl >= 100 ? 'sommet' : '');
    b.onclick = () => { el.dataset.d = r.d; redraw(); };
  }
  h('p', 'muted pg-hint', list, 'On ne distribue rien : chaque geste réel nourrit sa discipline. Deux Voies seulement dépassent le niveau 49.');
  detail(right, app, idx, rows[sel] || best, redraw); knackBox(left, s, idx, -1, 'Autres métiers'); bodyBox(left, s, idx); // marchandage : hors discipline (ui_knack.js)
  return el;
}
