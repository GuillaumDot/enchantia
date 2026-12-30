// www/src/intrude.js — Effraction : chacun réagit selon son caractère (pur, 0 DOM/Three/aléa). Entrer chez autrui quand la porte était
// fermée pour un étranger (la nuit, ou le foyer sorti : locks.doorLock.stranger), par crochet ou clé volée, fait du héros un intrus
// tant qu'il reste dans la pièce. Chaque habitant éveillé qui le voit réagit une fois, selon son tempérament (hero_traits, même table
// que le héros), son métier et ce qu'il pense de lui : il se défend (sanguin, téméraire, fier ; garde, chasseur), il a peur et s'enfuit
// (méfiant, doux ; enfants), il est crédule et demande ce qu'il fait là (rêveur, jovial, curieux, gourmand ; on croit qui l'on aime),
// ou il appelle la garde (stoïque, économe, loyal, pieux, rusé). Le crédule écoute une excuse (intrudeChoices) : cru, il ne dira rien.
// Même règle contre un voleur des repaires (burglary.js). Transitoire : s.lk.ix (intrusion en cours), s.intr (question du crédule).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { roomAt, roomById } from './interiors.js';
import { traitsOf } from './hero_traits.js';
import { judge } from './judge.js';
import { isFighter } from './npc_react.js';
import { provoke } from './relations.js';
import { enterCombat } from './combat.js';
import { commit, soc, standing } from './repute.js';
import { opinionOf, addOpinion, TONE } from './npc_bonds.js';
import { recognize } from './wanted.js';
import { wd } from './ward.js';
import { hearNoise } from './patrol.js';
import { lk, mine, doorLock } from './locks.js';
import { residents } from './owner.js';
import { ask } from './home_links.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, G = {}, E0 = Object.freeze({});
// cry : pas avant que le cri soit rapporté ; ask : pas qu'attend le crédule ; leave : pas pour sortir une fois cru ; run : pas de fuite.
export const INTRUDE = Object.freeze({ cry: 20, ask: 900, leave: 300, run: 600, gull: 72, other: 30, tries: 2, bribe: 10 });
export const HOW_FR = Object.freeze({ fight: 'se défend', fear: 'a peur', gullible: 'crédule', guard: 'appelle la garde' });
const TEMPER = { hot: 'fight', bold: 'fight', proud: 'fight', hardy: 'fight', grim: 'fight', wary: 'fear', gentle: 'fear', dreamy: 'gullible', jovial: 'gullible',
  curious: 'gullible', greedy: 'gullible', stoic: 'guard', thrifty: 'guard', loyal: 'guard', pious: 'guard', sly: 'guard' };
const GREEDY = /sly|thrifty/; // « Gourmand » (greedy) aime la table, pas l'argent : il ne se laisse pas acheter
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const awakeIn = (s, j, r, lv = r.lv | 0) => { const n = getNpc(s, j, N); return (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.DEAD)) === FL.ALIVE && roomAt(n.gridX, n.gridY) === r && roomAt.lv(r, n.gridX) === lv; }; // au niveau de l'intrus

// Comment j réagit en trouvant `by` chez lui : 'fight' | 'fear' | 'gullible' | 'guard'.
export function reactionOf(s, j, by = s.playerIdx) {
  const n = getNpc(s, j, N), e = s.ext[j] || E0; if ((n.ageLife & 7) < 3) return 'fear'; // un enfant se cache
  let k = isFighter(n, e) ? 'fight' : TEMPER[traitsOf(s, j).temper.k] || 'guard';
  if (by === s.playerIdx) {
    const tn = e.town ?? -1;
    if (k !== 'fight' && opinionOf(s, j) >= TONE.warm) k = 'gullible'; // on croit volontiers qui l'on aime
    if (tn >= 0 && standing(s, tn) === 'feared') k = k === 'fight' ? 'guard' : 'fear'; // le bourg le redoute
    if (k === 'gullible' && tn >= 0 && ((soc(s).law[tn] || [0])[0] | 0) >= 2 && recognize(s, j, tn, true)) k = 'guard'; // l'avis de recherche : pas de mensonge qui tienne
  }
  if (k === 'fight' && judge(s, j, by).k === 'shun') k = 'guard'; // trop fort pour lui : il crie
  return k;
}

