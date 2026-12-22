// www/src/hall_deco.js — L'habillage des grandes salles (pur) : ce qui pend, éclaire et rythme les murs. Une travée par case : colonnes engagées et
// vitraux à l'église, tapisseries, écus et hautes baies au château, poteaux de bois et croisées à la taverne, lustres au-dessus des tables.
// Rien ne tombe devant un meuble haut (l'âtre, les tonneaux), ni sur la porte. Même forme que decor.decorOf : { k, x, y, h, rot, sc, sy, wall }.
import { FOOT_DATA } from './foot_data.js';
import { roomSpots } from './interiors.js';

const GEN = { tavern: 'wood', tavern_port: 'wood', inn: 'wood', temple: 'holy', chapel: 'holy', castle: 'king', keep: 'arms', manor: 'lord' };
export const hallKind = (r) => (r.type === 'manor' && !r.royal ? '' : GEN[r.type] || '');

export function hallDecor(r) {
  const g = r && r.in ? hallKind(r) : '', out = []; if (!g) return out;
  const w = r.w || 3, dp = r.dp || 3, hw = (w - 1) >> 1, z0 = 2 - dp, col = r.col | 0, big = !!r.hall, H = r.h || 2.8, E = 0.48;
  const put = (k, lx, lz, nx, nz, h, sc = 1, o = {}) => { const p = roomSpots.local(r, lx, lz, nx, nz); out.push({ k, x: p.x, y: p.y, h, rot: p.rot, sc, tilt: 0, tint: null, why: '', ...o }); };
  const tall = (lx, lz, h) => { const p = roomSpots.local(r, lx, lz); return r.items.some((it) => (FOOT_DATA[it.k] || [0, 0, 0, 0, 1])[4] * it.sc > h + 0.15 && Math.hypot(it.x - p.x, it.y - p.y) < 0.75); };
  const bays = []; // travées : [lx, lz, nx, nz, mur, rang depuis la porte]
  for (let j = 0; j < dp; j++) for (const s of [-1, 1]) bays.push([s * hw, 1 - j, -s, 0, 'S', j]);
  for (let x = -hw; x <= hw; x++) bays.push([x, z0, 0, 1, 'B', Math.abs(x)]);
  for (let x = -hw; x <= hw; x++) if (Math.abs(x - col) > 0) bays.push([x, 1, 0, -1, 'F', Math.abs(x - col)]);
  const hang = (b, k, h, sc = 1, low = h) => { const [lx, lz, nx, nz] = b; if (tall(lx, lz, low)) return false; put(k, lx - nx * E, lz - nz * E, nx, nz, h, sc, { wall: 1 }); return true; };
  const torch = (b) => { if (out.filter((d) => d.k === 'torch_wall').length < 4) hang(b, 'torch_wall', 1.55, 1); };
  const glass = Math.min(1, (H - (big ? 2.15 : 1.3)) / 2.8), wh = H - 2.8 * glass - 0.1; // baie d'église ou de château : du haut du mur, réduite si le mur est bas
  for (const b of bays) {
    const [lx, , , , wall, n] = b, even = n % 2 === 0;
    if (g === 'holy') { if (wall !== 'F' && !(wall === 'S' && n === dp - 1 && !big)) hang(b, 'int_window_glass', wh, glass); else if (n === 1) torch(b); }
    else if (g === 'king') {
      if (wall === 'B') { if (!n) hang(b, 'int_tapestry', H - 2.45, 1, 9); else if (n === 1) hang(b, 'int_window_glass', wh, glass, 9); else if (n === 2) hang(b, 'int_tapestry', 1.2, 1.2); }
      else if (wall === 'S') { if (even) hang(b, 'int_window_glass', wh, glass, wh); else if (!hang(b, 'int_tapestry', 1.5, 1.1)) continue; }
      else if (n === 1) torch(b); else if (n === 2) hang(b, 'int_tapestry', 1.5, 1.1);
    } else if (g === 'arms') { if (wall === 'B' && !n) hang(b, 'int_tapestry', 1.2, 1); else if (wall === 'S' && even) hang(b, 'int_window', 1.7, 1); else if (wall === 'F' && n === 1) torch(b); else if (wall === 'S' && n === 1) hang(b, 'wpn_shield', 1.7, 0.9); }
    else if (g === 'lord') { if (wall === 'S' && even) hang(b, 'int_window', 1.25, 1.1); else if (wall === 'S' && n === 1) hang(b, 'int_tapestry', 0.9, 0.95); else if (wall === 'F' && n === 1) torch(b); }
    else if ((wall === 'S' && even) || (wall === 'F' && n === 2 && Math.abs(lx) === hw) || (wall === 'B' && n === 1)) hang(b, 'int_window', 1.15, 1.05);
    else if (wall === 'F' && n === 1) torch(b); else if (wall === 'S' && n === 3) hang(b, 'wpn_shield', 1.6, 0.8);
  }
  if (big && g !== 'lord') { // colonnes ou poteaux engagés, entre deux travées
    const k = g === 'wood' ? 'int_post' : 'int_pillar', sc = g === 'wood' ? 1 : 0.5, tallK = g === 'wood' ? 3 : 4;
    for (let j = 0; j <= dp; j += g === 'king' ? 2 : 1) for (const s of [-1, 1]) put(k, s * (hw + 0.5), 1.5 - j, -s, 0, 0, sc, { sy: H / tallK / sc, wall: 1 });
  }
  const chain = (lx, lz, sc) => put('int_chandelier', lx, lz, 0, 1, H, sc, { sy: g === 'holy' || g === 'king' ? 1.25 / sc : 1 });
  if (big && H >= 3.2) { // lustres : au-dessus des tables, dans l'axe de la nef
    if (g === 'holy') { chain(0, z0 + dp * 0.45, 1.1); if (dp >= 5) chain(0, z0 + dp * 0.75, 1.1); }
    else if (g === 'king' && w >= 7) for (const s of [-1, 1]) chain(s * 2, z0 + dp * 0.5, 1.3);
    else if (w >= 7) for (const s of [-1, 1]) chain(s * 2, 0.5, 0.95); else chain(0, z0 + dp * 0.55, 0.95);
  }
  return out;
}
// Tapis de l'allée : [lx, lz du seuil, lz du bout, demi-largeur (cases)] ; null sans allée.
hallDecor.runner = (r) => (!r.hall || !/^(temple|chapel|castle)$/.test(r.type) ? null : [r.col | 0, 1.35, 2 - r.dp + (r.type === 'castle' ? 0.42 : 0.62), r.type === 'castle' ? 0.42 : 0.32]);
