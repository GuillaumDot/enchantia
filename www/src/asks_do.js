// www/src/asks_do.js — Ce que changent les réponses (pur, 0 DOM/Three/aléa). Chaque réponse se paie ou se gagne : l'habitant s'en souvient
// (memo.js : mensonge démasqué, réparation, promesse, faveur due), son avis sur le héros bouge (npc_bonds), l'ennemi juré s'apaise si on
// répare (nemesis.note 'gift'), le prix du sang et le dû rendu passent de bourse à bourse. Un mensonge tient devant qui n'a rien vu, pas
// devant le témoin ni la victime. Le sentiment que ses souvenirs donnent (memo.feelOf) fixe ses prix (memoPrice) et peut fermer son étal.
// Entre habitants, la même scène (npcAsk) : le frère du mort interpelle le meurtrier, qui avoue, nie ou demande pardon selon son caractère.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion } from './npc_bonds.js';
import { note } from './nemesis.js';
import { remember, feelOf, heldBy, holds, tell, MK, MKEY, SPECIES } from './memo.js'; import { LGD_KINDS } from './lgd_data.js';
import { memLine } from './memo_say.js';
import { questionFor, openPromises, qid, ASK, PROM } from './asks.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const SOFT = new Set(['gentle', 'pious', 'loyal', 'jovial', 'dreamy']), HARD = new Set(['proud', 'hot', 'grim', 'bold']), FOOD = ['bread', 'roast', 'cheese', 'fish', 'stew', 'pie', 'meat', 'jerky'];
const mood = (s, i) => { const k = traitsOf(s, i).temper.k; return SOFT.has(k) ? 'soft' : HARD.has(k) ? 'hard' : 'shrewd'; };
const pay = (s, a, b, c) => { const x = getNpc(s, a, N), y = getNpc(s, b, P); if ((x.copper | 0) < c) return false; setNpc(s, a, { copper: x.copper - c }); setNpc(s, b, { copper: (y.copper | 0) + c }); return true; };
const said = (s, i, q, code) => remember(s, 'said', s.playerIdx, i, { x0: q.id, w: 2 + (code.length & 1), noWit: 1 });
const pick = (s, i, L) => L[(hash2D(i, s.day, s.seed | 0) >>> 0) % L.length];

