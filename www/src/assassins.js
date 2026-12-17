// www/src/assassins.js — De vrais assassins (pur, 0 DOM/Three/aléa). Personne n'est assassin par hasard : dans chaque ville ou bourg, un
// enfant des rues, un déserteur, un braconnier, un marin sans scrupules (origine, tempérament, entité) vit d'un métier honnête le jour et
// d'un autre la nuit (ext.asn : son rang dans l'ombre, 1 à 3). Personne ne les paie pour rien : un contrat naît d'une vraie raison — l'ennemi
// juré du héros qui a de quoi payer, une rancune notée au carnet des dettes (mind_will s.w.af), le prétendant contre le roi. L'assassin
// étudie sa cible comme le héros (stakeout.tally : heures, seul, loin du conjoint), puis frappe à l'heure où elle est seule et sans méfiance :
// endormie, ivre au retour de la taverne, au guet quand le sommeil la prend. Près du héros, il le fait pour de vrai (assassin_hunt.js) ;
// loin de lui, la même comparaison des forces se joue en un calcul (sa discrétion contre l'œil de la cible et de ceux qui sont là).
// Sauvé : ext.asn, ext.asl (au vert jusqu'au jour), s.w.as { c: [contrats], d: jour du dernier, k: tués, f: ratés }.
// Contrat : [assassin, cible, client, jour, phase, carnet, prix, raison, heure, ent. assassin, ent. cible] ; phase 0 étude, 1 prêt, 2 en chasse.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { worldOf } from './climate.js';
import { SETTLEMENTS } from './settlement.js';
import { traitsOf } from './hero_traits.js';
import { nemList, recOf, sideOfRec } from './nemesis.js';
import { kingOf } from './crown.js';
import { scheduleAct } from './npc_routine.js';
import { npcRole } from './npc_look.js';
import { wardKind } from './ward.js';
import { drinksAt } from './habits.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
// max : contrats en cours ; gap : jours entre deux contrats ; grudge : rancune qui paie un meurtre ; learn : heures apprises par jour d'étude ;
// lie : jours au vert après un coup ; price : [héros (+ par niveau), habitant, garde, roi]
export const ASN = Object.freeze({ max: 3, gap: 4, grudge: -35, learn: 2, lie: 5, price: [40, 6, 30, 45, 240] });
const ORI = { orphan: 2, deserter: 3, poacher: 2, sailor: 1, miner: 1 }, SOFT = /^(gentle|pious|loyal)$/;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
export const asnOf = (s) => { const W = worldOf(s); return W.as || (W.as = { c: [], d: 0, k: 0, f: 0 }); };
const alive = (s, i, eid) => i >= 0 && i < s.npcCount && getNpc(s, i, M).bitFlags & FL.ALIVE && (eid === undefined || getNpc(s, i, M).entityId === eid);
export const isAssassin = (s, i) => !!(s.ext[i] && s.ext[i].asn);

// Une fois par monde : les assassins de chaque ville et bourg (deux là où il y a un marché noir), tirés de qui ils sont.
export function seedAssassins(s) {
  const A = asnOf(s); if (A.on) return 0; A.on = 1; let k = 0;
  const by = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || e.follow || i === s.playerIdx) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.BEAST | FL.HOSTILE | FL.CIVIL)) !== (FL.ALIVE | FL.CIVIL) || (n.ageLife & 7) !== 3 || ((e.cls ?? n.primaryDisc) & 7) === 0) continue;
    const T = traitsOf(s, i), o = ORI[T.origin.k]; if (!o || SOFT.test(T.temper.k)) continue;
    const sc = o * 1000 + ((hash2D(n.entityId | 0, 0xA55, s.seed | 0) >>> 0) % 1000), L = by.get(e.town) || []; L.push([sc, i, o]); by.set(e.town, L);
  }
  for (const t of SETTLEMENTS) {
    const L = by.get(t.id); if (!L || (t.kind !== 'town' && t.kind !== 'city')) continue; // villages, hameaux, carrefours : chacun s'y connaît trop
    const want = (t.locs || []).includes('black_market') ? 2 : 1; L.sort((a, b) => b[0] - a[0]);
    for (let j = 0; j < Math.min(want, L.length); j++) { const [, i, o] = L[j]; s.ext[i].asn = Math.min(3, 1 + (o >= 3 ? 1 : 0) + ((getNpc(s, i, N).level | 0) >= 5 ? 1 : 0)); k++; }
  }
  return k;
}

