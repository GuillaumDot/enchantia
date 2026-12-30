// www/src/blood_toll.js — Se rendre n'efface pas le sang (pur, 0 DOM/Three/aléa). Pendant un combat, chacun compte : qui a blessé qui, à bon droit ou
// non, et jusqu'où (légère, grave, mort). Quand l'un d'eux baisse les armes, le combat cesse mais les gens regardent à terre :
//   personne n'a rien : on respire, la garde gronde et laisse aller ; des bleus : l'amende, un mot sec ; un blessé grave : la geôle, le prix du
//   sang, un proche qui accourt, des passants qui reculent ; un mort : les siens crient vengeance, et rien ne s'achète plus.
// Le blessé parle à celui qui l'a frappé, pas à un autre ; qui n'a vu ni sang ni coup ne dit rien. On regarde aussi l'état de celui qui se rend :
// s'il se vide, on le panse d'abord. Avant même d'accorder sa grâce, le vainqueur pèse ce que l'autre a fait aux siens (mercyOf.toll).
// Même règle quand le héros cède et quand un habitant ou un brigand cède. Transitoire : s._tl = { par auteur: { victime: [dégâts, à tort, pas] } }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { soc, placeAt, witnesses } from './repute.js';
import { inParty } from './relations.js';
import { mercyOf } from './surrender.js';
import { justOf } from './blood_who.js';
import { kinOf } from './memo.js';
import { mettleOf, METTLE } from './mettle.js';
import { addOpinion } from './npc_bonds.js';
import { isWatch, watchNear } from './law_npc.js';
import { settle } from './law_settle.js';
import { setWield } from './wield.js';
import { tollLine } from './toll_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {}, P = {}, E0 = Object.freeze({});
// keep : ticks où l'on se souvient du combat ; grave : PV restants, ou part de vie prise, d'une blessure grave ; see : qui entend ; max : gens qui
// parlent ; gap : ticks entre deux paroles ; price, op : amende et opinion par gravité ; mercy : ce que pèse chaque blessé des siens au moment de la grâce
export const TOLL_B = Object.freeze({ keep: 3000, grave: 0.4, big: 0.5, see: 9, max: 5, gap: 14, price: Object.freeze([0, 4, 20, 0]), op: Object.freeze([0, -4, -16, -40]), mercy: Object.freeze([0, 3, 9, 22]), cap: 45, heal: 0.25 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const outlaw = (n) => !!(n.bitFlags & FL.HOSTILE) || n.faction >= 2;
const alive = (s, i) => i >= 0 && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);
const head = (s, i) => (s.playerIdx >= 0 && (i === s.playerIdx || inParty(s, i)) ? s.playerIdx : i); // ce que font les siens, on le met sur son compte
const book = (s) => s._tl || (s._tl = {});

// Écoute des coups et des morts, puis des redditions.
export function tollTap(s, ev) {
  let k = 0;
  for (const e of ev) {
    if (e.t === 'hit' && e.dmg > 0 && e.a >= 0 && e.d >= 0) {
      const a = head(s, e.a); if (a === head(s, e.d) || getNpc(s, e.d, V).bitFlags & FL.BEAST || getNpc(s, a, N).bitFlags & FL.BEAST) continue;
      const B = book(s)[a] || (book(s)[a] = {}), o = B[e.d]; if (o && s.tick - o[2] <= TOLL_B.keep) { o[0] += e.dmg; o[2] = s.tick; } else B[e.d] = [e.dmg, justOf(s, a, e.d) < 0 ? 1 : 0, s.tick]; k++;
    } else if (e.t === 'yield' && !e.no && e.idx >= 0) (s._ty || (s._ty = [])).push([e.idx, e.to ?? -1, s.tick]);
    else if (e.t === 'settled' && s.playerIdx >= 0) delete book(s)[s.playerIdx]; // réglé : ces blessés-là ne se paient pas deux fois
    else if (e.t === 'crime_known' && !e.anon && e.lvl > 0 && s.playerIdx >= 0) charge(s, e.town);
  }
  return k;
}
// Gravité de la blessure de v (dégâts reçus d) : 1 légère, 2 grave, 3 mort.
const gravity = (s, v, d) => { const n = getNpc(s, v, V); return !(n.bitFlags & FL.ALIVE) ? 3 : n.hp <= n.maxHp * TOLL_B.grave || d >= n.maxHp * TOLL_B.big || n.injuryFlags & 32 ? 2 : 1; };

// Ce que who a fait dans ce combat : { L [[victime, gravité, à tort]…] du plus grave au moins grave, sev (à tort seulement), worst (la pire victime) }.
export function tollOf(s, who) {
  const B = (s._tl || E0)[head(s, who)] || E0, L = [];
  for (const v in B) if (s.tick - B[v][2] <= TOLL_B.keep) L.push([+v, gravity(s, +v, B[v][0]), B[v][1]]);
  L.sort((a, b) => b[1] - a[1]); const w = L.find((x) => x[2]); return { L, sev: w ? w[1] : 0, worst: w ? w[0] : -1 };
}
// Crochet mercyOf.toll : la note que le vainqueur by retire à who pour ses compagnons blessés ou tués (même bande, même bourg).
export function tollMercy(s, by, who) {
  const e = s.ext[by] || E0; let k = 0;
  for (const [v, g] of tollOf(s, who).L) { const x = s.ext[v] || E0; if (v !== by && ((e.grp !== undefined && x.grp === e.grp) || (e.town !== undefined && x.town === e.town))) k += TOLL_B.mercy[g]; }
  return Math.min(TOLL_B.cap, k);
}

// Le dossier du héros au bourg tn compte les blessés (une fois chacun, à la hauteur de sa blessure) : amende, et geôle dès qu'un blessé est grave.
export function charge(s, tn) {
  const S = soc(s), L = S.law[tn]; if (!L || !L[0]) return 0; const W = (S.wv || (S.wv = {}))[tn] || (S.wv[tn] = []); let k = 0;
  for (const [v, g, bad] of tollOf(s, s.playerIdx).L) {
    if (!bad || outlaw(getNpc(s, v, N))) continue; const o = W.find((x) => x[0] === v), was = o ? o[1] : 0; if (g <= was) continue;
    L[1] += Math.max(0, TOLL_B.price[g] - TOLL_B.price[was]); if (g >= 2) L[0] = Math.max(L[0], 2); if (o) o[1] = g; else if (W.length < 4) W.push([v, g]); k++;
  }
  if (!W.length) delete S.wv[tn]; return k;
}

function tend(s, i) { // celui qui se rend se vide de son sang : on le panse
  const n = getNpc(s, i, N); if (!(n.injuryFlags & 32) && n.hp > n.maxHp * TOLL_B.heal) return false;
  setNpc(s, i, { injuryFlags: n.injuryFlags & ~32, hp: Math.max(n.hp, Math.round(n.maxHp * TOLL_B.heal)) }); s.events.push({ t: 'care', a: i, d: i, k: 'tend', tick: s.tick }); return true;
}

// who vient de baisser les armes devant to : chacun, autour, réagit à ce qu'il a fait. Rend les paroles prévues [[qui, rôle, gravité]…].
export function aftermath(s, who, to) {
  const T = tollOf(s, who), n = getNpc(s, who, P), x = n.gridX, y = n.gridY, hero = who === s.playerIdx, Q = [], used = new Set([who, s.playerIdx]), put = (i, r, g) => { if (i >= 0 && !used.has(i) && !(s.ext[i] || E0).peer && Q.length < TOLL_B.max) { used.add(i); Q.push([i, r, g]); } };
  if (!alive(s, who)) return Q; setWield(s, who, 0); const bad = outlaw(getNpc(s, who, N)), at = placeAt(x, y), tn = at >= 0 ? at : ((s.ext[to] || E0).town ?? -1), W = witnesses(s, x, y, who, TOLL_B.see, who), foe = to >= 0 && outlaw(getNpc(s, to, N));
  const g = to >= 0 && isWatch(s, to) ? to : watchNear(s, who, -1, TOLL_B.see), hurt = tend(s, who);
  if (foe) { const m = T.L.find((v) => v[1] >= 2 && (s.ext[v[0]] || E0).grp !== undefined && s.ext[v[0]].grp === (s.ext[to] || E0).grp); if (m) put(to, 'band', m[1]); return Q; } // il s'est rendu à des brigands : eux aussi ont leurs blessés
  if (hero && tn >= 0) { // la garde n'a plus besoin des témoins : il est là, et il s'est rendu
    const S = soc(s); if (g >= 0) for (const c of S.cr) if (c.tn === tn) c.t = Math.min(c.t, s.tick);
    if (g >= 0 && !T.sev && !(S.law[tn] && S.law[tn][0] >= 2)) S.cr = S.cr.filter((c) => c.tn !== tn || !/^(brawl|assault)$/.test(c.k)); // personne n'a rien : pas de quoi écrire
    if (T.sev < 3) settle.calm(s, tn); charge(s, tn); S.halt = s.tick + TOLL_B.gap; // les autres gardes baissent leurs armes, et l'on règle ça tout de suite
  }
  const taken = !hero && (bad || (s.ext[who] || E0).wtd || (s.ext[who] || E0).jl !== undefined); if (taken && !T.sev && !hurt) return Q; // un brigand, un recherché : la garde l'emmène (law_hunt.js), elle ne lui dit pas de rentrer chez lui
  if (g >= 0) put(g, hurt && T.sev < 2 ? 'care' : 'guard', T.sev);
  for (const [v, gr, wrong] of T.L) {
    if (!wrong) continue; if (gr < 3 && alive(s, v) && !outlaw(getNpc(s, v, N))) { put(v, 'victim', gr); if (hero) addOpinion(s, v, TOLL_B.op[gr]); setNpc(s, v, { moral: Math.max(0, getNpc(s, v, N).moral - gr * 8) }); }
    if (gr >= 2) for (const j of kinOf(s, v)) if (W.includes(j) && !used.has(j)) { put(j, 'kin', gr); if (hero) addOpinion(s, j, TOLL_B.op[gr]); break; }
  }
  for (const j of W.filter((i) => !isWatch(s, i)).sort((a, b) => cheb(getNpc(s, a, N), n) - cheb(getNpc(s, b, V), n)).slice(0, TOLL_B.max)) {
    if (used.has(j) || (s.ext[j] || E0).peer) continue; if (bad && !T.sev) break; // un invité parle et bouge de lui-même
    put(j, 'folk', T.sev); if (T.sev >= 2 && mettleOf(s, j).grit < METTLE.fear) { (s.react || (s.react = {}))[j] = { act: 'shelter', t: s.tick + 300 }; if (hero) addOpinion(s, j, -3); } // il se rend, mais on a vu ce qu'il sait faire
    if (Q.filter((q) => q[1] === 'folk').length >= 2) break;
  }
  return Q;
}

// À chaque pas, hors combat : les redditions à peser, puis les paroles, l'une après l'autre.
export function stepToll(s) {
  if (s.combat) return 0; const Y = s._ty, Q = s._tq || (s._tq = []); let k = 0;
  if (Y && Y.length) { s._ty = null; const seen = new Set(); for (const [who, to, t] of Y) { if (seen.has(who) || s.tick - t > TOLL_B.keep) continue; seen.add(who); let at = s.tick + 4; const sev = tollOf(s, who).sev, L = aftermath(s, who, to); for (const [i, r, g] of L) { Q.push([at, i, who, r, g]); at += TOLL_B.gap; } s.events.push({ t: 'aftermath', idx: who, to, sev, n: L.length, tick: s.tick }); k++; } }
  while (Q.length && Q[0][0] <= s.tick) { const [, i, who, r, g] = Q.shift(); if (!alive(s, i)) continue; const S = s._tsaid || (s._tsaid = []); let line = ''; for (let q = 0; q < 3; q++) { line = tollLine(s, i, who, r, g, q); if (!S.includes(line)) break; } S.push(line); if (S.length > 4) S.shift(); if (line) s.events.push({ t: 'job_say', idx: i, to: who, text: line, tick: s.tick }); }
  if (s._tl && s.tick % 600 === 0) for (const a in s._tl) { for (const v in s._tl[a]) if (s.tick - s._tl[a][v][2] > TOLL_B.keep) delete s._tl[a][v]; if (!Object.keys(s._tl[a]).length) delete s._tl[a]; }
  return k;
}
export function installToll(s) { s._tl = {}; s._ty = null; s._tq = []; mercyOf.toll = tollMercy; const T = s.taps || (s.taps = []); if (!T.includes(tollTap)) T.push(tollTap); return s; }