// Le héros répond `code` à la question en cours de i. Rend la réplique de i (texte), ou '' si la question n'est plus d'actualité.
export function answerAsk(s, i, code) {
  const q = questionFor(s, i), me = s.playerIdx; if (!q) return '';
  const md = mood(s, i), r = q.m ? holds(s, i, q.m) : '', saw = r === 'b' || r === 'a' || (q.m && q.m.indexOf(i, 7) >= 7);
  let op = 0, text = '';
  switch (q.t + ':' + code) {
    case 'kin_killed:def': op = md === 'soft' ? 10 : md === 'hard' ? -10 : 0; text = md === 'soft' ? 'Si c\'est vrai… que les dieux vous jugent tous les deux.' : 'C\'est ce qu\'ils disent tous.'; break;
    case 'kin_killed:sorry': op = md === 'hard' ? 5 : 20; text = md === 'hard' ? 'Le pardon ne le ramènera pas.' : 'Je… je ne sais pas si je pourrai. Mais tu l\'as demandé. C\'est déjà ça.'; break;
    case 'kin_killed:blood': if (!pay(s, me, i, ASK.blood)) return 'Tu n\'as même pas de quoi.'; op = 30; remember(s, 'kept', me, i, { w: 6, noWit: 1 }); note(s, i, 'gift'); text = 'Le prix du sang… Prends ma main. Mais ne reviens pas avant longtemps.'; break;
    case 'kin_killed:deny': case 'robbed:deny':
      if (saw) { op = -30; remember(s, 'lie', me, i, { noWit: 1 }); text = 'Menteur ! Je t\'ai vu, de mes yeux.'; }
      else { op = md === 'soft' ? 5 : -5; text = md === 'soft' ? 'Pardon… On m\'aura mal renseigné.' : 'Hm. On verra bien.'; } break;
    case 'kin_killed:threat': case 'robbed:threat': op = -30; setNpc(s, i, { moral: Math.max(0, getNpc(s, i, N).moral - 30) }); text = md === 'hard' ? 'Essaie. Je ne suis pas seul, ici.' : '… (il baisse les yeux et recule)'; break;
    case 'robbed:repay': if (!pay(s, me, i, ASK.repay)) return 'Tu n\'as pas un sou.'; op = 25; remember(s, 'kept', me, i, { w: 5, noWit: 1 }); note(s, i, 'gift'); text = 'Bon. On est quittes. Pour cette fois.'; break;
    case 'robbed:hunger': op = md === 'soft' ? 15 : -5; text = md === 'soft' ? 'La faim… Je sais ce que c\'est. Mais demande, la prochaine fois.' : 'Tout le monde a faim.'; break;
    case 'saved:nothing': op = 12; text = 'Si, c\'était beaucoup. Je ne l\'oublierai pas.'; break;
    case 'saved:meal': { const e = s.ext[i] || {}, k = FOOD.find((f) => e.inv && e.inv[f] > 0);
      if (k) { e.inv[k]--; const h = s.ext[me].inv; h[k] = (h[k] | 0) + 1; op = 10; text = 'Tiens, c\'est de bon cœur. Mange tant que c\'est chaud.'; }
      else { remember(s, 'promise', i, me, { x0: PROM.favor, noWit: 1 }); op = 8; text = 'Je n\'ai rien sous la main… Repasse, je te dois un repas.'; } break; }
    case 'saved:favor': remember(s, 'promise', i, me, { x0: PROM.favor, noWit: 1 }); op = md === 'shrewd' ? -5 : 5; text = 'Entendu. Une faveur. Je tiens parole, moi.'; break;
    case 'avenge:yes': remember(s, 'promise', me, i, { x0: PROM.avenge + (q.sp | 0), noWit: 1 }); op = 15; text = 'Que les dieux guident ton bras. Reviens me le dire.'; break;
    case 'avenge:pity': op = 6; text = 'Merci. Ça ne le ramènera pas, mais merci.'; break;
    case 'avenge:no': op = -6; text = 'Je vois. Chacun pour soi.'; break;
    case 'mate_kin:well': op = 10; text = 'Que les dieux vous gardent tous les deux.'; break;
    case 'mate_kin:home': op = 6; text = 'Alors laisse-le rentrer. On a besoin de lui ici.'; break;
    case 'mate_kin:back': remember(s, 'promise', me, i, { x0: PROM.ret + q.j, noWit: 1 }); op = 12; text = 'Tu me le promets ? Je t\'attendrai.'; break;
    case 'mate_lost:brave': op = -5; text = 'En brave… (il serre les poings) Au moins, il n\'était pas seul.'; break;
    case 'mate_lost:sorry': op = 5; text = 'Je ne te pardonne pas. Pas encore.'; break;
    case 'mate_lost:deny': op = -20; remember(s, 'lie', me, i, { w: 3, noWit: 1 }); text = 'Tu ne sais pas ? Il te suivait !'; break;
    case 'promise:soon': if (q.m[5] >= 5) { remember(s, 'broke', me, i, { x0: q.m[6], noWit: 1 }); op = -25; text = 'Encore « bientôt » ? Tu n\'as pas de parole.'; } else { q.m[5] += 2; q.m[0] = s.day; op = -3; text = 'Bon. Une dernière fois.'; } break;
    case 'promise:fail': remember(s, 'broke', me, i, { x0: q.m[6], w: 3, noWit: 1 }); op = -12; text = 'Au moins tu le dis en face.'; break;
    case 'deed:yes': op = 8; text = md === 'hard' ? 'Pas mal. Pour un étranger.' : 'Alors c\'est vrai ! Il faudra que tu racontes ça à la taverne.'; break;
    case 'deed:modest': op = md === 'soft' ? 14 : 6; text = 'La chance, hein ? On ne me la fait pas. Merci, en tout cas.'; break;
    case 'deed:boast': { const many = heldBy(s, me, (m) => m[1] === MKEY.slay && m[2] === me).length >= 3; op = many ? 10 : md === 'shrewd' ? -10 : 4; if (!many && md === 'shrewd') remember(s, 'lie', me, i, { w: 2, noWit: 1 }); text = many ? 'On dit que tu en as abattu plus d\'un. Respect.' : md === 'shrewd' ? 'Hm. Les vantards, je les connais.' : 'Ah ! Raconte !'; break; }
    case 'back:tell': { const m = heldBy(s, me, (x) => x[2] === me && /slay|save|help|avenge/.test(MK[x[1]][0]))[0]; op = 6; text = m && tell(s, me, i, m) ? `Vraiment ? ${memLine(s, i, m, me)} On en parlera à la veillée !` : 'Pas grand-chose, alors.'; break; }
    case 'back:plain': op = 2; text = 'Content de te revoir, en tout cas.'; break;
    case 'back:rude': op = -8; text = 'Bon, bon. Garde tes secrets.'; break;
    case 'made:true': op = 15; text = 'Ça me fait chaud au cœur. Prends-en soin.'; break;
    case 'made:honor': op = 18; text = 'Alors elle est en de bonnes mains.'; break;
    case 'made:bought': op = 2; text = 'Achetée… Bah. Au moins elle sert.'; break;
    default: { if (!q.do) return ''; const o = q.do(s, i, code) || {}; op = o.op | 0; text = o.text || ''; }
  }
  if (op) addOpinion(s, i, op);
  said(s, i, q, code);
  if (s.events) s.events.push({ t: 'answered', idx: i, q: q.t, a: code, tick: s.tick });
  return text;
}

// Le prix que l'habitant i fait au héros selon ce qu'il retient de lui : 0,85 (gratitude) à 1,35 (rancune). Infinity : il refuse.
export function memoPrice(s, i) { const f = feelOf(s, i, s.playerIdx); return f <= -60 ? Infinity : Math.max(0.85, Math.min(1.35, 1 - f / 250)); }

