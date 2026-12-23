// www/src/map_ink.js — Le trait du cartographe : la carte d'un écrit tracée à la plume sur un canvas (ui_read.js). Bourgs et lieux-dits, routes en
// pointillés, croix de danger, et les lieux sauvages chacun à son signe (l'eau de l'étang, les pierres levées, l'arche de la tanière…).
// Les noms ne se chevauchent pas : un nom sans place n'est pas écrit, les bourgs passent d'abord. Tracé au double pour rester net.
import { DANGER_FR } from './wr_maps.js';

export const INK = Object.freeze({ w: 520, h: 320, k: 2 });
// Signe d'un lieu sauvage de nature k (wild_spots.SPOT_FR), centré en (x, y).
const L = (g, ...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let j = 2; j < p.length; j += 2) g.lineTo(p[j], p[j + 1]); g.stroke(); };
const SIGN = [null,
  (g, x, y) => { g.beginPath(); g.ellipse(x, y, 7, 4, 0, 0, 7); g.stroke(); L(g, x - 4, y, x - 1, y - 1.2, x + 1, y, x + 4, y - 1); },
  (g, x, y) => { for (const [a, b] of [[-5, 1], [0, -3], [5, 1], [0, 4]]) { g.beginPath(); g.arc(x + a, y + b, 1.5, 0, 7); g.stroke(); } },
  (g, x, y) => { for (const [a, t] of [[-5, 5], [-1.6, 8], [1.8, 7], [5, 4]]) L(g, x + a, y + 4, x + a, y + 4 - t); },
  (g, x, y) => { L(g, x - 7, y + 4, x - 4, y - 3, x - 1, y + 4); L(g, x - 2, y + 4, x + 2, y - 5, x + 7, y + 4); },
  (g, x, y) => { for (const [a, b] of [[-4, 1], [4, 1], [0, -3]]) { g.beginPath(); g.arc(x + a, y + b, 3, 0, 7); g.stroke(); L(g, x + a, y + b + 3, x + a, y + b + 6); } },
  (g, x, y) => { L(g, x - 4, y + 5, x - 3, y - 4); L(g, x - 3, y, x - 6, y - 3); L(g, x + 3, y + 5, x + 3, y - 5); L(g, x + 3, y - 1, x + 6, y - 4); },
  (g, x, y) => { L(g, x - 6, y + 4, x - 6, y - 3, x - 3, y - 1, x - 3, y + 1, x, y + 1); L(g, x + 3, y + 4, x + 3, y - 5, x + 6, y - 5, x + 6, y + 4); L(g, x - 7, y + 4, x + 7, y + 4); },
  (g, x, y) => { g.beginPath(); g.arc(x, y + 3, 6, Math.PI, 0); g.stroke(); g.beginPath(); g.arc(x, y + 3, 3, Math.PI, 0); g.fill(); },
  (g, x, y) => { L(g, x - 5, y + 4, x - 5, y - 1, x, y - 5, x + 5, y - 1, x + 5, y + 4, x - 5, y + 4); }];

// v : wr_maps.mapView ; lit : lettres du lecteur (0 : il ne voit que des signes). Rend le nombre de noms écrits.
export function inkMap(cv, v, lit) {
  const { w: W, h: H, k } = INK; cv.width = W * k; cv.height = H * k; const g = cv.getContext && cv.getContext('2d'); if (!g) return 0; g.scale(k, k);
  const pts = [...v.places.map((p) => [p.x, p.y]), ...v.dangers.map((d) => [d.x, d.y])]; if (!pts.length) { g.fillStyle = '#5a3c1c'; g.font = 'italic 16px Georgia'; g.fillText('Une feuille presque blanche.', 150, 150); return 0; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const sc = (W - 60) / Math.max(x1 - x0, (y1 - y0) * W / (H - 40), 60), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = (x) => W / 2 + (x - cx) * sc, Y = (y) => H / 2 + (y - cy) * sc;
  const box = [], hit = (a, b, c, d) => box.some((q) => a < q[2] && c > q[0] && b < q[3] && d > q[1]); let n = 0;
  const word = (t, x, y, px, must) => { // écrit au-dessus, au-dessous, à droite ou à gauche du signe, là où la feuille est libre
    const w = g.measureText(t).width; for (const [dx, dy] of [[0, -9], [0, px + 8], [w / 2 + 10, px / 3], [-w / 2 - 10, px / 3]]) { const a = Math.max(3, Math.min(W - w - 3, x + dx - w / 2)), b = y + dy; if (b < px || b > H - 3 || hit(a - 1, b - px, a + w + 1, b + 2)) continue; box.push([a - 1, b - px, a + w + 1, b + 2]); g.fillText(t, a + w / 2, b); n++; return; }
    if (must) { g.fillText(t, x, y - 9); n++; }
  };
  g.strokeStyle = '#7a5a30'; g.lineWidth = 1.4; g.lineJoin = g.lineCap = 'round'; g.setLineDash([5, 4]);
  for (const rd of v.roads) { g.beginPath(); for (let j = 0; j + 1 < rd.length; j += 2) (j ? g.lineTo : g.moveTo).call(g, X(rd[j]), Y(rd[j + 1])); g.stroke(); }
  g.setLineDash([]); g.textAlign = 'center';
  const P = v.places.map((p) => ({ ...p, X: X(p.x), Y: Y(p.y) })).sort((a, b) => (b.town ? 2 : b.wild ? 0 : 1) - (a.town ? 2 : a.wild ? 0 : 1));
  for (const p of P) { // les signes d'abord, qu'aucun nom ne recouvre
    g.fillStyle = '#3a2410'; g.strokeStyle = p.wild ? '#4a3a1c' : '#3a2410'; g.lineWidth = 1.2; box.push([p.X - 6, p.Y - 6, p.X + 6, p.Y + 6]);
    if (p.wild) (SIGN[p.wild] || SIGN[9])(g, p.X, p.Y); else { g.beginPath(); if (p.town) g.arc(p.X, p.Y, 5, 0, 7); else { g.moveTo(p.X, p.Y - 6); g.lineTo(p.X + 5, p.Y + 4); g.lineTo(p.X - 5, p.Y + 4); } g.fill(); }
  }
  for (const p of P) { const px = p.town ? 15 : p.wild ? 12 : 12.5; g.fillStyle = p.wild ? '#5a4420' : '#3a2410'; g.font = `${p.wild ? 'italic ' : p.town ? 'bold ' : ''}${px}px Georgia`; word(lit ? p.name : '〰〰', p.X, p.Y, px, p.town); }
  g.strokeStyle = '#8a2a1a'; g.lineWidth = 2.2; g.fillStyle = '#8a2a1a'; g.font = 'italic 11.5px Georgia';
  for (const d of v.dangers) { const x = X(d.x), y = Y(d.y); L(g, x - 4.5, y - 4.5, x + 4.5, y + 4.5); L(g, x + 4.5, y - 4.5, x - 4.5, y + 4.5); if (lit) word(DANGER_FR[d.k] || 'Danger', x, y, 11.5); }
  g.fillStyle = '#5a3c1c'; g.font = 'bold 12px Georgia'; g.fillText('N', W - 16, 16); g.beginPath(); g.moveTo(W - 16, 19); g.lineTo(W - 20, 31); g.lineTo(W - 12, 31); g.fill();
  return n;
}
