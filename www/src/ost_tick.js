// www/src/ost_tick.js — La guerre des armes, branchée au monde (pur) : installOst pose les crochets une fois, stepOst mène chaque ost minute par minute
// (sim_core, après stepMercs), ostDay décide au matin (après powersDay). war_day.warsDay.fight lit ici ce que les armes ont gagné depuis la veille.
import { SETTLEMENTS } from './settlement.js';
import { warsDay } from './war_day.js';
import { warsOf, sideOf } from './war.js';
import { stepNeeds } from './needs.js';
import { stepEconomyDay } from './economy.js';
import { gateOpenNow, gateMenu, gateChoose } from './ward_gate.js';
import { inView } from './cause_acts.js';
import { raiseAlarm } from './ward_watch.js';
import { solidAt } from './collide.js'; import { companyOf } from './merc.js';
import { living } from './zone_ledger.js';
import { chiefMind, AIM } from './chief.js';
import { PH, ostAt, ostsOf, ostById, menOf, powerOf, versus, leave, disband, installOsts, scored, score, loose, nowMin, settled } from './ost.js';
import { gather, column, trail, mess, stepRuns, away, centre, aim, campAt, wtO, fireOf, lie, fileOf } from './ost_march.js';
import { battle, engage, homeward, foesAt, inFight, BT } from './battle.js';
import { installDuels, heroBlows, spot } from './battle_near.js';
import { closed, stepSiege, siegeDay, siegeSpot, gateHeld, besieger, ramAt } from './siege.js';
import { installCuts } from './siege_cut.js';
import { seize, arrive, captivesDay, captivesHour, bounds } from './war_captives.js';
import { take, share, garrison, occDay, occOf, holderOf, installOccupy } from './occupy.js';
import { planDay, defend } from './ost_plan.js';
import { ostNews, installOstLines } from './ost_lines.js';
import { installOstTalk, ostChoose } from './ost_talk.js';
import { laid } from './ost_pose.js'; import { carryOf } from './carry.js';
import { heroMinute, heroWon, heroShare, gatePaid, gateTalk, barLifted } from './ost_hero.js';

export const TICK = Object.freeze({ crush: 2.8, wet: 720, home: 1.1, pass: 4320 }); // rapport de forces devant lequel un bourg ouvert se rend ; minutes à attendre devant une eau sans pont ; avantage de qui défend son bourg ; minutes rejouées au plus après un long sommeil
const ev = (s, k, o, x = {}) => s.events.push({ t: 'ost', k, town: o.t, to: o.to, ...x, tick: s.tick }), feeds = [7, 12, 19];

// Pose les crochets, une fois par monde.
export function installOst(s) {
  installOsts(s); installDuels(); installCuts(); installOccupy(); battle.after = after; stepSiege.fall = take; gateOpenNow.siege = gateHeld; warsDay.fight = scored;
  if (!(stepNeeds.table || {}).ost) { const t0 = stepNeeds.table, f = (s2, i, n, e, h) => (e.ost !== undefined && away(s2, i) ? -1 : t0 ? t0(s2, i, n, e, h) : 0); Object.assign(f, t0, { ost: 1 }); stepNeeds.table = f; }
  if (!(stepEconomyDay.fed || {}).ost) { const f0 = stepEconomyDay.fed, f = (s2, id) => (f0 ? f0(s2, id) : 0) + ostsOf(s2).reduce((a, o) => a + (o.t === id && o.q !== 2 && o.ph ? o.m.length : 0), 0); Object.assign(f, f0, { ost: 1 }); stepEconomyDay.fed = f; }
  if (!(solidAt.fire || {}).ost) { const f0 = solidAt.fire, f = (s2, x, y) => (f0 ? f0(s2, x, y) : false) || (!!s2.wt && !!s2.wt.ost && s2.wt.ost.sol !== undefined && s2.wt.ost.sol.has(x * 8192 + y)); Object.assign(f, f0, { ost: 1 }); solidAt.fire = f; }
  installOstLines(); installOstTalk(); ostChoose.news = barLifted.news = tell; gateMenu.siege = gateTalk; gateChoose.lifted = barLifted; carryOf.laid = laid; return s;
}
// Chaque fait d'armes de ce pas devient une nouvelle, une seule fois.
function tell(s) { let k = 0; for (const e of s.events) if (e.t === 'ost' && !e.hd) { e.hd = 1; k += ostNews(s, e); } return k; }

// Un bourg qu'on attaque donne l'alerte : les gens rentrent, le guet court au rempart.
function alarm(s, id, a, b) { const T = SETTLEMENTS[id], tg = menOf(s, a)[0], by = menOf(s, b)[0]; if (tg !== undefined && by !== undefined && inView(s, T.x, T.y, 30)) raiseAlarm(s, id, by, tg, 'siege'); }

