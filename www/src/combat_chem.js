// www/src/combat_chem.js — Chimie du terrain, météo et couverts destructibles (pur, 0 DOM/Three). Les éléments de la grille (bits 4-6,
// durée dans l'octet haut) existaient sans que rien ne les fasse vivre : grid.stepElements n'était appelé nulle part. Ici, borné :
//   huile (fiole lancée, flaque piégée) : on y glisse ; elle s'embrase au premier brandon, au feu voisin, au feu de camp voisin ;
//   feu : brûle qui s'y tient ou y entre, court sur l'huile, gagne l'herbe sèche de la bulle de combat (jamais au-delà : pas d'incendie
//   sans fin), fait sauter le grisou ; la pluie l'éteint, l'eau (voisine ou lancée) le change en vapeur ;
//   vapeur : coupe la ligne de vue des tireurs ; vent de travers et brouillard gênent le tir ; tir manqué = le couvert encaisse
//   (broussailles hachées, meuble ou palissade entamés), et un obstacle bâti se brise à la main (4 PA).
// Rien n'alourdit la sauvegarde : chaque case touchée est suivie dans s.chem (transitoire) et rendue à son état d'origine ensuite. Le
// sang d'une mise à mort passe par ici (avant : une modification de grille définitive par mort, qui écrasait l'objet posé sur la case).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js';
import { mistAt } from './strait.js';
import { harm, stun, armOf } from './combat_body.js';
import { sight, fireAt } from './combat_env.js';
import { damageModule } from './building.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, W0 = {}, E0 = Object.freeze({});
export const EL = Object.freeze({ NONE: 0, WATER: 1, FIRE: 2, OIL: 3, POISON: 4, BLOOD: 5, STEAM: 6, GAS: 7 });
export const CHEM = Object.freeze({ lobAp: 2, lobR: 5, oil: 40, fire: 5, grass: 2, wet: 2, steam: 3, blood: 180, burn: 7, burnVar: 6, slip: 0.35, slipAp: 2, cap: 28, reach: 8,
  spread: 0.08, blast: 22, scorch: 2400, wind: [0, 0, 6, 16, 10], fog: 15, fogR: 4, bashAp: 4 });
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], D8 = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]], LOB = { oil: 1, torch: 1, water: 1 };
const key = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const chem = (s) => s.chem || (s.chem = new Map());
const rain = (s) => s.weather === 2 || s.weather === 3;
export const elAt = (s, x, y) => (getCell(s.grid, x, y) >> 4) & 7;

function track(s, x, y, v) { const M = chem(s), k = key(x, y); let r = M.get(k); if (!r) { r = { x, y, v0: (v >> 4) & 7 ? (v & 0x00ffff8f) >>> 0 : v, had: s.grid.edits.has(k), end: 0, by: -1 }; M.set(k, r); } return r; }
function restore(s, r) { const k = key(r.x, r.y); setCell(s.grid, r.x, r.y, r.v0); if (!r.had) s.grid.edits.delete(k); s.grid.active.delete(k); chem(s).delete(k); }

// Pose un élément sur la case (jamais sur un objet posé, un obstacle ou l'eau). true si posé.
export function putEl(s, x, y, el, dur, by = -1) {
  const v = getCell(s.grid, x, y), e0 = (v >> 4) & 7;
  if ((!e0 && v >>> 24) || (v >> 20) & 1 || (v & 15) === 4) return false;
  const r = track(s, x, y, v); if (by >= 0) r.by = by; r.end = 0;
  setCell(s.grid, x, y, ((v & 0x00ffff8f) | (el << 4) | (Math.max(1, Math.min(255, dur)) << 24)) >>> 0);
  return true;
}
// Sang d'une mise à mort (combat.kill) : s'efface seul, ne touche jamais une case qui porte un objet.
export function stain(s, x, y) { return !elAt(s, x, y) && putEl(s, x, y, EL.BLOOD, CHEM.blood); }

function standers(s, x, y, fn) { // êtres vivants sur la case
  const cb = s.combat, n = cb ? cb.n : s.npcCount;
  for (let k = 0; k < n; k++) { const i = cb ? cb.slots[k] : k, m = getNpc(s, i, O); if (m.gridX === x && m.gridY === y && m.bitFlags & FL.ALIVE) fn(i); }
}
const burn = (s) => CHEM.burn + ((s.rng() * CHEM.burnVar) | 0);

