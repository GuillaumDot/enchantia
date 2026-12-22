// www/src/fire.js — Le feu réel (pur, 0 DOM/Three ; aléa = graine). Avant : grid.stepElements et damageModule.stepFires n'étaient
// appelés par personne, les crises « fire » et « arson » n'étaient qu'un mot dans le journal. Ici l'herbe sèche brûle et le vent pousse
// le front, la pluie et la neige l'arrêtent, les ouvrages de bois prennent feu de proche en proche, et une maison de bourg qui
// s'embrase (crise, foudre, feu voisin) brûle pour de bon : si le bourg est soudé, ses habitants forment la chaîne de seaux entre le
// puits et la maison ; sinon elle finit en ruine (entropy.js) et le feu peut sauter à la voisine sous le vent.
// État transitoire : s.wt.blaze (maisons en feu). Rien à sauvegarder : un incendie dure moins d'une heure de jeu.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell, setCell, stepElements } from './grid.js';
import { damageModule, placeModule } from './building.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf, transientOf, windOf, groundHolds } from './climate.js';
import { lotKey, addWear, wearOf, ENTROPY } from './entropy.js';

const FL = MATH_CAPS.FLAGS, N = {}, ST = 64, FIRE_EL = 2;
export const FIRE = Object.freeze({ cap: 140, start: 14, grow: 3, burnt: 100, chain: 3, bucket: 10, hand: 1.1, see: 40, jump: 7, scorch: 35, rally: 200 });
const wet = (s) => s.weather === 2 || s.weather === 3;
const blazes = (s) => transientOf(s).blaze || (transientOf(s).blaze = new Map());
const TOWN = new Map(SETTLEMENTS.filter((t) => t.r > 0).map((t) => [t.id, t]));
const houses = (T) => (T.lots || []).filter((l) => !l.part && (l.kind === 'house' || l.kind === 'shack')); // l.part : aile d'une grande salle, elle brûle avec elle
// Herbe brûlée par le feu du monde : clé de case -> case d'origine. Transitoire : jamais sauvegardée (save.js), elle repousse après la pluie (stepFire.day).
// Sans cela un seul feu d'herbe en pleine sécheresse inscrivait 20 000 cases dans la sauvegarde (250 Ko au jour 67 de la simulation longue).
const scorch = (s) => transientOf(s).scorch || (transientOf(s).scorch = new Map()), ekey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Met le feu à une case de sol (herbe ou champ, ni détrempée ni sous la neige) et à l'ouvrage de bois qui s'y trouve. Retourne true si ça prend.
export function igniteCell(s, x, y, force = false) {
  const v = getCell(s.grid, x, y), surf = v & 15; let ok = false;
  for (const st of s.structures) if (st.x === x && st.y === y && !st.broken && (placeModule.kinds[st.kind] || {}).burn) { st.fire = Math.max(st.fire | 0, 6); ok = true; }
  if ((v >> 4) & 7 || (surf !== 0 && surf !== 5) || (!force && (wet(s) || ((v >> 7) & 7) >= 4 || groundHolds(s, x, y, v) === 2))) return ok;
  const k = ekey(x, y); if (!s.grid.edits.has(k)) scorch(s).set(k, v);
  setCell(s.grid, x, y, ((v & ~0xff000070) | (FIRE_EL << 4) | (6 << 24)) >>> 0);
  return true;
}
export const burningAt = (s, x, y) => ((getCell(s.grid, x, y) >> 4) & 7) === FIRE_EL;

