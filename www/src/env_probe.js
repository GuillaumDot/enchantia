// www/src/env_probe.js — Où le corps peut toucher le décor (pur : 0 Three, 0 DOM, 0 aléa). Le monde est en cases de 2 m ; un mur, une
// façade, un rempart sont des cases pleines dont les voisines le sont aussi : on touche leur face. Un tonneau, un poteau, une tombe,
// un arbre sont des cases isolées : on touche un tronc d'environ 0,4 m de rayon au centre. Sert à env_touch.js : la main qui se
// rattrape au mur quand on est bousculé, l'épaule ou le dos contre la façade, les avant-bras sur la barrière.

export const PROBE = { post: 0.4, fence: /fence|rail|stall/ };
const pt = { x: 0, z: 0, d: 0, nx: 0, nz: 0, wall: false, cx: 0, cy: 0 };

// solid(cx, cy) : case de décor pleine ? (x, z) en mètres ; CM : côté d'une case ; reach : distance maximale. Rend le point de la
// surface le plus proche { x, z, d (distance), nx, nz (normale vers le corps), wall (face de mur ou poteau), cx, cy } ou null.
// dirx, dirz (facultatifs) : seuls les points dans ce demi-plan (devant cette direction) comptent.
export function touchPoint(solid, x, z, CM, reach, dirx, dirz, out = pt) {
  const cx = Math.round(x / CM), cy = Math.round(z / CM), h = CM / 2; let best = reach, hit = false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cx + dx, gy = cy + dy; if (!solid(gx, gy)) continue;
    let n = 0; for (let k = 0; k < 4; k++) if (solid(gx + (k === 0) - (k === 1), gy + (k === 2) - (k === 3))) n++;
    const ox = gx * CM, oz = gy * CM, wall = n >= 1; let px, pz;
    if (wall) { px = Math.max(ox - h, Math.min(ox + h, x)); pz = Math.max(oz - h, Math.min(oz + h, z)); } // face (ou arête) du bloc
    else { const l = Math.hypot(x - ox, z - oz) || 1; px = ox + ((x - ox) / l) * PROBE.post; pz = oz + ((z - oz) / l) * PROBE.post; } // tronc
    const d = Math.hypot(x - px, z - pz);
    if (d >= best || d < 1e-4) continue;
    if (dirx !== undefined && (px - x) * dirx + (pz - z) * dirz < d * 0.5) continue; // hors du cône de 60° devant la direction
    best = d; hit = true; out.x = px; out.z = pz; out.d = d; out.nx = (x - px) / d; out.nz = (z - pz) / d; out.wall = wall; out.cx = gx; out.cy = gy;
  }
  return hit ? out : null;
}

// Posture d'appui selon d'où vient le décor, vu du corps tourné de « yaw » (0 = +z) : dans le dos -> adossé, de côté -> l'épaule,
// devant un poteau ou une barrière -> accoudé ; devant un mur -> null (on ne s'appuie pas le nez contre la pierre).
export function leanOf(p, yaw) {
  if (!p) return null;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), tx = -p.nx, tz = -p.nz, fwd = fx * tx + fz * tz, side = fz * tx - fx * tz; // side > 0 : à gauche du corps (+x local)
  if (fwd < -0.6) return 'lean_back';
  if (Math.abs(side) > 0.7) return side > 0 ? 'lean_side' : 'lean_side_r';
  if (fwd > 0.6 && !p.wall) return 'lean_rail';
  return null;
}

// Où se tenir pour la posture « clip » contre le point p (le corps recule ou avance jusqu'à la bonne distance de la surface).
const GAP = { lean_back: 0.3, lean_side: 0.34, lean_side_r: 0.34, lean_rail: 0.5 };
export function leanSpot(p, clip) { const g = GAP[clip] || 0.4; return { x: p.x + p.nx * g, z: p.z + p.nz * g }; }
