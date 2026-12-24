// www/src/mate_answer.js — Ce que tu réponds à une recrue qui te demande quelque chose (pur, 0 DOM/Three/aléa). Quand tu lui parles, sa
// demande est sa première phrase (npcChoose.greet) et tes réponses viennent en tête du dialogue (memoChoices.more), puis ce que son
// métier sait faire pour le groupe (mate_serve.js). Chaque réponse a un vrai effet : un morceau sort de ton sac et il le mange, il part
// chasser ou pêcher, le feu se monte, le camp se dresse et il s'endort, tu panses sa plaie de tes mains. Et chacune compte : un refus
// sec blesse le fier et fait regretter son ancien métier au déserteur (ext.pf), un repas partagé soude le groupe (squad_bonds), le
// pain donné à un affamé se souvient (memo 'help'). Le rêveur te montre son étoile ; le jovial raconte ; le pieux prie avec toi.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { mates } from './squad.js';
import { voiceChoices, voiceChoose, installMateVoice } from './mate_voice.js'; import { askHeal, stepHeal, kitFor } from './mate_heal.js'; import { bedDown, bedOf } from './mate_bed.js'; import { orderSay } from './mate_order_lines.js';
import { orderChoices, orderChoose, installMateOrders, pitch, careMate } from './mate_order.js'; // les ordres de camp : dormir, feu, soin, camper, manger
import { traitsOf } from './hero_traits.js';
import { useItem } from './inventory.js'; import { isSkin, sipFrom, SKIN } from './surv_items.js';
import { itemName } from './interact_env.js';
import { cohAdd } from './squad_bonds.js';
import { remember } from './memo.js';
import { waitState } from './camp_set.js'; import { askFire } from './mate_fire.js'; import { placeCampfire } from './camp.js'; import { kindle } from './deadwood.js';
import { threatNear, waterAhead } from './mate_scout.js';
import { askOf, bagOf, fetchOf, bump, close, emit, jobOf, MASK } from './mate_ask.js';
import { fireWay, lightFire, mateServices, doService } from './mate_serve.js';
import { replySay, starSay, moodOf } from './mate_ask_lines.js';
import { memoChoices } from './interact_memo.js';
import { npcChoose } from './interact_npc.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const WISE = new Set(['wary', 'sly']), FETCH = { hunt: 'Va chasser, il y a du gibier par ici.', fish: 'Va pêcher, l\'eau n\'est pas loin.', gather: 'Va cueillir, il y a des buissons.' };
const humans = (s) => [s.playerIdx, ...mates(s).filter((j) => !(getNpc(s, j, N).bitFlags & FL.BEAST))];
const lift = (s, L, d) => { for (const j of L) setNpc(s, j, { moral: Math.min(255, getNpc(s, j, N).moral + d) }); };

// Passe un objet de a à b (b le mange ou le boit aussitôt si eat).
function hand(s, a, b, k, eat = true) {
  const va = s.ext[a].inv, vb = s.ext[b].inv || (s.ext[b].inv = {}); if (!((va[k] | 0) > 0)) return false;
  va[k]--; if (!va[k]) delete va[k]; vb[k] = (vb[k] | 0) + 1;
  if (eat) useItem(s, b, k);
  s.events.push({ t: 'mate_given', idx: b, from: a, key: k, tick: s.tick });
  return true;
}
// a fait boire b à sa gourde : deux gorgées au plus (surv_items.sipFrom), la gourde reste à a (comme thirst_road.stepRoadWater).
function lend(s, a, b) {
  const n = getNpc(s, b, P); let g = 0; while (g < 2 && n.thirst > g * SKIN.gulp && sipFrom(s.ext[a].inv)) g++;
  if (g) { setNpc(s, b, { thirst: Math.max(0, n.thirst - g * SKIN.gulp) }); s.events.push({ t: 'skin_share', idx: b, from: a, tick: s.tick }); }
  return g > 0;
}

