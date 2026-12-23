// www/src/barter_goals.js — Aller chez l'autre pour échanger (pur, 0 DOM/Three/aléa) : celui à qui l'on a dit qui a ce qu'il cherche y
// va (« swap »), celui qui sait qui cherche ce qu'il a de trop le lui porte (« peddle »), l'emprunteur honnête rapporte ce qu'on lui a
// prêté (« repay » ; le rusé et le paresseux oublient), et le jour du marché ceux qui ont à vendre ou à acheter descendent sur la place
// (« fair ») : le vendeur tient sa place et crie sa marchandise, l'acheteur va de l'un à l'autre. Buts et gestes du cerveau commun
// (mind_goals.chooseGoal.more, mind_verbs.runStep.more). État transitoire : s.wt.fr (Map bourg -> Map i -> minute de présence).
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { SETTLEMENTS } from './settlement.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { freeNear, inBubble } from './mind_go.js';
import { personOf } from './npc_names.js';
import { npcRole } from './npc_look.js';
import { townOf } from './economy.js';
import { cross } from './npc_cross.js';
import { MEET } from './npc_meet.js';
import { dealOf, doDeal, loansOf, repay, BARTER } from './barter.js';
import { wantsOf, spareOf, trader } from './barter_need.js';
import { whoFor, dropTip, tipsOf } from './barter_tips.js';
import { keeperAt, servingIn } from './stall_keep.js'; import { stallAt } from './stall_site.js';
import { dealLines, backLines, lateLines, cry, some, your, coins } from './barter_lines.js';

const N = {}, J = {}, FREE = /^(work|wander|social|eat)$/, DUTY = /^(guard|soldier|mayor|king|scout)$/;
// every : un marché tous les N jours ; open, close : heures ; stay : minutes au plus ; stand : minutes à sa place avant d'aller voir les autres
export const FAIR = Object.freeze({ every: 4, open: 8.5, close: 12, stay: 100, stand: 40, talk: 3, deals: 3, cry: 7, pop: 8 });
const TOWN = new Map(SETTLEMENTS.filter((t) => t.r > 0).map((t) => [t.id, t]));
const hh = (s, a, b) => hash2D(a * 977 + b, s.day * 1440 + (s.minute | 0), s.seed | 0) >>> 0;

// Est-ce jour de marché au bourg id ? (chaque bourg a le sien ; pas en disette, ni sous l'orage)
export function fairDay(s, id, day = s.day) { const t = TOWN.has(id) ? townOf(s, id) : null; return !!t && (t.pop | 0) >= FAIR.pop && t.want < 2 && (day + (hash2D(id, 0xfa, s.seed | 0) >>> 0)) % FAIR.every === 0; }
export function fairAt(id) { const t = TOWN.get(id), m = t && t.sq && t.sq.market; return !t ? null : m ? m : t.market ? { x0: t.market[0] - 3, x1: t.market[0] + 3, y0: t.market[1] - 3, y1: t.market[1] + 3 } : { x0: t.x - 3, x1: t.x + 3, y0: t.y - 3, y1: t.y + 3 }; }
const fairOf = (s, id) => { const T = transientOf(s), F = T.fr || (T.fr = new Map()); let M = F.get(id); if (!M || M.d !== s.day) { F.set(id, M = new Map()); M.d = s.day; } return M; };
// Qui est sur la place en ce moment (présent à la minute) : [i].
export const fairFolk = (s, id) => { const now = s.day * 1440 + (s.minute | 0); return [...fairOf(s, id)].filter(([, t]) => now - t <= 2).map(([i]) => i); };

