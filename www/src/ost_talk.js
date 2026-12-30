// www/src/ost_talk.js — Le héros parle à la guerre (pur, 0 DOM/Three/aléa). Crochets de interact_realm (realmChoices.more, realmChoose.more), clés r_ost_*.
// Au chef d'un ost : s'engager, demander où l'on en est, donner ses vivres, presser l'assaut ou la retraite, promettre une porte. Au maire : lever un ost,
// tenir ou rendre la place. À un prisonnier : payer sa rançon. À l'habitant d'un bourg occupé : le pousser à se soulever.
import { SETTLEMENTS } from './settlement.js';
import { townOf, townPay } from './economy.js';
import { mayorOf } from './mayor.js';
import { isFood } from './barter_need.js';
import { chiefMind } from './chief.js';
import { warsOf, sideOf } from './war.js';
import { esteem, rankIn, mayAdvise, advised, gain, purseOf } from './power_hero.js';
import { realmChoices, realmChoose } from './interact_realm.js';
import { nm, of, at, vb, cap } from './power_lines.js';
import { PH, ostAt, ostOf, ostsOf, ostById, menOf, versus, chiefIn, powerOf, bannerOf } from './ost.js';
import { daysLeft } from './ost_march.js';
import { besieger, closed, council, storm, gatePv, gateMax } from './siege.js';
import { homeward } from './battle.js';
import { risen, take, occOf, rise } from './occupy.js';
import { CAPT, captMe, setFree } from './war_captives.js';
import { planOf, campaign, defend } from './ost_plan.js';
import { OH, heroWar, heroOst, enlist, quit, promise, canJoin } from './ost_hero.js';
import { soldierLine } from './ost_lines.js';
import { GATES } from './interiors.js';

