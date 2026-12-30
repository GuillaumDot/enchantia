// www/src/ui_disc.js — Page « Compétences » de la fenêtre Personnage. À gauche, les sept compétences et le corps, avec leur niveau ; à droite,
// celle qu'on a touchée (ui_disc_one.js) : ce qu'elle apporte, la seule chose à faire pour progresser, la route de 1 à 100, les talents.
// On ne distribue rien : chaque geste réel nourrit sa compétence. Seule action : apprendre un talent.
import { getNpc } from './state.js';
import { WAYS, PERK_REQ, discSummary, perkState, waysOf } from './disciplines.js';
import { MASTERY } from './mastery.js';
import { morphOfNpc, morphHint, BODY } from './physique.js';
import { HEFT, forceOf, forceWord, trainOf, pushKg, liftKg, loadedKg } from './heft.js';
import { TAME } from './taming.js';
import { PROFILES, GUARDS, COATS } from './forge_parts.js';
import { iconSvg } from './ui_icons.js'; import { knackBox } from './ui_knack.js'; import { drawSkill } from './ui_disc_one.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
export const PERK_FR = { steady_hand: ['Main sûre', 'Précision +5'], iron_lungs: ['Souffle de fer', 'Fatigue −15 %'], butcher: ['Boucher', 'Dépeçage +25 %'], banker: ['Banquier', 'Garde 3 PA d\'un tour à l\'autre'],
  quickstep: ['Pas vif', 'Actions −1 PA'], keen_eye: ['Œil vif', 'Critique +10 %'], bonesetter: ['Rebouteux', 'Soins +10'], hardy: ['Endurci', 'Réduction +5 %'], piercer: ['Perce-armure', 'Pénétration +10 %'],
  sapper: ['Sapeur', 'Dégâts aux portes ×2'], forgemaster: ['Maître-forgeron', 'Qualité de forge +15'], green_thumb: ['Main verte', 'Récoltes +20 %'], angler: ['Pêcheur', 'Pêche +25 %'],
  miner: ['Mineur', 'Minerai +25 %'], steward: ['Intendant', 'Revenus du fief +10 %'] };
let cssDone = false;

export function ensureProgCss() { // feuille de style du fil progression, chargée à la première ouverture
  if (cssDone || typeof document === 'undefined') return; cssDone = true;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = './ui_prog.css'; document.head.appendChild(l);
}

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


// Le corps : chair, muscle, force, et ce qu'ils changent ; le marchandage, qui ne dépend d'aucune compétence.
function drawBody(col, s, idx) {
  const n = getNpc(s, idx), m = morphOfNpc(n), f = forceOf(s, idx), box = h('section', 'sh-box cp-one', col), hd = h('div', 'cp-hd', box); h('span', 'inv-ico', hd).innerHTML = iconSvg('fists');
  const fx = [m.dmg ? `dégâts ${m.dmg > 0 ? '+' : ''}${m.dmg}` : '', m.acc ? `précision ${m.acc > 0 ? '+' : ''}${m.acc}` : '', m.kg ? `charge ${m.kg > 0 ? '+' : ''}${m.kg} kg` : '', m.cold ? `froid ${m.cold > 0 ? '+' : ''}${m.cold}` : ''].filter(Boolean);
  const t = h('div', '', hd); h('b', '', t, 'Corps et force'); h('small', '', t, `${m.fr}. ${m.note}.${fx.length ? ' ' + fx.join(' · ') + '.' : ''}`); const lv = h('span', 'cp-lv', hd, String(f)); h('small', '', lv, forceWord(f));
  const nx = h('div', 'cp-next', box); h('span', 'inv-ico', nx).innerHTML = iconSvg('bread'); const x = h('div', '', nx); h('b', '', x, 'Pour changer de corps'); h('span', '', x, morphHint(n) + (trainOf(s, idx) < HEFT.train ? ' Pousser, tirer, porter lourd : la force vient en forçant.' : ''));
  for (const [label, v, top] of [['Chair', n.bodyFat | 0, BODY.cap], ['Muscle', n.bodyFitness | 0, BODY.cap], ['Force', f, 100]]) { const r = h('div', 'sh-meter', box); h('span', '', r, label); h('b', '', h('span', 'sh-bar good', r)).style.width = Math.min(100, (v / top) * 100).toFixed(0) + '%'; h('em', '', r, String(v)); }
  h('p', 'cp-gain', box, `Pousse ${pushKg(s, idx)} kg · soulève ${liftKg(s, idx)} kg · pèse ${Math.round(loadedKg(s, idx))} kg chargé.`);
  knackBox(box, s, idx, -1, 'Marchandage');
}

