// www/src/air_life.js — Ce que l'air fait aux bêtes (pur, 0 DOM/Three ; aléa = graine). Les hardes, meutes et ours quittent un pays enfumé pour le premier
// gîte hors du panache, là où elles boivent ; un carnassier affamé remonte l'odeur d'une charogne jusqu'à elle, si loin que le vent l'ait portée, et la
// mange pour de vrai (cause_acts : la carcasse n'est plus là) ; le wyrm chasse porté par le vent, plus loin vers l'aval du vent, jamais face à lui ; l'hiver,
// les hardes des zones hautes (Z3 à Z5) gagnent une zone plus douce et remontent au dégel (wild_home.js lit r.up). Le registre des causes le raconte.
//   stepAirLife(s, G, Z, beat, t)      airLife.wind(s, g, I, reach) -> les proies, dans l'ordre où le vent y mène (food_chain.js)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { zoneAt } from './biome.js';
import { windOf } from './climate.js';
import { registry, groupsOf, setState, note } from './causes.js';
import { openDens, densOf, gameNear, townNear, HABITAT } from './habitat.js';
import { relocate, inView, blank } from './cause_acts.js';
import { stepFoodChain, MEAT, HUNGER } from './food_chain.js';
import { livable } from './wild_water.js';
import { HOME } from './wild_home.js';
import { denOk } from './zone_lairs.js';
import { skyAt, SKY } from './air_lanes.js';
import { znOf, BEAT } from './zone_state.js';

const FL = MATH_CAPS.FLAGS, N = {}, WILD = ['herd', 'pack', 'bear', 'fox', 'lynx'], CARC = ['wolf', 'boar', 'bear', 'stag'], BASE = { herd: 'graze', pack: 'hunt', bear: 'forage', fox: 'hunt', lynx: 'hunt' };
// flee : fumée qui chasse une bête ; clear : air qu'elle accepte ; span : portée d'une recherche ; scent : odeur qui l'attire, close : jusqu'où elle cherche la charogne autour de la source ;
// eats : part de la faim d'une proie que rend une charogne ; move : hardes qui migrent par jour ; steps : distances sondées ; rest : jours avant de reprendre son train ; down : portée du wyrm sous le vent (× reach)
export const LIFE = Object.freeze({ flee: 38, clear: 12, span: 110, scent: 10, close: 48, eats: 0.5, move: 3, steps: Object.freeze([70, 120, 180]), rest: 3, down: 2 });
const seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, takenBy = (I, g) => { const T = []; for (const q of I.G.values()) if (q !== g) T.push([q.x, q.y]); return T; };

