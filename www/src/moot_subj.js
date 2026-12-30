// www/src/moot_subj.js — De quoi parle le seigneur sur la place (pur, 0 DOM/Three/aléa) : rien d'inventé, seulement ce qui est arrivé. Le code du
// bourg qui a changé, les morts de la semaine, une calamité, le grenier qui baisse, la bande qui tient la route, un pacte ou des portes fermées,
// ce que le roi a décidé, la colère qui monte, un bienfait du héros, un jugement à venir, l'hiver. Chaque sujet : { k, w poids (6 et plus :
// on ne peut pas attendre), tone ce qu'en fait la foule ('cheer', 'boo', 'gasp', 'hush', ''), L paroles, hero : on parle de lui }.
import { SETTLEMENTS } from './settlement.js';
import { hash2D } from './state.js';
import { LAWS, PEN_FR } from './laws.js';
import { soulOf, SOUL } from './soul.js';
import { traitsOf } from './hero_traits.js';
import { townOf } from './economy.js';
import { newsAt } from './tidings.js';
import { CRISIS_FR, factLine } from './tid_say.js';
import { DEEDS, placeName } from './repute.js';
import { personOf } from './npc_names.js';
import { seasonPhase } from './climate.js';
import { mtOf, bookMoot, personIs } from './moot.js';

const KEYS = Object.keys(DEEDS), HARD = /^(hot|grim|proud|bold)$/, SOFT = /^(gentle|jovial|dreamy|pious|loyal)$/;
const LAW_SAY = { blood: 'qui verse le sang', theft: 'qui vole', brawl: 'qui se bat dans nos rues', blade: 'qui tire sa lame dans l\'enceinte', curfew: 'qui traîne dehors après dix heures du soir', stock: 'qui touche aux bêtes des autres', magic: 'qui touche à la sorcellerie', faith: 'qui blasphème' };
const PEN_SAY = ['ne sera plus inquiété', 'paiera l\'amende', 'ira en geôle', 'aura sa tête mise à prix', 'finira au bout d\'une corde'];
// Le roi, à la première personne, de ce qu'il a décidé (R.log : codes de crown.chronicle).
const KING_SAY = {
  crowned: ['cheer', 'Vous me voyez avec cette couronne pour la première fois. Je la porterai droit.'], heir_crowned: ['hush', 'Mon père est mort. Je ne vous demande pas de m\'aimer déjà. Je vous demande du temps.'],
  usurped: ['hush', 'L\'ancien roi est tombé. Ceux qui le pleurent peuvent le faire chez eux.'], tax_up: ['boo', 'La dîme monte. Je sais ce que ça vous coûte. Les soldats aussi doivent manger.'],
  tax_down: ['cheer', 'La dîme baisse. Dès aujourd\'hui.'], conceded: ['cheer', 'Les marchands ont parlé, j\'ai entendu : la dîme baisse.'], crushed: ['hush', 'La grève est finie. Son meneur a eu le temps d\'y réfléchir en cellule.'],
  coup_foiled: ['cheer', 'Ils sont venus pour le trésor. Ma garde les attendait.'], treasury_robbed: ['gasp', 'Le trésor a été pillé. Celui qui me donnera un nom ne le regrettera pas.'], rising_crushed: ['hush', 'La révolte est brisée. Je n\'en tire aucune joie.'],
  feast: ['cheer', 'Ce soir, la cour régale. Mangez : c\'est votre blé, après tout.'], aid: ['boo', 'Le trésor est à sec. Les bourgs les plus riches aideront les autres.'], relief: ['cheer', 'Des sacs de grain sont partis pour ceux qui n\'en avaient plus.'],
  aim_grow: ['cheer', 'Nous allons bâtir. Il y aura du travail pour qui a deux bras.'], aim_closed: ['', 'Plus un étranger ne s\'installera ici sans que je le sache.'], aim_purge: ['cheer', 'Les brigands ont eu assez de nos routes. Je les reprends.'],
  aim_battue: ['cheer', 'Les loups mangent nos bêtes. On ouvre les battues.'], aim_selfish: ['boo', 'La cour a ses besoins. Vous ne les comprendriez pas.'], aim_tyrant: ['hush', 'On parle beaucoup dans mon dos. Que cela cesse, ou je ferai cesser.'],
  aim_beloved: ['cheer', 'Ma porte est ouverte. Celui qui a faim, qu\'il monte au château.'], purge: ['cheer', 'Un camp de brigands est tombé. Il en reste.'], peace: ['cheer', 'Deux bourgs se déchiraient. Ils ont juré la trêve devant moi.'] };
const CARE = { drought: 'L\'eau du puits, pour boire. Rien d\'autre.', fire: 'Des seaux devant chaque porte, dès ce soir.', plague: 'Les malades restent couchés, et on leur porte la soupe.', fever: 'On fait bouillir l\'eau, et on aère.', famine: 'On partage. Celui qui cache son grain me trouvera devant sa porte.',
  wolves: 'Personne ne rentre seul à la nuit.', bandits: 'On voyage à plusieurs, et on ferme sa porte.', theft: 'Regardez qui dépense trop, ces jours-ci.', murder: 'Celui qui sait quelque chose vient me voir. Je ne dirai pas son nom.', rats: 'Sortez les chats, montez les sacs.', frost: 'Rentrez les bêtes, serrez-vous autour des feux.' };