// Rend la page dans el. el.dataset.d garde la ligne choisie (7 : le corps).
export function renderDisciplines(el, app, idx = app.state.playerIdx) {
  ensureProgCss(); const top = (q) => { const c = el.querySelector(q); return c ? c.scrollTop : 0; }, at = top('.cp-right'); el.replaceChildren();
  const s = app.state; if (idx < 0) return el;
  const rows = discSummary(s, idx), e = s.ext[idx] || {}, pts = e.points | 0, ways = waysOf(s, idx), redraw = () => renderDisciplines(el, app, idx), view = { knack: el.dataset.knack === '1' };
  const best = rows.reduce((a, r) => (r.lvl > a.lvl ? r : a), rows[0]), sel = el.dataset.d !== undefined ? +el.dataset.d : best.d, free = Object.keys(PERK_REQ).filter((k) => perkState(s, idx, k).ok).map((k) => PERK_REQ[k][0]);
  const wrap = h('div', 'cp-wrap', el), left = h('div', 'cp-left', wrap), right = h('div', 'cp-right', wrap), pick = (d) => { el.dataset.d = d; el.dataset.knack = ''; el.querySelector('.cp-right').scrollTop = 0; redraw(); };
  const line = (d, ico, fr, lvl, note, cls, ratio) => {
    const b = h('button', 'cp-row' + (d === sel ? ' on' : '') + cls, left); b.dataset.d = d; b.onclick = () => pick(d); h('span', 'inv-ico', b).innerHTML = iconSvg(ico);
    const t = h('span', 'cp-n', b); h('b', '', t, fr); h('small', '', t, note); h('em', '', b, String(lvl)); h('u', '', h('i', 'cp-bar', b)).style.width = Math.round(ratio * 100) + '%';
  };
  for (const r of rows) {
    const g = r.gate, stop = r.lvl < 100 && ((g && r.lvl >= g.lvl - 1) || (r.shut && r.lvl >= 49)), buy = free.includes(r.d);
    line(r.d, r.ico, r.fr, r.lvl, buy ? 'Talent à apprendre' : stop ? (r.shut && r.lvl >= 49 ? 'Bloquée à 49' : g.kind === 'feat' ? 'Un exploit t\'attend' : 'Il te faut un maître') : r.tier + (r.way ? ' · voie choisie' : ''), (buy ? ' buy' : stop ? ' stop' : '') + (r.way ? ' way' : ''), r.ratio);
  }
  line(7, 'fists', 'Corps', forceOf(s, idx), 'Chair, muscle, force', '', Math.min(1, forceOf(s, idx) / 100));
  if (sel === 7) drawBody(right, s, idx);
  else drawSkill(right, app, idx, rows[sel] || best, discGives(sel, (rows[sel] || best).lvl), PERK_FR, view, () => { el.dataset.knack = view.knack ? '1' : ''; redraw(); });
  h('p', 'muted cp-foot', right, `Rien à distribuer : tu progresses en faisant. Deux compétences au plus dépassent le niveau 49, ce sont tes voies (${ways.length} sur ${WAYS} choisie${ways.length > 1 ? 's' : ''}).${pts ? '' : ' Un point de talent tous les 10 niveaux.'}`);
  right.scrollTop = at; return el;
}