function settleAt(s, g, c) { // portée hors de vue ; sous les yeux du héros, elle y va d'elle-même
  const k = relocate(s, g.ids, c.x, c.y); for (const i of g.ids) if (s.ext[i]) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y] }); if (k) { g.x = c.x; g.y = c.y; } return k;
}
function flee(s, I, R) { // la fumée : on part, sans choisir longtemps
  if (!s.w.zn.a.pf.some((q) => q[3] === SKY.SMOKE && q[2] >= LIFE.flee)) return 0; let n = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || g.hum || !g.n || !WILD.includes(r.k) || skyAt(s, g.x, g.y) < LIFE.flee) continue; const w = windOf(s); let b = null, bv = -1e9;
    for (const c of denOk.as(s, g.ids, () => openDens(s, g.sp, g.x, g.y, LIFE.span, takenBy(I, g), HABITAT.apart * 0.6, !!HOME.rim[g.sp]))) { const d = Math.hypot(c.x - g.x, c.y - g.y); if (d < 12 || inView(s, c.x, c.y) || skyAt(s, c.x, c.y) > LIFE.clear) continue; const v = livable(s, g.sp, c.x, c.y) - d / 70 - ((c.x - g.x) * w.dx + (c.y - g.y) * w.dy) / d * 0.4; if (v > bv) { bv = v; b = c; } } // contre le vent plutôt : la fumée ne suivra pas
    if (!b) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 4, D = k < 8 ? 45 : 80, x = Math.round(g.x + Math.cos(a) * D), y = Math.round(g.y + Math.sin(a) * D); if (inView(s, x, y) || skyAt(s, x, y) > LIFE.clear || (s.blocked && s.blocked(x, y)) || !denOk.as(s, g.ids, () => denOk(s.seed, g.sp, x, y))) continue; const v = livable(s, g.sp, x, y) - k / 40; if (v > bv && v > -1) { bv = v; b = { x, y }; } } // pas un gîte libre : au grand air, n'importe où
    if (!b) continue; settleAt(s, g, b); setState(s, g.id, 'smoke'); note(s, 'move', g.id, { x: b.x, y: b.y, why: 'smoke' }); n++;
  }
  return n;
}
function scent(s, I, R) { // le nez au vent : la faim remonte l'odeur
  const L = s.w.zn.a.pf; if (!L.some((q) => q[3] === SKY.SMELL)) return 0; let n = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || g.near || !g.n || (r.k !== 'pack' && r.k !== 'bear') || (r.k === 'bear' && s.season === 1) || g.hun < HUNGER[r.k].at * 0.6) continue;
    const q = skyAt.of(s, g.x, g.y, SKY.SMELL); if (!q || skyAt.v < LIFE.scent || inView(s, q[5], q[6])) continue; let v = -1, bd = LIFE.close;
    for (let i = 0; i < s.npcCount; i++) { const f = s.dv.getUint32(i * 64 + 32, true); if (f & FL.ALIVE || !(f & FL.CARCASS)) continue; const m = getNpc(s, i, N), d = Math.hypot(m.gridX - q[5], m.gridY - q[6]); if (d < bd && (m.gridX || m.gridY) && !inView(s, m.gridX, m.gridY)) { bd = d; v = i; } }
    if (v < 0) continue; const k = s.ext[v] && s.ext[v].kind, m = getNpc(s, v, N), x = m.gridX, y = m.gridY, feed = (MEAT[k || CARC[m.beastVar & 3]] || 250) * LIFE.eats / g.n;
    setNpc(s, v, { bitFlags: m.bitFlags & ~(FL.DEAD | FL.CARCASS), gridX: 0, gridY: 0, stateTimer: 0 }); s.ext[v] = blank(); if (k) s.ext[v].kind = k; // il n'en reste rien : la place est libre pour une naissance
    for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - feed) }); g.hun = Math.max(0, g.hun - feed); setState(s, g.id, r.k === 'bear' ? 'forage' : 'hunt'); note(s, 'scav', g.id, { x, y, from: Math.round(Math.hypot(x - g.x, y - g.y)) }); n++;
  }
  return n;
}
function migrate(s, I, R, t) { // l'hiver pousse les hardes d'une zone haute vers une zone plus douce, quelques-unes par jour
  const seed = seedOf(s); let left = LIFE.move; const L = [...I.G.values()].filter((g) => R[g.id] && R[g.id].k === 'herd' && !R[g.id].up && !g.near && g.n && !g.hum && zoneAt(seed, g.x, g.y) >= 3 && !zoneAt.pvp(seed, g.x, g.y));
  L.sort((a, b) => (hash2D(a.id, t.d, seed ^ 0x3176) >>> 0) - (hash2D(b.id, t.d, seed ^ 0x3176) >>> 0)); const packs = densOf(I, R, ['pack', 'apex']);
  for (const g of L.slice(0, LIFE.move * 2)) {
    if (!left) break; const z0 = zoneAt(seed, g.x, g.y), T = takenBy(I, g); let b = null, bv = -1e9;
    for (const D of LIFE.steps) { for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, x = Math.round(g.x + Math.cos(a) * D), y = Math.round(g.y + Math.sin(a) * D), z = zoneAt(seed, x, y); if (!(z >= 1 && z < z0) || zoneAt.pvp(seed, x, y) || Math.abs(x) > 700 || Math.abs(y) > 700) continue; // jamais de l'autre côté du détroit : ses anneaux se comptent aussi de 1 à 5
      const C = openDens(s, g.sp, x, y, 36, T, HABITAT.apart * 0.3, !!HOME.rim[g.sp]).slice(0, 6), W = C.length ? null : townNear(x, y, null); // l'hiver les hardes se serrent dans les fonds : l'écart d'été ne compte plus
      if (!C.length && (!W || W.d > HABITAT.town * 2) && !(s.blocked && s.blocked(x, y)) && livable(s, g.sp, x, y) > 0.3) C.push({ x, y });
      for (const c of C) { if (inView(s, c.x, c.y) || zoneAt(seed, c.x, c.y) >= z0 || zoneAt.pvp(seed, c.x, c.y) || packs.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < HABITAT.pack * 0.6)) continue; const v = livable(s, g.sp, c.x, c.y) - D / 120; if (v > bv) { bv = v; b = c; } }
    } if (b) break; }
    if (!b) continue; const was = [g.x, g.y], r = R[g.id]; if (!settleAt(s, g, b)) continue; r.up = was; setState(s, g.id, 'low'); note(s, 'move', g.id, { x: b.x, y: b.y, why: 'low' }); left--;
    znOf.tell(s, 'migrate', z0, { to: zoneAt(seed, b.x, b.y), g: g.id, kind: 'herd', sp: g.sp, n: g.n, x: b.x, y: b.y, p: -1, why: 'low' }); // même forme que zone_move.js : z le pays quitté, to celui où elle va
  }
  return LIFE.move - left;
}

