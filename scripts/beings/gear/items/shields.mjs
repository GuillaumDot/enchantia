// scripts/beings/gear/items/shields.mjs — Rondache, bocle, écu et pavois : la face vers +Z, le haut vers +Y, la main au dos (origine).
import { item, wood, hide, OAK, ASH, LEATHER } from '../coat.mjs';
const cream = 0xc9bb98, red = 0x7a2a24, blue = 0x2e3e5a, ochre = 0xb08a3a;
// Peinture à la caséine sur planches : usée sur les arêtes, écaillée par plaques, le bois paraît dessous.
const painted = (P, c, col, along, base, k = 1) => { const w = along === 'y' ? c.x : c.y, pl = P.planks(w, 0.085), bois = P.wood(c, P.hex(base), { along, tone: pl.tone, seed: pl.seed, rings: 60 }), chip = P.sstep(0.6, 0.7, P.fbm(c.x * 17, c.y * 17, 3, 3) + 0.12 * pl.gap); return P.lum(P.mix(P.lum(P.hex(col), 0.85 + 0.25 * P.fbm(c.x * 60, c.y * 60, 1, 2)), bois, Math.min(1, chip * k + 0.5 * P.wear(c))), 1 - 0.55 * pl.gap); };
const back = (P, c, along, base) => { const pl = P.planks(along === 'y' ? c.x : c.y, 0.085); return P.lum(P.wood(c, P.hex(base), { along, tone: pl.tone, seed: pl.seed, rings: 60 }), 1 - 0.55 * pl.gap); };

