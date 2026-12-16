// www/src/cloth_fit.js — Les pans qui suivent les jambes (pur, rendu seulement). Le tabard et le tablier des modèles .glb pendent
// du bassin seul, comme des planches : en marchant, la cuisse qui avance traverse le pan de devant, celle qui recule le pan de
// derrière. Comme les jupes de Red Dead Redemption, le bas du pan prend une part du mouvement de la cuisse de son côté : il s'ouvre
// sur la jambe qui avance, se replie sur celle qui recule, et le milieu suit les deux à moitié. Rien ne bouge au-dessus des hanches.
// Une fois par géométrie, au chargement (human_rig.bindPiece) ; 0 calcul par image, 0 os de plus (les cuisses sont déjà dans la peau).

// Par pièce : haut et bas de la zone qui suit (m, pose de repos), part de la cuisse tout en bas, demi-largeur du partage gauche/droite.
// Cape (cape: 1) : le modèle enveloppait les bras (flanc à 37 cm, bord de devant à 11 cm) et balançait d'un bloc sur l'os Cape : en
// marche le flanc balayait les bras et les mains. Comme les capes de Skyrim, elle garde son manteau sur les épaules puis tombe dans
// le dos, entre les bras : sous l'épaule (top -> mid) le bord de devant se replie sur le flanc, puis (mid -> bot) le flanc se range
// au bord du dos (half, edge). Aux épaules, le manteau suit à moitié le haut du bras qui se lève (arm).
// Robe : la jupe suit la cuisse de son côté, et son bas (shin : haut, bas, part) le mollet : le talon qui recule ne sort plus du dos.
const ROBE = { top: 0.95, bot: 0.45, w: 0.55, half: 0.12, shin: [0.52, 0.15, 0.75] };
export const FIT = Object.freeze({ hm_tabard: { top: 1.02, bot: 0.5, w: 0.6, half: 0.12 }, hm_apron: { top: 1.0, bot: 0.55, w: 0.5, half: 0.12 }, hm_robe: ROBE, hm_robe_f: ROBE,
  hm_cloak: { cape: 1, top: 1.34, mid: 1.23, bot: 1.12, half: 0.215, edge: -0.15, arm: 0.5 }, hm_cloak_fur: { cape: 1, top: 1.34, mid: 1.23, bot: 1.12, half: 0.215, edge: -0.15, arm: 0.5 } });
const DONE = new WeakSet();
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// geo : { attributes: { position, skinIndex, skinWeight } } (BufferGeometry ou équivalent) ; bones : noms des os de la peau, dans
// l'ordre des indices. Rend le nombre de sommets repris (0 si la pièce n'est pas concernée ou déjà ajustée).
export function fitSkirt(key, geo, bones) {
  const f = FIT[key], A = geo && geo.attributes; if (!f || !A || DONE.has(geo)) return 0;
  const P = A.position, SI = A.skinIndex, SW = A.skinWeight, iL = bones.indexOf('UpperLeg_L'), iR = bones.indexOf('UpperLeg_R');
  if (!P || !SI || !SW || iL < 0 || iR < 0) return 0;
  const B = (n) => bones.indexOf(n);
  if (f.cape && (B('UpperArm_L') < 0 || B('UpperArm_R') < 0)) return 0;
  let n = 0;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), inf = new Map(), add = (b, w) => inf.set(b, (inf.get(b) || 0) + w);
    if (f.cape) { // s : flanc et devant (ni le dos, ni le col)
      const z = P.getZ(i), ax = Math.abs(x), sd = x > 0 ? 1 : -1, s = sstep(-0.17, -0.05, z) * sstep(0.14, 0.22, ax); if (s <= 0.001 && ax <= f.half) continue;
      const t1 = sstep(f.top, f.mid, y), t2 = sstep(f.mid, f.bot, y); let px = ax, pz = z;
      if (pz > 0.02) { px += (Math.max(px, 0.34) - px) * t1; pz += (0.02 - pz) * t1; } // le bord de devant se replie sur le flanc
      if (px > f.half || pz > f.edge) { const ex = Math.min(px, f.half), ez = Math.min(pz, f.edge); px += (ex - px) * t2; pz += (ez - pz) * t2; } // le flanc se range au bord du dos
      P.setX(i, sd * px); P.setZ(i, pz);
      const a = f.arm * s * sstep(1.45, 1.38, y) * sstep(1.15, 1.28, y), ua = B(sd > 0 ? 'UpperArm_L' : 'UpperArm_R'); if (a <= 0.001) { n++; continue; }
      for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > 0) add(SI.getComponent(i, k), w * (1 - a)); }
      add(ua, a);
    } else {
      const t = sstep(f.top, f.bot, y) * f.w; if (t <= 0.001) continue;
      const l = t * Math.max(0, Math.min(1, 0.5 + x / (2 * f.half))); // +X = gauche du corps (UpperLeg_L)
      for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > 0) add(SI.getComponent(i, k), w * (1 - t)); }
      const sh = f.shin ? sstep(f.shin[0], f.shin[1], y) * f.shin[2] : 0, jL = sh ? B('LowerLeg_L') : -1, jR = sh ? B('LowerLeg_R') : -1, k2 = jL < 0 || jR < 0 ? 0 : sh;
      add(iL, l * (1 - k2)); add(iR, (t - l) * (1 - k2)); if (k2) { add(jL, l * k2); add(jR, (t - l) * k2); }
    }
    const top = [...inf].filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0) || 1;
    for (let k = 0; k < 4; k++) { SI.setComponent(i, k, top[k] ? top[k][0] : 0); SW.setComponent(i, k, top[k] ? top[k][1] / sum : 0); }
    n++;
  }
  SI.needsUpdate = SW.needsUpdate = true; if (f.cape) { if (P.data) P.data.needsUpdate = true; else P.needsUpdate = true; } DONE.add(geo);
  return n;
}
