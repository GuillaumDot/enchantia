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

// Le blé que porte la ferme fm : cases encore en labour dans la moitié semée et la pièce jumelle (mêmes cases que farm_crop.farmCrops).
const each = (fm, f) => { const dx = Math.cos(fm.a), dy = Math.sin(fm.a), W = fm.w / 2 - 0.3, D = fm.dp / 2 - 0.3, S = new Set(), go = (cx, cy, v0) => { for (let v = v0; v <= D; v += 0.5) for (let u = -W; u <= W; u += 0.5) { const x = Math.round(cx + dx * v - dy * u), y = Math.round(cy + dy * v + dx * u), q = x * 8192 + y; if (!S.has(q)) { S.add(q); f(x, y); } } }; go(fm.x, fm.y, 0.8); if (fm.twin) go(fm.twin[0], fm.twin[1], -D); };
const wheat = (fm) => { let n = 0, all = 0; each(fm, (x, y) => { all++; if (at(x, y) === TC.FARM) n++; }); return { n, all }; };
const plough = (cx, cy, dx, dy, w, dp, f) => { for (let v = -dp / 2; v <= dp / 2; v += 0.5) for (let u = -w / 2; u <= w / 2; u += 0.5) f(cx + dx * v - dy * u, cy + dy * v + dx * u); };

export function farms(t, st, k) { // champs labourés entre les routes, ferme + meule côté bourg, clôture côté campagne, chemin vers la porte
  const used = []; WAS.set(t, { st, k });
  for (let f = 0; f < k.farms; f++) { const fm = lay(t, st, k, f, used); if (fm) t.farms.push(fm); }
}
const WAS = new Map(); // rues et réglages du bourg, gardés pour farms.mend

// Les routes sont tracées après les champs : une ferme dont la chaussée a pris le blé se refait ailleurs, entre les routes telles qu'elles sont.
farms.mend = (towns) => {
  let n = 0; for (const t of towns) t.farms.forEach((fm) => {
    const q = wheat(fm); if (q.n >= Math.max(7, q.all * 0.45)) return;
    const w = WAS.get(t), used = t.farms.filter((o) => o !== fm).map((o) => o.a), lift = (x, y) => { if (at(x, y) === TC.FARM) put.clear(x, y, TC.CLEAR); }, old = { ...fm }, dx = Math.cos(fm.a), dy = Math.sin(fm.a);
    const spot = seek(t, w.st, w.k, fm.f, used) || seek(t, w.st, w.k, fm.f, used, 8); if (!spot) return; // au besoin plus loin du bourg ; nulle part ailleurs : elle garde ce qui lui reste
    plough(old.x, old.y, dx, dy, old.w, old.dp, lift); if (old.twin) plough(old.twin[0], old.twin[1], dx, dy, old.w, old.dp, lift);
    if (old.house) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(old.house.x + i, old.house.y + j) === TC.LOT) put.clear(old.house.x + i, old.house.y + j, TC.CLEAR);
    if (old.court) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(old.court[0] + i, old.court[1] + j) === TC.YARD) put.clear(old.court[0] + i, old.court[1] + j, TC.CLEAR);
    t.fences = t.fences.filter((r) => !old.hedges.includes(r)); t.ask = t.ask.filter((a) => a.fm !== fm);
    for (const key in fm) delete fm[key]; Object.assign(fm, lay(t, w.st, w.k, old.f, used, spot, fm)); n++;
  }); return n;
};

function seek(t, st, k, f, used, rings = 3) { // tour d'horizon : loin des routes et des fermes déjà posées, proche du bourg de préférence
  const { w, dp } = sizeOf(t, f), c = [], base = t.r + 4 + dp / 2 + (k.wall ? 3 : 0);
  for (let i = 0; i < 28; i++) {
    const a = i * TAU / 28 + hf(t.id, 29) * 0.22; if (st.some((s) => s.road && off(a, s.a) < 0.24)) continue;
    for (let j = 0; j < rings; j++) {
      const d = base + j * (dp / 2 + 2.5), dx = Math.cos(a), dy = Math.sin(a), cx = t.x + dx * d, cy = t.y + dy * d;
      if (room(cx, cy, dx, dy, w, dp)) c.push({ x: cx, y: cy, a, pen: j * 0.9 + (used.some((q) => off(a, q) < 0.5) ? 1.2 : 0) });
    }
  }
  return bestSpot('field', c, Math.max(w, dp) / 2, t.id * 8 + f);
}
const sizeOf = (t, f) => { const form = FORMS[Math.floor(hf(t.id, f, 23) * 3)], long = form === 'long'; return { form, long, w: long ? 4 + Math.floor(hf(t.id, f, 21) * 2) : 5 + Math.floor(hf(t.id, f, 21) * 4), dp: long ? 7 + Math.floor(hf(t.id, f, 22) * 3) : 4 + Math.floor(hf(t.id, f, 22) * 3) }; };

function lay(t, st, k, f, used, spot = null, keep = {}) { // la ferme n° f, posée dans son meilleur coin (ou en spot) ; keep : l'objet à remplir
  const { form, long, w, dp } = sizeOf(t, f), b = spot || seek(t, st, k, f, used); if (!b) return null;
  const a = b.a, dx = Math.cos(a), dy = Math.sin(a), cx = b.x, cy = b.y, till = (x, y) => put(x, y, TC.FARM); used.push(a);
  plough(cx, cy, dx, dy, w, dp, till);
  const fm = Object.assign(keep, { x: cx, y: cy, a, w, dp, house: null, form, f });
  const hx = Math.round(cx - dx * (dp / 2 + 2.2) + dy * (w / 2 - 1)), hy = Math.round(cy - dy * (dp / 2 + 2.2) - dx * (w / 2 - 1));
  if (freeRect(hx, hy, 1)) { fillRect(hx, hy, 1, TC.LOT); fm.house = { x: hx, y: hy, rot: Math.atan2(dx, dy) }; }
  fm.hedges = [hedge(t, cx, cy, dx, dy, w, dp)];
  fm.hay = [cx - dx * (dp / 2 + 1) - dy * (-w / 2 + 1), cy - dy * (dp / 2 + 1) + dx * (-w / 2 + 1)];
  if (long) { // pièce jumelle : seconde lanière de l'autre côté d'un chemin d'exploitation
    const sd = hf(t.id, f, 24) < 0.5 ? 1 : -1, ox = -dy * sd * (w + 1.5), oy = dx * sd * (w + 1.5);
    if (room(cx + ox, cy + oy, dx, dy, w, dp)) { plough(cx + ox, cy + oy, dx, dy, w, dp, till); fm.twin = [cx + ox, cy + oy]; fm.hedges.push(hedge(t, cx + ox, cy + oy, dx, dy, w, dp)); }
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
    pathFrom.ask(t, hx, hy, { k: 'farm', fm, open: () => fm.house && yard(fm), done: (P) => { if (P) fm.path = P; } }, () => { track(hx, hy, wx, wy, t.id * 9 + f); track(wx, wy, g.x, g.y, t.id * 9 + f + 1); });
  }
  return fm;
}