// Une maison du bourg prend feu. Retourne l'incendie { key, x, y, town, heat, door, chain } (ou celui déjà en cours).
export function igniteLot(s, T, lot, cause = 'fire') {
  const key = lotKey(lot), B = blazes(s); if (B.has(key)) return B.get(key);
  if (wearOf(s, key) >= ENTROPY.burnt) return null; // déjà en cendres
  const b = { key, x: Math.round(lot.x), y: Math.round(lot.y), door: lot.door || [Math.round(lot.x), Math.round(lot.y) + 1], town: T.id, heat: FIRE.start, peak: FIRE.start, chain: 0, cause, t: s.tick };
  B.set(key, b); s.events.push({ t: 'blaze', x: b.x, y: b.y, town: T.id, cause, tick: s.tick });
  return b;
}
// Incendie de maison le plus proche de (x, y) dans le rayon r, sinon null.
export function blazeNear(s, x, y, r = 3) {
  let best = null, bd = r + 1;
  for (const b of blazes(s).values()) { const d = Math.max(Math.abs(b.x - x), Math.abs(b.y - y)); if (d < bd) { bd = d; best = b; } }
  return best;
}
export const eachBlaze = (s, cb) => { if (s.wt && s.wt.blaze) for (const b of s.wt.blaze.values()) cb(b); };

// Une crise du journal devient un fait : « fire » et « arson » embrasent la maison la plus proche du lieu nommé. Retourne l'incendie ou null.
export function crisisFire(s, ev, loc) {
  let T = null, bd = 1e9; for (const t of TOWN.values()) { const d = Math.hypot(t.x - loc.x, t.y - loc.y); if (d < bd) { bd = d; T = t; } }
  if (!T || wet(s)) return null;
  let lot = null; bd = 1e9; for (const l of houses(T)) { const d = Math.hypot(l.x - loc.x, l.y - loc.y); if (d > 1.5 && d < bd && wearOf(s, lotKey(l)) < ENTROPY.burnt) { bd = d; lot = l; } }
  return lot ? igniteLot(s, T, lot, ev.crisis) : null;
}

// Point d'eau du bourg (puits, mare, port) : là où part la chaîne. null si le bourg n'en a pas (on court alors à la rivière : moitié moins efficace).
function waterOf(T) {
  const w = (T.props || []).find((p) => p.k === 'prop_well'), sp = T.spots || {}, o = w || sp.pond || sp.harbor;
  return o ? [Math.round(o.x), Math.round(o.y)] : null;
}

function chain(s, b, T, near) { // les habitants valides accourent : soudés (moral, pas de disette), ils font la chaîne et le feu recule
  const R = s.react || (s.react = []), W = waterOf(T), src = W || [T.x, T.y], t = worldOf(s).eco && worldOf(s).eco.t[T.id];
  let hands = 0, mor = 0, k = 0;
  for (let i = 0, o = 0; i < s.npcCount; i++, o += ST) {
    const e = s.ext[i]; if (!e || e.town !== T.id || e.site !== undefined) continue;
    const f = s.dv.getUint32(o + 32, true); if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.HOSTILE | FL.PLAYER | FL.COMBAT | FL.FLEE | FL.PRISON) || (s.dv.getUint8(o + 63) & 7) < 3) continue;
    hands++; mor += s.dv.getUint8(o + 24);
    if (!near || k >= 10) continue; // près du héros : ils se placent pour de bon, du point d'eau à la porte, tournés vers le feu
    const a = k / 9, x = Math.round(src[0] + (b.door[0] - src[0]) * a), y = Math.round(src[1] + (b.door[1] - src[1]) * a);
    if (f & FL.ASLEEP) setNpc(s, i, { bitFlags: f & ~FL.ASLEEP }); // le tocsin réveille
    R[i] = { act: 'mourn', x, y, cx: b.x, cy: b.y, t: s.tick + 80, douse: 1 }; k++;
  }
  const united = hands >= FIRE.chain && mor / Math.max(1, hands) >= 95 && !(t && t.want > 4);
  b.chain = united ? hands : 0; b.hands = hands;
  return united ? Math.min(12, hands * FIRE.hand * (W ? 1 : 0.5)) * Math.min(1, (s.tick - b.t) / FIRE.rally) : 0; // le temps de crier au feu et de courir aux seaux
}

