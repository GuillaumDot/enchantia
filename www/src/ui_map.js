// www/src/ui_map.js — Carte du monde : terrain révélé (cache incrémental), brouillard doux, lieux découverts, repères, objectif suivi.
// Gestes : glisser = déplacer, pincer / molette = zoom, toucher = sélectionner (zone de 26 px, adaptée au doigt).
import { drawWays } from './way_map.js'; import { getNpc } from './state.js';
import { surfX } from './under.js';
import { getCell, createChunkCache } from './grid.js';
import { revealFog, addMapPin } from './explore.js';
import { knownPlaces, getWaypoint, setWaypoint, cellColor, fmtDist, camBearing, PIN_KINDS } from './map_data.js';
import { ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { uiImage, PIN_ICONS } from './ui_status.js';

const N = 512, HALF = 256, FOG = 128, CS = 32, ZMIN = 0.6, ZMAX = 10, HIT = 26;
const PAPER = [205, 191, 158];
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const C = { cv: null, g: null, seed: -1, drawn: new Uint8Array(FOG * FOG / 8), todo: new Set(), grid: null, fog: null, fogKey: -1 };
const V = { cx: 0, cy: 0, z: 3, bearing: 0 }; // vue conservée entre deux ouvertures

// --- Cache terrain : 1 px = 1 case ; seuls les blocs révélés sont générés, par tranches de 8 ms (pas de gel à l'ouverture).
function syncCache(s) {
  if (!C.cv || C.seed !== s.seed) {
    C.cv = document.createElement('canvas'); C.cv.width = C.cv.height = N; C.g = C.cv.getContext('2d');
    C.seed = s.seed; C.drawn.fill(0); C.todo.clear(); C.fogKey = -1;
  }
  if (!C.grid || C.grid.seed !== s.grid.seed >>> 0) C.grid = createChunkCache(s.grid.seed, 256); // cache à part : ne vide pas celui du rendu 3D
  C.grid.edits = s.grid.edits; C.grid.winter = s.grid.winter; C.grid.ways = s.grid.ways; C.grid.fallen = s.grid.fallen;
  let changed = false;
  for (let i = 0; i < s.fog.length; i++) {
    const nw = s.fog[i] & ~C.drawn[i]; if (!nw) continue;
    changed = true; C.drawn[i] |= nw;
    for (let b = 0; b < 8; b++) if (nw & (1 << b)) { const bit = i * 8 + b, fx = bit % FOG, fy = (bit / FOG) | 0; C.todo.add(((fx >> 3) << 8) | (fy >> 3)); }
  }
  return changed;
}
function bakeChunks(s, budget = 8) {
  const t0 = performance.now(), col = [0, 0, 0];
  for (const k of C.todo) {
    C.todo.delete(k);
    const ox = (k >> 8) * CS, oy = (k & 255) * CS, img = C.g.createImageData(CS, CS), d = img.data;
    for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) {
      const wx = ox + x - HALF, wy = oy + y - HALF;
      if (!revealFog.isRevealed(s, wx, wy)) continue;
      cellColor(getCell(C.grid, wx, wy), col); const o = (y * CS + x) * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
    C.g.putImageData(img, ox, oy);
    if (performance.now() - t0 > budget) break;
  }
  return C.todo.size > 0;
}
function fogLayer(s) { // 128 x 128, étiré avec lissage : bords de brouillard doux au lieu de marches de 4 cases
  let key = 0; for (let i = 0; i < s.fog.length; i += 7) key = (key * 31 + s.fog[i]) | 0;
  if (C.fog && key === C.fogKey) return C.fog;
  if (!C.fog) { C.fog = document.createElement('canvas'); C.fog.width = C.fog.height = FOG; }
  const g = C.fog.getContext('2d'), img = g.createImageData(FOG, FOG), d = img.data;
  for (let i = 0; i < FOG * FOG; i++) { const o = i * 4; d[o] = PAPER[0]; d[o + 1] = PAPER[1]; d[o + 2] = PAPER[2]; d[o + 3] = s.fog[i >> 3] & (1 << (i & 7)) ? 0 : 235; }
  g.putImageData(img, 0, 0); C.fogKey = key;
  return C.fog;
}

// --- Dessin
function draw(m) {
  const { cv, g, s } = m, dpr = m.dpr, w = cv.width / dpr, hh = cv.height / dpr, p = surfX.of(getNpc(s, s.playerIdx)), z = V.z;
  const sx = (x) => (x - V.cx) * z + w / 2, sy = (y) => (y - V.cy) * z + hh / 2;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = `rgb(${PAPER})`; g.fillRect(0, 0, w, hh);
  g.imageSmoothingEnabled = z < 2; g.drawImage(C.cv, sx(-HALF), sy(-HALF), N * z, N * z);
  g.imageSmoothingEnabled = true; g.drawImage(fogLayer(s), sx(-HALF), sy(-HALF), N * z, N * z);
  g.strokeStyle = 'rgba(60,40,20,.12)'; g.lineWidth = 1; // quadrillage léger tous les 64 cases (128 m)
  for (let k = -HALF; k <= HALF; k += 64) { g.beginPath(); g.moveTo(sx(k), sy(-HALF)); g.lineTo(sx(k), sy(HALF)); g.moveTo(sx(-HALF), sy(k)); g.lineTo(sx(HALF), sy(k)); g.stroke(); }
  const line = (pts) => { g.beginPath(); let on = false; for (const [x, y] of pts) { if (!revealFog.isRevealed(s, Math.round(x), Math.round(y))) { on = false; continue; } if (on) g.lineTo(sx(x + 0.5), sy(y + 0.5)); else g.moveTo(sx(x + 0.5), sy(y + 0.5)); on = true; } g.stroke(); };
  g.setLineDash([]); g.lineCap = g.lineJoin = 'round'; // routes entre les lieux (tronçons découverts) : bordure sombre + chaussée claire
  for (const pass of [0, 1]) for (const r of ROADS) { const w = Math.max(r.wide ? 2.4 : 1.8, z * (r.wide ? 1.5 : 1.1)); g.strokeStyle = pass ? 'rgba(214,180,128,.95)' : 'rgba(70,44,20,.85)'; g.lineWidth = pass ? w : w + 2.4; line(r.pts); }
  drawWays(s, g, z, line); // routes, sentiers et parvis construits (way_map.js)
  g.setLineDash([4, 3]); g.strokeStyle = 'rgba(96,62,30,.85)'; g.lineWidth = Math.max(1.2, z * 0.7); // sentiers vers les lieux de regroupement
  for (const c of [...SITES.map((t) => t.path), ...OUTER.paths.map((r) => r.cells)]) if (c) { const pts = []; for (let i = 0; i < c.length; i += 2) pts.push([c[i], c[i + 1]]); line(pts); }
  g.setLineDash([]);
  const wp = getWaypoint(s);
  if (wp) { // objectif : trait pointillé depuis le héros
    g.setLineDash([6, 6]); g.strokeStyle = '#8a1c10'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(p.gridX + 0.5), sy(p.gridY + 0.5)); g.lineTo(sx(wp.x + 0.5), sy(wp.y + 0.5)); g.stroke(); g.setLineDash([]);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  m.places = knownPlaces(s);
  for (const q of m.places) {
    if (q.minor && z < 1.6) continue;
    const x = sx(q.x + 0.5), y = sy(q.y + 0.5), sel = m.sel && m.sel.x === q.x && m.sel.y === q.y, r = q.minor ? 9 : 12;
    if (q.ring) { g.beginPath(); g.arc(x, y, q.ring * z, 0, 7); g.fillStyle = 'rgba(138,28,16,.12)'; g.fill(); g.setLineDash([5, 4]); g.strokeStyle = 'rgba(138,28,16,.75)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]); } // la zone d'une traque (lgd_trail.js)
    if (x < -40 || y < -40 || x > w + 40 || y > hh + 40) continue;
    g.fillStyle = sel ? '#f3dfa8' : q.kind === 'pin' ? '#e8d6b0' : '#2a1d12'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.lineWidth = sel ? 3 : 1.5; g.strokeStyle = sel ? '#8a1c10' : '#c9a45c'; g.stroke();
    const im = q.kind === 'pin' ? uiImage(PIN_ICONS[s.pins[q.pin].icon] || PIN_ICONS[0]) : null, sz = q.minor ? 18 : 24; // repères posés : icônes Bloc 5 (glyphe tant que l'image charge)
    if (im) g.drawImage(im, x - sz / 2, y - sz / 2, sz, sz); else { g.font = `${q.minor ? 10 : 13}px serif`; g.fillStyle = q.kind === 'pin' ? '#3a2412' : '#f0e2c0'; g.fillText(q.icon, x, y + 1); }
    if (!q.minor && (z >= 1.4 || sel || q.town)) label(g, q.name, x, y + r + 9);
  }
  if (wp) { const x = sx(wp.x + 0.5), y = sy(wp.y + 0.5), im = uiImage('ui_pin_wp'); if (im) g.drawImage(im, x - 14, y - 14, 28, 28); else { g.fillStyle = '#b8221a'; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 8, y); g.lineTo(x, y + 11); g.lineTo(x - 8, y); g.fill(); g.strokeStyle = '#fff3d0'; g.lineWidth = 1.5; g.stroke(); } label(g, wp.name, x, y - 20); }
  if (m.sel && m.sel.free) { const x = sx(m.sel.x + 0.5), y = sy(m.sel.y + 0.5); g.strokeStyle = '#8a1c10'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, 7); g.moveTo(x - 15, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y + 15); g.stroke(); }
  hero(g, sx(p.gridX + 0.5), sy(p.gridY + 0.5), V.bearing);
  scaleBar(g, z, hh);
}
function label(g, txt, x, y) {
  g.font = 'bold 11px serif'; const tw = g.measureText(txt).width + 8;
  g.fillStyle = 'rgba(30,20,12,.78)'; g.fillRect(x - tw / 2, y - 8, tw, 16); g.fillStyle = '#f3e6c4'; g.fillText(txt, x, y);
}
function hero(g, x, y, b) { // flèche = où regarde la caméra, cône = champ de vision
  g.save(); g.translate(x, y); g.rotate(b);
  const cone = g.createRadialGradient(0, 0, 4, 0, 0, 60); cone.addColorStop(0, 'rgba(255,236,170,.55)'); cone.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = cone; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 60, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.closePath(); g.fill();
  g.fillStyle = '#b8221a'; g.strokeStyle = '#fff3d0'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function scaleBar(g, z, hh) {
  const steps = [10, 25, 50, 100, 250, 500, 1000]; let mt = steps[0]; for (const t of steps) if (t / 2 * z <= 120) mt = t;
  const px = mt / 2 * z, y = hh - 18;
  g.fillStyle = 'rgba(30,20,12,.7)'; g.fillRect(10, y - 14, px + 16, 24); g.strokeStyle = '#f3e6c4'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(18, y); g.lineTo(18 + px, y); g.moveTo(18, y - 4); g.lineTo(18, y + 4); g.moveTo(18 + px, y - 4); g.lineTo(18 + px, y + 4); g.stroke();
  g.fillStyle = '#f3e6c4'; g.font = '10px serif'; g.fillText(mt >= 1000 ? mt / 1000 + ' km' : mt + ' m', 18 + px / 2, y - 7);
}

// --- Gestes
function bindGestures(m) {
  const pts = new Map(); let start = null, pinch = null;
  const toCell = (cx, cy) => { const r = m.cv.getBoundingClientRect(); return { x: (cx - r.left - r.width / 2) / V.z + V.cx, y: (cy - r.top - r.height / 2) / V.z + V.cy }; };
  const zoomAt = (f, cx, cy) => { const a = toCell(cx, cy); V.z = Math.min(ZMAX, Math.max(ZMIN, V.z * f)); const b = toCell(cx, cy); V.cx += a.x - b.x; V.cy += a.y - b.y; m.dirty = true; };
  m.zoomAt = zoomAt;
  m.cv.addEventListener('pointerdown', (e) => { m.cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) start = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; else start = null; });
  m.cv.addEventListener('pointermove', (e) => {
    const q = pts.get(e.pointerId); if (!q) return;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y); q.x = e.clientX; q.y = e.clientY;
      const d1 = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (pinch) { V.cx -= (mx - pinch.x) / V.z; V.cy -= (my - pinch.y) / V.z; } pinch = { x: mx, y: my };
      if (d0 > 0) zoomAt(d1 / d0, mx, my); return;
    }
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
    if (start) start.moved += Math.abs(dx) + Math.abs(dy);
    V.cx -= dx / V.z; V.cy -= dy / V.z; m.dirty = true;
  });
  const up = (e) => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (start && e.type === 'pointerup' && start.moved < 10 && performance.now() - start.t < 450) tap(m, e.clientX, e.clientY, toCell(e.clientX, e.clientY));
    start = null;
  };
  m.cv.addEventListener('pointerup', up); m.cv.addEventListener('pointercancel', up);
  m.cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
}
function tap(m, cx, cy, c) { // le lieu le plus proche du doigt (rayon 26 px), sinon un point libre
  const r = m.cv.getBoundingClientRect(); let best = null, bd = HIT;
  for (const q of m.places || []) {
    if (q.minor && V.z < 1.6) continue;
    const d = Math.hypot((q.x + 0.5 - V.cx) * V.z + r.width / 2 + r.left - cx, (q.y + 0.5 - V.cy) * V.z + r.height / 2 + r.top - cy);
    if (d < bd) { bd = d; best = q; }
  }
  m.sel = best || { x: Math.floor(c.x), y: Math.floor(c.y), free: true, name: revealFog.isRevealed(m.s, c.x | 0, c.y | 0) ? 'Point choisi' : 'Terre inconnue' };
  m.dirty = true; panel(m);
}