// Les réponses possibles à sa demande en cours : [{ k: 'mq:food:give', label, off }].
export function askAnswers(s, i) {
  const q = askOf(s, i); if (!q) return [];
  const me = s.playerIdx, f = bagOf(s, me), dr = bagOf(s, me, true), out = [], A = (a, label, off = false) => out.push({ k: `mq:${q.k}:${a}`, label, off });
  if (q.k === 'food') {
    A('give', f ? `Tiens, mange ça (${itemName(f)}).` : 'Tiens, mange ça.', !f);
    const go = fetchOf(s, i); if (go) A('go', FETCH[go]);
    if (f && (s.ext[me].inv[f] | 0) >= 2) A('share', 'On partage ce que j\'ai.');
    A('later', 'Pas maintenant. Tiens bon.'); A('no', 'Débrouille-toi.');
  } else if (q.k === 'meal') { A('yes', 'D\'accord, on mange.', !f && !bagOf(s, i)); A('walk', 'Mange en marchant.'); A('later', 'Au prochain arrêt.'); }
  else if (q.k === 'fire') {
    A('make', 'Fais-le, toi.', !fireWay(s, i)); if (askFire.has(s, me)) A('hero', 'Je m\'en occupe.');
    A('no', threatNear(s, me, 25) ? 'Pas de feu : on nous verrait.' : 'Pas de feu ce soir.');
  } else if (q.k === 'sleep') { A('camp', 'On s\'arrête ici pour la nuit.'); A('nap', 'Dors un peu, je veille.'); A('push', 'Encore un effort.'); }
  else if (q.k === 'drink') { A('give', dr ? (isSkin(dr) ? 'Tiens, bois à ma gourde.' : `Tiens, bois (${itemName(dr)}).`) : 'Tiens, bois.', !dr); A('water', 'Cherchons de l\'eau.'); A('later', 'Tiens bon.'); }
  else if (q.k === 'heal') {
    const p = getNpc(s, me, P), n = getNpc(s, i, N); if (cheb(p, n) <= 1) A('hero', 'Laisse-moi te panser.', !kitFor(s, me, i));
    A('give', 'Tiens, panse-toi.', !kitFor(s, i, i)); A('later', 'Plus tard.');
  } else if (q.k === 'pray') { A('yes', 'Prions ensemble.'); A('alone', 'Prie pour nous deux.'); A('no', 'Sans moi.'); }
  else if (q.k === 'tale') { A('yes', 'Vas-y, raconte !'); A('no', 'Pas ce soir.'); }
  else if (q.k === 'stars') { A('look', 'Montre-moi.'); A('no', 'Dors, rêveur.'); }
  return out;
}

