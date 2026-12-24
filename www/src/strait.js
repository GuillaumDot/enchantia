// www/src/strait.js — Le détroit, lu une fois par graine (pur : land.js, isles.js, fleuve.js) : où passe le GRAND PONT, seul passage
// entre l'île PvE et l'île PvP, où se dresse le fort qui le tient, par où l'on débouche en face, où est la citadelle.
//   Le pont est droit et suit l'axe nord-sud de la grille (l'île PvP est à ±20° de cet axe, isles.js) : cinq cases de front, aucune
//   marche en escalier. Sa colonne x est la mieux notée à ±REACH cases de l'axe des deux îles : traversée courte, fort au sec sur un
//   sol bas et plat, terre ferme en face pour trois chemins.
//   straitOf(seed) -> { sy (sens : 1 vers le sud, -1 vers le nord), x, y0 (dernière rangée de terre PvE), y1 (première de l'île PvP),
//     a (rangée du fort d'où part la chaussée ; elle finit à y1), len (cases d'eau), fort { x, y, d (cases de la muraille à l'eau) },
//     z4 { x, y } (ancre du bourg de Z4, sur le chemin du fort), plaza { x, y, r } (parvis), mouths [{ x, y, a }] (les trois débouchés,
//     cap a), cit { x, y, r, a } (citadelle ; a : cap du parvis) }
//   straitOf.at(seed, x, y, m) de la porte du fort au parvis, à m cases au plus de l'axe : part du chemin 0 à 1 ; -1 ailleurs
//   mistAt(seed, x, y)         brume qui ne se lève jamais aux débouchés, 0 à 1 (rendu : brouillard ; perception : portée de vue)
import { elev, zoneRaw } from './land.js';
import { pvpOf } from './isles.js';
import { fleuveAt } from './fleuve.js';

export const STRAIT = Object.freeze({ HALF: 2, SIDE: 3, REACH: 64, STEP: 4, FORT: 14, GAP: 5, FAR: 13, PLAZA: 6, MOUTH: 19, FAN: 52, CIT: 13, Z4: 318, MIST: 9, FOG: 20 }); // demi-largeur du tablier, colonne des murs et parapets : demi-côté du fort, cases du mur à l'eau (de, à) ; parvis, débouchés (distance, écart en degrés) ; citadelle ; bourg de Z4 (cases de l'origine) ; brume pleine, puis son bord
const F = {}, wet = (seed, x, y) => { const g = elev.at(seed, x, y); return g.e < 0.2 || g.rv ? 1 : 0; };
const row = (seed, x, y) => { for (let i = -STRAIT.HALF; i <= STRAIT.HALF; i++) if (wet(seed, x + i, y)) return false; return true; }; // toute la largeur du tablier à sec
function bank(seed, x, y, d, n) { // première rangée de terre franche (n rangées au sec) en allant de y dans le sens d
  let k = 0; while (k < 260 && wet(seed, x, y)) { k += 3; y += 3 * d; } // au large, à grands pas : n rangées au sec n'échappent pas à une sonde sur trois
  if (k) { k -= 2; y -= 2 * d; }
  for (; k < 260; k++, y += d) { if (!row(seed, x, y)) continue; let j = 1; while (j < n && row(seed, x, y + j * d)) j++; if (j === n) return y; y += (j - 1) * d; k += j - 1; }
  return null;
}
function soil(seed, x, y, r, g, kw, ks, max) { // sol d'un disque : part d'eau, dénivelé et hauteur moyenne des grandes formes ; null dès que eau × kw + dénivelé × ks atteint max (la place est déjà perdue)
  let n = 0, w = 0, lo = 1, hi = 0, m = 0, T = 0; for (let j = -r; j <= r; j += g) for (let i = -r; i <= r; i += g) if (i * i + j * j <= r * r) T++;
  for (let j = -r; j <= r; j += g) {
    for (let i = -r; i <= r; i += g) { if (i * i + j * j > r * r) continue; const o = elev.at(seed, x + i, y + j, true); n++; if (o.e < 0.2 || o.rv) w++; m += o.lo; if (o.lo < lo) lo = o.lo; if (o.lo > hi) hi = o.lo; }
    if (w / T * kw + (hi - lo) * ks > max) return null;
  }
  return { w: w / n, span: hi - lo, m: m / n };
}
function mouthsOf(seed, x, y, sy, max) { // trois caps au sec, écartés de 40° au moins : chacun le plus dégagé autour de sa direction de principe ; null si leur gêne atteint max (la colonne ne battrait plus la meilleure)
  const out = []; let pen = 0;
  for (const k of [0, -1, 1]) {
    let best = null, bs = max - pen;
    for (let q = 0; q < 9; q++) {
      const da = ((q + 1) >> 1) * (q & 1 ? 4 : -4), a = sy * Math.PI / 2 + (k * STRAIT.FAN + (k ? k * Math.abs(da) * (q & 1 ? 1 : -0.6) : da * 0.6)) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); let w = q * 0.15;
      if (out.some((o) => Math.abs(Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a))) < 0.72)) continue;
      for (let u = STRAIT.PLAZA; u <= STRAIT.MOUTH + 14 && w < bs; u += 1.5) for (const v of [-1.5, 1.5]) w += wet(seed, Math.round(x + c * u - s * v), Math.round(y + s * u + c * v)) * (u < STRAIT.MOUTH + 3 ? 3 : 1);
      for (let u = STRAIT.MOUTH + 17; u <= 66 && w < bs; u += 3) for (const v of [-0.16, 0, 0.16]) w += wet(seed, Math.round(x + (c - s * v) * u), Math.round(y + (s + c * v) * u)) * 0.5; // et du pays derrière : un cap au ras d'un golfe rabattrait son chemin sur les autres
      if (w < bs) { bs = w; best = { x: Math.round(x + c * STRAIT.MOUTH), y: Math.round(y + s * STRAIT.MOUTH), a }; }
    }
    if (!best) return null; out.push(best); pen += bs;
  }
  out.pen = pen; return [out[1], out[0], out[2]].reduce((l, m) => (l.push(m), l), Object.assign([], { pen }));
}

