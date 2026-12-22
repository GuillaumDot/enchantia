// www/src/flight.js — Le vol (pur, headless). Ce que la pierre de taille refuse aux mains (courtines, tours : climb_site, sheer),
// seul ce qui vole le franchit : le wyrm, de ses ailes, et les mages du Cercle (niveau 30 : un mage de métier de rang 5, ou le héros
// qui a pratiqué). Le vol d'un mage est bref (8 s, + 0,5 s par niveau au-delà de 30), fatigue, et coûte une plume au héros.
// En vol, l'être passe au-dessus de tout (s.blocked ne l'arrête plus) ; il se pose sur la case libre la plus proche, de préférence
// devant lui. Touché sérieusement en l'air, il tombe de sa hauteur (climb.fallFrom). L'état est celui de la grimpe : s.up.on[idx],
// phase 'fly' ; rien n'est sauvegardé : à la reprise, un être resté dans un mur est reposé à côté (installAloft).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { D, discLevel, gainXp } from './disciplines.js';
import { occupantAt } from './collide.js';
import { roomAt } from './interiors.js';
import { loadOf } from './body.js';
import { siteAt, massOf } from './climb_site.js';
import { up, aloft, fallFrom } from './climb.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, DT = 0.1;
export const FLIGHT = Object.freeze({ lvl: 30, alt: 9, rise: 3, secs: 8, perLvl: 0.5, max: 40, wing: 45, fatigue: 6, xp: 18, cost: 'feather', shot: 0.1 });
const solid = (s, x, y) => (s.blocked.base || s.blocked)(x, y);
const mine = (s, i) => i === s.playerIdx || !!(s.ext[i] && s.ext[i].follow);

// Qui vole : 0 personne, 1 des ailes (le wyrm), 2 un mage du Cercle.
export function canFly(s, i, n = getNpc(s, i, N)) {
  const e = s.ext[i];
  if (n.bitFlags & FL.BEAST) return e && e.kind === 'wyrm' ? 1 : 0;
  return (n.ageLife & 7) >= 2 && discLevel(s, i, D.CERCLE) >= FLIGHT.lvl ? 2 : 0;
}

// Peut-il s'envoler maintenant ? { ok, why, kind, secs, cost }. why : level, feather, load, busy.
export function flightPlan(s, i, n = getNpc(s, i, N)) {
  const kind = canFly(s, i, n), e = s.ext[i], lvl = kind === 2 ? discLevel(s, i, D.CERCLE) : 0;
  const p = { ok: false, why: '', kind, secs: kind === 1 ? FLIGHT.wing : Math.min(FLIGHT.max, FLIGHT.secs + FLIGHT.perLvl * Math.max(0, lvl - FLIGHT.lvl)), cost: kind === 2 && mine(s, i) ? FLIGHT.cost : '' };
  if (!kind) p.why = 'level';
  else if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.ASLEEP | FL.PRISON) || aloft(s, i) || (roomAt(n.gridX, n.gridY) || {}).lv) p.why = 'busy'; // ni d'un étage, ni d'une cave
  else if (kind === 2 && loadOf(n).lvl >= 2) p.why = 'load';
  else if (p.cost && !(e && e.inv && e.inv[p.cost] > 0)) p.why = 'feather';
  else p.ok = true;
  return p;
}

// i quitte le sol. Retourne l'état de vol, ou null.
export function takeOff(s, i) {
  const n = getNpc(s, i, N), p = flightPlan(s, i, n); if (!p.ok) return null;
  if (p.cost) { s.ext[i].inv[p.cost]--; gainXp(s, i, D.CERCLE, FLIGHT.xp); }
  if (p.kind === 2) setNpc(s, i, { fatigue: Math.min(255, n.fatigue + FLIGHT.fatigue) });
  const U = up(s), c = U.on[i] = { ph: 'fly', x0: n.gridX, y0: n.gridY, x: n.gridX, y: n.gridY, h: 0, top: FLIGHT.alt, t: Math.round(p.secs * 10), t0: Math.round(p.secs * 10), land: 0, wing: p.kind === 1 ? 1 : 0,
    k: 'air', kg: massOf(s, i, n), st: 1, max: 1, dx: 0, dy: 0, town: -1, seen: 0 };
  U.n++;
  s.events.push({ t: 'fly', idx: i, secs: p.secs, wing: c.wing, tick: s.tick });
  return c;
}

