// www/src/amity.js — Ce que les bourgs pensent les uns des autres (pur, 0 DOM/Three ; aléa = graine). Entre deux bourgs habités, une
// entente de -100 (brouillés) à +100 (liés d'amitié) : les voisins héritent d'une vieille histoire tirée de la graine (bornage, noces,
// marchés), puis tout ce qui arrive la fait bouger : charrettes qui commercent, octroi trop lourd, rixes, émissaires, pactes, arrêts
// du roi. Elle revient lentement vers son fond (amity_cause.aimOf). Ici : l'état sauvé (s.w.dpl), la lecture, et `warm`, seul point d'écriture.
// État : { d: jour traité, r: [entente par paire], v: { paire: échanges récents (dizaines de cuivres) }, y: { paire: dernière cause },
// p: [[a, b, genre, fin]] pactes, x: [[qui ferme, à qui, jour]] portes fermées, m: [missions], c: [bourg, fin, genre] charte du roi,
// q: { paire: jour du dernier refus }, t: { paire: cuivres échangés aujourd'hui }, h: { paire: octroi lourd levé aujourd'hui } }.
import { SETTLEMENTS, ROADS } from './settlement.js';
import { hash2D } from './state.js';
import { worldOf } from './climate.js';

export const AMITY = Object.freeze({ feud: -45, cold: -20, warm: 20, bond: 45, base: Object.freeze([-58, 42]), drift: 2, cap: 1600 }); // seuils, vieille histoire au pire et au mieux, un point tous les 2 jours, octets
export const TIE_FR = Object.freeze({ '-2': 'brouillés', '-1': 'en froid', 0: 'sans histoire', 1: 'en bons termes', 2: 'liés d\'amitié' });
export const WHY = Object.freeze({ trade: 1, toll: 2, ban: 3, fray: 4, pact: 5, envoy: 6, snub: 7, lost: 8, ruled: 9, envy: 10, fed: 11, feast: 12, hero: 13, peace: 14, crime: 15, mayors: 16, old: 17, rival: 18, embargo: 19, war: 20, oath: 21, plot: 22, thug: 23 });
const N = SETTLEMENTS.length, clamp = (v) => Math.max(-100, Math.min(100, Math.round(v)));
const live = (id) => id >= 0 && id < N && SETTLEMENTS[id].r > 0;

// Indice d'une paire de bourgs (a ≠ b) dans le tableau des ententes.
export function pairOf(a, b) { return a > b ? pairOf(b, a) : a * N - ((a * (a + 1)) >> 1) + b - a - 1; }
pairOf.ends = (p) => { for (let a = 0, k = 0; a < N; a++) { if (p < k + N - a - 1) return [a, a + 1 + p - k]; k += N - a - 1; } return [-1, -1]; };

// Les bourgs habités, et pour chacun ses voisins : reliés par une route, directement ou à travers un carrefour.
let NEAR = null, IDS = null;
export function townIds() { return IDS || (IDS = SETTLEMENTS.filter((t) => t.r > 0).map((t) => t.id)); }
export function nearOf(id) {
  if (!NEAR) {
    const by = {}, adj = {}; NEAR = {};
    for (const t of SETTLEMENTS) by[t.key] = t;
    for (const r of ROADS) { (adj[r.a] || (adj[r.a] = [])).push(r.b); (adj[r.b] || (adj[r.b] = [])).push(r.a); }
    for (const T of SETTLEMENTS) {
      if (!(T.r > 0)) continue; const out = new Set(), seen = new Set([T.key]), open = [T.key];
      while (open.length) for (const k of adj[open.pop()] || []) { if (seen.has(k)) continue; seen.add(k); const U = by[k]; if (U && U.r > 0) out.add(U.id); else if (U) open.push(k); }
      NEAR[T.id] = [...out].sort((a, b) => a - b);
    }
  }
  return NEAR[id] || [];
}
// La vieille histoire de deux voisins (AMITY.base : un peu plus souvent méfiants qu'amis), tirée de la graine ; 0 entre bourgs qui ne se touchent pas.
export function baseOf(s, a, b) {
  if (a > b) return baseOf(s, b, a);
  return live(a) && live(b) && nearOf(a).includes(b) ? ((hash2D(a * 31 + b, 9173, s.seed | 0) >>> 0) % (AMITY.base[1] - AMITY.base[0] + 1)) + AMITY.base[0] : 0;
}

export function tiesOf(s) {
  const W = worldOf(s); if (W.dpl) return W.dpl;
  const r = new Array((N * (N - 1)) >> 1).fill(0);
  for (const a of townIds()) for (const b of nearOf(a)) if (b > a) r[pairOf(a, b)] = baseOf(s, a, b);
  return (W.dpl = { d: s.day, r, v: {}, y: {}, p: [], x: [], m: [] });
}

