// www/src/power_say.js — Les phrases de la guerre économique et politique (pur, 0 DOM/Three/aléa) : ce que raconte chaque nouvelle (SAY, power_lines.js),
// ce que le maire cloue au panneau (powerBoard), ce qu'une annonce montre au héros quand il est là (POWER_TOAST, ui_society.js).
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { GOOD_FR } from './economy.js';
import { personOf } from './npc_names.js';
import { roadName } from './causes.js';
import { SAY, PN, nm, of, at, cap, vb, folk } from './power_lines.js';
import { CLAN_FR } from './clans.js';
import { decreesOf, DEC, DEC_FR } from './decree.js';
import { treatiesOf, TR } from './treaty.js';
import { quarrelOf, ASK, W } from './war.js';
import { CAUSE_FR, TERM } from './war_peace.js';
import { hostageAt } from './hostage.js';
import { RANK_FR } from './power_hero.js';

const good = (k) => { const g = k < 2 ? 'grain' : GOOD_FR[k]; return k < 0 ? 'quoi que ce soit' : (/^[aeiouéèêhy]/i.test(g) && !/^hareng/.test(g) ? 'd\'' : 'de ') + g; }, s1 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`, those = (id) => `ceux ${of(id)}`;
const SOME = ['du grain', 'du pain', 'de la viande', 'du poisson', 'de la bière', 'du bois', 'des planches', 'du minerai', 'du fer', 'des outils', 'des étoffes ou des peaux', 'des cueillettes ou des laitages', 'du charbon'], some = (k) => (k < 0 ? 'quoi que ce soit' : SOME[k < 2 ? 0 : k]);
const first = (s, i) => (i >= 0 && s.ext[i] ? personOf(s, i).first : 'quelqu\'un');
const ask = (a, b, k, n) => `${nm(a)} ${k === ASK.camp ? vb(a, 'réclame', 'réclament') + ' ' + at(b) : vb(a, 'exige', 'exigent') + ' ' + of(b)} ${k === ASK.coins ? s1(n, 'cuivre') : k === ASK.open ? `que portes et routes ${vb(a, 'lui', 'leur')} soient rouvertes` : k === ASK.camp ? folk(n) : `${vb(b, 'qu\'on', 'qu\'ils')} ${vb(a, 'lui', 'leur')} ${vb(b, 'obéisse', 'obéissent')}`}`;
Object.assign(SAY, {
  [PN.decree]: (s, a) => `Le maire ${of(a[1])} proclame ${DEC_FR[a[2]]}${a[3] >= 0 && a[3] < 5 ? `, pour contenter ${CLAN_FR[a[3]]}` : ''}.`,
  [PN.embargo]: (s, a) => `${nm(a[1])} ne ${vb(a[1], 'vend', 'vendent')} plus ${a[3] < 0 ? 'rien' : good(a[3])} ${at(a[2])}.`,
  [PN.open]: (s, a) => `${nm(a[1])} ${vb(a[1], 'vend', 'vendent')} de nouveau ${at(a[2])}.`,
  [PN.block]: (s, a) => `Des hommes ${of(a[1])} barrent ${roadName(a[3])} : la moitié de ce qui va ${at(a[2])} y reste.`,
  [PN.raid]: (s, a) => `Les rouliers ${of(a[1])} ont raflé ${a[3] < 2 ? 'le grain' : a[3] === 5 ? 'le bois' : 'les outils'} ${of(a[2])}, au prix fort. Il n'en reste guère.`,
  [PN.brig]: (s, a) => `Des brigands tiennent ${roadName(a[3])}, et c'est la caisse ${of(a[1])} qui les paie, contre ${nm(a[2])}.`,
  [PN.turn]: (s, a) => `La bande que payai${vb(a[2], 't', 'ent')} ${nm(a[2])} a trouvé mieux : elle est maintenant à la solde ${of(a[1])}.`,
  [PN.forged]: (s, a) => `La caisse ${of(a[1])} est pleine de fausse monnaie : ${s1(a[3], 'cuivre')} qui ne valent rien. On regarde du côté ${of(a[2])}.`,
  [PN.claim]: (s, a) => `${ask(a[1], a[2], a[3], a[4])}. La cause : ${CAUSE_FR[a[5]] || 'une vieille querelle'}.`,
  [PN.ultimatum]: (s, a) => `${nm(a[2])} ${vb(a[2], 'a refusé', 'ont refusé')} net. ${nm(a[1])} ${vb(a[1], 'donne', 'donnent')} jusqu'au jour ${a[3]} avant la guerre.`,
  [PN.yield]: (s, a) => `${nm(a[1])} ${vb(a[1], 'a cédé', 'ont cédé')} devant ${nm(a[2])}${a[3] === ASK.coins ? ` : ${s1(a[4], 'cuivre')} de réparation` : ''}.`,
  [PN.war]: (s, a) => `C'est la guerre entre ${nm(a[1])} et ${nm(a[2])}. La cause : ${CAUSE_FR[a[3]] || 'une vieille querelle'}.`,
  [PN.side]: (s, a) => `${nm(a[1])} ${vb(a[1], 'prend', 'prennent')} les armes aux côtés ${of(a[2])}, contre ${nm(a[3])}.`,
  [PN.march]: (s, a) => `${nm(a[1])} n'en ${vb(a[1], 'peut', 'peuvent')} plus : un messager est parti demander la paix ${at(a[2])}.`,
  [PN.peace]: (s, a) => `La paix est faite entre ${nm(a[1])} et ${nm(a[2])}. ${a[3] === TERM.white ? 'Personne n\'a gagné.' : a[3] === TERM.camp ? `${cap(folk(a[6]))} travailleront pour ${nm(a[4])}.` : a[3] === TERM.vassal ? `${nm(a[5])} ${vb(a[5], 'obéit', 'obéissent')} désormais au maire ${of(a[4])}.` : `${nm(a[5])} ${vb(a[5], 'paiera', 'paieront')} ${s1(a[6], 'cuivre')} par jour.`}`,
  [PN.king]: (s, a) => (a[3] === 2 ? `Le roi a choisi son camp : ${nm(a[1])}, contre ${nm(a[2])}.` : `Le roi a imposé la paix entre ${nm(a[1])} et ${nm(a[2])}${a[3] === 1 ? ', et s\'est payé sur les deux' : a[3] === 3 ? ', à sa propre table' : ''}.`),
  [PN.ally]: (s, a) => `${nm(a[1])} et ${nm(a[2])} ont juré alliance : qui touche à l'un aura affaire aux deux.`,
  [PN.vassal]: (s, a) => `${nm(a[2])} ${vb(a[2], 'a juré', 'ont juré')} obéissance ${at(a[1])}.`, [PN.tribute]: (s, a) => `${nm(a[2])} ${vb(a[2], 'paie', 'paient')} tribut ${at(a[1])}, ${s1(a[3], 'cuivre')} par jour.`,
  [PN.unpaid]: (s, a) => `${nm(a[1])} ne ${vb(a[1], 'paie', 'paient')} plus son tribut ${at(a[2])}. On en reparlera.`.replace(/(paient plus) son/, '$1 leur'),
  [PN.perjury]: (s, a) => `Le maire ${of(a[1])} avait juré, et il a trahi ${nm(a[2])}. Sa parole ne vaut plus rien.`,
  [PN.hostage]: (s, a) => `${first(s, a[3])}, ${of(a[1])}, vit ${at(a[2])} en otage.`, [PN.freed]: (s, a) => `${nm(a[2])} ${vb(a[2], 'a rendu son', 'ont rendu leur')} otage ${at(a[1])}${a[3] ? ', contre rançon' : ''}.`,
  [PN.slain]: (s, a) => `${nm(a[2])} ${vb(a[2], 'a tué', 'ont tué')} l'otage ${of(a[1])}. On n'oubliera pas.`, [PN.spy]: (s, a) => `On a pris un espion ${at(a[1])} : ${first(s, a[3])}, à la solde ${of(a[2])}.`,
  [PN.lord]: (s, a) => (a[2] >= 9 ? `${nm(a[1])} ${vb(a[1], 'a', 'ont')} un nouveau bras droit : un vagabond venu de nulle part.` : `Un vagabond a l'oreille du maire ${of(a[1])}.`)
});

