// www/src/amity_lines.js — Tout ce qui se dit et s'écrit de l'entente entre bourgs (pur, 0 DOM/Three ; aléa = graine) : la phrase
// d'une nouvelle (pacte, portes fermées, rixe), ce que disent l'émissaire et le maire, les piques d'une rixe, la remarque d'un
// passant sur le bourg d'en face, le résumé qu'en fait un maire, les avis qu'il cloue, les annonces à l'écran.
import { placeName } from './repute.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { inPl } from './tid_say.js';
import { TIE_FR, WHY, tie, rankOf, tiesWith, charterOf, banned } from './amity.js';
import { PACT_FR } from './amity_pact.js';
import { TOLL, tollOf } from './amity_trade.js';

const nm = placeName, of = (id) => placeName.of(id), both = (a, b) => `${nm(a)} et ${nm(b)}`, pick = (L, h) => L[(h >>> 0) % L.length];
const those = (id) => 'ceux ' + of(id), cap = (x) => x[0].toUpperCase() + x.slice(1), vb = (id, one, many) => (/^Les /.test(nm(id)) ? many : one), s1 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`; // « Les Cendres » s'accorde au pluriel
const un = (k) => (k === 3 ? 'une ' : 'un ') + (PACT_FR[k] || 'pacte'), le = (k) => (k === 3 ? 'La ' : 'Le ') + (PACT_FR[k] || 'pacte'), e3 = (k) => (k === 3 ? 'e' : '');
// La cause d'une entente, rangée par paire : elle se dit donc de la même façon des deux côtés.
export const WHY_FR = Object.freeze({ [WHY.trade]: 'les charrettes vont et viennent', [WHY.toll]: 'l\'octroi étrangle les rouliers', [WHY.ban]: 'les portes sont fermées', [WHY.fray]: 'on s\'est battu',
  [WHY.pact]: 'un pacte nous lie', [WHY.envoy]: 'l\'émissaire a été bien reçu', [WHY.snub]: 'un émissaire a été renvoyé', [WHY.lost]: 'un émissaire n\'est jamais revenu', [WHY.ruled]: 'le roi a tranché',
  [WHY.envy]: 'l\'un garde son grain quand l\'autre a faim', [WHY.fed]: 'le pain a été partagé quand il manquait', [WHY.feast]: 'le roi nous a mis à la même table', [WHY.hero]: 'quelqu\'un s\'est entremis', [WHY.peace]: 'la paix est faite',
  [WHY.crime]: 'il y a eu des vols et du sang entre nos gens', [WHY.mayors]: 'c\'est affaire de maires', [WHY.old]: 'c\'est une vieille histoire', [WHY.rival]: 'deux marchés pour les mêmes rouliers',
  [WHY.embargo]: 'on nous refuse ce qu\'il nous faut', [WHY.war]: 'la guerre est passée par là', [WHY.oath]: 'une parole a été trahie', [WHY.plot]: 'on a pris leur homme à fouiner chez nous', [WHY.thug]: 'des brigands ont été payés pour tenir la route' });
const GOOD = [WHY.trade, WHY.envoy, WHY.fed, WHY.feast, WHY.hero, WHY.peace], BAD = [WHY.toll, WHY.fray, WHY.snub, WHY.lost, WHY.envy, WHY.crime, WHY.rival, WHY.embargo, WHY.war, WHY.oath, WHY.plot, WHY.thug];
// Ce qui explique le lien x (amity.tiesWith) : '' quand la cause ne va pas avec ce que l'on vient de dire (fâchés « car la paix est faite »).
const whyOf = (x) => { const w = x.why, bad = x.rank < 0 || !!x.ban; return !WHY_FR[w] || w === WHY.ban || w === WHY.pact || (bad && GOOD.includes(w)) || (!bad && x.rank > 0 && BAD.includes(w)) ? '' : ' : ' + WHY_FR[w]; };

// Phrase d'une nouvelle de ce domaine (tid_say.factLine.more) : '' pour toute autre sorte.
export function townLine(s, t, place = -1) {
  const a = t.a || [], here = t.at >= 0 && t.at === place ? 'ici même' : t.at >= 0 ? inPl(t.at) : '';
  if (t.k === 'pact') return a[2] === 3 ? `${both(a[0], a[1])} ont juré la trêve${t.at === 0 && a[0] !== 0 && a[1] !== 0 ? ', devant le roi' : ''}.` : `${both(a[0], a[1])} ont signé ${un(a[2])} ${here}.`.replace(' .', '.');
  if (t.k === 'ban') return (a[2] || ((place === a[0] || place === a[1]) && !banned(s, a[0], a[1])) ? `${nm(a[0])} ${vb(a[0], 'a rouvert ses', 'ont rouvert leurs')}` : `${nm(a[0])} ${vb(a[0], 'a fermé ses', 'ont fermé leurs')}`) + ` portes aux charrettes ${of(a[1])}.`; // chez eux, on sait si c'est encore vrai ; ailleurs, on dit ce qu'on a appris
  if (t.k === 'fray') return `On s'est battu ${here || 'sur la route'} entre gens ${of(a[0])} et ${of(a[1])}${a[3] >= 0 ? ` : ${those(a[3])} ont eu le dessus` : ''}${a[4] ? ', la garde s\'en est mêlée' : ''}.`;
  return '';
}

// Ce que dit l'émissaire au maire, et la réponse : [réplique, réponse]. back : de retour devant son propre maire.
export function envoyLines(s, v, ok, back = 0) {
  const from = v[2], to = v[3], kind = v[4];
  if (back && v[6] === 3) return ['Je n\'ai pas pu voir leur maire.', 'Tant pis. Nous réessaierons.'];
  const q = envoyLines.more ? envoyLines.more(s, v, ok, back) : null; if (q) return q; // exigence, alliance (war_peace.js)
  if (back) return ok ? [kind === 4 ? `C'est fait : la paix est jurée avec ${nm(to)}.` : `${nm(to)} ${vb(to, 'a', 'ont')} signé. Voici le pacte.`, 'Bien. Tu as bien servi le bourg.'] : [`${nm(to)} ${vb(to, 'n\'a', 'n\'ont')} rien voulu entendre.`, 'Ils le regretteront. Rentre chez toi.'];
  const ask = kind === 4 ? `Je viens ${of(from)}. Mon maire veut la paix entre nos bourgs.` : kind === 2 ? `Je viens ${of(from)}. Mon maire propose que nos bourgs s'entraident, grain et bois, quand l'un manquera.` : `Je viens ${of(from)}. Mon maire propose un pacte : plus d'octroi entre nos rouliers.`;
  const yes = kind === 4 ? 'Assez de querelles. Dis-lui que la trêve est jurée.' : kind === 2 ? 'Entre amis, cela va de soi. Topons là.' : 'Nos rouliers y gagneront autant que les vôtres. Signons.';
  const no = kind === 4 ? `Après ce que ${those(from)} nous ont fait ? Qu'il garde sa paix.` : `Nous n'avons rien à signer avec ${nm(from)}. Bonne route.`;
  return [ask, ok ? yes : no];
}

