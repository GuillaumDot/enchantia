// www/src/boss_day.js — La journée du héros chez son patron (pur, 0 DOM/Three/aléa). Il vit aux heures du patron (boss.shiftOf) et à
// son ouvrage (boss.workSpot) : « Travailler » (bouton Action à l'ouvrage) fait les gestes du métier (gest_trade.TRADE_WORK), la main
// apprend (knack.knackUse) et le patron montre ses tours de main (TECH, au 1er, 3e et 6e jour, avec le savoir de lore.js). Le matin, il
// accueille ou reproche le retard, paie ce qu'il doit et confie la tâche du jour (une vraie quête : quests.js) ; le soir, il paie selon
// l'ouvrage fait (caisse du bourg, puis sa bourse) ou le doit si l'on n'est plus là. Retard, travail avant l'heure, départ avant la fin,
// absence, oisiveté, tâche non faite : un avertissement ; au-delà de sa patience (boss.tolOf), la porte. Quatre bons jours en effacent un.
// Pas à pas par phases (0 avant, 1 journée, 2 close) : un sommeil ou une attente qui saute des heures ne casse rien.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { POST, TKEYS, JOB, heroJob, workSpot, shiftOf, onShift, hhmm, wageOf, tolOf, leaveJob, tradeOfPost } from './boss.js';
import { TECH, MIS, STRIKE, LAST, FIRE, PAY, GREET, EARLY, PRIME } from './boss_lines.js';
import { knackUse, rankOf } from './knack.js';
import { learnLore, LKEY } from './lore.js';
import { TRADE_WORK } from './gest_trade.js';
import { townWage } from './economy.js';
import { payOut } from './outfit.js';
import { questLog, trackQuest, MAX_QUESTS } from './quests.js';
import { placeOf, townNear } from './quest_data.js';
import { inBubble } from './mind_go.js';
import { shortName } from './npc_names.js';
import { bossNeed, feedTown, QUOTA } from './job_quota.js';

const FL = MATH_CAPS.FLAGS, B = {}, P = {}, USE = 8; // act_rank.PRIO.use
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const news = (s, t) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(t); };
const wt = (s) => s.wt || (s.wt = {});
export const bossName = (s, b) => shortName(getNpc(s, b, B), s.ext[b]);

// i parle à to : bulle près du héros (mate_fx lit job_say) ; ce qu'on dit au héros s'écrit aussi en bas de l'écran.
export function jobSay(s, i, to, text) {
  if (inBubble(s, getNpc(s, i, B))) { const k = s.events.reduce((a, x) => a + (x.t === 'job_say' && x.idx === i && x.tick === s.tick ? 1 : 0), 0); s.events.push({ t: 'job_say', idx: i, to, text, late: k * 4, tick: s.tick }); } // deux répliques du même : la 2e attend (une bulle écrase l'autre)
  if (to === s.playerIdx) news(s, `${bossName(s, i)} : « ${text} »`);
}
// Le héros est-il à l'ouvrage (dans le rayon du poste, ou à 3 cases du patron) ?
export function atWork(s, h) {
  const p = getNpc(s, s.playerIdx, P), W = workSpot(s, h.b), n = getNpc(s, h.b, B);
  return cheb(p.gridX, p.gridY, W.x, W.y) <= W.r || cheb(p.gridX, p.gridY, n.gridX, n.gridY) <= JOB.near;
}
const mission = (s, h) => (s.quests || []).find((q) => q.jb && q.giver === h.be && q.day === h.d) || null;
// Boucle de travail du métier tenu, une par tranche de 20 min.
export const jobClip = (s, h) => { const L = TRADE_WORK[tradeOfPost(TKEYS[h.t])] || TRADE_WORK.peasant; return L[((s.minute / 20) | 0) % L.length]; };

