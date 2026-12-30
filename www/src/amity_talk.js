// www/src/amity_talk.js — Le héros et l'entente des bourgs (pur, 0 DOM/Three/aléa). Dans le dialogue (interact_realm, crochets
// realmChoices.more et realmChoose.more) : le maire dit où il en est avec ses voisins, le roi ce qu'il sait de leurs querelles,
// l'habitant ce qu'on pense ici du bourg d'en face. Le héros peut porter le message d'un maire à la place de son émissaire : il va
// trouver le maire visé, lui parle (même réponse que pour un habitant, amity_rule.answerOf), revient rendre compte et touche son
// gage sur la caisse du bourg. Ce qu'on lui apprend ainsi entre dans ce qu'il sait (tidings.heroHears) : l'onglet Royaume le montre
// sous « Entre les bourgs » (realm_news.heardBrief.more).
import { getNpc, setNpc } from './state.js';
import { townWage } from './economy.js';
import { mayorOf } from './mayor.js';
import { CROWN } from './crown.js';
import { temperOf } from './crown_rule.js';
import { placeName } from './repute.js';
import { opinionOf } from './npc_bonds.js';
import { newsAt, heroHears, heroNews } from './tidings.js';
import { factLine } from './tid_say.js';
import { TIE_FR, tiesOf, tiesWith, charterOf, banned, pactOf } from './amity.js';
import { wishOf, answerOf } from './amity_rule.js';
import { ENVOY, send, missionOf, missionFrom, heard, close } from './amity_envoy.js';
import { tiesLine, envoyLines } from './amity_lines.js';

const N = {}, KIND = /^(pact|ban|fray|pw)$/, nm = placeName, of = (id) => placeName.of(id);
const WANT = { 1: 'un pacte de commerce', 2: 'un pacte d\'entraide', 4: 'la paix', 5: 'réparation', 6: 'une alliance' };
// Ce que le lieu sait de ce domaine entre dans ce que sait le héros (au plus n nouvelles, les plus fraîches d'abord).
function tell(s, place, n = 3) { let k = 0; for (const x of newsAt(s, place, 0)) if (KIND.test(x.t.k) && k < n && s.day - x.t.d <= 12) { heroHears(s, x.t.i, 'walker', place); k++; } return k; }