// --- les buts ---
function repayGoal(s, i, act, W) {
  if (!FREE.test(act)) return null;
  for (const r of loansOf(s, i)) {
    const age = s.day - r[4]; if (age < 2 || (r[2] === 'copper' && (getNpc(s, i, N).copper | 0) < r[3] + 8) || !(trader(s, r[0]) || r[0] === s.playerIdx)) continue;
    const sc = 62 - 22 * W.sloth - 14 * W.greed + 8 * W.kind + ((hash2D(i, r[1], s.day) >>> 0) % 9) - 4; // le rusé, le paresseux laissent traîner
    return { k: 'repay', sc, S: [{ k: 'repay', to: r[0], key: r[2] }] };
  }
  return null;
}
// Vaut-il le détour ? Souvent il se renseigne en chemin et ne se dérange pas pour rien ; une fois sur quatre il y va quand même, et il est trop tard.
function worthIt(s, i, x, k, t) { const d = dealOf(s, i, x.j, k); if ((d && d.v !== 'no' && d.v !== 'dear') || (hash2D(i, x.j, s.day) >>> 0) % 4 === 0) return true; dropTip(s, i, t, x.j, x.k); return false; }
function swapGoal(s, i, act, W) {
  if (!FREE.test(act) || !trader(s, i)) return null;
  const M = chooseGoal.mem(s, i); if (M.swd === s.day && (M.swn | 0) >= 2) return null; // deux visites par jour au plus
  for (const w of wantsOf(s, i)) { if (w.w < 40) break; const x = whoFor(s, i, 'has', w.k); if (x && worthIt(s, i, x, x.k, 'has')) return { k: 'swap', sc: 48 + w.w * 0.3, S: [{ k: 'swap', to: x.j, key: x.k }] }; }
  if (!tipsOf(s, i).some((t) => t.t === 'need')) return null;
  for (const [k] of spareOf(s, i)) { const x = whoFor(s, i, 'need', k); if (x && worthIt(s, i, x, k, 'need')) return { k: 'peddle', sc: 42 + 10 * W.greed + 8 * W.kind, S: [{ k: 'swap', to: x.j, key: k, give: 1 }] }; }
  return null;
}
function fairGoal(s, i, act, W) {
  const h = s.minute / 60, e = s.ext[i]; if (h < FAIR.open || h > FAIR.close - 0.75 || !FREE.test(act) || s.weather === 3 || !e || e.town === undefined) return null;
  const M = chooseGoal.mem(s, i); if (M.fair === s.day || !fairDay(s, e.town) || !trader(s, i) || DUTY.test(npcRole(getNpc(s, i, N), e))) return null;
  const has = spareOf(s, i).length; if (!has && !wantsOf(s, i).length) return null;
  return { k: 'fair', sc: 48 + (has ? 8 : 0) + 8 * W.curious - 6 * W.sloth, S: [{ k: 'fair', id: e.town }], o: { mem: 'fair' } };
}

// --- les gestes ---
function visit(s, i, m, st, now, n, e, near) { // chez le voisin : demander, ou proposer
  const j = st.to, R = runStep; if (!trader(s, j)) return -1;
  const g = R.meet(s, i, m, j); if (g <= 0) return g;
  if (R.busy(m, now, FAIR.talk)) return 0;
  const M = chooseGoal.mem(s, i), h = hh(s, i, j); if (M.swd !== s.day) { M.swd = s.day; M.swn = 0; } M.swn++;
  dropTip(s, i, st.give ? 'need' : 'has', j, st.key); if (st.give) dropTip(s, i, 'need', j, 'food');
  const d = dealOf(s, i, j, st.key); if (d) { settle(s, d, h); return 1; }
  cross.say(s, i, j, { k: 'late', ...lateLines(s, i, j, st.key, st.give, h) }, h); return 1;
}
function back(s, i, m, st, now) { // rapporter ce qu'on a emprunté
  const j = st.to, R = runStep, r = loansOf(s, i).find((q) => q[0] === j && q[2] === st.key); if (!r || !(trader(s, j) || j === s.playerIdx)) return -1;
  const g = R.meet(s, i, m, j); if (g <= 0) return g;
  if (R.busy(m, now, 2)) return 0;
  return giveLoan(s, i, r) ? 1 : -1;
}
function fair(s, i, m, st, now, n, e, near) { // la place, un jour de marché
  const B = fairAt(st.id), R = runStep; if (!B) return -1;
  if (!m.fu && spareOf(s, i).length) { const o = keeperAt.free(s, st.id, n.gridX, n.gridY), S = o && stallAt(s, o.id); if (S && keeperAt.take(s, o.id, i, m)) { m.fu = now + 600; m.fp = S.back; m.fn = 0; m.fh = hash2D(i, s.day, 0xfa1) >>> 0; } } // qui a de quoi vendre prend un étal libre ; plus d'étal : à même la place
  if (!m.fu) { const w = Math.max(1, B.x1 - B.x0 - 1), d = Math.max(1, B.y1 - B.y0 - 1), h = hash2D(i, s.day, 0xfa1) >>> 0; let p = null; for (let k = 0; k < 8 && (!p || stallAt.uses(s, st.id, p[0], p[1])); k++) p = freeNear(s, B.x0 + 1 + ((h + k * 7) % w), B.y0 + 1 + (((h >>> 8) + k * 5) % d), 4, n.gridX, n.gridY); if (!p) return -1; m.fu = now + 600; m.fp = p; m.fn = 0; m.fh = h; }
  const F = fairOf(s, st.id); if (s.minute >= FAIR.close * 60 || now > m.fu || s.weather === 3) { F.delete(i); keeperAt.leave(s, i, m); return 1; }
  const mine = m.sid === undefined ? null : stallAt(s, m.sid); if (mine) { m.c = [mine.cx, mine.cy]; st.o = 'stand'; }
  if (!m.fs) { const g = R.reach(s, i, m, m.fp[0], m.fp[1], mine ? 0 : 1); if (g <= 0) return g; m.fs = now + (mine ? FAIR.stay : spareOf(s, i).length ? FAIR.stand : 0) + 1; m.fu = m.fs + (mine ? FAIR.stand : FAIR.stay - FAIR.stand); m.t = mine ? m.fs : 0; }
  F.set(i, now);
  if (now < m.fs && !(mine && now % 5 === 0 && !spareOf(s, i).length)) { if (near && (now + m.fh) % FAIR.cry === 0) shout(s, i, n, m.fh + now); return 0; } // il tient sa place, et le dit
  if (mine) { keeperAt.leave(s, i, m); m.c = null; m.t = 0; st.o = undefined; m.fs = Math.min(m.fs, now); } // tout vendu, ou l'heure passe : à son tour de voir les autres
  if (m.fj === undefined) { // l'acheteur cherche qui a ce qu'il lui faut
    if ((now + m.fh) % 5) return 0;
    let b = null; for (const j of new Set([...fairFolk(s, st.id), ...servingIn(s, st.id).map((q) => q[0])])) { if (j === i || (m.fd && m.fd.includes(j))) continue; const d = dealOf(s, i, j); if (d && d.v !== 'no' && d.v !== 'dear' && (!b || d.w > b.w)) b = { w: d.w, j }; }
    if (!b) { if (++m.fn > 3) { F.delete(i); return 1; } return 0; }
    m.fj = b.j; m.t = 0;
  }
  const g = trader(s, m.fj) ? R.meet(s, i, m, m.fj) : -1; if (g === 0) return 0;
  if (g > 0 && R.busy(m, now, FAIR.talk)) return 0;
  const j = m.fj, d = g > 0 ? dealOf(s, i, j) : null; m.fj = undefined; m.t = 0; (m.fd || (m.fd = [])).push(j);
  if (d) settle(s, d, hh(s, i, j)); return m.fd.length >= FAIR.deals ? (F.delete(i), 1) : 0;
}
function shout(s, i, n, h) { // le cri du vendeur, pour qui est près (bulle)
  const L = spareOf(s, i), Q = s._mt && s._mt.q, me = s.playerIdx; if (!L.length || !Q || Q.length > 3 || me < 0) return;
  const p = getNpc(s, me, J); if (Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) > MEET.ear * 2) return;
  const k = L[h % L.length][0]; s.events.push({ t: 'cry', idx: i, k, tick: s.tick }); if (!runStep.hawk || runStep.hawk(s, i, k, h >>> 3) < 0) Q.push({ i, text: cry(k, h >>> 3), t: s.tick }); // un passant qui n'en veut pas le lui dit (refuse_life.js)
}

