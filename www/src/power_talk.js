// www/src/power_talk.js — Le héros parle politique (pur, 0 DOM/Three/aléa). Crochets de interact_realm (realmChoices.more, realmChoose.more), chaînés
// après l'entente entre bourgs ; clés r_pw_*. L'habitant dit ce qui manque et pourquoi, et ce que son clan reproche au maire. L'équipe d'un camp dit
// sa grogne : on peut la payer de sa poche, plaider sa cause, ou lui trouver un meilleur patron. Le maire achète les nouvelles qu'il ignore, puis, à
// mesure qu'il fait confiance (power_hero.js), dit ce qu'il prépare, écoute sur un décret, et enfin sur la guerre, la paix, un embargo, une alliance.
// Porteur d'un message, le héros peut mentir à la place du maire : cela se découvre une fois sur deux.
import { getNpc, setNpc, hash2D } from './state.js';
import { goodPrice, townOf, GOOD_FR } from './economy.js';
import { mayorOf } from './mayor.js';
import { missionOf, missionFrom, heard, send, ENVOY } from './amity_envoy.js';
import { warm, WHY, tiesWith, townIds, tie, pactOf } from './amity.js';
import { campOf, crewOf, chiefOf, campsOf, waysTo, nameOf } from './power.js';
import { lackOf, chainLine } from './power_need.js';
import { craftOf } from './power_flow.js';
import { CAMP, goodsOf, patronOf, onStrike, gripeOf, swear, bonus } from './power_camp.js';
import { aimLine, chiefMind } from './chief.js';
import { clanOf, clansIn, gripe, sour, nudge, moodsOf, CLAN_FR } from './clans.js';
import { wants, decree, decreesOf, DEC_FR, DEC } from './decree.js';
import { embargo, embargoOf, openUp } from './econ_war.js';
import { quarrelOf, warsOf, foesOf, claim, griefOf, breakOath, W } from './war.js';
import { CAUSE_FR, makePeace, askLine, END } from './war_peace.js';
import { swearTreaty, treatyOf, alliesOf, lordOf, bound, TR } from './treaty.js';
import { hireBand, menace, takes, payPass } from './power_band.js';
import { hostageAt, freeHostage, HOST } from './hostage.js';
import { spyMe, unmask } from './spy.js';
import { esteem, rankIn, faithOf, scoops, tellMayor, mayAdvise, advised, gain, purseOf, RANK_FR } from './power_hero.js';
import { factLine } from './tid_say.js';
import { herald, PN, nm, of, at, vb, cap } from './power_lines.js';

const N = {}, HUSH = 15, NEWS = 'news', DEAL = 'deal', NOW = 'now', s1 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const seen = (s) => (s.w && s.w.pw && s.w.pw.hs) || []; // espions que le héros a percés à jour
const foeOf = (s, id) => { const q = quarrelOf(s, id); if (q) return q[0] === id ? q[1] : q[0]; const L = tiesWith(s, id).filter((x) => x.v < -25 && waysTo(id, x.id).length && !bound(s, id, x.id)).sort((a, b) => a.v - b.v); return L.length ? L[0].id : -1; };
const sworn = (s, id) => { const L = tiesWith(s, id).filter((x) => x.v < 10 && (pactOf(s, id, x.id) || (treatyOf(s, id, x.id) || [])[2] === TR.ally || lordOf(s, id) === x.id)).sort((a, b) => a.v - b.v); return L.length ? L[0].id : -1; }; // un serment qui pèse
const friendOf = (s, id) => { const L = tiesWith(s, id).filter((x) => x.v >= 10 && !bound(s, id, x.id)).sort((a, b) => b.v - a.v); return L.length && alliesOf(s, id).length < 2 ? L[0].id : -1; };
const betterFor = (s, c) => { const now = patronOf(s, c.id), k = goodsOf(c)[0]; return townIds().filter((b) => b !== now && waysTo(b, c.id).length && townOf(s, b).c >= CAMP.purse && goodPrice(s, b, k) > goodPrice(s, now, k)).sort((a, b) => goodPrice(s, b, k) - goodPrice(s, a, k))[0] ?? -1; };
const upWord = (id, up) => (up === 3 ? ' Désormais, tu es mon bras droit : ton gage t\'attendra chaque matin.' : up > 0 ? ` Désormais, je te tiens pour ${RANK_FR[up]}.` : '');

