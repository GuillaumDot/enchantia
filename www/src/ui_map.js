// www/src/ui_map.js — Carte du monde entier (les deux îles) : la terre vue (map_tiles.js), la brume sur l'inconnu, le Fleuve, la Route Royale, les
// ponts, les pays et leurs foyers connus (map_zones.js), les lieux découverts, les repères, l'objectif suivi.
// Gestes : glisser = déplacer, pincer / molette = zoom, toucher = sélectionner (zone de 26 px, adaptée au doigt). ◱ : tout ce qu'il a vu, puis les deux îles d'un seul regard.
import { getNpc } from './state.js';
import { surfX } from './under.js';
import { revealFog, addMapPin } from './explore.js';
import { knownPlaces, getWaypoint, setWaypoint, fmtDist, camBearing, PIN_KINDS } from './map_data.js';
import { uiImage, PIN_ICONS } from './ui_status.js';
import { mapScan } from './map_scan.js';
import { mapTiles } from './map_tiles.js';
import { zoneLines } from './map_zones.js';
import { landName, SUB_FR } from './zone_words.js';

const ZMAX = 10, HIT = 26, FAR = 1.4; // zoom le plus proche ; rayon du doigt ; en deçà de FAR, seuls les bourgs gardent leur nom
const h = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
const V = { cx: 0, cy: 0, z: 3, bearing: 0 }; // vue conservée entre deux ouvertures

// Les lieux et les signes à poser, et ce que le héros a vu de neuf : à l'ouverture, puis toutes les deux secondes, jamais à chaque image.
function refresh(m) {
  const s = m.s, p = m.p = surfX.of(getNpc(s, s.playerIdx, {})); mapTiles.open(s, p.gridX, p.gridY); const M = mapTiles.scan;
  const P = knownPlaces(s), Q = zoneLines.spots(s, M, p.gridX, p.gridY); for (const q of Q) q.host = P.some((o) => Math.abs(o.x - q.x) < 6 && Math.abs(o.y - q.y) < 6); // au même endroit qu'un lieu : petit signe à côté, le lieu garde sa place
  const rank = (q) => (q.kind === 'pin' ? 0 : q.town === 'city' ? 1 : q.kind === 'foyer' ? 2 : q.kind === 'sub' ? 3 : q.kind === 'town' ? 4 : q.kind === 'bridge' ? 5 : q.minor ? 7 : 6);
  m.places = [...P, ...Q].sort((a, b) => rank(a) - rank(b)); m.at = performance.now(); m.dirty = true;
}
const fit = (m, w = mapTiles.scan.w, hh = mapTiles.scan.h) => Math.min(m.cv.width / m.dpr / (w * 4), m.cv.height / m.dpr / (hh * 4)) || 0.3;
function frame(m) { // un toucher : tout ce que le héros a vu ; un autre : les deux îles
  const M = mapTiles.scan, b = M.span || [0, 0, M.w, M.h], mx = 8 + (b[2] - b[0]) * 0.05, z = Math.min(2, fit(m, b[2] - b[0] + mx * 2, b[3] - b[1] + mx * 2)), all = m.wide === 'vu'; m.wide = all ? 'tout' : 'vu';
  const c = all ? [0, 0, M.w, M.h] : b; V.z = all ? fit(m) : z; V.cx = M.x0 + (c[0] + c[2]) * 2; V.cy = M.y0 + (c[1] + c[3]) * 2; m.dirty = true;
}

