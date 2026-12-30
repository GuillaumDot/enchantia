// www/src/ost_lines.js — La guerre des armes, dite (pur) : la nouvelle que chaque fait laisse au pays (SAY, codes 34 et suivants), ce que le héros voit s'il
// est là (OST_TOAST, ui_society.js), ce que dit un soldat quand on lui demande ce qu'il fait, ce que cloue l'occupant au panneau, ce que les passants en pensent.
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { personOf } from './npc_names.js';
import { SAY, herald, nm, of, at, vb } from './power_lines.js';
import { nearTown } from './zone_ledger.js';
import { mindLine } from './mind.js';
import { cross } from './npc_cross.js';
import { boardOf } from './boards.js';
import { PH, ostOf, ostAt, versus } from './ost.js';
import { daysLeft } from './ost_march.js';
import { besieger, closed } from './siege.js';
import { occOf } from './occupy.js';
import { captMe, heldFrom } from './war_captives.js';

export const ON = Object.freeze({ raise: 34, siege: 35, won: 36, fallen: 37, freed: 38, lift: 39, repelled: 40, rise: 41, betrayed: 42, taken: 43, left: 44, help: 45 });
const s1 = (n, w, p = w + 's') => `${n} ${n > 1 ? p : w}`, first = (s, i) => (i >= 0 && s.ext[i] ? personOf(s, i).first : 'quelqu\'un'), T = (id) => SETTLEMENTS[id];
Object.assign(SAY, {
  [ON.raise]: (s, a) => `${nm(a[1])} ${vb(a[1], 'lève', 'lèvent')} un ost : ${s1(a[3], 'homme')} en armes ${a[3] > 1 ? 'marcheront' : 'marchera'} sur ${nm(a[2])}${a[4] ? ', le ventre creux, pour son grenier' : ''}.`,
  [ON.help]: (s, a) => `${s1(a[3], 'homme')} ${of(a[1])} ${a[3] > 1 ? 'partent' : 'part'} au secours ${of(a[2])}.`,
  [ON.siege]: (s, a) => `L'ost ${of(a[1])} campe devant les murs ${of(a[2])}. Plus rien n'y entre, plus personne n'en sort.`,
  [ON.won]: (s, a) => `On s'est battu ${a[4] >= 0 ? 'près ' + of(a[4]) : 'en rase campagne'} : l'ost ${of(a[1])} a eu le dessus sur celui ${of(a[2])}${a[3] ? `, qui laisse ${s1(a[3], 'homme')} à terre` : ''}.`,
  [ON.fallen]: (s, a) => `${nm(a[2])} ${vb(a[2], 'est tombé', 'sont tombés')} aux mains ${of(a[1])}. ${['On a ouvert les portes, et personne n\'est mort pour rien.', 'Le vainqueur s\'est servi, puis il a laissé une garnison.', 'Ils ont pillé, et des toits ont brûlé.'][a[3]]}`,
  [ON.freed]: (s, a) => `${nm(a[2])} ${vb(a[2], 'est libre', 'sont libres')}${a[1] !== a[2] ? ` : l'ost ${of(a[1])} en a chassé l'occupant` : ' : ses gens ont chassé la garnison'}.`,
  [ON.lift]: (s, a) => `L'ost ${of(a[1])} a levé le siège ${of(a[2])}. Il rentre le ventre creux.`,
  [ON.repelled]: (s, a) => `L'assaut contre ${nm(a[2])} a échoué. Ceux ${of(a[1])} sont repartis en portant leurs blessés.`,
  [ON.rise]: (s, a) => `${nm(a[2])} ${vb(a[2], 's\'est soulevé', 'se sont soulevés')} contre la garnison ${of(a[1])}.`,
  [ON.betrayed]: (s, a) => `Quelqu'un a ouvert la porte ${of(a[2])} en pleine nuit, et l'ost ${of(a[1])} est entré par là${a[3] >= 0 && a[3] !== s.playerIdx ? `. On nomme ${first(s, a[3])}` : ''}.`,
  [ON.taken]: (s, a) => `${s1(a[3], 'homme')} ${of(a[2])} ${a[3] > 1 ? 'sont prisonniers' : 'est prisonnier'} ${at(a[1])}. On en demande rançon.`,
  [ON.left]: (s, a) => `La garnison ${of(a[1])} a quitté ${nm(a[2])}.`
});

