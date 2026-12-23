// www/src/hall_plan.js — Les plans dessinés des grandes salles (pur) : une salle de trente cases ne se remplit pas au hasard, elle se
// compose. Chaque plan est un dessin vu de dessus : une lettre par case, le fond en haut, la façade et sa porte en bas. Principes tenus
// partout : on voit en entrant ce que la salle a d'important (l'âtre et le comptoir, l'autel, le trône) au bout d'une allée libre ; les
// gens s'assoient ensemble (tables longues, rangs de bancs) ; celui qui sert a sa place derrière son meuble ; les lits sont à l'écart.
// Chaque case libre rejoint la porte, chaque meuble utile touche une case libre (test « Plans dessinés »). Repère et sortie : ceux de
// room_plan.planRoom ({ k, use, sc, lx, lz, px, pz, rq, tx, tz }) ; une porte à droite se lit sur le dessin de la porte à gauche, retourné.
import { FOOT_DATA } from './foot_data.js';

// Lettre -> [modèle, usage, sens : quart de tour (0 vers la façade, 1 vers la droite, 2 vers le fond, -1 vers la gauche), 'w' dos au mur, échelle].
// Usage 'table' : plein, ne se sert pas (table, colonne, chandelier d'angle, lutrin, fonts).
export const GLYPH = Object.freeze({
  C: ['int_bar', 'bar', 0], E: ['int_bar', 'bar', 1], K: ['int_kegs', 'store', 'w'], H: ['int_hearth', 'hearth', 'w'], B: ['int_bed', 'bed', 'w'], D: ['int_bed_royal', 'bed', 'w'], T: ['int_table_long', 'table', 0], Y: ['int_table_long', 'table', 1], t: ['int_table_wood', 'table', 0],
  c: ['int_chest', 'chest', 'w'], u: ['int_cupboard', 'store', 'w'], o: ['int_bookshelf', 'store', 'w'], b: ['prop_barrel_02', 'store', 'w'], W: ['int_weapon_rack', 'store', 'w'],
  A: ['int_altar', 'altar', 0], L: ['int_lectern', 'table', 2], F: ['int_font', 'table', 0], P: ['int_pew', 'seat', 2], R: ['throne_z5', 'seat', 0, 1.12], q: ['throne_z5', 'seat', 0, 0.86], I: ['int_pillar', 'table', 0], x: ['int_candelabra', 'table', 0],
  j: ['prop_barrel_02', 'table', 'w'], // fût du décor, dans un coin où l'on ne passe pas
  v: ['', 'seat', 0], '^': ['', 'seat', 2], '>': ['', 'seat', 1], '<': ['', 'seat', -1] // siège du lieu (SEAT), tourné vers sa table
});
const SEAT = { castle: 'int_chair_wood', manor: 'int_chair_wood' }, S = (t) => t.trim().split(/\s*\/\s*/);
// Dessins par genre de salle, « largeur x profondeur » ; « L » en plus : la porte est à deux cases à gauche du milieu.
export const DRAWN = Object.freeze({
  tavern: { '7x5': S('K..H.BB / CC....c / ....... / >Y<.>Y< / jY<.>Yj'), '7x5L': S('BB.H..K / c....CC / ....... / v..>Y<v / t..>Yjt'), '7x4': S('K..H.BB / CC....c / jv...vv / TT<.>TT'), '7x4L': S('BB.H..K / c....CC / ....vvj / j..>TTT'),
    '7x3': S('KuH..BB / .E..... / ....>t<'), '5x5': S('KuH.B / .E... / ...vv / >t.TT / x^.^j'), '5x4': S('KuH.B / .E... / ...vv / >t.TT'), '3x6': S('K.. / CC. / v.. / t.. / ^.H / b.B'), '3x5': S('K.. / CC. / v.. / t.H / ^.B') },
  inn: { '7x5': S('K..HcBB / CC....B / ......B / >Y<.>Y< / jY<.>Yj'), '7x5L': S('BBcH..K / B....CC / B...... / ...>Y<v / j..>Yjt') }, // l'auberge-relais : quatre lits à louer
  temple: { '5x6': S('x.A.x / L.... / PP.PP / ..... / PP.PP / c...F'), '5x5': S('x.A.x / L.... / PP.PP / c...F / PP.PP'), '5x4': S('xLA.c / ..... / PP.PP / ....F'), '3x6': S('xAc / L.. / P.P / P.P / P.F / ...'), '3x5': S('xAc / L.. / P.P / P.P / F..'), '3x4': S('xAc / ... / P.P / P.P') },
  castle: { '7x7': S('x.qRq.x / H.....H / I.....I / >Y<.>Y< / >Y<.>Y< / ....... / W.....c'), '7x6': S('x.qRq.x / H.....H / I.....I / >Y<.>Y< / >Y<.>Y< / W.....c'), '7x5': S('x.qRq.x / H.....H / >Y<.>Y< / >Y<.>Y< / W.....c'),
    '5x6': S('xqRqx / H...H / vv.vv / TT.TT / ^^.^^ / W...c'), '5x5': S('xqRqx / H...H / vv.vv / TT.TT / W...c'), '5x4': S('xqRqx / H...W / vv.vv / TT.TT'), '3x4': S('qRq / ... / W.H / ...'), '3x3': S('qRq / ... / W.H') },
  manor: { '5x4': S('DoH.B / ....B / >t..c / x^..u'), '3x5': S('D.H / ..c / B.o / v.. / t.B'), '5x3': S('DoH.B / ..... / >t.cB') }, // le logis du roi
  keep: { '7x5': S('W.oH.BB / ....... / vv....c / TT..... / j^...WW'), '5x5': S('WoH.B / ....B / vv... / TT..c / j^..W'), '5x4': S('WoH.B / ....B / TT..c / j^..W'), '5x3': S('WoH.B / ..... / >t.cW'), '3x4': S('WHB / ... / t.. / ^.c') }
});
// Hauteur sous plafond des salles dessinées (m) : on lève la tête en entrant (room_profile.js).
export const HALL_H = Object.freeze({ tavern: 3.4, tavern_port: 3.4, inn: 3.4, temple: 5, chapel: 4.4, castle: 5.2, keep: 3.8, manor: 3.4 });
const KIND = { tavern: 'tavern', tavern_port: 'tavern', inn: 'inn', temple: 'temple', chapel: 'temple', castle: 'castle', manor: 'manor', keep: 'keep' };
const DIR = { 0: [0, 1], 1: [1, 0], 2: [0, -1], '-1': [-1, 0] };
const deep = (k, sc) => { const f = FOOT_DATA[k]; return f ? (-f[2] * sc) / 2 : 0.25; }; // de l'origine du modèle à son dos (cases)

