// www/src/bumps.js — Ce qui dépasse du sol dans une case où l'on passe (pur : ni rendu, ni page, ni aléa). Un rocher posé sur
// l'herbe, une souche, un tronc couché, un fût de colonne : la case reste libre pour la simulation, mais le corps qui la traverse
// doit l'enjamber, monter dessus ou le contourner. Le rendu (gfx_flora, gfx_feat) inscrit ici chaque bosse qu'il pose, avec sa
// vraie taille ; loco.js (le corps) et foot_plant.js (les pieds) les lisent. Une bosse = une ellipse couchée (centre, cap, demi-axes)
// et un profil : dôme (rocher), rondin (tronc, couché en travers), plateau (souche), ou boîte dure (banc, caisse, étal, charrette d'un
// bourg : gfx_foot.js, au rectangle près de son modèle, foot.js) qu'on ne foule jamais en marchant : on la contourne. Deux registres :
// f (végétation, refait à chaque recentrage de la fenêtre) et g (curiosités et objets des bourgs, gardés tant qu'ils sont là).

export const BUMP = Object.freeze({
  pebble: 0.12, // en dessous : rien que les pieds
  step: 0.55, // jusque-là, on enjambe ou on pose le pied dessus sans s'arrêter
  mantle: 1.35, // jusque-là, le héros (et qui sait grimper) se hisse dessus d'un mouvement ; au-delà on contourne
  clear: 0.34, // m laissés entre le corps et la bosse qu'on contourne (défaut)
  reg: 0.5, // marge d'inscription d'une bosse : le plus gros corps qui la contourne (loco.js borne son rayon à cette marge)
  look: 3.2, // m regardés devant soi
  hard: 50 // hauteur prêtée à une boîte dure : seul qui vise exprès son contact (lim >= hard : u.spot, gfx_contact) s'en approche
});
const SHAPE = { dome: 0, log: 1, deck: 1.5, flat: 2, box: 3, cyl: 4 }; // deck : tablier plat rectangulaire (ponton), on marche dessus
const hi = (e) => (e.sh >= 3 ? BUMP.hard : e.h); // boîte ou cylindre dur : ne s'enjambe pas
// Demi-largeur de l'emprise de e vue le long de la direction (nx, nz) : boîte, cylindre/ellipse, rondin ou disque.
const ext = (e, nx, nz) => (e.sh === 3 || e.sh === 1.5 ? e.ax * Math.abs(nx * e.s + nz * e.c) + e.az * Math.abs(nx * e.c - nz * e.s) : e.sh === 4 ? Math.hypot(e.ax * (nx * e.s + nz * e.c), e.az * (nx * e.c - nz * e.s)) : e.sh === 1 ? e.az : e.r);
const key = (cx, cz) => ((cx & 0xffff) << 16) | (cz & 0xffff);