// Un fait d'armes devient une nouvelle, là où il s'est passé et chez ceux qu'il touche.
const NEWS = {
  raise: (s, e) => [[e.q === 1 ? ON.help : ON.raise, [e.town, e.to, e.n, e.dry ? 1 : 0], e.town, 1]], siege: (s, e) => [[ON.siege, [e.town, e.to], e.to, 2]], fallen: (s, e) => [[ON.fallen, [e.town, e.to, e.how], e.to, 2], [ON.fallen, [e.town, e.to, e.how], e.town, 2]],
  won: (s, e) => { const p = e.at !== undefined && e.at !== e.town ? e.at : nearTown(e.x, e.y); return e.n || e.big ? [[ON.won, [e.town, e.to, e.n, p], p, 1 + (e.big | 0)]] : []; }, freedtown: (s, e) => [[ON.freed, [e.town, e.to], e.to, 2]], lift: (s, e) => [[ON.lift, [e.town, e.to], e.to, 1]], repelled: (s, e) => [[ON.repelled, [e.town, e.to], e.to, 2]],
  rise: (s, e) => [[ON.rise, [e.town, e.to], e.to, 2]], betrayed: (s, e) => [[ON.betrayed, [e.town, e.to, e.idx ?? -1], e.to, 2]], taken: (s, e) => [[ON.taken, [e.town, e.from, e.n], e.town, 1], [ON.taken, [e.town, e.from, e.n], e.from, 1]], left: (s, e) => [[ON.left, [e.town, e.to], e.to, 1]]
};
export function ostNews(s, e) { const f = NEWS[e.k], L = f ? f(s, e) : []; for (const [c, a, p, lv] of L) herald(s, c, a, p, lv); return L.length; }

const H = {}, nigh = (s, x, y, r) => { if (s.playerIdx < 0 || x === undefined) return false; getNpc(s, s.playerIdx, H); return Math.abs(H.gridX - x) <= r && Math.abs(H.gridY - y) <= r; }, by = (s, ...L) => L.some((id) => T(id) && nigh(s, T(id).x, T(id).y, T(id).r + 24)), near = (s, i) => { if (!(i >= 0)) return false; const n = getNpc(s, i, {}); return nigh(s, n.gridX, n.gridY, 24); };
const mine = (s, e) => { const h = s.playerIdx >= 0 && s.ext[s.playerIdx], R = ostAt(s) && ostAt(s).hr; return !!h && !!R && (R.t === e.town || R.t === e.to); };
const SEE = {
  raise: (s, e) => (by(s, e.town) ? `${nm(e.town)} ${vb(e.town, 'lève', 'lèvent')} un ost ${e.q === 1 || versus(s, e.town, e.to) < 0 ? `au secours ${of(e.to)}` : e.dry ? `contre ${nm(e.to)}, le ventre creux : c'est au grenier qu'on en veut` : `contre ${nm(e.to)}`}. Départ à l'aube.` : ''), depart: (s, e) => (by(s, e.town) || mine(s, e) ? `L'ost ${of(e.town)} se met en route : ${s1(e.n, 'homme')}.` : ''),
  battle: (s, e) => (nigh(s, e.x, e.y, 30) || mine(s, e) ? `Bataille : ${nm(e.town)} contre ${nm(e.to)} !` : ''), won: (s, e) => (nigh(s, e.x, e.y, 34) || mine(s, e) ? `Ceux ${of(e.to)} tournent le dos. ${nm(e.town)} ${vb(e.town, 'l\'emporte', 'l\'emportent')}.` : ''), chief: (s, e) => (near(s, e.idx) ? `${first(s, e.idx)} est tombé. Les siens hésitent.` : ''),
  siege: (s, e) => (by(s, e.to) || mine(s, e) ? `L'ost ${of(e.town)} met le siège devant ${nm(e.to)}.` : ''), fell: (s, e) => (nigh(s, e.x, e.y, 24) ? 'Ils abattent un arbre pour en faire un bélier.' : ''), ram: (s, e) => (nigh(s, e.x, e.y, 30) || mine(s, e) ? 'Le bélier est prêt.' : ''), sortie: (s, e) => (nigh(s, e.x, e.y, 34) || mine(s, e) ? `Sortie ! Les assiégés sont dans le camp !` : ''),
  storm: (s, e) => (by(s, e.to) || nigh(s, e.x, e.y, 34) || mine(s, e) ? `L'assaut est donné contre ${nm(e.to)}.` : ''), betrayed: (s, e) => (by(s, e.to) || mine(s, e) ? `La porte ${of(e.to)} est ouverte ! ${versus(s, e.town, e.to) < 0 ? 'Les libérateurs' : 'Les assiégeants'} entrent.` : ''), breach: (s, e) => (nigh(s, e.x, e.y, 44) ? 'La porte a cédé !' : ''), repelled: (s, e) => (nigh(s, e.x, e.y, 44) || mine(s, e) ? 'L\'assaut est repoussé.' : ''), lift: (s, e) => (by(s, e.to) || mine(s, e) ? `Le siège ${of(e.to)} est levé.` : ''),
  fallen: (s, e) => (by(s, e.to, e.town) || mine(s, e) ? `${nm(e.to)} ${vb(e.to, 'est tombé', 'sont tombés')}.` : ''), freedtown: (s, e) => (by(s, e.to) || mine(s, e) ? `${nm(e.to)} ${vb(e.to, 'est libre', 'sont libres')}.` : ''), rise: (s, e) => (by(s, e.to) ? `${nm(e.to)} ${vb(e.to, 'prend', 'prennent')} les armes contre l'occupant !` : ''), back: (s, e) => (by(s, e.town) || mine(s, e) ? `L'ost ${of(e.town)} est rentré : ${s1(e.n, 'homme')}${e.coins ? ` et ${s1(e.coins, 'cuivre')} de butin` : ''}.` : ''),
  taken: (s, e) => (near(s, e.idx) ? `${s1(e.n, 'homme')} ${of(e.from)} ${e.n > 1 ? 'sont faits prisonniers' : 'est fait prisonnier'}.` : ''), left: (s, e) => (by(s, e.to) ? `La garnison ${of(e.town)} s'en va.` : ''), free: (s, e) => `L'ost ${of(e.town)} se sépare. Tu es libre.`, pay: (s, e) => `Ta solde : ${s1(e.n, 'cuivre')}.`, share: (s, e) => `Ta part du butin : ${s1(e.n, 'cuivre')}.`, far: (s, e) => `Tu n'es plus avec l'ost ${of(e.town)}.`, desert: (s, e) => `${nm(e.town)} te ${vb(e.town, 'tient', 'tiennent')} pour un déserteur.`, traitor: (s, e) => `${nm(e.to)} ${vb(e.to, 'saura', 'sauront')} qui a levé la barre.`
};
export const OST_TOAST = Object.freeze({ ost: (s, e) => (SEE[e.k] ? SEE[e.k](s, e) : '') });

