// www/src/light.js — La nuit noire et ce qui l'éclaire (pur, 0 DOM/Three/aléa). Le jour, on voit tout ; à la tombée, la lumière
// décroît jusqu'à la nuit, éclairée seulement par la lune (un cycle de 28 jours) que nuages, pluie et orage voilent, que la neige
// renvoie. Dans le noir, seules comptent les lumières : torches des portes, braseros des places, lanternes des rues, feux de camp,
// lanternes des guetteurs et braseros des postes (ward_watch.js publie s.lamps), torches que l'on porte. Chacun est vu selon la
// lumière où il se tient : en pleine nuit sans lune, on ne voit un homme qu'à 2-3 cases ; une torche à la main, on le voit de loin.
// Même règle pour tous (guet, sentinelles, témoins). Sauvé : ext.lit (tick où la torche s'éteint), ext.tl (reste d'une torche
// soufflée ; ext.lt, ce sont les lettres apprises, letters.js), ext.lk (c'est la lanterne qui brûle), ext.lo (huile qui reste dans la lanterne soufflée). Transitoire : s.lt (sources
// proches du héros, refaites chaque seconde ; away : décors lumineux déplacés ou pris, qui n'éclairent plus leur place).
// À la fusion : perceive.sensesOf (fil avant-combat) prend l'œil de nuit = seeRange(œil de jour, visOf(cible)) au lieu d'isNight ;
// threat.detectionRadius de même (aujourd'hui -1 la nuit).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, N = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, B = 8;
// dark : nuit sans lune ; moon : ce qu'ajoute la pleine lune ; burn : durée d'une torche (pas de simulation, 3 h de jeu) ; rain : usure
// de plus sous la pluie (par seconde) ; room : pièce éclairée par l'âtre avant 23 h ; see : part de la vue gardée dans le noir complet.
export const LIGHT = Object.freeze({ moonDays: 28, dark: 0.04, moon: 0.3, burn: 1800, oil: 7200, rain: 15, room: 0.5, ember: 0.15, see: 0.22, torch: [4, 1], glow: [6, 1], lamp: [3, 0.8], post: [4.5, 1] });
const SKY = [1, 0.55, 0.35, 0.12, 0.8]; // clair, brume, pluie, orage, neige : ce que les nuages laissent passer de la lune
const STATIC = { torch_wall: [3, 0.8], brazier_ruin: [4.5, 1], prop_brazier: [4, 0.9], prop_lantern: [3, 0.7], campfire_01: [5, 1] };
export const MOON_FR = Object.freeze(['nouvelle lune', 'premier croissant', 'premier quartier', 'lune gibbeuse', 'pleine lune', 'lune gibbeuse', 'dernier quartier', 'dernier croissant']);

// Lune : phase 0..1 (0 nouvelle, 0.5 pleine) et part éclairée 0..1.
export const moonPhase = (s) => (((s.day | 0) + 6) % LIGHT.moonDays) / LIGHT.moonDays;
export function moonOf(s) { return (1 - Math.cos(moonPhase(s) * Math.PI * 2)) / 2; }
export const moonName = (s) => MOON_FR[Math.round(moonPhase(s) * 8) % 8];

// Jour 0..1 selon l'heure : 1 de 7 h à 19 h, crépuscule jusqu'à 21 h 30, aube de 5 h à 7 h.
export function daylight(s) {
  const h = (s.minute | 0) / 60;
  return h >= 7 && h < 19 ? 1 : h >= 19 && h < 21.5 ? 1 - (h - 19) / 2.5 : h >= 5 && h < 7 ? (h - 5) / 2 : 0;
}
// Clarté du ciel la nuit (lune derrière les nuages), 0..1 de la pleine lune claire : lu aussi par le rendu (gfx_lighting.js).
export function moonLight(s) { return moonOf(s) * SKY[(s.weather | 0) % 5] + (s.weather === 4 ? 0.1 : 0); }
// Lumière ambiante 0..1 (sans lampe).
export function ambient(s) {
  const d = daylight(s), w = s.weather | 0, night = LIGHT.dark + LIGHT.moon * moonLight(s);
  return Math.max(night, d * (w === 3 ? 0.6 : w === 2 ? 0.8 : 1));
}
export const isDark = (s) => ambient(s) < 0.5;