function guardNear(s, x, y, town) { // garde éveillé le plus proche du bourg
  let best = -1, bd = 40;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== town || e.qt === undefined) continue; const n = getNpc(s, i, G); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE) continue; const d = cheb(n, x, y); if (d < bd) { bd = d; best = i; } }
  return best;
}
function run(s, j, x, y) { const n = getNpc(s, j, N); wd(s).rally[j] = { x, y, t: s.tick + INTRUDE.run }; if (s.rt && s.rt[j]) s.rt[j].wk = s.tick + INTRUDE.run; setNpc(s, j, { moral: Math.max(0, n.moral - 15) }); }

// Applique la réaction k de j contre tg dans la pièce r. raiseAlarm : ward_watch.raiseAlarm (pas d'import croisé).
export function react(s, j, k, tg, r, raiseAlarm) {
  const hero = tg === s.playerIdx, e = s.ext[j] || E0, q = getNpc(s, tg, P), x = q.gridX, y = q.gridY;
  s.events.push({ t: 'intrude', k, idx: j, tg, rid: r.id, x, y, tick: s.tick });
  if (k === 'gullible') { if (hero) s.intr = { by: j, rid: r.id, t: s.tick, n: 0 }; return k; } // contre un voleur des repaires : il le laisse filer
  if (hero) { const c = commit(s, 'break_in', x, y, { wit: [j], victim: j, town: r.town }); if (k === 'guard' && c.n) { const cr = soc(s).cr.at(-1); if (cr) { cr.t = Math.min(cr.t, s.tick + INTRUDE.cry); cr.cry = j; } } addOpinion(s, j, -25); } // cr.cry : il a crié à la garde, il dénoncera (fil témoins, witness.stanceOf)
  if (k === 'fight') {
    if (hero) { provoke(s, j, true); enterCombat(s, s.playerIdx); } else (s.react || (s.react = {}))[j] = { act: 'engage', tg, t: s.tick + 450 };
  } else if (k === 'fear') { const h = e.hearth || r.out; run(s, j, h[0], h[1]); }
  else { // guard : il sort en criant et court au garde le plus proche ; le guet s'éveille
    const g = guardNear(s, r.out[0], r.out[1], r.town), gn = g >= 0 ? getNpc(s, g, G) : null; run(s, j, gn ? gn.gridX : r.out[0], gn ? gn.gridY : r.out[1]);
    s.events.push({ t: 'lock', k: 'cry', idx: j, tg, x: r.out[0], y: r.out[1], tick: s.tick });
    hearNoise(s, r.out[0], r.out[1], 12); if (raiseAlarm) raiseAlarm(s, r.town, j, tg, hero ? 'hero' : 'bandit');
    if (g >= 0 && !hero) (s.react || (s.react = {}))[g] = { act: 'engage', tg, t: s.tick + 450 }; // contre un voleur des repaires : le garde accourt
  }
  return k;
}

// Le héros est-il un intrus dans r ? Entré quand la porte était close pour un étranger, ou resté là quand la nuit l'a fermée.
// En cellule, on l'y a mis : les gardes qui y logent ne l'attaquent pas. Une auberge, un temple n'ont pas de serrure : la nuit venue, l'aubergiste ne chasse pas ses clients.
const allowed = (s, r) => !!(s.soc && s.soc.jail && s.soc.jail.rid === r.id) || /^(tavern|tavern_port|inn|temple|chapel)$/.test(r.type) || mine(s, r) || ((s.ext[s.playerIdx] || E0).kl || []).includes(r.id) || !residents(s, r.id).length;