// Le dessin d'une salle r (r.type, r.w, r.dp, r.col), lignes du fond à la façade, porte à sa colonne ; null : pas de dessin pour cette taille.
export function drawing(r) {
  const k = KIND[r.type], z = `${r.w}x${r.dp}${r.col ? 'L' : ''}`, d = k && ((DRAWN[k] || {})[z] || (k === 'inn' ? DRAWN.tavern[z] : null)); if (!d) return null;
  return r.col > 0 ? d.map((l) => [...l].reverse().map((c) => ({ '>': '<', '<': '>' })[c] || c).join('')) : d;
}
export function hallPlan(r) {
  const G = drawing(r); if (!G) return null;
  const hw = (r.w - 1) >> 1, z0 = 2 - r.dp, flip = r.col > 0, at = (x, z) => (G[z - z0] || '')[x + hw] || '#', out = [];
  for (let lz = z0; lz <= 1; lz++) for (let lx = -hw; lx <= hw; lx++) {
    const c = at(lx, lz), g = GLYPH[c]; if (!g) continue;
    let [k, use, rq, sc = 1] = g; if (!k) k = SEAT[KIND[r.type]] || 'int_bench'; if (flip && c === 'E') rq = -1;
    const it = { k, use, sc, lx, lz, px: lx, pz: lz, rq };
    if (rq === 'w') { // dos au mur : celui qui laisse une case libre devant, le fond d'abord
      const opt = [lz === z0 && 0, lx === -hw && 1, lx === hw && -1, lz === 1 && 2].filter((q) => q !== false), free = opt.find((q) => at(lx + DIR[q][0], lz + DIR[q][1]) === '.'); it.rq = free ?? opt[0] ?? 0;
      const [nx, nz] = DIR[it.rq], gap = 0.5 - deep(k, sc) - 0.02; it.px -= nx * gap; it.pz -= nz * gap;
    } else if (/^(int_altar|throne_z5)$/.test(k) && lz === z0) it.pz -= 0.5 - deep(k, sc) - (k === 'int_altar' ? 0.16 : 0.06);
    if (use === 'seat' && !/[PRq]/.test(c)) { const [nx, nz] = DIR[rq]; it.tx = lx + nx; it.tz = lz + nz; it.px += nx * 0.17; it.pz += nz * 0.17; } // on approche son siège de la table
    if (c === 'P') it.pz -= 0.1;
    out.push(it);
  }
  return out;
}
