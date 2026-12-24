// scripts/beings/species/vampire.mjs — Vampire des cryptes (Z4), PROVISOIRE : le corps de la goule (ghoul.mjs), repeint : peau de cire,
// restes d'un manteau de deuil sur le dos et les reins, cheveux noirs, yeux et bouche rouges. À remplacer un jour par un corps à lui,
// debout (le jeu ne connaît que la clé beast_vampire).
import ghoul from './ghoul.mjs';

let LAST = '';
export default {
  ...ghoul, key: 'beast_vampire', kind: 'vampire', mat: 'skin_vampire',
  mats: Object.fromEntries(Object.entries(ghoul.mats).map(([k, v]) => [k === 'skin_ghoul' ? 'skin_vampire' : k, k === 'eye_glow' ? { ...v, emissive: [0.85, 0.08, 0.05] } : v])),
  paint(c, K) {
    if (c.part !== undefined) LAST = c.part;
    const base = ghoul.paint.call(this, c, K), t = LAST[0] === '#' ? LAST.slice(LAST.indexOf(':') + 1) : c.tag, x = c.x, y = c.y, z = c.z, head = LAST === 'head';
    if (t === 'eye') return K.hex(0xff4a36);
    if (t === 'claw' || t === 'tooth') return base;
    const l = base[0] * 0.35 + base[1] * 0.45 + base[2] * 0.2; let col = K.mix(base, [0.93 * (l + 0.22), 0.87 * (l + 0.2), 0.84 * (l + 0.2)], 0.85); // cire pâle, le modelé de la goule reste
    const n = K.fbm(x * 14, y * 14, z * 14, 3), cloth = K.mix(K.hex(0x17131a), K.hex(0x3a141c), K.sstep(0.45, 0.7, n));
    const up = K.sstep(0.0, 0.35, c.ny), hem = 0.62 + 0.05 * (K.noise(x * 22, 1, z * 22) - 0.5); // le manteau : tout ce qui regarde le ciel, ourlet effiloché
    if (!head && t !== 'hand' && t !== 'foot' && t !== 'finger') col = K.mix(col, cloth, Math.max(up, t === 'belly' || t === 'pelvis' || t === 'back' ? 0.9 : 0) * K.sstep(hem - 0.03, hem + 0.02, y));
    if (head && t === 'skull') col = K.mix(col, K.hex(0x120f12), K.sstep(-0.1, 0.25, c.ny)); // cheveux noirs, plaqués
    if (head && (t === 'maw' || t === 'jaw')) col = K.mix(col, K.hex(0x5c0f12), 0.6);
    return col;
  }
};
