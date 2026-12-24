// www/src/settle_farm.js — Motif « ferme » (pur : settle_grid.js + settle_land.js). Les champs ne sont plus rangés à égale
// distance autour du bourg : chaque ferme cherche, entre les routes, la terre que le pays lui donne (plate, sèche, grasse ;
// ni roche, ni tourbe, ni eau) et prend une forme tirée par la graine :
//   strip  la pièce de labour classique, maison et meule côté bourg, clôture côté campagne
//   long   lanières étroites et profondes (deux pièces jumelles séparées par un chemin d'exploitation)
//   court  ferme à cour : maison, meule et cour de terre battue, la pièce derrière
// Partout, la fermette ouvre sur une petite cour d'où part son sentier, jamais sur les sillons.
// Contrat pour les voisins : t.farms[] = { x, y, a, w, dp, house, hay, path, form, twin } ; la clôture (trois côtés, ouverte vers la
// maison et la meule) est un tracé de t.fences (fence_line.js), ajusté aux chemins une fois tout posé.
import { TC, hf, put, at, freeRect, fillRect, track } from './settle_grid.js';
import { bestSpot, bank } from './settle_land.js';
import { fenceRun } from './fence_line.js';
import { pathFrom } from './settle_path.js';

const TAU = Math.PI * 2, off = (a, b) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI);
const FORMS = ['strip', 'long', 'court'];
function hedge(t, cx, cy, dx, dy, w, dp) { // clôture en U autour de la pièce : fond et flancs, le côté de la ferme reste ouvert
  const P = (v, u) => [cx + dx * v - dy * u, cy + dy * v + dx * u], W = w / 2 + 0.6, D = dp / 2 + 0.6;
  return fenceRun(t, [P(-dp / 2, -W), P(D, -W), P(D, W), P(-dp / 2, W)]);
}

function room(cx, cy, dx, dy, w, dp) { // la pièce tient-elle entière sur un sol libre (ni rue, ni parcelle, ni autre champ, ni lit du fleuve) ?
  const far = bank.clear(cx, cy, Math.hypot(w, dp) / 2, 1.5);
  for (let v = -dp / 2; v <= dp / 2; v += 0.5) for (let u = -w / 2; u <= w / 2; u += 0.5) { const x = cx + dx * v - dy * u, y = cy + dy * v + dx * u; if (at(x, y) > TC.CLEAR || (!far && bank(x, y) < 1.5)) return false; }
  return true;
}

function yard(fm) { // petite cour de ferme devant le seuil, prise sur le bord du labour (jamais sur les 3 x 3 cases cultivées du milieu : job_world.js) ; rend la case du seuil, d'où part le sentier
  const h = fm.house, c = Math.sin(h.rot), s = Math.cos(h.rot), [dx, dy] = Math.abs(c) > Math.abs(s) ? [Math.sign(c), 0] : [0, Math.sign(s)];
  for (let b = 2; b <= 3; b++) for (let u = -1; u <= 1; u++) {
    const x = h.x + dx * b + dy * u, y = h.y + dy * b - dx * u;
    if (at(x, y) <= TC.FARM && Math.max(Math.abs(x - Math.round(fm.x)), Math.abs(y - Math.round(fm.y))) > 1) put(x, y, TC.YARD);
  }
  fm.door = [h.x + dx * 2, h.y + dy * 2]; return fm.door;
}

