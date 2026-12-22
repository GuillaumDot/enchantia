// www/src/farm_crop.js — Le blé des fermes, vu dans les champs (pur, 0 DOM/Three/aléa). L'économie fait déjà pousser chaque champ de chaque
// bourg (economy.townOf(s).f : 0 semé, 100 moissonné, gelé l'hiver, freiné par la sécheresse) ; ici, où ce blé se dresse et à quoi il
// ressemble. Rien n'est sauvegardé : les cases viennent du tracé de la ferme (settle_farm.js), la pousse vient de l'économie.
// Les bêtes de la ferme vivent côté maison : le blé prend l'autre moitié de la pièce, et toute la pièce jumelle.
import { hash2D } from './state.js';
import { setCell } from './grid.js';
import { SETTLEMENTS, townCell, TC } from './settlement.js';
import { townOf } from './economy.js';
import { fieldLook } from './elem_look.js';

let LIST = null; // fixe pour une graine : fait au premier usage

function cells(F, cx, cy, v0, out) { // cases de labour entre v0 et le fond de la pièce, à l'écart de la clôture
  const dx = Math.cos(F.a), dy = Math.sin(F.a), W = F.w / 2 - 0.3, D = F.dp / 2 - 0.3;
  for (let v = v0; v <= D; v += 0.5) for (let u = -W; u <= W; u += 0.5) {
    const x = Math.round(cx + dx * v - dy * u), y = Math.round(cy + dy * v + dx * u), k = x + ',' + y;
    if (out.seen.has(k) || townCell(x, y) !== TC.FARM) continue;
    out.seen.add(k); out.push([x, y]);
  }
}

// Champs semés de l'île : [{ t (bourg), i (rang de la ferme), x, y, a (sens des sillons), cells: [[x, y], …] }].
export function farmCrops() {
  if (LIST) return LIST;
  LIST = [];
  for (const T of SETTLEMENTS) (T.farms || []).forEach((F, i) => {
    const c = []; c.seen = new Set(); cells(F, F.x, F.y, 0.8, c); if (F.twin) cells(F, F.twin[0], F.twin[1], -F.dp / 2 + 0.3, c);
    if (c.length) LIST.push({ t: T.id, i, x: F.x, y: F.y, a: F.a, cells: c });
  });
  return LIST;
}

// Pousse du champ C, 0 (terre nue) à 1 (à moissonner).
export function cropStage(s, C) {
  const t = townOf(s, C.t); return !t || !t.f || s.season === 1 ? 0 : Math.max(0, Math.min(1, (t.f[C.i] || 0) / 100));
}

// Une partie v22.3 à v22.5 gardait neuf parcelles par ferme dans s.fields : elles ne servent plus, celles du héros restent.
export function sweepOldFields(s) {
  if (!s.w || !s.w.jwInit) return 0; delete s.w.jwInit; const n = s.fields.length, at = new Set();
  for (const T of SETTLEMENTS) for (const F of T.farms || []) for (let k = 0; k < 9; k++) at.add((Math.round(F.x) + k % 3 - 1) + ',' + (Math.round(F.y) + (k / 3 | 0) - 1));
  s.fields = s.fields.filter((f) => !at.has(f.x + ',' + f.y)); for (const k of at) { const [x, y] = k.split(','); setCell.tidy(s.grid, +x, +y); }
  return n - s.fields.length;
}

// Modèle de la case k du champ C, '' en terre nue : tous les épis ne sortent pas le même jour (± 6 %).
export function cropLook(s, C, k, st = cropStage(s, C)) {
  if (st <= 0) return '';
  const h = (hash2D(C.cells[k][0], C.cells[k][1], (s.seed | 0) ^ 0x3b1e) >>> 0) % 13;
  return fieldLook({ crop: 0, stage: Math.max(0.01, Math.min(1, st + (h - 6) / 100)) });
}
