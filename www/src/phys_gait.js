// www/src/phys_gait.js — Les pas d'un corps posés sur le sol réel (pur : ni Three, ni page, ni aléa). Au lieu d'un clip de marche
// joué sur un sol plat, chaque pied est un point du monde : posé, il ne bouge plus ; levé, il vole vers l'endroit où le corps sera
// quand il se posera, en arc au-dessus de ce qui dépasse (rocher, souche, pente). En marche, la phase de pas commune (anim_flow) dit
// quand chaque pied part ; à l'arrêt, un pied ne se replace que s'il est trop loin de sous la hanche (pivot sur place : petits pas
// de rattrapage, arrêt : les pieds se rejoignent). Le bassin est porté par les jambes d'appui : jamais plus haut que la plus courte
// ne le permet (pente, marche, accroupi). Lu par phys_rig.js ; testé seul (test.html, « Corps physique »).

export const PGAIT = Object.freeze({
  sw: 0.4, swRun: 0.62, // part du cycle où un pied vole (marche, course)
  lift: 0.085, liftRun: 0.17, // hauteur du pas, pour 1 m de jambe
  err: 0.17, yaw: 0.55, idleT: 0.32, rest: 0.12, // à l'arrêt : écart toléré (m pour 1 m de jambe), lacet toléré (rad), durée d'un pas de rattrapage (s), pause entre deux
  wide: 1.12, toe: 0.1, // écartement des pieds au repos (× largeur du bassin), pointe tournée en dehors (rad)
  far: 1.6, heel: 0.42, strike: 0.14, // reposés d'un coup au-delà de 1,6 jambe ; talon levé en fin d'appui, pointe relevée à l'attaque (rad)
  reach: 0.985, mov: 0.35, lag: 0.62, // jambe d'appui jamais tout à fait tendue ; au-delà de ce poids de marche, la phase commande ; pied laissé à plus de 0,62 jambe : il repart
  turn: 1, turnT: 0.24, ahead: 0.12, // il pivote (rad/s au moins) : des pas alternés sans pause (s), la pointe posée d'avance vers où il tourne (s)
  ball: 0.17, heelB: 0.06, rise: 1, roll: 0.12, swMax: 0.55, fore: 0.42 // pied qui roule : plante devant la cheville, talon derrière (× jambe) ; talon levé au plus (rad) ; avance de la cheville sur un appui (× jambe) ; vol le plus long (s) ; part de l'appui devant la hanche
});
const sm5 = (x) => x * x * x * (x * (x * 6 - 15) + 10), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function foot(side) { return { side, x: 0, y: 0, z: 0, yaw: 0, sw: 0, s: 0, T: 0.3, fx: 0, fy: 0, fz: 0, fyaw: 0, tx: 0, ty: 0, tz: 0, pit: 0, p0: 0, st: 9 }; }
// État des pas : f[0] pied gauche (side +1), f[1] pied droit (side -1) ; land : indice du pied posé à cette image (-1) ; pu : phase d'avant.
export function gaitNew() { return { f: [foot(1), foot(-1)], on: false, land: -1, pu: [0, 0], idle: 0, n: 0 }; }

// Où le pied de ce côté se pose au repos : sous la hanche, un peu écarté (x, z dans o).
export function neutralOf(B, side, o) { const w = B.hw * PGAIT.wide * side; o[0] = B.x + Math.cos(B.yaw) * w; o[1] = B.z - Math.sin(B.yaw) * w; return o; }
const NO = [0, 0];

// Les deux pieds posés d'un coup sous le corps (premier pas, téléportation, corps rendu par un clip).
export function gaitSeat(G, B, ground, from) {
  for (const f of G.f) {
    if (from && from[f.side > 0 ? 0 : 1]) { const p = from[f.side > 0 ? 0 : 1]; f.x = p[0]; f.z = p[1]; } else { neutralOf(B, f.side, NO); f.x = NO[0]; f.z = NO[1]; }
    f.y = ground(f.x, f.z); f.yaw = B.yaw + f.side * PGAIT.toe; f.sw = 0; f.pit = 0; f.st = 9;
  }
  G.on = true; G.idle = 0; const spd = Math.hypot(B.vx, B.vz); if (!from && B.mov > PGAIT.mov && spd > 0.6) stride(G, B, spd, ground); return G;
}

