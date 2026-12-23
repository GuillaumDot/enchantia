// www/src/gfx_grip_tools.js — Les outils de travail tenus en main pendant le geste (rendu) : bêche (lame plate et poignée en D), pelle
// (cuiller large qui charge), houe, fourche à trois dents, pioche, faux, cognée, balai, scie, marteau, truelle, couteau, pinces, pilon,
// battoir, canne, louche, étrille, serpe, hachette, habit en couture, pièce d'étoffe, navette, perche de cuve. Volumes simples fusionnés (gfx_carry_kit : un appel de dessin par matière).
// Repère de grip.js : origine = prise de la main d'arrière (ou de la seule main), +Y vers le fer, +Z = face de la lame ou tranchant.
import { gearPack } from './gear_pack.js'; // l'outil modelé d'abord ; ces volumes tant que le fichier n'est pas arrivé
import { put, place, bakeKit, kitMesh, BOX, CYL, SPH, CONE, TOR, KC, METAL } from './gfx_carry_kit.js';

const PI = Math.PI, IRON = METAL.iron, ASH = 0x8a6a44, OLD = 0x6e5638;
const shaft = (L, y0, y1, r = 0.017, c = ASH) => put(L, CYL(7, r, r * 1.08), c, 0, (y0 + y1) / 2, 0, 1, y1 - y0, 1);
const knob = (L, y, c = OLD) => put(L, SPH(6, 5), c, 0, y, 0, 0.026, 0.022, 0.026);
const T = {
  spade: (L) => { put(L, BOX(), OLD, 0, -0.035, 0, 0.13, 0.026, 0.03); for (const x of [-0.055, 0.055]) put(L, BOX(), OLD, x, 0.02, 0, 0.02, 0.09, 0.022, 0, 0, x > 0 ? -0.35 : 0.35);
    shaft(L, 0.06, 0.95, 0.018); put(L, BOX(), IRON, 0, 0.97, 0, 0.19, 0.03, 0.035, 0, 0, 0, 1); put(L, BOX(), IRON, 0, 1.1, 0, 0.18, 0.25, 0.012, 0, 0, 0, 1);
    put(L, BOX(), IRON, 0, 0.99, 0, 0.05, 0.08, 0.03, 0, 0, 0, 1); },
  shovel: (L) => { knob(L, -0.02); shaft(L, -0.02, 1.06); put(L, CYL(6, 0.026, 0.02), IRON, 0, 1.07, 0, 1, 0.1, 1, 0, 0, 0, 1);
    put(L, BOX(), IRON, 0, 1.24, 0.02, 0.27, 0.26, 0.01, 0.22, 0, 0, 1); put(L, CONE(4), IRON, 0, 1.42, 0.06, 0.135, 0.12, 0.006, 0.22 + PI, PI / 4, 0, 1);
    for (const x of [-0.135, 0.135]) put(L, BOX(), IRON, x, 1.25, 0.045, 0.012, 0.26, 0.05, 0.22, 0, 0, 1); },
  hoe: (L) => { knob(L, -0.02); shaft(L, -0.02, 1.3); put(L, BOX(), IRON, 0, 1.3, 0.025, 0.035, 0.05, 0.06, 0, 0, 0, 1); put(L, BOX(), IRON, 0, 1.24, 0.1, 0.16, 0.16, 0.012, 1.2, 0, 0, 1); },
  fork: (L) => { knob(L, -0.02); shaft(L, -0.02, 1.25); put(L, BOX(), IRON, 0, 1.26, 0, 0.18, 0.03, 0.022, 0, 0, 0, 1);
    for (const x of [-0.075, 0, 0.075]) put(L, CYL(5, 0.005, 0.009), IRON, x, 1.42, 0.02, 1, 0.32, 1, 0.12, 0, 0, 1); },
  pick: (L) => { shaft(L, -0.04, 0.86, 0.02); put(L, BOX(), IRON, 0, 0.86, 0, 0.045, 0.05, 0.2, 0, 0, 0, 1);
    for (const z of [-1, 1]) put(L, CONE(5), IRON, 0, 0.84 - 0.03, z * 0.24, 0.024, 0.18, 0.024, z * (PI / 2 + 0.25), 0, 0, 1); },
  scythe: (L) => { knob(L, -0.02); shaft(L, -0.02, 1.5, 0.016); put(L, CYL(6, 0.014, 0.014), OLD, 0.1, 0.62, 0, 1, 0.16, 1, 0, 0, -PI / 2);
    for (let i = 0; i < 5; i++) { const a = 0.15 + i * 0.16; put(L, BOX(), IRON, 0, 1.47 - i * 0.012 - a * a * 0.12, 0.05 + i * 0.12, 0.008, 0.06 - i * 0.008, 0.13, a, 0, 0, 1); } },
  felling: (L) => { shaft(L, -0.03, 0.82, 0.019); put(L, BOX(), IRON, 0, 0.78, 0.03, 0.035, 0.08, 0.1, 0, 0, 0, 1); put(L, BOX(), IRON, 0, 0.78, 0.1, 0.02, 0.16, 0.06, 0, 0, 0, 1);
    put(L, BOX(), IRON, 0, 0.78, -0.035, 0.04, 0.06, 0.035, 0, 0, 0, 1); },
  broom: (L) => { shaft(L, -0.02, 1.08, 0.015, OLD); put(L, CYL(8, 0.035, 0.09), KC.straw, 0, 1.25, 0, 1, 0.36, 0.55); put(L, CYL(8, 0.04, 0.04), KC.rope, 0, 1.1, 0, 1, 0.04, 0.6); },
  saw: (L) => { put(L, BOX(), OLD, 0, 0, 0, 0.03, 0.12, 0.07); put(L, BOX(), IRON, 0, 0.36, 0.01, 0.006, 0.6, 0.1, 0, 0, 0, 1); },
  hammer: (L) => { shaft(L, -0.06, 0.28, 0.015); put(L, BOX(), IRON, 0, 0.29, 0.01, 0.045, 0.045, 0.13, 0, 0, 0, 1); },
  trowel: (L) => { put(L, CYL(6, 0.017, 0.017), OLD, 0, 0, 0, 1, 0.11, 1); put(L, BOX(), IRON, 0, 0.08, 0.02, 0.01, 0.06, 0.04, 0, 0, 0, 1); put(L, CONE(3), IRON, 0, 0.18, 0.04, 0.07, 0.17, 0.006, 0, 0, 0, 1); },
  knife: (L) => { put(L, CYL(6, 0.015, 0.016), OLD, 0, 0, 0, 1, 0.11, 1); put(L, BOX(), IRON, 0, 0.13, 0.004, 0.006, 0.15, 0.026, 0, 0, 0, 1); put(L, CONE(3), IRON, 0, 0.22, 0.004, 0.013, 0.04, 0.004, 0, 0, 0, 1); },
  tongs: (L) => { for (const z of [-1, 1]) put(L, BOX(), IRON, 0, 0.18, z * 0.012, 0.012, 0.52, 0.01, z * 0.04, 0, 0, 1); },
  pestle: (L) => { put(L, CYL(7, 0.018, 0.026), 0xb0a890, 0, 0.08, 0, 1, 0.22, 1); put(L, SPH(7, 5), 0xb0a890, 0, 0.2, 0, 0.032, 0.03, 0.032); },
  beater: (L) => { shaft(L, -0.04, 0.3, 0.014, KC.straw); put(L, TOR(0.12, 10), KC.straw, 0, 0.44, 0, 0.12, 0.15, 0.12, 0, PI / 2, 0); },
  rod: (L) => { put(L, CYL(5, 0.005, 0.014), 0x6a5a40, 0, 0.95, 0, 1, 2.1, 1); put(L, TOR(0.2, 8), KC.linen, 0.03, 0.15, 0, 0.03, 0.03, 0.03); },
  ladle: (L) => { put(L, CYL(5, 0.01, 0.012), OLD, 0, 0.18, 0, 1, 0.46, 1); put(L, SPH(8, 5), OLD, 0, 0.44, 0.05, 0.06, 0.04, 0.06); },
  brush: (L) => { put(L, BOX(), OLD, 0, 0, 0.02, 0.06, 0.13, 0.03); put(L, BOX(), KC.straw, 0, 0, 0.05, 0.055, 0.12, 0.03); },
  seam: (L) => { const c = 0x6e4630; for (let q = 0; q < 6; q++) { const a = 0.15 + q * 0.19; put(L, CYL(9, 0.5, 0.5), q === 5 ? KC.linen : c, (q % 2 ? 0.012 : -0.008), -0.03 - q * 0.052, 0.012 + q * q * 0.0052, 0.2 + q * 0.022, 0.075, 0.05 - q * 0.004, a, 0, q % 2 ? 0.07 : -0.05); } put(L, CYL(4, 0.002, 0.003), 0xb8b4a8, 0.1, 0, 0.03, 1, 0.07, 1, 0, 0, 1.2); },
  drape: (L) => { const c = 0x7a3a28; put(L, CYL(7, 0.03, 0.03), c, 0, 0, 0, 1, 0.3, 1, 0, 0, PI / 2); put(L, BOX(), c, 0, -0.27, 0.028, 0.29, 0.54, 0.01, 0.03); put(L, BOX(), c, 0.01, -0.2, -0.028, 0.28, 0.4, 0.01, -0.04); put(L, BOX(), KC.linen, 0, -0.53, 0.036, 0.29, 0.02, 0.013, 0.03); },
  shuttle: (L) => { put(L, SPH(8, 6), OLD, 0, 0, 0, 0.024, 0.15, 0.018); put(L, CYL(7, 0.013, 0.013), KC.linen, 0, 0, 0.012, 1, 0.1, 1); },
  paddle: (L) => { shaft(L, -0.02, 1.15, 0.018, OLD); put(L, BOX(), OLD, 0, 1.25, 0, 0.11, 0.24, 0.022); },
  sickle: (L) => { put(L, CYL(6, 0.016, 0.018), OLD, 0, 0, 0, 1, 0.13, 1); put(L, TOR(0.06, 10, PI * 1.2), IRON, 0, 0.17, 0.09, 0.1, 0.1, 0.1, 0, PI / 2, -0.3, 1); },
  hatchet: (L) => { shaft(L, -0.04, 0.38, 0.016); put(L, BOX(), IRON, 0, 0.35, 0.05, 0.022, 0.1, 0.11, 0, 0, 0, 1); }
};

// Mesh neuf de l'outil `kind` (géométrie partagée) ; null si l'outil n'a pas de forme. userData.grip = kind.
export function toolMesh(kind) {
  const f = T[kind], pk = gearPack(kind === 'knife' ? kind : 't_' + kind); if (!f && !pk) return null;
  const L = []; if (!pk) f(L); const o = kitMesh(bakeKit('grip|' + kind, pk || place([], L, 0, 0, 0)), 'GripTool'); o.userData.grip = kind;
  return o;
}
toolMesh.has = (kind) => !!T[kind];
