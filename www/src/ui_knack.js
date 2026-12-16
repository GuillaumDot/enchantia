// www/src/ui_knack.js — Ce que le joueur voit des rangs de maîtrise (knack.js, knack_jobs.js) : dans l'onglet Disciplines, sous la
// discipline choisie, une ligne par objet ou métier qu'elle couvre (épée, mains nues, fonte, alambic, pièges…) : cinq crans du novice
// au génie, ce que le rang vaut aujourd'hui, ce qui reste à faire (toucher la ligne : ce que vaut chaque rang) ; le marchandage, hors
// discipline, sous la liste ; et le texte des bannières (rang gagné, maladresse). Lecture seule : un rang ne s'achète pas.
import { FAM, RANK_FR, KN, knackRows } from './knack.js'; import { jobText } from './knack_jobs.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
// Ce que chaque rang change, en une phrase (bannière d'un rang gagné).
export const RANK_SAY = Object.freeze(['', 'Le geste se fait moins gauche : moins de maladresses.', 'Le geste est sûr : plus de maladresse, des coups réguliers.',
  'Plus juste, plus vif : précision, critique et parade naturelle.', 'Un geste de génie : rien ne se perd, tout porte.']);
const up = (t) => t[0].toUpperCase() + t.slice(1);

// Texte de bannière pour knack_up / fumble, ou null (progress_fx.progressText). who : nom d'un compagnon, '' pour le héros.
export function knackBanner(s, e, who) {
  const F = FAM[e.f]; if (!F) return null;
  if (e.t === 'knack_up') {
    if (who && e.r < 3) return null; // d'un compagnon, on ne retient que doué et génie
    return { key: 'kn' + e.idx + e.f, cls: e.r >= 4 ? 'feat' : '', title: `${who ? who + ' · ' : ''}${F[0]} · ${up(RANK_FR[e.r])}`, text: who ? `${up(RANK_FR[e.r])} ${F[2]}.` : jobText(e.f, e.r) || RANK_SAY[e.r] };
  }
  if (e.t === 'fumble' && !who) return { key: 'fumble', title: 'Maladresse · −1 PA', text: `${up(RANK_FR[e.r])} ${F[2]} : le coup manqué t'a déséquilibré.` };
  return null;
}

// Encadré « Aisance » de la discipline d pour le personnage idx (ui_disc.detail). Rien pour une discipline sans objet (Cercle).
export function knackBox(parent, s, idx, d, title = 'Aisance des gestes') {
  const rows = knackRows(s, idx, d); if (!rows.length) return null;
  const box = h(d < 0 ? 'section' : 'div', 'kn-box' + (d < 0 ? ' sh-box' : ''), parent); h('h4', '', box, title);
  for (const w of rows) {
    const row = h('div', 'kn-row r' + w.r, box); h('b', '', row, w.fr);
    row.onclick = () => { const o = row.querySelector('.kn-all'); if (o) { o.remove(); return; } const l = h('div', 'kn-all', row); RANK_FR.forEach((r, k) => h('p', k === w.r ? 'on' : '', l, `${up(r)} : ${jobText(w.f, k)}`)); };
    const pips = h('span', 'kn-pips', row); for (let k = 0; k < 5; k++) h('i', k <= w.r ? 'on' : '', pips);
    h('em', '', row, up(w.rank));
    const left = w.r >= 4 ? 'sommet' : (w.pts < w.need ? `${w.pts} / ${w.need} → ${w.next}` : `${w.next} : prêt`) + (w.capL ? ` · ${w.disc} ${w.capL} exigée` : '');
    h('small', 'muted', row, left); h('i', 'kn-fx', row, jobText(w.f, w.r));
  }
  h('p', 'muted pg-hint', box, d < 0 ? 'Aucune discipline ne le borne : seules les affaires conclues comptent.' : `Chaque objet, chaque métier a son rang, gagné en s'en servant. Doué demande la discipline au niveau ${KN.cap[3]}, génie au niveau ${KN.cap[4]}. Toucher une ligne : ce que vaut chaque rang.`);
  return box;
}
