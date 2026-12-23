// www/src/amity_lines.js — Tout ce qui se dit et s'écrit de l'entente entre bourgs (pur, 0 DOM/Three ; aléa = graine) : la phrase
// d'une nouvelle (pacte, portes fermées, rixe), ce que disent l'émissaire et le maire, les piques d'une rixe, la remarque d'un
// passant sur le bourg d'en face, le résumé qu'en fait un maire, les avis qu'il cloue, les annonces à l'écran.
import { placeName } from './repute.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { inPl } from './tid_say.js';
import { TIE_FR, WHY, tie, rankOf, tiesWith, charterOf } from './amity.js';
import { PACT_FR } from './amity_pact.js';
import { TOLL, tollOf } from './amity_trade.js';

const nm = placeName, of = (id) => placeName.of(id), both = (a, b) => `${nm(a)} et ${nm(b)}`, pick = (L, h) => L[(h >>> 0) % L.length];
const those = (id) => 'ceux ' + of(id), cap = (x) => x[0].toUpperCase() + x.slice(1);
export const WHY_FR = Object.freeze({ [WHY.trade]: 'les charrettes vont et viennent', [WHY.toll]: 'l\'octroi étrangle nos rouliers', [WHY.ban]: 'les portes sont fermées', [WHY.fray]: 'on s\'est battu',
  [WHY.pact]: 'un pacte nous lie', [WHY.envoy]: 'l\'émissaire a été bien reçu', [WHY.snub]: 'on a renvoyé notre émissaire', [WHY.lost]: 'notre émissaire n\'est jamais revenu', [WHY.ruled]: 'le roi a tranché',
  [WHY.envy]: 'ils gardent leur grain quand nous avons faim', [WHY.fed]: 'ils nous ont nourris quand le pain manquait', [WHY.feast]: 'le roi nous a mis à la même table', [WHY.hero]: 'quelqu\'un s\'est entremis', [WHY.peace]: 'la paix est faite',
  [WHY.crime]: 'on nous dépouille chez eux', [WHY.mayors]: 'c\'est affaire de maires', [WHY.old]: 'c\'est une vieille histoire', [WHY.rival]: 'deux marchés pour les mêmes rouliers' });

// Phrase d'une nouvelle de ce domaine (tid_say.factLine.more) : '' pour toute autre sorte.
export function townLine(s, t, place = -1) {
  const a = t.a || [], here = t.at >= 0 && t.at === place ? 'ici même' : t.at >= 0 ? inPl(t.at) : '';
  if (t.k === 'pact') return a[2] === 3 ? `${both(a[0], a[1])} ont juré la trêve${t.at === 0 && a[0] !== 0 && a[1] !== 0 ? ', devant le roi' : ''}.` : `${both(a[0], a[1])} ont signé un ${PACT_FR[a[2]] || 'pacte'} ${here}.`.replace(' .', '.');
  if (t.k === 'ban') return a[2] ? `${nm(a[0])} rouvre ses portes aux charrettes ${of(a[1])}.` : `${nm(a[0])} ferme ses portes aux charrettes ${of(a[1])} !`;
  if (t.k === 'fray') return `On s'est battu ${here || 'sur la route'} entre gens ${of(a[0])} et ${of(a[1])}${a[3] >= 0 ? ` : ${those(a[3])} ont eu le dessus` : ''}${a[4] ? ', la garde s\'en est mêlée' : ''}.`;
  return '';
}

// Ce que dit l'émissaire au maire, et la réponse : [réplique, réponse]. back : de retour devant son propre maire.
export function envoyLines(s, v, ok, back = 0) {
  const from = v[2], to = v[3], kind = v[4];
  if (back) return ok ? [kind === 4 ? `C'est fait : la paix est jurée avec ${nm(to)}.` : `${nm(to)} a signé. Voici le pacte.`, 'Bien. Tu as bien servi le bourg.'] : [`${nm(to)} n'a rien voulu entendre.`, 'Ils le regretteront. Rentre chez toi.'];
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
        : [[`On commerce bien avec ${nm(tb)}, ces temps-ci.`, 'Tant que les routes tiennent.'], [`Bonne route jusqu'à ${nm(tb)} !`, `Le bonjour à ${those(ta)}.`]];
  const p = pick(L, h); return { k: 'towns', line: p[0], reply: p[1] };
}

