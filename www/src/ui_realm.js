// Page « Royaume » de la fenêtre Monde : seulement ce que le héros a entendu (realm_news.heardBrief), daté du jour où il l'a appris.
// Une nouvelle vieillit : ce qu'on t'a dit il y a dix jours n'est peut-être plus vrai. Ce qui est de ta propre affaire (la dette de la
// couronne envers toi, les espions que tu as repérés) reste sûr. Rien ici ne vient de l'état réel du royaume.
import { heardBrief } from './realm_news.js';

const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; parent.appendChild(e); return e; };
const c = (n) => `${n} cuivre${n > 1 ? 's' : ''}`;
const ago = (s, d) => (s.day - d <= 0 ? 'aujourd\'hui' : s.day - d === 1 ? 'hier' : `il y a ${s.day - d} jours`);
const PARTS = [['La couronne', ['k', 't']], ['Les bourgs', ['m', 'g']], ['Entre les bourgs', ['p']], ['Les épées à louer', ['s']], ['Les Écorcheurs', ['e']], ['Ce qui se dit', ['c']]];

export function renderRealm(el, s) {
  el.replaceChildren();
  const R = s.w && s.w.rk, L = heardBrief(s), kn = (R && R.kn) || [], debt = R && R.dt > 0;
  if (!L.length && !kn.length && !debt) {
    const box = h('div', 'guide', el); h('h4', '', box, 'Ce que tu sais du royaume');
    h('p', '', box, 'Rien encore. Tu ne sais que ce qu\'on te dit : demande aux gens des bourgs ce qu\'on dit du roi, écoute ce qui se raconte sur la place. Pour suivre une conversation, approche-toi et tourne-toi vers ceux qui parlent.');
    return el;
  }
  for (const [title, kinds] of PARTS) {
    const part = L.filter((x) => kinds.includes(x.kind)), mine = (kinds.includes('k') && debt) || (kinds.includes('e') && kn.length);
    if (!part.length && !mine) continue;
    const box = h('div', 'guide', el); h('h4', '', box, title);
    for (const x of part) { const p = h('p', '', box, `« ${x.line} »`); h('span', x.lvl > 1 ? 'chip on' : 'chip', p, ago(s, x.heard)); }
    if (kinds.includes('k') && debt) h('p', '', box, `La couronne te doit ${c(Math.ceil(R.dt))}.`);
    if (kinds.includes('e') && kn.length) h('p', '', box, `Tu connais ${kn.length} de leurs agents en ville : un soldat du roi paierait pour leurs noms.`);
  }
  h('p', 'note', el, 'Ce que tu as entendu peut avoir changé depuis.');
  return el;
}
