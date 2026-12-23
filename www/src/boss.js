// www/src/boss.js — Travailler pour un patron (pur, 0 DOM/Three/aléa). Tout habitant qui tient un métier (forgeron, meunier, fermier,
// pêcheur, bûcheron, mineur, maçon, chasseur, palefrenier, marchand, aubergiste, prêtre, herboriste, mage, porion de la mine, maire)
// peut prendre un bras de plus s'il a de la place : assez d'ouvrage (le métier tourne : livelihood.tradeRuns), un bourg qui paie, et
// pas déjà tout son monde. Le héros le lui demande en parlant (boss_talk.js), un habitant sans ouvrage aussi (boss_npc.js) : même
// règle pour tous. Celui qu'il prend vit à ses heures (son emploi du temps : npc_routine.scheduleAct, décalage compris) et à son
// ouvrage ; le patron le chasse s'il ne tient pas ses heures (boss_day.js, boss_npc.js). Sauvegardé : s.w.jb = { h : contrat du héros,
// L : contrats entre habitants [commis, eid, patron, eid, métier, jour, avertissements, jours faits, ancien rôle, x, y, gs],
// nb : renvois [eid du patron, jour] }. Ancien emploi du commis gardé pour le lui rendre ; ext.jt = métier tenu chez le patron.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { npcRole } from './npc_look.js';
import { scheduleAct } from './npc_routine.js';
import { tradeOf, tradeRuns, TRADES } from './livelihood.js';
import { worldOf, frozen } from './climate.js';
import { townOf } from './economy.js';
import { willOf, affOf, favor } from './mind_will.js';
import { TX } from './textile_jobs.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}, W = {};
// Métier du patron -> [bras qu'il prend, famille de geste (knack.FAM), rayon de l'ouvrage (cases), rôle du commis (npc_look), métier du héros s'il diffère]
export const POST = Object.freeze({
  smith: [1, 'hammer', 4, 'smith'], miller: [1, 'pot', 4, 'farmer'], farmer: [2, 'sickle', 9, 'farmer'], fisher: [1, 'rod', 9, 'farmer'],
  logger: [2, 'hatchet', 10, 'farmer'], miner: [2, 'pickaxe', 8, 'farmer'], mason: [2, 'pickaxe', 6, 'farmer'], hunter: [1, 'knife', 10, 'hunter'],
  groom: [1, 'tame', 5, 'hunter'], merchant: [1, 'haggle', 4, 'merchant'], innkeeper: [2, 'pot', 4, 'merchant'], priest: [1, 'bandage', 4, 'priest'],
  herbalist: [1, 'mortar', 5, 'priest'], mage: [1, 'rite', 4, 'scholar'],
  foreman: [3, 'pickaxe', 7, '', 'putter'], mayor: [1, 'sword', 0, '', 'watch'], ...TX.post }); // porion : herscheur à la berline ; maire : milicien dans le bourg (le héros seul)
export const TKEYS = Object.freeze(Object.keys(POST)); // code du métier dans les contrats : ne jamais réordonner
// late : minutes de grâce ; gone : absence tolérée en fin de journée ; idle : part d'ouvrage exigée ; tol : avertissements avant la porte ;
// hand : part du gage d'un commis habitant ; max : contrats entre habitants ; ban : jours sans reprendre celui qu'on a chassé ; mend : bons jours qui effacent un avertissement
export const JOB = Object.freeze({ late: 30, gone: 15, idle: 0.35, tol: 3, hand: 0.6, max: 16, ban: 7, mend: 4, near: 3, rank: [0.5, 0.7, 1, 1.15, 1.3] });
const KIND = { guard: 'guard', scout: 'roamer', hunter: 'roamer' }; // emploi du temps (comme mind.js)
const WORK = /^(work|wander|patrol|drill)$/;
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, W).bitFlags & FL.ALIVE);

export function jobsOf(s) { const w = worldOf(s); return w.jb || (w.jb = { h: null, L: [], nb: [] }); }
export const heroJob = (s) => { const J = s.w && s.w.jb; return J && J.h ? J.h : null; };
export const handOf = (s, i) => { const J = s.w && s.w.jb; return J ? J.L.find((c) => c[0] === i) || null : null; };
export const tradeOfPost = (t) => (POST[t] && POST[t][4]) || t; // métier que tient celui qu'on prend (herscheur chez le porion)
export const tradeFr = (t) => ((TRADES[tradeOfPost(t)] || [t])[0]);

