// www/src/amity_envoy.js — L'émissaire d'un maire (pur, 0 DOM/Three ; aléa = graine). Quand un maire veut un pacte ou la paix, il
// envoie un vrai habitant de son bourg : il prend la route (wr_roads), marche jusqu'au maire d'en face, lui parle, lui serre la main
// ou repart bredouille, puis rentre rendre compte. Il porte de vrais cuivres (viatique, présent de paix) : détroussé ou tué en
// chemin, la mission est perdue et l'entente s'en ressent. Le héros peut porter le message à sa place (amity_talk.js).
// Mission sauvée (s.w.dpl.m) : [émissaire, son entityId, bourg d'envoi, bourg visé, genre 1 commerce | 2 entraide | 4 paix, jour,
// phase 0 aller | 1 retour (oui) | 2 retour (non) | 3 retour (pas reçu), présent qu'il porte encore, 1 si le héros s'en est chargé]. Le but et ses verbes (cerveau commun) relisent cette liste.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { realX, levelOf } from './fold.js';
import { roomAt } from './interiors.js';
import { solidAt } from './collide.js'; import { farStep } from './mind_go.js';
import { walkPath } from './wr_roads.js';
import { townWage, townPay } from './economy.js';
import { transientOf } from './climate.js';
import { mayorOf } from './mayor.js';
import { cross } from './npc_cross.js';
import { addOpinion } from './npc_bonds.js';
import { commit } from './repute.js';
import { WHY, tiesOf, warm } from './amity.js';
import { answerOf, settle } from './amity_rule.js';
import { envoyLines } from './amity_lines.js';

export const ENVOY = Object.freeze({ max: 4, days: 4, purse: 4, gift: 24, sc: 88, talk: 10, lost: -5, pay: 12, spurn: -12 }); // missions à la fois, jours avant d'y renoncer, viatique, présent de paix au plus, poids du but, minutes d'entretien, entente si l'émissaire disparaît, gage du héros, rancune du maire s'il ne revient pas
const FL = MATH_CAPS.FLAGS, N = {}, J = {}, cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const okEnvoy = (s, v) => v[0] >= 0 && v[0] < s.npcCount && getNpc(s, v[0], J).entityId === v[1] && !!(getNpc(s, v[0], J).bitFlags & FL.ALIVE);
const index = (s) => { const wt = transientOf(s), D = tiesOf(s); if (wt.ame && wt.amn === D.m) return wt.ame; wt.amn = D.m; wt.ame = new Map(); for (const v of D.m) wt.ame.set(v[0], v); return wt.ame; };
const drop = (s, v) => { const D = tiesOf(s); D.m = D.m.filter((x) => x !== v); };
const post = (s, id) => { const m = mayorOf(s, id), T = SETTLEMENTS[id]; return m >= 0 ? [m, ...(s.ext[m].work || [realX(getNpc(s, m, J).gridX), getNpc(s, m, J).gridY])] : [-1, Math.round(T.x), Math.round(T.y)]; };

// La mission que porte i (héros compris), ou null ; celle qu'a lancée le bourg id.
export const missionOf = (s, i) => (s.w && s.w.dpl && s.w.dpl.m.length ? index(s).get(i) || null : null);
export const missionFrom = (s, id) => (s.w && s.w.dpl ? s.w.dpl.m.find((v) => v[2] === id) || null : null);

