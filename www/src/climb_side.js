// www/src/climb_side.js — Les mouvements de la grimpe (pur, headless, sans aléa : hash2D), même loi pour le héros et pour tous. Traverser
// le long de la face jusqu'à la case pleine voisine de même matière (souffle x 1,2) ; glisser quand la paroi est mouillée et le souffle bas,
// ou à bout de souffle, ou sous un coup qui ne fait pas lâcher, et se rattraper d'une main (le souffle paie ; un bras blessé ne rattrape
// rien) ; jeter le corps vers la prise d'au-dessus quand une bande de paroi n'offre rien à portée (Grimpe >= 30, souffle >= 40 %, peu
// chargé, bras sains), sinon la passer lentement en crochetant ; fatigué ou pressé, sauter le bas de la descente. climb.stepClimb appelle
// stepSide à chaque pas (100 ms) ; climb_use.steerClimb, startSide ; climb_ai.feedClimb, slipOn. Le rendu lit c.sx (décalage le long de
// la face, m, + à droite du grimpeur), c.tr (sens de la traversée), c.slip / c.sh (rattrapage, main qui tient), c.dyn (jeté) : climb_fx.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { loadOf } from './body.js';
import { occupantAt } from './collide.js';
import { siteAt, groundAt } from './climb_site.js'; import { thingAt } from './thing_at.js';
import { holdOf } from './climb_holds.js';
import { stepBoost } from './climb_boost.js'; // la courte échelle : poussé jusqu'à 1,5 m sans souffle

const CM = MATH_CAPS.CELL_M, DT = 0.1, N = {}, r1 = (v) => Math.round(v * 10) / 10;
export const SIDE = Object.freeze({
  v: 0.43, cost: 1.2, hold: 3, pnj: 47, // traversée : m/s (0,6 m par cycle de 1,4 s), coût du souffle, pas tenus après le stick, pas d'un PNJ (une case)
  wet: 0.3, dry: 0.1, odds: 20, pay: 0.6, drop: 0.3, catch: 17, // glissade : souffle sous lequel on glisse (mouillé / sec), chance par seconde (%), souffle payé, m perdus, pas du rattrapage
  band: 1, blank: 12, lvl: 30, ratio: 0.4, load: 0.3, jet: 0.6, jetT: 6, jetCost: 1.5, crimp: 0.6, // jeté : bande (m), bandes sans prise (%), conditions, m gagnés, pas, coût ; sinon lent
  tired: 0.25, low: 2.6, flee: 3 // descente : souffle sous lequel on saute le bas, hauteur d'où l'on saute (pressé : 3 m)
});
export const SIDE_FALL = 2; // stepSide : 0 rien, 1 le pas est pris, 2 il tombe, 3 il saute (climb.js fait la chute)
export const SIDE_DROP = 3;
const BARE = /^(rock|cliff|stone|ruin|built|wall|pal)$/; // une bande de ces parois peut manquer de prises (pas l'arbre, le toit ni le mobilier)
const ratio = (c) => (c.max > 0 ? Math.max(0, c.st) / c.max : 1);
const wall = (c) => c.ph === 'up' || c.ph === 'down';
const arms = (s, i) => { const n = getNpc(s, i, N), e = s.ext[i]; return ((n.injuryFlags | 0) | ((e && e.bone) | 0)) & 3; };
const roll = (s, i, k) => (hash2D(i, s.tick, (s.seed ^ k) >>> 0) >>> 0) % 100;

// Droite du grimpeur face à sa paroi, en pas de grille ; null en biais (pas de traversée d'un coin).
export const sideOf = (c) => { const wx = c.x - c.x0, wy = c.y - c.y0; return wx && wy ? null : [-wy, wx]; };

