// www/src/ui_knack.js — Ce que le joueur voit des rangs de maîtrise (knack.js, knack_jobs.js) : dans l'onglet Disciplines, sous la
// discipline choisie, une ligne par objet ou métier qu'elle couvre (épée, mains nues, fonte, alambic, pièges…) : cinq crans du novice
// au génie, ce que le rang vaut aujourd'hui, ce qui reste à faire (toucher la ligne : ce que vaut chaque rang) ; le marchandage, hors
// discipline, sous la liste ; et le texte des bannières (rang gagné, maladresse). Lecture seule : un rang ne s'achète pas.
// Par ligne aussi : ce que le corps retire aujourd'hui (crans barrés), le style de la main, l'épreuve du génie, le maître.
import { FAM, RANK_FR, KN, knackRows, mentorOf } from './knack.js'; import { jobText } from './knack_jobs.js'; import { styleOf } from './knack_style.js';
import { trialText } from './knack_trial.js'; import { nameOf } from './interact_npc.js'; import { getNpc } from './state.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
// Ce que chaque rang change, en une phrase (bannière d'un rang gagné).
export const RANK_SAY = Object.freeze(['', 'Le geste se fait moins gauche : moins de maladresses.', 'Le geste est sûr : plus de maladresse, des coups réguliers.',
  'Plus juste, plus vif : précision, critique et parade naturelle.', 'Un geste de génie : rien ne se perd, tout porte.']);
const up = (t) => t[0].toUpperCase() + t.slice(1);

// Texte de bannière pour knack_up / fumble, ou null (progress_fx.progressText). who : nom d'un compagnon, '' pour le héros.
export function knackBanner(s, e, who) {
  const F = FAM[e.f]; if (!F) return null;
  if (e.t === 'knack_trial') return who ? null : { key: 'knt' + e.f, cls: 'feat', title: `${F[0]} · épreuve réussie`, text: e.how === 'lesson' ? 'La leçon d\'un génie : la voie du génie est ouverte.' : 'Le monde l\'a vu : la voie du génie est ouverte.' };
  if (e.t === 'knack_up') {
    if (who && e.r < 3) return null; // d'un compagnon, on ne retient que doué et génie
    return { key: 'kn' + e.idx + e.f, cls: e.r >= 4 ? 'feat' : '', title: `${who ? who + ' · ' : ''}${F[0]} · ${up(RANK_FR[e.r])}`, text: who ? `${up(RANK_FR[e.r])} ${F[2]}.` : jobText(e.f, e.r) || RANK_SAY[e.r] };
  }
  if (e.t === 'fumble' && !who) return { key: 'fumble', title: s.combat && s.combat.sfm ? 'Maladresse' : 'Maladresse · −1 PA', text: `${up(RANK_FR[e.r])} ${F[2]} : le coup manqué vous a déséquilibré.` };
  return null;
}

// Encadré « Aisance » de la discipline d pour le personnage idx (ui_disc.detail). Rien pour une discipline sans objet (Cercle).
export function knackBox(parent, s, idx, d, title = 'Aisance des gestes') {
  const rows = knackRows(s, idx, d); if (!rows.length) return null;
  const box = h(d < 0 ? 'section' : 'div', 'kn-box' + (d < 0 ? ' sh-box' : ''), parent); h('h4', '', box, title);
  for (const w of rows) {
    const row = h('div', 'kn-row r' + w.r, box); h('b', '', row, w.fr);
    row.onclick = () => { const o = row.querySelector('.kn-all'); if (o) { o.remove(); return; } const l = h('div', 'kn-all', row); RANK_FR.forEach((r, k) => h('p', k === w.r ? 'on' : '', l, `${up(r)} : ${jobText(w.f, k)}`)); };
    const pips = h('span', 'kn-pips', row); for (let k = 0; k < 5; k++) h('i', k <= w.r ? 'on' : k <= w.tr ? 'lost' : '', pips); // barré : appris, perdu aujourd'hui
    h('em', '', row, up(w.rank) + (w.r < w.tr ? ` (appris : ${RANK_FR[w.tr]})` : ''));
    const left = w.r >= 4 ? 'sommet' : (w.pts < w.need ? `${w.pts} / ${w.need} → ${w.next}` : w.trial ? `${w.next} : l'épreuve manque` : `${w.next} : prêt`) + (w.capL ? ` · ${w.disc} ${w.capL} exigée` : '');
    h('small', 'muted', row, left); h('i', 'kn-fx', row, jobText(w.f, w.r)); more(row, s, idx, w);
  }
  h('p', 'muted pg-hint', box, d < 0 ? 'Aucune discipline ne le borne : seules les affaires conclues comptent.' : `Chaque objet, chaque métier a son rang, gagné en s'en servant. Doué demande la compétence au niveau ${KN.cap[3]}, génie au niveau ${KN.cap[4]}. Toucher une ligne : ce que vaut chaque rang.`);
  return box;
}

// Les lignes qui font l'unicité d'une main : corps du jour, style, épreuve du génie, maître et génie à portée de vue.
function more(row, s, idx, w) {
  const e = s.ext[idx] || {}, add = (cls, txt) => { if (txt) h('p', 'kn-more ' + cls, row, txt); };
  add('why', w.why.map(([k, v]) => `${k} −${v}`).join(' · '));
  const st = styleOf(e, w.f);
  add('sty', st ? (w.tr >= 3 ? `Style : ${st.name}. ${st.say}.` : `Style en formation : ${st.word} ${Math.round(st.share * 100)} % (compte dès doué).`) : '');
  add('trial', w.trial ? `Épreuve du génie : ${trialText(w.f)}` : '');
  const m = e.kml && e.kml[w.f]; if (m >= 0 && m < s.npcCount) add('master', `Élève de ${nameOf(getNpc(s, m, {}), s.ext[m])}.`);
  if (w.tr < 4 && mentorOf(s, idx, w.f) >= 0) add('mentor', 'Un génie de ce geste te regarde : tu apprends moitié plus vite.');
}