// L'entente entre a et b (-100..100), son rang (-2 brouillés, -1 en froid, 0, 1 bons termes, 2 amitié).
export function tie(s, a, b) { return a === b || !live(a) || !live(b) ? 0 : tiesOf(s).r[pairOf(a, b)] | 0; }
export const rankOf = (v) => (v <= AMITY.feud ? -2 : v <= AMITY.cold ? -1 : v >= AMITY.bond ? 2 : v >= AMITY.warm ? 1 : 0);

// L'entente bouge de d pour la cause why (WHY) ; o = { min, max } : bornes que cette cause ne franchit pas à elle seule.
// Un changement de rang se dit : événement { t: 'ties', a, b, from, to, why }. Rend la nouvelle entente.
export function warm(s, a, b, d, why = 0, o = null) {
  if (a === b || !live(a) || !live(b) || !d) return tie(s, a, b);
  const D = tiesOf(s), p = pairOf(a, b), v0 = D.r[p] | 0; let v = clamp(v0 + d);
  if (o && d < 0 && o.min !== undefined) v = Math.min(v0, Math.max(v, o.min)); if (o && d > 0 && o.max !== undefined) v = Math.max(v0, Math.min(v, o.max));
  if (v === v0) return v0;
  D.r[p] = v; if (why && Math.abs(d) >= 2) D.y[p] = why;
  const k0 = rankOf(v0), k = rankOf(v); if (k !== k0 && s.events) s.events.push({ t: 'ties', a: Math.min(a, b), b: Math.max(a, b), from: k0, to: k, why, tick: s.tick });
  return v;
}
// Tous les AMITY.drift jours, chaque entente fait un pas vers son fond : les colères retombent, les amitiés s'usent. aim(s, a, b) rend
// [le fond, sa cause] (amity_cause.aimOf) ; sans lui, la vieille histoire. La cause du fond s'écrit quand aucune autre n'est fraîche.
export function driftDay(s, aim = null) {
  if (s.day % AMITY.drift) return 0; const D = tiesOf(s), ids = townIds(); let n = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j], p = pairOf(a, b), v = D.r[p] | 0, [to, why] = aim ? aim(s, a, b) : [baseOf(s, a, b), 0];
    if (v !== to) { warm(s, a, b, Math.sign(to - v)); n++; }
    if (Math.abs(v - to) <= 2) { if (why && Math.abs(to) >= 10) D.y[p] = why; else delete D.y[p]; }
  }
  return n;
}

// Pacte en cours entre a et b ([a, b, genre 1 commerce | 2 entraide | 3 trêve, dernier jour]) ; portes fermées de l'un à l'autre.
export function pactOf(s, a, b) { const D = s.w && s.w.dpl; if (!D || a === b) return null; const x = Math.min(a, b), y = Math.max(a, b); return D.p.find((p) => p[0] === x && p[1] === y) || null; }
export function banned(s, a, b) { const D = s.w && s.w.dpl; return !!D && a !== b && D.x.some((x) => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a)); }
export function charterOf(s, id) { const c = s.w && s.w.dpl && s.w.dpl.c; return c && c[0] === id && c[1] >= s.day ? c : null; }
// Ce qu'un bourg vit avec chacun de ses voisins et de ses partenaires : [{ id, v, rank, why, pact, ban, vol }] du pire au meilleur.
export function tiesWith(s, id) {
  if (!live(id)) return []; const D = tiesOf(s), out = [];
  for (const b of townIds()) {
    if (b === id) continue; const p = pairOf(id, b), v = D.r[p] | 0, pact = pactOf(s, id, b), ban = D.x.find((x) => (x[0] === id && x[1] === b) || (x[0] === b && x[1] === id)) || null;
    if (!nearOf(id).includes(b) && !v && !pact && !ban && !D.v[p]) continue;
    out.push({ id: b, v, rank: rankOf(v), why: D.y[p] | 0, pact, ban, vol: (D.v[p] | 0) * 10 });
  }
  return out.sort((x, y) => x.v - y.v || x.id - y.id);
}

// Contrôle (tests, soak) : chaîne vide si l'état est sain et léger.
export function amityCheck(s) {
  const D = s.w && s.w.dpl; if (!D) return '';
  for (const v of D.r) if (!(v >= -100 && v <= 100) || v !== Math.round(v)) return 'entente hors bornes : ' + v;
  for (const p of D.p) if (!live(p[0]) || !live(p[1]) || !(p[0] < p[1]) || !(p[2] >= 1 && p[2] <= 3)) return 'pacte mal formé : ' + JSON.stringify(p);
  for (const x of D.x) if (!live(x[0]) || !live(x[1]) || x[0] === x[1]) return 'portes fermées mal formées : ' + JSON.stringify(x);
  for (const x of D.x) { const p = pactOf(s, x[0], x[1]); if (p) return 'pacte et portes fermées ensemble : ' + JSON.stringify(p); }
  if (D.m.length > 6) return 'trop d\'émissaires : ' + D.m.length;
  const size = JSON.stringify(D).length; return size > AMITY.cap ? 'ententes trop lourdes : ' + size + ' octets' : '';
}