// Ta réponse a (« food:give »…). Rend { text } (sa réplique) ou null si rien n'est en cours.
export function answerMate(s, i, key) {
  const q = askOf(s, i), [k, a] = key.split(':'); if (!q || q.k !== k) return null;
  const me = s.playerIdx, n = getNpc(s, i, N), T = traitsOf(s, i), tk = T.temper.k, hard = moodOf(s, i) === 1;
  let text = replySay(s, i, key), again = MASK.again, mem = false;
  if (k === 'food') {
    if (a === 'give') { const f = bagOf(s, me); if (!f || !hand(s, me, i, f)) return { text: 'Tu n\'as rien, toi non plus.' }; bump(s, i, { op: 3, loy: 3, why: 'fed' }); mem = n.hunger >= 200; }
    else if (a === 'share') { const f = bagOf(s, me); if (!f || !hand(s, me, i, f)) return { text: 'Il n\'y a plus rien à partager.' }; useItem(s, me, f); bump(s, i, { op: 5, loy: 4, why: 'fed' }); cohAdd(s, 1); mem = n.hunger >= 200; }
    else if (a === 'go') { const r = doService(s, i, fetchOf(s, i)); if (r.text.startsWith('Pas') || r.text.startsWith('Je ne')) return r; text = r.text; bump(s, i, { op: 1, reg: -3 }); again = MASK.soon; }
    else if (a === 'later') { bump(s, i, hard ? { op: -1 } : {}); again = MASK.soon; }
    else { bump(s, i, { op: -5, loy: -5, reg: 5, why: 'denied' }); s.events.push({ t: 'mate_refused', idx: i, k, tick: s.tick }); }
  } else if (k === 'meal') {
    if (a === 'yes') {
      let fed = 0; for (const j of humans(s)) { const f = bagOf(s, j) || bagOf(s, me); if (!f) continue; if (j === me || bagOf(s, j) === f ? useItem(s, j, f).ok : hand(s, me, j, f)) fed++; }
      lift(s, humans(s), 6); cohAdd(s, 1); bump(s, i, { op: 2 }); text = fed > 1 ? replySay(s, i, key) : 'Bon… il n\'y avait pas grand-chose.';
    } else if (a === 'walk') { const f = bagOf(s, i); if (f) useItem(s, i, f); again = MASK.soon; }
    else { bump(s, i, hard ? { op: -1 } : {}); again = 60; }
  } else if (k === 'fire') {
    if (a === 'make') { const r = lightFire(s, i); if (!r.ok) return { text: r.text }; text = r.text; bump(s, i, { op: 1 }); again = MASK.gap; } // il va au bois s'il le faut, et revient l'allumer (mate_fire.js)
    else if (a === 'hero') { // le héros le fait de ses mains, avec le bois de son sac
      const r = (s.ext[me].inv.campfire | 0) > 0 ? placeCampfire(s, me) : kindle(s, me); if (!r.ok) return { text: r.text };
      const w = waitState(s), st = s.structures[(r.sidx | 0) - 1]; if (st) w.fire = { by: me, uid: st.uid, x: r.x, y: r.y, ask: 1 }; bump(s, i, { op: 2 });
    } else if (threatNear(s, me, 25) && (WISE.has(tk) || /^(scout|hunter|watch|soldier)$/.test(jobOf(s, i)))) { text = replySay(s, i, 'fire:wise'); bump(s, i, { op: 1 }); }
    else bump(s, i, hard ? { op: -2 } : {});
  } else if (k === 'sleep') {
    if (a === 'camp' || a === 'nap') { // il se couche pour de bon (mate_bed.js) ; « on s'arrête ici » : le camp se monte, le feu avec
      const why = bedOf.why(s, i), o = mates(s).find((j) => j !== i && !(getNpc(s, j, N).bitFlags & (FL.BEAST | FL.ASLEEP))); if (why) return { text: orderSay(s, i, why) };
      if (a === 'camp') pitch(s, o ?? i); if (a === 'nap' || !askFire.bed(s, i)) bedDown(s, i, a === 'nap'); bump(s, i, { op: 2, loy: a === 'nap' ? 1 : 0 });
    }
    else { bump(s, i, hard ? { op: -2, loy: -1, why: 'denied' } : { op: -1 }); setNpc(s, i, { moral: Math.max(0, n.moral - 6) }); again = MASK.soon; }
  } else if (k === 'drink') {
    if (a === 'give') { const d = bagOf(s, me, true); if (!d || !(isSkin(d) ? lend(s, me, i) : hand(s, me, i, d))) return { text: 'Tu n\'as rien à boire, toi non plus.' }; bump(s, i, { op: 3, loy: 2, why: 'fed' }); mem = n.thirst >= 220; }
    else if (a === 'water') { text = waterAhead(s, i); again = MASK.soon; }
    else { bump(s, i, hard ? { op: -1 } : {}); again = MASK.soon; }
  } else if (k === 'heal') {
    if (a === 'hero') { mem = n.hp < n.maxHp * 0.5; if (!careMate(s, i)) return { text: 'Approche, je n\'y arrive pas d\'ici.' }; }
    else if (a === 'give') { if (!askHeal(s, i).ok) return { text: 'Tu n\'as rien pour panser.' }; stepHeal(s); bump(s, i, { op: 3, loy: 2, why: 'cared' }); again = 60; } // et il va jusqu'au bout (mate_heal.js)
    else { bump(s, i, hard ? { op: -2 } : { op: -1 }); again = 60; }
  } else if (k === 'pray') {
    if (a === 'yes') { lift(s, [me, i], 8); bump(s, i, { op: 3 }); cohAdd(s, 1); }
    else if (a === 'alone') lift(s, [i], 4);
    else bump(s, i, tk === 'pious' ? { op: -2 } : {});
  } else if (k === 'tale') {
    if (a === 'yes') { const r = doService(s, i, 'tale'); text = r.text; bump(s, i, { op: 2 }); }
    else bump(s, i, tk === 'jovial' ? { op: -1 } : {});
  } else if (k === 'stars') {
    if (a === 'look') { text = starSay(s, i); lift(s, [me, i], 6); bump(s, i, { op: 3 }); } else bump(s, i, {});
  }
  close(s, i, again);
  if (mem) remember(s, 'help', me, i, { w: 4 });
  s.events.push({ t: 'mate_answer', idx: i, k, a, tick: s.tick });
  emit(s, i, k, text, 3);
  return { text };
}

// Sa première phrase quand tu lui parles : sa demande en cours, sinon rien (le salut ordinaire).
export const mateGreet = (s, i) => { const q = askOf(s, i); return q ? q.text : ''; };

// Branché une fois (sim_core.installSim) : réponses et services en tête du dialogue des recrues ; sa demande comme salut.
export function installMateAsk() {
  if (installMateAsk.on) return; installMateAsk.on = true;
  memoChoices.more.push((s, i) => {
    const e = s.ext[i]; if (!e || !e.follow) return [];
    const ask = askAnswers(s, i), sv = mateServices(s, i).map((c) => ({ ...c, low: ask.length > 0 })), fire = sv.some((c) => c.k === 'ms:fire');
    return ask.concat(sv, orderChoices(s, i).filter((c) => !(fire && c.k === 'mo:fire')));
  });
  memoChoices.more.choose.push((s, i, k) => (k.startsWith('mq:') ? answerMate(s, i, k.slice(3)) : k.startsWith('ms:') ? doService(s, i, k.slice(3)) : orderChoose(s, i, k)));
  memoChoices.more.push(voiceChoices); memoChoices.more.choose.push(voiceChoose); installMateOrders(); installMateVoice();
  const g = npcChoose.greet; npcChoose.greet = (s, i) => { const t = g(s, i), m = mateGreet(s, i); if (m && s._th) s._th.q = ''; return m || t; }; // sa demande passe avant son bonjour : la question du bonjour tombe (talk_reply.js)
}
