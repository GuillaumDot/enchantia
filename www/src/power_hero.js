// www/src/power_hero.js — Le héros dans les affaires des puissances (pur, 0 DOM/Three/aléa). Il part de rien : un vagabond qu'aucun maire n'écoute.
// Chaque bourg lui accorde une confiance, de 0 à 100, qu'il gagne en servant (une nouvelle que le maire ignorait, un message porté, une grève
// apaisée, un espion démasqué, un otage racheté) et qu'il perd en trahissant. Elle ouvre quatre rangs :
//   0 vagabond   1 homme de confiance (on lui dit ce qu'on prépare)   2 conseiller (on l'écoute sur un décret)   3 bras droit (il pèse sur la guerre
//   et la paix ; un seul bourg à la fois, qui le paie chaque matin)
// La confiance tient à un homme : le maire change, il n'en reste que la moitié. État : s.w.pw.hr = { bourg: [confiance, maire, jour du dernier conseil, rang] }.
import { getNpc, setNpc } from './state.js';
import { townWage } from './economy.js';
import { mayorOf } from './mayor.js';
import { heroNews, knownAt, learn, TID } from './tidings.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { pwOf, pwCheck } from './power.js';
import { herald, PN } from './power_lines.js';

const N = {};
export const HERO = Object.freeze({ rank: Object.freeze([0, 15, 40, 70]), talk: 5, wage: 6, news: 4, fade: 9, max: 6, foe: -6 });
export const RANK_FR = Object.freeze(['un vagabond', 'un homme de confiance', 'un conseiller', 'le bras droit du maire']);
const recs = (s) => (s.w && s.w.pw && s.w.pw.hr) || {};
const rec = (s, id) => { const P = pwOf(s), H = P.hr || (P.hr = {}); if (!H[id]) { const K = Object.keys(H); if (K.length >= HERO.max) delete H[K.sort((a, b) => H[a][0] - H[b][0])[0]]; H[id] = [0, mayorOf(s, id), -99, 0]; } return H[id]; };
export function faithOf(s, id) { const r = recs(s)[id]; if (!r) return 0; const m = mayorOf(s, id); if (m >= 0 && r[1] !== m) { r[0] >>= 1; r[1] = m; r[3] = r[0] >= HERO.rank[1] ? Math.min(r[3], 1) : 0; } return r[0]; }
export const rankIn = (s, id) => { const v = faithOf(s, id), r = v >= HERO.rank[3] ? 3 : v >= HERO.rank[2] ? 2 : v >= HERO.rank[1] ? 1 : 0; return r === 3 && lordship(s) !== id && lordship(s) >= 0 ? 2 : r; };
const lordship = (s) => { for (const id in recs(s)) if (recs(s)[id][3] === 3) return +id; return -1; }; // le bourg dont il est le bras droit
// La confiance du maire de id change de d. Rend le nouveau rang s'il vient de monter (1 à 3), -1 s'il a baissé, 0 sinon.
export function esteem(s, id, d) {
  faithOf(s, id); const r = rec(s, id); r[0] = Math.max(0, Math.min(100, r[0] + d)); const k = rankIn(s, id), was = r[3]; if (k === was) return 0; r[3] = k;
  s.events.push({ t: 'lord', k: k > was ? 'up' : 'down', town: id, rank: k, tick: s.tick }); if (k > was && k >= 2) herald(s, PN.lord, [id, k === 3 ? 9 : k], id, 1); return k > was ? k : -1;
}
esteem.lord = lordship;
export const mayAdvise = (s, id) => rankIn(s, id) >= 2 && s.day - rec(s, id)[2] >= HERO.talk; // on ne l'écoute pas tous les jours
export const advised = (s, id) => { rec(s, id)[2] = s.day; };

// Ce que ce bourg a fait, signé ou proclamé lui-même : on ne le lui vend pas.
const both = () => [PN.strike, PN.settle, PN.patron, PN.ally, PN.vassal, PN.tribute, PN.yield, PN.hostage, PN.peace, PN.king], own = (t, id) => (t.k === 'pw' ? t.a[0] === PN.lord || (t.a[1] === id && t.a[0] !== PN.slain) || (t.a[2] === id && both().includes(t.a[0])) : t.k === 'ban' && t.a[0] === id);
// Les nouvelles que le héros sait et que le bourg ignore, les plus graves d'abord ; passé le temps de l'oubli, elles ne valent plus rien.
export const scoops = (s, id) => heroNews(s).filter((h) => /^(pw|ban|pact)$/.test(h.t.k) && knownAt(s, h.t, id) === null && !own(h.t, id) && s.day - h.t.d <= Math.min(12, TID.forget[h.t.lv] ?? 6)).map((h) => h.t).sort((a, b) => b.lv - a.lv || b.d - a.d);
// Il les raconte au maire : le bourg les sait, et paie ce qu'elles valent (double si elles parlent de lui). Rend { n, pay, up }.
export function tellMayor(s, id) { const L = scoops(s, id).slice(0, 3); let v = 0; for (const t of L) { v += (2 + t.lv * 3) * ((t.k === 'pw' ? herald.about(t.a, id) : t.a[0] === id || t.a[1] === id) ? 2 : 1); learn(s, t, id, 'hero'); } const pay = L.length ? townWage(s, id, Math.min(24, v)) : 0; gain(s, pay); return { n: L.length, pay, L, up: L.length ? esteem(s, id, HERO.news * L.length) : 0 }; }
export const gain = (s, c) => { const h = s.playerIdx; if (h >= 0 && c) setNpc(s, h, { copper: Math.max(0, (getNpc(s, h, N).copper | 0) + c) }); return c; };
export const purseOf = (s) => (s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N).copper | 0 : 0);

// Le héros a vendu ou acheté à un homme du bourg b : ceux qui lui font confiance et sont en guerre avec b finissent par le savoir (une fois par jour).
export function dealt(s, i) {
  const b = (s.ext[i] || {}).town, H = recs(s), T = transientOf(s); if (!(b >= 0 && b < 100)) return 0; let n = 0;
  for (const id in H) if (+id !== b && H[id][0] >= HERO.rank[1] && dealt.foes(s, +id).includes(b) && (T.pwh || (T.pwh = {}))[id] !== s.day) { T.pwh[id] = s.day; n++; esteem(s, +id, HERO.foe); s.events.push({ t: 'lord', k: 'trade', town: +id, foe: b, tick: s.tick }); }
  return n;
}
dealt.foes = () => []; // war.foesOf (power_tick.js)

// Le matin : le bras droit touche son gage ; une confiance qu'on ne nourrit pas s'use.
export function heroDay(s) { const H = recs(s), P = s.w && s.w.pw; if (!P || !P.hr) return 0; let pay = 0; for (const id in H) { if (s.day % HERO.fade === 0) esteem(s, +id, -1); if (H[id] && H[id][3] === 3) pay = gain(s, townWage(s, +id, HERO.wage)); if (H[id] && !H[id][0]) delete H[id]; } if (!Object.keys(P.hr).length) delete P.hr; return pay; }
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const id in P.hr || {}) { const r = P.hr[id]; if (!SETTLEMENTS[id] || r.length !== 4 || !(r[0] >= 0 && r[0] <= 100)) return 'rang mal formé : ' + id + ' ' + JSON.stringify(r); } return ''; });