export function powerChoices(s, i, king) {
  if (!s.w || !s.w.pw || king) return []; const e = s.ext[i] || {}, out = [], add = (k, fam, label, off) => out.push(off ? { k: 'r_pw_' + k, fam, label, off } : { k: 'r_pw_' + k, fam, label }), id = e.town, purse = purseOf(s);
  if (e.spy && (spyMe(s, i) || [])[6]) ; else if (e.spy && !seen(s).includes(i)) { add('who', NEWS, 'Tu n\'as pas l\'accent d\'ici, toi.'); } else if (e.spy) add('hush', DEAL, `Paie, et je ne t'ai jamais vu (${HUSH} c).`);
  const c = campOf.man(s, i); if (c && !(patronOf(s, c.id) >= 0)) return out; if (c) { add('camp', NEWS, 'Le patron vous traite bien ?'); if (onStrike(s, c.id)) { const n = crewOf(s, c.id).length * CAMP.bonus; add('fund', DEAL, `Tenez, reprenez le travail (${n} c)`, purse < n); } if ((onStrike(s, c.id) || ((s.w.pw.cm || {})[c.id] || [])[1] >= 30) && i === chiefOf(s, c.id) && betterFor(s, c) >= 0) add('turn', DEAL, `${nm(betterFor(s, c))} ${vb(betterFor(s, c), 'vous paierait', 'vous paieraient')} mieux.`); return out; }
  if (!(id >= 0 && id < 100)) return out; const mayor = e.job === 'mayor' && mayorOf(s, id) === i;
  if (!mayor) { if (lackOf(s, id).length) add('lack', NEWS, 'De quoi manque-t-on, ici ?'); const c = clanOf(s, i); if (c >= 0 && (sour(s, id, c) || clansIn(s, id)[c].lead === i || decreesOf(s, id).length)) add('clan', NEWS, 'Que pense-t-on du maire, chez les tiens ?'); return out; }
  const v = missionOf(s, s.playerIdx), r = rankIn(s, id), foe = foeOf(s, id), q = quarrelOf(s, id), H = hostageAt(s, id)[0], camp = campsOf().find((c) => patronOf(s, c.id) === id && onStrike(s, c.id)), sp = seen(s).find((j) => { const p = spyMe(s, j); return p && p[2] === id && !p[6]; });
  if (v && !v[6] && v[3] === id) add('lie', NOW, `(Mentir) Le maire ${of(v[2])} se moque de vous.`); if (sp !== undefined) add('spy', NOW, 'Vous avez un espion dans vos murs.'); if (scoops(s, id).length) add('news', DEAL, 'J\'ai des nouvelles pour vous.');
  if (lackOf(s, id).length) add('lack', NEWS, 'De quoi manque votre bourg ?'); if (camp) add('plead', DEAL, `${cap(nameOf(s, camp.id))} : payez-les, ils reprendront.`); if (H) add('ransom', DEAL, `Rendez l'otage ${of(H[1])} (${HOST.ransom} c)`, purse < HOST.ransom); if (r >= 1) add('plan', NEWS, 'Que préparez-vous ?');
  const mail = r >= 1 && send.free(s, id); if (mail) add('carry', DEAL, `Confiez-moi votre message pour ${nm(mail[3])}.`);
  if (mayAdvise(s, id)) {
    for (const w of wants(s, id).filter((x, j, A) => A.findIndex((y) => y[2] === x[2]) === j).slice(0, 2)) add('dec' + w[0], DEAL, `Proclamez ${DEC_FR[w[0]]}.`);
    if (r >= 3) { if (foe >= 0 && !q && !foesOf(s, id).includes(foe)) { if (!quarrelOf(s, foe) && !pactOf(s, id, foe) && !missionFrom(s, id)) add('war', DEAL, `Il faut faire plier ${nm(foe)}.`); if (!embargoOf(s, id, foe)) add('cut', DEAL, `Ne vendez plus rien ${at(foe)}.`); } if (foe >= 0 && hireBand.may(s, id, foe)) add('brig', DEAL, `Payez des brigands contre ${nm(foe)}.`);
      const thug = menace(s, id)[0]; if (thug && takes(s, thug.id, 2)) add('pass', DEAL, 'Payez les brigands, que vos charrettes passent.');
      const old = sworn(s, id); if (old >= 0 && !q) add('break', DEAL, `Rompez le serment fait ${at(old)}.`); if (q && q[W.st] >= 3) add('peace', DEAL, `Faites la paix avec ${nm(foe)}.`); const f = friendOf(s, id); if (f >= 0) add('ally', DEAL, `Jurez alliance avec ${nm(f)}.`); }
  }
  return out;
}