// Il est déjà en marche (il retombe d'un saut, il entre dans la vue) : chaque pied là où sa phase le met, l'un posé, l'autre en vol ; sinon ils
// partiraient tous deux de sous lui et le premier pas ferait un grand écart.
function stride(G, B, spd, ground) {
  const sw = PGAIT.sw + (PGAIT.swRun - PGAIT.sw) * B.run, cyc = clamp(B.cyc || 1, 0.35, 2.4), ahead = Math.max(0, spd * cyc * (1 - sw) - PGAIT.roll * B.leg * (1 - B.run)) * PGAIT.fore, ux = B.vx / spd, uz = B.vz / spd;
  G.f.forEach((f, i) => {
    const u = (((B.ph - (i ? 0.5 : 0)) % 1) + 1) % 1, k = ahead - spd * cyc * u; G.pu[i] = (u + sw) % 1; f.x += ux * k; f.z += uz * k; f.y = ground(f.x, f.z); f.st = u * cyc; f.pit = PGAIT.heel * sm5(clamp((u / (1 - sw) - 0.55) / 0.45, 0, 1));
    if (u > 1 - sw) { lift(f, sw * cyc); f.s = (u - 1 + sw) / sw; const e = sm5(f.s) * (ahead + spd * (1 - f.s) * f.T - k); f.x += ux * e; f.z += uz * e; }
  });
}

function lift(f, T) { f.sw = 1; f.s = 0; f.T = clamp(T, 0.2, PGAIT.swMax); f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fyaw = f.yaw; f.p0 = f.pit; }