// Au panneau du bourg (boards.boardOf.extra) : décrets, embargo, guerre, serments.
export function powerBoard(s, id) {
  const out = [], mk = (key, line, d) => ({ id: `pw:${id}:${key}`, line, d, ti: 'Par ordre du maire', seal: '✦ sceau du bourg' }), q = quarrelOf(s, id), P = (s.w && s.w.pw) || {};
  if (q && q[W.st] >= 3) { const foe = q[0] === id ? q[1] : q[0]; out.push(mk('war', `Nous sommes en guerre avec ${nm(foe)}. Qui commerce avec ${those(foe)} n'a plus notre confiance.`, q[W.d])); } else if (q && q[W.st] === 2) out.push(mk('ult', q[0] === id ? `${nm(q[1])} ${vb(q[1], 'a', 'ont')} jusqu'au jour ${q[W.d] + 5} pour réparer. Après, ce sera la guerre.` : `${nm(q[0])} ${vb(q[0], 'menace', 'menacent')} le bourg. Que chacun fasse provision.`, q[W.d]));
  for (const [k, d, by] of decreesOf(s, id)) out.push(mk('dc' + k, `${cap(DEC_FR[k])}${k === DEC.feast ? ', ce soir, pour tous' : `, jusqu'au jour ${d}`}.${by >= 0 && by < 5 ? ` ${cap(CLAN_FR[by])} l'${by > 1 ? 'a demandé' : 'ont demandé'}${/^(la|une) /.test(DEC_FR[k]) ? 'e' : ''}.` : ''}`, k === DEC.feast ? d : d - 8));
  for (const x of P.e || []) if (x[0] === id && !(q && q[W.st] >= 3)) out.push(mk('em' + x[1], `Défense de vendre ${some(x[2])} aux gens ${of(x[1])}.`, s.day)); for (const t of treatiesOf(s, id)) { const o = t[0] === id ? t[1] : t[0]; out.push(mk('tr' + o, t[2] === TR.ally ? `Alliance jurée avec ${nm(o)} : leurs ennemis sont les nôtres.` : t[0] === id ? `${nm(o)} nous ${vb(o, 'doit', 'doivent')} ${s1(t[4], 'cuivre')} par jour.` : `Le bourg doit ${s1(t[4], 'cuivre')} par jour ${at(o)}.`, s.day)); }
  return out;
}

