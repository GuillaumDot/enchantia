// www/src/boss_npc.js — Les habitants entre eux : chercher une place, être pris, arriver en retard, se faire chasser, apprendre, partir
// (pur, 0 DOM/Three/aléa). Même règle que pour le héros (boss.askRoom, hireAt, leaveJob, tolOf). Chaque jour (simDay) : un habitant
// sans ouvrage (mendiant, journalier ou au foyer sans le sou) par bourg se met en tête d'aller demander une place à un patron du bourg qui en a
// (ext.sk) ; il y va (but du cerveau commun 'seek', geste 'ask') et le patron le prend ou non. Le commis vit aux heures de son patron
// et à son ouvrage (ext.work, ext.wf), touche 6 sur 10 du gage (livelihood.wageDue), apprend le métier (knack, tours de main TECH au 2e,
// 5e, 9e jour). Selon sa paresse (mind_will), il traîne au lit certains matins (crochet de la routine : stepNpcRoutines.habit) ; le
// patron le rabroue, et au-delà de sa patience le met à la porte ; un bourg qui ne paie plus, un métier sans ouvrage : le commis s'en va.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { POST, TKEYS, JOB, jobsOf, roomAt, askRoom, hireAt, leaveJob, tolOf, shiftOf, wageOf } from './boss.js';
import { SEEK, YES } from './boss_lines.js';
import { jobSay, teach, bossName } from './boss_day.js';
import { tradeOf, tradeRuns } from './livelihood.js';
import { townOf } from './economy.js';
import { knackUse } from './knack.js';
import { willOf } from './mind_will.js';
import { inBubble } from './mind_go.js';

const FL = MATH_CAPS.FLAGS, A = {}, C = {}, NOHIRE = { mayor: 1, foreman: 1 }; // le maire et le porion ne prennent que le héros
export const SEEKER = Object.freeze({ odds: 2, poor: 40, sc: 75, ask: 6, fault: 0.03, lazy: 0.22, learn: 8, days: [2, 5, 9] });
const ok = (s, i, eid) => i >= 0 && i < s.npcCount && getNpc(s, i, A).entityId === eid && !!(getNpc(s, i, A).bitFlags & FL.ALIVE);
const late = (s) => (s.wt && s.wt.jl && s.wt.jl.d === s.day ? s.wt.jl.m : null);
const say2 = (s, a, b, ta, tb) => { if (inBubble(s, getNpc(s, a, C))) { jobSay(s, a, b, ta); if (tb) jobSay(s, b, a, tb); } };

// Cherche-t-il de l'ouvrage ? Adulte civil d'un bourg, ni compagnon ni commis, mendiant, ou journalier ou au foyer sans le sou.
function seeker(s, i) {
  const n = getNpc(s, i, A), e = s.ext[i]; if (!e || i === s.playerIdx || e.follow || e.jt || e.town === undefined) return false;
  if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & (FL.EMPLOYEE | FL.PRISON | FL.HOSTILE) || (n.ageLife & 7) < 3) return false;
  const t = tradeOf(s, i, n, e); return t === 'beggar' || ((t === 'home' || t === 'peasant' || t === 'site') && (n.copper | 0) < SEEKER.poor); // journalier, au foyer : sans le sou, il cherche mieux
}