// Ce que dit un homme d'ost, un prisonnier, l'habitant d'un bourg assiégé ou occupé, quand on lui demande ce qu'il fait.
export function soldierLine(s, i) {
  const e = s.ext[i], O = ostAt(s); if (!e || !O) return ''; const c = captMe(s, i); if (c) return `Pris au combat. On me garde ${at(c[1])} tant que ${nm(c[3])} ${vb(c[3], 'n\'aura', 'n\'auront')} pas payé.`; const o = ostOf(s, i);
  if (!o) return ''; if (o.q === 2) return `On tient les murs. ${closed(T(o.t)) ? 'Tant que la porte tient, on tient.' : 'S\'ils viennent, ils nous trouveront.'}`; if (o.ph === PH.hold) return `On tient ${nm(o.to)} pour ${nm(o.t)}. ${((O.oc[o.to] || {}).r | 0) > 50 ? 'La nuit, on ne sort plus seul.' : 'Les gens baissent les yeux quand on passe.'}`;
  if (o.ph === PH.home) return o.rt || o.lost ? 'On rentre. Ne me demande pas ce qui s\'est passé là-bas.' : o.lt ? 'On rentre, et pas les mains vides.' : 'On rentre au pays.'; const f = daysLeft(o), hungry = f < 1 ? ' Le ventre vide, en plus.' : '';
  if (o.ph === PH.camp) return `${o.e >= 1 ? 'Le bélier est prêt. Il ne manque que l\'ordre.' : o.e > 0 ? 'On taille le bélier. Après, on verra ce que vaut leur porte.' : `On attend qu'${vb(o.to, 'il se rende', 'ils se rendent')}.`}${hungry}`; return o.q === 1 ? `On va dégager ${nm(o.to)}. Ils tiennent encore, à ce qu'on dit.` : `On marche sur ${nm(o.to)}. ${o.mo > 60 ? 'Ils vont nous entendre arriver.' : 'J\'aimerais mieux être chez moi.'}${hungry}`;
}
function line(s, i, m) { return soldierLine(s, i) || (line.prev ? line.prev(s, i, m) : ''); }
// Dans le rang : on parle de la porte, de la route, du ventre ; à un civil, un homme d'ost ne demande pas de nouvelles de lui-même.
function ranksGossip(s, a, b, h) {
  const o = ostOf(s, a), z = (h >>> 5) % 2, out = (l, r) => ({ k: 'towns', line: l, reply: r }); if (!o || ostOf(s, b) !== o) return null;
  if (o.as || o.bt) return z ? out('Serre à gauche !', 'Je suis là ! Tiens bon !') : out('Reste près de moi.', 'Je ne te lâche pas.'); if (o.q !== 2 && daysLeft(o) < 1) return z ? out('Il reste quoi, au fond du sac ?', 'Des miettes. Et le sac.') : out('J\'ai le ventre qui cogne.', 'Bois un coup et n\'y pense plus.');
  if (o.q === 2) return z ? out('Tu vois bouger, en bas ?', 'Des feux. Toujours les mêmes.') : out('Dors, je prends ton tour.', 'Réveille-moi s\'ils viennent.'); if (o.ph === PH.camp) return z ? out('Elle est épaisse, leur porte ?', 'Du chêne. Mais le chêne, ça fend.') : out('Tu as déjà fait un siège ?', 'Attendre, avoir froid, courir. C\'est tout.');
  if (o.ph === PH.hold) return z ? out('Personne ne me rend mon salut, ici.', 'Tu leur as pris leur bourg. Tu attendais quoi ?') : out('On rentre quand ?', 'Quand on nous le dira.'); if (o.ph === PH.home) return z ? out('Première chose que tu fais en rentrant ?', 'Je dors. Deux jours.') : null; return z ? out('Tu as peur ?', 'Marche.') : out('C\'est encore loin ?', 'Quand tu verras leurs murs, tu regretteras la route.');
}
export function warGossip(s, a, b, h) {
  const O = ostAt(s), ea = s.ext[a], eb = s.ext[b]; if (O && ea && eb && (ea.ost !== undefined || eb.ost !== undefined)) return ranksGossip(s, a, b, h); if (!O || !ea || !eb || (h >>> 7) % 2 || ea.town === undefined || ea.town !== eb.town || ea.town > 99) return null; const id = ea.town, out = (l, r) => ({ k: 'towns', line: l, reply: r }), c = occOf(s, id), g = besieger(s, id), z = (h >>> 5) % 2;
  if (c) return c.r > 55 ? out('Ils ne sont que quelques-uns, la nuit.', 'Tais-toi. Pas ici.') : out(`Ceux ${of(c.b)} ont encore vidé le tronc du bourg.`, z ? 'Qu\'ils en profitent.' : 'Baisse les yeux et passe.'); if (g) return z ? out('Combien de jours de pain, à ton avis ?', 'Demande plutôt combien d\'hommes sur le mur.') : out(`On voit leurs feux, la nuit, devant la porte.`, 'Moi je ne regarde plus.');
  const o = O.L.find((x) => x.t === id && x.q !== 2 && x.ph !== PH.hold); if (o) return out(`Des nouvelles de ceux qui sont partis ${at(o.to)} ?`, o.ph === PH.camp ? 'Ils campent devant. Ça peut durer.' : 'Pas encore.'); const P = heldFrom(s, id)[0]; return P ? out(`${first(s, P[0])} est toujours prisonnier ${at(P[1])}.`, 'Et la caisse qui compte ses sous.') : null;
}
export function ostBoard(s, id) { const c = occOf(s, id), g = besieger(s, id), mk = (k, l, d, ti, seal) => ({ id: `ost:${id}:${k}`, line: l, d, ti, seal }), out = []; if (c) out.push(mk('occ', `Le bourg est sous la garde ${of(c.b)}. Couvre-feu à la nuit. Le douzième de la caisse est dû chaque jour. Qui cache une arme sera pris.`, c.d, 'Par ordre du vainqueur', '✦ sceau ' + of(c.b))); if (g && !c) out.push(mk('sg', 'Les portes restent closes. Le pain est compté. Que tous ceux qui tiennent debout montent au mur.', g.d, 'Par ordre du maire', '✦ sceau du bourg')); return out; }
export function installOstLines() {
  if (!line.on) { line.on = 1; mindLine.chain(line); } if (!cross.more.includes(warGossip)) cross.more.unshift(warGossip); if (!(boardOf.extra || {}).ost) { const b0 = boardOf.extra, f = (s, id) => (b0 ? b0(s, id) : []).concat(ostBoard(s, id)); Object.assign(f, b0, { ost: 1 }); boardOf.extra = f; }
}