// Un habitant du bourg qui peut partir : adulte, civil, libre de ses pas (ni maire, ni garde, ni roulier, ni mineur, ni soldat, ni compagnon).
function pick(s, from) {
  const n0 = s.npcCount, off = n0 ? (hash2D(from, s.day, s.seed | 0) >>> 0) % n0 : 0;
  for (let z = 0; z < n0; z++) {
    const i = (z + off) % n0, e = s.ext[i]; if (!e || e.town !== from || i === s.playerIdx || e.follow || e.cart !== undefined || e.unit !== undefined || e.ost !== undefined || e.guet || e.hos || e.spy || e.pik || e.mj || e.site !== undefined) continue;
    if (/^(mayor|king|consort|prince|guard|beggar)$/.test(e.job || '')) continue;
    const n = getNpc(s, i, N), a = n.ageLife & 7; if (!(n.bitFlags & FL.CIVIL) || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.PRISON | FL.HOSTILE | FL.BEAST | FL.EMPLOYEE) || a < 3 || a > 5 || n.hp < n.maxHp * 0.7) continue;
    return i;
  }
  return -1;
}
// Le maire de `from` envoie quelqu'un (by : le héros s'il s'en charge) au maire de `to`. Rend la mission, ou null.
export function send(s, from, to, kind, by = -1) {
  const D = tiesOf(s); if (D.m.length >= ENVOY.max || missionFrom(s, from) || mayorOf(s, to) < 0 || mayorOf(s, from) < 0) return null;
  const i = by >= 0 ? by : pick(s, from); if (i < 0 || missionOf(s, i)) return null;
  const t = s.w.eco && s.w.eco.t[from], gift = kind === 4 && t ? townWage(s, from, Math.min(ENVOY.gift, Math.max(0, Math.floor(t.c * 0.04)))) : 0, purse = by >= 0 ? 0 : townWage(s, from, ENVOY.purse);
  const n = getNpc(s, i, N); setNpc(s, i, { copper: (n.copper | 0) + gift + purse });
  const v = [i, n.entityId, from, to, kind, s.day, 0, gift]; if (by >= 0) v.push(1); D.m = D.m.concat([v]);
  s.events.push({ t: 'envoy', k: 'out', idx: i, from, to, kind, town: from, tick: s.tick });
  return v;
}

// Le héros prend le message des mains de l'émissaire, tant qu'il n'est pas loin (12 cases du bourg) : la mission, et le présent, passent à lui.
send.take = (s, from) => {
  const D = tiesOf(s), v = missionFrom(s, from), me = s.playerIdx, T = SETTLEMENTS[from]; if (!v || v[6] || v[0] === me || missionOf(s, me)) return null; const n = getNpc(s, v[0], N); if (cheb(realX(n.gridX), n.gridY, T.x, T.y) > (T.r | 0) + 12) return null;
  const g = Math.min(v[7] | 0, n.copper | 0); setNpc(s, v[0], { copper: (n.copper | 0) - g }); const h = getNpc(s, me, N), w = [me, h.entityId, v[2], v[3], v[4], s.day, 0, g, 1]; setNpc(s, me, { copper: (h.copper | 0) + g }); D.m = D.m.map((q) => (q === v ? w : q)); return w;
};
send.free = (s, from) => { const v = missionFrom(s, from), T = SETTLEMENTS[from]; if (!v || v[6] || v[0] === s.playerIdx || missionOf(s, s.playerIdx)) return null; const n = getNpc(s, v[0], N); return cheb(realX(n.gridX), n.gridY, T.x, T.y) <= (T.r | 0) + 12 ? v : null; }; // ce message-là peut encore lui être confié

