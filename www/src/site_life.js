// www/src/site_life.js — La vie d'un chantier (pur, 0 DOM/Three/aléa) : la paie du soir, la grève quand elle ne vient pas, la chute d'un homme épuisé sur un toit mouillé,
// l'orage qui couche une ferme sans couverture, le pauvre qui vient la nuit prendre au tas, le voisinage qui s'arrête pour voir lever la charpente et fête le faîtage.
// Chaque chose a sa cause, lue dans le monde (fatigue, pluie, métier, caisse, misère) ; aucun tirage. Les bras et l'ouvrage restent à work_crew.js.
// Sauvegardé sur l'ouvrage : q.wg = [prix convenu, part faite au devis, part déjà comptée, cuivres dus], q.st (jour où la grève a commencé), q.rk (fatigue et pluie accumulées),
// q.bad (pièces posées par qui n'est pas du métier), q.sd (dernier jour d'orage).
//   hireOn(s, q, total)   engage, un tiers d'avance      payCrew(s, q)   règle ce qui est dû      closePay(s, q)   solde de tout compte (rend le reste d'avance)
//   stepSites(s, clk)     chaque minute                  feedSites(s, ev)   écoute du cœur        stepSitesDay(s)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { townOf } from './economy.js';
import { tradeOf } from './livelihood.js';
import { transientOf } from './climate.js';
import { fallFrom } from './climb.js';
import { PIECE, nextPieces, frameOf } from './frame.js';
import { worksOf, workById, liveOf, setPieces } from './works.js';
import { crewOf, isOpenWork, skillOf, spotsOf, haltOf } from './work_crew.js';
import { jobSay } from './boss_day.js';
import { addWear, lotKey } from './entropy.js';
import { send, creepOf, drop } from './infiltrate.js';
import { npcCaught } from './theft_law.js';
import { remember } from './memo.js';

