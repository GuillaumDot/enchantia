// www/src/phys_body.js — Le corps physique (pur : ni Three, ni page, ni aléa). Ce qui remplace les clips hors combat : un buste en
// trois blocs (bassin, reins, poitrine) tenus par des ressorts, qui traînent quand le corps accélère, penchent dans les virages et
// les montées, se tordent à l'opposé du bassin à chaque pas ; des bras qui pendent comme des pendules et balancent à l'opposé des
// jambes ; une posture pour atteindre un point (jusqu'où plier les jambes, jusqu'où se pencher) ; le port de chacun (bearing.js,
// gait.js : l'âge, le métier, le tempérament, la masse) qui règle ressorts, ampleur et pas. Les gestes de contact (ramasser, donner,
// prendre, frapper à une porte, caresser, nourrir, poser) ne sont plus des clips : une intention (main, hauteur, rythme) dont le
// tempo et les événements sont ceux du clip qu'elle remplace (phys_act.js). Lu par phys_rig.js ; testé seul (test.html).

export const PHYS = { on: true }; // réglage « Corps des personnages » (ui_system.applySettings)
export const PB = Object.freeze({
  lean: 0.03, run: 0.16, slope: 0.6, inert: 0.03, turn: 0.035, // buste : par m/s, en course, par pente, retard à l'élan (par m/s²), dans le virage
  hipYaw: 0.11, hipRoll: 0.055, chest: 0.85, shift: 0.022, // bassin qui tourne et bascule à chaque pas, poitrine à l'opposé, poids d'un pied sur l'autre
  swing: 0.36, swRun: 0.78, elbow: 0.08, elRun: 1.42, armW: 10, armZ: 0.55, fore: 0.1, // bras : ampleur, coude, pendule (rad/s, amortissement) ; en course le pied est au plus loin devant un dixième de cycle avant de se poser
  bob: 0.12, drop: 0.5, bend: 1.25 // pied qui se pose : le bassin s'enfonce (m/s) ; posture d'atteinte : bassin baissé (× jambe), buste penché au plus
});
const NOB = { stoop: 0, chin: 0, chest: 0, lean: 0, amp: '', prof: '', tmp: '', rate: 1, sd: 0.5 }, NOG = { m: 1, tempo: 1 };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Réglages du corps d'un être d'après son port (u.bear) et sa démarche (u.gait). out réutilisé.
export function bodyParams(bear, gait, out = {}) {
  const b = bear || NOB, g = gait || NOG, prof = b.prof || '', tmp = b.tmp || '', amp = b.amp === 'a' ? 1.3 : b.amp === 'r' ? 0.7 : 1, m = g.m || 1;
  out.swing = amp * (prof === 'soldier' ? 0.8 : prof === 'old' ? 0.65 : prof === 'child' ? 1.25 : 1); // ampleur des bras
  out.stoop = b.stoop || 0; out.chin = b.chin || 0; out.chest = b.chest || 0; out.side = b.lean || 0;
  out.torsoW = (9 / Math.pow(m, 0.3)) * (prof === 'old' ? 0.8 : tmp === 'hot' ? 1.15 : 1); // raideur du buste : un corps lourd suit plus lentement
  out.torsoZ = prof === 'child' || tmp === 'jolly' ? 0.38 : prof === 'soldier' ? 0.75 : 0.55; // amortissement : l'enfant ballotte, le soldat se tient
  out.lift = prof === 'old' ? 0.6 : prof === 'child' ? 1.2 : prof === 'soldier' ? 1.05 : 1; // hauteur du pas (le vieux traîne les pieds)
  out.idleT = 0.32 / clamp(b.rate || 1, 0.7, 1.3); out.err = tmp === 'wary' || tmp === 'hot' ? 0.13 : prof === 'old' ? 0.22 : 0.17;
  out.bob = prof === 'old' ? 0.6 : prof === 'child' || tmp === 'jolly' ? 1.4 : 1; out.shift = prof === 'old' ? 0.6 : tmp === 'dreamy' ? 1.4 : 1;
  out.bend = prof === 'old' ? 0.7 : prof === 'child' ? 0.6 : 1; // l'enfant s'accroupit, le vieux se penche peu et plie les genoux
  out.sd = b.sd || 0; out.m = m; return out;
}