// --- Dessin
function draw(m) {
  const { cv, g, s, p } = m, dpr = m.dpr, w = cv.width / dpr, hh = cv.height / dpr, z = V.z, M = mapTiles.scan;
  const sx = (x) => (x - V.cx) * z + w / 2, sy = (y) => (y - V.cy) * z + hh / 2, o = { sx, sy, z, w, h: hh };
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  mapTiles.draw(g, sx, sy, z);
  const st = z < 0.6 ? 256 : 64, X0 = V.cx - w / 2 / z, X1 = V.cx + w / 2 / z, Y0 = V.cy - hh / 2 / z, Y1 = V.cy + hh / 2 / z; g.strokeStyle = 'rgba(60,40,20,.12)'; g.lineWidth = 1; g.beginPath(); // quadrillage léger tous les 64 cases (128 m), 512 m de loin
  for (let k = Math.ceil(X0 / st) * st; k <= X1; k += st) { g.moveTo(sx(k), sy(Y0)); g.lineTo(sx(k), sy(Y1)); } for (let k = Math.ceil(Y0 / st) * st; k <= Y1; k += st) { g.moveTo(sx(X0), sy(k)); g.lineTo(sx(X1), sy(k)); } g.stroke();
  zoneLines(g, s, M, o);
  const wp = getWaypoint(s);
  if (wp) { // objectif : trait pointillé depuis le héros
    g.setLineDash([6, 6]); g.strokeStyle = '#8a1c10'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(p.gridX + 0.5), sy(p.gridY + 0.5)); g.lineTo(sx(wp.x + 0.5), sy(wp.y + 0.5)); g.stroke(); g.setLineDash([]);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'; m.tx = [[55, hh - 18, 114, 30], [w - 32, 105, 58, 214], [104, 25, 112, 26]]; m.shown = []; const k = Math.max(0.36, Math.min(1, z / 0.7)); // de loin, les signes rapetissent, puis ne sont plus que des points de couleur ; ni nom sous l'échelle, ni sous les boutons
  const D = m.dots = []; let sel = null;
  for (const q of m.places) {
    const on = m.sel && m.sel.x === q.x && m.sel.y === q.y && m.sel.kind === q.kind; if (!on && (q.minor ? z < 1.6 : q.kind === 'sub' && z < 0.3)) continue;
    let x = sx(q.x + 0.5), y = sy(q.y + 0.5); if (q.ring) { g.beginPath(); g.arc(x, y, q.ring * z, 0, 7); g.fillStyle = 'rgba(138,28,16,.12)'; g.fill(); g.setLineDash([5, 4]); g.strokeStyle = 'rgba(138,28,16,.75)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]); } // la zone d'une traque (lgd_trail.js)
    if (x < -40 || y < -40 || x > w + 40 || y > hh + 40) continue;
    if (q.host) { x += (q.kind === 'foyer' ? -13 : 13) * k; y -= 11 * k; } const r = (q.kind === 'sub' || q.kind === 'foyer' || q.minor ? 9 : 12) * k;
    if (!on && q.kind !== 'pin' && D.some((d) => Math.hypot(d.x - x, d.y - y) < (d.r + r) * (q.host || d.host ? 0.55 : 0.85))) continue; // trop serrés à ce zoom : le plus important reste, l'autre attend qu'on s'approche
    const d = { x, y, r, q, host: q.host }; D.push(d); m.shown.push(d); if (on) { sel = d; continue; } spot(m, d, z, false);
  }
  zoneLines.names(g, s, M, o, (_, t, x, y) => landLabel(m, t, x, y), p.gridX, p.gridY);
  for (const d of m.shown) if (d !== sel && !d.q.minor && !d.q.host && (z >= FAR || d.q.town === 'city' || (z >= 0.45 && /^(village|hamlet)$/.test(d.q.town)))) label(m, d.q.name, d.x, d.y + d.r + 9);
  if (sel) { spot(m, sel, z, true); label(m, sel.q.name, sel.x, sel.y + sel.r + 9, true); }
  if (wp) { const x = sx(wp.x + 0.5), y = sy(wp.y + 0.5), im = uiImage('ui_pin_wp'); if (im) g.drawImage(im, x - 14, y - 14, 28, 28); else { g.fillStyle = '#b8221a'; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 8, y); g.lineTo(x, y + 11); g.lineTo(x - 8, y); g.fill(); g.strokeStyle = '#fff3d0'; g.lineWidth = 1.5; g.stroke(); } label(m, wp.name, x, y - 20, true); }
  if (m.sel && m.sel.free) { const x = sx(m.sel.x + 0.5), y = sy(m.sel.y + 0.5); g.strokeStyle = '#8a1c10'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, 7); g.moveTo(x - 15, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y + 15); g.stroke(); }
  hero(g, sx(p.gridX + 0.5), sy(p.gridY + 0.5), V.bearing);
  scaleBar(g, z, hh);
}
function spot(m, { x, y, r, q }, z, sel) {
  const g = m.g, s = m.s; if (q.kind === 'sub' || q.kind === 'foyer' || q.kind === 'bridge') return zoneLines.badge(g, x, y, q, sel, r);
  g.fillStyle = sel ? '#f3dfa8' : q.kind === 'pin' ? '#e8d6b0' : '#2a1d12'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.lineWidth = sel ? 3 : r > 6 ? 1.5 : 1; g.strokeStyle = sel ? '#8a1c10' : '#c9a45c'; g.stroke();
  const im = q.kind === 'pin' ? uiImage(PIN_ICONS[s.pins[q.pin] ? s.pins[q.pin].icon : 0] || PIN_ICONS[0]) : null, sz = q.minor ? 18 : 24; // repères posés : icônes Bloc 5 (glyphe tant que l'image charge)
  if (im) g.drawImage(im, x - sz / 2, y - sz / 2, sz, sz); else if (r > 6) { g.font = `${Math.round(r * 1.1)}px serif`; g.fillStyle = sel || q.kind === 'pin' ? '#3a2412' : '#f0e2c0'; g.fillText(q.icon || '•', x, y + 1); }
}
const free = (m, x, y, w, e) => { if (m.tx.some((b) => Math.abs(b[0] - x) < (b[2] + w) / 2 + 2 && Math.abs(b[1] - y) < (b[3] + e) / 2 + 1)) return false; m.tx.push([x, y, w, e]); return true; }; // deux noms ne se couvrent jamais
function label(m, txt, x, y, force) {
  const g = m.g; g.font = 'bold 11px serif'; const tw = g.measureText(txt).width + 8; if (!free(m, x, y, tw, 16) && !force) return;
  g.fillStyle = 'rgba(30,20,12,.78)'; g.fillRect(x - tw / 2, y - 8, tw, 16); g.fillStyle = '#f3e6c4'; g.fillText(txt, x, y);
}
function landLabel(m, txt, x, y) { // le nom d'un pays : à l'encre, sans cartouche, comme sur un vieux vélin
  const g = m.g; g.font = 'italic bold 14px "IM Fell English", Georgia, serif'; const tw = g.measureText(txt).width + 6; x = Math.max(tw / 2 + 6, Math.min(m.cv.width / m.dpr - tw / 2 - 6, x));
  let by = y, bn = 1e9; for (const o of [0, -24, 24, -44, 44]) { const n = m.dots.filter((d) => Math.abs(d.x - x) < tw / 2 + d.r && Math.abs(d.y - y - o) < 8 + d.r).length; if (n < bn) { bn = n; by = y + o; } } // là où il couvre le moins de signes
  y = by; if (!free(m, x, y, tw, 16)) return;
  g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(236,224,190,.8)'; g.strokeText(txt, x, y); g.fillStyle = '#3a2210'; g.fillText(txt, x, y);
}
function hero(g, x, y, b) { // flèche = où regarde la caméra, cône = champ de vision
  g.save(); g.translate(x, y); g.rotate(b);
  const cone = g.createRadialGradient(0, 0, 4, 0, 0, 60); cone.addColorStop(0, 'rgba(255,236,170,.55)'); cone.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = cone; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 60, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.closePath(); g.fill();
  g.fillStyle = '#b8221a'; g.strokeStyle = '#fff3d0'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function scaleBar(g, z, hh) {
  const steps = [10, 25, 50, 100, 250, 500, 1000, 2000]; let mt = steps[0]; for (const t of steps) if (t / 2 * z <= 120) mt = t;
  const px = mt / 2 * z, y = hh - 18;
  g.fillStyle = 'rgba(30,20,12,.7)'; g.fillRect(10, y - 14, px + 16, 24); g.strokeStyle = '#f3e6c4'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(18, y); g.lineTo(18 + px, y); g.moveTo(18, y - 4); g.lineTo(18, y + 4); g.moveTo(18 + px, y - 4); g.lineTo(18 + px, y + 4); g.stroke();
  g.fillStyle = '#f3e6c4'; g.font = '10px serif'; g.fillText(mt >= 1000 ? mt / 1000 + ' km' : mt + ' m', 18 + px / 2, y - 7);
}

// --- Gestes
function bindGestures(m) {
  const pts = new Map(); let start = null, pinch = null;
  const toCell = (cx, cy) => { const r = m.cv.getBoundingClientRect(); return { x: (cx - r.left - r.width / 2) / V.z + V.cx, y: (cy - r.top - r.height / 2) / V.z + V.cy }; };
  const zoomAt = (f, cx, cy) => { const a = toCell(cx, cy); V.z = Math.min(ZMAX, Math.max(fit(m) * 0.9, V.z * f)); const b = toCell(cx, cy); V.cx += a.x - b.x; V.cy += a.y - b.y; m.dirty = true; };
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
function tap(m, cx, cy, c) { // le lieu dessiné le plus proche du doigt (rayon 26 px), sinon un point libre
  const r = m.cv.getBoundingClientRect(); let best = null, bd = HIT;
  for (const o of m.shown || []) { const d = Math.hypot(o.x + r.left - cx, o.y + r.top - cy); if (d < bd) { bd = d; best = o.q; } }
  m.sel = best || { x: Math.floor(c.x), y: Math.floor(c.y), free: true, name: revealFog.isRevealed(m.s, Math.floor(c.x), Math.floor(c.y)) ? 'Point choisi' : 'Terre inconnue' };
  m.dirty = true; panel(m);
}

// --- Panneau d'information + actions sur la sélection
function panel(m) {
  const box = m.info, s = m.s, p = surfX.of(getNpc(s, s.playerIdx)), sel = m.sel, wp = getWaypoint(s);
  box.replaceChildren(); box.classList.toggle('idle', !sel); // rien de choisi : une ligne discrète, la carte prend la place
  if (!sel) { h('p', 'muted', box, 'Touchez un lieu ou un point de la carte.'); return; }
  h('b', '', box, `${sel.icon ? sel.icon + ' ' : ''}${sel.name}`);
  const id = mapScan.at(mapTiles.scan, sel.x, sel.y), pv = sel.pv ?? (id >= 20 ? 1 : 0), z = sel.z || (id < 0 ? 0 : pv ? ((id - 20) >> 1) + 1 : (id >> 2) + 1), k = id < 0 ? 0 : pv ? 3 + (id & 1) : (id & 3) + 1; // le pays de ce point, s'il l'a vu
  h('span', 'muted', box, ` · ${fmtDist(Math.hypot(sel.x - p.gridX, sel.y - p.gridY))}${sel.land ? ' · ' + sel.land : z ? ` · ${landName(s, z, pv)}${k ? ', ' + SUB_FR[k].toLowerCase() : ''}` : ''}`);
  const row = h('div', 'map-acts', box), on = wp && wp.x === sel.x && wp.y === sel.y;
  h('button', on ? 'on' : '', row, on ? 'Ne plus suivre' : 'Suivre').onclick = () => { on ? setWaypoint(s, null) : setWaypoint(s, sel.x, sel.y, sel.free ? 'Objectif' : sel.name); m.dirty = true; panel(m); };
  if (sel.kind === 'pin') h('button', '', row, 'Retirer').onclick = () => { s.pins.splice(sel.pin, 1); m.sel = null; refresh(m); panel(m); };
  if (z && m.open) h('button', '', row, 'Le pays').onclick = () => m.open('zones', { z, pv }); // sa fiche, page du Livre (ui_zones.js)
  if (sel.free) for (const [k, name] of PIN_KINDS) h('button', '', row, '+ ' + name).onclick = () => { const r = addMapPin(s, sel.x, sel.y, PIN_KINDS.findIndex((q) => q[0] === k), name); if (r.ok) { m.sel = null; refresh(m); panel(m); } else h('p', 'muted', box, 'Carnet plein (64 repères).'); };
}

export function renderWorldMap(el, s, app, open = null) {
  el.replaceChildren(); el.classList.add('map-body');
  const wrap = h('div', 'map-wrap', el), cv = h('canvas', 'map-cv', wrap), info = h('div', 'map-info', el), go = renderWorldMap.show; renderWorldMap.show = null;
  const m = { cv, g: cv.getContext('2d'), s, info, sel: null, dirty: true, dpr: Math.min(2, window.devicePixelRatio || 1), open, places: [], shown: [] };
  refresh(m); const p = m.p; V.cx = p.gridX; V.cy = p.gridY; if (V.z < 1) V.z = 3; // toujours rouvrir centré sur le héros
  if (go) { const c = mapScan.near(mapTiles.scan, go.z, go.pv, p.gridX, p.gridY), f = m.places.find((q) => q.z === go.z && q.pv === go.pv); if (c || f) { V.cx = (c || f).x; V.cy = (c || f).y; V.z = 1; } } // venu de la fiche d'un pays
  V.bearing = app && app.ctx ? camBearing(app.ctx.rotA) : 0;
  const tools = h('div', 'map-tools', wrap), mid = (f) => () => { const r = cv.getBoundingClientRect(); m.zoomAt(f, r.left + r.width / 2, r.top + r.height / 2); };
  h('button', '', tools, '+').onclick = mid(1.5); h('button', '', tools, '−').onclick = mid(1 / 1.5);
  h('button', '', tools, '⌖').onclick = () => { V.cx = p.gridX; V.cy = p.gridY; if (V.z < 1) V.z = 3; m.dirty = true; };
  const all = h('button', '', tools, '◱'); all.title = 'Voir de loin'; all.setAttribute('aria-label', all.title); all.onclick = () => frame(m);
  h('div', 'map-north', wrap, 'N');
  h('div', 'map-pct', wrap, `Explorée ${(revealFog.ratio(s) * 100).toFixed(1).replace('.', ',')}\u00a0%`);
  bindGestures(m); panel(m);
  const loop = () => {
    if (!cv.isConnected) return; // fenêtre fermée : la boucle s'arrête d'elle-même
    const r = wrap.getBoundingClientRect(), W = Math.round(r.width * m.dpr), H = Math.round(r.height * m.dpr), z = V.z, now = performance.now();
    if (W && (cv.width !== W || cv.height !== H)) { cv.width = W; cv.height = H; m.dirty = true; }
    if (now - m.at > 2000 && !mapTiles.busy()) { refresh(m); m.dirty = true; }
    if (W && (m.dirty || mapTiles.busy()) && mapTiles.work(s, { x0: V.cx - r.width / 2 / z, y0: V.cy - r.height / 2 / z, x1: V.cx + r.width / 2 / z, y1: V.cy + r.height / 2 / z }, z)) m.dirty = true;
    if (m.dirty && W) { m.dirty = false; draw(m); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return el;
}
renderWorldMap.view = V; renderWorldMap.show = null; // le pays à montrer à la prochaine ouverture (ui_zones.js)