// L'échange d, fait et dit. Rend vrai s'il a eu lieu.
export function settle(s, d, h = 0) {
  const x = dealLines(s, d, h), done = doDeal(s, d); if (!done && d.v !== 'no' && d.v !== 'dear') return false;
  cross.say(s, x.a, x.b, { k: d.v, line: x.line, reply: x.reply }, h); return done;
}
// i rend son prêt r, et le dit.
export function giveLoan(s, i, r) {
  const x = backLines(s, i, r[0], r[2], r[3], s.day - r[4] > BARTER.days, hh(s, i, r[0])); if (!repay(s, i, r)) return false;
  if (r[0] === s.playerIdx) { const Q = s._mt && s._mt.q; if (Q) Q.push({ i, to: r[0], text: x.line, t: s.tick }); return true; } // au héros : il le dit, le héros répond s'il veut
  cross.say(s, x.a, x.b, { k: 'back', line: x.line, reply: x.reply }, hh(s, r[0], i)); return true;
}

// Ce qu'il répond à « Que fais-tu ? » pendant ces courses.
function line(s, i, m) {
  const st = m.S[0], nm = st && st.to >= 0 ? personOf(s, st.to).first : '';
  return (m.k === 'swap' ? `Je vais voir ${nm} : il paraît qu'on trouve ${some(st.key)} chez ${personOf(s, st.to).sex ? 'elle' : 'lui'}.` : m.k === 'peddle' ? `${nm} cherche ${some(st.key)}. Je lui en porte.`
    : m.k === 'repay' ? `Je vais voir ${nm} : je lui dois encore ${st.key === 'copper' ? coins(BARTER.coin) : your(st.key).replace(/^ta |^ton |^tes /, (t) => ({ 'ta ': 'sa ', 'ton ': 'son ', 'tes ': 'ses ' })[t])}.`
    : m.k === 'fair' ? 'C\'est jour de marché. Je vais voir ce qui s\'y vend.' : '') || (line.prev ? line.prev(s, i, m) : '');
}
// À poser une fois (barter_life.installBarter), après installMind : buts, gestes, parole. Sans effet la deuxième fois.
export function installBarterGoals(mindLine) {
  for (const f of [repayGoal, swapGoal, fairGoal]) if (!chooseGoal.more.includes(f)) chooseGoal.more.push(f);
  Object.assign(runStep.more, { swap: visit, repay: back, fair }); runStep.shout = shout;
  if (mindLine.more !== line && line.prev === undefined) { line.prev = mindLine.more; mindLine.more = line; }
}