// Une image. B : { x, z, vx, vz (m/s), yaw, ph (phase de pas 0..1), cyc (s par cycle de deux pas), mov, run (0..1), hw (demi-bassin, m),
// leg (jambe, m), lift, err, idleT (réglages du corps : phys_body.bodyParams), yr (rad/s : il pivote, body_turn ; absent : 0) }. ground(x, z) : hauteur du sol. Rend G (G.land posé).
export function gaitStep(G, B, dt, ground) {
  const F = G.f, L = B.leg; G.land = -1; G.n++;
  if (!G.on) return gaitSeat(G, B, ground);
  for (const f of F) if (Math.hypot(f.x - B.x, f.z - B.z) > PGAIT.far * L) return gaitSeat(G, B, ground);
  const spd = Math.hypot(B.vx, B.vz), moving = B.mov > PGAIT.mov && spd > 0.2, sw = PGAIT.sw + (PGAIT.swRun - PGAIT.sw) * B.run, cyc = clamp(B.cyc || 1, 0.35, 2.4), yr = moving ? 0 : B.yr || 0, pv = Math.abs(yr) > PGAIT.turn;
  G.idle += dt;
  for (let i = 0; i < 2; i++) { // en marche : chaque pied part quand la phase entre dans sa fenêtre de vol (gauche posé à 0, droit à 0,5)
    const f = F[i], u = (((B.ph - (i ? 0.5 : 0) + sw) % 1) + 1) % 1, was = G.pu[i]; G.pu[i] = u;
    if (moving && u < sw && was >= sw && !f.sw) lift(f, (sw - u) * cyc);
  }
  for (let i = 0; i < 2; i++) { // laissé en arrière (départ, poussée) : il rattrape le corps et se pose à son tour de phase ; très loin, l'autre se pose plus tôt
    const f = F[i], o = F[1 - i]; if (f.sw) continue; neutralOf(B, f.side, NO); const d = Math.hypot(f.x - NO[0], f.z - NO[1]) / L;
    if (!o.sw && d > PGAIT.lag * (moving ? 1.3 : 1)) lift(f, moving ? ((((i ? 0.5 : 0) - B.ph) % 1) + 1) % 1 * cyc : clamp((0.5 * L) / Math.max(0.5, spd), 0.2, 0.32));
    else if (o.sw && d > PGAIT.lag * 1.5) o.T = Math.min(o.T, 0.09 / Math.max(0.05, 1 - o.s));
  }
  if (!moving && !F[0].sw && !F[1].sw && (pv || G.idle > PGAIT.rest)) { // à l'arrêt : le pied le plus mal placé se replace
    let k = -1, worst = 0;
    for (let i = 0; i < 2; i++) {
      const f = F[i]; neutralOf(B, f.side, NO);
      const e = Math.hypot(f.x - NO[0], f.z - NO[1]) / (L * (B.err || PGAIT.err)), y = Math.abs(wrap(B.yaw + f.side * PGAIT.toe - f.yaw)) / PGAIT.yaw, m = Math.max(e, y);
      if (m > worst) { worst = m; k = i; }
    }
    if (pv && worst > 0.5) lift(F[k], PGAIT.turnT); else if (worst > 1) lift(F[k], (B.idleT || PGAIT.idleT) * clamp(0.75 + worst * 0.15, 0.8, 1.3));
  }
  const ux = spd > 0.05 ? B.vx / spd : 0, uz = spd > 0.05 ? B.vz / spd : 0, hl = (moving ? PGAIT.lift + (PGAIT.liftRun - PGAIT.lift) * B.run : PGAIT.lift * 0.6) * L * (B.lift || 1);
  for (let i = 0; i < 2; i++) {
    const f = F[i];
    if (!f.sw) { // posé : rien ne bouge ; le talon se lève en fin d'appui, la pointe retombe après l'attaque
      f.st += dt; const q = moving ? f.st / Math.max(0.1, cyc * (1 - sw)) : 0;
      const want = moving && q > 0.55 ? PGAIT.heel * sm5(clamp((q - 0.55) / 0.45, 0, 1)) * Math.min(1, B.mov) : 0;
      f.pit += (want - f.pit) * Math.min(1, dt * (want > f.pit ? 14 : 10)); continue;
    }
    f.s = Math.min(1, f.s + dt / f.T); const left = (1 - f.s) * f.T;
    neutralOf(B, f.side, NO); f.tx = NO[0]; f.tz = NO[1];
    if (moving) { const ahead = Math.max(0, spd * cyc * (1 - sw) - PGAIT.roll * L * (1 - B.run)) * PGAIT.fore; f.tx += B.vx * left + ux * ahead; f.tz += B.vz * left + uz * ahead; } // là où le corps sera, un demi-appui plus loin (moins ce que le pied roule ; plus loin derrière que devant : le pied de derrière lève le talon)
    f.ty = ground(f.tx, f.tz);
    const e = sm5(f.s), arc = Math.sin(Math.PI * f.s), tyaw = B.yaw + f.side * PGAIT.toe + clamp(yr * (left + PGAIT.ahead), -1.2, 1.2);
    f.x = f.fx + (f.tx - f.fx) * e; f.z = f.fz + (f.tz - f.fz) * e;
    f.y = Math.max(f.fy + (f.ty - f.fy) * e, ground(f.x, f.z) + hl * 0.35 * arc) + hl * arc; // au-dessus de ce qui dépasse en chemin
    f.yaw = f.fyaw + wrap(tyaw - f.fyaw) * e;
    f.pit = f.p0 * (1 - sm5(Math.min(1, f.s * 2.2))) - (moving ? PGAIT.strike * Math.min(1, B.mov) : 0) * sm5(clamp((f.s - 0.45) / 0.55, 0, 1)); // la pointe passe de la poussée à l'attaque du talon
    if (f.s >= 1) { f.sw = 0; f.x = f.tx; f.z = f.tz; f.y = f.ty; f.yaw = tyaw; f.st = 0; G.land = i; G.idle = 0; }
  }
  return G;
}