// Lumières fixes des bourgs et des lieux (décor), rangées par cases de 8 : [x, y, portée, force].
let FIX = null; const FID = new Map(); // FID : id d'objet déplaçable (movables.js : lieu × 1024 + rang) -> sa lumière
function fixed() {
  if (FIX) return FIX;
  FIX = new Map();
  for (const t of [...SETTLEMENTS, ...SITES, ...OUTER.places]) (t.props || []).forEach((p, i) => {
    const L = STATIC[p.k]; if (!L) return;
    const k = (Math.floor(p.x / B) + 512) * 4096 + Math.floor(p.y / B) + 512, id = t.id * 1024 + i;
    (FIX.get(k) || FIX.set(k, []).get(k)).push([p.x, p.y, L[0], L[1], id]); FID.set(id, L);
  });
  return FIX;
}
const glow = (L, x, y, v) => { const d2 = (L[0] - x) ** 2 + (L[1] - y) ** 2, r2 = L[2] * L[2]; return d2 >= r2 ? v : Math.max(v, L[3] * (1 - d2 / (r2 + 1))); };

// Torche allumée de i ? (vraie aussi pour un PNJ qui en porte une)
export function litOf(s, i) { const e = s.ext[i]; return !!(e && e.lit > s.tick); }

// Une fois par seconde (sim_core) : torches qui s'usent et s'éteignent, sources de lumière autour du héros.
export function stepLight(s) {
  if (s.tick % 10 || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, N), px = p.gridX, py = p.gridY, L = [], rain = s.weather === 2 || s.weather === 3;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.lit || e.glw)) continue;
    const n = getNpc(s, i, N); if (e.glw) { if (e.glw <= s.tick || !(n.bitFlags & FL.ALIVE)) { delete e.glw; s.events.push({ t: 'glow_out', idx: i, x: n.gridX, y: n.gridY, tick: s.tick }); } else if (Math.max(Math.abs(n.gridX - px), Math.abs(n.gridY - py)) <= NEAR) L.push([n.gridX, n.gridY, LIGHT.glow[0], LIGHT.glow[1], -1]); if (!e.lit) continue; } // la Lueur d'un mage (spell_out.js)
    if (rain && !e.lk && n.gridX > -1024) e.lit -= LIGHT.rain; // la lanterne a sa vitre
    const inv = e.inv || {}, gone = (inv[e.lk ? 'lantern' : 'torch'] | 0) < 1; // la torche allumée est l'une de celles du sac : lâchée, lancée, vendue, elle n'éclaire plus
    if (e.lit <= s.tick || gone || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.DEAD) {
      if (!gone && e.lit <= s.tick) { if (e.lk) e.lo = 0; else inv.torch--; } // brûlée jusqu'au bout ; la lanterne à sec
      if (e.lk && !gone && e.lit > s.tick) e.lo = e.lit - s.tick; delete e.lit; if (e.lk) delete e.lk; else delete e.tl; s.events.push({ t: 'light', k: 'out', idx: i, x: n.gridX, y: n.gridY, burnt: !gone, tick: s.tick }); continue;
    }
    if (Math.max(Math.abs(n.gridX - px), Math.abs(n.gridY - py)) <= NEAR) L.push([n.gridX, n.gridY, LIGHT.torch[0], LIGHT.torch[1], i]);
  }
  for (const st of s.structures) if (st.kind === 'campfire' && !st.broken && !st.taken && !st.out && Math.max(Math.abs(st.x - px), Math.abs(st.y - py)) <= NEAR) L.push([st.x, st.y, 5, 1, -1]);
  if (s.lamps) for (const l of s.lamps) L.push(l);
  if (px < -1024 && stepLight.mine) stepLight.mine(s, px, py, ambient(s), L); // lampes des galeries (mine_props.js)
  const away = new Set(); fixed(); if (s.w && s.w.mv) for (const r of s.w.mv) { const q = FID.get(r[0]); if (!q) continue; away.add(r[0]); if (!(r[4] & 16) && Math.max(Math.abs(r[1] - px), Math.abs(r[2] - py)) <= NEAR) L.push([r[1], r[2], q[0], q[1], -1]); } // poussé, porté : il éclaire où il est ; dans un sac (16 : movables MOVE.GONE), nulle part
  s.lt = { t: s.tick, L, away };
  return L.length;
}