function find(seed) {
  const p = pvpOf(seed), sy = p.uy > 0 ? 1 : -1, x0 = Math.round(p.ux * 513), ym = Math.round(p.uy * 513); let best = null, bs = 1e9;
  for (let k = 0; k <= STRAIT.REACH * 2 / STRAIT.STEP; k++) {
    const x = x0 + ((k + 1) >> 1) * (k & 1 ? STRAIT.STEP : -STRAIT.STEP), far = Math.abs(x - x0); if (far * 0.1 >= bs) continue;
    const y0 = bank(seed, x, ym, -sy, 6), y1 = bank(seed, x, ym, sy, 8); if (y0 === null || y1 === null) continue;
    const len = Math.abs(y1 - y0) - 1, base = len * 0.45 + far * 0.1; if (base >= bs) continue;
    const plaza = { x, y: y1 + sy * STRAIT.PLAZA, r: STRAIT.PLAZA }, land = soil(seed, plaza.x, plaza.y, STRAIT.PLAZA + 2, 2, 60, 40, bs - base); if (!land) continue;
    const c1 = base + land.w * 60 + land.span * 40 + Math.max(0, 4.65 - zoneRaw(seed, x, plaza.y + sy * STRAIT.MOUTH)) * 60; if (c1 >= bs) continue; // débouchés encore en Z1 (anneaux inversés : isles.ringOf)
    const far1 = soil(seed, x, plaza.y + sy * 48, 40, 6, 70, 0, bs - c1), back = far1 ? far1.w * 70 : 0; if (!far1 || c1 + back >= bs) continue; // un vrai pays derrière le parvis, pas une langue de terre entre deux golfes
    let fort = null, fs = 1e9;
    for (let d = STRAIT.GAP; d <= STRAIT.FAR; d += 2) {
      const fx = x - 4, fy = y0 - sy * (d + STRAIT.FORT), f = fleuveAt(seed, fx, fy, F); if (f.d - f.w < 22) continue;
      const far0 = Math.max(0, 4.45 - zoneRaw(seed, fx, fy)) * 90 + d * 0.1; if (far0 >= fs || c1 + back + far0 >= bs) continue; // trop près du centre : inutile de lire son sol
      const g = soil(seed, fx, fy, 17, 3, 60, 50, Math.min(fs, bs - c1 - back) - far0); if (!g) continue;
      const sc = g.w * 60 + g.span * 50 + Math.max(0, g.m - 0.4) * 30 + far0; if (sc < fs) { fs = sc; fort = { x: fx, y: fy, d }; }
    }
    if (!fort || c1 + back + fs >= bs) continue;
    const mouths = mouthsOf(seed, plaza.x, plaza.y, sy, (bs - c1 - back - fs) / 2); if (!mouths) continue;
    const sc = c1 + back + fs + mouths.pen * 2 + mouths.reduce((q, m) => q + Math.max(0, 4.65 - zoneRaw(seed, m.x, m.y)) * 60, 0); if (sc < bs) { bs = sc; best = { sy, x, y0, y1, a: fort.y + sy * (STRAIT.FORT + 2), len, fort, plaza, mouths, sc }; }
  }
  const d = Math.hypot(best.fort.x, best.fort.y), k = STRAIT.Z4 / d;
  best.z4 = { x: Math.round(best.fort.x * k), y: Math.round(best.fort.y * k) };
  best.cit = { x: p.cx, y: p.cy, r: STRAIT.CIT, a: Math.atan2(best.plaza.y - p.cy, best.plaza.x - p.cx) };
  return Object.freeze(best);
}
const M = new Map(); let LS = -1, LV = null; // gardé par graine ; la dernière lue en chemin court
export function straitOf(seed) {
  seed >>>= 0; if (seed === LS) return LV;
  let v = M.get(seed); if (!v) { v = find(seed); if (M.size > 63) M.clear(); M.set(seed, v); }
  LS = seed; LV = v; return v;
}
straitOf.at = (seed, x, y, m = STRAIT.HALF) => { const s = straitOf(seed), u = (y - s.a) / (s.y1 - s.a); return Math.abs(x - s.x) <= m && u > 0 && u < 1 ? u : -1; };

export function mistAt(seed, x, y) {
  const p = pvpOf(seed); if ((x - p.cx) ** 2 + (y - p.cy) ** 2 > p.r2) return 0; // loin de l'île PvP : rien à lire
  const s = straitOf(seed); let m = 0;
  for (const o of s.mouths) { const d = Math.hypot(x - o.x, y - o.y); if (d < STRAIT.FOG) m = Math.max(m, d <= STRAIT.MIST ? 1 : (STRAIT.FOG - d) / (STRAIT.FOG - STRAIT.MIST)); }
  return m * m * (3 - 2 * m);
}