export function stepAirLife(s, G, Z, beat, t) {
  if (!s.w.cz) return 0; const R = registry(s).g;
  if (beat === BEAT.HOUR) { const I = groupsOf(s); return flee(s, I, R) + (t.h % 3 === 0 ? scent(s, I, R) : 0); }
  if (beat !== BEAT.DAY) return 0; for (const id in R) { const r = R[id]; if (r.st === 'smoke' && s.day - r.d >= LIFE.rest && BASE[r.k]) setState(s, +id, BASE[r.k]); }
  return s.season === 1 ? migrate(s, groupsOf(s), R, t) : 0;
}

// Les proies d'un grand volant : sous le vent d'abord et plus loin, jamais plus de la moitié de la portée face à lui. Le wyrm du pays (food_chain.js) ;
// celui de l'île PvP choisit sa nuit de chasse du même œil (pvp_apex.js : .cost).
// along : -1 face au vent … 1 vent dans le dos, pour aller de (x, y) en (px, py) ; cost : la distance qu'il lui en coûte.
stepAirLife.along = (s, x, y, px, py) => { const w = windOf(s); return w.f ? ((px - x) * w.dx + (py - y) * w.dy) / (Math.hypot(w.dx, w.dy) || 1) / Math.max(1, Math.hypot(px - x, py - y)) : 0; };
stepAirLife.cost = (s, x, y, px, py) => Math.hypot(px - x, py - y) * (1.6 - stepAirLife.along(s, x, y, px, py));
stepAirLife.wind = (s, g, I, reach) => {
  if (!windOf(s).f) return gameNear(I, g.x, g.y, reach, -1).list; const up = (q) => stepAirLife.along(s, g.x, g.y, q.x, q.y), cost = (q) => stepAirLife.cost(s, g.x, g.y, q.x, q.y);
  return gameNear(I, g.x, g.y, reach * LIFE.down, -1).list.filter((q) => { const a = up(q); return q.dd <= reach * (a > 0.3 ? LIFE.down : a > -0.3 ? 1 : 0.5); }).sort((a, b) => cost(a) - cost(b));
};
stepFoodChain.wind = stepAirLife.wind;