// Ressort amorti (Euler semi-implicite, pas borné) : S[i] valeur, S[i + 1] vitesse ; f : force en plus (inertie). Rend la valeur.
export function spring(S, i, target, w, z, dt, f = 0) {
  let n = Math.max(1, Math.ceil(dt * Math.max(30, w / 0.55) - 1e-6)); const k = dt / n; // un ressort raide se calcule en plusieurs pas : au-delà de w x k = 0,8 il s'emballe (le bassin, w = 32, à 30 images par seconde : corps projeté à l'infini)
  while (n--) { S[i + 1] += (w * w * (target - S[i]) - 2 * z * w * S[i + 1] + f) * k; S[i] += S[i + 1] * k; }
  return S[i];
}
export const SLOT = { pitch: 0, roll: 2, armL: 4, armR: 6, hip: 8, side: 10, n: 12 }; // place de chaque ressort dans l'état S (Float32Array)

// Buste : I = { spd, acc (m/s² vers l'avant), lat (m/s² vers la gauche), slope (montée +), ph, mov, run, bend (atteinte), mood [voûte, penché] }.
// Écrit dans o : pitch, roll (tout le buste), hipYaw, hipRoll (le bassin à chaque pas), chestYaw (la poitrine à l'opposé), breath.
export function torsoStep(S, P, I, t, dt, o) {
  const md = I.mood || NO2, mov = I.mov || 0, sw = -Math.cos((I.ph + PB.fore * I.run) * Math.PI * 2) * mov * (1 - I.run * 0.4); // le pied gauche se pose à la phase 0, le droit à 0,5 : la hanche avance avec son pied
  const pT = P.stoop * 0.55 + md[0] * 0.55 + md[1] + I.spd * PB.lean * (1 - I.run) + I.run * PB.run + clamp(I.slope, -0.5, 0.6) * PB.slope + (I.bend || 0);
  o.pitch = spring(S, SLOT.pitch, pT, P.torsoW, P.torsoZ, dt, -I.acc * PB.inert * P.torsoW * P.torsoW);
  o.roll = spring(S, SLOT.roll, clamp(I.lat * PB.turn, -0.18, 0.18) + P.side * 0.3, P.torsoW, P.torsoZ, dt, -I.lat * PB.inert * 0.5 * P.torsoW * P.torsoW);
  o.hipYaw = sw * PB.hipYaw * (1 + I.run * 0.3); o.hipRoll = -Math.sin((I.ph + 0.1) * Math.PI * 2) * PB.hipRoll * mov * (1 - 0.5 * I.run); // le bassin tombe du côté de la jambe en vol, une fois par pas (le buste le rattrape : phys_rig)
  o.chestYaw = -o.hipYaw * PB.chest * (1 + I.run * 0.3); o.breath = Math.sin(t * (1.5 + P.sd * 0.4)) * (0.018 + I.run * 0.02);
  return o;
}
const NO2 = [0, 0];

