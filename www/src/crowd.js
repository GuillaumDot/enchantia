// www/src/crowd.js — Foule qui se fait de la place (pur, sans Three ni aléa). Quand un être (héros, PNJ, recrue, bête)
// bute sur un autre être, l'occupant s'écarte d'un pas de côté ; s'il est coincé, les deux échangent leur place.
// Personne ne reste bloqué dans une ruelle ou une porte. Garde-fous : on ne bouscule ni un dormeur, ni un combattant,
// ni un hostile (pour le héros) ; celui qui vient de céder le passage ne repousse pas aussitôt (pas de ping-pong).
// Et quand l'occupant ne peut pas bouger (dormeur, cavalier, héros arrêté), on passe à côté de lui si les deux corps, à la taille de leur
// modèle, tiennent de front (makeWay.past : posé sur la case libre d'après ; jamais deux êtres sur une case).
import { MATH_CAPS } from './data_world.js';
import { solidAt, occupantAt, blockedAt } from './collide.js';
import { roomBlock } from './doors.js';
import { roomAt } from './interiors.js';
import { entityBodyR, BODY_COL } from './body_col.js';

const FL = MATH_CAPS.FLAGS, ROAD = 2, ST = 64, COOL = 30; // 30 pas de simu (3 s) sans renvoyer l'ascenseur
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const posOf = (s, j) => [s.dv.getInt16(j * ST + 4, true), s.dv.getInt16(j * ST + 6, true)];
const flagsOf = (s, j) => s.dv.getUint32(j * ST + 32, true);
const put = (s, j, x, y) => { s.dv.setInt16(j * ST + 4, x, true); s.dv.setInt16(j * ST + 6, y, true); };

// o peut-il céder le passage à by ? (vivant, éveillé, hors combat, pas le héros ; pas d'hostile poussé par le héros) ; force : rien d'autre ne passe
export function canYield(s, o, by, force) {
  if (o < 0 || o === by || o === s.playerIdx || (canYield.down && canYield.down(s, o))) return false; // par terre : on le contourne (jostle.js pose le crochet)
  const f = flagsOf(s, o); if (!(f & FL.ALIVE) || f & (FL.DEAD | FL.COMBAT | FL.ASLEEP | FL.PRISON)) return false;
  if (by === s.playerIdx && f & FL.HOSTILE) return false; // on ne bouscule pas un bandit
  const e = s.ext && s.ext[o]; if (e && (e.cart > 0 || e.rider >= 0 || e.ride)) return false; // cheval attelé ou monté, roulier sur son banc, cavalier : ils ne quittent pas leur attelage
  if (!force && by !== s.playerIdx && canYield.atPost(s, o)) { const b = s.ext && s.ext[by]; if (!(b && (b.follow || b.tamed))) return false; } // le héros et les siens, eux, peuvent bousculer
  const cw = s.cw && s.cw[by]; // by vient de céder à o : o ne le repousse pas tout de suite
  return !(cw && cw.to === o && s.tick - cw.t < (cw.w || COOL));
}

// Est-il à sa place (ouvrage, repas, veillée, exercice) ? Un passant ne l'en chasse pas : sinon chacun prend la place de l'autre à son tour.
const POST = /^(work|eat|social|drill)$/;
canYield.atPost = (s, o) => { const r = s.rt && s.rt[o]; if (!r || !POST.test(r.act) || !(s.tick - r.seen <= 20)) return false; const [x, y] = posOf(s, o); return x === r.tx && y === r.ty; };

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
  if (roomBlock(s, ax, ay, bx, by, a, 0) === 1) return false; // un mur ; une porte ouverte que a peut franchir ne l'est pas (l'autre la passe en sens inverse)
  put(s, a, bx, by); put(s, b, ax, ay); return true;
}

// by veut entrer sur (x, y) occupé : l'occupant s'écarte ('aside') ou échange avec by ('swap', by est alors sur (x, y)).
export function makeWay(s, by, x, y, force) {
  const o = occupantAt(s, x, y, by); if (!canYield(s, o, by, force)) return null;
  let how = sideStep(s, o, by) ? 'aside' : null;
  if (!how && swapPlaces(s, by, o)) how = 'swap';
  if (!how) return null;
  (s.cw || (s.cw = {}))[o] = { to: by, t: s.tick | 0, w: force ? 90 : 0 }; // forcé : le temps qu'il passe aussi le suivant, sinon il est repoussé d'où il vient
  if (s.events) s.events.push({ t: 'nudge', idx: o, by, how, run: makeWay.run ? 1 : 0, tick: s.tick }); // run : by courait, il le bouscule (balance.js)
  return how;
}