export function bumpReg() { return { f: new Map(), g: new Map(), n: 0 }; }
// Oublie la végétation (gfx_flora.beginFlora : la fenêtre est refaite) ; src 'g' : une curiosité ou un objet (id) retiré.
export function bumpReset(B, src = 'f', id) {
  if (!B) return;
  if (src === 'f') { B.f.clear(); return; }
  for (const [k, l] of B.g) { const r = l.filter((e) => e.id !== id); if (r.length !== l.length) { if (r.length) B.g.set(k, r); else B.g.delete(k); B.n++; } }
}
// Un bourg quitte la scène (gfx_town.dropTown) : ses boîtes (e.tw) partent d'un coup.
bumpReset.town = (B, tw) => { if (B) for (const [k, l] of B.g) { const r = l.filter((e) => e.tw !== tw); if (r.length !== l.length) { if (r.length) B.g.set(k, r); else B.g.delete(k); B.n++; } } };
// Inscrit une bosse : centre (wx, wz) en m, cap yaw, demi-axes ax (le long du cap) et az (en travers), hauteur h, forme dome | log | flat | box.
export function bumpAdd(B, src, wx, wz, yaw, ax, az, h, shape = 'dome', id = 0) {
  if (!B || !(h > BUMP.pebble * 0.5) || !(ax > 0.05)) return null;
  const sh = SHAPE[shape] || 0, e = { x: wx, z: wz, c: Math.cos(yaw), s: Math.sin(yaw), ax, az: Math.max(0.05, az), h, sh, r: sh === 3 || sh === 1.5 ? Math.hypot(ax, az) : Math.max(ax, az), id };
  const M = src === 'g' ? B.g : B.f, m = e.r + BUMP.reg, x0 = Math.round((wx - m) / 2), x1 = Math.round((wx + m) / 2), z0 = Math.round((wz - m) / 2), z1 = Math.round((wz + m) / 2); // marge du corps qui frôle
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) { const k = key(cx, cz), l = M.get(k); if (l) l.push(e); else M.set(k, [e]); }
  B.n++; return e;
}
function each(B, wx, wz, fn) {
  if (!B) return;
  const k = key(Math.round(wx / 2), Math.round(wz / 2)), a = B.f.get(k), b = B.g.get(k);
  if (a) for (const e of a) fn(e); if (b) for (const e of b) fn(e);
}
// Hauteur de la bosse e au point (wx, wz), 0 hors de son emprise.
export function topOf(e, wx, wz) {
  const dx = wx - e.x, dz = wz - e.z, lx = dx * e.s + dz * e.c, lz = dx * e.c - dz * e.s; // axe long le long du cap
  if (e.sh === 3 || e.sh === 1.5) return Math.abs(lx) <= e.ax && Math.abs(lz) <= e.az ? e.h : 0;
  if (e.sh === 4) return (lx / e.ax) ** 2 + (lz / e.az) ** 2 <= 1 ? e.h : 0;
  if (e.sh === 1) { if (Math.abs(lx) > e.ax) return 0; const q = (lz / e.az) ** 2; return q < 1 ? e.h * Math.sqrt(1 - q) : 0; }
  const q = (lx / e.ax) ** 2 + (lz / e.az) ** 2; if (q >= 1) return 0;
  return e.sh === 2 ? e.h : e.h * Math.min(1, 1.7 * Math.sqrt(1 - q)); // le rocher a des flancs arrondis et un dessus large
}
// Le dessus le plus haut au point (wx, wz) : ce sur quoi un pied se pose en marchant (0 : le sol nu ; une boîte dure ne compte pas).
export function bumpTop(B, wx, wz) { let t = 0; each(B, wx, wz, (e) => { const h = e.sh >= 3 ? 0 : topOf(e, wx, wz); if (h > t) t = h; }); return t; }
bumpTop.at = (B, wx, wz) => { let t = 0, w = null; each(B, wx, wz, (e) => { const h = e.sh >= 3 ? 0 : topOf(e, wx, wz); if (h > t) { t = h; w = e; } }); return w; };