// Ce que fait la cible t à l'heure h, vu de loin (sa routine et ses soirs à la taverne) : la lettre du carnet.
export function predictCode(s, t, h, day = s.day) {
  const n = getNpc(s, t, N), e = s.ext[t] || {}, role = npcRole(n, e), base = role === 'guard' ? 'guard' : role === 'child' ? 'child' : role === 'scout' || role === 'hunter' ? 'roamer' : 'civil';
  if (drinksAt(s, t, h * 60 + 30, day)) return 'b';
  const a = scheduleAct(wardKind(s, t, n, base), h * 60 + 30, t, s.seed | 0, 0);
  return { sleep: 'z', wake: 'h', eat: 'm', work: 'w', social: 's', patrol: 'r', watch: 'g', wander: 'p', play: 'p', shelter: 'h' }[a] || 'h';
}

// L'heure qu'il choisit dans son carnet K, et ce qu'elle vaut (0 rien, 3 idéale) : endormie, ivre au retour, seule au travail, au guet de nuit.
export function chance(K, h) {
  if (!((K[0] >> h) & 1)) return 0;
  const c = K[3][h], prev = K[3][(h + 23) % 24], alone = (K[1] >> h) & 1, apart = (K[2] >> h) & 1;
  if (c === 'd') return 3; if (c === 'z') return 2 + (apart ? 1 : 0); if (prev === 'b' && c !== 'b') return 3; // ivre, il rentre seul dans la nuit
  if ((c === 'w' || c === 'p' || c === 'o') && alone) return 2; if (c === 'g' && (h >= 23 || h < 5)) return 2;
  return 0;
}
export function bestHour(K) { let b = -1, bv = 0; for (let k = 0; k < 24; k++) { const h = (k + 20) % 24, v = chance(K, h); if (v > bv) { bv = v; b = h; } } return b; }

// Une fois par jour : contrats nouveaux (une vraie raison et de quoi payer), étude des cibles loin du héros, ceux qui sont au vert.
export function stepAssassinsDay(s) {
  const A = asnOf(s); seedAssassins(s);
  for (let j = A.c.length - 1; j >= 0; j--) { const c = A.c[j]; if (!alive(s, c[0], c[9]) || !alive(s, c[1], c[10])) { A.c.splice(j, 1); continue; } study(s, c); }
  if (A.c.length < ASN.max && (s.day | 0) - (A.d | 0) >= ASN.gap) { const c = order(s); if (c) { A.c.push(c); A.d = s.day | 0; } }
  return A.c.length;
}
stepAssassinsDay.wrongs = null; // crochet à brancher à la fusion du fil « mémoire du monde » : (s) => [[client, cible, raison], …]
function study(s, c) { // un jour à la regarder vivre : ASN.learn heures de plus par rang, puis l'heure choisie
  if (c[4] > 0 || c[1] === s.playerIdx) { if (c[1] === s.playerIdx) c[4] = 1; return; }
  const K = c[5], r = (s.ext[c[0]] || {}).asn | 0; let got = 0;
  for (let k = 0; k < 24 && got < ASN.learn * (1 + r); k++) {
    const h = (k * 7 + (hash2D(c[9], s.day | 0, 0xE7) >>> 0)) % 24; if ((K[0] >> h) & 1) continue;
    const code = predictCode(s, c[1], h); K[0] |= 1 << h; K[3] = K[3].slice(0, h) + code + K[3].slice(h + 1);
    if (code === 'z' || code === 'w' || code === 'd' || code === 'g') K[1] |= 1 << h; // seul, vu de loin : au lit, à l'ouvrage, au guet
    if (code !== 'z' && code !== 'h' && code !== 'm') K[2] |= 1 << h;
    got++;
  }
  K[4] = s.day | 0; c[8] = bestHour(K); if (c[8] >= 0) c[4] = 1;
}

