// www/src/ui_compass.js — Boussole en bandeau (cap de la caméra, 150° visibles) + marques : objectif suivi, lieux connus proches.
// Surcouche de la mini-carte : lieux, objectif (flèche au bord s'il est loin), cône de vue. Tout est relu à 4 Hz au plus.
import { getNpc } from './state.js';
import { surfX } from './under.js';
import { compassMarks, knownPlaces, getWaypoint, bearingTo, fmtDist, wrapAngle } from './map_data.js';

const FOV = Math.PI * 150 / 180, DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const el = (tag, cls, parent, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };

export function initCompass(parent) {
  const box = el('div', 'hud-compass2', parent), cv = el('canvas', '', box), dist = el('div', 'cmp-wp', box, '');
  const c = { box, cv, g: cv.getContext('2d'), dist, b: NaN, marks: [], t: 0, key: '' };
  cv.width = 440; cv.height = 64; // 220 x 32 CSS, dpr 2
  return c;
}

// v.bearing = cap caméra (rad), v.s = état. Redessine seulement si le cap a bougé (> 0,3°) ou si les marques ont changé.
export function updateCompass(c, v) {
  const s = v.s; if (!c || !s || s.playerIdx < 0) return;
  const now = performance.now();
  if (now - c.t > 250) {
    c.t = now; const p = surfX.of(getNpc(s, s.playerIdx));
    c.marks = compassMarks(s, p.gridX, p.gridY, 4);
    const key = c.marks.map((m) => m.icon + (m.b * 60 | 0)).join();
    if (key !== c.key) { c.key = key; c.b = NaN; }
    const wp = c.marks.find((m) => m.wp);
    const txt = wp ? `◆ ${wp.name} · ${fmtDist(wp.d)}` : '';
    if (c.dist.textContent !== txt) c.dist.textContent = txt;
  }
  const b = v.bearing || 0;
  if (Math.abs(wrapAngle(b - c.b)) < 0.005) return;
  c.b = b; draw(c, b);
}

function draw(c, b) {
  const { g, cv } = c, W = cv.width, H = cv.height, k = W / FOV, x0 = W / 2;
  g.clearRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W, 0); // fondu sur les bords
  grad.addColorStop(0, 'rgba(20,14,9,0)'); grad.addColorStop(0.15, 'rgba(20,14,9,.82)'); grad.addColorStop(0.85, 'rgba(20,14,9,.82)'); grad.addColorStop(1, 'rgba(20,14,9,0)');
  g.fillStyle = grad; g.fillRect(0, 8, W, H - 16);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 15) { // graduations tous les 15°, lettres tous les 45°
    const a = wrapAngle(d * Math.PI / 180 - b); if (Math.abs(a) > FOV / 2) continue;
    const x = x0 + a * k, major = d % 45 === 0;
    g.fillStyle = major ? '#e9cf8c' : 'rgba(233,207,140,.5)';
    if (major) { g.font = `bold ${d % 90 ? 20 : 26}px serif`; g.fillStyle = d === 0 ? '#e2473a' : '#e9cf8c'; g.fillText(DIRS[d / 45], x, H / 2 + 1); }
    else g.fillRect(x - 1, H / 2 - 5, 2, 10);
  }
  for (const m of c.marks) { // marques : icône dans le bandeau, ou chevron collé au bord si hors champ
    const a = wrapAngle(m.b - b), off = Math.abs(a) > FOV / 2 - 0.08, x = off ? (a < 0 ? 18 : W - 18) : x0 + a * k;
    g.font = m.wp || m.job ? 'bold 24px serif' : '20px serif';
    g.fillStyle = m.wp ? '#e2473a' : m.job ? '#f0c060' : '#f3e6c4'; // l'ouvrage du patron, en or (work_clock.workMark)
    if (off) { g.fillText(a < 0 ? '◀' : '▶', x, H / 2); continue; }
    g.fillText(m.icon, x, 12);
    if (m.wp) { g.fillRect(x - 1.5, 20, 3, H - 28); }
  }
  g.fillStyle = '#e9cf8c'; g.beginPath(); g.moveTo(x0 - 8, H); g.lineTo(x0 + 8, H); g.lineTo(x0, H - 10); g.fill(); // repère central
}

// Surcouche mini-carte (nord en haut, 1 px = 1 case) : lieux connus, objectif, cône du regard caméra.
export function drawMiniOverlay(cv, s, p, b) {
  const g = cv.getContext('2d'), R = cv.width >> 1;
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '10px serif';
  if (p.gridX >= -1024) for (const q of knownPlaces(s)) { // au fond d'une mine, la mini-carte montre la galerie (ui_views.js)
    const dx = q.x - p.gridX, dy = q.y - p.gridY; if (q.minor || dx * dx + dy * dy > (R - 6) * (R - 6)) continue;
    g.fillStyle = 'rgba(20,14,9,.8)'; g.beginPath(); g.arc(R + dx, R + dy, 6, 0, 7); g.fill(); g.fillStyle = '#f3e6c4'; g.fillText(q.icon, R + dx, R + dy + 1);
  }
  const wp = getWaypoint(s);
  if (wp) {
    const px = surfX(p.gridX), dx = wp.x - px, dy = wp.y - p.gridY, d = Math.hypot(dx, dy), a = bearingTo(px, p.gridY, wp.x, wp.y), r = Math.min(d, R - 8);
    g.translate(R + Math.sin(a) * r, R - Math.cos(a) * r); g.rotate(a); g.fillStyle = '#e2473a'; g.strokeStyle = '#fff3d0'; g.lineWidth = 1;
    g.beginPath(); if (d > R - 8) { g.moveTo(0, -7); g.lineTo(6, 4); g.lineTo(-6, 4); } else { g.moveTo(0, -6); g.lineTo(5, 0); g.lineTo(0, 6); g.lineTo(-5, 0); }
    g.closePath(); g.fill(); g.stroke(); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  g.translate(R, R); g.rotate(b);
  const cone = g.createRadialGradient(0, 0, 2, 0, 0, R * 0.8); cone.addColorStop(0, 'rgba(255,236,170,.45)'); cone.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = cone; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * 0.8, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.closePath(); g.fill();
  g.restore();
  return cv;
}