// Lumière 0..1 en (x, y) : le ciel, puis ce qui brûle autour. Dans une maison : l'âtre jusqu'à 23 h, des braises ensuite.
export function lightAt(s, x, y) {
  if (x < -1024) return s.lt ? s.lt.L.reduce((v, L) => glow(L, x, y, v), LIGHT.dark) : LIGHT.dark; // au fond de la mine : les lanternes, et le jour à la bouche (stepLight.mine)
  const r = roomAt(x, y), lv = r && r.levels ? roomAt.lv(r, x) : 0; if (lv < 0) return s.lt ? s.lt.L.reduce((v, L) => (roomAt.on(r, L[0], L[1]) ? glow(L, x, y, v) : v), LIGHT.ember) : LIGHT.ember; // à la cave, ni ciel ni rue
  let v = ambient(s); if (v >= 0.99) return 1;
  if (r && r.in) v = Math.max(v, s.minute >= 23 * 60 || s.minute < 5 * 60 ? LIGHT.ember : LIGHT.room);
  if (daylight(s) < 0.6) { const M = fixed(), bx = Math.floor(x / B) + 512, by = Math.floor(y / B) + 512;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const A = M.get((bx + i) * 4096 + by + j); if (A) for (const L of A) if (!(s.lt && s.lt.away && s.lt.away.has(L[4]))) v = glow(L, x, y, v); } }
  if (s.lt) for (const L of s.lt.L) v = glow(L, x, y, v);
  return Math.min(1, v);
}
// À quel point l'être i se voit (0..1) : la lumière où il se tient, toute s'il porte une torche allumée.
export function visOf(s, i) {
  if (litOf(s, i)) return 1;
  const n = getNpc(s, i, N); return lightAt(s, n.gridX, n.gridY) * (visOf.veil ? visOf.veil(s, n.gridX, n.gridY) : 1); // la fumée cache (air_lanes.js)
}
// Portée de vue utile (cases) d'un œil qui voit à R en plein jour, sur une cible éclairée à vis.
export function seeRange(R, vis) { return Math.max(1, Math.round(R * (LIGHT.see + (1 - LIGHT.see) * vis))); }

// Allumer / souffler sa torche (l'une de celles du sac, qui ne s'use qu'en brûlant). Une torche soufflée garde ce qui lui reste.
export function lightTorch(s, i) {
  const e = s.ext[i] || (s.ext[i] = {}), n = getNpc(s, i, N), inv = e.inv || {};
  if (e.lk && e.lit > s.tick) return { ok: false, text: 'Ta lanterne éclaire déjà.' };
  if (e.lit > s.tick) { e.tl = e.lit - s.tick; delete e.lit; s.events.push({ t: 'light', k: 'off', idx: i, x: n.gridX, y: n.gridY, tick: s.tick }); return { ok: true, key: 'torch', text: 'Tu souffles ta torche. La nuit se referme.' }; }
  if ((inv.torch | 0) < 1) { delete e.tl; return { ok: false, text: 'Plus de torche.' }; }
  if (s.weather === 3 && n.gridX > -1024) return { ok: false, text: 'Le vent et l\'averse éteignent la flamme aussitôt.' };
  const stub = (e.tl | 0) > 60; e.lit = s.tick + (stub ? e.tl : LIGHT.burn); delete e.tl;
  s.events.push({ t: 'light', k: 'on', idx: i, x: n.gridX, y: n.gridY, tick: s.tick });
  return { ok: true, key: 'torch', text: stub ? 'Tu rallumes ta torche entamée.' : 'La torche s\'embrase : tu y vois, mais on te voit de loin.' };
}
lightTorch.left = (s, i) => { const e = s.ext[i]; return e && e.lit > s.tick ? e.lit - s.tick : 0; };
// Allumer / souffler la lanterne du sac : la vitre la garde du vent et de la pluie ; pleine, elle brûle LIGHT.oil pas ; à sec, une fiole
// d'huile la remplit. Une torche qui brûlait est soufflée d'abord.
lightTorch.lantern = (s, i) => {
  const e = s.ext[i] || (s.ext[i] = {}), n = getNpc(s, i, N), inv = e.inv || {}, ev = (k) => s.events.push({ t: 'light', k, idx: i, x: n.gridX, y: n.gridY, tick: s.tick });
  if (e.lk && e.lit > s.tick) { e.lo = e.lit - s.tick; delete e.lit; delete e.lk; ev('off'); return { ok: true, key: 'lantern', text: 'Tu souffles la lanterne.' }; }
  if ((inv.lantern | 0) < 1) return { ok: false, text: 'Pas de lanterne.' };
  if (e.lo !== undefined && e.lo < 60) { if ((inv.oil | 0) < 1) return { ok: false, text: 'La lanterne est à sec : il faut une fiole d\'huile.' }; inv.oil--; e.lo = LIGHT.oil; }
  if (e.lit > s.tick) lightTorch(s, i);
  e.lit = s.tick + (e.lo ?? LIGHT.oil); e.lk = 1; delete e.lo; ev('on');
  return { ok: true, key: 'lantern', text: 'La lanterne s\'allume : une lueur douce, que ni vent ni pluie n\'éteignent.' };
};
