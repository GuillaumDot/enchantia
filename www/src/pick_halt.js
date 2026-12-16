// www/src/pick_halt.js — Vu en train de crocheter (pur, 0 DOM/Three/aléa). Tant qu'une serrure se travaille, qui voit la scène réagit
// chaque seconde. Le craintif (méfiant, doux, enfant, ou le bourg qui redoute le héros) n'ose rien dire en face : il ira le raconter.
// Les autres interpellent : « Hé, toi ! ». Le héros répond (haltChoices) : s'arrêter (pas de crime, mais le même témoin ne préviendra
// pas deux fois le même jour), mentir (cru selon le caractère et l'estime ; jamais par le maître des lieux), payer (l'économe, le rusé,
// le pauvre ; jamais le guet), dégainer (le combat). Ne pas répondre, c'est avouer : il crie, effraction connue, le guet s'éveille.
// Un voleur PNJ interpellé (par un passant, un garde ou le héros : haltNpc) lâche la serrure et file, ou se bat s'il est d'un caractère
// à ça et se juge de taille (judge.js). Transitoire : s.lk.halt = { by, t, n }, s.lk.hs = { témoin: jour }, s.lk.pj = { voleur: travail }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { judge } from './judge.js';
import { isFighter } from './npc_react.js';
import { provoke } from './relations.js';
import { enterCombat } from './combat.js';
import { witnesses, commit, soc, REP } from './repute.js';
import { opinionOf, addOpinion } from './npc_bonds.js';
import { hearNoise } from './patrol.js';
import { lightAt, seeRange } from './light.js';
import { lk, pickLock } from './locks.js';
import { GATES } from './interiors.js';
import { holdersOf } from './keys.js';
import { reactionOf, INTRUDE } from './intrude.js';
import { mechOf, tuneOf } from './lock_mech.js';
import { newGame, autoGame } from './lockgame.js';
import { pickStop } from './pick_job.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, BRAVE = /^(hot|bold|proud|hardy|grim)$/, VENAL = /^(sly|thrifty)$/;
// answer : pas laissés pour répondre (12 s : le temps de lire quatre réponses sur un téléphone) ; leave : pas pendant lesquels le témoin convaincu ferme les yeux ; bribe : la pièce ; coins : bourse
// sous laquelle on la prend ; near : cases d'où le héros peut interpeller ; npcMin..npcMax : pas que dure le travail d'un voleur PNJ.
export const HALT = Object.freeze({ answer: 120, leave: 300, bribe: 10, coins: 8, near: 6, npcMin: 30, npcMax: 240, stale: 900 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const guardOf = (s, w) => { const e = s.ext[w]; return !!e && e.qt !== undefined; };
const owns = (s, w, J) => (J.what === 'door' || J.what === 'chest' ? holdersOf(s, J.id).includes(w) : guardOf(s, w));
const deed = (J) => (J.what === 'chest' ? 'theft' : 'break_in');
const gone = (p, J) => { const g = J.what === 'gate' || J.what === 'winch' ? GATES[J.id - 1] : null; return g ? !g.cells.some((c) => cheb(p, c[0], c[1]) <= 2) : cheb(p, J.x, J.y) > 2; }; // à 2 cases de la serrure, ou d'un battant
// Ce que fait le témoin w devant le travail J de J.i : 'halt' il interpelle, 'tell' il se tait et ira le dire.
function stance(s, w, J) {
  if ((getNpc(s, w, N).ageLife & 7) < 3) return 'tell';
  return guardOf(s, w) || reactionOf(s, w, J.i) !== 'fear' ? 'halt' : 'tell';
}
function cry(s, w, J, raiseAlarm) { // « Au voleur ! » : le méfait du héros est connu tout de suite, le guet s'éveille
  const L = lk(s), hero = J.i === s.playerIdx;
  if (hero) { L.halt = null; const c = commit(s, deed(J), J.x, J.y, { wit: [w], town: J.town }), cr = soc(s).cr.at(-1); if (c.n && cr) { cr.t = Math.min(cr.t, s.tick + INTRUDE.cry); cr.cry = w; } addOpinion(s, w, -15); pickStop(s, 'cry'); }
  s.events.push({ t: 'lock', k: 'cry', idx: w, tg: J.i, x: J.x, y: J.y, tick: s.tick });
  hearNoise(s, J.x, J.y, 12); if (raiseAlarm) raiseAlarm(s, J.town, w, J.i, hero ? 'hero' : 'bandit');
}
function fooled(s, w, J, n) { // croit-il le mensonge ? jamais chez lui ; le guet rarement ; le crédule et l'ami volontiers
  if (owns(s, w, J)) return false;
  const pc = (guardOf(s, w) ? 15 : reactionOf(s, w, J.i) === 'gullible' ? INTRUDE.gull : INTRUDE.other) + opinionOf(s, w) / 2 - (n - 1) * 15;
  return (hash2D(w, n * 31 + J.id, s.seed ^ s.day) >>> 0) % 100 < pc;
}

// Une fois par seconde (homes.stepHomes) : le travail du héros, puis ceux des voleurs PNJ. Renvoie le nombre de réactions.
export function stepPickJobs(s, raiseAlarm) {
  if (s.tick % 10) return 0; const L = lk(s), J = L.job, PJ = L.pj; let n = 0;
  if (J) {
    const p = getNpc(s, J.i, P), H = L.halt;
    if (!(p.bitFlags & FL.ALIVE) || s.combat || gone(p, J) || !mechOf(s, J.what, J.id, J.i)) { if (H) (L.hs || (L.hs = {}))[H.by] = s.day; L.halt = null; pickStop(s, 'moved'); } // il s'éloigne, on l'attaque, ou quelqu'un vient d'ouvrir
    else if (H) { if (s.tick - H.t > HALT.answer) { cry(s, H.by, J, raiseAlarm); n++; } } // pas de réponse : il crie
    else if (J.on) for (const w of witnesses(s, J.x, J.y, J.i)) {
      if (J.ok[w] > s.tick || J.told[w]) continue;
      if (stance(s, w, J) === 'tell') { J.told[w] = 1; commit(s, deed(J), J.x, J.y, { wit: [w], town: J.town }); s.events.push({ t: 'lock', k: 'told', idx: w, tg: J.i, x: J.x, y: J.y, tick: s.tick }); n++; continue; }
      n++; if ((L.hs || (L.hs = {}))[w] === s.day) { cry(s, w, J, raiseAlarm); break; } // déjà prévenu aujourd'hui
      L.halt = { by: w, t: s.tick, n: 0 }; J.on = 0;
      s.events.push({ t: 'lock', k: 'halt', idx: w, tg: J.i, what: J.what, id: J.id, x: J.x, y: J.y, guard: guardOf(s, w) ? 1 : 0, own: owns(s, w, J) ? 1 : 0, tick: s.tick }); break;
    }
  }
  if (PJ) for (const k in PJ) {
    const i = +k, j = PJ[k], q = getNpc(s, i, P);
    if (!(q.bitFlags & FL.ALIVE) || q.bitFlags & FL.DEAD || s.tick - j.t > HALT.stale) { delete PJ[k]; continue; }
    if (j.halt) continue;
    if ((j.g = (j.g | 0) + 1) % 3 === 1) s.events.push({ t: 'npc_act', idx: i, kind: 'room', sub: 'pick', x: j.fx, y: j.fy, tick: s.tick }); // penché sur la serrure (anim_live.js)
    if (!j.spot && s.playerIdx >= 0 && !s.combat) { const h = getNpc(s, s.playerIdx, N); if (h.bitFlags & FL.ALIVE && !(h.bitFlags & FL.ASLEEP) && cheb(h, j.x, j.y) <= Math.max(2, seeRange(REP.see, lightAt(s, j.x, j.y)))) { j.spot = 1; s.events.push({ t: 'lock', k: 'spot', idx: i, what: j.what, id: j.id, x: j.x, y: j.y, fx: j.fx, fy: j.fy, tick: s.tick }); } }
    for (const w of witnesses(s, j.x, j.y, i)) {
      if (j.told[w]) continue; n++;
      if (stance(s, w, { i, what: j.what, id: j.id }) === 'tell') { j.told[w] = 1; cry(s, w, { i, x: j.x, y: j.y, town: j.town, what: j.what }, raiseAlarm); continue; }
      haltNpc(s, w, i, raiseAlarm); break;
    }
  }
  return n;
}

// Réponses du héros interpellé (null si personne ne l'interpelle) ; .text : ce qu'on lui dit ; .by : qui.
export function haltChoices(s) {
  const L = lk(s), J = L.job; if (!L.halt || !J) return null;
  const p = getNpc(s, s.playerIdx, P);
  return [{ k: 'h_stop', label: 'Rien. Je m\'en vais.' },
    { k: 'h_lie', label: J.what === 'chest' ? 'C\'est mon coffre : la clé s\'est tordue.' : J.what === 'door' ? 'C\'est chez moi : la clé s\'est cassée dans la serrure.' : J.what === 'winch' ? 'Le sergent m\'envoie graisser le treuil.' : 'Le sergent m\'envoie vérifier ce verrou.' },
    { k: 'h_coin', label: `Tiens. Tu n'as rien vu. (${HALT.bribe} c)`, off: p.copper < HALT.bribe }, { k: 'h_fight', label: 'Dégainer.' }];
}
haltChoices.by = (s) => { const H = s.lk && s.lk.halt; return H ? H.by : -1; };
haltChoices.text = (s) => { const L = lk(s), H = L.halt, J = L.job; if (!H || !J) return ''; const w = J.what === 'winch'; return guardOf(s, H.by) ? (w ? 'Halte ! Lâche ce treuil. Qui t\'a permis d\'ouvrir ?' : 'Halte ! Lâche cette serrure. Qu\'est-ce que tu fais là ?') : owns(s, H.by, J) ? 'Hé ! C\'est ma serrure ! Qu\'est-ce que tu fabriques ?' : w ? 'Hé, toi ! Qu\'est-ce que tu fais au treuil, à cette heure ?' : 'Hé, toi ! Qu\'est-ce que tu fais à cette serrure ?'; };

// La réponse du héros -> { text, close, resume (il peut reprendre), cry, combat }.
export function haltChoose(s, k, raiseAlarm = haltChoose.alarm) {
  const L = lk(s), H = L.halt, J = L.job; if (!H || !J) return { text: '', close: true };
  const w = H.by, p = getNpc(s, s.playerIdx, P), n = getNpc(s, w, N), g = guardOf(s, w), own = owns(s, w, J);
  const pass = (text) => { J.ok[w] = s.tick + HALT.leave; L.halt = null; return { text, close: true, resume: true }; };
  if (k === 'h_stop') { L.halt = null; (L.hs || (L.hs = {}))[w] = s.day; pickStop(s, 'quit'); addOpinion(s, w, -8); return { text: g ? 'Circule. Et que je ne t\'y reprenne pas.' : 'C\'est ça. Passe ton chemin.', close: true }; }
  if (k === 'h_fight') { L.halt = null; pickStop(s, 'fight'); commit(s, deed(J), J.x, J.y, { wit: [w], town: J.town }); provoke(s, w, true); enterCombat(s, s.playerIdx); return { text: '', close: true, combat: true }; }
  if (k === 'h_coin') {
    if (p.copper < HALT.bribe) return { text: 'Tu n\'as même pas de quoi.' };
    if (g || own || !(VENAL.test(traitsOf(s, w).temper.k) || n.copper < HALT.coins)) { cry(s, w, J, raiseAlarm); return { text: g ? 'Acheter le guet ? À moi, la garde !' : 'Garde ton argent ! Au voleur !', close: true, cry: true }; }
    setNpc(s, s.playerIdx, { copper: p.copper - HALT.bribe }); setNpc(s, w, { copper: n.copper + HALT.bribe });
    return pass('Je… je n\'ai rien vu. Fais vite.');
  }
  H.n++;
  if (fooled(s, w, J, H.n)) return pass('Ah… Ces vieilles serrures. Bon courage.');
  if (own || H.n >= 2) { cry(s, w, J, raiseAlarm); return { text: own ? 'Chez toi ? C\'est MA maison ! Au voleur !' : 'À d\'autres ! Au voleur ! À la garde !', close: true, cry: true }; }
  H.t = s.tick; return { text: 'Chez toi ? Je ne t\'ai jamais vu ici.' };
}
haltChoose.alarm = null; // ward_watch.raiseAlarm, posé par homes.installHomes

// Le voleur PNJ i se met à une serrure : son adresse (même formule que le héros) dit combien de temps il y passe ; le résultat reste
// le coup de dé de locks.pickLock. -> son travail { what, id, x, y, town, d, until, halt: '' | 'stop' | 'fight', by }.
export function npcPick(s, i, what, id) {
  const L = lk(s), PJ = L.pj || (L.pj = {}); let j = PJ[i];
  if (j && j.what === what && j.id === id) return j;
  const m = mechOf(s, what, id, i), at = pickLock.at(what, id); let d = HALT.npcMin;
  if (m) { const tu = tuneOf(s, i, m); d = Math.max(HALT.npcMin, Math.min(HALT.npcMax, Math.round(autoGame(newGame(m, tu, s.seed), tu.pct / 100, i).ms / 100))); }
  const door = what === 'door' && at.r && at.r.in; // il se tient sur le seuil, face à la porte
  j = PJ[i] = { what, id, x: at.x, y: at.y, fx: door ? at.r.in[0] : at.x, fy: door ? at.r.in[1] : at.y, town: at.town, t: s.tick, d, until: s.tick + d, halt: '', by: -1, told: {} };
  s.events.push({ t: 'lock', k: 'start', what, id, idx: i, x: at.x, y: at.y, mech: m ? m.k : '', tick: s.tick });
  return j;
}
npcPick.end = (s, i) => { const PJ = s.lk && s.lk.pj; if (!PJ || !PJ[i]) return; const j = PJ[i]; delete PJ[i]; s.events.push({ t: 'lock', k: 'stop', what: j.what, id: j.id, idx: i, x: j.x, y: j.y, why: 'end', tick: s.tick }); };
npcPick.of = (s, i) => (s.lk && s.lk.pj && s.lk.pj[i]) || null;

// by interpelle le voleur i : 'stop' il lâche et file, 'fight' il se bat, '' s'il ne crochète pas (ou a déjà répondu).
export function haltNpc(s, by, i, raiseAlarm = haltChoose.alarm) {
  const j = npcPick.of(s, i); if (!j || j.halt) return '';
  const how = BRAVE.test(traitsOf(s, i).temper.k) && judge(s, i, by).k !== 'shun' ? 'fight' : 'stop', hero = by === s.playerIdx, e = s.ext[i];
  j.halt = how; j.by = by; if (e) delete e.calm;
  s.events.push({ t: 'lock', k: 'halt', idx: by, tg: i, what: j.what, id: j.id, x: j.x, y: j.y, tick: s.tick }, { t: 'lock', k: 'reply', idx: i, by, how, x: j.x, y: j.y, tick: s.tick });
  const R = s.react || (s.react = {}), chase = !hero && (guardOf(s, by) || isFighter(getNpc(s, by, N), s.ext[by]));
  if (how === 'fight') { if (hero) { provoke(s, i, true); enterCombat(s, s.playerIdx); } else R[i] = { act: 'engage', tg: by, t: s.tick + 450 }; }
  if (chase) R[by] = { act: 'engage', tg: i, t: s.tick + 450 }; else if (!hero && how === 'fight' && raiseAlarm) raiseAlarm(s, j.town, by, i, 'bandit'); // le passant attaqué crie
  return how;
}
// Le voleur au travail que le héros p voit, à portée de voix : le geste « Interpeller » (gameplay.findInteraction), ou null.
haltNpc.find = (s, p) => {
  const PJ = s.lk && s.lk.pj; if (!PJ) return null;
  for (const k in PJ) {
    const j = PJ[k], n = j.halt ? null : getNpc(s, +k, N), d = n ? cheb(p, n.gridX, n.gridY) : 99;
    if (n && n.bitFlags & FL.ALIVE && d <= Math.min(HALT.near, Math.max(2, seeRange(REP.see, lightAt(s, j.x, j.y))))) return { kind: 'halt', idx: +k, label: 'Interpeller', name: 'Crocheteur', x: n.gridX, y: n.gridY, dist: d };
  }
  return null;
};
haltNpc.say = (how) => (how === 'fight' ? '« Hé, toi ! » Il lâche la serrure et dégaine : « Mêle-toi de tes affaires ! »' : how === 'stop' ? '« Hé, toi ! » Il sursaute, lâche la serrure et détale.' : 'Il a déjà filé.');
