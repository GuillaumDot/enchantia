// www/src/map_tiles.js — Les toiles de la carte (DOM). Deux finesses : la vue d'ensemble (map_scan.js, 1 point pour 4 × 4 cases, le monde entier
// sur une seule toile) et, de près, des dalles de 128 × 128 cases au point par case, dessinées seulement là où l'on regarde, par parts de 8 ms.
// En attendant une dalle, la vue d'ensemble tient lieu de brouillon : jamais de trou, jamais de gel, au doigt comme à l'ouverture.
//   mapTiles.open(s, hx, hy)               ce que le héros a vu depuis la dernière fois entre dans la file
//   mapTiles.work(s, view) -> vrai s'il faut redessiner      view = { x0, y0, x1, y1 } (cases), z (points d'écran par case)
//   mapTiles.draw(g, sx, sy, z)            la terre, les pays, la brume (sx, sy : case -> écran)
import { getCell } from './grid.js';
import { cellColor } from './map_data.js';
import { mapScan } from './map_scan.js';

const T = 128, CH = 32, NEAR = 0.8, MAX = 48; // côté d'une dalle (cases), morceau peint d'un coup, zoom où l'on passe au détail, dalles gardées
const D = { seed: -1, owner: null, cv: null, sea: null, tiles: new Map(), shown: [], winter: null };
export const mapTiles = { get scan() { return D.m; } };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

mapTiles.open = (s, hx, hy) => {
  const m = D.m = mapScan(s);
  if (D.owner !== s || D.seed !== m.seed || !D.cv) { D.owner = s; D.seed = m.seed; D.tiles.clear(); D.cv = ['land', 'tint', 'fog'].map((k) => { const c = canvas(m.w, m.h); return { c, g: c.getContext('2d'), img: new ImageData(m[k], m.w, m.h) }; }); m.box = [0, 0, m.w, m.h]; }
  const n = mapScan.sync(s, m, hx, hy); if (D.winter !== m.winter) { D.winter = m.winter; D.tiles.clear(); }
  return n;
};
const flush = (m) => { const b = m.box; if (!b) return false; m.box = null; for (const L of D.cv) L.g.putImageData(L.img, 0, 0, b[0], b[1], b[2] - b[0], b[3] - b[1]); return true; };

// Points vus d'un morceau de 32 cases : s'il en est venu de neufs, on le repeint.
function seenIn(m, x, y) { const fx = (x - m.x0) / 4, fy = (y - m.y0) / 4; if (fx < 0 || fy < 0 || fx >= m.w || fy >= m.h) return 0; let n = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (m.seen[(fy + j) * m.w + fx + i]) n++; return n; }
const RGB = [0, 0, 0];
function paint(m, t, q) {
  const ox = t.x + (q & 3) * CH, oy = t.y + (q >> 2) * CH, img = t.g.createImageData(CH, CH), d = img.data, fx = (ox - m.x0) / 4, fy = (oy - m.y0) / 4;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) { if (!m.seen[(fy + (y >> 2)) * m.w + fx + (x >> 2)]) continue; cellColor(getCell(m.grid, ox + x, oy + y), RGB); const o = (y * CH + x) * 4; d[o] = RGB[0]; d[o + 1] = RGB[1]; d[o + 2] = RGB[2]; d[o + 3] = 255; }
  t.g.putImageData(img, (q & 3) * CH, (q >> 2) * CH);
}
const tileAt = (tx, ty) => { const k = tx * 4096 + ty; let t = D.tiles.get(k); if (t) { D.tiles.delete(k); D.tiles.set(k, t); return t; } const c = canvas(T, T); t = { x: tx * T, y: ty * T, c, g: c.getContext('2d'), got: new Uint8Array(16), ver: -1 }; D.tiles.set(k, t); while (D.tiles.size > MAX) D.tiles.delete(D.tiles.keys().next().value); return t; };

mapTiles.work = (s, view, z, ms = 8) => {
  const m = D.m, t0 = performance.now(), left = () => ms - (performance.now() - t0); let hit = false; D.shown.length = 0;
  const a = Math.floor(view.x0 / T), b = Math.floor(view.x1 / T), c = Math.floor(view.y0 / T), e = Math.floor(view.y1 / T);
  if (z >= NEAR && (b - a + 1) * (e - c + 1) <= MAX) {
    const cx = (view.x0 + view.x1) / 2 / T - 0.5, cy = (view.y0 + view.y1) / 2 / T - 0.5, L = []; for (let y = c; y <= e; y++) for (let x = a; x <= b; x++) L.push([x, y, (x - cx) ** 2 + (y - cy) ** 2]);
    for (const [x, y] of L.sort((p, q) => p[2] - q[2])) {
      const t = tileAt(x, y); D.shown.push(t); if (t.ver === m.seenVer) continue; let all = true;
      for (let q = 0; q < 16; q++) { const n = seenIn(m, t.x + (q & 3) * CH, t.y + (q >> 2) * CH); if (n === t.got[q]) continue; if (left() <= 0) { all = false; break; } paint(m, t, q); t.got[q] = n; hit = true; }
      if (all) t.ver = m.seenVer;
    }
  }
  const more = left() > 0 && m.todo.length; if (more) mapScan.step(s, m, Math.max(1, left())); // ce qu'on regarde d'abord, le reste du monde ensuite
  return flush(m) || hit;
};
mapTiles.busy = () => !!(D.m && (D.m.todo.length || D.shown.some((t) => t.ver !== D.m.seenVer)));

mapTiles.draw = (g, sx, sy, z) => {
  const m = D.m, x = sx(m.x0), y = sy(m.y0), w = m.w * 4 * z, h = m.h * 4 * z; flush(m);
  if (!D.sea) { const c = canvas(256, 256); c.getContext('2d').putImageData(new ImageData(mapScan.mist(new Uint8ClampedArray(262144), 256, 256, 255), 256, 256), 0, 0); D.sea = g.createPattern(c, 'repeat'); }
  g.imageSmoothingEnabled = true; g.save(); g.translate(x, y); g.scale(4 * z, 4 * z); g.fillStyle = D.sea; g.fillRect(-x / 4 / z, -y / 4 / z, g.canvas.width / 4 / z, g.canvas.height / 4 / z); g.restore(); // la même brume, jusqu'au bord de l'écran
  g.drawImage(D.cv[0].c, x, y, w, h);
  g.imageSmoothingEnabled = z < 2; for (const t of D.shown) g.drawImage(t.c, sx(t.x), sy(t.y), T * z, T * z);
  g.imageSmoothingEnabled = true; g.globalAlpha = z < 1.5 ? 1 : 0.6; g.drawImage(D.cv[1].c, x, y, w, h); g.globalAlpha = 1; g.drawImage(D.cv[2].c, x, y, w, h); // étirés en douceur : ni marches de 4 cases aux frontières, ni bord franc au brouillard
};