function order(s) { // qui veut la mort de qui, avec de quoi la payer
  const A = asnOf(s), busy = new Set(A.c.map((c) => c[1])), H = s.playerIdx;
  const tries = [];
  if (H >= 0 && !busy.has(H)) for (const i of nemList(s)) { const r = recOf(s, i); if (r && sideOfRec(r) < 0 && r[1] >= 2 && alive(s, i)) tries.push([i, H, 'feud']); }
  const W = worldOf(s); for (const r of W.af || []) if (r[2] * Math.pow(0.96, Math.max(0, s.day - r[3])) <= ASN.grudge) { const a = byEid(s, r[0]), b = byEid(s, r[1]); if (a >= 0 && b >= 0 && !busy.has(b)) tries.push([a, b, 'grudge']); }
  const K = kingOf(s); if (K >= 0 && !busy.has(K)) for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].plot === 'pr' && alive(s, i)) tries.push([i, K, 'crown']);
  if (stepAssassinsDay.wrongs) for (const w of stepAssassinsDay.wrongs(s)) if (!busy.has(w[1]) && alive(s, w[0]) && alive(s, w[1])) tries.push(w); // LINK mémoire du monde : torts graves entre habitants [client, cible, raison]
  for (const [cl, t, why] of tries) {
    const price = priceOf(s, t), mc = getNpc(s, cl, N).copper | 0; if (mc < price >> 1 || cl === t) continue;
    const a = pick(s, t, cl); if (a < 0) continue;
    const ac = getNpc(s, a, N).copper | 0; setNpc(s, cl, { copper: mc - (price >> 1) }); setNpc(s, a, { copper: ac + (price >> 1) }); // la moitié d'avance, de main à main
    s.events.push({ t: 'contract', a, tg: t, by: cl, why, tick: s.tick });
    return [a, t, cl, s.day | 0, 0, [0, 0, 0, '........................', 0, 0], price, why, -1, getNpc(s, a, N).entityId, getNpc(s, t, N).entityId];
  }
  return null;
}
export function priceOf(s, t) {
  if (t === s.playerIdx) return ASN.price[0] + ASN.price[1] * (getNpc(s, t, N).level | 0);
  if (t === kingOf(s)) return ASN.price[4];
  const e = s.ext[t] || {}; return ((e.cls ?? getNpc(s, t, N).primaryDisc) & 7) === 0 ? ASN.price[3] : ASN.price[2];
}
function pick(s, t, cl) { // l'assassin libre le plus proche de la cible
  const busy = new Set(asnOf(s).c.map((c) => c[0])), T = getNpc(s, t, M); let b = -1, bd = 1e9;
  for (let i = 0; i < s.npcCount; i++) {
    if (!isAssassin(s, i) || busy.has(i) || i === t || i === cl || ((s.ext[i].asl | 0) > (s.day | 0)) || !alive(s, i)) continue;
    const d = cheb(getNpc(s, i, N), T); if (d < bd) { bd = d; b = i; }
  }
  return b;
}
function byEid(s, id) { for (let i = 0; i < s.npcCount; i++) if (getNpc(s, i, N).entityId === id) return i; return -1; }

// Crochet stakeout knows.npc : l'assassin connaît l'heure de sa cible (+1 de discrétion face à elle).
export function asnKnows(s, o, i) { for (const c of asnOf(s).c) if (c[0] === i && c[1] === o) return (c[5][0] >> Math.floor(s.minute / 60)) & 1; return 0; }