// Qui gêne vraiment le pas (dx, dy) de by : en biais contre un arbre ou un mur, on glisse ; c'est donc celui qui tient la case de la glissade
// qui doit se ranger, pas celle de l'angle. Rend le pas vers lui, ou (dx, dy).
makeWay.on = (s, by, dx, dy) => {
  if (!dx || !dy) return [dx, dy];
  const [x, y] = posOf(s, by), a = solidAt(s, x + dx, y), b = solidAt(s, x, y + dy); if (!a && !b) return [dx, dy];
  return !a && occupantAt(s, x + dx, y, by) >= 0 ? [dx, 0] : !b && occupantAt(s, x, y + dy, by) >= 0 ? [0, dy] : [dx, dy];
};
// La case libre juste après (x, y) pour i venu de (x0, y0) : (wx, wy) si elle y touche, sinon tout droit, sinon de biais. null : l'occupant
// de (x, y) et i ne tiennent pas de front dans w mètres, ou rien de libre derrière. Le premier pas (mur, porte) est jugé par l'appelant.
makeWay.beyond = (s, i, x0, y0, x, y, w = 2, wx = null, wy = null) => {
  const o = occupantAt(s, x, y, i), C = s.wt && s.wt.cartAt; if ((o >= 0 && !entityBodyR.fits(s, i, o, w)) || (C && C.size && C.get(x * 4096 + y))) return null;
  const dx = Math.sign(x - x0), dy = Math.sign(y - y0), tries = [[x + dx, y + dy], [x + (dx || dy), y + (dy || dx)], [x + (dx || -dy), y + (dy || -dx)]];
  if (wx !== null && cheb(wx, wy, x, y) === 1 && cheb(wx, wy, x0, y0) > 1) tries.unshift([wx, wy]);
  const [ox, oy] = posOf(s, i); let to = null; put(s, i, x, y); // jugé depuis la case du milieu : murs, meubles, coins, êtres, charrettes
  for (const t of tries) if ((t[0] !== x0 || t[1] !== y0) && !blockedAt(s, t[0], t[1], i) && occupantAt(s, t[0], t[1], i) < 0) { to = t; break; }
  put(s, i, ox, oy); return to;
};
// Un attelage, une charrette, quelqu'un que rien ne fait bouger tient la case devant by : le pas qui le contourne (de biais, sinon de
// côté quand la voie continue de là), ou null. Une porte de ville à deux cases ne se bouche plus pour une charrette.
makeWay.round = (s, by, dx, dy) => {
  if ((dx && dy) || s.combat) return null;
  const [x, y] = posOf(s, by); if (solidAt(s, x + dx, y + dy, by)) return null;
  const C = s.wt && s.wt.cartAt, open = (a, b) => !solidAt(s, a, b, by) && occupantAt(s, a, b, by) < 0 && !(C && C.size && C.get(a * 4096 + b)), sd = [[dy, dx], [-dy, -dx]];
  for (const [a, b] of sd) if (!blockedAt(s, x + dx + a, y + dy + b, by)) return [dx + a, dy + b];
  for (const [a, b] of sd) if (!blockedAt(s, x + a, y + b, by) && open(x + a + dx, y + b + dy)) return [a, b];
  return null;
};
// by passe épaule contre épaule à côté de celui qui ne peut pas céder (x, y) et se pose derrière lui. Rend sa case, ou null.
makeWay.past = (s, by, x, y, wx = null, wy = null) => {
  const o = occupantAt(s, x, y, by), [x0, y0] = posOf(s, by); if (o < 0 || cheb(x0, y0, x, y) !== 1) return null;
  if (makeWay.tied && makeWay.tied(s, by)) return null; // il traîne un objet (movables.js) : deux cases d'un coup le lui arracheraient des mains
  if (s.combat && (flagsOf(s, o) | flagsOf(s, by)) & FL.COMBAT) return null; // au combat, on ne traverse pas la ligne
  if (by === s.playerIdx && s.th && s.th[o] && s.th[o].st >= 2) return null; // un ennemi alerté barre la route : c'est un acte, pas un volume
  if (roomBlock(s, x0, y0, x, y, by, 0) === 1 || (x !== x0 && y !== y0 && (solidAt(s, x, y0) || solidAt(s, x0, y)))) return null;
  const to = makeWay.beyond(s, by, x0, y0, x, y, roomAt(x0, y0) === roomAt(x, y) ? 2 : BODY_COL.doorWidth, wx, wy); if (!to) return null;
  put(s, by, to[0], to[1]); if (s.events) s.events.push({ t: 'nudge', idx: o, by, how: 'past', run: makeWay.run ? 1 : 0, tick: s.tick });
  return to;
};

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
// par une case libre qui rejoint (wx, wy) ('detour'), sinon demande le passage ('aside' : i est sur (x, y) ; 'swap'),
// sinon passe à côté ('past' : i est une case plus loin).
// Renvoie false s'il faut encore patienter.
export function politeStep(s, i, x, y, wx, wy, tries, extraBusy) {
  if (!(tries >= 1)) return false;
  if (wx !== null && wx !== undefined) { const d = detour(s, i, x, y, wx, wy, extraBusy); if (d) { put(s, i, d[0], d[1]); return 'detour'; } }
  const end = wx === null || wx === undefined, how = makeWay(s, i, x, y, tries >= 4) || (!(end && canYield.atPost(s, occupantAt(s, x, y, i))) && makeWay.past(s, i, x, y, wx, wy) && 'past'); if (!how) return false; // but pris par quelqu'un à son poste : pas de va-et-vient au-delà de lui
  if (how === 'aside') put(s, i, x, y);
  return how;
}