const tag = (...a) => a.reduce((h, v) => (Math.imul(h, 31) + (v | 0)) >>> 0, 7) & 0xffff; // de quoi se souvenir qu'on en a déjà parlé, en deux octets
export function subjectsOf(s, tn, lord) {
  const T = SETTLEMENTS[tn], out = [], M = mtOf(s), R = s.w.rk, king = lord.k === 'king', i = lord.idx, tp = i >= 0 ? traitsOf(s, i).temper.k : '', hard = HARD.test(tp) || (i >= 0 && soulOf(s, i) <= SOUL.cruel), soft = !hard && SOFT.test(tp);
  const was = (M.q && M.q[tn]) || [], add = (k, w, tone, L, o = {}) => { const id = tag(k.charCodeAt(0), k.charCodeAt(1), k.length, o.u ?? (s.day / 8 | 0)); if (k === 'calm' || !was.includes(id)) out.push({ k, w, tone, id, L: L.filter(Boolean), ...o }); }, h = hash2D(tn, s.day, s.seed ^ 0x3007) >>> 0;
  const E = M.e && M.e[tn]; // le dernier édit : la loi se crie sur la place
  if (E && s.day - E[3] <= 2) { const [l, lv, was] = E, up = lv > was; add('edict', 7, up ? (lv >= 3 ? 'gasp' : 'boo') : 'cheer', [`La loi change. Désormais, ${LAW_SAY[LAWS[l]]} ${PEN_SAY[lv]}.`, up ? (hard ? 'Je ne le répéterai pas.' : 'Ça ne me plaît pas plus qu\'à vous.') : 'On a assez puni pour ça.'], { u: E[3] * 64 + l * 8 + lv }); }
  for (const it of M.L) if (it.t === tn && it.k !== 'say' && bookMoot.due(it) > bookMoot.clock(s) && it.d - s.day <= 2) { const a = personIs(s, it.a), nm = a >= 0 ? personOf(s, a).first : 'Un étranger'; add('soon', 5, it.k === 'rope' ? 'hush' : '', [it.k === 'rope' ? `${nm} sera ${a >= 0 && personOf(s, a).sex === 1 ? 'pendue' : 'pendu'} ${it.d === s.day + 1 ? 'demain' : 'bientôt'}, à huit heures. Vient qui veut.` : `${nm} sera ${a >= 0 && personOf(s, a).sex === 1 ? 'jugée' : 'jugé'} ici même ${it.d === s.day + 1 ? 'demain' : 'bientôt'}. Celui qui a quelque chose à dire le dira devant tous.`], { u: it.i }); break; }
  let dead = 0, sick = 0, deed = 0, news = 0;
  if (s.w.nv) for (const { t } of newsAt(s, tn, 0)) {
    const age = s.day - t.d, here = t.at === tn; if (age > 5) continue;
    if (t.k === 'death' && here && !dead && !t.law) { dead = 1; const n = personOf(s, t.a[0]); add('dead', 6, 'hush', [`Nous avons perdu ${n.first}.`, t.a[1] === 1 || t.a[1] === 3 ? (hard ? 'Celui qui a fait ça paiera. Je vous en donne ma parole.' : 'Que personne ne laisse sa famille seule ce soir.') : 'On ne va plus seul de ce côté-là. Compris ?'], { u: t.i }); }
    else if (t.k === 'crisis' && here && !sick && CRISIS_FR[t.a[0]]) { sick = 1; add('crisis', 7, 'gasp', [`Vous le savez déjà : ${CRISIS_FR[t.a[0]]}, chez nous.`, CARE[t.a[0]] || (hard ? 'Je ne veux voir personne les bras croisés.' : 'On s\'en sortira ensemble, comme les autres fois.')], { u: t.i }); }
    else if (t.k === 'deed' && here && !deed) { const k = KEYS[t.a[0]], good = DEEDS[k] && /^(slay_beast|slay_bandit|help|feast)$/.test(k), bad = /^(slay_civil|slay_guard|arson|sacrilege)$/.test(k); if (!good && !bad) continue; deed = 1;
      add(good ? 'thanks' : 'hunt', good ? 6 : 6, good ? 'cheer' : 'boo', [factLine(s, t, tn), good ? 'Des gens comme ça, il y a toujours une place à notre table.' : 'Ouvrez l\'œil. Et ne jouez pas les braves : appelez la garde.'], { hero: good ? 1 : -1, u: t.i }); }
    else if (t.k === 'realm' && !king && !news && t.lv >= 1) { const l = factLine(s, t, tn); if (l) { news = 1; add('realm', 3, '', ['Des nouvelles du royaume.', l], { u: t.i }); } }
  }
  if (king && R) for (const [d, code] of R.log.slice().reverse()) { const q = KING_SAY[code]; if (q && s.day - d <= 4) { const c0 = out.length; add('crown', 6, q[0], [q[1]], { u: d * 32 + code.length + code.charCodeAt(0) }); if (out.length > c0) break; } }
  const t = townOf(s, tn), pop = Math.max(1, (t && t.pop) || 12);
  if (t && t.g[0] + t.g[1] < pop * 1.5) add('hunger', 6, 'gasp', ['Le grenier est presque vide.', hard ? 'Celui que je prends à cacher son grain le mangera en geôle.' : soft ? 'J\'ouvre ma réserve. Elle n\'ira pas loin, mais elle est à vous.' : 'On se serre la ceinture jusqu\'à la prochaine charrette.']);
  else if (t && t.g[0] > pop * 9) add('plenty', 2, 'cheer', ['Le grenier est plein. Regardez-le bien : c\'est vous qui l\'avez rempli.']);
  if (t && t.c < 0) add('debt', 3, 'boo', ['La caisse du bourg est vide. Pire que vide.', 'Les travaux attendront.']);
  const G = s.w.cz && s.w.cz.g; if (G) for (const id in G) { const r = G[id]; if ((r.k !== 'band' && r.k !== 'hold') || !r.p || Math.hypot(r.p[0] - T.x, r.p[1] - T.y) > 75 + T.r) continue; add('band', 4, 'gasp', ['Des brigands tiennent la route, à une heure d\'ici.', hard ? 'Qu\'ils viennent. J\'ai encore de la corde.' : 'Ne partez pas seuls, et rentrez avant la nuit.']); break; }
  const D = s.w.dpl; if (D) { const x = (D.x || []).find((q) => q[0] === tn && s.day - q[2] <= 4); if (x) add('ban', 5, hard ? 'cheer' : 'boo', [`Nos portes sont fermées aux charrettes ${placeName.of(x[1])}.`, 'Ils savent pourquoi.'], { u: x[2] * 16 + x[1] }); const p = (D.p || []).find((q) => (q[0] === tn || q[1] === tn) && q[3] - 14 >= s.day - 4); if (p) add('pact', 5, 'cheer', [`${placeName(p[0] === tn ? p[1] : p[0])} et nous avons juré un pacte.`, 'Leurs rouliers sont chez eux ici. Traitez-les bien.'], { u: p[3] * 16 + p[0] + p[1] }); }
  const u = R && R.ur && R.ur[tn], a = u ? u[0] : 0; if (a >= 45) add('anger', 5, hard ? 'boo' : '', hard ? ['J\'entends qu\'on gronde. Je connais des noms.', 'Rentrez chez vous pendant que je le demande encore.'] : ['Je sais que vous êtes en colère. Je le serais aussi.', 'Venez me le dire en face. Ma porte ne ferme pas.']);
  const P = seasonPhase(s); if (P.toWinter > 0 && P.toWinter <= 3) add('winter', 5, '', ['L\'hiver est à nos portes.', 'Rentrez le bois maintenant. Après, il sera trop tard.']); else if (P.toSpring > 0 && P.toSpring <= 2) add('spring', 3, 'cheer', ['Encore quelques nuits, et le gel s\'en va.']);
  if (!out.length) add('calm', 1, '', [['Rien de grave cette fois. Ça fait du bien de le dire.', 'Les chemins sont calmes, le bourg aussi. Que ça dure.', 'Je n\'ai qu\'une chose à dire : vous tenez bon, et ça se voit.'][h % 3]], { u: s.day });
  return out.sort((x, y) => y.w - x.w);
}
// Ouvrir et fermer un discours, selon le rang et le caractère de qui parle.
export function framing(s, lord, tn, h) {
  const tp = traitsOf(s, lord.idx).temper.k, of = placeName.of(tn), pick = (A) => A[h % A.length], king = lord.k === 'king';
  const hi = king ? [`Gens ${of}, votre roi vous parle.`, 'Approchez. Un roi n\'aime pas crier.', 'On m\'a dit que vous vouliez me voir. Me voici.'] : HARD.test(tp) ? ['Taisez-vous. Je n\'en ai pas pour longtemps.', 'Tout le monde est là ? Bien. Écoutez.'] : SOFT.test(tp) ? ['Approchez, mes amis, approchez. Ceux du fond aussi.', 'Merci d\'avoir laissé l\'ouvrage. Je serai bref.'] : [`Gens ${of}, un peu de silence.`, 'Bon. On commence. Les retardataires demanderont aux autres.'];
  const by = king ? ['Allez. Et que chacun fasse sa part.', 'J\'ai dit. Rentrez en paix.'] : HARD.test(tp) ? ['C\'est tout. Au travail.', 'J\'ai fini. Vous savez ce que vous avez à faire.'] : SOFT.test(tp) ? ['Voilà. Prenez soin les uns des autres.', 'C\'est tout pour ce soir. Rentrez bien.'] : ['Voilà ce que j\'avais à dire.', 'C\'est tout. Ceux qui ont une question savent où me trouver.'];
  return [pick(hi), pick(by)];
}
