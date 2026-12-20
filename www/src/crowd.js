// www/src/crowd.js — Foule qui se fait de la place (pur, sans Three ni aléa). Quand un être (héros, PNJ, recrue, bête)
// bute sur un autre être, l'occupant s'écarte d'un pas de côté ; s'il est coincé, les deux échangent leur place.
// Personne ne reste bloqué dans une ruelle ou une porte. Garde-fous : on ne bouscule ni un dormeur, ni un combattant,
// ni un hostile (pour le héros) ; celui qui vient de céder le passage ne repousse pas aussitôt (pas de ping-pong).
import { MATH_CAPS } from './data_world.js';
import { solidAt, occupantAt, blockedAt } from './collide.js';
import { roomBlock } from './doors.js';

const FL = MATH_CAPS.FLAGS, ROAD = 2, ST = 64, COOL = 30; // 30 pas de simu (3 s) sans renvoyer l'ascenseur
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const posOf = (s, j) => [s.dv.getInt16(j * ST + 4, true), s.dv.getInt16(j * ST + 6, true)];
const flagsOf = (s, j) => s.dv.getUint32(j * ST + 32, true);
const put = (s, j, x, y) => { s.dv.setInt16(j * ST + 4, x, true); s.dv.setInt16(j * ST + 6, y, true); };

// o peut-il céder le passage à by ? (vivant, éveillé, hors combat, pas le héros ; pas d'hostile poussé par le héros)
export function canYield(s, o, by) {
  if (o < 0 || o === by || o === s.playerIdx) return false;
  const f = flagsOf(s, o); if (!(f & FL.ALIVE) || f & (FL.DEAD | FL.COMBAT | FL.ASLEEP | FL.PRISON)) return false;
  if (by === s.playerIdx && f & FL.HOSTILE) return false; // on ne bouscule pas un bandit
  const e = s.ext && s.ext[o]; if (e && (e.cart > 0 || e.rider >= 0 || e.ride)) return false; // cheval attelé ou monté, roulier sur son banc, cavalier : ils ne quittent pas leur attelage
  const cw = s.cw && s.cw[by]; // by vient de céder à o : o ne le repousse pas tout de suite
  return !(cw && cw.to === o && s.tick - cw.t < COOL);
}

// Pas de côté de o (bousculé par by venant de (bx, by0)) : perpendiculaire, puis en avant en biais, puis en arrière en biais (jamais refoulé tout droit : on échange).
export function sideStep(s, o, by) {
  const [x, y] = posOf(s, o), [bx, b0] = posOf(s, by), dx = Math.sign(x - bx), dy = Math.sign(y - b0);
  const tries = [[-dy, dx], [dy, -dx], [dx - dy, dy + dx], [dx + dy, dy - dx], [-dx - dy, dx - dy], [dy - dx, -dx - dy]];
  const road = (cx, cy) => { const f = s.cellAt ? s.cellAt(cx, cy) & 15 : 0; return f === ROAD || f === 9; }, onRoad = road(x, y); // 9 : dalles de ville
  let alt = null; // sur une route, on se range sur la chaussée (3 cases en ville) plutôt que dans le fossé
  for (const [ax, ay] of tries) {
    const sx = Math.sign(ax), sy = Math.sign(ay); if (!sx && !sy) continue;
    const nx = x + sx, ny = y + sy; if (nx === bx && ny === b0) continue;
    if (blockedAt(s, nx, ny, o) || occupantAt(s, nx, ny, o) >= 0) continue; // décor, êtres (recrues comprises), coins
    if (onRoad && !road(nx, ny)) { alt = alt || [nx, ny]; continue; }
    put(s, o, nx, ny); return [nx, ny];
  }
  if (alt) put(s, o, alt[0], alt[1]);
  return alt;
}

// Échange de place entre a et b voisins (refusé si la diagonale coupe un coin de mur).
export function swapPlaces(s, a, b) {
  const [ax, ay] = posOf(s, a), [bx, by] = posOf(s, b);
  if (cheb(ax, ay, bx, by) !== 1) return false;
  if (ax !== bx && ay !== by && (solidAt(s, ax, by) || solidAt(s, bx, ay))) return false;
  if (roomBlock(s, ax, ay, bx, by, a, 0) === 1 || roomBlock(s, bx, by, ax, ay, b, 0) === 1) return false;
  put(s, a, bx, by); put(s, b, ax, ay); return true;
}

// by veut entrer sur (x, y) occupé : l'occupant s'écarte ('aside') ou échange avec by ('swap', by est alors sur (x, y)).
export function makeWay(s, by, x, y) {
  const o = occupantAt(s, x, y, by); if (!canYield(s, o, by)) return null;
  let how = sideStep(s, o, by) ? 'aside' : null;
  if (!how && swapPlaces(s, by, o)) how = 'swap';
  if (!how) return null;
  (s.cw || (s.cw = {}))[o] = { to: by, t: s.tick | 0 };
  if (s.events) s.events.push({ t: 'nudge', idx: o, by, how, tick: s.tick });
  return how;
}

// Détour autour d'un être sur le chemin : case libre voisine de i, collée au point suivant (wx, wy), hors (bx, by) bloqué.
export function detour(s, i, bx, by, wx, wy, extraBusy) {
  const [x, y] = posOf(s, i);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const nx = x + dx, ny = y + dy; if ((!dx && !dy) || (nx === bx && ny === by) || cheb(nx, ny, wx, wy) > 1) continue;
    if (dx && dy && (solidAt(s, x + dx, y) || solidAt(s, x, y + dy))) continue;
    if (blockedAt(s, nx, ny, i) || occupantAt(s, nx, ny, i) >= 0 || (extraBusy && extraBusy(nx, ny))) continue;
    return [nx, ny];
  }
  return null;
}

// Un pas « poli » de i vers (x, y) occupé, (wx, wy) = point d'après (ou null). Après une attente (tries ≥ 1) : contourne
// par une case libre qui rejoint (wx, wy) ('detour'), sinon demande le passage ('aside' : i est sur (x, y) ; 'swap').
// Renvoie false s'il faut encore patienter.
export function politeStep(s, i, x, y, wx, wy, tries, extraBusy) {
  if (!(tries >= 1)) return false;
  if (wx !== null && wx !== undefined) { const d = detour(s, i, x, y, wx, wy, extraBusy); if (d) { put(s, i, d[0], d[1]); return 'detour'; } }
  const how = makeWay(s, i, x, y); if (!how) return false;
  if (how === 'aside') put(s, i, x, y);
  return how;
}
