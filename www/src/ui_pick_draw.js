// www/src/ui_pick_draw.js — Le dessin du mini-jeu de crochetage (ui_pick.js) et l'endroit où tombe le doigt. Aucun état de jeu, pas de
// page : le contexte 2D vient de l'appelant, la partie de lockgame.js. Une coupe de la serrure : des canaux où montent goupilles,
// gorges ou verrous, la zone claire où il faut s'arrêter, l'or de ce qui est posé ; la roue à secret et ses lampes ; le cercle de runes
// du sceau. Dans le noir (G.dark) la zone ne se devine que de près et l'ombre mange les bords. F = éclats de l'écran, en ms d'horloge :
// { now, ok: { pièce: instant où elle s'est posée }, bad, badJ, flash, dialOk }.
import { needle, bindOf, contactOf } from './lockgame.js';

const TAU = Math.PI * 2, GOLD = '#f6d268', ZONE = '#bfe6b0', BAD = '#e0553a', STEEL = '#b4bec8', DARK = '#0d0a08';
// Huit runes, en segments (x1, y1, x2, y2…) dans un carré de -1 à 1 : aucune police à charger.
const GLY = [[0, -1, 0, 1, 0, -1, 0.7, -0.45, 0, -0.2, 0.7, 0.35], [-0.5, 1, -0.5, -1, -0.5, -1, 0.5, -0.3, 0.5, -0.3, 0.5, 1], [0, -1, 0, 1, 0, -0.5, 0.6, 0, 0.6, 0, 0, 0.5],
  [-0.6, -1, 0.6, 1, 0.6, -1, -0.6, 1], [-0.3, -1, -0.3, 1, -0.3, -1, 0.5, -0.5, 0.5, -0.5, -0.3, 0, -0.3, 0, 0.5, 1], [0.5, -1, -0.5, 0, -0.5, 0, 0.5, 1],
  [0, -1, 0, 1, -0.6, -0.3, 0, -1, 0.6, -0.3, 0, -1], [-0.6, 1, -0.6, -1, -0.6, -1, 0, 0, 0, 0, 0.6, -1, 0.6, -1, 0.6, 1]];
const fade = (now, t, ms = 320) => (t ? Math.max(0, 1 - (now - t) / ms) : 0);
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };

// Géométrie commune au dessin et au doigt : marge, canaux (colX ; yOf : 0 en bas, 1 en haut), centre et rayon de la roue ou du sceau.
export function pickLayout(G, W, H) {
  const pad = Math.round(W * 0.08), top = H * 0.2, bot = H * 0.86, cw = (W - 2 * pad) / G.n, R = Math.min(W, H) * 0.4, cx = W / 2, cy = H * 0.52;
  return { pad, top, bot, cw, R, cx, cy, colX: (j) => pad + (j + 0.5) * cw, yOf: (v) => bot - v * (bot - top),
    rune: (j) => [cx + Math.sin((j / G.n) * TAU) * R * 0.8, cy - Math.cos((j / G.n) * TAU) * R * 0.8] };
}

// Ce que vise le doigt en (x, y) : { k: 'down', v } (goupille : sans v ; gorge ou verrou : sa colonne ; cœur du sceau : revoir la suite),
// { k: 'rune', v }, { k: 'dial' } (il prend la roue), ou null.
export function pickHit(G, W, H, x, y) {
  const L = pickLayout(G, W, H);
  if (G.k === 'pins') return { k: 'down' };
  if (G.k === 'seal') {
    if (Math.hypot(x - L.cx, y - L.cy) < L.R * 0.3) return { k: 'down' };
    let b = -1, bd = L.R * 0.36;
    for (let j = 0; j < G.n; j++) { const [rx, ry] = L.rune(j), d = Math.hypot(x - rx, y - ry); if (d < bd) { bd = d; b = j; } }
    return b < 0 ? null : { k: 'rune', v: b };
  }
  if (G.phase === 1) return { k: 'dial' };
  const j = Math.floor((x - L.pad) / L.cw);
  return x >= L.pad && j < G.n ? { k: 'down', v: j } : null;
}

function plate(c, W, H) { // la platine de fer, ses rivets
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2c2219'); g.addColorStop(1, '#16110c');
  c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, W, H); c.strokeStyle = '#6a5230'; c.lineWidth = 2; c.strokeRect(3, 3, W - 6, H - 6);
  c.fillStyle = '#8a6a3a'; for (const [x, y] of [[11, 11], [W - 11, 11], [11, H - 11], [W - 11, H - 11]]) { disc(c, x, y, 2.6); c.fill(); }
}