// Piques d'une rixe entre gens de deux bourgs : k = 'open' (celui qui cherche), 'back' (l'autre), 'won', 'yield', 'guard', 'crowd'.
export function jeer(s, k, ta, tb, h = 0) {
  const A = { open: [`Tiens, voilà ${those(tb)}. Ça empeste jusqu'ici.`, `Retourne donc chez ${those(tb)}, toi.`, `Vous autres ${of(tb)}, vous nous volez à l'octroi et vous venez boire chez nous ?`, `On ne veut pas de ${those(tb)} ici.`],
    back: [`Répète un peu, pour voir ?`, `${nm(ta)} ? Un ramassis de voleurs.`, `Viens donc me le dire de plus près.`, `Chez nous, on sait recevoir. Pas comme ${those(ta)}.`],
    won: [`Et dis-le aux tiens !`, `Voilà pour ${nm(tb)}.`, `Ça t'apprendra à venir fanfaronner ici.`], yield: [`C'est bon… c'est bon, j'ai mon compte.`, `Assez ! Je m'en vais.`, `Vous me le paierez, ${those(ta)}.`],
    guard: [`Assez ! Séparez-vous, ou c'est la geôle pour les deux.`, `Halte ! On ne se bat pas dans ce bourg.`], crowd: [`On se bat ! ${cap(those(ta))} contre ${those(tb)} !`, `Une rixe ! Venez voir !`] };
  return pick(A[k] || A.open, h);
}
// Ce qu'un passant glisse à un autre sur le bourg d'en face quand ils n'ont rien d'autre à se dire (npc_cross.cross.more).
export function crossLine(s, ta, tb, h = 0) {
  const r = rankOf(tie(s, ta, tb)); if (!r) return null;
  const L = r <= -2 ? [[`Ne me parle pas de ${nm(tb)}.`, `Et moi, tu crois que j'aime ${nm(ta)} ?`], [`${nm(tb)}… on ne se salue même plus.`, 'À qui la faute ?']]
    : r < 0 ? [[`Entre ${nm(ta)} et ${nm(tb)}, ça grince, à ce qu'on dit.`, 'Ça grince, oui. Passe ton chemin.'], [`Vos rouliers se plaignent de chez nous, paraît-il.`, 'Ils ont de quoi.']]
      : r > 1 ? [[`Un ami ${of(tb)} est chez lui chez nous.`, `Et ${those(ta)} chez nous. Bonne journée !`], [`Nos bourgs se tiennent, et c'est tant mieux.`, 'Par les temps qui courent, oui.']]
        : [[`On commerce bien avec ${nm(tb)}, ces temps-ci.`, 'Tant que les routes tiennent.'], [`Bonne route jusqu'${inPl(tb)} !`, `Le bonjour à ${those(ta)}.`]];
  const p = pick(L, h); return { k: 'towns', line: p[0], reply: p[1] };
}