// Met le feu à la case : huile -> brasier, herbe sèche -> flambée courte, sinon rien (flash : le brandon brûle quand même qui s'y tient).
export function ignite(s, by, x, y, flash = false) {
  const v = getCell(s.grid, x, y), el = (v >> 4) & 7, sf = v & 15, dry = (sf === 0 || sf === 5) && ((v >> 7) & 7) < 4;
  const dur = el === EL.FIRE ? 0 : el === EL.OIL ? (rain(s) ? CHEM.wet : CHEM.fire) : dry && !rain(s) && el !== EL.STEAM ? CHEM.grass : 0;
  const lit = dur > 0 && putEl(s, x, y, EL.FIRE, dur, by);
  if (lit) s.events.push({ t: 'ignite', x, y, tick: s.tick });
  if (lit || flash) standers(s, x, y, (i) => harm(s, flash ? by : -1, i, burn(s), 'fire', by)); // brûlure différée : personne ne « frappe », mais l'incendiaire répond des morts
  return lit;
}

function blast(s, x, y) { // coup de grisou : tout ce qui vit à une case
  putEl(s, x, y, EL.FIRE, 2); s.events.push({ t: 'explosion', x, y, tick: s.tick });
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) standers(s, x + dx, y + dy, (i) => harm(s, -1, i, CHEM.blast, 'blast'));
}

// Un pas de chimie : une fois par tour de table en combat, une fois par minute de jeu sinon (main.simStep). Retourne les cases en feu.
export function chemStep(s) {
  const M = chem(s), cb = s.combat, wet = rain(s); let fires = 0;
  if (!M.adopted) { M.adopted = true; for (const [k, v] of s.grid.edits) if ((v >> 4) & 7 && !M.has(k)) track(s, (k >>> 16) << 16 >> 16, (k & 0xffff) << 16 >> 16, v).had = true; } // restes d'une sauvegarde
  if (!M.size) return 0;
  const list = [...M.values()];
  for (const r of list) if (elAt(s, r.x, r.y) === EL.FIRE) fires++;
  for (const r of list) {
    const v = getCell(s.grid, r.x, r.y), el = (v >> 4) & 7; let dur = v >>> 24, vapor = false;
    if (!el) { if (s.tick >= r.end) restore(s, r); continue; }
    if (el === EL.FIRE) {
      for (const [dx, dy] of D4) {
        const nx = r.x + dx, ny = r.y + dy, nv = getCell(s.grid, nx, ny), ne = (nv >> 4) & 7, ns = nv & 15;
        if (ne === EL.GAS) blast(s, nx, ny);
        else if (ne === EL.OIL) { if (ignite(s, r.by, nx, ny)) fires++; }
        else if (ne === EL.WATER || ns === 4) vapor = true;
        else if (!ne && !wet && cb && fires < CHEM.cap && Math.abs(nx - cb.cx) <= CHEM.reach && Math.abs(ny - cb.cy) <= CHEM.reach && s.rng() < CHEM.spread && ignite(s, r.by, nx, ny)) fires++;
      }
      if (wet) dur -= 2; if (vapor) dur = 0;
      if (!cb) standers(s, r.x, r.y, (i) => harm(s, -1, i, burn(s), 'fire', r.by));
    }
    if (--dur > 0) { setCell(s.grid, r.x, r.y, ((v & 0x00ffffff) | (dur << 24)) >>> 0); continue; }
    if (el !== EL.FIRE) { restore(s, r); continue; }
    if (vapor || wet) { setCell(s.grid, r.x, r.y, ((v & 0x00ffff8f) | (EL.STEAM << 4) | (CHEM.steam << 24)) >>> 0); s.events.push({ t: 'steam', x: r.x, y: r.y, tick: s.tick }); continue; }
    const b = r.v0, sf = b & 15; // brûlé : herbe roussie, broussailles parties, pour quelques heures
    setCell(s.grid, r.x, r.y, ((b & ~((3 << 10) | 15)) | (sf === 0 ? 1 : sf) | (((b >> 10) & 3) === 1 ? 0 : b & (3 << 10))) >>> 0); s.grid.active.delete(key(r.x, r.y)); r.end = s.tick + CHEM.scorch;
    s.events.push({ t: 'burnt', x: r.x, y: r.y, tick: s.tick });
  }
  return fires;
}