function columns(c, G, L, F) { // goupilles, gorges, verrous : une pièce par canal, son arête à poser dans la zone
  const heavy = G.k === 'heavy', pins = G.k === 'pins', bw = Math.min(L.cw * (heavy ? 0.66 : 0.46), heavy ? 64 : 40), v = needle(G), bind = G.feel ? bindOf(G) : -1, span = L.bot - L.top;
  for (let j = 0; j < G.n; j++) {
    const el = G.el[j], x = L.colX(j), live = !G.done && (pins ? j === G.cur : !!G.hold && j === G.cur), zs = heavy ? el.c : [el.c], h = el.set ? zs[zs.length - 1] : live ? v : 0;
    c.fillStyle = DARK; c.fillRect(x - bw / 2 - 4, L.top - 8, bw + 8, span + 16); c.strokeStyle = '#5a4526'; c.lineWidth = 1.5; c.strokeRect(x - bw / 2 - 4, L.top - 8, bw + 8, span + 16);
    for (let q = 0; q < zs.length; q++) { // la zone : claire, dorée une fois prise ; à tâtons, on ne la devine que de près
      const got = heavy ? el.st > q || !!el.set : !!el.set, near = live ? Math.max(0, 1 - Math.abs(v - zs[q]) / (G.w * 3)) : 0, al = got ? 0.85 : pins && j > G.cur ? 0 : G.dark ? near * 0.5 : 0.5;
      if (al > 0) { c.globalAlpha = al; c.fillStyle = got ? GOLD : ZONE; c.fillRect(x - bw / 2 - 3, L.yOf(zs[q] + G.w), bw + 6, L.yOf(zs[q] - G.w) - L.yOf(zs[q] + G.w)); c.globalAlpha = 1; }
    }
    const y = L.yOf(h), g = c.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0); g.addColorStop(0, el.set ? '#b98a2c' : '#6d747c'); g.addColorStop(0.5, el.set ? GOLD : STEEL); g.addColorStop(1, el.set ? '#8a6420' : '#4a5058');
    c.fillStyle = g; c.fillRect(x - bw / 2, y, bw, L.bot + 6 - y); c.fillStyle = el.set ? '#fff3c4' : '#eef3f8'; c.fillRect(x - bw / 2, y - 2, bw, 3);
    const ok = fade(F.now, F.ok && F.ok[j]), bad = F.badJ === j ? fade(F.now, F.bad) : 0;
    if (ok > 0 || bad > 0) { c.globalAlpha = Math.max(ok, bad) * 0.85; c.strokeStyle = ok >= bad ? GOLD : BAD; c.lineWidth = 4; c.strokeRect(x - bw / 2 - 6, L.top - 10, bw + 12, span + 20); c.globalAlpha = 1; }
    if (j === bind && !G.hold) { c.globalAlpha = 0.55 + 0.45 * Math.sin(F.now / 140); c.fillStyle = GOLD; disc(c, x, L.top - 17, 3.5); c.fill(); c.globalAlpha = 1; } // il la sent accrocher
  }
  if (G.wear < 50 && G.cur >= 0 && !G.done) { const x = L.colX(Math.min(G.cur, G.n - 1)); c.strokeStyle = STEEL; c.lineWidth = 2.5; c.beginPath(); c.moveTo(6, L.bot + 17); c.lineTo(x, L.bot + 17); c.lineTo(x, L.bot + 8); c.stroke(); } // le crochet
}