// Sujets à ajouter au dialogue de l'habitant i (interact_realm.realmChoices.more). king : c'est le roi.
export function amityChoices(s, i, king) {
  if (!s.w || !s.w.dpl) return []; const e = s.ext[i] || {}, me = s.playerIdx, v = missionOf(s, me), out = [];
  if (king) return [{ k: 'r_peace', fam: 'news', label: 'Sire, vos bourgs s\'entendent-ils ?' }];
  if (e.job === 'mayor' && e.town !== undefined && mayorOf(s, e.town) === i) {
    if (v && !v[6] && v[3] === e.town) out.push({ k: 'r_parley', fam: 'now', label: `Je viens de la part du maire ${of(v[2])}.` });
    if (v && v[6] && v[2] === e.town) out.push({ k: 'r_report', fam: 'now', label: `J'ai la réponse ${of(v[3])}.` });
    out.push({ k: 'r_towns', fam: 'news', label: 'Où en êtes-vous avec les bourgs voisins ?' });
    if (!v && !missionFrom(s, e.town) && opinionOf(s, i) > -10) { // il ne confie rien à qui l'a déjà trompé
      const w = wishOf(s, e.town); if (w && w.k === 'envoy') out.push({ k: 'r_envoy', fam: 'deal', label: 'Avez-vous un message à faire porter ?' }); }
  } else if (e.town !== undefined && e.town < 100 && tiesWith(s, e.town).some((x) => x.rank || x.ban || x.pact)) out.push({ k: 'r_folk', fam: 'news', label: 'Que pense-t-on des bourgs voisins, ici ?' });
  return out;
}
// Réponse au sujet k (interact_realm.realmChoose.more) : null si ce n'est pas un sujet de ce domaine.
export function amityChoose(s, i, k) {
  const e = s.ext[i] || {}, me = s.playerIdx, id = e.town, v = missionOf(s, me);
  if (k === 'r_towns') { tell(s, id); return { text: tiesLine(s, id) }; }
  if (k === 'r_folk') {
    const L = tiesWith(s, id).filter((x) => x.rank || x.ban || x.pact), w = L[0], b = L[L.length - 1]; tell(s, id, 2);
    const one = (x) => (x.ban ? `Les portes sont fermées avec ${nm(x.id)}` : x.pact ? `On a ${tiesLine.un(x.pact[2])} avec ${nm(x.id)}` : `Avec ${nm(x.id)}, on est ${TIE_FR[x.rank]}`) + tiesLine.why(x);
    return { text: !w ? 'Rien de spécial. Chacun chez soi.' : one(w) + '.' + (b && b !== w ? ' ' + one(b) + '.' : '') };
  }
  if (k === 'r_envoy') {
    const w = wishOf(s, id); if (!w || w.k !== 'envoy' || v || missionFrom(s, id)) return { text: 'Non, rien pour l\'heure. Merci.' };
    const m = send(s, id, w.to, w.kind, me); if (!m) return { text: 'Pas aujourd\'hui : il n\'y a personne à qui écrire.' };
    return { text: `Tu tombes bien. Va trouver le maire ${of(w.to)} : dis-lui que nous voulons ${WANT[w.kind]}.${m[7] ? ` Voici ${m[7]} cuivres, un présent pour lui : ne les perds pas.` : ''} Reviens me dire sa réponse d'ici ${ENVOY.days} jours, il y aura ${ENVOY.pay} cuivres pour ta peine.` };
  }
  if (k === 'r_parley') {
    if (!v || v[6] || v[3] !== id) return { text: 'De la part de qui ? Je n\'attends personne.' };
    const ok = answerOf(s, v[2], v[3], v[4]), L = envoyLines(s, v, ok); heard(s, v, me, i, ok); tell(s, id, 1);
    return { text: L[1] };
  }
  if (k === 'r_report') {
    if (!v || !v[6] || v[2] !== id) return { text: 'Je n\'attends pas de réponse.' };
    const ok = v[6] === 1; if (close(s, v, me) > 0) return { text: 'Et le présent que je t\'avais confié ? Il en manque. Voleur ! Ne remets plus les pieds chez moi.' };
    const pay = townWage(s, id, ENVOY.pay); setNpc(s, me, { copper: (getNpc(s, me, N).copper | 0) + pay });
    return { text: (ok ? 'Voilà une bonne nouvelle. Le bourg te remercie.' : 'Ils refusent ? Ils le regretteront. Tu as fait ce qu\'il fallait.') + (pay ? ` Voici tes ${pay} cuivres.` : ' La caisse est vide : je te le revaudrai.') };
  }
  if (k === 'r_peace') {
    const D = tiesOf(s), R = s.w.rk, tm = R ? temperOf(s, R) : 0, bad = []; tell(s, CROWN.seat, 4);
    for (const x of newsAt(s, CROWN.seat, 0)) if (((x.t.k === 'ban' && !x.t.a[2] && banned(s, x.t.a[0], x.t.a[1])) || x.t.k === 'fray') && (pactOf(s, x.t.a[0], x.t.a[1]) || [])[2] !== 3) { // ce qui est déjà apaisé n'est plus une querelle
      const l = factLine(s, x.t, CROWN.seat); if (l && bad.length < 2 && s.day - x.t.d <= 10) bad.push(l); }
    const c = D.c && charterOf(s, D.c[0]) ? ` ${nm(D.c[0])} tient ma charte jusqu'au jour ${D.c[1]}.` : '', mood = ['Je trancherai en juge, pas en maître.', 'Leurs querelles me coûtent : ils paieront l\'amende.', 'Qu\'ils se tiennent tranquilles, ou ma garnison s\'en chargera.', 'Je les mettrai à la même table : on ne se bat pas le ventre plein.'][tm];
    return { text: (bad.length ? `Voici ce qui est venu jusqu'à ma cour. ${bad.join(' ')} ${mood}` : `Aucune querelle n'est venue jusqu'à ma cour. ${D.p.length ? (D.p.length > 1 ? `On me dit que ${D.p.length} pactes lient mes bourgs.` : 'On me dit qu\'un pacte lie deux de mes bourgs.') : 'Mes bourgs vivent chacun pour soi.'}`) + c };
  }
  return null;
}

// Ce que le héros sait de l'entente des bourgs, pour l'onglet Royaume (realm_news.heardBrief.more) : [{ id, kind: 'p', lvl, line, at, day, heard }].
export function heardTowns(s) {
  if (!s.w || !s.w.nv) return [];
  return heroNews(s).filter((h) => KIND.test(h.t.k)).map((h) => ({ id: 'n:' + h.t.i, kind: 'p', lvl: h.t.lv, line: factLine(s, h.t, -1), at: h.t.at, day: h.t.d, heard: h.d })).filter((x) => x.line).slice(0, 10);
}