const NEWS = 'news', DEAL = 'deal', NOW = 'now', s1 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`, food = (s) => { const v = (s.ext[s.playerIdx] || {}).inv || {}; let n = 0; for (const k in v) if (isFood(k)) n += v[k] | 0; return n; };
export const TALK = Object.freeze({ give: 8, plot: 9, ripe: 55, bend: 0.72 }); // vivres donnés à la fois ; colère gagnée par jour à parler tout bas ; colère d'où part un soulèvement ; ce qu'un chef écoute d'un homme de rang
const myWar = (s, id) => warsOf(s).find((w) => w[2] === 3 && sideOf(w, id)) || null, trusted = (s, o) => { const r = heroOst(s); return (r && r.id === o.id) || rankIn(s, o.t) >= 2; };

export function ostChoices(s, i, king) {
  const O = ostAt(s); if (king || !s.ext[i] || (!O && !warsOf(s).length)) return []; const out = [], add = (k, fam, label, off) => out.push(off ? { k: 'r_ost_' + k, fam, label, off } : { k: 'r_ost_' + k, fam, label }), e = s.ext[i], purse = purseOf(s), o = ostOf(s, i), c = captMe(s, i);
  if (c) { add('free', DEAL, `Je paie ta rançon (${CAPT.each} c)`, purse < CAPT.each); return out; }
  if (o) {
    const boss = chiefIn(s, o) === i, mine = heroOst(s), foe = versus(s, bannerOf(s, s.playerIdx), o.t) > 0; if (foe) return out; add('plan', NEWS, o.ph === PH.hold ? 'Vous tenez bon, ici ?' : 'Où en est-on ?'); if (!boss) return out;
    if (canJoin(s, o)) add('join', NOW, o.q === 2 ? 'Je monte au mur avec vous.' : 'Prenez-moi dans vos rangs.'); if (o.q !== 2 && food(s)) add('food', DEAL, `Prenez mes vivres (${Math.min(TALK.give, food(s))})`);
    if (o.ph === PH.camp && !o.as) { if (trusted(s, o)) { add('storm', DEAL, 'Donnez l\'assaut.'); add('lift', DEAL, 'Levez le camp, il est temps.'); } if ((heroWar(s) || {}).v === undefined && !(mine && mine.t === o.to)) add('betray', DEAL, 'Et si leur porte s\'ouvrait, cette nuit ?'); }
    if (mine && mine.id === o.id) add('quit', NOW, 'Je rentre chez moi.'); return out;
  }
  const id = e.town; if (!(id >= 0 && id < 100)) return out; const occ = occOf(s, id), g = besieger(s, id), mayor = e.job === 'mayor' && mayorOf(s, id) === i; if (occ && !e.guet) add('rise', NOW, '(Tout bas) Ils ne sont que quelques-uns.'); if (!mayor) return out;
  if (g && !occ) { add('state', NEWS, 'Combien de temps tiendrez-vous ?'); add('yield', DEAL, 'Rendez la place, tant qu\'il est temps.'); const d = ostsOf(s).find((q) => q.q === 2 && q.t === id); if (d && canJoin(s, d)) add('wall', NOW, 'Je monte au mur avec vous.'); }
  if (!g && !occ && myWar(s, id) && rankIn(s, id) >= 3 && !ostsOf(s).some((q) => q.t === id && q.ph !== PH.hold)) add('raise', DEAL, `Levez un ost, et marchons sur ${nm(foeIn(s, id))}.`); return out;
}
const foeIn = (s, id) => { const w = myWar(s, id); return w ? (sideOf(w, id) > 0 ? w[1] : w[0]) : id; };

function plan(s, o) {
  if (o.ph === PH.hold) return soldierLine(s, chiefIn(s, o)); const d = Math.floor(daysLeft(o)), b = ostsOf(s).find((q) => q.q === 2 && q.t === o.to), n = menOf(s, o).length, out = [soldierLine(s, chiefIn(s, o))]; if (o.q === 2) { const g = besieger(s, o.t); if (g) out.push(`On est ${n} au mur, ils sont ${menOf(s, g).length} dehors.`); return out.join(' '); }
  out.push(`On est ${n}, avec ${d > 0 ? s1(d, 'jour') + ' de pain' : 'plus rien à manger'}.`); if (o.ph === PH.camp && b) { const G = o.z && o.z[2] ? GATES.find((q) => q.id === o.z[2]) : null, v = G ? gatePv(s, G) / gateMax(G) : 1; out.push(`En face, ${s1(menOf(s, b).length, 'homme')} au mur${v < 1 ? `, et une porte ${v <= 0 ? 'en morceaux' : 'qui fatigue'}` : ''}.`); } return out.join(' ');
}
const feed = (s, o) => { const h = s.playerIdx, v = { ...s.ext[h].inv }; let n = 0; for (const k of Object.keys(v)) { if (!isFood(k)) continue; const u = Math.min(v[k] | 0, TALK.give - n); if (u > 0) { v[k] -= u; if (!v[k]) delete v[k]; n += u; } } s.ext[h].inv = v; o.f = Math.round((o.f + n) * 10) / 10; return n; };

export function ostChoose(s, i, key) {
  if (!key.startsWith('r_ost_')) return null; const k = key.slice(6), e = s.ext[i] || {}, id = e.town, no = { text: 'Ce n\'est plus la question.' }, o = ostOf(s, i), news = () => { if (ostChoose.news) ostChoose.news(s); };
  if (k === 'free') { const c = captMe(s, i); if (!c || purseOf(s) < CAPT.each) return no; gain(s, -CAPT.each); townPay(s, c[1], CAPT.each); const t = c[3]; setFree(s, c, 'ransom'); esteem(s, t, 8); news(); return { text: `Tu… tu paies pour moi ? ${cap(nm(t))} ${vb(t, 'saura', 'sauront')} ton nom, je te le jure.` }; }
  if (k === 'plan') return o ? { text: plan(s, o) } : no;
  if (k === 'join' || k === 'wall') { const q = k === 'wall' ? defend(s, id) : o; if (!q || !canJoin(s, q) || !enlist(s, q)) return no; return { text: q.q === 2 ? 'Prends une pique et monte. Tu mangeras ce qu\'on mange, c\'est-à-dire peu.' : `${s1(OH.pay, 'cuivre')} le soir, la soupe, et ta part si on gagne. Reste avec nous : qui s'éloigne deux soirs de suite a déserté.` }; }
  if (k === 'quit') { const free = !o || o.ph === PH.muster || o.ph === PH.home || o.pause || !menOf(s, o).length; quit(s, free ? 0 : 1); news(); return { text: free ? 'Va. Tu as fait ta part.' : 'En pleine campagne ? Déserteur. File, avant que je change d\'avis.' }; }
  if (k === 'food') { if (!o) return no; const n = feed(s, o); if (!n) return no; if (o.gd === s.day) return { text: `${s1(n, 'ration')} de plus. Rien ne se perd, ici.` }; o.gd = s.day; o.mo = Math.min(90, o.mo + 3); const up = esteem(s, o.t, 2); return { text: `${s1(n, 'ration')} de plus. Les hommes te regardent autrement, ce soir.${up > 0 ? ' Et moi aussi.' : ''}` }; }
  if (k === 'storm' || k === 'lift') {
    if (!o || o.ph !== PH.camp || o.as || !trusted(s, o)) return no; const b = defend(s, o.to), r = b ? powerOf(s, o) / Math.max(1, powerOf(s, b)) : 9; if (o.pause) return { text: 'On parle de paix, en ce moment. On ne bouge pas.' };
    if (k === 'lift') { if (daysLeft(o) > 3 && o.mo > 45) return { text: 'Lever le camp, avec du pain plein les sacs ? Non.' }; s.events.push({ t: 'ost', k: 'lift', town: o.t, to: o.to, tick: s.tick }); homeward(s, o); news(); return { text: 'Tu as raison. On n\'aura pas cette place. Pliez tout !' }; }
    if (r < TALK.bend * 1.3) return { text: `Contre ${closed(SETTLEMENTS[o.to]) ? 'ces murs' : 'eux'}, à ${menOf(s, o).length} ? J'enverrais les miens à la mort.` }; if (s.minute < 360 || s.minute > 1140) return { text: 'Pas de nuit. Redis-le-moi au jour.' }; storm(s, o); news(); return { text: o.e >= 1 ? 'Tu as raison. Aux armes ! Le bélier en avant !' : 'Sans bélier, à la hache, alors. Aux armes !' };
  }
  if (k === 'betray') { if (!o || o.ph !== PH.camp) return no; promise(s, o); return { text: `${s1(OH.gate, 'cuivre')} si tu lèves la barre, une nuit où personne ne veille à la porte. Si tu te fais prendre, je ne t'ai jamais vu.` }; }
  if (k === 'rise') return stir(s, i, id);
  if (mayorOf(s, id) !== i) return no; const g = besieger(s, id), t = townOf(s, id);
  if (k === 'state') return g ? { text: `${t.want >= 3 ? 'On mange les semences. Quelques jours, pas plus.' : t.want >= 1 ? 'Le pain est compté.' : 'Le grenier tient encore.'} ${g.e >= 1 ? 'Leur bélier est prêt, je l\'ai vu du rempart.' : 'Ils taillent un bélier. On entend les haches.'}` } : no;
  if (k === 'yield') { if (!g) return no; const b = defend(s, id), m = chiefMind(s, id), r = powerOf(s, g) / Math.max(1, powerOf(s, b)), w = t.want + (r > 1.4 ? 2 : r > 0.9 ? 1 : 0) + (rankIn(s, id) >= 2 ? 2 : 0) - (m.war >= 3 ? 2 : 0); if (w < 3) return { text: rankIn(s, id) ? 'Pas encore. Pas tant que le mur tient.' : 'Et qui t\'envoie, toi ? Eux ?' }; esteem(s, id, -4); esteem(s, g.t, 10); take(s, g, b, 1); news(); return { text: 'Assez de morts. Ouvrez les portes. Que quelqu\'un aille leur dire.' }; }
  if (k === 'raise') { const w = myWar(s, id); if (!w || rankIn(s, id) < 3) return no; if (!mayAdvise(s, id)) return { text: 'Tu m\'as déjà conseillé ces jours-ci. Laisse-moi réfléchir.' }; const p = planOf(s, id, w, 1), q = p ? campaign(s, id, p) : null; if (!q) return { text: 'Avec quels hommes, et quel pain ? Je n\'ai pas de quoi tenir campagne.' }; advised(s, id); news(); return { text: `Soit. ${s1(p.men.length, 'homme')} partent à l'aube pour ${nm(p.to)}. Tu en réponds.` }; }
  return no;
}
// À voix basse, dans un bourg occupé : une fois par jour, la colère monte ; mûre, elle éclate.
function stir(s, i, id) {
  const c = occOf(s, id), g = c && ostById(s, c.o); if (!c || !g) return { text: 'Il n\'y a plus personne à chasser.' }; if (risen(s, id)) return { text: 'C\'est commencé. Prends une arme, ou rentre chez toi.' }; if (c.r >= TALK.ripe) { const b = rise(s, id, c, g); if (b) { enlist(s, b); esteem(s, id, 10); if (ostChoose.news) ostChoose.news(s); return { text: 'Cette nuit, alors. Non. Maintenant. Aux armes !' }; } return { text: 'Avec qui ? Les bras solides sont partis, ou enterrés.' }; }
  if (c.h === s.day) return { text: 'Pas deux fois le même jour. Ils ont des oreilles.' }; c.h = s.day; c.r = Math.min(100, c.r + TALK.plot); return { text: c.r > 40 ? 'On est de plus en plus à y penser. Reviens.' : 'Parle moins fort. Mais je t\'ai entendu.' };
}
ostChoose.news = null; // ost_tick : les nouvelles partent aussitôt
export function installOstTalk() {
  if ((realmChoices.more || {}).ost) return; const c0 = realmChoices.more, k0 = realmChoose.more, f = (s, i, king) => (c0 ? c0(s, i, king) : []).concat(ostChoices(s, i, king)), g = (s, i, k) => ostChoose(s, i, k) || (k0 ? k0(s, i, k) : null); Object.assign(f, c0, { ost: 1 }); realmChoices.more = f; realmChoose.more = g;
}