// But du cerveau commun (mind_goals.chooseGoal.more) : tant que la mission court, l'émissaire y retourne dès qu'il est libre.
export function envoyGoal(s, i) {
  const v = missionOf(s, i); if (!v || i === s.playerIdx) return null;
  const [j, x, y] = post(s, v[6] ? v[2] : v[3]), n = getNpc(s, i, N), min = Math.round(cheb(realX(n.gridX), n.gridY, x, y) * 1.6) + 120;
  return { k: 'envoy', sc: ENVOY.sc, S: [{ k: 'route', x, y, r: 3 }, v[6] ? { k: 'report', to: j } : { k: 'parley', to: j }], o: { min } };
}
// Verbe : suivre la route jusqu'à (st.x, st.y). Loin du héros, une case de route par minute ; près de lui, il vise plus loin sur la
// route et la routine le fait marcher. Le chemin est calculé une fois par trajet, gardé dans le plan.
export function route(s, i, m, st, now, n, e, near) {
  if (m.k === 'envoy' && !missionOf(s, i)) return -1; // le héros lui a pris le message, ou la mission est close : il rentre à sa journée
  const R = route.R; if (n.gridX < -1024 && !near && farStep.rise) { farStep.rise(s, i, n); return 0; } if (levelOf(n.gridX) !== null && !near) { const q = roomAt(n.gridX, n.gridY), c = (q && q.out) || [realX(n.gridX), n.gridY], rt = s.rt && s.rt[i]; setNpc(s, i, { gridX: c[0], gridY: c[1] }); if (rt) { rt.in = 0; rt.rw = null; } return 0; } // il sort de chez lui, personne ne le voit
  const x = realX(n.gridX), y = n.gridY, r = st.r ?? 1; if (cheb(x, y, st.x, st.y) <= r) return 1;
  const key = st.x * 4096 + st.y; let P = m.rq === key ? m.rp : null;
  if (!P) { P = m.rp = walkPath(x, y, st.x, st.y, 0); m.rq = key; m.rk = 0; }
  let k = m.rk | 0, bd = 99; for (let q = k; q < k + 24 && q * 2 < P.length; q++) { const d = cheb(x, y, P[q * 2], P[q * 2 + 1]); if (d < bd) { bd = d; k = q; } } // recalé sur la route
  if (bd > 6 && P.length) { m.rq = -1; return 0; } // écarté de la route : chemin refait à la minute suivante
  if (k * 2 >= P.length - 2) return R.reach(s, i, m, st.x, st.y, r);
  if (!near) { k++; while (k * 2 < P.length - 2 && solidAt(s, P[k * 2], P[k * 2 + 1])) k++; setNpc(s, i, { gridX: P[k * 2], gridY: P[k * 2 + 1] }); m.rk = k; m.tx = st.x; m.ty = st.y; m.tr = r; return 0; }
  const j = Math.min(P.length / 2 - 1, k + 8); if (k > (m.rk | 0)) m.wait = 0; m.rk = k; // il avance : la patience du verbe repart de zéro
  return R.reach(s, i, m, P[j * 2], P[j * 2 + 1], 1) < 0 ? -1 : 0;
}
// Verbe : devant le maire visé, il dit ce qui l'amène ; le maire répond (amity_rule.answerOf), et l'on signe ou l'on se quitte.
export function parley(s, i, m, st, now, n, e, near) {
  const R = route.R, v = missionOf(s, i), j = v ? mayorOf(s, v[3]) : -1; if (!v || j < 0) return -1;
  const o = getNpc(s, j, J); if (o.bitFlags & FL.ASLEEP) return 0; // il attend le matin
  const [x, y] = R.spot(s, j), g = R.reach(s, i, m, x, y, 1); if (g <= 0) return g;
  m.tg = j; if (!m.said) { m.said = 1; m.ok = answerOf(s, v[2], v[3], v[4]); const L = envoyLines(s, v, m.ok); cross.say(s, i, j, { k: 'envoy', line: L[0], reply: L[1] }); }
  if (R.busy(m, now, ENVOY.talk)) return 0;
  heard(s, v, i, j, m.ok); return 1;
}
// L'entretien a eu lieu : oui ou non, le présent change de main, l'entente et les pactes suivent (amity_rule.settle), et il rentre.
export function heard(s, v, i, j, ok) {
  const gift = Math.min(v[7] | 0, getNpc(s, i, N).copper | 0);
  if (ok && gift > 0) { setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) - gift }); townPay(s, v[3], gift); v[7] = v[8] ? v[7] - gift : 0; s.events.push({ t: 'hand', idx: i, from: i, to: j, key: 'copper', tick: s.tick }); }
  else if (ok) s.events.push({ t: 'hand', idx: i, from: i, to: j, tick: s.tick });
  settle(s, v[2], v[3], v[4], ok, { carry: i, gift });
  v[6] = ok ? 1 : 2; v[5] = s.day;
  s.events.push({ t: 'envoy', k: 'heard', idx: i, to: j, from: v[2], town: v[3], kind: v[4], ok: ok ? 1 : 0, tick: s.tick });
}
// Verbe : de retour devant son maire, il rend compte ; le présent refusé retourne à la caisse. La mission est close.
export function report(s, i, m, st, now, n, e, near) {
  const R = route.R, v = missionOf(s, i); if (!v) return 1; const j = mayorOf(s, v[2]);
  if (j >= 0) { const [x, y] = R.spot(s, j), g = R.reach(s, i, m, x, y, 1); if (g <= 0) return g; m.tg = j; if (!m.said) { m.said = 1; const L = envoyLines(s, v, v[6] === 1, 1); cross.say(s, i, j, { k: 'envoy', line: L[0], reply: L[1] }); } if (R.busy(m, now, 4)) return 0; }
  close(s, v, i); return 1;
}
// Ce qui reste du présent retourne à la caisse du bourg qui l'a envoyé.
function refund(s, v, i) { const back = Math.min(v[7] | 0, getNpc(s, i, N).copper | 0); if (back > 0) { setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) - back }); townPay(s, v[2], back); v[7] -= back; } }
// Rend ce qu'il manque du présent confié au héros (0 : le compte y est) ; il manque des cuivres, c'est un vol.
export function close(s, v, i) {
  refund(s, v, i); const miss = v[8] ? v[7] | 0 : 0; if (miss > 0) betray(s, v);
  drop(s, v); s.events.push({ t: 'envoy', k: 'back', idx: i, from: v[2], to: v[3], kind: v[4], ok: v[6] === 1 ? 1 : 0, town: v[2], tick: s.tick });
  return miss;
}