// first : part payée d'avance ; eve : minute de la paie ; morn : minute où l'on voit si la grève cesse ; talk : minute où l'on dit pourquoi l'ouvrage attend ; quit : jours de grève avant que l'équipe s'en aille ;
// tired, rain, green : ce que pèsent la fatigue, la pluie, l'inexpérience d'un homme en hauteur ; safe : ce qu'il encaisse sans risque ; fall : le cumul où le pied manque ; high : hauteur de chute au plus (m) ;
// night : minute où l'on vole ; loot : pièces prises ; poor, hungry : cuivres et faim de qui s'y résout ; see : cases d'où l'on vient voir ; crowd : curieux au plus ; stay : pas qu'ils restent, le chemin en plus ;
// worn : usure par jour d'une maison toute posée par des bras sans métier ; near : cases autour du héros où l'on joue tout cela
export const SLIFE = Object.freeze({ first: 1 / 3, eve: 1080, morn: 420, talk: 480, quit: 6, tired: 0.55, rain: 0.35, green: 0.2, safe: 0.42, fall: 1.1, high: 4.2, night: 75, loot: 4, poor: 6, hungry: 120, see: 28, crowd: 8, stay: 300, worn: 1.6, near: 60 });
const FL = MATH_CAPS.FLAGS, N = {}, P = {}, R3 = (v) => Math.round(v * 1000) / 1000, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const crew = (s, q) => [...crewOf(s)].filter((e) => e[1] === q).map((e) => e[0]), up = (s, i) => (getNpc(s, i, N).bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE;
const tell = (s, k, q, o) => s.events.push({ t: 'site', k, id: q.i, x: q.x, y: q.y, town: q.t, mine: q.o !== undefined && q.o === s.playerIdx, ...o, tick: s.tick });
const done = (s, q) => { const L = liveOf(s, q); return nextPieces.done(L.F, L.a); }, near = (s, q) => { if (s.playerIdx < 0) return false; const p = getNpc(s, s.playerIdx, P); return cheb(p.gridX, p.gridY, q.x, q.y) <= SLIFE.near; };

// --- la paie : la bourse du maître d'ouvrage (le héros), ou la caisse du bourg
const purse = (s, q) => Math.max(0, Math.floor(q.o !== undefined ? getNpc(s, q.o, N).copper : (townOf(s, q.t) || { c: 0 }).c));
const spend = (s, q, c) => { if (q.o !== undefined) setNpc(s, q.o, { copper: getNpc(s, q.o, N).copper - c }); else { const t = townOf(s, q.t); if (t) t.c -= c; } };
export function hireOn(s, q, total) { const c = Math.min(purse(s, q), Math.max(1, Math.round(total * SLIFE.first))); spend(s, q, c); q.pay = (q.pay | 0) + c; const d = R3(done(s, q)); q.wg = [total, d, d, 0]; delete q.st; return c; }
hireOn.from = (s, q) => { if (q.wg) q.wg[1] = q.wg[2] = R3(done(s, q)); }; // avancé avant le début de la partie : déjà payé
function settle(s, q) { // ce qui est dû part de l'avance, puis de la bourse, et va dans les poches de l'équipe ; vrai si tout est réglé
  const W = q.wg, L = crew(s, q); if (W[3] < 1) return true; if (!L.length) { W[3] = 0; return true; } let give = Math.min(W[3], q.pay | 0); q.pay = (q.pay | 0) - give;
  const more = Math.min(W[3] - give, purse(s, q)); if (more > 0) { spend(s, q, more); give += more; } W[3] -= give; L.forEach((i, k) => { const c = Math.floor((give * (k + 1)) / L.length) - Math.floor((give * k) / L.length); if (c) setNpc(s, i, { copper: getNpc(s, i, N).copper + c }); }); return W[3] < 1;
}
const count = (s, q) => { const W = q.wg, d = R3(done(s, q)), due = Math.max(0, Math.round(W[0] * (d - W[2]) / Math.max(0.05, 1 - W[1]))); if (due) W[2] = d; W[3] += due; return due; }; // à la tâche : la part montée depuis la dernière paie
function payday(s, q) {
  const due = count(s, q), c0 = purse(s, q); if (settle(s, q)) { if (q.st !== undefined) { delete q.st; tell(s, 'back', q); } else if (due && c0 > purse(s, q)) tell(s, 'paid', q, { n: c0 - purse(s, q) }); return; }
  if (q.st === undefined) { q.st = s.day; const L = crew(s, q); tell(s, 'strike', q, { due: q.wg[3] }); if (L.length) jobSay(s, L[0], q.o ?? -1, 'Pas de paie, pas de bras. On pose les outils.'); }
}
function morning(s, q) {
  if (q.st === undefined) return; if (settle(s, q)) { delete q.st; tell(s, 'back', q); return; } if (q.o === undefined || s.day - q.st < SLIFE.quit) return;
  const L = crew(s, q); if (L.length) remember(s, 'broke', q.o, L[0], { wit: L.slice(1), noWit: 1 }); q.pay = 0; for (const k of ['cw', 'st', 'wg', 'rk']) delete q[k]; tell(s, 'quit', q); // on n'oublie pas un maître qui ne paie pas
}
export function payCrew(s, q) { if (!q || !q.wg || !(q.wg[3] >= 1)) return 0; const n = q.wg[3]; settle(s, q); const k = n - q.wg[3]; if (q.wg[3] < 1 && q.st !== undefined) { delete q.st; tell(s, 'back', q); } return k; }
// Le passant ou le héros qui a prêté ses bras : payé sur l'avance, puis sur la caisse du bourg ; c'est autant de moins à compter à l'équipe.
payCrew.hand = (s, q, n) => { if (!q || q.o !== undefined || !(n > 0)) return 0; const a = Math.min(n, q.pay | 0), b = Math.min(n - a, purse(s, q)); q.pay = (q.pay | 0) - a; if (b) spend(s, q, b); if (q.wg) q.wg[3] -= a + b; return a + b; };
export function closePay(s, q) { if (!q.wg) { const r = q.pay | 0; delete q.pay; delete q.cw; return r; } count(s, q); const ok = settle(s, q), L = crew(s, q), r = q.pay | 0; if (!ok && L.length && q.o !== undefined) { remember(s, 'broke', q.o, L[0], { wit: L.slice(1), noWit: 1 }); tell(s, 'owed', q, { due: q.wg[3] }); } for (const k of ['pay', 'wg', 'st', 'rk', 'sd', 'cw']) delete q[k]; return ok ? r : 0; }

// --- les gens d'alentour, libres et debout, viennent voir : ils s'arrêtent à quelques pas, tournés vers l'ouvrage (npc_routine : act 'gawk')
function gather(s, q, max, skip) {
  const R = s.react || (s.react = {}), r = Math.max(q.w, q.p) / 2 + 3, A = [], L = []; for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || (R[i] && R[i].t > s.tick)) continue; const n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, q.x, q.y), e = s.ext[i]; if (d > SLIFE.see || !(n.bitFlags & FL.CIVIL) || !up(s, i) || n.bitFlags & (FL.PRISON | FL.FLEE | FL.HOSTILE | FL.BEAST) || !e || e.go || e.follow || e.cart !== undefined || skip.includes(i)) continue; A.push([d, i]);
  }
  for (const [d, i] of A.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max)) { // les plus proches, chacun sa place autour
    const a = (L.length * 2.4 + q.i) % 6.283; let c = null; for (let k = 0; k < 6 && !c; k++) { const x = Math.round(q.x + Math.cos(a + k) * r), y = Math.round(q.y + Math.sin(a + k) * r); if (!s.blocked(x, y, i)) c = [x, y]; } if (!c) continue; R[i] = { act: 'gawk', x: c[0], y: c[1], cx: q.x, cy: q.y, t: s.tick + SLIFE.stay + d * 14 }; L.push(i);
  } return L;
}
const HO = ['Ho ! Hisse !', 'Tiens bon, elle monte !', 'Doucement, à toi !'], AH = ['Belle charpente.', 'Ça, c\'est du travail.', 'On sera au sec, là-dessous.', 'Mon grand-père bâtissait pareil.'], YES = ['Le faîtage est posé, à boire !', 'Elle est debout !', 'Que ceux qui y dorment soient heureux.'];
const WAIT = { frost: 'Il gèle : le mortier ne prendrait pas.', wood: 'Plus une bûche au bourg, on attend.', plank: 'Pas de planches, pas de murs.', stone: 'La pierre n\'est pas arrivée.', coin: 'Le bourg ne livre plus : la matière n\'est pas payée.' };
export function feedSites(s, evs) {
  let k = 0; for (const e of evs) {
    if (e.t !== 'work_piece' && e.t !== 'work_done') continue; const q = workById(s, e.id); if (!q || q.v !== undefined) continue; k++;
    if (e.t === 'work_done') { finish(s, q, e.fresh); continue; } if (!(e.by >= 0) || e.by === s.playerIdx || !PIECE[liveOf(s, q).F.mat][e.k]) continue;
    const { F } = liveOf(s, q), n = getNpc(s, e.by, N), wet = s.weather === 2, sk = skillOf(tradeOf(s, e.by, n, s.ext[e.by]), PIECE[F.mat][e.k].who) === 1; if (isOpenWork.raw(q) && !sk) q.bad = (q.bad | 0) + 1;
    if (e.k === 'truss') { jobSay(s, e.by, -1, HO[e.i % HO.length]); const T = transientOf(s), g = T.siteSaw || (T.siteSaw = new Map()); if (g.get(q.i) !== s.day) { g.set(q.i, s.day); const L = gather(s, q, 5, crew(s, q)); if (L.length) jobSay(s, L[0], -1, AH[(q.i + s.day) % AH.length]); } }
    if (!/^(truss|plate|roof)$/.test(e.k)) continue; const v = (n.fatigue / 255) * SLIFE.tired + (wet ? SLIFE.rain : 0) + (sk ? 0 : SLIFE.green) - SLIFE.safe; if (v <= 0) continue;
    q.rk = Math.round(((q.rk || 0) + v) * 100) / 100; if (q.rk < SLIFE.fall) continue; q.rk = 0; const h = Math.min(SLIFE.high, Math.max(2, frameOf.at(F, e.i)[1])), O = crew(s, q).filter((i) => i !== e.by && up(s, i));
    fallFrom(s, e.by, h, 'site'); crewOf(s).delete(e.by); tell(s, 'fall', q, { idx: e.by, wet, tired: n.fatigue > 128 }); if (O.length) jobSay(s, O[0], e.by, 'Il est tombé ! De l\'aide !'); // sa journée est finie
  } return k;
}
function finish(s, q, fresh) { // le dernier compte, puis la fête
  const C = crew(s, q), left = closePay(s, q); if (left > 0) spend(s, q, -left); if (!fresh || !near(s, q)) return; const L = gather(s, q, SLIFE.crowd, C), a = C.find((i) => up(s, i)) ?? L[0]; if (a !== undefined) jobSay(s, a, -1, YES[q.i % YES.length]);
  for (const i of C) { const n = getNpc(s, i, N); setNpc(s, i, { esteem: Math.min(255, n.esteem + 4), moral: Math.min(255, n.moral + 10) }); } for (const i of L) setNpc(s, i, { moral: Math.min(255, getNpc(s, i, N).moral + 5) });
}