// Choix du dialogue : les réponses à la question en cours (en tête), puis « Tu me dois une faveur » si elle est due. { list, q }.
export function askChoices(s, i) {
  const q = questionFor(s, i), list = q ? q.ans.map(([c, l, off]) => ({ k: 'ans:' + c, label: l, off: !!off })) : [];
  if (openPromises(s, i, i, s.playerIdx).some((m) => m[6] === PROM.favor)) list.push({ k: 'favor', label: 'Tu me dois une faveur.' });
  return { list, q };
}
// Exécute un choix de askChoices ; null si le choix n'est pas d'ici.
export function askChoose(s, i, k) {
  if (k.startsWith('ans:')) return { text: answerAsk(s, i, k.slice(4)) || 'Laisse. Ça ne fait rien.', mode: 'root' };
  if (k !== 'favor') return null;
  const p = openPromises(s, i, i, s.playerIdx).find((m) => m[6] === PROM.favor); if (!p) return { text: 'Je ne te dois rien.' };
  const n = getNpc(s, i, N), me = getNpc(s, s.playerIdx, P), e = s.ext[i] || {}, r = npcRole(n, e), food = FOOD.find((f) => e.inv && e.inv[f] > 0);
  let text = '';
  if ((r === 'priest' || r === 'farmer') && me.hp < me.maxHp) { setNpc(s, s.playerIdx, { hp: Math.min(me.maxHp, me.hp + Math.ceil(me.maxHp / 3)) }); text = 'Assieds-toi. Je panse ça, et on est quittes.'; }
  else if (food) { e.inv[food]--; const h = s.ext[s.playerIdx].inv; h[food] = (h[food] | 0) + 1; text = 'Tiens. Une dette est une dette.'; }
  else if (pay(s, i, s.playerIdx, 5)) text = 'C\'est tout ce que j\'ai. Mais une dette est une dette.';
  else return { text: 'Je n\'ai rien pour l\'instant. Mais je n\'oublie pas.' };
  remember(s, 'kept', i, s.playerIdx, { x0: PROM.favor, noWit: 1 });
  return { text };
}
// L'accueil : la question d'abord, si elle presse.
export const askGreet = (s, i) => { const q = questionFor(s, i); return q ? q.line : ''; };

// Entre habitants : a interpelle b pour ce que b lui a fait (meurtre d'un proche, vol, coups). Rend [réplique de a, réponse de b] ou null.
export function npcAsk(s, a, b) {
  const m = heldBy(s, a, (x) => x[2] === b && /^(kill|rob|theft|beat)$/.test(MK[x[1]][0]) && !s.w.mo.L.some((y) => y[1] === MKEY.said && y[2] === a && y[3] === b && y[6] === qid(9, x[0])))[0];
  if (!m) return null;
  const k = MK[m[1]][0], md = mood(s, b), saw = holds(s, a, m) !== 'kin', line = k === 'kill' ? `C'est toi qui as tué ${memLine(s, a, m, b).includes('mon') ? 'les miens' : 'l\'un des nôtres'} ?` : `Tu m'as ${k === 'beat' ? 'frappé' : 'volé'}. Tu croyais que j'avais oublié ?`;
  let rep;
  if (md === 'soft' && pay(s, b, a, Math.min(5, getNpc(s, b, N).copper | 0))) { remember(s, 'kept', b, a, { w: 5, noWit: 1 }); rep = 'Pardon. Prends ça. Je n\'ai pas de quoi faire plus.'; }
  else if (md === 'shrewd' && saw) { remember(s, 'lie', b, a, { noWit: 1 }); rep = 'Moi ? Tu te trompes de personne.'; }
  else rep = md === 'hard' ? 'Et alors ? Tu vas faire quoi ?' : 'Je… je n\'ai rien à te dire.';
  remember(s, 'said', a, b, { x0: qid(9, m[0]), noWit: 1 });
  if (s.events) s.events.push({ t: 'confront', by: a, to: b, k, tick: s.tick });
  return [line, rep];
}

// Promesse tenue : le héros a abattu l'espèce qu'il avait promis de punir (écoute de memo.remember).
export function keepVows(s, m) {
  if (m[1] !== MKEY.slay || m[2] !== s.playerIdx || !s.w || !s.w.mo) return;
  const sp = m[6] >= 40 ? SPECIES.indexOf(LGD_KINDS[m[6] - 40]) : m[6]; // une légende vaut les siens
  for (const p of s.w.mo.L.slice()) if (p[1] === MKEY.promise && p[2] === s.playerIdx && p[6] === PROM.avenge + sp && openPromises(s, p[3]).includes(p)) {
    remember(s, 'kept', s.playerIdx, p[3], { x0: p[6], w: 6, noWit: 1 }); addOpinion(s, p[3], 25);
    const dead = heldBy(s, p[3], (x) => x[1] === MKEY.maul && x[6] === sp)[0]; if (dead) remember(s, 'avenge', s.playerIdx, dead[3], { w: 6, noWit: 1, wit: [p[3]] });
  }
}
