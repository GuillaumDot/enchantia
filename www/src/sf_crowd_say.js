// www/src/sf_crowd_say.js — Le Souffle, 22 : ce que dit la foule autour d'un combat (pur, 0 DOM/Three/aléa). Une voix ou deux par souffle.
// say() passe par le journal des regards (s.rgs.log) : regards_fx.js tourne le corps, joue le geste et affiche la bulle. '' : le geste seul.
//   LINE.pick(moment, tirage 0..1, camp d'en face : 'beast' | 'out' | 'town')   LINE.bet(mise, 0 propose | 1 tient | 2 encaisse)
//   fightLine(s, t, lieu) : la nouvelle 'sfight' ; plus on s'éloigne du lieu, plus on en rajoute (tid_say.factLine.more)
import { factLine, heroAs, inPl } from './tid_say.js';

const W = {
  go: { '': ['Vas-y !', 'Tiens bon !', 'Ne recule pas !', 'Garde haute !'], beast: ['Ne lui tourne pas le dos !', 'Vise la gorge !'], out: ['Montre-lui, à cette canaille !', 'Pas de quartier !'] },
  boo: { '': ['Lâche-le !', 'Rentre chez toi, brute !', 'Honte à toi !'] }, look: { '': ['Ils vont se tuer…', 'Quelqu\'un va finir par tomber.', 'Regarde leurs pieds.'] },
  cheer: { '': ['Ça, c\'est un coup !', 'Oui ! Encore !', 'Quelle main !'], beast: ['Touchée ! Elle saigne !'] }, ouch: { '': ['Aïe…', 'Oh ! En plein dedans.', 'Ça a dû craquer.'] },
  flee: { '': ['Écartez-vous !', 'Ils sont fous !'], beast: ['Une bête ! Rentrez les enfants !', 'Sauve qui peut !'], out: ['Des brigands ! Fermez tout !', 'Cours !'] },
  call: { '': ['À la garde !', 'Gardes ! Par ici !'], beast: ['À l\'aide ! Une bête !'], out: ['À la garde ! Des brigands !'] },
  part: { '': ['Assez ! Vous allez vous tuer !', 'Arrêtez, pour l\'amour des dieux !', 'Ça suffit, tous les deux !'] }, law: { '': ['Au nom du bourg, cessez !', 'Baissez vos lames ! Tout de suite !'] },
  won: { '': ['Quel combat !', 'On en parlera ce soir.', 'Je n\'ai jamais vu ça.'], beast: ['Bien fait. Elle rôdait depuis des jours.'], out: ['Un de moins sur les routes. Merci.'] },
  magic: { '': ['Vous avez vu ça ?', 'De la vraie magie…', 'Je le raconterai jusqu\'à ma mort.'] }, witch: { '': ['Un sorcier !', 'Il parle aux morts ! Courez !', 'Ne le regardez pas dans les yeux !'] },
  sour: { '': ['Tu es content de toi ?', 'Il ne t\'avait rien fait.'] }, lost: { '': ['Relevez-le, quelqu\'un…', 'Pauvre diable.'] }, awe: { '': ['Il est mort… Il l\'a tué.', 'Que les dieux nous gardent.'] }
};
const at = (L, r) => L[Math.min(L.length - 1, Math.floor(r * L.length))];
export const LINE = Object.freeze({
  pick(k, r, kind = '') { const o = W[k]; if (!o) return ''; const L = (o[kind] || []).concat(o['']); return at(L, r); },
  bet: (c, k) => (k === 0 ? `${c} cuivres sur cette tête-là !` : k === 1 ? 'Tenu ! Il va mordre la poussière.' : `Par ici mes ${c} cuivres !`)
});
export function say(s, w, i, k, line) { const L = (s.rgs || (s.rgs = { cd: new Map(), log: [] })).log; L.push([s.tick, w, i, k, 'fight', line]); if (L.length > 24) L.splice(0, L.length - 24); }

const NB = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'], FOE = [['bête', 'bêtes'], ['brigand', 'brigands'], ['homme', 'hommes']];
export function fightLine(s, t, place = -1) {
  if (t.k !== 'sfight') return ''; const [k, n0, res, dead] = t.a, far = place !== t.at, n = Math.min(10, n0 + (far ? 1 + (t.i % 2) : 0)), h = heroAs(s, place, t), who = `${n === 1 && k === 0 ? 'une' : NB[n]} ${FOE[k][n > 1 ? 1 : 0]}`, where = t.at >= 0 ? (far ? inPl(t.at) : 'ici même') : 'sur la route';
  return `${h[0].toUpperCase() + h.slice(1)} ${res === 1 ? `a tenu tête à ${who}` : res === 2 ? `s'est enfui devant ${who}` : `est tombé face à ${who}`} ${where}${res === 1 && dead ? (far && dead > 0 ? ', et le sang a coulé jusqu\'aux portes' : ', et il y a eu mort') : ''}.`;
}
const more0 = { f: null }; export function linkFightLine() { const p = factLine.more; if (p && p.sfight) return; more0.f = p; const f = (s, t, pl) => (p && p(s, t, pl)) || fightLine(s, t, pl); f.sfight = 1; f.amity = p && p.amity; factLine.more = f; }