// Une fois par seconde (sim_core) : intrusion du héros, puis voleur des repaires à l'intérieur d'une maison.
export function stepIntrusion(s, raiseAlarm) {
  if (s.tick % 10 || s.playerIdx < 0 || s.combat) return 0;
  const L = lk(s), p = getNpc(s, s.playerIdx, P), r = roomAt(p.gridX, p.gridY); let n = 0;
  if (!r || !r.in || allowed(s, r) || (r.lv === -1 && roomAt.den && roomAt.den(r))) { L.ix = null; s.intr = null; }
  else {
    if (!L.ix || L.ix.rid !== r.id) L.ix = { rid: r.id, t0: s.tick, guest: !doorLock.stranger(s, r), seen: {}, ok: {} };
    const X = L.ix; if (doorLock.why(s, r) === 'night') X.guest = false; // la nuit tombée, plus personne n'est invité
    if (stepIntrusion.guest) X.guest = stepIntrusion.guest(s, r, X.guest); // invité après avoir toqué, ou entré malgré un refus (knock.js)
    if (s.intr && s.tick - s.intr.t > INTRUDE.ask) { const j = s.intr.by; s.intr = null; X.seen[j] = react(s, j, 'guard', s.playerIdx, r, raiseAlarm); n++; } // il n'a pas eu de réponse
    for (const j of X.guest ? [] : residents(s, r.id)) {
      if (j === s.playerIdx || !awakeIn(s, j, r)) continue;
      if (X.ok[j] !== undefined) { if (X.ok[j] > 0 && s.tick > X.ok[j]) { X.ok[j] = 0; X.seen[j] = react(s, j, 'guard', s.playerIdx, r, raiseAlarm); n++; } continue; } // cru, mais il traîne
      if (X.seen[j] || (s.intr && s.intr.by !== j && reactionOf(s, j) === 'gullible')) continue;
      X.seen[j] = react(s, j, reactionOf(s, j), s.playerIdx, r, raiseAlarm); n++;
      if (s.combat) break;
    }
  }
  const T = s.wd && s.wd.tf && s.wd.tf.a; // voleur des repaires dans la maison (burglary.live)
  if (T && T.st === 'in') {
    const rr = roomById(T.rid), S = T.seen || (T.seen = {});
    for (const j of residents(s, T.rid)) if (!S[j] && awakeIn(s, j, rr, 0)) { S[j] = react(s, j, reactionOf(s, j, T.i), T.i, rr, raiseAlarm); n++; }
  }
  return n;
}

// Question du crédule : excuses possibles. null si i n'attend pas de réponse.
export function intrudeChoices(s, i) {
  if (!s.intr || s.intr.by !== i) return null;
  const p = getNpc(s, s.playerIdx, P);
  return [{ k: 'x_lost', label: 'Pardon, je me suis trompé de porte.' }, { k: 'x_sent', label: 'Ton voisin m\'envoie reprendre ce qu\'il t\'a prêté.' },
    { k: 'x_watch', label: 'Le guet. Ta porte était ouverte : je vérifie.' }, { k: 'x_coin', label: `Tiens. Tu ne m'as pas vu. (${INTRUDE.bribe} c)`, off: p.copper < INTRUDE.bribe },
    { k: 'x_threat', label: 'Pas un cri.' }, { k: 'x_go', label: 'Je m\'en vais.' }];
}
intrudeChoices.greet = (s, i) => (s.intr && s.intr.by === i ? (s.minute < 360 || s.minute >= 1260 ? 'Hein ? Qui va là, à cette heure ? Qu\'est-ce que tu fais chez moi ?' : 'Eh ! Qu\'est-ce que tu fais chez moi, toi ?') : '');