// Le jour : contrats vérifiés, retards du matin décidés, savoir, renvois, départs ; puis les nouveaux qui cherchent.
export function bossNpcDay(s) {
  const J = jobsOf(s), jl = new Map(); if (!s.wt) s.wt = {}; s.wt.jl = { d: s.day, m: jl };
  for (const c of J.L.slice()) {
    const [w, we, b, be, tc] = c, t = TKEYS[tc];
    if (!ok(s, w, we) || !ok(s, b, be)) { leaveJob(s, w, 'gone'); continue; }
    const tn = (s.ext[b] || {}).town, T = tn !== undefined ? townOf(s, tn) : null, h = hash2D(w, s.day, s.seed | 0);
    if ((tn !== undefined && tradeRuns(s, t, tn) < 1) || (T && T.c < wageOf(s, t, tn, -1) * 2 && h % 3 === 0)) { say2(s, w, b, SEEK.quit); leaveJob(s, w, 'quit'); continue; }
    if (s.day > c[5] && (h % 1000) / 1000 < SEEKER.fault + SEEKER.lazy * willOf(s, w).sloth) { // il traînera au lit ce matin
      c[6]++; c[11] = 0; jl.set(w, [shiftOf(s, b).a + 40 + ((h >>> 10) % 60), 0]);
      s.events.push({ t: 'job_warn', idx: w, by: b, why: 'late', n: c[6], tick: s.tick });
      if (c[6] >= tolOf(s, b)) { say2(s, b, w, SEEK.fire, SEEK.plead); leaveJob(s, w, 'late'); continue; }
    } else if (++c[11] >= JOB.mend && c[6] > 0) { c[6]--; c[11] = 0; }
    c[7]++; knackUse(s, w, POST[t][1], SEEKER.learn);
    if (SEEKER.days.includes(c[7])) teach(s, w, t, b);
  }
  const room = new Map(); // patrons qui ont de la place, par bourg
  for (let b = 0; b < s.npcCount; b++) { const R = roomAt(s, b); if (R.ok && !NOHIRE[R.t]) { const tn = s.ext[b].town; if (tn !== undefined) (room.get(tn) || room.set(tn, []).get(tn)).push(b); } }
  const seen = new Set(); let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e) continue;
    if (e.sk && e.sk[2] < s.day) delete e.sk;
    if (J.L.length + k >= JOB.max || seen.has(e.town) || !room.has(e.town) || hash2D(i, s.day, 17) % SEEKER.odds || !seeker(s, i)) continue;
    const L = room.get(e.town), b = L[hash2D(i, s.day, 29) % L.length]; if (!askRoom(s, i, b).ok) continue;
    e.sk = [b, getNpc(s, b, C).entityId, s.day]; seen.add(e.town); k++;
  }
  return k;
}

// But du cerveau commun (chooseGoal.more) : aller demander la place qu'il a en tête aujourd'hui.
export function seekGoal(s, i, act) {
  const e = s.ext[i]; if (!e || !e.sk || e.sk[2] !== s.day || act === 'eat' || !ok(s, e.sk[0], e.sk[1])) return null;
  return { k: 'seek', sc: SEEKER.sc, S: [{ k: 'ask', to: e.sk[0] }], o: { mem: 'seek' } };
}
// Geste 'ask' (runStep.more) : aller jusqu'au patron, lui parler, être pris ou non.
export function askVerb(s, i, m, st, now, n, e, near) {
  const R = askVerb.R, b = st.to; if (!R || !ok(s, b, (e.sk || [])[1])) { delete e.sk; return -1; }
  const [x, y] = R.spot(s, b), g = R.reach(s, i, m, x, y, 1); if (g <= 0) return g;
  if (!m.said) { m.said = 1; say2(s, i, b, SEEK.ask); }
  if (near && R.beat(m, now)) R.gesture(s, i, 'env', 'talk', 'talk', x, y);
  if (R.busy(m, now, SEEKER.ask)) return 0;
  delete e.sk; const A1 = askRoom(s, i, b);
  if (!A1.ok) { say2(s, b, i, SEEK.no); s.events.push({ t: 'job_no', idx: i, by: b, why: A1.why, tick: s.tick }); return -1; }
  hireAt(s, i, b, A1.t); say2(s, b, i, YES[A1.t] + ' ' + SEEK.yes, SEEK.thanks);
  return 1;
}
askVerb.R = null; // mind_verbs.runStep (reach, busy, beat, gesture, spot), posé par boss_tick

// Crochet de la routine (stepNpcRoutines.habit) : le commis en retard dort encore quand l'ouvrage commence.
export function lateAct(s, i, act) { const L = late(s), v = L && L.get(i); return v && s.minute < v[0] && act === 'work' ? 'sleep' : act; }

// Chaque minute : le commis en retard arrive, le patron le rabroue (dans la bulle du héros seulement).
export function stepBossNpc(s) {
  const L = late(s); if (!L || !L.size) return;
  for (const [w, v] of L) {
    if (v[1] || s.minute < v[0]) continue; v[1] = 1;
    const c = jobsOf(s).L.find((x) => x[0] === w); if (c) say2(s, c[2], w, SEEK.late, SEEK.sorry);
  }
}
// Ce que dit celui qui va demander une place (mind.mindLine.more).
export const seekLine = (s, i, m) => (m.k === 'seek' && s.ext[i] && s.ext[i].sk ? `Je vais demander de l'ouvrage à ${bossName(s, s.ext[i].sk[0])}.` : '');
