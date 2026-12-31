// www/src/win_light.js — Les fenêtres qui veillent éclairent le sol devant elles (pur : 0 DOM/Three/aléa, cœur headless)
// Le shader des vitres (gfx_decor_tex.glow) allume 6 façades sur 10 ; la même règle, refaite ici (flame_light pickGlows.facade), dit
// lesquelles, et chaque fenêtre allumée du rez-de-chaussée devient une source de la lumière légère (ctx.glows, gfx_fire) : une flaque
// chaude et douce au pied du mur, sur le sol et sur qui passe, plus large sous une grande baie. Une façade éteinte n'éclaire jamais.
// Réglages : FLAME.win. Branché dans gfx_town.batch (toutes les maisons à vitres sont posées par lots).
import { FLAME, pickGlows } from './flame_light.js';
const PANES = new WeakMap(), GLASS = 17; // 17 : la matière « vitre » de _surf (scripts/decor/kit.mjs)
const touch = (a, b, g) => a.nx * b.nx + a.nz * b.nz > 0.9 && a.x0 < b.x1 + g && b.x0 < a.x1 + g && a.y0 < b.y1 + g && b.y0 < a.y1 + g && a.z0 < b.z1 + g && b.z0 < a.z1 + g;
const join = (a, b) => { a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.z0 = Math.min(a.z0, b.z0); a.z1 = Math.max(a.z1, b.z1); };

// Fenêtres d'un modèle, cherchées une fois : [x y z nx nz force] chacune, dans le repère du modèle. Les carreaux d'une même fenêtre
// (séparés par un meneau) n'en font qu'une ; lucarnes de toit et fenêtres d'étage ne comptent pas. La source est derrière la vitre.
export function panesOf(geo) {
  let out = PANES.get(geo); if (out) return out;
  const S = geo.getAttribute('_surf'), P = geo.getAttribute('position'), N = geo.getAttribute('normal'), W = FLAME.win, cl = [];
  const I = geo.index, nt = S && P && N ? (I ? I.count : S.count) / 3 | 0 : 0;
  for (let t = 0; t < nt; t++) { // par triangle de vitre : un carreau n'a de sommets qu'à ses coins
    const i = I ? I.getX(t * 3) : t * 3; if (S.getX(i) !== GLASS || S.getY(i) <= 2 || Math.abs(N.getY(i)) > 0.3) continue;
    const v = { nx: N.getX(i), nz: N.getZ(i), x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    for (let k = 0; k < 3; k++) { const j = I ? I.getX(t * 3 + k) : t * 3 + k, x = P.getX(j), y = P.getY(j), z = P.getZ(j); join(v, { x0: x, x1: x, y0: y, y1: y, z0: z, z1: z }); }
    const c = cl.find((q) => touch(q, v, W.gap)); if (c) join(c, v); else cl.push(v);
  }
  for (let a = 0; a < cl.length; a++) for (let b = a + 1; b < cl.length; b++) if (touch(cl[a], cl[b], W.gap)) { join(cl[a], cl[b]); cl.splice(b, 1); b = a; } // deux amas qu'un sommet tardif a reliés
  const L = [];
  for (const c of cl) {
    if (c.y0 > W.top) continue; const l = Math.hypot(c.nx, c.nz) || 1, nx = c.nx / l, nz = c.nz / l, area = Math.max(c.x1 - c.x0, c.z1 - c.z0) * (c.y1 - c.y0);
    L.push((c.x0 + c.x1) / 2 - nx * W.back, Math.min((c.y0 + c.y1) / 2, c.y0 + W.sill), (c.z0 + c.z1) / 2 - nz * W.back, nx, nz, Math.min(W.f[2], W.f[0] + W.f[1] * area));
  }
  PANES.set(geo, out = new Float32Array(L)); return out;
}

// Les fenêtres qui veillent d'une pièce posée : e = sa matrice d'instance (16 nombres, celle que lit le shader : son origine est le
// pied de la pièce, sa rotation tourne la façade). put(x, y, z, force) pour chacune, en repère monde. Rend leur nombre.
export function winGlows(geo, e, put) {
  const L = panesOf(geo); let n = 0;
  for (let i = 0; i < L.length; i += 6) {
    const nx = L[i + 3], nz = L[i + 4], wx = e[0] * nx + e[8] * nz, wy = e[1] * nx + e[9] * nz, wz = e[2] * nx + e[10] * nz, l = Math.hypot(wx, wy, wz) || 1;
    if (pickGlows.facade(e[12], e[14], wx / l, wz / l) < FLAME.win.lit) continue; // façade éteinte : pas de lumière
    const x = L[i], y = L[i + 1], z = L[i + 2]; put(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], L[i + 5]); n++;
  }
  return n;
}
winGlows.reach2 = FLAME.far * FLAME.far / FLAME.win.yield; // m² : au-delà, une fenêtre ne compte plus (pickGlows la voit yield fois plus loin) : gfx_fire ne la ramasse pas