function standIn(s, i) { // ce que le sol fait à qui s'y tient
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) return false;
  const el = elAt(s, n.gridX, n.gridY), r = s.chem && s.chem.get(key(n.gridX, n.gridY));
  return el === EL.FIRE ? harm(s, -1, i, burn(s), 'fire', r ? r.by : -1) : el === EL.GAS || el === EL.POISON ? harm(s, -1, i, 4 + ((s.rng() * 3) | 0), 'gas') : false;
}
// Début du tour d'un combattant : la chimie avance d'un pas par tour de table, puis le sol le brûle s'il y a lieu. true s'il tombe.
export function chemTurn(s, cb) { if (cb.chemR !== cb.round) { cb.chemR = cb.round; chemStep(s); } return standIn(s, cb.slots[cb.turn]); }
// idx vient d'entrer sur sa case : brûlure, ou glissade dans l'huile (déséquilibré). true s'il tombe.
export function chemEnter(s, idx) {
  const n = getNpc(s, idx, N), el = elAt(s, n.gridX, n.gridY);
  if (el === EL.OIL && s.rng() < CHEM.slip) { stun(s, idx, CHEM.slipAp); s.events.push({ t: 'slip', idx, tick: s.tick }); return false; }
  return el === EL.FIRE || el === EL.GAS || el === EL.POISON ? standIn(s, idx) : false;
}

function emberNear(s, a) { for (const [dx, dy] of D8) if (fireAt(s, a.gridX + dx, a.gridY + dy) || elAt(s, a.gridX + dx, a.gridY + dy) === EL.FIRE) return true; return false; }
// Ce que idx peut lancer maintenant : fiole d'huile, torche (ou brandon tiré d'un feu voisin), eau.
export function lobItems(s, idx) {
  const inv = (s.ext[idx] && s.ext[idx].inv) || E0, out = [];
  if ((inv.oil | 0) > 0) out.push('oil'); if ((inv.torch | 0) > 0 || emberNear(s, getNpc(s, idx, N))) out.push('torch'); if ((inv.water | 0) > 0) out.push('water');
  return out;
}
// Lancer sur une case (act.x, act.y) ou sur celle d'une cible (act.targetIdx) : { kind: 'lob', item: 'oil' | 'torch' | 'water' }.
export function lobPreview(s, idx, act, apLeft, res) {
  const a = getNpc(s, idx, N), inv = (s.ext[idx] && s.ext[idx].inv) || E0, it = act.item; let x = act.x, y = act.y; res.ap = CHEM.lobAp;
  if (act.targetIdx >= 0 && act.targetIdx < s.npcCount) { const d = getNpc(s, act.targetIdx, O); x = d.gridX; y = d.gridY; }
  const dist = x == null ? 99 : Math.max(Math.abs(x - a.gridX), Math.abs(y - a.gridY)); res.x = x; res.y = y;
  res.reason = !LOB[it] || x == null || dist < 1 ? 'target' : !((inv[it] | 0) > 0 || (it === 'torch' && emberNear(s, a))) ? 'item' : dist > CHEM.lobR ? 'range' : !sight(s, a.gridX, a.gridY, x, y).clear ? 'sight' : apLeft < res.ap ? 'ap' : '';
  if (it === 'torch' && !res.reason) { const el = elAt(s, x, y); res.min = CHEM.burn; res.max = CHEM.burn + CHEM.burnVar - 1; res.notes.push(el === EL.OIL ? 'Sur l\'huile : embrasement' : rain(s) ? 'Sous la pluie : le brandon s\'éteint vite' : 'Brûle qui s\'y tient'); }
  res.ok = !res.reason; return res;
}
export function lobExec(s, idx, act, pv) {
  const e = s.ext[idx], it = act.item, x = pv.x, y = pv.y; let hot = false;
  if (e && e.inv && e.inv[it] > 0) e.inv[it]--;
  s.events.push({ t: 'lob', a: idx, item: it, x, y, tick: s.tick });
  if (it === 'torch') ignite(s, idx, x, y, true);
  else if (it === 'oil') {
    for (const [dx, dy] of [[0, 0], ...D4]) { const cx = x + dx, cy = y + dy; if (elAt(s, cx, cy) === EL.FIRE || fireAt(s, cx, cy)) hot = true; else if (elAt(s, cx, cy) !== EL.OIL) putEl(s, cx, cy, EL.OIL, CHEM.oil, idx); }
    if (hot) for (const [dx, dy] of [[0, 0], ...D4]) ignite(s, idx, x + dx, y + dy);
  } else for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (elAt(s, x + dx, y + dy) === EL.FIRE) { putEl(s, x + dx, y + dy, EL.STEAM, CHEM.steam); s.events.push({ t: 'steam', x: x + dx, y: y + dy, tick: s.tick }); }
  return { ok: true, kind: 'lob', item: it, x, y };
}

