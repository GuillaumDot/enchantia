// www/src/guild_den.js — Le repaire des voleurs d'un bourg (pur : 0 DOM/Three/aléa). En ville comme au village, c'est une cave que personne ne
// connaît : une trappe sous la paille d'une grange, d'une réserve, d'un atelier ; au village, sous la ferme ou la maison de l'un d'eux. Elle se
// range au niveau -1 de la pièce (fold.js), mais hors de r.floors : l'escalier du lieu n'en dit rien tant qu'on ne l'a pas trouvée (guild_find.js),
// et rien de ce qui parcourt les étages (lits, meubles, caves des maisons) ne la voit. Tout vient du tracé de la graine : seul le numéro de la
// pièce choisie est gardé, sur la fiche de la bande (r.dn).
import { SETTLEMENTS } from './settlement.js';
import { ROOMS, roomAt, roomById } from './interiors.js';

// kinds : où l'on cache un repaire, du plus discret au moins ; keep : repaires possibles par bourg (de quoi déménager) ; towns : lieux assez peuplés pour des voleurs
export const DEN = Object.freeze({ kinds: Object.freeze({ barn: 9, granary: 7, workshop: 6, mill: 6, farm: 5, house: 4, cottage: 3, smithy: 2, herbalist: 2 }), keep: 5, towns: /^(city|town|village)$/, k: -1, pin: 'Repaire des voleurs' });
const F = (k, use, at = 'B', sc = 1, n = 0) => [k, use, at, sc, n];
const FLOOR = Object.freeze({ k: DEN.k, h: 2.3, look: 'rock', den: 1, spec: { open: 1, share: 0.48, rooms: [['Repaire des voleurs', []]], land: ['Repaire des voleurs',
  [F('int_chest', 'gang', 'C'), F('int_table_wood', 'table', 'B', 1, 3), F('int_straw_bed', 'bed', 'C'), F('prop_crate_02', 'store', 'C'), F('int_shelf', 'store'), F('prop_barrel', 'store', 'C'), F('int_candelabra', '', 'C'), F('prop_brazier', '', 'C')]] } });

const fits = (r) => !!r && !!r.in && !!r.stair && !r.royal && DEN.kinds[r.type] !== undefined && !r.floors.some((f) => f.k === DEN.k);
roomAt.den = (r) => (fits(r) && DEN.towns.test((SETTLEMENTS[r.town] || {}).kind || '') ? FLOOR : null); // lu par interiors.level : la cave dérobée se meuble à la première visite

let BY = null;
// Les caves dérobées possibles du bourg, de la plus discrète à la moins : loin de la place, sous un bâtiment où personne ne dort.
export function densOf(town) {
  if (!BY) {
    const M = new Map(); for (const r of ROOMS) if (roomAt.den(r)) (M.get(r.town) || M.set(r.town, []).get(r.town)).push(r);
    for (const [id, L] of M) { const T = SETTLEMENTS[id], v = (r) => DEN.kinds[r.type] * 10 + (r.cells.length - 9) * 4 + Math.min(8, Math.hypot(r.x - T.x, r.y - T.y) / 2); L.sort((a, b) => v(b) - v(a) || a.id - b.id); L.length = Math.min(L.length, DEN.keep); }
    BY = M;
  }
  return BY.get(town) || [];
}
export const denRoom = (r) => (r && r.dn ? roomById(r.dn) : null);
denRoom.holds = (rm, n) => !!rm && roomAt(n.gridX, n.gridY) === rm && roomAt.lv(rm, n.gridX) === DEN.k; // l'être n est-il en bas, dans la cave de rm ? (le niveau où se tient le héros n'est pas replié : roomAt.lv)
const lives = (e, rm) => !!e && !!e.house && roomAt(e.house[0], e.house[1]) === rm;
// Le repaire que prend la bande : le premier où nul ne loge, sinon sous le toit de l'un des siens (who : le vivier) ; not : celui que le guet connaît déjà. { rm, host } ou null.
export function pickDen(s, town, who, not = 0) {
  let last = null;
  for (const rm of densOf(town)) {
    if (rm.id === not || (s.domains || []).some((d) => d.room === rm.id)) continue; const L = []; s.ext.forEach((e, i) => { if (lives(e, rm)) L.push(i); }); if (L.includes(s.playerIdx)) continue;
    if (!L.length) return { rm, host: -1 }; const h = L.find((i) => who.includes(i)); if (h !== undefined) return { rm, host: h }; if (!last) last = { rm, host: -1 };
  }
  return last;
}

// La bande déménage (descente du guet, bourse vidée) : une autre cave, et le héros ne connaît plus que l'ancienne, dont le repère s'efface.
export function moveDen(s, r, who = []) {
  const was = r.dn, q = pickDen(s, r.t[1], who, was); if (!q || q.rm.id === was) return false; const o = roomById(was);
  if (o) { roomAt.hatch(o, false); s.pins = (s.pins || []).filter((p) => p.label !== DEN.pin || p.x !== o.out[0] || p.y !== o.out[1]); } r.dn = q.rm.id; delete r.kn; return true;
}

// Les places du repaire : { trunk: [case d'où l'on compte, coffre] (ou le siège tout contre le coffre, dans une cave étroite), seats, stand }, chacune [x, y, regard x, regard y, usage].
const PL = new Map();
export function denPlaces(rm) {
  if (PL.has(rm.id)) return PL.get(rm.id); const L = roomAt.level(rm, DEN.k), P = { trunk: null, seats: [], stand: [] }; if (!L) return P;
  const T = L.items.find((q) => q.use === 'table'), c = T ? [T.cx, T.cy] : [rm.x, rm.y], box = L.items.find((q) => q.use === 'gang');
  for (const q of L.items) if (q.use === 'seat') P.seats.push([q.cx, q.cy, c[0], c[1], 'seat']);
  const clear = (f) => !L.solid.has((((f[0] & 0xffff) << 16) | (f[1] & 0xffff)) >>> 0), bare = (f) => !L.items.some((q) => q.cx === f[0] && q.cy === f[1]), A = L.free.filter(clear), B = A.filter(bare), free = B.length ? B : A; // ni dans la chandelle ni dans le brasero
  if (box) { const far = (f) => Math.hypot(f[0] - box.cx, f[1] - box.cy), by = (f) => far(f) + (bare(f) ? 0 : 0.45), n = rm.cells.filter((f) => clear(f) && far(f) > 0.5 && (f[0] !== rm.stair.x || f[1] !== rm.stair.y) && !L.items.some((q) => q.cx === f[0] && q.cy === f[1] && !/^(store|bed)$/.test(q.use))).sort((a, b) => by(a) - by(b))[0]; const st = P.seats.find((q) => far(q) < 1.5); if (st && (!n || far(n) > 1.5)) P.trunk = st; else if (n) P.trunk = [n[0], n[1], box.cx, box.cy, 'trunk']; }
  for (const f of free) if (!P.trunk || f[0] !== P.trunk[0] || f[1] !== P.trunk[1]) P.stand.push([f[0], f[1], c[0], c[1], 'guard']);
  PL.set(rm.id, P); return P;
}