// Le maire du bourg id parle de ses voisins : une phrase par bourg qui compte, du pire au meilleur.
export function tiesLine(s, id, max = 4) {
  const L = tiesWith(s, id).filter((x) => x.rank || x.pact || x.ban), out = [];
  for (const x of L.slice(0, max)) {
    const why = WHY_FR[x.why] ? ` : ${WHY_FR[x.why]}` : '';
    out.push(x.ban ? (x.ban[0] === id ? `J'ai fermé nos portes aux charrettes ${of(x.id)}${why}.` : `${nm(x.id)} nous ferme ses portes${why}.`)
      : x.pact ? `Avec ${nm(x.id)}, un ${PACT_FR[x.pact[2]]} nous lie encore ${Math.max(1, x.pact[3] - s.day + 1)} jour(s).` : `Avec ${nm(x.id)}, nous sommes ${TIE_FR[x.rank]}${why}.`);
  }
  if (!out.length) out.push('Rien à signaler avec les voisins : chacun chez soi, et les charrettes passent.');
  const c = charterOf(s, id); if (c) out.push(c[2] === 1 ? 'Le roi nous a accordé la franchise : demi-dîme, et nos rouliers ne paient l\'octroi nulle part.' : 'Nous avons payé au roi une charte de marché : nos rouliers ne paient l\'octroi nulle part.');
  return out.join(' ');
}
// Les avis que le maire cloue au panneau du bourg (boards.boardOf.extra) : octroi, portes fermées, pactes, charte.
export function boardLines(s, id) {
  const out = [], lvl = tollOf(s, id), mk = (key, line, d) => ({ id: `px:${id}:${key}`, line, d, ti: 'Par ordre du maire', seal: '✦ sceau du bourg' });
  if (lvl) out.push(mk('toll', `Octroi : ${Math.round(TOLL.rate[lvl] * 100)} % de toute marchandise foraine, payable au relais. Francs d'octroi : les rouliers du bourg et ceux des bourgs liés par pacte.`, s.day));
  for (const x of tiesWith(s, id)) {
    if (x.ban && x.ban[0] === id) out.push(mk('ban' + x.id, `Le marché est fermé aux charrettes ${of(x.id)} jusqu'à nouvel ordre.`, x.ban[2]));
    else if (x.pact) out.push(mk('pact' + x.id, `${cap(PACT_FR[x.pact[2]])} avec ${nm(x.id)}, juré jusqu'au jour ${x.pact[3]}.`, x.pact[3] - 14));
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
  pact: (s, e) => (!by(s, e.a, e.b) ? '' : e.k === 'end' ? `Le ${PACT_FR[e.kind]} entre ${both(e.a, e.b)} a pris fin.` : e.k === 'broken' ? `Le ${PACT_FR[e.kind]} entre ${both(e.a, e.b)} est rompu.` : e.kind === 3 ? `${both(e.a, e.b)} jurent la trêve.` : `${both(e.a, e.b)} signent un ${PACT_FR[e.kind]}.`),
  ban: (s, e) => (!by(s, e.a, e.b) ? '' : e.k === 'shut' ? `${nm(e.a)} ferme ses portes aux charrettes ${of(e.b)}.` : `${nm(e.a)} rouvre ses portes aux charrettes ${of(e.b)}.`),
  charter: (s, e) => (by(s, e.town) && e.k === 'grant' ? `Le roi accorde une charte ${inPl(e.town)}.` : ''),
  envoy: (s, e) => (!by(s, e.from) ? '' : e.k === 'out' ? `Un émissaire quitte ${nm(e.from)} pour ${nm(e.to)}.` : e.k === 'lost' ? `L'émissaire ${of(e.from)} n'est jamais arrivé ${inPl(e.to)}.` : ''),
  fray: (s, e) => (e.k === 'start' ? `Rixe entre gens ${of(e.ta)} et ${of(e.tb)} !` : ''),
  toll: (s, e) => `Le roulier ${of(e.from)} paie l'octroi ${of(e.town)} : ${e.c} cuivre(s).`
});