// --- Panneau d'information + actions sur la sélection
function panel(m) {
  const box = m.info, s = m.s, p = surfX.of(getNpc(s, s.playerIdx)), sel = m.sel, wp = getWaypoint(s);
  box.replaceChildren(); box.classList.toggle('idle', !sel); // rien de choisi : une ligne discrète, la carte prend la place
  if (!sel) { h('p', 'muted', box, 'Touchez un lieu ou un point de la carte.'); return; }
  h('b', '', box, `${sel.icon ? sel.icon + ' ' : ''}${sel.name}`);
  h('span', 'muted', box, ` · ${fmtDist(Math.hypot(sel.x - p.gridX, sel.y - p.gridY))}`);
  const row = h('div', 'map-acts', box), on = wp && wp.x === sel.x && wp.y === sel.y;
  h('button', on ? 'on' : '', row, on ? 'Ne plus suivre' : 'Suivre').onclick = () => { on ? setWaypoint(s, null) : setWaypoint(s, sel.x, sel.y, sel.free ? 'Objectif' : sel.name); m.dirty = true; panel(m); };
  if (sel.kind === 'pin') h('button', '', row, 'Retirer').onclick = () => { s.pins.splice(sel.pin, 1); m.sel = null; m.dirty = true; panel(m); };
  if (sel.free) for (const [k, name] of PIN_KINDS) h('button', '', row, '+ ' + name).onclick = () => { const r = addMapPin(s, sel.x, sel.y, PIN_KINDS.findIndex((q) => q[0] === k), name); if (r.ok) { m.sel = null; m.dirty = true; panel(m); } else h('p', 'muted', box, 'Carnet plein (64 repères).'); };
}

