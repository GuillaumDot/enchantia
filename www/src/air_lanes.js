// www/src/air_lanes.js — Les couloirs du ciel (pur, 0 DOM/Three ; aléa = graine). Rien ne sort de rien : la fumée monte des vraies maisons en feu et des
// vrais feux d'herbe (fire.js), la cendre de la montagne du pays de cendres (Z5), l'odeur des vraies charognes ; le vent du jour (climate.windOf) les pousse d'une zone à
// l'autre, la pluie les rabat, la distance les use. Un panache = quelques nombres ; vingt-huit au plus, le plus maigre laisse sa place.
//   Z.a.pf : [[x, y, force 0..100, genre SKY, âge en heures, x et y de sa source], …]      Z.a.ws : [cendres et fumée des 5 zones, 0..100]
//   stepAir(s, Z, beat, t)       à chaque heure : on pousse, on use, on souffle ; le héros et les gens tousent (événement 'cough')
//   skyAt(s, x, y, kind) -> 0..100 : ce qu'on respire là ; skyAt.of(…) -> le panache le plus fort (sa source), ou null ;  skyAt.veil -> 0.35..1 (la vue)
//   airSoil(s, T) -> 0.5..1 : la cendre salit les récoltes (economy.stepEconomyDay.soil)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { windOf } from './climate.js';
import { eachBlaze } from './fire.js';
import { zoneAt } from './biome.js';
import { zoneGraph } from './zone_graph.js';
import { emitSound } from './npc_sense.js';
import { visOf } from './light.js';
import { znOf, BEAT } from './zone_state.js';

const FL = MATH_CAPS.FLAGS, N = {}, r1 = (v) => Math.round(v * 10) / 10, X = 0, Y = 1, F = 2, K = 3, AGE = 4, SX = 5, SY = 6;
export const SKY = Object.freeze({ SMOKE: 0, ASH: 1, SMELL: 2 });
// max : panaches ; move : cases par heure et par cran de vent ; keep : ce qui reste après une heure (par genre) ; rain : sous l'averse ; r, grow : rayon et ce qu'il gagne par heure ;
// min : dessous, il se dissipe ; ash : toutes les n heures par vent ; far : bout du monde ; heavy : on tousse ; choke : on suffoque ; hurt : vie perdue par heure (jamais mortel) ; soil : cendre qui étouffe un champ
export const AIR = Object.freeze({ max: 28, move: 10, keep: [0.86, 0.94, 0.8], rain: 0.6, r: [14, 40, 16], grow: [3, 4, 3], min: 6, ash: 4, puff: 55, far: 900, heavy: 25, choke: 55, hurt: 2, tire: 12, soil: 200 });
const ofZ = (s) => (s.w && s.w.zn && s.w.zn.a.pf) || null, radius = (q) => AIR.r[q[K]] + AIR.grow[q[K]] * q[AGE];

// Un souffle à (x, y) : grossit le panache tout neuf d'à côté, sinon en fait un autre.
export function puff(s, x, y, f, kind) {
  const L = ofZ(s); if (!L || x < -1024 || x > 1024) return null; const q = L.find((o) => o[K] === kind && !o[AGE] && Math.hypot(o[X] - x, o[Y] - y) < 24);
  if (q) { q[F] = Math.min(100, r1(Math.max(q[F], f) + Math.min(q[F], f) * 0.3)); return q; }
  const o = [Math.round(x), Math.round(y), Math.min(100, r1(f)), kind, 0, Math.round(x), Math.round(y)]; L.push(o); return o;
}
export function skyAt(s, x, y, kind = SKY.SMOKE) { const q = skyAt.of(s, x, y, kind); return q ? skyAt.v : 0; }
skyAt.v = 0;
skyAt.of = (s, x, y, kind = SKY.SMOKE) => {
  const L = ofZ(s); let b = null; skyAt.v = 0; if (!L || !L.length || x < -1024) return null;
  for (const q of L) { if (q[K] !== kind) continue; const R = radius(q), dx = x - q[X], dy = y - q[Y]; if (dx > R || dx < -R || dy > R || dy < -R) continue; const v = q[F] * (1 - (dx * dx + dy * dy) / (R * R)); if (v > skyAt.v) { skyAt.v = v; b = q; } }
  return b;
};
skyAt.veil = (s, x, y) => { const L = ofZ(s); if (!L || !L.length) return 1; const v = skyAt(s, x, y, SKY.SMOKE) + skyAt(s, x, y, SKY.ASH) * 0.6; return v < 10 ? 1 : Math.max(0.35, 1 - (v - 10) / 110); };