// Le héros jette un seau sur la maison en feu (il faut un point d'eau du bourg, ou la pluie). Retourne { ok, heat, reason }.
export function douse(s, idx, b) {
  const T = TOWN.get(b.town), n = getNpc(s, idx, N), W = T && waterOf(T);
  if (!W && !wet(s)) return { ok: false, reason: 'water' };
  if (n.fatigue > 235) return { ok: false, reason: 'tired' };
  b.heat -= FIRE.bucket; b.helped = (b.helped | 0) + 1;
  setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 4) });
  s.events.push({ t: 'douse', idx, x: b.x, y: b.y, tick: s.tick });
  return { ok: true, heat: b.heat };
}

function end(s, b, saved) { // éteint à temps (la maison garde des traces) ou réduite en cendres (ruine ; le feu peut sauter sous le vent)
  blazes(s).delete(b.key); const T = TOWN.get(b.town), w = windOf(s);
  addWear(s, b.key, saved ? Math.max(4, Math.min(FIRE.scorch, b.peak * 0.5)) : ENTROPY.burnt, !saved);
  s.events.push({ t: 'blaze_out', x: b.x, y: b.y, town: b.town, saved, chain: b.chain, helped: b.helped | 0, tick: s.tick });
  for (let i = 0, o = 0; i < s.npcCount; i++, o += ST) { // le bourg s'en souvient : fierté d'avoir tenu, ou abattement
    const e = s.ext[i]; if (!e || e.town !== b.town || !(s.dv.getUint32(o + 32, true) & FL.ALIVE)) continue;
    const home = e.house && e.house[0] * 4096 + e.house[1] === b.key, m = s.dv.getUint8(o + 24);
    s.dv.setUint8(o + 24, Math.max(0, Math.min(255, m + (saved ? 12 : home ? -60 : -15))));
    if (b.helped && saved && e.op !== undefined) e.op = Math.min(100, e.op + 15); // on n'oublie pas qui a porté les seaux
  }
  if (saved || !T || w.f < 0.35 || wet(s)) return;
  for (const l of houses(T)) { // flammèches : la première maison sous le vent, à portée, s'embrase à son tour
    const dx = l.x - b.x, dy = l.y - b.y, d = Math.hypot(dx, dy); if (d < 1 || d > FIRE.jump || dx * w.dx + dy * w.dy < d * 0.5) continue;
    if (hash2D(b.key, s.tick, s.seed ^ 0xf1e) & 1) { igniteLot(s, T, l, 'spread'); break; }
  }
}