// Paie : la caisse du bourg du patron d'abord (comme ses gages), puis sa bourse (outfit.payOut). Retourne ce qui est versé.
function payHero(s, b, c) {
  if (!(c > 0)) return 0;
  const tn = (s.ext[b] || {}).town, got = tn !== undefined ? townWage(s, tn, c) : 0;
  if (got) setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, P).copper + got });
  return got + (c > got ? payOut(s, b, c - got) : 0);
}
// Ce qu'il doit (journées non touchées) : payé quand on le voit. Le reste reste dû (bourg à sec).
export function payOwed(s, h) {
  if (!(h.ow > 0)) return 0; const p = payHero(s, h.b, h.ow); h.ow -= p;
  if (p) jobSay(s, h.b, s.playerIdx, `Tiens, ce que je te devais : ${p} cuivre${p > 1 ? 's' : ''}.`);
  return p;
}

// Tâche du jour : une quête du métier (fetch : rapporter ; visit, deliver : un lieu à 30-160 cases), comptée dans la journée.
export function giveMission(s, h) {
  if (h.ms || questLog(s).length >= MAX_QUESTS) return null;
  const L = MIS[TKEYS[h.t]], w = bossNeed(s, (s.ext[h.b] || {}).town, TKEYS[h.t]); if (!w && (!L || !L.length)) return null;
  const r = hash2D(s.day, h.be, s.seed | 0), d = w ? ['fetch', w.item, w.n, w.say] : L[r % L.length], g = getNpc(s, h.b, B); // ce qui manque au bourg passe avant les ouvrages ordinaires
  const q = { giver: h.be, idx: h.b, role: 'job', key: d[1], n: d[2], reward: 0, done: false, day: h.d, kind: d[0], ch: 0, have: 0, jb: 1, say: d[3],
    who: bossName(s, h.b), at: townNear(g.gridX, g.gridY), rwT: 'compté dans ta journée', endT: 'Bien. Je le compte dans ta journée.' };
  if (Array.isArray(d[1])) {
    let pl = null; const K = d[1], o = r % K.length;
    for (let k = 0; k < K.length && !pl; k++) { const c = placeOf(K[(o + k) % K.length]), dd = c ? Math.hypot(c.x - g.gridX, c.y - g.gridY) : 0; if (dd > 30 && dd < 160) { pl = c; q.key = K[(o + k) % K.length]; } }
    if (!pl) return null;
    Object.assign(q, { x: pl.x, y: pl.y, r: pl.r, place: pl.name });
  }
  q.ti = 'Ouvrage : ' + (q.place || q.who); if (w) q.good = w.good;
  (s.quests || (s.quests = [])).push(q); h.ms = 1;
  if (!questLog(s).some((x) => x.tr)) trackQuest(s, q);
  jobSay(s, h.b, s.playerIdx, d[3]);
  return q;
}

// Un tour de main du métier : ce que dit le patron, les points de geste, le savoir. ext.tq[métier] = tours déjà appris (3 au plus).
export function teach(s, i, t, from) {
  const e = s.ext[i]; if (!e) return null;
  const tq = e.tq || (e.tq = {}), k = tq[t] | 0, T = TECH[t]; if (!T || k >= T.length) return null;
  const c = T[k]; tq[t] = k + 1;
  knackUse(s, i, POST[t][1], c[2]);
  if (c[3] && LKEY[c[3]] !== undefined) learnLore(s, i, LKEY[c[3]], from);
  s.events.push({ t: 'job_tech', idx: i, by: from, k: t, n: k, tick: s.tick });
  return c;
}

// Fin du contrat du héros (chassé, parti, patron mort) : la tâche du jour tombe, ce qui est dû est payé.
export function endJob(s, h, why) {
  const q = (s.quests || []).find((x) => x.jb && x.giver === h.be && !x.done);
  if (q) { q.done = true; q.fail = 2; q.end = s.day; if (q.tr) trackQuest(s, questLog(s)[0] || null); }
  if (why !== 'gone') payOwed(s, h);
  return leaveJob(s, s.playerIdx, why);
}
// Un avertissement (why) ; au-delà de la patience du patron, la porte (ce qu'il doit est payé). Retourne vrai si chassé.
export function strike(s, h, why) {
  h.st++; h.gs = 0; const tol = tolOf(s, h.b);
  if (h.st >= tol) { jobSay(s, h.b, s.playerIdx, FIRE[why]); endJob(s, h, why); return true; }
  jobSay(s, h.b, s.playerIdx, STRIKE[why] + (h.st === tol - 1 ? LAST : ''));
  s.events.push({ t: 'job_warn', idx: s.playerIdx, by: h.b, why, n: h.st, tick: s.tick });
  return false;
}

