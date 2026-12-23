// www/src/phys_gait.js — Les pas d'un corps posés sur le sol réel (pur : ni Three, ni page, ni aléa). Au lieu d'un clip de marche
// joué sur un sol plat, chaque pied est un point du monde : posé, il ne bouge plus ; levé, il vole vers l'endroit où le corps sera
// quand il se posera, en arc au-dessus de ce qui dépasse (rocher, souche, pente). En marche, la phase de pas commune (anim_flow) dit
// quand chaque pied part ; à l'arrêt, un pied ne se replace que s'il est trop loin de sous la hanche (pivot sur place : petits pas
// de rattrapage, arrêt : les pieds se rejoignent). La marche suit les courbes d'une vraie marche (angles de Winter) : le talon attaque
// pointe relevée, le genou plie de 18° en recevant le poids puis se tend, le talon décolle à mi-appui et le pied roule jusqu'à la pointe
// (60°), si bien que le genou est déjà plié de 40° quand le pied quitte le sol. Le bassin est à la hauteur que donne la jambe qui porte
// (kneeOf), le poids passant d'une jambe à l'autre pendant le double appui : il ondule de 4 cm, sans ressort ni retard ; jamais plus
// haut que la plus courte ne le permet (pente, marche, accroupi). Lu par phys_rig.js ; testé seul (test.html, « Corps physique »).

export const PGAIT = Object.freeze({
  sw: 0.34, swV: 0.13, runDuty: [0.2, 0.4], runTrav: 1, // part du cycle où un pied vole : marche lente, par vitesse relative v / √(g × jambe) ; en course, l'appui (bornes) balaye une jambe : le reste est en l'air
  hop: 0.036, crouch: 0.72, kick: 0.36, // course : le corps rebondit (× jambe), genou plié à mi-appui (rad), talon qui remonte derrière (× jambe, à 4 m/s)
  lift: 0.05, // hauteur du pas, pour 1 m de jambe (la semelle ; la cheville monte bien plus, talon levé)
  err: 0.17, yaw: 0.55, idleT: 0.32, rest: 0.12, // à l'arrêt : écart toléré (m pour 1 m de jambe), lacet toléré (rad), durée d'un pas de rattrapage (s), pause entre deux
  wide: 1.12, toe: 0.1, // écartement des pieds au repos (× largeur du bassin), pointe tournée en dehors (rad)
  far: 1.6, strike: 0.33, flat: 0.16, // reposés d'un coup au-delà de 1,6 jambe ; pointe relevée à l'attaque (rad), part de l'appui où le pied se met à plat
  heel: 1.12, heelMax: 1.15, off: 0.5, ease: 2.1, push: 1.2, down: 0.62, // talon au départ du pied (rad pour un appui long d'une jambe), au plus ; à partir de quelle part de l'appui il se lève, comment ; élan gardé en vol ; part du vol où il est retombé
  reach: 0.992, land: 0.993, soft: 0.02, mov: 0.35, lag: 0.72, back: [0.52, 0.76], // jambe d'appui jamais tout à fait tendue, celle qui se pose un peu moins, sans claquer ; au-delà de ce poids de marche, la phase commande ; pied laissé à plus de 0,72 jambe : il repart
  turn: 1, turnT: 0.24, ahead: 0.12, // il pivote (rad/s au moins) : des pas alternés sans pause (s), la pointe posée d'avance vers où il tourne (s)
  ball: 0.17, tip: 0.205, heelB: 0.09, rise: 1.15, swMax: 0.6, fore: 0.37 // pied qui roule : plante puis pointe devant la cheville, talon derrière (× jambe) ; talon levé au plus (rad) ; vol le plus long (s) ; part de l'appui devant la hanche
});
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function foot(side) { return { side, x: 0, y: 0, z: 0, yaw: 0, sw: 0, s: 0, T: 0.3, fx: 0, fy: 0, fz: 0, fyaw: 0, tx: 0, ty: 0, tz: 0, pit: 0, p0: 0, st: 9, on: 0 }; }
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
function stride(G, B, spd, ground) { // mêmes règles que gaitStep : part du vol (swingOf), appui réparti par fore, talon par heel / off / ease
  const sw = swingOf(B, spd), cyc = clamp(B.cyc || 1, 0.35, 2.4), step = spd * cyc * (1 - sw), ahead = step * PGAIT.fore, top = clamp(PGAIT.heel * step / B.leg, 0.2, PGAIT.heelMax) * (B.toeK || 1), ux = B.vx / spd, uz = B.vz / spd;
  G.f.forEach((f, i) => {
    const u = (((B.ph - (i ? 0.5 : 0)) % 1) + 1) % 1, k = ahead - spd * cyc * u; G.pu[i] = (u + sw) % 1; f.x += ux * k; f.z += uz * k; f.y = ground(f.x, f.z); f.st = u * cyc; f.pit = top * clamp((u / (1 - sw) - PGAIT.off) / (1 - PGAIT.off), 0, 1) ** PGAIT.ease;
    if (u > 1 - sw) { lift(f, sw * cyc); f.s = (u - 1 + sw) / sw; const e = sm(f.s) + (f.s - sm(f.s)) * 0.4 * B.run, d = (ahead + spd * (1 - f.s) * f.T - k) * e; f.x += ux * d; f.z += uz * d; }
  });
}