export function renderWorldMap(el, s, app) {
  el.replaceChildren(); el.classList.add('map-body');
  const p = surfX.of(getNpc(s, s.playerIdx)), wrap = h('div', 'map-wrap', el), cv = h('canvas', 'map-cv', wrap), info = h('div', 'map-info', el);
  const m = { cv, g: cv.getContext('2d'), s, info, sel: null, dirty: true, dpr: Math.min(2, window.devicePixelRatio || 1) };
  V.cx = p.gridX; V.cy = p.gridY; // toujours rouvrir centré sur le héros
  V.bearing = app && app.ctx ? camBearing(app.ctx.rotA) : 0;
  const tools = h('div', 'map-tools', wrap);
  h('button', '', tools, '+').onclick = () => { const r = cv.getBoundingClientRect(); m.zoomAt(1.5, r.left + r.width / 2, r.top + r.height / 2); };
  h('button', '', tools, '−').onclick = () => { const r = cv.getBoundingClientRect(); m.zoomAt(1 / 1.5, r.left + r.width / 2, r.top + r.height / 2); };
  h('button', '', tools, '⌖').onclick = () => { V.cx = p.gridX; V.cy = p.gridY; m.dirty = true; };
  h('div', 'map-north', wrap, 'N');
  h('div', 'map-pct', wrap, `Explorée ${(revealFog.ratio(s) * 100).toFixed(1)} %`);
  bindGestures(m); panel(m); syncCache(s);
  const loop = () => {
    if (!cv.isConnected) return; // fenêtre fermée : la boucle s'arrête d'elle-même
    const r = wrap.getBoundingClientRect(), W = Math.round(r.width * m.dpr), H = Math.round(r.height * m.dpr);
    if (W && (cv.width !== W || cv.height !== H)) { cv.width = W; cv.height = H; m.dirty = true; }
    if (C.todo.size) { bakeChunks(s); m.dirty = true; }
    if (m.dirty && W) { m.dirty = false; draw(m); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return el;
}
renderWorldMap.cache = C; renderWorldMap.view = V;