// Le crédule croit-il l'excuse ? Tempérament, ce qu'il pense du héros, renommée, patience (fil parole), essais déjà faits.
export function believes(s, i, k) {
  const I = s.intr, e = s.ext[i] || E0, gull = reactionOf(s, i) === 'gullible', st = e.town !== undefined ? standing(s, e.town) : '';
  if (I.n > believes.tries(s, i)) return false; // il a assez écouté
  const pc = (gull ? INTRUDE.gull : INTRUDE.other) + opinionOf(s, i) / 2 + (st === 'liked' || st === 'honored' ? 12 : st === 'disliked' || st === 'hated' ? -20 : 0) - I.n * 15 + (k === 'x_lost' ? 5 : k === 'x_watch' ? -10 : 0);
  return (hash2D(i, I.n * 31 + k.length, s.seed ^ s.day) >>> 0) % 100 < pc;
}

// Excuses que le crédule écoute : 1 à 3 selon sa patience (fil patience, npc_patience.js), 1 s'il boude le héros, INTRUDE.tries sinon.
believes.tries = (s, i) => { const pt = ask('patienceOf', s, i), mx = pt && pt.max; return ask('patienceLeft', s, i) === 0 ? 1 : mx ? (mx <= 3 ? 1 : mx <= 7 ? 2 : 3) : INTRUDE.tries; };

// Réponse du héros au crédule : { text, close }.
export function intrudeChoose(s, i, k, raiseAlarm = intrudeChoose.alarm) {
  const I = s.intr, X = s.lk && s.lk.ix, r = I && roomById(I.rid); if (!I || I.by !== i || !r || !X) return { text: '', close: true };
  const n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P), t = traitsOf(s, i).temper.k, done = (ok, text, until) => { s.intr = null; X.ok[i] = until; X.seen[i] = 'gullible'; return { text, close: true, ok }; };
  const fail = (text) => { s.intr = null; const k2 = TEMPER[t] === 'fight' && judge(s, i, s.playerIdx).k !== 'shun' ? 'fight' : 'guard'; X.seen[i] = react(s, i, k2, s.playerIdx, r, raiseAlarm); return { text, close: true, combat: k2 === 'fight' }; };
  if (k === 'x_go') { s.intr = null; X.seen[i] = 'gullible'; if (reactionOf(s, i) !== 'gullible') commit(s, 'break_in', p.gridX, p.gridY, { wit: [i], town: r.town }); return { text: 'C\'est ça. Et que je ne te revoie pas.', close: true }; }
  if (k === 'x_coin') {
    if (p.copper < INTRUDE.bribe) return { text: 'Tu n\'as même pas de quoi.' };
    if (!GREEDY.test(t) && n.copper >= 8) return fail('Garde ton argent ! À la garde !');
    setNpc(s, s.playerIdx, { copper: p.copper - INTRUDE.bribe }); setNpc(s, i, { copper: n.copper + INTRUDE.bribe });
    return done(true, 'Je… je n\'ai rien vu. Mais file, maintenant.', s.tick + INTRUDE.leave);
  }
  if (k === 'x_threat') {
    const big = (p.level | 0) >= (n.level | 0) + 2 || standing(s, r.town) === 'feared';
    if (!big) return fail('Tu crois me faire peur ? Sors de chez moi !');
    s.intr = null; X.seen[i] = 'fear'; const h = (s.ext[i] || E0).hearth || r.out; run(s, i, h[0], h[1]); commit(s, 'break_in', p.gridX, p.gridY, { wit: [i], town: r.town });
    return { text: 'Il recule contre le mur, blême, et file dès que tu détournes les yeux.', close: true };
  }
  I.n++;
  if (!believes(s, i, k)) return I.n >= believes.tries(s, i) ? fail('Tu me prends pour un idiot ? Au voleur ! À la garde !') : { text: 'Hmm… Et tu crois que je vais avaler ça ?' };
  if (k === 'x_sent') { lk(s).c[r.id] = s.tick + INTRUDE.leave; X.gift = r.id; return done(true, 'Ah, c\'est pour lui ? Le coffre est là. Prends, et dis-lui bonjour.', s.tick + INTRUDE.leave); }
  return done(true, k === 'x_watch' ? 'Merci… On n\'est jamais trop prudent, ces temps-ci.' : 'Trompé de porte ? Bon… Dehors, et sans bruit.', s.tick + INTRUDE.leave);
}