// Où mène un pas de côté (dir +1 à droite, -1 à gauche) : { fx, fy (case du pied), x, y (paroi), o (prise) } ou null.
export function sideTo(s, i, c, dir) {
  const r = sideOf(c); if (!r || c.dn || c.cliff || !wall(c)) return null;
  const fx = c.x0 + r[0] * dir, fy = c.y0 + r[1] * dir, x = c.x + r[0] * dir, y = c.y + r[1] * dir;
  if (s.blocked(fx, fy) || thingAt.apart(c.x0, c.y0, fx, fy, s) || occupantAt(s, fx, fy, i) >= 0 || Math.abs(groundAt(s, fx, fy) - groundAt(s, c.x0, c.y0)) > 0.5) return null;
  const o = siteAt(s, x, y, fx, fy); if (!o || o.sheer || siteAt.solo(o) || o.lv > (c.lvl | 0) || holdOf(o.k)[3] !== holdOf(c.k)[3] || o.top < c.h + 0.3) return null;
  return { fx, fy, x, y, o };
}

// i va de côté pendant n pas encore (le stick, ou l'envie d'un PNJ). false : rien par là. Vers le milieu de sa case, toujours possible.
export function startSide(s, i, c, dir, n = SIDE.hold) {
  if (!c || !wall(c) || c.slip > 0 || c.dyn > 0 || c.wait > 0 || (dir !== 1 && dir !== -1)) return false;
  if (c.tr === dir) { c.tw = Math.max(c.tw | 0, n); return true; }
  if (Math.sign(c.sx || 0) !== -dir && !sideTo(s, i, c, dir)) return false;
  if (!c.tr) s.events.push({ t: 'climb_side', idx: i, dir, tick: s.tick });
  c.tr = dir; c.tw = n; return true;
}

function walk(s, i, c) { // un pas de traversée ; passé le milieu entre deux cases, il s'appuie sur la suivante
  const sx0 = c.sx || 0; let sx = sx0 + c.tr * SIDE.v * DT; c.tw--;
  const d = Math.abs(sx - sx0); c.st -= d * c.grip * SIDE.cost; c.m += d * c.grip;
  if (c.st <= 0) return SIDE_FALL;
  if (Math.abs(sx) >= CM / 2) {
    const t = sideTo(s, i, c, c.tr);
    if (!t) { sx = c.tr * (CM / 2 - 0.01); c.tw = 0; } // plus rien par là : il s'arrête au bord
    else {
      const w = siteAt(s, c.x, c.y, c.x0, c.y0), f = w && w.grip > 0 ? c.grip / w.grip : 1, o = t.o; // pluie, gel : la même part sur la paroi voisine
      setNpc(s, i, { gridX: t.fx, gridY: t.fy }); c.x0 = t.fx; c.y0 = t.fy; c.x = t.x; c.y = t.y;
      c.k = o.k; c.top = o.top; c.px = o.px; c.pz = o.pz; c.stand = o.stand; c.grip = r1(o.grip * f); c.hold = o.hold; c.cap = o.cap; c.town = o.town; c.room = o.room | 0; c.warn = 0; c.bd = -1;
      sx -= c.tr * CM; s.events.push({ t: 'climb_step', idx: i, x: c.x, y: c.y, k: c.k, tick: s.tick });
    }
  }
  c.sx = sx;
  if (c.tw <= 0) { if (Math.abs(sx) < 0.15) c.sx = 0; c.tr = 0; c.tw = 0; s.events.push({ t: 'climb_side_end', idx: i, tick: s.tick }); } // sur trois appuis
  return 1;
}

// i glisse (why : 'wet', 'spent', 'hit', 'dyno') et se rattrape d'une main : rend 1, ou SIDE_FALL (bras blessé, souffle à zéro).
export function slipOn(s, i, c, why = 'wet') {
  if (!c || !wall(c) || c.slip > 0) return 0;
  const a = arms(s, i), hand = a ? (a & 1 ? 1 : 0) : roll(s, i, 0x5119) & 1; // la main qui rattrape : la valide
  c.tr = 0; c.tw = 0; c.dyn = 0; c.sh = hand;
  s.events.push({ t: 'climb_slip', idx: i, h: r1(c.h), hand, why, tick: s.tick });
  if (a) return SIDE_FALL;
  c.h = Math.max(0, c.h - SIDE.drop); c.st -= SIDE.pay; c.slip = SIDE.catch;
  return c.st <= 0 ? SIDE_FALL : 1;
}