// Case libre la plus proche de (x, y), de préférence dans le sens (dx, dy) ; null si rien à R cases.
export function freeNear(s, x, y, i, dx = 0, dy = 0, R = 8) {
  let best = null, bd = 1e9;
  for (let r = 0; r <= R && !best; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) {
    if (Math.max(Math.abs(u), Math.abs(v)) !== r || solid(s, x + u, y + v) || occupantAt(s, x + u, y + v, i) >= 0) continue;
    const d = Math.hypot(u, v) - 0.6 * (u * dx + v * dy); if (d < bd) { bd = d; best = [x + u, y + v]; }
  }
  return best;
}

// Se poser : on descend là où l'on est, ou sur la case libre la plus proche si l'on survole du plein.
export function land(s, i) { const c = aloft(s, i); if (!c || c.ph !== 'fly' || c.land) return false; c.land = 1; return true; }

function ground(s, i, c, n) { // quitte l'air pour une case libre ; false si aucune
  if (!solid(s, n.gridX, n.gridY) && occupantAt(s, n.gridX, n.gridY, i) < 0) return true;
  const f = freeNear(s, n.gridX, n.gridY, i, c.dx, c.dy); if (!f) return false;
  setNpc(s, i, { gridX: f[0], gridY: f[1] }); c.x0 = f[0]; c.y0 = f[1]; return true;
}
function release(s, i, c) { const U = up(s); delete U.on[i]; U.n = Math.max(0, U.n - 1); }

// Touché en l'air : il tombe de sa hauteur, sur la case libre la plus proche.
export function shotDown(s, i, why = 'shot') {
  const c = aloft(s, i); if (!c || c.ph !== 'fly') return -1;
  const n = getNpc(s, i, N), h = c.h; ground(s, i, c, n); release(s, i, c);
  return fallFrom(s, i, h, why);
}

// Un pas (100 ms) pour tous ceux qui volent. Retourne leur nombre.
export function stepFlight(s) {
  const U = up(s); if (!U.n) return 0;
  let k = 0;
  for (const key in U.on) {
    const c = U.on[key]; if (!c || c.ph !== 'fly') continue;
    const i = +key, n = getNpc(s, i, M); k++;
    if (!(n.bitFlags & FL.ALIVE)) { release(s, i, c); continue; }
    if (n.gridX !== c.x0 || n.gridY !== c.y0) { c.dx = Math.sign(n.gridX - c.x0); c.dy = Math.sign(n.gridY - c.y0); c.x0 = n.gridX; c.y0 = n.gridY; }
    if (!c.seen) { const o = solid(s, n.gridX, n.gridY) && !roomAt(n.gridX, n.gridY) ? siteAt(s, n.gridX, n.gridY) : null; if (o && o.town >= 0 && /^(wall|tower|pal)$/.test(o.k)) { c.seen = 1; c.town = o.town; s.events.push({ t: 'fly_over', idx: i, x: n.gridX, y: n.gridY, k: o.k, town: o.town, tick: s.tick }); } }
    if (!c.land) { c.h = Math.min(c.top, c.h + FLIGHT.rise * DT); if (--c.t <= 0 || n.bitFlags & FL.ASLEEP) c.land = 1; continue; }
    if (c.land === 1) { if (!ground(s, i, c, n)) { c.t = 10; c.land = 0; continue; } c.land = 2; }
    c.h -= FLIGHT.rise * 1.5 * DT;
    if (c.h <= 0) { release(s, i, c); s.events.push({ t: 'fly_end', idx: i, x: c.x0, y: c.y0, tick: s.tick }); }
  }
  return k;
}

// Branche le vol et la grimpe sur les déplacements : qui grimpe ne marche pas, qui vole passe partout. Sans effet la deuxième fois.
// À la reprise d'une partie, le héros resté dans du plein (sauvegarde en plein vol) est reposé sur la case libre voisine.
export function installAloft(s) {
  if (!s.blocked || s.blocked.aloft) return s;
  const base = s.blocked;
  s.blocked = (x, y, self) => { const c = self >= 0 && s.up ? s.up.on[self] : null; return c ? c.ph !== 'fly' || c.land > 0 : base(x, y, self); };
  s.blocked.aloft = 1; s.blocked.base = base;
  const p = s.playerIdx;
  if (p >= 0 && s.grid) { const n = getNpc(s, p, N); if (base(n.gridX, n.gridY) && !roomAt(n.gridX, n.gridY) && siteAt(s, n.gridX, n.gridY)) { const f = freeNear(s, n.gridX, n.gridY, p); if (f) setNpc(s, p, { gridX: f[0], gridY: f[1] }); } }
  return s;
}