function breathe(s, t) { // ce que la terre envoie au ciel en une heure
  eachBlaze(s, (b) => puff(s, b.x, b.y, 30 + b.heat * 0.5, SKY.SMOKE));
  const A = s.grid && s.grid.active; if (A && A.size) { // herbe et broussailles : un panache par quartier de 32 cases où plusieurs cases brûlent
    const T = new Map(); let c = 0; for (const k of A) { if (++c > 400) break; const x = (k >>> 16) << 16 >> 16, y = (k & 0xffff) << 16 >> 16; if (((getCell(s.grid, x, y) >> 4) & 7) !== 2) continue; const q = (x >> 5) * 4096 + (y >> 5), o = T.get(q) || [0, 0, 0]; o[0]++; o[1] += x; o[2] += y; T.set(q, o); }
    for (const o of T.values()) if (o[0] >= 3) puff(s, o[1] / o[0], o[2] / o[0], Math.min(90, 16 + 4 * o[0]), SKY.SMOKE);
  }
  if (t.h % AIR.ash === 0 && windOf(s).f >= 1) { const p = air5(s); if (p) puff(s, p[0], p[1], AIR.puff + 12 * (windOf(s).f - 1), SKY.ASH); }
  if (t.h % 6 === 0) { // les charognes d'un même coin font une seule odeur
    const T = new Map(); for (let i = 0; i < s.npcCount; i++) { const f = s.dv.getUint32(i * 64 + 32, true); if (f & FL.ALIVE || !(f & (FL.DEAD | FL.CARCASS))) continue; const n = getNpc(s, i, N); if (n.gridX < -1024 || n.gridX > 1024 || (!n.gridX && !n.gridY)) continue; const q = (n.gridX >> 5) * 4096 + (n.gridY >> 5), o = T.get(q) || [0, 0, 0]; o[0]++; o[1] += n.gridX; o[2] += n.gridY; T.set(q, o); }
    for (const o of [...T.values()].sort((a, b) => b[0] - a[0]).slice(0, 6)) puff(s, o[1] / o[0], o[2] / o[0], Math.min(80, 24 + 14 * o[0]), SKY.SMELL);
  }
}
const air5 = (s) => { const p = zoneGraph.of(s).zones[4].poles[3] || zoneGraph.of(s).zones[4].poles[0]; return p ? [p.x, p.y] : null; }; // la montagne : le pôle du fond de la Z5
stepAir.vent = air5;

