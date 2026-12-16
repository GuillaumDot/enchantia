// www/src/ui_wanted.js — Le portrait de l'avis de recherche, tracé à l'encre d'après le signalement des témoins (wanted.sigOf) : tête,
// coiffure et teinte des cheveux, barbe, capuche ou casque, épaules (vêtement, armure, cape), cicatrice. Ce que les témoins n'ont pas vu
// (cheveux sous la capuche) n'est pas dessiné. Un illettré lit le portrait aussi bien qu'un clerc : c'est fait pour.
const INK = '#2a1a0c', TINT = ['#1a1410', '#4a2e18', '#6a4a26', '#c8a050', '#a8401c', '#8a8680'], CLOTH = ['#2a2420', '#6a4426', '#8a2418', '#3a5a2a', '#2a3a6a', '#c8b48a', '#6a6a66'];
const COVER = new Set([1, 2]), HELM = new Set([3, 4, 5, 6, 7]);

// Trace le portrait du signalement g (11 entiers) sur le canevas cv (dessiné à sa taille ; 120 x 140 conseillé).
export function drawWanted(cv, g) {
  const c = cv.getContext && cv.getContext('2d'); if (!c || !g) return false;
  const [sex, st, ti, be, hd, wr, co, cl, wp, fc, tall] = g, W = cv.width, H = cv.height, cx = W / 2, hy = H * 0.4, hr = W * 0.2 * (tall === 2 ? 1.04 : tall === 0 ? 0.95 : 1);
  c.clearRect(0, 0, W, H); c.lineCap = 'round'; c.lineJoin = 'round';
  const line = (w, col = INK) => { c.lineWidth = w; c.strokeStyle = col; c.stroke(); }, fill = (col, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.fill(); c.globalAlpha = 1; };
  // épaules : cape d'abord, puis le vêtement ; l'armure se voit aux épaulières
  if (cl) { c.beginPath(); c.moveTo(cx - W * 0.46, H); c.quadraticCurveTo(cx - W * 0.42, hy + hr * 1.3, cx, hy + hr * 1.15); c.quadraticCurveTo(cx + W * 0.42, hy + hr * 1.3, cx + W * 0.46, H); fill(CLOTH[cl - 1] || INK, 0.35); line(1.6); }
  c.beginPath(); c.moveTo(cx - W * 0.38, H); c.quadraticCurveTo(cx - W * 0.36, hy + hr * 1.45, cx - hr * 0.45, hy + hr * 1.2); c.lineTo(cx + hr * 0.45, hy + hr * 1.2);
  c.quadraticCurveTo(cx + W * 0.36, hy + hr * 1.45, cx + W * 0.38, H); fill(wr >= 6 ? '#7a7a78' : CLOTH[co] || INK, wr >= 6 ? 0.45 : 0.3); line(1.8);
  if (wr >= 6) for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(cx + sd * W * 0.27, hy + hr * 1.62, W * 0.11, H * 0.05, sd * 0.3, 0, Math.PI * 2); fill('#9a9a98', 0.5); line(1.4); }
  if (wr === 7) for (let y = hy + hr * 1.5; y < H; y += 5) { c.beginPath(); c.moveTo(cx - W * 0.2, y); c.lineTo(cx + W * 0.2, y); line(0.5, '#4a4a48'); } // mailles
  c.beginPath(); c.moveTo(cx - hr * 0.35, hy + hr * 0.8); c.lineTo(cx - hr * 0.38, hy + hr * 1.25); c.moveTo(cx + hr * 0.35, hy + hr * 0.8); c.lineTo(cx + hr * 0.38, hy + hr * 1.25); line(1.6); // cou
  // cheveux longs derrière la tête (cachés sous capuche ou casque)
  const hidden = COVER.has(hd) || HELM.has(hd), hc = TINT[ti] || INK;
  if (!hidden && (st === 1 || st === 5)) { c.beginPath(); c.ellipse(cx, hy + hr * 0.5, hr * 1.18, hr * 1.35, 0, Math.PI * 1.05, Math.PI * 1.95, true); fill(hc, 0.55); line(1.2); }
  if (COVER.has(hd)) { c.beginPath(); c.moveTo(cx - hr * 1.35, hy + hr * 1.4); c.quadraticCurveTo(cx - hr * 1.5, hy - hr * 1.6, cx, hy - hr * 1.55); c.quadraticCurveTo(cx + hr * 1.5, hy - hr * 1.6, cx + hr * 1.35, hy + hr * 1.4); fill(CLOTH[co] || INK, 0.5); line(2); }
  // visage
  c.beginPath(); c.ellipse(cx, hy, hr * (sex ? 0.86 : 0.92), hr * 1.08, 0, 0, Math.PI * 2); fill('#e8d0a8', 0.9); line(1.8);
  if (COVER.has(hd)) { c.beginPath(); c.ellipse(cx, hy - hr * 0.45, hr * 0.95, hr * 0.7, 0, Math.PI, 0); fill('#1a1008', 0.55); } // l'ombre du capuchon mange le haut du visage
  const ey = hy - hr * 0.1; // yeux, sourcils, nez, bouche
  for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(cx + sd * hr * 0.36, ey, hr * 0.12, hr * 0.07, 0, 0, Math.PI * 2); fill(INK); c.beginPath(); c.moveTo(cx + sd * hr * 0.18, ey - hr * 0.2); c.lineTo(cx + sd * hr * 0.55, ey - hr * (sex ? 0.24 : 0.2)); line(sex ? 1.2 : 2); }
  c.beginPath(); c.moveTo(cx, ey + hr * 0.05); c.lineTo(cx - hr * 0.1, ey + hr * 0.42); c.lineTo(cx + hr * 0.06, ey + hr * 0.45); line(1.2);
  c.beginPath(); c.moveTo(cx - hr * 0.24, hy + hr * 0.62); c.quadraticCurveTo(cx, hy + hr * (sex ? 0.72 : 0.66), cx + hr * 0.24, hy + hr * 0.62); line(1.4);
  // barbe
  if (!COVER.has(hd) && be) {
    c.beginPath();
    if (be === 3) { c.moveTo(cx - hr * 0.36, hy + hr * 0.55); c.quadraticCurveTo(cx, hy + hr * 0.38, cx + hr * 0.36, hy + hr * 0.55); line(3, hc); }
    else { const d = be === 1 ? 1.55 : be === 4 ? 1.35 : 1.25, w = be === 4 ? 0.3 : 0.85; c.moveTo(cx - hr * w, hy + hr * 0.3); c.quadraticCurveTo(cx - hr * w * 0.8, hy + hr * d, cx, hy + hr * d); c.quadraticCurveTo(cx + hr * w * 0.8, hy + hr * d, cx + hr * w, hy + hr * 0.3);
      if (be !== 4) c.quadraticCurveTo(cx, hy + hr * 0.85, cx - hr * w, hy + hr * 0.3); fill(hc, 0.75); line(1.2); }
  }
  // coiffure ou couvre-chef
  if (HELM.has(hd)) { c.beginPath(); c.ellipse(cx, hy - hr * 0.3, hr * 1.02, hr * 0.92, 0, Math.PI, 0); c.lineTo(cx - hr * 1.02, hy - hr * 0.3); fill('#8a8a86', 0.7); line(2);
    if (hd === 4) { c.beginPath(); c.moveTo(cx, hy - hr * 0.3); c.lineTo(cx, hy + hr * 0.25); line(3); }
    if (hd === 5) for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(cx + sd * hr * 0.8, hy - hr * 0.8); c.quadraticCurveTo(cx + sd * hr * 1.6, hy - hr * 1.2, cx + sd * hr * 1.3, hy - hr * 1.9); line(3); } }
  else if (!COVER.has(hd)) {
    if (st !== 6) { c.beginPath(); c.ellipse(cx, hy - hr * 0.55, hr * 0.98, hr * 0.62, 0, Math.PI * 1.02, Math.PI * 1.98); c.quadraticCurveTo(cx, hy - hr * (st === 5 ? 0.2 : 0.55), cx - hr * 0.96, hy - hr * 0.45); fill(hc, 0.8); line(1.2); }
    if (st === 5) for (let k = -4; k <= 4; k++) { c.beginPath(); c.moveTo(cx + k * hr * 0.22, hy - hr * 1.05); c.lineTo(cx + k * hr * 0.28, hy - hr * 1.35); line(1.4, hc); }
    if (st === 3 || st === 4) { c.beginPath(); c.arc(cx, hy - hr * (st === 4 ? 1.3 : 1.1), hr * 0.28, 0, Math.PI * 2); fill(hc, 0.85); line(1.2); }
    if (st === 2) { c.beginPath(); c.moveTo(cx + hr * 0.8, hy - hr * 0.4); c.quadraticCurveTo(cx + hr * 1.3, hy + hr * 0.4, cx + hr * 1.05, hy + hr * 1.1); line(4, hc); }
    if (hd >= 8) { c.beginPath(); c.ellipse(cx, hy - hr * 0.8, hr * (hd === 9 ? 1.5 : 1.0), hr * 0.35, 0, Math.PI, 0); fill(hd === 10 ? '#c8a040' : '#6a4a2a', 0.6); line(1.4); }
  }
  if (fc && !COVER.has(hd)) { c.beginPath(); c.moveTo(cx + hr * 0.2, ey - hr * 0.35); c.lineTo(cx + hr * 0.6, ey + hr * 0.45); line(1.6, '#7a1a10'); for (let k = 0; k < 3; k++) { const t = 0.25 + k * 0.25, x = cx + hr * (0.2 + 0.4 * t), y = ey + hr * (-0.35 + 0.8 * t); c.beginPath(); c.moveTo(x - 3, y + 2); c.lineTo(x + 3, y - 2); line(1, '#7a1a10'); } }
  if (wp) { c.beginPath(); c.moveTo(W * 0.9, H * 0.98); c.lineTo(W * 0.96, H * 0.5); line(2.4); } // la garde d'une arme dépasse de l'épaule
  return true;
}