// Il s'en va : son pas (ux, uz) ne l'enfonce pas dans la forme e gonflée du corps. Elle est convexe : ce qui s'en éloigne au départ s'en
// éloigne jusqu'au bout. Sans cela, qui partait tout droit de l'étal où il se tenait en faisait d'abord le tour.
function leaves(e, dx, dz, ux, uz, rad) {
  if (e.sh < 3) return dx * ux + dz * uz >= 0;
  const lx = dx * e.s + dz * e.c, lz = dx * e.c - dz * e.s, vx = ux * e.s + uz * e.c, vz = ux * e.c - uz * e.s, A = e.ax + rad, Z = e.az + rad;
  if (e.sh === 4) return lx * vx / (A * A) + lz * vz / (Z * Z) >= 0;
  const a = Math.abs(lx) / A, b = Math.abs(lz) / Z, sx = lx * vx >= 0, sz = lz * vz >= 0; return Math.abs(a - b) < 1e-3 ? sx || sz : a > b ? sx : sz;
}
// Le trajet (x0, z0) -> (x1, z1) entre-t-il vraiment dans la forme dure e gonflée du corps ? Sa seule largeur vue de face ne suffit pas : une
// case d'arrivée posée au ras d'une pile en biais passait pour cachée derrière elle, et le corps en faisait le tour sans jamais s'y poser.
function across(e, x0, z0, x1, z1, rad) {
  const dx = x0 - e.x, dz = z0 - e.z, vx = x1 - x0, vz = z1 - z0, A = e.ax + rad - 0.02, Z = e.az + rad - 0.02;
  const ax = (dx * e.s + dz * e.c) / A, az = (dx * e.c - dz * e.s) / Z, bx = (vx * e.s + vz * e.c) / A, bz = (vx * e.c - vz * e.s) / Z; // repère où la forme est le carré ou le cercle unité
  if (e.sh === 4) { const t = Math.max(0, Math.min(1, -(ax * bx + az * bz) / (bx * bx + bz * bz || 1))); return Math.hypot(ax + bx * t, az + bz * t) < 1; }
  let a = 0, b = 1;
  if (Math.abs(bx) < 1e-9) { if (Math.abs(ax) >= 1) return false; } else { const p = (-1 - ax) / bx, q = (1 - ax) / bx; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
  if (Math.abs(bz) < 1e-9) { if (Math.abs(az) >= 1) return false; } else { const p = (-1 - az) / bz, q = (1 - az) / bz; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
  return a < b;
}
// Première bosse plus haute que lim que croise le chemin de (x0, z0) vers (x1, z1), corps de rayon rad (vue comme un disque
// de rayon r : un rondin bas ne se contourne pas, il s'enjambe). Retourne { e, d (distance à son centre), t (0..1 sur le trajet) } ou null.
export function bumpAhead(B, x0, z0, x1, z1, lim, rad = BUMP.clear, out = {}) {
  if (!B) return null;
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) return null;
  const ux = (x1 - x0) / L, uz = (z1 - z0) / L, n = Math.min(L, BUMP.look); let best = null, bt = 9;
  for (let t = 0; t <= n + 1; t += 1.6) each(B, x0 + ux * Math.min(t, n), z0 + uz * Math.min(t, n), (e) => {
    if (hi(e) <= lim || e === best) return;
    const cx = e.x - x0, cz = e.z - z0, along = cx * ux + cz * uz, Ra = ext(e, ux, uz) + rad;
    if (leaves(e, -cx, -cz, ux, uz, rad)) return;
    if (along < -Ra || along > n + Ra) return;
    const lat = Math.abs(cx * uz - cz * ux); if (lat >= ext(e, uz, -ux) + rad || (e.sh >= 3 && !across(e, x0, z0, x0 + ux * n, z0 + uz * n, rad))) return;
    const tt = Math.max(0, along) / L; if (tt < bt) { bt = tt; best = e; }
  });
  if (!best) return null;
  out.e = best; out.d = Math.hypot(best.x - x0, best.z - z0); out.t = bt; return out;
}

// Cap (rad, convention atan2(dx, dz) de loco.js) qui frôle la bosse e par le côté le plus court vers la cible ; side tenu (+1/-1).
export function aroundCap(e, x0, z0, tx, tz, rad, side) {
  const cx = e.x - x0, cz = e.z - z0, d = Math.hypot(cx, cz), R = (e.sh === 3 || d <= 1e-3 ? e.r : ext(e, -cz / d, cx / d)) + rad; // la largeur qu'elle oppose (boîte : rayon de coin)
  const ac = Math.atan2(cx, cz), at = Math.atan2(tx - x0, tz - z0);
  if (!side) { let da = at - ac; da = Math.atan2(Math.sin(da), Math.cos(da)); side = da >= 0 ? 1 : -1; }
  const half = d > R ? Math.asin(Math.min(1, R / d)) : Math.PI / 2 + Math.min(0.6, (R - d) / R); // trop près : on s'en écarte
  return { cap: ac + side * (half + 0.08), side };
}

// Où se tenir si la case visée (tx, tz) tombe sur une bosse trop haute pour monter dessus : au bord, du côté d'où l'on vient.
export function clearSpot(B, tx, tz, fx, fz, lim, rad = BUMP.clear, out = [0, 0]) {
  out[0] = tx; out[1] = tz;
  for (let k = 0; k < 2; k++) each(B, out[0], out[1], (e) => { // deux tours : sorti d'une boîte, on peut tomber dans sa voisine
    if (hi(e) <= lim) return;
    if (e.sh === 3) { box(e, fx, fz, rad, out); return; }
    if (e.sh === 4) { cyl(e, fx, fz, rad, out); return; }
    if (topOf(e, out[0], out[1]) <= 0.01) return;
    let dx = fx - e.x, dz = fz - e.z, d = Math.hypot(dx, dz); if (d < 0.01) { dx = 1; dz = 0; d = 1; }
    const R = (e.sh === 1 ? e.az : e.r) + rad; out[0] = e.x + (dx / d) * R; out[1] = e.z + (dz / d) * R;
  });
  return out;
}
// Glisse le long des formes dures (boîtes sh 3, cylindres sh 4) sans jamais les traverser (loco.js, à chaque pas, zéro alloc).
clearSpot.hard = (B, x, z, fx, fz, rad = BUMP.clear, out = [0, 0]) => {
  out[0] = x; out[1] = z;
  if (B) for (let k = 0; k < 2; k++) { const q = key(Math.round(out[0] / 2), Math.round(out[1] / 2)); hardIn(B.f.get(q), fx, fz, rad, out); hardIn(B.g.get(q), fx, fz, rad, out); } // sans fermeture : appelé à chaque pas
  return out;
};
const hardIn = (l, fx, fz, rad, out) => { if (l) for (const e of l) if (e.sh === 3) box(e, fx, fz, rad, out, 0); else if (e.sh === 4) cyl(e, fx, fz, rad, out); }; // troncs (B.f), pièces posées (B.g)

function cyl(e, fx, fz, rad, out) { // sortir du cylindre/ellipse gonflé du corps : radialement vers l'extérieur
  const dx = out[0] - e.x, dz = out[1] - e.z, lx = dx * e.s + dz * e.c, lz = dx * e.c - dz * e.s, A = e.ax + rad, Z = e.az + rad;
  const q = (lx / A) ** 2 + (lz / Z) ** 2; if (q >= 1) return;
  let nx = lx, nz = lz;
  if (q < 1e-6) { const vx = fx - e.x, vz = fz - e.z; nx = vx * e.s + vz * e.c; nz = vx * e.c - vz * e.s; if (Math.hypot(nx, nz) < 1e-4) nx = 1; }
  const k = 1 / Math.hypot(nx / A, nz / Z); nx *= k; nz *= k;
  out[0] = e.x + nx * e.s + nz * e.c; out[1] = e.z + nx * e.c - nz * e.s;
}

function box(e, fx, fz, rad, out, w = 0.3) { // sortir de la boîte gonflée du corps : bord le plus proche (w = 0 : glissement pur)
  const dx = out[0] - e.x, dz = out[1] - e.z, lx = dx * e.s + dz * e.c, lz = dx * e.c - dz * e.s, A = e.ax + rad, Z = e.az + rad;
  if (Math.abs(lx) >= A || Math.abs(lz) >= Z) return;
  let bx = 0, bz = 0, bc = 1e9;
  for (let i = 0; i < 4; i++) {
    const nx = i < 2 ? (i ? -A : A) : lx, nz = i < 2 ? lz : (i === 2 ? Z : -Z), wx = e.x + nx * e.s + nz * e.c, wz = e.z + nx * e.c - nz * e.s;
    const c = Math.hypot(nx - lx, nz - lz) + w * Math.hypot(wx - fx, wz - fz); if (c < bc) { bc = c; bx = wx; bz = wz; }
  }
  out[0] = bx; out[1] = bz;
}

// Cap tenu pour passer à côté de la première bosse trop haute (lim) entre (x, z) et la cible : côté choisi une fois par bosse (mem).
const A = {};
export function steerBy(B, x, z, tx, tz, cap, lim, mem, rad = BUMP.clear) {
  const a = bumpAhead(B, x, z, tx, tz, lim, rad, A);
  if (!a) { mem.be = null; return cap; }
  if (mem.be !== a.e) { mem.be = a.e; mem.bs = 0; }
  const r = aroundCap(a.e, x, z, tx, tz, rad, mem.bs); mem.bs = r.side;
  return r.cap;
}