// Annonces à l'écran : seulement quand le héros est dans le bourg ou à ses portes ; le reste lui arrive par les nouvelles.
const H = {}, by = (s, ...ids) => { if (s.playerIdx < 0) return false; const h = getNpc(s, s.playerIdx, H); return ids.some((id) => { const T = SETTLEMENTS[id]; return T && Math.abs(h.gridX - T.x) <= T.r + 30 && Math.abs(h.gridY - T.y) <= T.r + 30; }); };
const nigh = (s, x, y) => { if (s.playerIdx < 0) return false; const h = getNpc(s, s.playerIdx, H); return Math.abs(h.gridX - x) <= 20 && Math.abs(h.gridY - y) <= 20; };
export const POWER_TOAST = Object.freeze({
  decree: (s, e) => (by(s, e.town) ? `Le maire ${of(e.town)} proclame ${DEC_FR[DEC[e.k]]}.` : ''), clan: (s, e) => (by(s, e.town) ? `${cap(CLAN_FR[e.clan])} ${of(e.town)} n'en ${e.clan < 2 ? 'peuvent plus de leur' : 'peut plus de son'} maire.` : ''),
  embargo: (s, e) => (!by(s, e.from) ? '' : e.k === 'set' ? SAY[PN.embargo](s, [0, e.from, e.town, e.good]) : SAY[PN.open](s, [0, e.from, e.town])), barrage: (s, e) => (e.k === 'seize' ? (nigh(s, e.x, e.y) ? `Au barrage, ${those(e.from)} saisissent la moitié d'un chargement.` : '') : by(s, e.from) && e.k === 'set' ? SAY[PN.block](s, [0, e.from, e.town, e.r]) : ''),
  corner: (s, e) => (!by(s, e.town) ? '' : e.k === 'forged' ? `La caisse ${of(e.town)} est pleine de fausse monnaie.` : e.k === 'buy' ? `Les rouliers ${of(e.from)} raflent ${e.good < 2 ? 'le grain' : e.good === 5 ? 'le bois' : 'les outils'} ${of(e.town)}.` : ''),
  brig: (s, e) => (e.k === 'pass' && !e.hero && by(s, e.town) ? `${nm(e.town)} ${vb(e.town, 'paie', 'paient')} des brigands pour que les charrettes passent.` : ''), claim: (s, e) => (!by(s, e.k === 'sent' || e.k === 'bluff' ? e.from : e.town) ? '' : e.k === 'truce' ? `${nm(e.from)} et ${nm(e.town)} ont fait la trêve avant le terme.` : e.k === 'sent' ? `${ask(e.from, e.town, e.ask, e.n)}.` : e.k === 'refused' ? `${nm(e.town)} ${vb(e.town, 'refuse', 'refusent')}. Cinq jours avant la guerre.` : e.k === 'bluff' ? `${nm(e.from)} ${vb(e.from, 'renonce', 'renoncent')} à la guerre.` : `${nm(e.town)} ${vb(e.town, 'cède', 'cèdent')}.`),
  war: (s, e) => (e.k === 'start' ? (by(s, e.a, e.b) ? `C'est la guerre entre ${nm(e.a)} et ${nm(e.b)}.` : '') : e.k === 'end' ? (by(s, e.a, e.b) ? `La paix est faite entre ${nm(e.a)} et ${nm(e.b)}.` : '') : e.k === 'levy' && by(s, e.town) ? `${s1(e.n, 'habitant')} ${of(e.town)} ${e.n > 1 ? 'prennent' : 'prend'} une pique.` : ''),
  hostage: (s, e) => (!by(s, e.town, e.from) ? '' : e.k === 'taken' ? `Un otage ${of(e.from)} arrive ${at(e.town)}.` : e.k === 'freed' ? `L'otage ${of(e.from)} rentre chez lui.` : `L'otage ${of(e.from)} est mort ${at(e.town)}.`), spy: (s, e) => (e.k === 'caught' && by(s, e.town) ? `On a pris un espion ${of(e.from)}.` : ''),
  camp: (s, e) => (e.k === 'strike' && by(s, e.to) ? SAY[PN.strike](s, [0, e.camp, e.to]) : e.k === 'settle' && (e.by || by(s, e.to)) ? SAY[PN.settle](s, [0, e.camp, e.to]) : ''),
  lord: (s, e) => (e.k === 'trade' ? `${nm(e.town)} ${vb(e.town, 'saura', 'sauront')} que tu commerces avec l'ennemi.` : e.k === 'lie' ? `${nm(e.town)} ${vb(e.town, 'a appris', 'ont appris')} ton mensonge.` : e.k === 'down' && !by(s, e.town) ? '' : e.k === 'up' ? `Tu es maintenant ${RANK_FR[e.rank]} ${at(e.town)}.` : `Le maire ${of(e.town)} te fait moins confiance.`)
});
export const hostLine = (s, id) => { const h = hostageAt(s, id)[0]; return h ? `${first(s, h[0])}, ${of(h[1])}, loge ici en gage` : ''; };