// Vent du moment : { k: force (0 calme, 16 orage), dir: 0-7, dx, dy } ; il tourne toutes les trois heures.
export function windOf(s, out = {}) {
  const d = hash2D(s.day | 0, (s.minute / 180) | 0, (s.seed ^ 0x77) >>> 0) & 7; out.k = CHEM.wind[s.weather] | 0; out.dir = d; out.dx = D8[d][0]; out.dy = D8[d][1];
  return out;
}
// Malus de tir dû au temps (vent de travers selon la distance, brouillard au-delà de 4 cases) ; rien sous un toit.
export function weatherMods(s, a, d, w, notes) {
  if (!w.ammo || (getCell(s.grid, a.gridX, a.gridY) >> 23) & 1) return 0;
  const dx = d.gridX - a.gridX, dy = d.gridY - a.gridY, dist = Math.max(Math.abs(dx), Math.abs(dy)), W = windOf(s, W0); let pen = 0;
  if (W.k && dist > 1) { const p = Math.round(W.k * Math.abs(dx * W.dy - dy * W.dx) / (Math.hypot(dx, dy) * Math.hypot(W.dx, W.dy)) * Math.min(1, dist / 6)); if (p >= 2) { pen += p; notes.push(`Vent de travers −${p}`); } }
  if ((s.weather === 1 || mistAt(s.grid.seed, a.gridX, a.gridY) > 0.5) && dist > CHEM.fogR) { pen += CHEM.fog; notes.push(`Brouillard −${CHEM.fog}`); }
  return pen;
}

const structAt = (s, x, y) => { const v = getCell(s.grid, x, y), i = getCell.sidx(v); return i && (v >> 20) & 3 ? s.structures[i - 1] || null : null; };
// Tir manqué de a sur t : le couvert entre eux encaisse. 1 = broussailles hachées, 2 = meuble ou mur entamé, 0 = rien.
export function coverHit(s, a, t) {
  if (!armOf(s, a).ammo) return 0;
  const p = getNpc(s, a, N), d = getNpc(s, t, O), sx = Math.sign(p.gridX - d.gridX), sy = Math.sign(p.gridY - d.gridY);
  for (const [x, y] of [[d.gridX + sx, d.gridY + sy], [d.gridX, d.gridY]]) {
    const v = getCell(s.grid, x, y), st = structAt(s, x, y);
    if (st && !st.broken && st.max > 1 && st.kind !== 'campfire') { damageModule(s, st.uid, 12); return 2; }
    if (((v >> 10) & 3) !== 1 || (v >> 20) & 1 || v >>> 24) continue;
    track(s, x, y, v).end = s.tick + CHEM.scorch; setCell(s.grid, x, y, (v & ~(3 << 10)) >>> 0); s.events.push({ t: 'cover_break', x, y, tick: s.tick });
    return 1;
  }
  return 0;
}
// Briser à la main un obstacle bâti voisin (palissade, meuble, coffre vide) : { kind: 'bash', x, y }.
export function bashPreview(s, idx, act, apLeft, res) {
  const a = getNpc(s, idx, N), st = structAt(s, act.x, act.y); res.ap = CHEM.bashAp;
  res.reason = !st || st.broken || st.kind === 'door_wood' || st.kind === 'campfire' || !(st.max > 1) ? 'target' : Math.max(Math.abs(act.x - a.gridX), Math.abs(act.y - a.gridY)) > 1 ? 'range' : apLeft < res.ap ? 'ap' : '';
  res.ok = !res.reason; return res;
}
export function bashExec(s, idx, act) {
  const st = structAt(s, act.x, act.y), w = armOf(s, idx); damageModule(s, st.uid, 8 + Math.floor(s.rng() * 10) + (w.dmg >> 1));
  s.events.push({ t: 'bash', a: idx, x: act.x, y: act.y, broken: !!st.broken, tick: s.tick });
  return { ok: true, kind: 'bash', broken: !!st.broken };
}