// Une minute de jeu : le sol brûle et s'étend, les ouvrages se consument, les maisons en feu montent ou reculent. Retourne le nombre de foyers.
export function stepFire(s) {
  const g = s.grid, act = g.active, rain = wet(s), W = worldOf(s), w = windOf(s), B = blazes(s); let n = 0;
  const chem = s.chem && s.chem.size ? [...s.chem.keys()].filter((k) => act.delete(k)) : null; // les cases de la chimie de combat gardent leur loi (combat_chem.js : bulle de combat, sol rendu ensuite) : ce pas-ci ne les vieillit ni ne les propage
  if (act.size) {
    const k0 = act.size, lim = rain || k0 > FIRE.cap, dry = W.cl.dry > 4 ? 0.6 : 1, snow = W.cl.snow >= 22;
    if (w.f > 0.3 && !lim && !snow) { let j = 0; for (const k of act) { if (j++ > 5) break; const x = ((k >>> 16) << 16) >> 16, y = ((k & 0xffff) << 16) >> 16; if (burningAt(s, x, y) && s.rng() < w.f * 0.5) igniteCell(s, x + w.dx, y + w.dy); } } // le vent pousse le front
    for (const st of s.structures) if (!st.broken && !st.fire && (placeModule.kinds[st.kind] || {}).burn && (burningAt(s, st.x + 1, st.y) || burningAt(s, st.x - 1, st.y) || burningAt(s, st.x, st.y + 1) || burningAt(s, st.x, st.y - 1))) st.fire = 6;
    const SC = scorch(s), near = []; // voisines encore intactes d'une case en feu : si le pas les embrase, on retient leur état d'origine
    if (!lim && !snow) for (const k of act) { const x = ((k >>> 16) << 16) >> 16, y = ((k & 0xffff) << 16) >> 16; if (burningAt(s, x, y)) for (const d of D4) { const q = ekey(x + d[0], y + d[1]); if (!g.edits.has(q) && !SC.has(q)) near.push(q, getCell(g, x + d[0], y + d[1])); } }
    for (const e of stepElements(g, () => (lim || snow ? 1 : s.rng() * dry))) s.events.push({ ...e, tick: s.tick });
    for (let i = 0; i < near.length; i += 2) if (act.has(near[i])) SC.set(near[i], near[i + 1]);
    n += act.size;
  }
  if (chem) for (const k of chem) act.add(k);
  if (s.minute % 10 === 0) { // ouvrages de bois : dix minutes par cran, le feu gagne le voisin
    for (const st of s.structures) if (st.fire > 0 && !st.broken) { n++; for (const o of s.structures) if (o !== st && !o.broken && !o.fire && Math.abs(o.x - st.x) <= 1 && Math.abs(o.y - st.y) <= 1 && (placeModule.kinds[o.kind] || {}).burn && !rain && hash2D(o.uid, s.tick, s.seed) % 3 === 0) o.fire = 6; }
    damageModule.stepFires(s);
  }
  if (!B.size) return n;
  const px = s.playerIdx >= 0 ? s.dv.getInt16(s.playerIdx * ST + 4, true) : -999, py = s.playerIdx >= 0 ? s.dv.getInt16(s.playerIdx * ST + 6, true) : -999;
  for (const b of [...B.values()]) {
    const T = TOWN.get(b.town), near = Math.abs(b.x - px) < FIRE.see && Math.abs(b.y - py) < FIRE.see;
    b.heat += FIRE.grow + (w.f > 0.6 ? 1 : 0) + (W.cl.dry > 4 ? 1 : 0) - (rain ? 5 : 0) - (s.weather === 4 ? 2 : 0) - chain(s, b, T, near);
    b.peak = Math.max(b.peak | 0, b.heat); n++;
    if (b.heat <= 0) end(s, b, true); else if (b.heat >= FIRE.burnt) end(s, b, false);
  }
  return n;
}

// Chaque aube : dès qu'il a plu (plus de sécheresse), l'herbe brûlée repousse par plaques, une case sur deux par jour. Retourne le nombre de cases reverdies.
stepFire.day = (s) => {
  const SC = s.wt && s.wt.scorch, g = s.grid; if (!SC || !SC.size || worldOf(s).cl.dry > 0) return 0; let n = 0;
  for (const [k, v0] of SC) { if (g.active.has(k) || hash2D(k, s.day, s.seed) & 1) continue; setCell(g, ((k >>> 16) << 16) >> 16, ((k & 0xffff) << 16) >> 16, v0); g.edits.delete(k); SC.delete(k); n++; }
  return n;
};

// Une heure de jeu : en fin de sécheresse, la belle saison allume parfois un feu d'herbe au vent du héros (jamais sous la pluie ni la neige).
export function stepFireHour(s) {
  const W = worldOf(s); if (s.season === 1 || wet(s) || W.cl.dry < 5 || s.playerIdx < 0 || s.grid.active.size) return false;
  const h = hash2D(s.day, Math.floor(s.minute / 60), s.seed ^ 0xb1a2e) >>> 0; if (h % 36) return false;
  const w = windOf(s), n = getNpc(s, s.playerIdx, N), x = n.gridX - w.dx * 16 + ((h >>> 8) % 13) - 6, y = n.gridY - w.dy * 16 + ((h >>> 16) % 13) - 6;
  if (!igniteCell(s, x, y)) return false;
  s.events.push({ t: 'wildfire', x, y, tick: s.tick }); return true;
}