// Le maire du bourg id parle de ses voisins : une phrase par bourg qui compte, du pire au meilleur.
export function tiesLine(s, id, max = 4) {
  const L = tiesWith(s, id).filter((x) => x.rank || x.pact || x.ban), out = [];
  for (const x of L.slice(0, max)) {
    const why = whyOf(x);
    out.push(x.ban ? (x.ban[0] === id ? `J'ai fermé nos portes aux charrettes ${of(x.id)}${why}.` : `${nm(x.id)} ${vb(x.id, 'nous ferme ses', 'nous ferment leurs')} portes${why}.`)
      : x.pact ? `Avec ${nm(x.id)}, ${un(x.pact[2])} nous lie encore ${s1(Math.max(1, x.pact[3] - s.day + 1), 'jour')}.` : `Avec ${nm(x.id)}, nous sommes ${TIE_FR[x.rank]}${why}.`);
  }
  if (!out.length) out.push('Rien à signaler avec les voisins : chacun chez soi, et les charrettes passent.');
  const c = charterOf(s, id); if (c) out.push(c[2] === 1 ? 'Le roi nous a accordé la franchise : demi-dîme, et nos rouliers ne paient l\'octroi nulle part.' : 'Nous avons payé au roi une charte de marché : nos rouliers ne paient l\'octroi nulle part.');
  return out.join(' ');
}
tiesLine.why = whyOf; tiesLine.un = un;
// Les avis que le maire cloue au panneau du bourg (boards.boardOf.extra) : octroi, portes fermées, pactes, charte.
export function boardLines(s, id) {
  const out = [], lvl = tollOf(s, id), mk = (key, line, d) => ({ id: `px:${id}:${key}`, line, d, ti: 'Par ordre du maire', seal: '✦ sceau du bourg' });
  if (lvl) out.push(mk('toll', `Octroi : ${Math.round(TOLL.rate[lvl] * 100)} % de toute marchandise foraine, payable au relais. Francs d'octroi : les rouliers du bourg et ceux des bourgs liés par pacte.`, s.day));
  for (const x of tiesWith(s, id)) {
    if (x.ban && x.ban[0] === id) out.push(mk('ban' + x.id, `Le marché est fermé aux charrettes ${of(x.id)} jusqu'à nouvel ordre.`, x.ban[2]));
    else if (x.pact) out.push(mk('pact' + x.id, `${cap(PACT_FR[x.pact[2]])} avec ${nm(x.id)}, juré${e3(x.pact[2])} jusqu'au jour ${x.pact[3]}.`, x.pact[3] - 14));
  }
  const c = charterOf(s, id); if (c) out.push(Object.assign(mk('charter', c[2] === 1 ? 'Charte de franchise : demi-dîme, et nos rouliers francs d\'octroi dans tout le royaume.' : 'Charte de marché : nos rouliers francs d\'octroi dans tout le royaume.', c[1] - 12), { ti: 'Par ordre du roi', seal: '♔ sceau royal' }));
  return out;
}

