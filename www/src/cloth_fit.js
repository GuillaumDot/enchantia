// www/src/cloth_fit.js — Les pans qui suivent les jambes (pur, rendu seulement). Le tabard et le tablier des modèles .glb pendent
// du bassin seul, comme des planches : en marchant, la cuisse qui avance traverse le pan de devant, celle qui recule le pan de
// derrière. Comme les jupes de Red Dead Redemption, le bas du pan prend une part du mouvement de la cuisse de son côté : il s'ouvre
// sur la jambe qui avance, se replie sur celle qui recule, et le milieu suit les deux à moitié. Rien ne bouge au-dessus des hanches.
// Une fois par géométrie, au chargement (human_rig.bindPiece) ; 0 calcul par image, 0 os de plus (les cuisses sont déjà dans la peau).

// Par pièce : haut et bas de la zone qui suit (m, pose de repos), part de la cuisse tout en bas, demi-largeur du partage gauche/droite.
export const FIT = Object.freeze({ hm_tabard: { top: 1.02, bot: 0.5, w: 0.6, half: 0.12 }, hm_apron: { top: 1.0, bot: 0.55, w: 0.5, half: 0.12 } });
const DONE = new WeakSet();
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// geo : { attributes: { position, skinIndex, skinWeight } } (BufferGeometry ou équivalent) ; bones : noms des os de la peau, dans
// l'ordre des indices. Rend le nombre de sommets repris (0 si la pièce n'est pas concernée ou déjà ajustée).
export function fitSkirt(key, geo, bones) {
  const f = FIT[key], A = geo && geo.attributes; if (!f || !A || DONE.has(geo)) return 0;
  const P = A.position, SI = A.skinIndex, SW = A.skinWeight, iL = bones.indexOf('UpperLeg_L'), iR = bones.indexOf('UpperLeg_R');
  if (!P || !SI || !SW || iL < 0 || iR < 0) return 0;
  let n = 0;
  for (let i = 0; i < P.count; i++) {
    const t = sstep(f.top, f.bot, P.getY(i)) * f.w; if (t <= 0.001) continue;
    const l = t * Math.max(0, Math.min(1, 0.5 + P.getX(i) / (2 * f.half))), inf = new Map(); // +X = gauche du corps (UpperLeg_L)
    for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > 0) { const b = SI.getComponent(i, k); inf.set(b, (inf.get(b) || 0) + w * (1 - t)); } }
    inf.set(iL, (inf.get(iL) || 0) + l); inf.set(iR, (inf.get(iR) || 0) + t - l);
    const top = [...inf].filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0) || 1;
    for (let k = 0; k < 4; k++) { SI.setComponent(i, k, top[k] ? top[k][0] : 0); SW.setComponent(i, k, top[k] ? top[k][1] / sum : 0); }
    n++;
  }
  SI.needsUpdate = SW.needsUpdate = true; DONE.add(geo);
  return n;
}
