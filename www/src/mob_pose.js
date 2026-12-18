// www/src/mob_pose.js — Les bêtes qui se battent, en chiffres (pur, ni rendu ni DOM ni aléa ; lu par beast_gait, beast_still, fight_fx, mob_fx).
// Attaque propre à l'anatomie, en trois temps lisibles (anticipation | actif | récupération, secondes) : le loup se ramasse, bondit de
// 0,5 m et mord puis secoue ; l'ours se dresse (tronc à -0,28 au plus), abat une patte en arc (hanche à 0,75 au plus) et retombe de tout son
// poids ; le sanglier baisse la tête, charge et frappe de bas en haut ; le cerf baisse les bois puis les relève d'un coup (+0,6) ; le wyrm
// recule en S puis se détend. Le contact (sang, étincelles, la cible qui encaisse) tombe au milieu du temps actif : contactOf.
// Fausse charge (bête repue qui intimide) : course 1,2 s, freinage 0,3 s à 2,5 m (antérieurs plantés, l'avant relevé de -0,25), recul
// lent de deux pas. Menace (grognement) : dos voûté +0,15, bassin -0,05, genoux raides (0,2 au plus), tête vers la cible (±0,9).
// Boiterie : la patte blessée ne porte que 30 % (raide, 0,3 au plus), le tronc plonge et roule du côté sain à son appui.
export const BSTRIKE = Object.freeze({ bite: [0.25, 0.1, 0.35], rear: [0.45, 0.15, 0.5], ram: [0.35, 0.12, 0.4], toss: [0.3, 0.12, 0.45], wyrm: [0.5, 0.15, 0.6] });
const REACHZ = { bite: 0.5, rear: 0.15, ram: 0.6, toss: 0.3, wyrm: 1.1 }; // avancée du tronc au contact (m)
export const MOBP = Object.freeze({ rearP: 0.28, paw: 0.75, biteZ: 0.5, toss: 0.6, stop: 0.05, cue: 0.45,
  growl: Object.freeze({ pitch: 0.15, low: 0.05, knee: 0.2, aim: 0.9 }),
  bluff: Object.freeze({ run: 1.2, brake: 0.3, back: 0.9, stop: 2.5, pitch: -0.25, plant: -0.45, over: 0.25 }),
  limp: Object.freeze({ load: 0.3, knee: 0.3, drop: 0.06, roll: 0.1, dip: 0.18 }) });

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);
const T3 = (st) => BSTRIKE[st] || BSTRIKE.bite;

export const strikeLen = (st) => { const T = T3(st); return T[0] + T[1] + T[2]; };
export const contactOf = (st) => { const T = T3(st); return T[0] + T[1] * 0.5; }; // l'instant où la dent, la patte, la corne touche
export const reachZ = (st) => REACHZ[st] || REACHZ.bite;

// Pose de l'attaque st à t secondes du départ, dans out : crouch (se ramasse 0..1), lunge (élan 0..1), z (tronc en avant, m), rear (dressé
// 0..1), hd (tête, + = vers le bas), f0 / f1 (hanches des antérieurs gauche / droit, - = vers l'avant), land (bassin, en hauteurs de hanche),
// shake (secousse de tête 0..1).
export function strikePose(st, t, out) {
  const T = T3(st), a = sm(0, T[0], t), x = cl((t - T[0]) / T[1]), up = sm(0, 1, x), r = cl((t - T[0] - T[1]) / T[2]), e = 1 - sm(0, 1, r);
  out.crouch = 0; out.lunge = 0; out.z = 0; out.rear = 0; out.hd = 0; out.f0 = 0; out.f1 = 0; out.land = 0; out.shake = 0;
  if (st === 'rear') { // se dresse, abat la patte en arc, retombe de tout son poids
    out.rear = a * (1 - sm(0, 0.6, r)); out.f1 = -0.5 * out.rear;
    out.f0 = Math.max(-MOBP.paw, -0.5 * out.rear - 0.25 * a * (1 - up) + 0.45 * up * e);
    out.lunge = 0.5 * up * e; out.z = REACHZ.rear * up * e; out.hd = -0.15 * out.rear + 0.25 * bump(x);
    out.land = -0.08 * bump((r - 0.3) / 0.35) + 0.03 * bump((r - 0.62) / 0.3);
  } else if (st === 'ram') { // tête basse, charge, coup de boutoir vers le haut
    out.crouch = 0.2 * a * (1 - up); out.hd = a * (0.5 - 0.85 * up) * e; out.lunge = up * e; out.z = -0.1 * a * (1 - up) + REACHZ.ram * up * e;
  } else if (st === 'toss') { // baisse les bois, puis les relève d'un coup
    out.hd = a * (0.55 - (0.55 + MOBP.toss) * up) * e; out.lunge = 0.5 * up * e; out.z = REACHZ.toss * up * e;
  } else if (st === 'wyrm') { // recule en S, se détend
    out.rear = a * e; out.z = -0.25 * a * (1 - up) + REACHZ.wyrm * up * e; out.lunge = up * e;
  } else { // morsure : se ramasse, bondit, mord, secoue
    out.crouch = 0.8 * a * (1 - x); out.lunge = up * e; out.z = MOBP.biteZ * up * e;
    out.hd = 0.15 * a * (1 - x) - 0.25 * bump(x) + 0.3 * sm(0.4, 1, x) * e; out.f0 = out.f1 = -0.45 * bump(x) + 0.2 * a * (1 - x); out.shake = bump(r);
  }
  return out;
}

// Fausse charge à t secondes : out.d = part du chemin vers l'arrêt (0..1), out.brake (freinage 0..1 : antérieurs plantés, le tronc glisse
// en avant puis revient), out.back (recul 0..1), out.on.
export function bluffAt(t, out) {
  const B = MOBP.bluff, t1 = B.run, t2 = t1 + B.brake, t3 = t2 + B.back, back = sm(t2 + 0.1, t3, t);
  out.d = sm(0, t1, t) * (1 - back); out.brake = t >= t1 - 0.05 && t < t2 + 0.15 ? bump((t - t1 + 0.05) / (B.brake + 0.2)) : 0; out.back = back; out.on = t < t3 + 0.1;
  return out;
}

// Patte blessée d'une bête (0 AvG, 1 AvD, 2 ArG, 3 ArD ; -1 aucune) : plaie de 2 ou plus (ext.mk[0], zones bras = antérieurs, jambes =
// postérieurs), os brisé (ext.bone) ou membre perdu (injuryFlags 0..3). La plus atteinte d'abord.
export function limpLeg(mk0, bone, inj) {
  let best = -1, bv = 0;
  for (let i = 0; i < 4; i++) {
    const v = (((inj | 0) >> i) & 1) * 9 + (((bone | 0) >> i) & 1) * 5 + (((mk0 >>> 0) >> (4 + i * 2)) & 3);
    if (v >= 2 && v > bv) { bv = v; best = i; }
  }
  return best;
}