// Fin de journée : faute la plus grave (absence, départ, tâche, oisiveté ; aucune le jour de l'embauche), paie, tour de main.
function closeDay(s, h, here) {
  const sh = shiftOf(s, h.b), t = TKEYS[h.t], first = h.d === h.d0, q = mission(s, h); h.ph = 2; if (wt(s).jw) s.wt.jw = null;
  if (q && !q.done) { q.done = true; q.fail = 2; q.end = s.day; if (q.tr) trackQuest(s, questLog(s)[0] || null); }
  const len = Math.max(60, sh.len), came = h.in >= 0 || h.pr > 0;
  const why = first ? '' : !came ? 'absent' : h.lp < sh.z - JOB.gone ? 'left' : q && q.fail ? 'mission' : h.wk < len * JOB.idle ? 'idle' : '';
  const frac = Math.max(0, Math.min(1, (h.wk + 0.3 * Math.max(0, h.pr - h.wk)) / (len * 0.75)));
  const tn = (s.ext[h.b] || {}).town, wage = wageOf(s, t, tn, rankOf(s, s.playerIdx, POST[t][1])), prime = came && q && !q.fail && feedTown(s, tn, q) ? Math.max(1, Math.round(wage * QUOTA.prime)) : 0; // il a rapporté ce qui manquait au bourg
  const due = came ? Math.round(wage * frac) + prime : 0;
  if (here && due) { const p = payHero(s, h.b, due); h.ow += due - p; jobSay(s, h.b, s.playerIdx, PAY(p, frac < 0.8) + (prime ? PRIME(prime) : '')); } else h.ow += due;
  if (came) s.events.push({ t: 'quota_done', idx: s.playerIdx, by: h.b, ok: !why, tick: s.tick });
  s.events.push({ t: 'job_day', idx: s.playerIdx, by: h.b, pay: due, why, tick: s.tick });
  if (came && h.wk >= len * JOB.idle) { h.dw++; if (h.dw === 1 || h.dw === 3 || h.dw === 6) { const c = teach(s, s.playerIdx, t, h.b); if (c) { jobSay(s, h.b, s.playerIdx, c[1]); news(s, `Tour de main appris : ${c[0]}`); } } }
  if (why) return strike(s, h, why);
  if (!first && h.st > 0 && ++h.gs >= JOB.mend) { h.st--; h.gs = 0; news(s, `${bossName(s, h.b)} te fait de nouveau confiance.`); }
  return false;
}

