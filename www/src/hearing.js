// www/src/hearing.js — La règle d'ouïe, une pour tous (pur, 0 DOM/Three/aléa). Ce qui arrive à une oreille : la force du bruit, la distance,
// ce qu'il traverse en chemin (un mur, une porte ouverte ou fermée, un plancher, la terre d'une cave), et ce qui le couvre (la pluie, le
// vent, la rivière). soundPath dit ce que le trajet laisse passer : lu par le moteur son (audio_space), par l'oreille de chaque habitant
// (npc_sense.hearScore) et par les conversations (listen.clarity). heroHears dit si le héros entend ce bruit, et combien : un bruit qui
// ne lui parvient pas n'est pas joué, et ne se voit pas. outdoors dit ce qui entre du dehors là où il se tient : sous un toit, la pluie et
// le vent s'assourdissent ; porte ouverte, ils reviennent ; sous terre, plus rien. Rien n'est sauvegardé.
import { getCell } from './grid.js';
import { roomAt, furnAt } from './interiors.js';
import { levelOf, realX } from './fold.js';
import { isOpen } from './doors.js';
import { getNpc } from './state.js';
import { occlusion } from './audio_env.js';
import { HEARD, heardRange, heardOut } from './heard.js';
import { windVec } from './elem_phys.js';

// Chaque traversée : [part du son qui passe (amplitude), aigus gardés (Hz)]. open, shut : mur d'une maison, porte ouverte ou fermée ; up : étage et
// ses fenêtres ; cave ; floor : un ou deux planchers ; part : une cloison ; roof : sous un porche, une halle ; out : une maison, un
// rempart entre les deux dehors (le son en fait le tour). ref : distance (m) où un bruit a sa pleine force ; min : en dessous, le silence
// le mange ; mask : part du bruit de fond qu'il faut dépasser ; rain, storm, wind, water : ce que chacun couvre ; near : rivière (cases).
export const HEARING = Object.freeze({ open: [0.6, 5000], shut: [0.28, 900], up: [0.24, 1000], cave: [0.05, 300], floor: [[1, 20000], [0.3, 650], [0.1, 350]], part: [0.6, 3000], roof: [0.55, 3000], out: [0.65, 8200],
  deep: -1024, ref: 2.5, min: 0.02, mask: 0.9, rain: 0.07, storm: 0.16, snow: 0.02, wind: 0.045, windRef: 9, water: 0.07, near: 6 });
const P0 = {}, PATH = { gain: 1, hz: 20000, occ: 0 }, AIR = { gain: 1, hz: 18000 }, GOT = { k: 0, gain: 1, hz: 20000, occ: 0, d: 0 };
const pass = (o, q) => { o.gain *= q[0]; if (q[1] < o.hz) o.hz = q[1]; return o; };
const shell = (s, r, lv) => (lv > 0 ? HEARING.up : lv < 0 ? HEARING.cave : isOpen(s, r.id) ? HEARING.open : HEARING.shut); // ce qui sépare une pièce de la rue

// Du bruit en (bx, by) à l'oreille en (ax, ay), cases (repliées si l'un des deux est à un autre niveau, fold.js) : { gain 0..1, hz, occ 0..1 }.
export function soundPath(s, ax, ay, bx, by, out = PATH) {
  out.gain = 1; out.hz = 20000; out.occ = 0; if (!s || !s.grid) return out;
  ax = Math.round(ax); ay = Math.round(ay); bx = Math.round(bx); by = Math.round(by); if (ax === bx && ay === by) return out;
  if ((ax < HEARING.deep) !== (bx < HEARING.deep)) { out.gain = 0; out.hz = 200; out.occ = 1; return out; } // l'un sous terre, l'autre au jour
  const ra = roomAt(ax, ay), rb = roomAt(bx, by), la = ra ? roomAt.lv(ra, ax) | 0 : 0, lb = rb ? roomAt.lv(rb, bx) | 0 : 0;
  if (ra && ra === rb) { const n = Math.min(2, Math.abs(la - lb)); pass(out, n ? HEARING.floor[n] : furnAt.cut.line(ax, ay, bx, by) ? HEARING.part : HEARING.floor[0]); }
  else {
    if (ra) pass(out, shell(s, ra, la)); if (rb) pass(out, shell(s, rb, lb));
    const o = occlusion(s.grid, realX(ax), ay, realX(bx), by, (x, y) => { const r = ra || rb ? roomAt(x, y) : null; return !!r && (r === ra || r === rb); });
    if (o) pass(out, [1 - HEARING.out[0] * o, HEARING.out[1] * (1 - o) + 900]);
  }
  out.occ = Math.min(1, (1 - out.gain) * 1.5); return out;
}

// Ce qui entre du dehors (pluie, vent, oiseaux, rue) en (x, y) : { gain, hz }. roofed : sous un toit qui n'est pas une pièce (porche, halle).
export function outdoors(s, x, y, roofed = false, out = AIR) {
  out.gain = 1; out.hz = 18000; if (!s) return out;
  if (x < HEARING.deep) { out.gain = 0; out.hz = 200; return out; }
  const r = roomAt(x, y); return r ? pass(out, shell(s, r, roomAt.lv(r, x) | 0)) : roofed ? pass(out, HEARING.roof) : out;
}

// Le bruit continu qui couvre les autres là où l'on se tient (amplitude) : pluie, orage, vent, rivière ; ce qu'un toit en laisse passer.
export function coverAt(s, x, y) {
  if (!s || x < HEARING.deep) return 0;
  const w = s.weather | 0, H = HEARING; let v = w === 3 ? H.storm : w === 2 ? H.rain : w === 4 ? H.snow : 0;
  if (s.grid) { const X = realX(x); v += H.wind * Math.min(1, windVec(s, X, y).speed / H.windRef); let bd = H.near * H.near;
    for (let j = -H.near; j <= H.near; j += 2) for (let i = -H.near; i <= H.near; i += 2) { const d = i * i + j * j; if (d < bd && (getCell(s.grid, X + i, y + j) & 15) === 4) bd = d; }
    v += H.water * (1 - Math.sqrt(bd) / H.near); }
  return v * outdoors(s, x, y, false, {}).gain;
}

// Le héros entend-il un bruit de force loud (1 : une voix posée, un coup) parti de la case (x, y) ? { k : ce qui lui en arrive (0 : rien), gain, hz :
// ce que le trajet laisse passer, occ, d : mètres } (objet réutilisé). ear : { lx, lz (m), range, cover } déjà connus (moteur son).
export function heroHears(s, x, y, loud = 1, ear = null, out = GOT) {
  let ax, ay, range, cover; out.k = 0;
  if (ear) { ax = ear.lx / 2; ay = ear.lz / 2; range = ear.range; cover = ear.cover || 0; }
  else { if (!s || !(s.playerIdx >= 0)) return out; const p = getNpc(s, s.playerIdx, P0); ax = p.gridX; ay = p.gridY; range = heardRange(s); cover = coverAt(s, ax, ay); }
  const d = Math.hypot(realX(x) - realX(ax), y - ay) * 2; soundPath(s, ax, ay, x, y, out); out.d = d;
  const far = range < 0 ? 1 : 1 - (1 - HEARD.out[0]) * heardOut(d, range), got = loud * out.gain * far * HEARING.ref / Math.max(HEARING.ref, d), low = HEARING.min + cover * HEARING.mask;
  out.k = got <= low ? 0 : got * Math.min(1, (got - low) / low); return out; // juste au-dessus du fond : on le devine, sans qu'il surgisse d'un coup
}