export function farms(t, st, k) { // champs labourés entre les routes, ferme + meule côté bourg, clôture côté campagne, chemin vers la porte
  const used = [];
  for (let f = 0; f < k.farms; f++) {
    const form = FORMS[Math.floor(hf(t.id, f, 23) * 3)], long = form === 'long';
    const w = long ? 4 + Math.floor(hf(t.id, f, 21) * 2) : 5 + Math.floor(hf(t.id, f, 21) * 4), dp = long ? 7 + Math.floor(hf(t.id, f, 22) * 3) : 4 + Math.floor(hf(t.id, f, 22) * 3);
    const c = [], base = t.r + 4 + dp / 2 + (k.wall ? 3 : 0);
    for (let i = 0; i < 28; i++) { // tour d'horizon : loin des routes et des fermes déjà posées, proche du bourg de préférence
      const a = i * TAU / 28 + hf(t.id, 29) * 0.22; if (st.some((s) => s.road && off(a, s.a) < 0.24)) continue;
      for (let j = 0; j < 3; j++) {
        const d = base + j * (dp / 2 + 2.5), dx = Math.cos(a), dy = Math.sin(a), cx = t.x + dx * d, cy = t.y + dy * d;
        if (room(cx, cy, dx, dy, w, dp)) c.push({ x: cx, y: cy, a, pen: j * 0.9 + (used.some((q) => off(a, q) < 0.5) ? 1.2 : 0) });
      }
    }
    const b = bestSpot('field', c, Math.max(w, dp) / 2, t.id * 8 + f); if (!b) continue;
    const a = b.a, dx = Math.cos(a), dy = Math.sin(a), cx = b.x, cy = b.y; used.push(a);
    for (let v = -dp / 2; v <= dp / 2; v += 0.5) for (let u = -w / 2; u <= w / 2; u += 0.5) put(cx + dx * v - dy * u, cy + dy * v + dx * u, TC.FARM);
    const fm = { x: cx, y: cy, a, w, dp, house: null, form };
    const hx = Math.round(cx - dx * (dp / 2 + 2.2) + dy * (w / 2 - 1)), hy = Math.round(cy - dy * (dp / 2 + 2.2) - dx * (w / 2 - 1));
    if (freeRect(hx, hy, 1)) { fillRect(hx, hy, 1, TC.LOT); fm.house = { x: hx, y: hy, rot: Math.atan2(dx, dy) }; }
    hedge(t, cx, cy, dx, dy, w, dp);
    fm.hay = [cx - dx * (dp / 2 + 1) - dy * (-w / 2 + 1), cy - dy * (dp / 2 + 1) + dx * (-w / 2 + 1)];
    if (long) { // pièce jumelle : seconde lanière de l'autre côté d'un chemin d'exploitation
      const sd = hf(t.id, f, 24) < 0.5 ? 1 : -1, ox = -dy * sd * (w + 1.5), oy = dx * sd * (w + 1.5);
      if (room(cx + ox, cy + oy, dx, dy, w, dp)) { for (let v = -dp / 2; v <= dp / 2; v += 0.5) for (let u = -w / 2; u <= w / 2; u += 0.5) put(cx + ox + dx * v - dy * u, cy + oy + dy * v + dx * u, TC.FARM); fm.twin = [cx + ox, cy + oy]; hedge(t, cx + ox, cy + oy, dx, dy, w, dp); }
    } else if (form === 'court' && fm.house) { // cour de ferme devant la maison
      const yx = fm.house.x - dx * 2.4, yy = fm.house.y - dy * 2.4;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (at(yx + u, yy + v) <= TC.TOWN) put(yx + u, yy + v, TC.YARD);
      fm.court = [yx, yy];
    }
    let g = null, gd = 1e9; // chemin de terre : ferme -> porte ou bout de rue le plus proche, en contournant l'enceinte
    for (const s of st) { if (k.wall && !s.road) continue; const e = t.gates.find((q) => q.a === s.a) || { x: s.end[0], y: s.end[1] }, d = Math.hypot(e.x - fm.hay[0], e.y - fm.hay[1]); if (d < gd) { gd = d; g = e; } }
    if (g) {
      const mx = (g.x + fm.hay[0]) / 2 - t.x, my = (g.y + fm.hay[1]) / 2 - t.y, ml = Math.hypot(mx, my) || 1, R = Math.max(ml, t.r + 2.5);
      const wx = t.x + mx / ml * R, wy = t.y + my / ml * R;
      const hx = fm.hay[0] - dx, hy = fm.hay[1] - dy; fm.path = [Math.round(hx), Math.round(hy)];
      pathFrom.ask(t, hx, hy, { k: 'farm', open: () => fm.house && yard(fm), done: (P) => { if (P) fm.path = P; } }, () => { track(hx, hy, wx, wy, t.id * 9 + f); track(wx, wy, g.x, g.y, t.id * 9 + f + 1); });
    }
    t.farms.push(fm);
  }
}