// Métier pour lequel i peut prendre quelqu'un, ou '' : adulte, vivant, civil, d'un bourg ou d'une mine, métier qui embauche.
export function bossTrade(s, i) {
  if (!alive(s, i) || i === s.playerIdx) return '';
  const n = getNpc(s, i, B), e = s.ext[i]; if (!e || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PRISON) || !(n.bitFlags & FL.CIVIL) || (n.ageLife & 7) < 3 || e.follow || e.jt) return '';
  const t = tradeOf(s, i, n, e); return POST[t] && (e.town !== undefined || e.mine) ? t : '';
}
// Où se fait l'ouvrage du patron b : { x, y, r } (cases). Le maire : tout le bourg.
export function workSpot(s, b) {
  const e = s.ext[b] || {}, t = tradeOf(s, b, getNpc(s, b, B), e), T = SETTLEMENTS[e.town];
  if (t === 'mayor' && T) return { x: Math.round(T.x), y: Math.round(T.y), r: (T.r | 0) + 4, f: null };
  const w = e.work || e.home || [getNpc(s, b, B).gridX, getNpc(s, b, B).gridY];
  return { x: w[0], y: w[1], r: POST[t] ? POST[t][2] : 4, f: e.wf || null };
}

// Heures du patron b ce jour : { a début, l0 repas, l1 reprise, z fin } en minutes (repas absent : l0 = l1 = z). Cache du jour s._jsh.
export function shiftOf(s, b) {
  const C = s._jsh && s._jsh.d === s.day ? s._jsh : (s._jsh = { d: s.day, m: new Map() }); let o = C.m.get(b);
  if (o) return o;
  const kind = KIND[npcRole(getNpc(s, b, B), s.ext[b])] || 'civil', at = (m) => scheduleAct(kind, m, b, s.seed | 0, 0);
  let a = -1, l0 = -1, l1 = -1, z = -1;
  for (let m = 240; m < 1440 && z < 0; m += 5) {
    const v = at(m), w = WORK.test(v);
    if (a < 0) { if (w) a = m; } else if (l0 < 0 && v === 'eat') l0 = m; else if (l0 >= 0 && l1 < 0 && w) l1 = m; else if (!w && v !== 'eat' && (l0 < 0 || l1 >= 0)) z = m;
  }
  if (a < 0) a = 420; if (z < 0) z = 1110; if (l0 < 0 || l1 < 0) l0 = l1 = z;
  o = { a, l0, l1, z, len: z - a - (l1 - l0) }; C.m.set(b, o); return o;
}
export const onShift = (sh, m) => (m >= sh.a && m < sh.l0) || (m >= sh.l1 && m < sh.z);
export const hhmm = (m) => `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;

// Bras déjà pris par b (habitants et héros).
export function handsOf(s, b) { const J = jobsOf(s); return J.L.filter((c) => c[2] === b).length + (J.h && J.h.b === b ? 1 : 0); }
// Gage du jour pour le métier t chez un patron du bourg tn, au rang r (0 novice … 4 génie) ; habitant : part d'un commis.
export function wageOf(s, t, tn, r = 2) {
  const T = TRADES[tradeOfPost(t)] || TRADES.site, base = T[s.season === 1 ? 2 : 1] || T[1] || 3, run = tn !== undefined && tn >= 0 ? tradeRuns(s, t, tn) : 1;
  return Math.max(1, Math.round(base * run * (r < 0 ? JOB.hand : JOB.rank[Math.max(0, Math.min(4, r))])));
}
// Patience du patron : avertissements avant la porte (le bon cœur en garde un de plus, le dur un de moins).
export function tolOf(s, b) { const k = willOf(s, b).kind; return JOB.tol + (k > 0.62 ? 1 : 0) - (k < 0.28 ? 1 : 0); }

// b a-t-il de la place ? -> { ok, why, t } ; why : none (pas de métier qui embauche), full, idle (pas d'ouvrage), poor (le bourg ne paie plus), winter.
export function roomAt(s, b) {
  const t = bossTrade(s, b); if (!t) return { ok: false, why: 'none', t };
  if (handsOf(s, b) >= POST[t][0]) return { ok: false, why: 'full', t };
  const tn = (s.ext[b] || {}).town;
  if (t === 'fisher' && frozen(s)) return { ok: false, why: 'winter', t };
  if (tn !== undefined && tradeRuns(s, t, tn) < 1) return { ok: false, why: 'idle', t };
  const T = tn !== undefined ? townOf(s, tn) : null; if (T && T.c < wageOf(s, t, tn) * 6) return { ok: false, why: 'poor', t };
  return { ok: true, why: '', t };
}
// Le patron b prendrait-il w ? -> { ok, why, t } ; en plus de roomAt : ban (il l'a chassé), wary (il ne s'y fie pas), busy (w sert ailleurs), same.
export function askRoom(s, w, b) {
  const J = jobsOf(s), be = getNpc(s, b, B).entityId, h = w === s.playerIdx ? J.h : handOf(s, w);
  if (h && (w === s.playerIdx ? h.b : h[2]) === b) return { ok: false, why: 'same', t: bossTrade(s, b) };
  if (w === s.playerIdx && J.nb.some((x) => x[0] === be && s.day - x[1] < JOB.ban)) return { ok: false, why: 'ban', t: bossTrade(s, b) };
  const R = roomAt(s, b); if (!R.ok) return R;
  if (h) return { ok: false, why: 'busy', t: R.t };
  if (affOf(s, b, w) < -15) return { ok: false, why: 'wary', t: R.t };
  return R;
}

// Engage w chez b (le héros : contrat J.h ; un habitant : son rôle, son poste et son métier changent, l'ancien est gardé).
export function hireAt(s, w, b, t = bossTrade(s, b)) {
  const J = jobsOf(s), be = getNpc(s, b, B).entityId, sh = shiftOf(s, b), m = s.minute;
  if (w === s.playerIdx) {
    J.h = { b, be, t: TKEYS.indexOf(t), d0: s.day, st: 0, dw: 0, gs: 0, ow: 0, d: s.day, in: -1, lp: -1, pr: 0, wk: 0, ph: m >= sh.z ? 2 : m >= sh.a ? 1 : 0, ms: 0 }; // pris en cours de journée : pas de retard compté ; le soir : on commence demain
  } else {
    const e = s.ext[w], o = s.ext[b] || {}; if (!e) return false;
    J.L.push([w, getNpc(s, w, N).entityId, b, be, TKEYS.indexOf(t), s.day, 0, 0, e.job || '', e.work ? e.work[0] : null, e.work ? e.work[1] : null, 0]);
    if (e.job === 'beggar') { delete e.w0; delete e.j0; delete e.poor; } // il quitte la place : il a de l'ouvrage
    e.jt = t; e.job = POST[t][3]; const wk = o.work || o.home; if (wk) { e.work = [wk[0], wk[1]]; if (o.wf) e.wf = [o.wf[0], o.wf[1]]; } if (!e.kn) e.kn = {}; // la main apprend (knack.js)
    if (s.rt) s.rt[w] = null;
  }
  favor(s, w, b, 6); s.events.push({ t: 'job_hire', idx: w, by: b, k: t, tick: s.tick });
  return true;
}
// w quitte b (chassé : why = la faute ; parti de lui-même : why = 'quit' ; patron mort : 'gone'). Le commis retrouve son ancien emploi.
export function leaveJob(s, w, why) {
  const J = jobsOf(s);
  if (w === s.playerIdx) { const h = J.h; if (!h) return false; J.h = null; if (why !== 'quit' && why !== 'gone') { J.nb.push([h.be, s.day]); if (J.nb.length > 8) J.nb.shift(); favor(s, h.b, w, -12); } s.events.push({ t: 'job_fire', idx: w, by: h.b, why, tick: s.tick }); if (s.wt) s.wt.jw = null; return true; }
  const k = J.L.findIndex((c) => c[0] === w); if (k < 0) return false; const c = J.L[k], e = s.ext[w]; J.L.splice(k, 1);
  if (e) { delete e.jt; if (e.job !== 'beggar') { if (c[8]) e.job = c[8]; else delete e.job; if (c[9] !== null) e.work = [c[9], c[10]]; else delete e.work; delete e.wf; } if (s.rt) s.rt[w] = null; }
  if (why !== 'quit' && why !== 'gone' && alive(s, c[2])) favor(s, c[2], w, -12);
  s.events.push({ t: 'job_fire', idx: w, by: c[2], why, tick: s.tick });
  return true;
}