// Annonces à l'écran (ui_society.js) : événement -> phrase, '' si rien à dire.
const H = {}, by = (s, ...ids) => { // le héros se tient-il dans l'un de ces bourgs, ou à ses portes ? (une annonce ne traverse pas l'île : le reste lui arrive par les nouvelles)
  if (s.playerIdx < 0) return false; const h = getNpc(s, s.playerIdx, H);
  return ids.some((id) => { const T = SETTLEMENTS[id]; return T && Math.abs(h.gridX - T.x) <= T.r + 30 && Math.abs(h.gridY - T.y) <= T.r + 30; });
};
export const AMITY_TOAST = Object.freeze({
  pact: (s, e) => (!by(s, e.a, e.b) ? '' : e.k === 'end' ? `${le(e.kind)} entre ${both(e.a, e.b)} a pris fin.` : e.k === 'broken' ? `${le(e.kind)} entre ${both(e.a, e.b)} est rompu${e3(e.kind)}.` : e.kind === 3 ? `${both(e.a, e.b)} jurent la trêve.` : `${both(e.a, e.b)} signent ${un(e.kind)}.`),
  ban: (s, e) => (!by(s, e.a, e.b) ? '' : e.k === 'shut' ? `${nm(e.a)} ${vb(e.a, 'ferme ses', 'ferment leurs')} portes aux charrettes ${of(e.b)}.` : `${nm(e.a)} ${vb(e.a, 'rouvre ses', 'rouvrent leurs')} portes aux charrettes ${of(e.b)}.`),
  charter: (s, e) => (by(s, e.town) && e.k === 'grant' ? `Le roi accorde une charte ${inPl(e.town)}.` : ''),
  envoy: (s, e) => (!by(s, e.from) || e.idx === s.playerIdx ? '' : e.k === 'out' ? `Un émissaire quitte ${nm(e.from)} pour ${nm(e.to)}.` : e.k === 'lost' ? (e.ph ? `L'émissaire ${of(e.from)} n'est jamais revenu ${of(e.to)}.` : `L'émissaire ${of(e.from)} n'est jamais arrivé ${inPl(e.to)}.`) : ''),
  fray: (s, e) => (e.k === 'start' ? `Rixe entre gens ${of(e.ta)} et ${of(e.tb)} !` : ''),
  toll: (s, e) => `Le roulier ${of(e.from)} paie l'octroi ${of(e.town)} : ${s1(e.c, 'cuivre')}.`
});