function arriveAt(s, o) {
  const T = SETTLEMENTS[o.to]; if (o.q === 1) { const g = besieger(s, o.to); if (!g || versus(s, o.t, g.t) <= 0) return homeward(s, o); const c = centre(s, o); if (Math.hypot(c[0] - g.z[0], c[1] - g.z[1]) > BT.meet) aim(s, o, c[0], c[1], g.z[0], g.z[1]); else engage(s, o, g, g.z[0], g.z[1]); return null; }
  const b = defend(s, o.to); if (!b) return homeward(s, o); o.d = s.day;
  if (closed(T)) { o.ph = PH.camp; o.z = o.z0 || siegeSpot(s, T, o.sx, o.sy); delete o.z0; ev(s, 'siege', o, { x: o.z[0], y: o.z[1], n: menOf(s, o).length }); alarm(s, o.to, o, b); return null; }
  const m = chiefMind(s, o.to), pa = powerOf(s, o), pb = powerOf(s, b); if (!menOf(s, b).length || (pa > pb * TICK.crush && m.war < 3 && m.aim !== AIM.glory)) return take(s, o, b, 1);
  const c = centre(s, o), d = Math.hypot(T.x - c[0], T.y - c[1]) || 1; engage(s, o, b, c[0] + (T.x - c[0]) / d * 5, c[1] + (T.y - c[1]) / d * 5); alarm(s, o.to, o, b); return null;
}
// Ce qu'une bataille laisse : prisonniers, avance, bourg pris ou libéré, déroute des uns, route ou siège des autres.
function after(s, r) {
  const { win, lose } = r; heroWon(s, win, lose); const fallen = Math.max(0, r.had - menOf(s, lose).length); seize(s, win, lose); score(s, win.t, lose.t, r.tired ? 5 + Math.min(6, fallen) : 9 + Math.min(12, fallen * 1.5)); ev(s, 'won', win, { to: lose.t, at: win.to, x: r.x, y: r.y, n: fallen, tired: r.tired | 0, big: r.had >= BT.big ? 1 : 0 });
  const held = lose.q === 2 || lose.ph === PH.hold; if (win.so || lose.so) { const o = win.so ? win : lose, b = win.so ? lose : win; delete o.so; if (b.ph !== PH.hold) for (const i of b.m) loose(s, i); if (o === lose) homeward(s, o, 1); return; }
  if (held && win.q !== 2 && win.to === lose.to) { gatePaid(s, win, win.to); take(s, win, lose, 0); return; } const c = occOf(s, win.to); if (win.ph === PH.hold && c) c.r = Math.min(c.r, 45);
  if (lose.ph !== PH.home || !r.tired) homeward(s, lose, 1); if (win.q === 2) { const g = besieger(s, win.t); if (!g || g === lose) disband(s, win); else if (!inFight(s, win)) for (const i of win.m) loose(s, i); return; }
  if (win.ph === PH.march) { const p = centre(s, win); aim(s, win, p[0], p[1], win.gx, win.gy, win.cut); }
}

const cause = (s, o) => (o.q === 1 ? versus(s, o.t, (besieger(s, o.to) || o).t) > 0 : o.t === o.to || versus(s, o.t, holderOf(s, o.to)) > 0); // la raison d'être en campagne tient-elle encore ?
function gone(s, o) { for (const i of o.pr || []) loose(s, i); delete o.pr; if (o.f > 0 && (o.ph === PH.home || o.ph === PH.muster)) share(s, o); disband(s, o); }

