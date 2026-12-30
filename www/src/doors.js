// www/src/doors.js — Portes des maisons et portails des enceintes (pur, état transitoire s.doors : rien dans la sauvegarde).
// Une maison est une pièce de 3x3 cases (interiors.js) : on n'y entre que par sa porte, ouverte en la poussant (bumpDoor) ou au
// bouton d'action ; elle se referme seule quand le seuil est dégagé. Les murs restent pleins pour tout ce qui lit la grille
// (drapeau Occ) : seuls le héros et ceux qui le combattent franchissent une porte ; les recrues attendent sur le seuil.
// Portails : battants et herse s'ouvrent de l'intérieur pour qui le guet laisse passer (stepDoors.gate, gate_rule.js) et se referment
// derrière lui ; fermés, ils arrêtent tout le monde (ward_gate.barredAt), jamais sur quelqu'un resté sous la voûte.
import { MATH_CAPS } from './data_world.js';
import { ROOMS, GATES, roomAt, roomByOut, furnAt, doorLink, gateAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, ST = 64, HOLD = 30, GATE_R = 3.2; // pas de simulation (100 ms) porte ouverte seuil dégagé ; rayon d'ouverture d'un portail (cases)
const D = (s) => s.doors || (s.doors = { o: {}, n: 0 });
const gk = (g) => 'g' + g.id;
export function isOpen(s, key) { return !!(s.doors && s.doors.o[key]); }

// Vers où va le battant : 1 vers le dedans (poussé de la rue), -1 vers la rue (poussé du dedans) ; jamais sur celui qui l'ouvre.
isOpen.way = (s, key) => (s.doors && s.doors.w && s.doors.w[key]) || 1;

export function setDoor(s, key, open, x, y, way = 1) {
  const d = D(s); if (!!d.o[key] === !!open) { if (open) d.o[key] = s.tick + 1; return false; }
  if (open) { d.o[key] = s.tick + 1; (d.w || (d.w = {}))[key] = way; } else delete d.o[key];
  if (s.events) s.events.push({ t: 'door', key, open: !!open, x, y, tick: s.tick });
  return true;
}

function mayEnter(s, self) { // le héros, et quiconque est en combat (il force la porte) ; recrues et rôdeurs restent dehors
  if (self === s.playerIdx) return true;
  return self >= 0 && !!(s.dv.getUint32(self * ST + 32, true) & FL.COMBAT);
}

// Verdict d'un pas (x0, y0) -> (x, y) : 0 = hors pièce (règles habituelles), 1 = mur / meuble / porte fermée, 2 = sol de pièce libre.
// plan = vrai : calcul de trajet, une porte fermée compte comme franchissable (elle s'ouvrira en la poussant).
export function roomBlock(s, x0, y0, x, y, self, plan) {
  const w = roomBlock.works ? roomBlock.works(s, x0, y0, x, y, self) : 0; if (w) return w; // brèche, mur en chantier (works.wallStep)
  const a = roomAt(x0, y0), b = roomAt(x, y);
  if (!a && !b) return 0;
  if (a === b) return furnAt.solid(x, y) || (a.floors && a.floors.length && furnAt.cut(x0, y0, x, y)) ? 1 : 2;
  const r = doorLink(x0, y0, x, y);
  if (!r || !mayEnter(s, self)) return 1;
  return plan || self !== s.playerIdx || isOpen(s, r.id) ? 2 : 1;
}

// Le héros bute en (dx, dy) : s'il pousse une porte fermée (pas droit, ou composante droite d'une diagonale), elle s'ouvre.
export function bumpDoor(s, idx, dx, dy) {
  const b = idx * ST, x0 = s.dv.getInt16(b + 4, true), y0 = s.dv.getInt16(b + 6, true);
  for (const [cx, cy] of [[dx, dy], [dx, 0], [0, dy]]) {
    if ((!cx && !cy) || (cx && cy)) continue;
    const r = doorLink(x0, y0, x0 + cx, y0 + cy);
    if (r && !isOpen(s, r.id) && mayEnter(s, idx)) { if (bumpDoor.locked && bumpDoor.locked(s, r, idx, x0, y0)) return null; setDoor(s, r.id, true, r.in[0], r.in[1], roomAt(x0, y0) === r ? -1 : 1); if (bumpDoor.opened) bumpDoor.opened(s, r, idx); return r; } // fermée à clé la nuit (locks.js) ; sans avoir toqué (knock.js)
  }
  return null;
}

// Sur le seuil (ou juste derrière la porte), le héros pousse en (wx, wy), direction libre : s'il vise la porte à 53° près, le pas droit vers
// elle, au lieu de glisser le long de la façade et de passer devant. null : il longe le mur, ou elle est fermée à clé.
bumpDoor.aim = (s, idx, wx, wy) => {
  const b = idx * ST, x = s.dv.getInt16(b + 4, true), y = s.dv.getInt16(b + 6, true), a = roomAt(x, y), r = a || roomByOut(x, y); if (!r || !r.in || (a && (x !== r.in[0] || y !== r.in[1]))) return null;
  const k = a ? 1 : -1, l = Math.hypot(wx, wy); if (!(l > 0) || (wx * r.d[0] + wy * r.d[1]) * k < 0.6 * l || !mayEnter(s, idx)) return null;
  return !isOpen(s, r.id) && bumpDoor.locked && bumpDoor.locked.quiet && bumpDoor.locked.quiet(s, r, x, y) ? null : { dx: r.d[0] * k, dy: r.d[1] * k };
};

function anyoneAt(s, cells) {
  const dv = s.dv;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += ST) {
    const f = dv.getUint32(b + 32, true); if (!(f & FL.ALIVE) || f & FL.DEAD) continue;
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true);
    for (const c of cells) if (c[0] === x && c[1] === y) return true;
  }
  return false;
}