function jet(s, i, c) { // le jeté en vol : le corps monte d'un coup, puis les mains reprennent (ou ratent)
  const d = Math.min(SIDE.jet / SIDE.jetT, Math.max(0, c.top - 0.05 - c.h)); c.h += d; c.st -= d * c.grip * SIDE.jetCost; c.m += d * c.grip; c.dyn--;
  if (c.st <= 0) return SIDE_FALL;
  if (!c.dyn && c.dfail) { c.dfail = 0; return slipOn(s, i, c, 'dyno'); }
  return 1;
}

function band(s, i, c) { // une bande de paroi sans prise à portée : jeté, ou montée lente en crochetant
  const b = Math.floor(c.h / SIDE.band);
  if (c.bd !== b) {
    c.bd = b; c.cr = -1;
    if (!BARE.test(c.k) || c.h < 0.5 || c.h + 1 > c.top || (hash2D(c.x * 31 + c.y, b, 0xD10) >>> 0) % 100 >= SIDE.blank) return 0;
    if ((c.lvl | 0) >= SIDE.lvl && ratio(c) >= SIDE.ratio && !arms(s, i) && loadOf(getNpc(s, i, N)).ratio <= SIDE.load) {
      c.dyn = SIDE.jetT; c.dfail = roll(s, i, 0xD1) < Math.max(3, 45 - c.lvl) ? 1 : 0;
      s.events.push({ t: 'climb_dyno', idx: i, h0: r1(c.h), h1: r1(Math.min(c.top - 0.05, c.h + SIDE.jet)), fail: c.dfail, tick: s.tick });
      return jet(s, i, c);
    }
    c.cr = b;
  }
  if (c.cr !== b) return 0;
  const d = Math.min(c.v * SIDE.crimp * DT, c.top - c.h); c.h += d; c.st -= d * c.grip; c.m += d * c.grip;
  return c.st <= 0 ? SIDE_FALL : 1;
}

function crowded(s, c, i) { // quelqu'un tient déjà l'appui du haut
  const on = s.up.on; for (const k in on) { const q = on[k]; if (+k !== i && q.x === c.x && q.y === c.y && q.ph === 'top') return true; } return false;
}

// Un pas (100 ms) pour i, avant la montée ou la descente de climb.js : jeté, rattrapage, glissade, traversée, saut du bas, bande sans prise.
export function stepSide(s, i, c) {
  if (!wall(c)) return 0;
  if (c.bst > 0) return stepBoost(s, i, c);
  if (c.dyn > 0) return jet(s, i, c);
  if (c.slip > 0) { c.slip--; return 1; }
  const r = ratio(c), sec = s.tick % 10 === i % 10;
  if (sec && c.h > 0.8 && !c.dn && ((c.wet && r < SIDE.wet) || r < SIDE.dry) && roll(s, i, 0x511B) < SIDE.odds) return slipOn(s, i, c, c.wet ? 'wet' : 'spent');
  if (sec && !c.tr && i !== s.playerIdx && c.ph === 'up' && c.h > 0.5 && (c.warn || crowded(s, c, i))) { const d = roll(s, i, 0x51DE) & 1 ? 1 : -1; startSide(s, i, c, d, SIDE.pnj) || startSide(s, i, c, -d, SIDE.pnj); } // l'appui est pris, ou ça craque : à côté
  if (c.tr) return walk(s, i, c);
  if (c.ph === 'down') return !c.dn && !(c.wait > 0) && c.h > 0.8 && (c.h <= SIDE.low && r < SIDE.tired || c.h <= SIDE.flee && (c.flee || c.hunt)) ? SIDE_DROP : 0;
  return band(s, i, c);
}