const hired = (s, o, i) => { const k = (companyOf(s, i) || {}).k; return !!k && k.t === 'guard' && k.at === o.t; }; // son contrat fini, le mercenaire quitte la bannière
function one(s, o, top, h) {
  for (const i of [...o.m]) { const e = s.ext[i]; if (!living(s, i) || !e || e.ost !== o.id || e.follow || e.bd || e.hos || e.jl !== undefined || (top && e.job === 'merc' && !hired(s, o, i))) leave(s, o, i); } if (o.pr) o.pr = bounds(s, o); if (!o.m.length) { if (o.ph === PH.hold) return; ev(s, 'lost', o); gone(s, o); return; }
  if (top && feeds.includes(h) && o.ph !== PH.wall && o.ph !== PH.muster) mess(s, o);
  heroBlows(s, o); if (o.bt) { const b = ostById(s, o.bt[0]); if (!b) delete o.bt; else battle(s, o, b, { a: o.so ? 0.75 : 1, b: o.so ? 1.1 : b.q === 2 || b.ph === PH.hold ? (closed(SETTLEMENTS[o.to]) ? BT.wall : TICK.home) : 1 }); return; } if (inFight(s, o)) return; if (!inView.shut) spot(s, o);
  if (o.ph === PH.wall) { if (top && !besieger(s, o.t)) disband(s, o); return; } if (o.ph === PH.hold) { garrison(s, o); return; }
  if (top && o.ph !== PH.home) { if (!cause(s, o)) { if (o.ph === PH.muster) { gone(s, o); return; } homeward(s, o); return; } const w = warsOf(s).find((x) => sideOf(x, o.t) * sideOf(x, holderOf(s, o.to)) < 0); if (w && w[2] === 4) o.pause = 1; else delete o.pause; if (o.ph === PH.march && besieger(s, o.t)) { homeward(s, o); return; } }
  if (o.ph === PH.muster) { if (gather(s, o)) { o.ph = PH.march; o.n = o.m.length; ev(s, 'depart', o, { n: o.m.length, q: o.q }); } return; }
  if (o.ph === PH.camp) { const b = defend(s, o.to); if (b) stepSiege(s, o, b); else homeward(s, o); return; }
  if (o.pause && !o.rt && o.ph === PH.march) { const c = fireOf(s, o); lie(s, o, fileOf(s, o), c[0], c[1]); return; } // on parle de paix : la colonne s'arrête où elle est
  if (!o.rt && o.ph === PH.march) { const f = foesAt(s, o, BT.meet).find((q) => q.ph !== PH.hold); if (f) { const p = centre(s, o), q = centre(s, f); engage(s, o, f, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); return; } }
  const r = column(s, o); if (o.pr && o.pr.length) trail(s, o, o.pr);
  if (r === 'wet') { o.w = (o.w | 0) + 1; if (o.w > TICK.wet) { delete o.w; if (o.ph === PH.home) o.k += 4; else homeward(s, o); } return; } if (r !== 'there') return;
  if (o.ph === PH.march) { arriveAt(s, o); return; } arrive(s, o); const n = share(s, o); heroShare(s, o, n); ev(s, 'back', o, { n: menOf(s, o).length, coins: n }); disband(s, o);
}

// Ce qu'on ne traverse pas : le feu du camp, le tronc sur ses tréteaux (collide.solidAt.fire).
function solids(s) { const W = wtO(s), K = []; for (const o of ostsOf(s)) { const c = campAt(s, o), r = o.ph === PH.camp && !o.as ? ramAt(o) : null; if (c) K.push(c[0] * 8192 + c[1]); if (r) for (let k = -1; k < 2; k++) K.push(r[0] * 8192 + r[1] + k); } if (K.length) W.sol = new Set(K); else delete W.sol; }

// Chaque pas ; clk : 0 rien, 1 minute, 2 jour.
export function stepOst(s, clk) {
  const O = ostAt(s); if (O && O.L.length) stepRuns(s); if (!clk) return 0; if (O && O.hr) wtO(s).was = [O.hr.t ?? O.hr.v, s.tick]; if (clk === 2) ostDay(s); if (!O || s.combat) { if (O) for (const o of O.L) { if (o.as) o.as++; if (o.so) o.so++; if (o.bt) o.bt[1]++; } tell(s); return 0; } // le Souffle du héros suspend la mêlée : elle reprend où elle en était
  const top = s.minute % 60 === 0, h = (s.minute / 60) | 0;
  for (const o of [...O.L]) if (O.L.includes(o)) one(s, o, top, h); if (top) captivesHour(s); heroMinute(s); solids(s); tell(s); return O.L.length;
}
// Le héros a dormi, attendu, passé des jours au cachot : la guerre vit ces heures-là, minute par minute, hors de ses yeux.
stepOst.pass = (s, m) => {
  const n = Math.min(m | 0, TICK.pass), O = ostAt(s); if (n < 1 || (!O && !warsOf(s).length)) return 0; const T = s.tick, end = nowMin(s), day = s.day, min = s.minute; if (O) for (const o of O.L) for (const i of [...o.m, ...(o.pr || [])]) { const e = s.ext[i]; if (e && e.ko > T) e.ko -= m * 10; }
  inView.shut = 1; try { for (let k = n - 1; k >= 0; k--) { const t = end - k, d = Math.floor(t / 1440), c = Math.floor((t - 1) / 1440) !== d ? 2 : 1; s.day = d; s.minute = t - d * 1440; s.tick = T - k * 10; stepOst(s, c); } } finally { inView.shut = 0; s.day = day; s.minute = min; s.tick = T; } return n;
};
export function ostDay(s) {
  settled(s); const O = ostAt(s); if (!O && !warsOf(s).length) return null; if (O && O.dd === s.day) return null; const out = O ? { gates: siegeDay(s), occ: occDay(s), freed: captivesDay(s) } : {}; out.plans = planDay(s); if (s.w.ost) s.w.ost.dd = s.day; return out;
}
// Ligne de suivi (soak, outil).
export function ostLine(s) { const O = ostAt(s); if (!O) return ''; return `osts ${O.L.length} (${O.L.map((o) => `${o.t}>${o.to}:${'amchgw'[o.ph]}${menOf(s, o).length}`).join(' ')}) occupés ${Object.keys(O.oc).length} prisonniers ${O.cp.length}`; }
