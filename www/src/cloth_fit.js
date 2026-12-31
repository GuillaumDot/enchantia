// www/src/cloth_fit.js — Les pans qui suivent les jambes (pur, rendu seulement). Les jupes et les pans des modèles .glb pendent du
// bassin, comme des planches : en marchant, la cuisse qui avance traverse le pan de devant, celle qui recule le pan de derrière.
// Comme les jupes de Red Dead Redemption, le bas de chaque habit (tabard, tablier, tunique, gambison, mailles, gilet, haillons,
// robe) suit en entier la cuisse de son côté, le milieu les deux à moitié. Le partage commence sous l'articulation de la hanche
// (top 0,94) : plus haut, le pli rentrerait dans le ventre quand la cuisse se lève (assis). Rien ne bouge au-dessus des hanches. Les
// sommets que le modèle lie au bras ou à la main (bout de manche ballant à hauteur des hanches) restent au bras : sinon le poignet suit
// la cuisse (jusqu'à 39 % sur la robe) et traverse la jambe en marche (tools/skin.mjs les compte).
// Une fois par géométrie, au chargement (human_rig.bindPiece) ; 0 calcul par image, 0 os de plus (les cuisses sont déjà dans la peau).

// Par pièce : haut et bas de la zone qui suit (m, pose de repos), part de la cuisse tout en bas, demi-largeur du partage gauche/droite.
// Cape (cape: 1) : le modèle enveloppait les bras (flanc à 37 cm, bord de devant à 11 cm) et balançait d'un bloc sur l'os Cape : en
// marche le flanc balayait les bras et les mains. Comme les capes de Skyrim, elle garde son manteau sur les épaules puis tombe dans
// le dos, entre les bras : sous l'épaule (top -> mid) le bord de devant se replie sur le flanc, puis (mid -> bot) le flanc se range
// au bord du dos (half, edge). Aux épaules, le manteau suit à moitié le haut du bras qui se lève (arm).
// Robe : la jupe suit la cuisse de son côté, et son bas (shin : haut, bas, part) le mollet : le talon qui recule ne sort plus du dos.
// Tunique : en course la cuisse se lève de 55° et l'ourlet (0,65 m), tout entier à la cuisse, tournait avec elle : le dos montait de
// 12 cm, le milieu du devant de 10 (encoche en triangle), mesurés par tools/skin.mjs --run. Le devant, sur la cuisse, la suit toujours
// en entier (sinon elle le perce) ; le dos ne la suit qu'en partie (back) et le milieu reste au bassin, pendu entre les jambes (mid).
const ROBE = { top: 0.94, bot: 0.78, w: 1, half: 0.07, shin: [0.52, 0.36, 1] }, SKIRT = { top: 0.94, bot: 0.78, w: 1, half: 0.07 }, TUNIC = { top: 0.94, bot: 0.78, w: 1, half: 0.07, back: 0.45, mid: 0.3 };
export const FIT = Object.freeze({ hm_tabard: SKIRT, hm_apron: SKIRT, hm_robe: ROBE, hm_robe_f: ROBE, hm_gown: ROBE, hm_habit: ROBE, hm_surcot: ROBE, hm_coat: ROBE, hm_doublet: SKIRT, hm_smock: SKIRT, hm_tunic: TUNIC, hm_gambeson: SKIRT, hm_gambeson_f: SKIRT, hm_mail: SKIRT, hm_mail_f: SKIRT, hm_vest: SKIRT, hm_rags: SKIRT, hm_leather: SKIRT, hm_hide: SKIRT, hm_scale: SKIRT, hm_brigandine: SKIRT,
  hm_cloak: { cape: 1, top: 1.34, mid: 1.23, bot: 1.12, half: 0.215, edge: -0.15, arm: 0.5 }, hm_cloak_fur: { cape: 1, top: 1.34, mid: 1.23, bot: 1.12, half: 0.215, edge: -0.15, arm: 0.5 } });
const DONE = new WeakSet();
const armOf = (SI, SW, i, ARM) => { let a = 0; for (let k = 0; k < 4; k++) if (ARM.has(SI.getComponent(i, k))) a += SW.getComponent(i, k); return a; }; // part de bras et de main du modèle
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// geo : { attributes: { position, skinIndex, skinWeight } } (BufferGeometry ou équivalent) ; bones : noms des os de la peau, dans
// l'ordre des indices. Rend le nombre de sommets repris (0 si la pièce n'est pas concernée ou déjà ajustée).
export function fitSkirt(key, geo, bones) {
  const f = FIT[key], A = geo && geo.attributes; if (!f || !A || DONE.has(geo)) return 0;
  const P = A.position, SI = A.skinIndex, SW = A.skinWeight, iL = bones.indexOf('UpperLeg_L'), iR = bones.indexOf('UpperLeg_R');
  if (!P || !SI || !SW || iL < 0 || iR < 0) return 0;
  const B = (n) => bones.indexOf(n), ARM = new Set(bones.map((b, j) => (/^(UpperArm|LowerArm|Hand)_/.test(b) ? j : -1)).filter((j) => j >= 0));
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
      const zf = f.back == null ? 1 : f.back + (1 - f.back) * sstep(-0.04, 0.04, P.getZ(i)), xm = f.mid == null ? 1 : f.mid + (1 - f.mid) * sstep(0, f.half, Math.abs(x));
      const t = sstep(f.top, f.bot, y) * f.w * zf * xm; if (t <= 0.001 || armOf(SI, SW, i, ARM) > 0.001) continue; // manche et poignet (bras ballant à hauteur des hanches) : au bras, jamais à la cuisse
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