// Vitesse relative (nombre de Froude, racine) et part du cycle en vol : un enfant qui trotte et un grand qui flâne marchent pareil.
const froude = (spd, L) => Math.min(0.9, spd / Math.sqrt(9.81 * L));
export function swingOf(B, spd) { const w = PGAIT.sw + PGAIT.swV * froude(spd, B.leg); const r = 1 - clamp(PGAIT.runTrav * B.leg / Math.max(0.3, spd * (B.cyc || 1)), PGAIT.runDuty[0], PGAIT.runDuty[1]); return w + (r - w) * B.run; }
// Où en est l'appui du pied i (0 il se pose, 1 il décolle), d'après la phase commune.
const stanceAt = (B, i, sw) => { const u = (((B.ph - (i ? 0.5 : 0) + sw) % 1) + 1) % 1; return u < sw ? (u < sw * 0.5 ? 1 : 0) : (u - sw) / (1 - sw); };
// Genou de la jambe qui porte (rad) : il reçoit le poids, se tend, plie avant de partir. k : appui long (1) ou petit pas (0).
const KN = [[0, 0.09], [0.2, 0.31], [0.5, 0.13], [0.68, 0.09], [0.84, 0.2], [1, 0.66]];
export function kneeOf(q, k) {
  let i = 0; while (i < KN.length - 2 && q > KN[i + 1][0]) i++; const a = KN[i], b = KN[i + 1], v = a[1] + (b[1] - a[1]) * sm((q - a[0]) / (b[0] - a[0])); return 0.1 + (v - 0.1) * k;
}
// Longueur de jambe montrée pour une cible à d : en fin de vol elle se tend sans claquer, et le pied posé garde ce reste de souplesse 0,12 s.
kneeOf.soft = (d, L, f) => { const s = PGAIT.soft * L * (f.sw ? 1 : Math.max(0, 1 - f.st / 0.12)), e = d - (L - s); return s > 1e-4 && e > 0 ? L - s * Math.exp(-e / s) : d; };

function lift(f, T) { f.sw = 1; f.s = 0; f.on = 0; f.T = clamp(T, 0.2, PGAIT.swMax); f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fyaw = f.yaw; f.p0 = f.pit; }