function drift(s, L) {
  const w = windOf(s), l = Math.hypot(w.dx, w.dy) || 1, d = AIR.move * Math.max(0.3, w.f), wet = s.weather === 2 || s.weather === 3;
  for (const q of L) { q[X] = Math.round(q[X] + w.dx / l * d); q[Y] = Math.round(q[Y] + w.dy / l * d); q[F] = r1(q[F] * AIR.keep[q[K]] * (wet ? AIR.rain : 1)); q[AGE]++; }
  for (let i = L.length - 1; i >= 0; i--) if (L[i][F] < AIR.min || Math.abs(L[i][X]) > AIR.far || Math.abs(L[i][Y]) > AIR.far) L.splice(i, 1);
}
function zones(s, Z, t) { // le ciel de chaque zone (celles de l'île PvE : la cendre qui a passé le détroit ne compte plus) : ce qu'en couvrent les panaches (cinq points par panache)
  const seed = (s.grid ? s.grid.seed : s.seed) >>> 0, A = [0, 0, 0, 0, 0];
  for (const q of Z.a.pf) { if (q[K] === SKY.SMELL) continue; const R = radius(q) * 0.6; for (const [a, b] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) { const z = zoneAt(seed, Math.round(q[X] + a), Math.round(q[Y] + b)); if (z >= 1 && z <= 5 && !zoneAt.pvp(seed, Math.round(q[X] + a), Math.round(q[Y] + b))) A[z - 1] += q[F] * (q[K] === SKY.ASH ? 0.05 : 0.12); } }
  for (let z = 0; z < 5; z++) { const v = Math.min(100, Math.max(A[z], Z.a.ws[z] * 0.8)); Z.a.ws[z] = v < 1 ? 0 : r1(v); if (t.hour === 7 && v >= AIR.heavy) znOf.tell(s, 'sky', z + 1, { v: Math.round(v) }); } // le ciel du matin, s'il est lourd
}
function choke(s, t) { // au plus épais, chacun tousse et se fatigue ; on suffoque sans en mourir : celui qui reste là s'use
  const L = ofZ(s); if (!L.some((q) => q[K] !== SKY.SMELL && q[F] >= AIR.heavy)) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of L) if (q[K] !== SKY.SMELL) { const R = radius(q); x0 = Math.min(x0, q[X] - R); x1 = Math.max(x1, q[X] + R); y0 = Math.min(y0, q[Y] - R); y1 = Math.max(y1, q[Y] + R); }
  x0 = Math.max(x0, -1024); x1 = Math.min(x1, 1024); const dv = s.dv; // hors du carré des panaches, rien à respirer : la place d'abord, lue brute
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) {
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true); if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue; const v = skyAt(s, n.gridX, n.gridY, SKY.SMOKE) + skyAt(s, n.gridX, n.gridY, SKY.ASH) * 0.5; if (v < AIR.heavy) continue;
    setNpc(s, i, { fatigue: Math.min(255, n.fatigue + Math.round(AIR.tire * v / 100)), ...(v >= AIR.choke && n.hp > 12 ? { hp: n.hp - AIR.hurt } : {}) }); if (t.live && (i === s.playerIdx || (hash2D(i, t.h, s.seed ^ 0xa1f) >>> 0) % 3 === 0)) hack(s, i, n, v);
  }
}
const hack = (s, i, n, v) => { const p = s.playerIdx < 0 ? null : getNpc(s, s.playerIdx, {}); if (p && Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) > 24) return; if (!(n.bitFlags & FL.BEAST)) emitSound(s, n.gridX, n.gridY, 6, 'cough', i); s.events.push({ t: 'cough', idx: i, x: n.gridX, y: n.gridY, v: Math.round(v), tick: s.tick }); };

export function stepAir(s, Z, beat, t) {
  if (beat === BEAT.HOUR) { const L = Z.a.pf; drift(s, L); breathe(s, t); if (L.length > AIR.max) { L.sort((a, b) => b[F] - a[F]); L.length = AIR.max; } zones(s, Z, t); choke(s, t); }
  else if (beat === BEAT.MIN && s.minute % 10 === 0 && Z.a.pf.length && s.playerIdx >= 0) { const n = getNpc(s, s.playerIdx, N), v = skyAt(s, n.gridX, n.gridY, SKY.SMOKE); if (v >= AIR.heavy && n.bitFlags & FL.ALIVE) hack(s, s.playerIdx, n, v); }
}
export function airSoil(s, T) { return 1 - Math.min(0.5, skyAt(s, T.x, T.y, SKY.ASH) / AIR.soil + skyAt(s, T.x, T.y, SKY.SMOKE) / (AIR.soil * 2)); }
visOf.veil = skyAt.veil; // la fumée cache qui s'y tient, à tout le monde (light.js)