// Ce que dit l'habitant de ce qui manque : la chaîne jusqu'à sa cause, et ce que rapporterait un sac.
function lackSay(s, id) { const L = lackOf(s, id).slice(0, 2), p = L.length ? goodPrice(s, id, L[0].k) : 0; return L.length ? L.map((x, j) => chainLine(s, id, x.k) + (!j && p > goodPrice.base(x.k) * 1.2 ? ` Qui en apporterait en tirerait ${s1(Math.round(p), 'cuivre')} la pièce.` : '')).join(' ') : 'De rien, ma foi. ' + (craftOf(s, id) >= 0 ? `On vend même au dehors : ${GOOD_FR[craftOf(s, id)]}.` : ''); }
function planSay(s, id) {
  const q0 = quarrelOf(s, id), q = q0 && q0[W.st] === 1 && q0[1] === id ? null : q0, m = aimLine(s, id), foe = q ? (q[0] === id ? q[1] : q[0]) : -1, w = wants(s, id)[0], al = alliesOf(s, id), out = [`Ce que je veux ? ${cap(m)}.`];
  if (q) out.push(q[W.st] >= 3 ? `Avec ${nm(foe)}, c'est la guerre, et ${(q[W.sc] * (q[0] === id ? 1 : -1)) > 20 ? 'nous la gagnons' : (q[W.sc] * (q[0] === id ? 1 : -1)) < -20 ? 'elle tourne mal' : 'personne ne plie'}.` : `Avec ${nm(foe)}, c'est une question de jours.`); else if (foesOf(s, id).length) out.push(`Avec ${nm(foesOf(s, id)[0])}, c'est la guerre.`); else { const f = foeOf(s, id), g = f >= 0 ? griefOf(s, id, f) : [0]; if (g[0] > 12) out.push(`Je n'oublie pas ${nm(f)} : ${CAUSE_FR[g[1]]}.`); }
  if (al.length) out.push(`${nm(al[0])} ${vb(al[0], 'est', 'sont')} avec nous.`); if (w && w[1] > 4) out.push(`Je songe à ${DEC_FR[w[0]].replace(/^le /, 'proclamer le ').replace(/^la /, 'proclamer la ').replace(/^une taxe/, 'lever une taxe').replace(/^une /, 'donner une ')}.`); return out.join(' ');
}