// Une image. B : { x, z, vx, vz (m/s), yaw, ph (phase de pas 0..1), cyc (s par cycle de deux pas), mov, run (0..1), hw (demi-bassin, m),
// leg (jambe, m), lift, err, idleT (réglages du corps : phys_body.bodyParams), yr (rad/s : il pivote, body_turn ; absent : 0) }. ground(x, z) : hauteur du sol. Rend G (G.land posé).
export function gaitStep(G, B, dt, ground) {
  const F = G.f, L = B.leg; G.land = -1; G.n++; G.gy = ground(B.x, B.z);
  if (!G.on) return gaitSeat(G, B, ground);
  for (const f of F) if (Math.hypot(f.x - B.x, f.z - B.z) > PGAIT.far * L) return gaitSeat(G, B, ground);
  const spd = Math.hypot(B.vx, B.vz), moving = B.mov > PGAIT.mov && spd > 0.2, sw = swingOf(B, spd), cyc = clamp(B.cyc || 1, 0.35, 2.4), yr = moving ? 0 : B.yr || 0, pv = Math.abs(yr) > PGAIT.turn;
  G.idle += dt;
  for (let i = 0; i < 2; i++) { // en marche : chaque pied part quand la phase entre dans sa fenêtre de vol (gauche posé à 0, droit à 0,5)
    const f = F[i], u = (((B.ph - (i ? 0.5 : 0) + sw) % 1) + 1) % 1, was = G.pu[i]; G.pu[i] = u;
    if (moving && !f.sw && u < sw && (was >= sw || (!G.mv && u < sw * 0.6))) lift(f, Math.max(0.2, (sw - u) * cyc)); // au départ, la phase est déjà entrée dans le vol (gaitStep.first)
  }
  for (let i = 0; i < 2; i++) { // laissé en arrière (départ, poussée) : il rattrape le corps et se pose à son tour de phase ; très loin, l'autre se pose plus tôt
    const f = F[i], o = F[1 - i]; if (f.sw) continue; neutralOf(B, f.side, NO); let d = Math.hypot(f.x - NO[0], f.z - NO[1]) / L;
    if (moving && ((B.x - f.x) * B.vx + (B.z - f.z) * B.vz) / (spd * L) > clamp(spd * cyc * (1 - sw) * (1 - PGAIT.fore) / L * 1.1, PGAIT.back[0], PGAIT.back[1])) d = 2; // au bout de sa jambe : il part, le bassin ne plonge jamais pour l'attendre
    if ((!o.sw || (d > 1.9 && B.run > 0.5)) && d > PGAIT.lag * (moving ? 1.3 : 1)) lift(f, moving ? ((((i ? 0.5 : 0) - B.ph) % 1) + 1) % 1 * cyc : clamp((0.5 * L) / Math.max(0.5, spd), 0.2, 0.32));
    else if (o.sw && d > PGAIT.lag * 1.5) { o.T = Math.min(o.T, 0.09 / Math.max(0.05, 1 - o.s)); o.on = 1; } // on : pressé, il n'attend plus sa phase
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
  G.sw = sw; G.mv = moving; const step = spd * cyc * (1 - sw), top = clamp(PGAIT.heel * step / L, 0.2, PGAIT.heelMax) * (B.toeK || 1), str = moving ? PGAIT.strike * Math.min(1, B.mov) * clamp(step / L, 0.2, 1) * (B.toeK || 1) * (1 - 0.6 * B.run) : 0; G.str = str; // chemin d'un appui (m) ; talon au départ, pointe à l'attaque : un petit pas roule peu
  const ux = spd > 0.05 ? B.vx / spd : 0, uz = spd > 0.05 ? B.vz / spd : 0, hl = (moving ? PGAIT.lift + (PGAIT.kick * clamp(spd / 4, 0.5, 1) - PGAIT.lift) * B.run : PGAIT.lift * 0.6) * L * (B.lift || 1);
  for (let i = 0; i < 2; i++) {
    const f = F[i];
    if (!f.sw) { // posé : rien ne bouge ; il se met à plat, puis le talon se lève jusqu'à ce que la pointe quitte le sol
      f.st += dt; const q = moving ? stanceAt(B, i, sw) : 0, e = clamp((q - PGAIT.off) / (1 - PGAIT.off), 0, 1);
      const want = moving && f.st > PGAIT.flat * cyc * (1 - sw) * 0.5 ? top * e ** PGAIT.ease : 0; // posé en retard : il n'est pas déjà sur la pointe
      if (f.pit < 0 || (!moving && f.pit > 0)) { f.pit += (f.pit < 0 ? 1 : -1) * Math.min(Math.abs(f.pit), dt * (moving ? 2 * PGAIT.strike / Math.max(0.08, PGAIT.flat * cyc * (1 - sw)) * 0.6 : 5)); if (f.pit < 0 || !moving) continue; }
      f.pit += clamp(want - f.pit, -dt * 6, dt * 11); continue;
    }
    { const w = (((i ? 0.5 : 0) - B.ph + 1) % 1), rem = Math.max(dt, moving && w < sw + 0.1 && f.on < 1 ? Math.min((1 - f.s) * PGAIT.swMax, w * cyc) : (1 - f.s) * (moving ? f.T : Math.min(f.T, 0.42))); f.T = Math.max(0.05, rem / Math.max(0.02, 1 - f.s)); f.s = Math.min(1, f.s + (1 - f.s) * dt / rem); } const left = (1 - f.s) * f.T; // il se pose à son temps de phase, même si l'allure presse
    neutralOf(B, f.side, NO); f.tx = NO[0]; f.tz = NO[1];
    if (moving) { const ahead = step * PGAIT.fore; f.tx += B.vx * left + ux * ahead; f.tz += B.vz * left + uz * ahead; } // là où le corps sera quand il se posera, plus la part de l'appui devant la hanche (plus loin derrière que devant : le pied de derrière roule sur sa pointe)
    f.ty = ground(f.tx, f.tz);
    const e = sm(f.s) + (f.s - sm(f.s)) * 0.4 * B.run, arc = Math.sin(Math.PI * f.s ** 0.8) ** (1 + 0.8 * B.run), tyaw = B.yaw + f.side * PGAIT.toe + clamp(yr * (left + PGAIT.ahead), -1.2, 1.2);
    f.x = f.fx + (f.tx - f.fx) * e; f.z = f.fz + (f.tz - f.fz) * e;
    f.y = Math.max(f.fy + (f.ty - f.fy) * e, ground(f.x, f.z) + hl * 0.35 * arc) + hl * arc; // au-dessus de ce qui dépasse en chemin
    f.yaw = f.fyaw + wrap(tyaw - f.fyaw) * e;
    const x = Math.min(1, f.s / PGAIT.down); f.pit = f.p0 * Math.max(0, 1 + x * x * (2 * x - 3) + PGAIT.push * x * (1 - x) * (1 - x)) - str * sm((f.s - 0.42) / 0.5); // le talon finit de monter, retombe à mi-vol ; la pointe se relève pour l'attaque
    if (f.s >= 1) { f.sw = 0; f.x = f.tx; f.z = f.tz; f.y = f.ty; f.yaw = tyaw; f.st = 0; G.land = i; G.idle = 0; }
  }
  return G;
}

// Il se met en route selon (vx, vz) : la phase où part tout de suite le pied le plus en arrière, l'autre pousse. Sans cela, le premier pas attendait son tour, jambe étirée derrière.
gaitStep.first = (G, B, vx, vz) => { const e = G.f.map((f) => (f.x - B.x) * vx + (f.z - B.z) * vz), i = e[1] < e[0] ? 1 : 0; return (i ? 0.5 : 1) - PGAIT.sw - 0.01; };

// Cheville d'un pied qui roule (o = [x, y, z]) : talon levé (pit > 0), il pivote sur la plante ; pointe relevée (pit < 0), sur le talon.
// (f.x, f.z) est la cheville du pied à plat ; ank : cheville au-dessus de la semelle.
export function ankleOf(f, B, ank, o, pit = f.pit) {
  const L = B.leg, c = Math.cos(pit), s = Math.sin(pit);
  let a, u; if (pit >= 0) { const b = (PGAIT.ball + (PGAIT.tip - PGAIT.ball) * sm(pit / 0.7)) * L; a = b * (1 - c) + ank * s; u = b * s + ank * (c - 1); } else { const h = PGAIT.heelB * L; a = h * (c - 1) + ank * s; u = -h * s + ank * (c - 1); }
  o[0] = f.x + Math.sin(f.yaw) * a; o[1] = f.y + ank + u; o[2] = f.z + Math.cos(f.yaw) * a; return o;
}
const AO = [0, 0, 0];
// Talon levé (au moins ce que veut la marche : f.pit) juste assez pour que la jambe (longueur R) atteigne la hanche (j = [x, y, z]) : pied d'appui resté derrière. Rend l'angle.
export function heelFor(f, B, ank, j, R, top) {
  if ((f.x - j[0]) * Math.sin(B.yaw) + (f.z - j[2]) * Math.cos(B.yaw) > 0) return f.pit; // devant : le talon reste
  const far = (p) => { ankleOf(f, B, ank, AO, p); return Math.hypot(AO[0] - j[0], AO[1] - j[1], AO[2] - j[2]) > R; };
  if (!far(f.pit) || top <= f.pit) return f.pit;
  if (far(top)) return top;
  let a = f.pit, b = top; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (far(m)) a = m; else b = m; }
  return b;
}
export function riseOf(B) { return PGAIT.rise * (0.35 + 0.65 * clamp(B.mov || 0, 0, 1)); } // talon levé au plus : franc en marche, discret à l'arrêt