// --- le vol de nuit : qui, ce soir, n'a ni pain ni sou, et habite le bourg du tas
const thieves = (s) => { const T = transientOf(s); return T.siteThief || (T.siteThief = new Map()); }, ITEM = ['log', 'plank', 'stone', 'log'];
function tempt(s, q) {
  if (q.m.reduce((a, b) => a + b, 0) < SLIFE.loot * 2 || !near(s, q)) return -1; let b = -1, bd = SLIFE.near; const C = crewOf(s);
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || i === s.playerIdx || e.town !== q.t || C.has(i) || e.go || e.follow || e.cart !== undefined) continue; const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & (FL.PRISON | FL.COMBAT | FL.HOSTILE) || (n.ageLife & 7) < 3 || n.copper > SLIFE.poor || n.hunger < SLIFE.hungry) continue; const d = cheb(n.gridX, n.gridY, q.x, q.y); if (d < bd) { bd = d; b = i; } } return b;
}
function prowl(s) { // ceux qui sont en route, dans l'ombre
  for (const [i, id] of thieves(s)) {
    const j = creepOf(s, i), q = workById(s, id); if (j && (j.st === 'go' || j.st === 'wait') && q) continue; thieves(s).delete(i); if (!j) continue;
    if (q && j.st === 'there') { let k = 0; for (let u = 1; u < 4; u++) if (q.m[u] > q.m[k]) k = u; const n = Math.min(SLIFE.loot, Math.floor(q.m[k])); if (n > 0) { q.m[k] -= n; liveOf(s, q).rev++; const inv = s.ext[i].inv || (s.ext[i].inv = {}); inv[ITEM[k]] = (inv[ITEM[k]] | 0) + (k === 3 ? 1 : n); tell(s, 'theft', q, { idx: i, n, m: k, seen: 0 }); } } // quatre brassées de bardeaux : une bûche
    else if (q && j.st === 'seen') { tell(s, 'theft', q, { idx: i, n: 0, seen: 1, by: j.by }); if (j.by >= 0 && j.by !== s.playerIdx) { jobSay(s, j.by, i, 'Au voleur ! Lâche ce bois !'); if (q.t !== undefined) npcCaught(s, i, q.t); } } drop(s, i); // vu par un autre que le héros : la loi du bourg
  }
}
export function stepSites(s, clk) {
  if (!clk || !worksOf(s).length) return 0; const m = s.minute, gale = m % 60 === 0 && s.weather === 3; if (thieves(s).size) prowl(s); if (m !== SLIFE.eve && m !== SLIFE.morn && m !== SLIFE.night && m !== SLIFE.talk && !gale) return 0; let k = 0;
  for (const q of [...worksOf(s)]) {
    if (!isOpenWork(s, q)) continue; k++; if (q.wg && q.cw) { if (m === SLIFE.eve) payday(s, q); else if (m === SLIFE.morn) morning(s, q); }
    if (m === SLIFE.talk && q.cw && WAIT[haltOf(s, q)] && near(s, q)) { const i = crew(s, q).find((c) => up(s, c)); if (i !== undefined) jobSay(s, i, -1, WAIT[haltOf(s, q)]); }
    if (m === SLIFE.night && !thieves(s).size) { const i = tempt(s, q), c = i >= 0 && spotsOf(s, q)[0]; if (c && send(s, i, c[0], c[1], { r: 1, why: 'thief', time: 2400 })) thieves(s).set(i, q.i); }
    if (gale && isOpenWork.raw(q) && q.sd !== s.day) { const { F, a } = liveOf(s, q); let t = -1, r = 0; for (let i = 0; i < F.len.truss; i++) if (a[F.off.truss + i] >= 2) t = F.off.truss + i; for (let i = 0; i < F.len.roof; i++) if (a[F.off.roof + i]) r++; if (t >= 0 && r < F.len.roof * 0.3) { q.sd = s.day; setPieces(s, q, [t], 1); tell(s, 'storm', q); } } // ni couverture ni contrevent : la dernière ferme se couche
  } return k;
}
// Une maison où trop de pièces furent posées par des gens d'un autre métier vieillit plus vite.
export function stepSitesDay(s) { let k = 0; for (const q of worksOf(s)) if (q.b && q.d !== undefined && q.bad) { addWear(s, lotKey(q), SLIFE.worn * Math.min(1, q.bad / liveOf(s, q).F.N)); k++; } return k; }