// Par pas de simulation : referme les portes dont le seuil est libre, lève / baisse les herses selon qui approche.
export function stepDoors(s) {
  if (s.playerIdx < 0 || !s.dv) return 0;
  const d = D(s); if (++d.n % 5) return 0;
  const pb = s.playerIdx * ST, px = s.dv.getInt16(pb + 4, true), py = s.dv.getInt16(pb + 6, true);
  let n = 0;
  for (const key in d.o) {
    if (key[0] === 'g' || s.tick - d.o[key] < HOLD) continue;
    const r = ROOMS[key - 1]; if (!r) { delete d.o[key]; continue; }
    if (anyoneAt(s, r.lv ? [r.out] : [r.in, r.out])) { d.o[key] = s.tick - HOLD + 10; continue; }
    setDoor(s, r.id, false, r.in[0], r.in[1]); n++;
  }
  for (const g of GATES) {
    if (Math.abs(g.x - px) > 40 || Math.abs(g.y - py) > 40) { if (d.o[gk(g)]) delete d.o[gk(g)]; continue; }
    const near = [], dv = s.dv;
    for (let j = 0, b = 0; j < s.npcCount; j++, b += ST) {
      const f = dv.getUint32(b + 32, true); if (!(f & FL.ALIVE) || f & (FL.DEAD | FL.ASLEEP)) continue;
      const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true), dx = x - g.x, dy = y - g.y, w = s.ext && s.ext[j] && s.ext[j].work;
      if (dx * dx + dy * dy <= GATE_R * GATE_R && !(w && w[0] === x && w[1] === y)) near.push(j); // le garde à son poste ne tient pas le portail ouvert
    }
    const want = stepDoors.gate ? stepDoors.gate(s, g, near) : near.some((j) => !(stepDoors.shut && stepDoors.shut(s, g, j))); // qui passe : ward_gate.gateOpenNow
    if (want) setDoor(s, gk(g), true, g.x, g.y); else if (d.o[gk(g)] && s.tick - d.o[gk(g)] >= HOLD && !anyoneAt(s, g.cells)) setDoor(s, gk(g), false, g.x, g.y);
  }
  return n;
}
stepDoors.gateKey = gk; stepDoors.gateAt = gateAt;