// Le héros n'a pas tenu parole : le message n'est pas arrivé, ou la réponse n'est jamais revenue. Le maire lui en veut ; s'il a gardé le présent, c'est un vol.
function betray(s, v) {
  const j = mayorOf(s, v[2]); if (!v[6]) warm(s, v[2], v[3], ENVOY.lost, WHY.lost);
  if (j < 0) return; addOpinion(s, j, ENVOY.spurn); if (!(v[7] > 0)) return;
  const n = getNpc(s, j, J); commit(s, 'theft', realX(n.gridX), n.gridY, { town: v[2], wit: [j], value: v[7] });
}

// Chaque minute (amity_tick.stepAmity) : quelques missions au plus. Émissaire mort ou disparu : mission perdue, l'entente s'en
// ressent s'il n'avait pas encore parlé. Trop de jours sans aboutir : il renonce et rentre. Rend le nombre de missions closes.
export function envoysStep(s) {
  const D = s.w && s.w.dpl; if (!D || !D.m.length) return 0; let n = 0;
  for (const v of [...D.m]) {
    const hero = v[0] === s.playerIdx, late = s.day - v[5] > ENVOY.days;
    if (!okEnvoy(s, v)) { drop(s, v); n++; if (!v[6]) warm(s, v[2], v[3], ENVOY.lost, WHY.lost); if (envoysStep.lost) envoysStep.lost(s, v); s.events.push({ t: 'envoy', k: 'lost', idx: v[0], from: v[2], to: v[3], kind: v[4], ph: v[6], town: v[2], tick: s.tick }); continue; }
    const e = s.ext[v[0]] || {}, held = !hero && (e.follow || (e.cart !== undefined && !e.lift) || getNpc(s, v[0], J).bitFlags & (FL.PRISON | FL.EMPLOYEE)); // pris à bord d'une charrette (cart_lift.js) : il descendra et reprendra sa route
    if (hero && !v[8]) { close(s, v, v[0]); n++; continue; } // le joueur a repris la vie d'un émissaire : il n'a rien promis, le présent rentre à la caisse
    if (!late && !held) continue;
    if (!v[6] && !hero && !held) { v[6] = 3; v[5] = s.day; continue; } // il n'a pas été reçu : il rentre bredouille
    n++; if (!hero) refund(s, v, v[0]); else betray(s, v); drop(s, v); s.events.push({ t: 'envoy', k: 'dropped', idx: v[0], from: v[2], to: v[3], kind: v[4], town: v[2], tick: s.tick });
  }
  return n;
}