// Bras i (0 gauche, 1 droit) : un pendule mené à l'opposé de la jambe de son côté ; l'élan qui freine le jette en avant. Rend l'angle (avant +).
// Le pied gauche se pose, donc est le plus en avant, à la phase 0 : le bras gauche y est le plus en arrière (un cosinus, pas un sinus). Le
// ressort suit la cible avec un retard connu à la cadence du pas (I.cyc, s par cycle) : la cible prend la même avance, et son ampleur est
// corrigée du gain du ressort. Sans cela le bras arrivait un demi-cycle trop tard : avec la jambe de son côté, à l'amble.
const softP = (x) => 0.5 * (x + Math.sqrt(x * x + 0.04));
export function armStep(S, i, P, I, dt) {
  const mv = Math.min(1, I.mov * 1.2), slK = 1 + clamp(I.slope || 0, -0.4, 0.5) * 0.5, oneK = 1 + 0.15 * (I.one || 0);
  const amp = (PB.swing + (PB.swRun - PB.swing) * I.run) * P.swing * mv * Math.min(1, 0.4 + I.spd * 0.5) * slK * oneK;
  const r = Math.PI * 2 / clamp(I.cyc || 1, 0.35, 2.4) / PB.armW, re = 1 - r * r, im = 2 * PB.armZ * r, lead = Math.atan2(im, re), gain = Math.min(1.6, Math.hypot(re, im));
  const off = (-0.06 * (1 - I.run) - 0.42 * I.run) * mv; // repos : pend le long du corps ; course : épaule en arrière, coude à 90°
  const want = (i ? 1 : -1) * Math.cos((I.ph + PB.fore * I.run) * Math.PI * 2 + lead) * amp * gain + off;
  return spring(S, i ? SLOT.armR : SLOT.armL, want, PB.armW, PB.armZ, dt, -I.acc * 0.015 * PB.armW * PB.armW); // freinage doux sans jeter les bras devant
}
export function elbowOf(a, run, v = 0, mov = 1) {
  const x = a - clamp(v * 0.05, -0.3, 0.3), old = softP(a - clamp(v * 0.05, -0.25, 0.25)), m = clamp(mov, 0, 1);
  const rest = PB.elbow + old * 0.62, walk = PB.elbow + 0.01 + 0.15 * (1 + Math.tanh((x + 0.15) / 0.07));
  const runEl = PB.elRun + old * 0.22;
  return (rest + (walk - rest) * m) * (1 - run) + runEl * run; // coude presque tendu derrière, plié de 15 à 30° devant, en retard de 0,05 s
}

// Posture pour atteindre un point : ty hauteur au-dessus du sol (m), td distance devant le bassin (m), H hanche, T bassin -> épaule,
// A bras (m), P réglages. o = [bassin baissé (m), buste penché (rad), distance qui manque (m)]. Le moins de contorsion qui suffit.
export function reachPose(ty, td, H, T, A, P, o = [0, 0, 0]) {
  let best = 1e9; const bw = 1 / (P && P.bend ? P.bend : 1), dmax = PB.drop * H;
  for (let a = 0; a <= PB.bend + 1e-6; a += PB.bend / 12) for (let d = 0; d <= dmax + 1e-6; d += dmax / 10) {
    const sx = T * Math.sin(a), sy = H - d + T * Math.cos(a), gap = Math.max(0, Math.hypot(td - sx, ty - sy) - A * 0.9);
    const c = gap * 40 + a * a * bw + (d / H) * (d / H) * 3 * (P && P.bend ? P.bend : 1);
    if (c < best) { best = c; o[0] = d; o[1] = a; o[2] = gap; }
  }
  return o;
}

// Les gestes de contact faits par le corps : main (R, L, 2), hauteur par défaut (y, m) et distance (d) si rien n'est visé, mouvement
// tenu (tap : petits coups vers la surface, aux instants des événements ; rub : la main va et vient), paume ouverte (give).
export const INTENTS = Object.freeze({
  pickup: { hand: 'R', y: 0.05, d: 0.42 }, pickup_low: { hand: 'R', y: 0.05, d: 0.42 }, pickup_high: { hand: 'R', y: 1.75, d: 0.4 },
  give: { hand: 'R', y: 1.1, d: 0.55, open: 1 }, take: { hand: 'R', y: 1.1, d: 0.5 }, feed_hand: { hand: 'R', y: 1.0, d: 0.55, open: 1 },
  knock: { hand: 'R', y: 1.45, d: 0.42, tap: 1 }, pet: { hand: 'R', y: 0.8, d: 0.55, rub: 0.1 }, pet_high: { hand: 'R', y: 1.35, d: 0.5, rub: 0.1 },
  place: { hand: 'R', y: 0.05, d: 0.45 }, scoop: { hand: '2', y: 0.02, d: 0.5 }
});
