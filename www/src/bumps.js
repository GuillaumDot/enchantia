// www/src/bumps.js — Ce qui dépasse du sol dans une case où l'on passe (pur : ni rendu, ni page, ni aléa). Un rocher posé sur
// l'herbe, une souche, un tronc couché, un fût de colonne : la case reste libre pour la simulation, mais le corps qui la traverse
// doit l'enjamber, monter dessus ou le contourner. Le rendu (gfx_flora, gfx_feat) inscrit ici chaque bosse qu'il pose, avec sa
// vraie taille ; loco.js (le corps) et foot_plant.js (les pieds) les lisent. Une bosse = une ellipse couchée (centre, cap, demi-axes)
// et un profil : dôme (rocher), rondin (tronc, couché en travers), plateau (souche). Deux registres : f (végétation, refait à chaque
// recentrage de la fenêtre) et g (curiosités, gardées tant que la partie dure).

export const BUMP = Object.freeze({
  pebble: 0.12, // en dessous : rien que les pieds
  step: 0.55, // jusque-là, on enjambe ou on pose le pied dessus sans s'arrêter
  mantle: 1.35, // jusque-là, le héros (et qui sait grimper) se hisse dessus d'un mouvement ; au-delà on contourne
  clear: 0.34, // m laissés entre le corps et la bosse qu'on contourne
  look: 3.2 // m regardés devant soi
});
const SHAPE = { dome: 0, log: 1, flat: 2 };
const key = (cx, cz) => ((cx & 0xffff) << 16) | (cz & 0xffff);

export function bumpReg() { return { f: new Map(), g: new Map(), n: 0 }; }
// Oublie la végétation (gfx_flora.beginFlora : la fenêtre est refaite) ; src 'g' : une curiosité (id) retirée.
export function bumpReset(B, src = 'f', id) {
  if (!B) return;
  if (src === 'f') { B.f.clear(); return; }
  for (const [k, l] of B.g) { const r = l.filter((e) => e.id !== id); if (r.length) B.g.set(k, r); else B.g.delete(k); }
}
// Inscrit une bosse : centre (wx, wz) en m, cap yaw, demi-axes ax (long) et az (large), hauteur h, forme dome | log | flat.
export function bumpAdd(B, src, wx, wz, yaw, ax, az, h, shape = 'dome', id = 0) {
  if (!B || !(h > BUMP.pebble * 0.5) || !(ax > 0.05)) return null;
  const e = { x: wx, z: wz, c: Math.cos(yaw), s: Math.sin(yaw), ax, az: Math.max(0.05, az), h, sh: SHAPE[shape] | 0, r: Math.max(ax, az), id };
  const M = src === 'g' ? B.g : B.f, m = e.r + BUMP.clear, x0 = Math.round((wx - m) / 2), x1 = Math.round((wx + m) / 2), z0 = Math.round((wz - m) / 2), z1 = Math.round((wz + m) / 2); // marge du corps qui frôle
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
  if (e.sh === 1) { if (Math.abs(lx) > e.ax) return 0; const q = (lz / e.az) ** 2; return q < 1 ? e.h * Math.sqrt(1 - q) : 0; }
  const q = (lx / e.ax) ** 2 + (lz / e.az) ** 2; if (q >= 1) return 0;
  return e.sh === 2 ? e.h : e.h * Math.min(1, 1.7 * Math.sqrt(1 - q)); // le rocher a des flancs arrondis et un dessus large
}
// Le dessus le plus haut au point (wx, wz) : ce sur quoi un pied se pose (0 : le sol nu).
export function bumpTop(B, wx, wz) { let t = 0; each(B, wx, wz, (e) => { const h = topOf(e, wx, wz); if (h > t) t = h; }); return t; }
bumpTop.at = (B, wx, wz) => { let t = 0, w = null; each(B, wx, wz, (e) => { const h = topOf(e, wx, wz); if (h > t) { t = h; w = e; } }); return w; };

// Première bosse plus haute que lim que croise le chemin de (x0, z0) vers (x1, z1), corps de rayon rad (vue comme un disque
// de rayon r : un rondin bas ne se contourne pas, il s'enjambe). Retourne { e, d (distance à son centre), t (0..1 sur le trajet) } ou null.
export function bumpAhead(B, x0, z0, x1, z1, lim, rad = BUMP.clear, out = {}) {
  if (!B) return null;
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) return null;
  const ux = (x1 - x0) / L, uz = (z1 - z0) / L, n = Math.min(L, BUMP.look); let best = null, bt = 9;
  for (let t = 0; t <= n + 1; t += 1.6) each(B, x0 + ux * Math.min(t, n), z0 + uz * Math.min(t, n), (e) => {
    if (e.h <= lim || e === best) return;
    const cx = e.x - x0, cz = e.z - z0, along = cx * ux + cz * uz, R = (e.sh === 1 ? e.az : e.r) + rad;
    if (along < -R || along > n + R) return;
    const lat = Math.abs(cx * uz - cz * ux); if (lat >= R) return;
    const tt = Math.max(0, along) / L; if (tt < bt) { bt = tt; best = e; }
  });
  if (!best) return null;
  out.e = best; out.d = Math.hypot(best.x - x0, best.z - z0); out.t = bt; return out;
}

// Cap (rad, convention atan2(dx, dz) de loco.js) qui frôle la bosse e par le côté le plus court vers la cible ; side tenu (+1/-1).
export function aroundCap(e, x0, z0, tx, tz, rad, side) {
  const cx = e.x - x0, cz = e.z - z0, d = Math.hypot(cx, cz), R = (e.sh === 1 ? e.az : e.r) + rad;
  const ac = Math.atan2(cx, cz), at = Math.atan2(tx - x0, tz - z0);
  if (!side) { let da = at - ac; da = Math.atan2(Math.sin(da), Math.cos(da)); side = da >= 0 ? 1 : -1; }
  const half = d > R ? Math.asin(Math.min(1, R / d)) : Math.PI / 2 + Math.min(0.6, (R - d) / R); // trop près : on s'en écarte
  return { cap: ac + side * (half + 0.06), side };
}

// Où se tenir si la case visée (tx, tz) tombe sur une bosse trop haute pour monter dessus : au bord, du côté d'où l'on vient.
export function clearSpot(B, tx, tz, fx, fz, lim, rad = BUMP.clear, out = [0, 0]) {
  out[0] = tx; out[1] = tz;
  each(B, tx, tz, (e) => {
    if (e.h <= lim || topOf(e, out[0], out[1]) <= 0.01) return;
    let dx = fx - e.x, dz = fz - e.z, d = Math.hypot(dx, dz); if (d < 0.01) { dx = 1; dz = 0; d = 1; }
    const R = (e.sh === 1 ? e.az : e.r) + rad; out[0] = e.x + (dx / d) * R; out[1] = e.z + (dz / d) * R;
  });
  return out;
}

// Cap tenu pour passer à côté de la première bosse trop haute (lim) entre (x, z) et la cible : côté choisi une fois par bosse (mem).
const A = {};
export function steerBy(B, x, z, tx, tz, cap, lim, mem) {
  const a = bumpAhead(B, x, z, tx, tz, lim, BUMP.clear, A);
  if (!a) { mem.be = null; return cap; }
  if (mem.be !== a.e) { mem.be = a.e; mem.bs = 0; }
  const r = aroundCap(a.e, x, z, tx, tz, BUMP.clear, mem.bs); mem.bs = r.side;
  return r.cap;
}