// Cheville d'un pied qui roule (o = [x, y, z]) : talon levé (pit > 0), il pivote sur la plante ; pointe relevée (pit < 0), sur le talon.
// (f.x, f.z) est la cheville du pied à plat ; ank : cheville au-dessus de la semelle.
export function ankleOf(f, B, ank, o, pit = f.pit) {
  const L = B.leg, c = Math.cos(pit), s = Math.sin(pit);
  let a, u; if (pit >= 0) { const b = PGAIT.ball * L; a = b * (1 - c) + ank * s; u = b * s + ank * (c - 1); } else { const h = PGAIT.heelB * L; a = h * (c - 1) + ank * s; u = -h * s + ank * (c - 1); }
  o[0] = f.x + Math.sin(f.yaw) * a; o[1] = f.y + ank + u; o[2] = f.z + Math.cos(f.yaw) * a; return o;
}
const AO = [0, 0, 0];
// Talon levé juste assez pour que la jambe (longueur R) atteigne la hanche (j = [x, y, z]) : pied d'appui resté derrière. Rend l'angle.
export function heelFor(f, B, ank, j, R, top) {
  if ((f.x - j[0]) * Math.sin(B.yaw) + (f.z - j[2]) * Math.cos(B.yaw) > 0) return f.pit; // devant : le talon reste
  const far = (p) => { ankleOf(f, B, ank, AO, p); return Math.hypot(AO[0] - j[0], AO[1] - j[1], AO[2] - j[2]) > R; };
  if (!far(f.pit) || top <= f.pit) return f.pit;
  if (far(top)) return top;
  let a = f.pit, b = top; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (far(m)) a = m; else b = m; }
  return b;
}
export function riseOf(B) { return PGAIT.rise * (0.35 + 0.65 * clamp(B.mov || 0, 0, 1)); } // talon levé au plus : franc en marche, discret à l'arrêt

// Hauteur (monde) où les jambes portent la hanche : la plus basse que permettent les pieds en appui (jambe un peu fléchie ; le pied
// resté derrière peut lever le talon, pas celui de devant). hx, hz : centre du bassin ; ank : cheville au-dessus de la semelle. NaN : en l'air.
export function hipHeight(G, B, hx, hz, ank) {
  let y = Infinity; const R = B.leg * PGAIT.reach, c = Math.cos(B.yaw), s = Math.sin(B.yaw), top = riseOf(B);
  for (const f of G.f) {
    const jx = hx + c * B.hw * f.side, jz = hz - s * B.hw * f.side;
    if (f.sw) { // pied en vol : il ne porte rien, mais le bassin descend déjà vers là où il se posera
      if (f.s < 0.3) continue; LF.x = f.tx; LF.y = f.ty; LF.z = f.tz; LF.yaw = f.yaw; ankleOf(LF, B, ank, AO, 0);
      const left = (1 - f.s) * f.T, d = Math.hypot(AO[0] - jx - B.vx * left, AO[2] - jz - B.vz * left), k = clamp((f.s - 0.3) / 0.7, 0, 1); // la hanche d'alors
      y = Math.min(y, AO[1] + Math.sqrt(Math.max(R * R * 0.09, R * R - d * d)) + ((1 - k) * 0.14 + (1 - k) ** 4 * 0.6) * B.leg); continue;
    }
    const behind = (f.x - jx) * s + (f.z - jz) * c < 0; let best = -Infinity;
    for (const p of behind ? [f.pit, Math.max(f.pit, top)] : [f.pit]) { ankleOf(f, B, ank, AO, p); const d = Math.hypot(AO[0] - jx, AO[2] - jz); best = Math.max(best, AO[1] + Math.sqrt(Math.max(R * R * 0.09, R * R - d * d))); }
    y = Math.min(y, best);
  }
  return y === Infinity ? NaN : y;
}
const LF = { x: 0, y: 0, z: 0, yaw: 0, pit: 0 };