// Une minute de la journée de travail du héros (sim_core, au changement de minute).
export function stepBossDay(s) {
  const h = heroJob(s); if (!h || s.playerIdx < 0) return;
  const n = getNpc(s, h.b, B);
  if (n.entityId !== h.be || !(n.bitFlags & FL.ALIVE)) { news(s, 'Ton patron n\'est plus. Tu n\'as plus d\'ouvrage.'); endJob(s, h, 'gone'); return; }
  if (h.d !== s.day) { if (h.ph < 2 && closeDay(s, h, false)) return; Object.assign(h, { d: s.day, in: -1, lp: -1, pr: 0, wk: 0, ph: 0, ms: 0, rm: 0, ea: 0 }); }
  if (h.ph === 2) return;
  const sh = shiftOf(s, h.b), m = s.minute, here = atWork(s, h), w = wt(s), jw = w.jw, on = onShift(sh, m);
  if (h.ph === 0) {
    if (!h.rm && m >= sh.a - 45 && m < sh.a) { h.rm = 1; news(s, `Ouvrage chez ${bossName(s, h.b)} à ${hhmm(sh.a)}.`); }
    if (m < sh.a) return; h.ph = 1;
  }
  if (m >= sh.z) { closeDay(s, h, here); return; }
  if (here && on) { h.pr++; h.lp = m; }
  if (here && h.in < 0) {
    h.in = m;
    if (h.d !== h.d0 && m > sh.a + JOB.late) { if (strike(s, h, 'late')) return; } else jobSay(s, h.b, s.playerIdx, GREET[hash2D(s.day, h.be, 7) % GREET.length]);
    payOwed(s, h); giveMission(s, h);
  }
  const q = h.ms === 1 ? mission(s, h) : null;
  if (q && q.done) { h.ms = 2; if (!q.fail) h.wk += 60; }
  else if (q && on && !here) { h.pr++; h.lp = m; } // en course pour le patron : il est à l'ouvrage
  if (!jw) return;
  const p = getNpc(s, s.playerIdx, P);
  if (p.gridX !== jw.x || p.gridY !== jw.y || !on) { w.jw = null; if (!on && m >= sh.l0 && m < sh.l1) jobSay(s, h.b, s.playerIdx, 'On mange. On reprend à ' + hhmm(sh.l1) + '.'); return; }
  h.wk++;
  if (h.wk % 15 === 0) knackUse(s, s.playerIdx, POST[TKEYS[h.t]][1], 1);
  if (h.wk % 60 === 0) s.events.push({ t: 'quota_prog', idx: s.playerIdx, tick: s.tick }); // une heure de faite
  if ((m - jw.m0) % 3 === 0) { const W = workSpot(s, h.b), f = W.f || [n.gridX, n.gridY], c = jobClip(s, h); s.events.push({ t: 'npc_act', idx: s.playerIdx, kind: 'job', o: c, sub: c, x: f[0], y: f[1], tick: s.tick }); }
}

// Bouton Action à l'ouvrage : Travailler / Arrêter le travail (gameplay.findInteraction, par findWorldObject.all).
export function jobAct(s, p) {
  const h = heroJob(s); if (!h || h.ph === 2 || !atWork(s, h)) return null;
  const jw = s.wt && s.wt.jw, c = jobClip(s, h);
  return { kind: 'job', label: jw ? 'Arrêter le travail' : 'Travailler', name: 'Ouvrage de ' + bossName(s, h.b), sub: c, x: p.gridX, y: p.gridY, dist: 0, tier: USE };
}
// Commence ou arrête le travail. Avant l'heure : le patron refuse ; qui insiste le même jour prend un avertissement.
export function useJob(s) {
  const h = heroJob(s); if (!h) return { ok: false, text: 'Tu ne travailles pour personne.' };
  const w = wt(s); if (w.jw) { w.jw = null; return { ok: true, text: 'Tu poses tes outils.' }; }
  const sh = shiftOf(s, h.b), m = s.minute;
  if (h.ph !== 1 || !onShift(sh, m)) {
    if (m < sh.a && h.ph === 0) { if (h.ea === 1) { h.ea = 2; strike(s, h, 'early'); return { ok: false, text: STRIKE.early }; } if (!h.ea) h.ea = 1; jobSay(s, h.b, s.playerIdx, EARLY(hhmm(sh.a))); return { ok: false, text: EARLY(hhmm(sh.a)) }; }
    return { ok: false, text: m >= sh.l0 && m < sh.l1 ? 'C\'est l\'heure du repas.' : 'La journée est finie.' };
  }
  const p = getNpc(s, s.playerIdx, P); w.jw = { x: p.gridX, y: p.gridY, m0: m };
  return { ok: true, text: 'Au travail.' };
}

// Fiche du contrat pour le journal : patron, métier, heures, avertissements, journées, argent dû, tours de main appris.
export function jobCard(s) {
  const h = heroJob(s); if (!h) return null;
  const t = TKEYS[h.t], sh = shiftOf(s, h.b), e = s.ext[s.playerIdx] || {};
  return { who: bossName(s, h.b), t, hours: `${hhmm(sh.a)} - ${hhmm(sh.z)}, repas ${hhmm(sh.l0)} - ${hhmm(sh.l1)}`, st: h.st, tol: tolOf(s, h.b), dw: h.dw, ow: h.ow,
    tech: (TECH[t] || []).slice(0, (e.tq && e.tq[t]) | 0).map((c) => c[0]), working: !!(s.wt && s.wt.jw) };
}
