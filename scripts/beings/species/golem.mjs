// scripts/beings/species/golem.mjs — Golem des ruines (Z4), PROVISOIRE : le corps du troll (troll.mjs), sans défenses, repeint en pierre
// de taille : blocs clairs, joints sombres, traces de mousse au pied, runes pâles sur le poitrail, yeux froids. À remplacer un jour par un
// corps à lui, debout et bâti de moellons ; tout le jeu ne connaît que la clé beast_golem.
import troll from './troll.mjs';

const line = (v, step, w) => { const f = Math.abs(v / step - Math.round(v / step)) * step; return f < w ? 1 - f / w : 0; }; // proximité d'un joint régulier
export default {
  ...troll, key: 'beast_golem', kind: 'golem', mat: 'skin_golem',
  mats: { skin_golem: { rough: 0.96 }, eye_glow: { rough: 0.3, emissive: [0.3, 0.62, 0.8] }, teeth_bone: { rough: 0.9 } },
  parts(X) { const Y = Object.create(X); Y.tube = (p, r, o) => (o && o.tag === 'tusk' ? undefined : X.tube(p, r, o)); return troll.parts.call(this, Y); },
  paint(c, K) {
    if (c.tag === 'eye') return K.hex(0xbfe8f2);
    const x = c.x, y = c.y, z = c.z, n = K.fbm(x * 3 + 5, y * 3, z * 3, 3), g = K.fbm(x * 40, y * 40, z * 40, 2);
    let col = K.mix(K.hex(0x8d8a80), K.hex(0xb3ad9c), K.sstep(0.4, 0.7, n)); col = K.mix(col, K.hex(0x5f6063), K.sstep(0.5, 0.3, n) * 0.6);
    const row = Math.floor(y / 0.27), joint = Math.max(line(y, 0.27, 0.014), line((Math.abs(x) > 0.3 ? z : x) + row * 0.11, 0.34, 0.012)); // assises de pierre, décalées d'un rang à l'autre
    col = K.mix(col, K.hex(0x2b2a28), joint * 0.85);
    if (c.tag === 'rock') col = K.mix(col, K.hex(0xc2bca9), 0.35); // dalles du dos, plus claires
    col = K.mix(col, K.hex(0x46532f), K.sstep(0.55, 0.05, y) * K.sstep(0.42, 0.6, K.fbm(x * 6, y * 6, z * 6 + 3, 2)) * 0.8); // mousse au pied : il n'a pas bougé depuis longtemps
    const r = Math.hypot(x, y - 1.32); if (z > 0.35 && c.part !== 'head' && (Math.abs(r - 0.17) < 0.013 || (r < 0.17 && Math.abs(x) < 0.011))) col = K.hex(0x7fc4d6); // la rune qui le tient debout
    const k = 0.86 + 0.28 * (g - 0.5); return [col[0] * k, col[1] * k, col[2] * k];
  }
};