export default [
  item('shield', 'shield', 256, 780, (K) => {
    K.disc({ r: 0.372, z0: 0.03, th: 0.018, dome: 0.024, seg: 20 }); K.rim({ r: 0.372, w: 0.024, t: 0.0045, z0: 0.03, z1: 0.048, seg: 20, mat: 'steel' }); K.boss({ r: 0.078, h: 0.055, flange: 0.026, z: 0.07, seg: 12, mat: 'steel' });
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; K.lathe([[0.012, 0], [0.01, 0.006], [0, 0.009]], { o: [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.051], axis: [0, 0, 1], seg: 6, tag: 'stud', mat: 'steel' }); }
    K.box([0, 0, 0.026], [0.032, 0.56, 0.014], { tag: 'batten', mat: 'wood' }); K.loopStrap([-0.05, 0.05, 0.028], [-0.05, -0.05, 0.028], [0, 0, -0.034], { w: 0.03 }); K.loopStrap([0.13, 0.07, 0.03], [0.13, -0.07, 0.03], [0, 0, -0.05], { w: 0.04 }); K.mark('strap', [0, 0, 0.028]);
  }, { skin: { planks: (c, P) => { if (c.nz < 0.3) return back(P, c, 'y', ASH); const a = Math.atan2(c.y, c.x), r = Math.hypot(c.x, c.y), q = Math.floor(((a / Math.PI * 4 + 8.5 + r * 1.1) % 8)), ring = Math.abs(r - 0.31) < 0.006 || Math.abs(r - 0.13) < 0.005; return painted(P, c, ring ? ochre : q & 1 ? cream : red, 'y', ASH); }, batten: wood(OAK) } }),

  item('buckler', 'shield', 128, 640, (K) => {
    K.lathe([[0, 0.038], [0.1, 0.034], [0.174, 0.024], [0.18, 0.028], [0.178, 0.034], [0.1, 0.044], [0.062, 0.047], [0.058, 0.066], [0.036, 0.09], [0.012, 0.098], [0, 0.1]], { axis: [0, 0, 1], side: [1, 0, 0], seg: 16, crease: 40, tag: 'face', mat: 'steel' }); K.lathe([[0.17, 0.021], [0.184, 0.024], [0.184, 0.034], [0.17, 0.038]], { axis: [0, 0, 1], side: [1, 0, 0], seg: 16, closed: true, uv: 'roll', crease: 60, tag: 'rim', mat: 'brass' });
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.lathe([[0.009, 0], [0.0075, 0.005], [0, 0.008]], { o: [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.038], axis: [0, 0, 1], seg: 6, tag: 'stud', mat: 'brass' }); } K.loopStrap([0, 0.055, 0.034], [0, -0.055, 0.034], [0, 0, -0.04], { w: 0.026, t: 0.012, mat: 'wood', tag: 'handle' }); K.mark('strap', [0, 0, 0.03]);
  }, { skin: { face: (c, P) => P.lum(P.steel(c, { along: 'x' }), 1 - 0.18 * P.sstep(0.7, 0.95, Math.abs(Math.sin(Math.hypot(c.x, c.y) * 190)))), handle: wood(OAK) } }),

  item('kite', 'shield', 256, 720, (K) => { // écu en amande : pointe en bas, haut arrondi
    const half = (y) => (y >= 0.18 ? 0.3 * Math.sqrt(Math.max(0, 1 - ((y - 0.18) / 0.33) ** 2)) : 0.3 * Math.max(0, 1 - ((0.18 - y) / 0.9) ** 1.75)), ys = [-0.72, -0.62, -0.5, -0.36, -0.2, -0.02, 0.16, 0.3, 0.41, 0.48, 0.505];
    K.shell({ ys, half: (y) => (y <= -0.72 ? 0 : Math.max(0.004, half(y))), bow: 0.075, wmax: 0.3, th: 0.017, z0: 0.045, n: 6 }); K.shellRim({ r: 0.0075 }); K.boss({ r: 0.06, h: 0.045, flange: 0.02, z: 0.064, seg: 10, mat: 'steel', c: [0, 0.14] });
    K.loopStrap([-0.06, 0.05, 0.038], [-0.06, -0.05, 0.038], [0, 0, -0.04], { w: 0.03 }); K.loopStrap([0.11, 0.075, 0.036], [0.11, -0.075, 0.036], [0, 0, -0.055], { w: 0.04 }); K.tube([[-0.2, 0.33, 0.016], [-0.1, 0.24, 0.028], [0.06, 0.24, 0.032], [0.2, 0.33, 0.016]], [0.013, 0.0025], { section: 'rect', side: [0, 1, 0], perPoint: false, tag: 'guige', mat: 'leather' }); K.mark('strap', [0, 0.28, 0.02]);
  }, { skin: { planks: (c, P) => { if (c.nz < 0.1) return back(P, c, 'y', OAK); const x = Math.abs(c.x), arm = x < 0.034 || Math.abs(c.y - 0.14) < 0.034, b = Math.abs(x - 0.042) < 0.004 || (x > 0.042 && Math.abs(Math.abs(c.y - 0.14) - 0.042) < 0.004); return painted(P, c, b ? ochre : arm ? cream : blue, 'y', OAK); } } }),

  item('pavise', 'shield', 256, 800, (K) => { // pavois : grand panneau à gouttière centrale, planté devant l'arbalétrier
    const ys = [-0.65, -0.62, -0.3, 0, 0.3, 0.56, 0.635, 0.65], half = (y) => (y > 0.6 ? 0.27 : y < -0.63 ? 0.28 : 0.31), ridge = (q, y) => 0.04 * Math.max(0, 1 - Math.abs(q) / 0.34) * (y > 0.6 ? 0.6 : 1);
    K.shell({ ys, half, bow: 0.03, wmax: 0.31, th: 0.024, z0: 0.034, n: 8, ridge }); K.shellRim({ r: 0.0085, mat: 'iron' });
    for (const y of [-0.5, 0.5]) for (const x of [-0.2, -0.13, 0.13, 0.2]) K.lathe([[0.011, 0], [0.009, 0.005], [0, 0.008]], { o: [x, y, 0.057], axis: [0, 0, 1], seg: 6, tag: 'stud', mat: 'iron' });
    K.loopStrap([-0.06, 0.06, 0.028], [-0.06, -0.06, 0.028], [0, 0, -0.04], { w: 0.034 }); K.loopStrap([0.13, 0.08, 0.026], [0.13, -0.08, 0.026], [0, 0, -0.05], { w: 0.044 }); K.box([0, -0.2, 0.012], [0.035, 0.62, 0.02], { tag: 'prop', mat: 'wood' }); K.mark('strap', [0, 0, 0.026]);
  }, { skin: { planks: (c, P) => { if (c.nz < 0.1) return back(P, c, 'y', ASH); const x = c.x, y = c.y, d = Math.abs(x) + Math.abs(y - 0.12) * 0.72, tower = Math.abs(x) < 0.09 && Math.abs(y - 0.1) < 0.13 && !(Math.abs(x) < 0.026 && y < 0.06) && !(y > 0.19 && P.fract(x * 22 + 0.25) < 0.5), frame = Math.abs(x) > 0.262 || Math.abs(y) > 0.585; return painted(P, c, frame ? 0x3a2f28 : tower ? ochre : d < 0.24 ? cream : (x > 0) === (y > 0.12) ? red : 0x3a5a3a, 'y', ASH); }, prop: wood(OAK) } })
];