// Hauteur (monde) où les jambes portent la hanche : celle que donne le genou de chaque jambe d'appui (kneeOf), pesée par la charge qu'elle
// porte (tout passe de l'une à l'autre pendant le double appui) ; jamais plus haut que ce que les pieds permettent (le pied resté derrière
// peut lever le talon, pas celui de devant). hx, hz : centre du bassin ; ank : cheville au-dessus de la semelle. NaN : en l'air.
export function hipHeight(G, B, hx, hz, ank) {
  let cap = Infinity, sum = 0, w = 0; const L = B.leg, R = L * PGAIT.reach, c = Math.cos(B.yaw), s = Math.sin(B.yaw), top = riseOf(B), sw = G.sw || PGAIT.sw, dbl = Math.max(0.08, (0.5 - sw) / (1 - sw)), mv = G.mv ? Math.min(1, B.mov) : 0;
  const k = mv * clamp((Math.hypot(B.vx, B.vz) * (B.cyc || 1) * (1 - sw)) / L, 0.25, 1);
  for (let i = 0; i < 2; i++) {
    const f = G.f[i], jx = hx + c * B.hw * f.side, jz = hz - s * B.hw * f.side;
    if (f.sw) { // pied en vol : il ne porte rien, mais le bassin descend déjà vers là où il se posera
      if (f.s < 0.45) continue; LF.x = f.tx; LF.y = f.ty; LF.z = f.tz; LF.yaw = f.yaw; ankleOf(LF, B, ank, AO, -(G.str || 0));
      const left = (1 - f.s) * f.T, d = Math.hypot(AO[0] - jx - B.vx * left, AO[2] - jz - B.vz * left), e = 1 - (f.s - 0.45) / 0.55, r = L * PGAIT.land; // la hanche d'alors
      cap = smin(cap, AO[1] + Math.sqrt(Math.max(r * r * 0.09, r * r - d * d)) + e * e * 0.7 * L); continue;
    }
    ankleOf(f, B, ank, AO); let d = Math.hypot(AO[0] - jx, AO[2] - jz), lim = AO[1] + Math.sqrt(Math.max(R * R * 0.09, R * R - d * d));
    const q = mv ? stanceAt(B, i, sw) : 0.5, kn = kneeOf(q, k), l = L * Math.cos(kn / 2), dq = mv ? Math.min(d, Math.abs(q - PGAIT.fore) * k * L + 0.06 * L + (1 - mv) * L) : d, h = AO[1] + Math.sqrt(Math.max(l * l * 0.09, l * l - dq * dq)), o = 1 - mv + mv * (sm(q / dbl) * (1 - sm((q - 1 + dbl) / dbl)) + 1e-3);
    sum += h * o; w += o;
    if ((f.x - jx) * s + (f.z - jz) * c < 0 && top > f.pit) { ankleOf(f, B, ank, AO, top); d = Math.hypot(AO[0] - jx, AO[2] - jz); lim = Math.max(lim, AO[1] + Math.sqrt(Math.max(R * R * 0.09, R * R - d * d))); }
    cap = smin(cap, lim);
  }
  const y = w ? sum / w : cap; if (!(B.run > 0.01) || !G.mv) return w ? smin(y, cap) : cap === Infinity ? NaN : cap;
  const yr = (G.gy || 0) + ank + L * (Math.cos(PGAIT.crouch / 2) + PGAIT.hop * (1 - Math.cos(4 * Math.PI * (B.ph - (1 - sw) / 2)))); // course : au plus bas à mi-appui, il s'envole entre deux pieds
  return smin(y === Infinity ? yr : y + (yr - y) * B.run, cap);
}
function smin(a, b) { if (a === Infinity) return b; if (b === Infinity) return a; const h = 0.02, d = Math.max(0, h - Math.abs(a - b)) / h; return Math.min(a, b) - d * d * h * 0.25; } // le plus bas des deux, sans cassure
const LF = { x: 0, y: 0, z: 0, yaw: 0, pit: 0 };