function dial(c, G, L, F) { // la roue à secret : elle tourne sous l'index ; au cran le pêne frémit (et luit pour une main qui sent)
  const D = G.dial, R = L.R, on = contactOf(G), ok = fade(F.now, F.dialOk, 500), bad = fade(F.now, F.bad, 420);
  c.save(); c.translate(L.cx, L.cy); c.fillStyle = DARK; disc(c, 0, 0, R + 9); c.fill();
  const g = c.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R); g.addColorStop(0, '#8c6a34'); g.addColorStop(1, '#3a2a16'); c.fillStyle = g; disc(c, 0, 0, R); c.fill();
  c.rotate((D.a / 40) * TAU); c.strokeStyle = '#f0dcb0'; c.fillStyle = '#f0dcb0'; c.font = `bold ${Math.round(R * 0.17)}px Georgia,serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let k = 0; k < 40; k++) { const big = k % 5 === 0; c.lineWidth = big ? 2 : 1; c.beginPath(); c.moveTo(0, -R + 3); c.lineTo(0, -R + (big ? 14 : 8)); c.stroke(); if (k % 10 === 0) c.fillText(String(k), 0, -R + 25); c.rotate(-TAU / 40); }
  c.restore();
  if (ok > 0 || bad > 0 || (on && G.feel)) { c.globalAlpha = Math.max(ok, bad, on && G.feel ? 0.6 : 0); c.strokeStyle = bad > ok ? BAD : GOLD; c.lineWidth = 4; disc(c, L.cx, L.cy, R + 4); c.stroke(); c.globalAlpha = 1; }
  const iy = L.cy - R - (on ? 1 : 5); c.fillStyle = on && G.feel ? GOLD : '#e8d4a8'; c.beginPath(); c.moveTo(L.cx, iy + 9); c.lineTo(L.cx - 7, iy - 5); c.lineTo(L.cx + 7, iy - 5); c.fill();
  c.fillStyle = '#1c150e'; disc(c, L.cx, L.cy, R * 0.36); c.fill(); c.strokeStyle = '#6a5230'; c.lineWidth = 2; c.stroke();
  const r = R * 0.2, a1 = D.dir > 0 ? 0.9 : Math.PI - 0.9, tx = L.cx + Math.cos(a1) * r, ty = L.cy + Math.sin(a1) * r, sg = D.dir > 0 ? 1 : -1; // le sens où tourner
  c.strokeStyle = GOLD; c.lineWidth = 3; c.beginPath(); c.arc(L.cx, L.cy, r, D.dir > 0 ? -2.3 : Math.PI + 2.3, a1, D.dir < 0); c.stroke();
  c.fillStyle = GOLD; c.beginPath(); c.moveTo(tx - 7 * sg, ty + 2); c.lineTo(tx + 5 * sg, ty - 3); c.lineTo(tx + 1 * sg, ty + 9); c.fill();
  for (let q = 0; q < D.T.length; q++) { c.fillStyle = q < D.j || G.done === 1 ? GOLD : '#3a2a16'; disc(c, L.cx + (q - (D.T.length - 1) / 2) * 16, L.cy + R * 0.66, 4.5); c.fill(); c.strokeStyle = '#f0dcb0'; c.lineWidth = 1; c.stroke(); }
}

function glyph(c, g, x, y, r, col) { c.strokeStyle = col; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); for (let k = 0; k < g.length; k += 4) { c.moveTo(x + g[k] * r, y + g[k + 1] * r); c.lineTo(x + g[k + 2] * r, y + g[k + 3] * r); } c.stroke(); c.lineCap = 'butt'; }
function seal(c, G, L, F) { // le sceau : les runes s'éclairent tour à tour, puis sous le doigt ; au cœur, où l'on en est
  const R = L.R, rr = Math.min(R * 0.27, R * 0.8 * Math.sin(Math.PI / G.n) * 0.84), bad = fade(F.now, F.bad, 520), fl = fade(F.now, F.flash, 520), n = G.seq.length;
  c.strokeStyle = '#3b5878'; c.lineWidth = 1.5; disc(c, L.cx, L.cy, R * 0.8); c.stroke();
  for (let j = 0; j < G.n; j++) {
    const [x, y] = L.rune(j), lit = Math.max(G.lit === j ? 1 : 0, fade(F.now, F.ok && F.ok[j], 380));
    c.fillStyle = lit > 0 ? `rgba(170,225,255,${(0.25 + 0.75 * lit).toFixed(2)})` : '#141c28'; disc(c, x, y, rr); c.fill(); c.strokeStyle = lit > 0 ? '#e8f8ff' : '#4d6f94'; c.lineWidth = 2; c.stroke();
    glyph(c, GLY[j % GLY.length], x, y, rr * 0.5, lit > 0.4 ? '#0c1826' : '#8fb4d8');
  }
  c.fillStyle = bad > 0 ? `rgba(224,85,58,${(0.3 + 0.7 * bad).toFixed(2)})` : fl > 0 ? `rgba(200,235,255,${(0.3 + 0.7 * fl).toFixed(2)})` : G.done === 1 ? GOLD : '#1b2738';
  disc(c, L.cx, L.cy, R * 0.27); c.fill(); c.strokeStyle = '#6f95be'; c.lineWidth = 2; c.stroke();
  for (let k = 0; k < n; k++) { c.fillStyle = G.phase === 1 && k < G.set ? GOLD : '#3d566f'; disc(c, L.cx + (k - (n - 1) / 2) * 9, L.cy, 3); c.fill(); }
}

// Dessine la partie G sur le contexte 2D c (W x H unités de dessin).
export function drawPick(c, G, W, H, F) {
  plate(c, W, H); const L = pickLayout(G, W, H);
  if (G.k === 'seal') seal(c, G, L, F); else if (G.k === 'strong' && G.phase === 1) dial(c, G, L, F); else columns(c, G, L, F);
  if (G.dark && G.k !== 'seal') { const g = c.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, W * 0.62); g.addColorStop(0, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,.88)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } // à tâtons
  if (G.done) { c.fillStyle = G.done === 1 ? 'rgba(246,210,104,.18)' : 'rgba(224,85,58,.24)'; c.fillRect(0, 0, W, H); }
}