export function powerChoose(s, i, key) {
  if (!key.startsWith('r_pw_')) return null; const k = key.slice(5), e = s.ext[i] || {}, id = e.town, me = s.playerIdx, no = { text: 'Il n\'y a plus rien à en dire.' };
  if (k === 'who') { const p = spyMe(s, i); if (!p) return no; const P = s.w.pw; (P.hs || (P.hs = [])).unshift(i); P.hs.length = Math.min(4, P.hs.length); return { text: `De… de partout, je suis colporteur. ${cap(nm(p[1]))} ? Connais pas. Enfin, de nom. Écoute, on peut s'arranger.` }; }
  if (k === 'hush') { const p = spyMe(s, i), n = getNpc(s, i, N).copper | 0, c = Math.min(HUSH, n); if (!p || p[6]) return no; setNpc(s, i, { copper: n - c }); gain(s, c); p[6] = 1; return { text: c ? 'Tiens. Et tu ne m\'as jamais vu.' : 'Je n\'ai plus un cuivre. Par pitié, tais-toi.' }; }
  if (campOf.man(s, i)) return campSay(s, campOf.man(s, i).id, k) || no;
  if (k === 'lack') return { text: lackSay(s, id) };
  if (k === 'clan') { const c = clanOf(s, i), v = moodsOf(s, id)[c], g = gripe(s, id, c), lead = clansIn(s, id)[c].lead === i, w = wants(s, id).find((x) => x[2] === c); return { text: (v >= 65 ? `Rien à redire. ${cap(CLAN_FR[c])} ${c < 2 ? 'sont contents' : 'est content'.replace('content', c === 3 ? 'contente' : 'content')} de lui.` : g ? `${v < 30 ? 'On n\'en peut plus' : 'Ça pourrait aller mieux'} : ${g}.` : 'Il fait ce qu\'il peut.') + (lead && w ? ` S'il m'écoutait, ce serait ${DEC_FR[w[0]]}, et vite.` : '') }; }
  if (mayorOf(s, id) !== i) return no;
  if (k === 'news') { const r = tellMayor(s, id); return r.n ? { text: `${factLine(s, r.L[0], -1)} Tu en es sûr ? ${r.pay ? `Voilà ${s1(r.pay, 'cuivre')}.` : 'La caisse est vide, mais je m\'en souviendrai.'}${upWord(id, r.up)}` } : { text: 'Je le savais déjà.' }; }
  if (k === 'lie') { const v = missionOf(s, me); if (!v || v[6] || v[3] !== id) return no; heard(s, v, me, i, false); warm(s, v[2], id, -12, WHY.snub); v[9] = 1 + (hash2D(v[2] * 7 + id, s.day, s.seed ^ 0x71e) >>> 0) % 2; return { text: 'Il a dit cela ? Dis-lui que nous n\'avons plus rien à nous dire.' }; }
  if (k === 'spy') { const j = seen(s).find((x) => { const p = spyMe(s, x); return p && p[2] === id && !p[6]; }); if (j === undefined) return no; const p = spyMe(s, j); unmask(s, p, 1); s.w.pw.hs = seen(s).filter((x) => x !== j); const up = esteem(s, id, 14); return { text: `Chez moi ? Gardes ! … Il parlera, et ${nm(p[1])} ${vb(p[1], 'répondra', 'répondront')} de ça. Je te dois beaucoup.${upWord(id, up)}` }; }
  if (k === 'plead') { const c = campsOf().find((q) => patronOf(s, q.id) === id && onStrike(s, q.id)); if (!c) return no; const n = crewOf(s, c.id).length * CAMP.bonus, t = townOf(s, id); if (t.c < n || (faithOf(s, id) < 8 && chiefMind(s, id).purse > 1)) return { text: t.c < n ? 'Avec quoi ? La caisse est vide.' : 'Et tu es qui, pour me dire comment payer mes gens ?' }; settle(s, c, id); return { text: `Soit. Qu'on leur porte ${s1(n, 'cuivre')}, et qu'ils s'y remettent.${upWord(id, esteem(s, id, 6))}` }; }
  if (k === 'ransom') { const h = hostageAt(s, id)[0]; if (!h || purseOf(s) < HOST.ransom) return { text: 'Reviens avec la somme.' }; gain(s, -HOST.ransom); townOf(s, id).c += HOST.ransom; freeHostage(s, h, 1); esteem(s, h[1], 16); return { text: `Le compte y est. Il est libre. ${nm(h[1])} ${vb(h[1], 'saura', 'sauront')} qui a payé.` }; }
  if (k === 'plan') return { text: planSay(s, id) };
  if (k === 'carry') { const v = send.take(s, id), w = v && quarrelOf(s, id); return v ? { text: `Toi ? Soit, tu iras plus vite que lui. Va trouver le maire ${of(v[3])} et dis-lui : ${v[4] === 5 && w ? `nous exigeons ${askLine(s, w).replace('son autorité', 'notre autorité')}` : v[4] === 6 ? 'nous voulons une alliance' : v[4] === 4 ? 'nous voulons la paix' : 'nous voulons un pacte'}.${v[7] ? ` Voici ${s1(v[7], 'cuivre')} pour lui.` : ''} Pas un mot de plus, pas un de moins. Reviens me dire sa réponse d'ici ${ENVOY.days} jours : ${ENVOY.pay} cuivres t'attendent.` } : { text: 'Trop tard, il est déjà sur la route.' }; }
  if (!mayAdvise(s, id)) return { text: 'Pas aujourd\'hui. Laisse-moi réfléchir à ta dernière idée.' }; const r = advise(s, id, k); if (r && !r.no) advised(s, id); return r ? { text: r.text } : no; // un conseil impossible à suivre ne coûte rien
}
const settle = (s, c, t) => { bonus(s, c.id, t, crewOf(s, c.id).length * CAMP.bonus); const m = s.w.pw.cm[c.id]; m[2] = 0; m[1] = 10; herald(s, PN.settle, [c.id, patronOf(s, c.id)], patronOf(s, c.id), 0); s.events.push({ t: 'camp', k: 'settle', camp: c.id, to: patronOf(s, c.id), by: 1, tick: s.tick }); };
function campSay(s, cid, k) {
  const c = campOf(cid), t = patronOf(s, cid), g = gripeOf(s, c)[1]; if (k === 'camp') return { text: onStrike(s, cid) ? `On ne lèvera plus un outil : ${g || 'on en a assez'}. Que ${nm(t)} ${vb(t, 'paie', 'paient')} d'abord.` : g ? `On travaille pour ${nm(t)}, et ${g}. Ça finira mal.` : `On travaille pour ${nm(t)}. Rien à redire.` };
  if (k === 'fund') { const n = crewOf(s, cid).length * CAMP.bonus; if (!onStrike(s, cid) || purseOf(s) < n) return null; gain(s, -n); settle(s, c, -1); return { text: `De ta poche ? Tu es un drôle de voyageur. On s'y remet.${upWord(t, esteem(s, t, 10))}` }; }
  if (k === 'turn') { const b = betterFor(s, c); if (b < 0) return null; swear(s, cid, b, 1); esteem(s, b, 10); esteem(s, t, -15); return { text: `${nm(b)} ? ${vb(b, 'Si le bourg paie', 'S\'ils paient')} mieux, on n'est mariés avec personne. Marché conclu.` }; } return null;
}
// Le conseil du héros est suivi, si le maire y trouve son compte.
function advise(s, id, k) {
  const m = chiefMind(s, id), foe = foeOf(s, id), q = quarrelOf(s, id);
  if (k.startsWith('dec')) { const d = +k.slice(3); if (!DEC_FR[d]) return null; decree(s, id, d, 9); esteem(s, id, 3); return { text: d === DEC.feast ? 'Une fête ! Oui. Qu\'on roule les tonneaux sur la place.' : `Tu as raison. ${cap(DEC_FR[d])} : qu'on le cloue au panneau dès ce soir.` }; }
  if (k === 'war') { if (foe < 0 || q) return null; const [g, why] = griefOf(s, id, foe); if (m.war < 1 && g < 25) return { text: 'Du sang pour ça ? Non. Trouve-moi autre chose.' }; return claim(s, id, foe, why || 1) ? { text: `Tu dis tout haut ce que je pense. Un messager part ce soir ${at(foe)} : qu'ils réparent, ou qu'ils se préparent.` } : { text: 'Je n\'ai personne à envoyer aujourd\'hui.', no: 1 }; }
  if (k === 'brig') { if (m.word >= 3) return { text: 'Je ne traite pas avec des coupe-jarrets. Ne me reparle jamais de ça.' }; return foe >= 0 && hireBand(s, id, foe) ? { text: `Personne ne t'a entendu dire ça. L'argent partira cette nuit, et ${nm(foe)} ${vb(foe, 'comptera', 'compteront')} ses charrettes.`.replace(/(compteront) ses/, '$1 leurs') } : { text: 'Avec quel argent ? Ces gens-là se paient d\'avance.', no: 1 }; }
  if (k === 'pass') return payPass(s, id) ? { text: 'Payer des voleurs… Enfin, le pain passera. Qu\'on leur porte la bourse.' } : { text: 'La caisse n\'y suffirait pas.', no: 1 };
  if (k === 'break') { const o = sworn(s, id); if (o < 0) return null; if (m.word >= 2) return { text: 'J\'ai juré. Ma parole vaut plus que tes conseils.' }; breakOath(s, id, o); return { text: `Un serment n'engage que ceux qui y croient. ${nm(o)} l'${vb(o, 'apprendra', 'apprendront')} bien assez tôt.` }; }
  if (k === 'cut') return foe >= 0 && embargo(s, id, foe) ? { text: `Plus un sac, plus une planche pour ${nm(foe)}. On verra combien de temps ils tiennent.` } : { text: 'On en a déjà assez fait de ce côté.', no: 1 };
  if (k === 'ally') { const f = friendOf(s, id); if (f < 0 || treatyOf(s, id, f) || tie(s, id, f) < 10) return null; swearTreaty(s, id, f, TR.ally, { at: id }); return { text: `${nm(f)} ? Leur maire a toujours été droit avec moi. Va pour l'alliance.` }; }
  if (k === 'peace') { const w = warsOf(s).find((x) => x === q); if (!w) return null; const lead = (w[0] === id ? 1 : -1) * w[W.sc]; if (lead > END.win && m.war > 1) return { text: 'La paix, quand nous gagnons ? Reviens quand ils seront à genoux.' }; makePeace(s, w); openUp(s, id, foe, false); nudge(s, id, 4, 6); return { text: `Assez de morts pour rien. J'écris à ${nm(foe)} ce soir.`.replace(/à (Les|Le) /, 'aux ').replace('aux Les', 'aux') }; }
  return null;
}
