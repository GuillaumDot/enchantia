// www/src/build_world.js — Les chantiers des bourgs (pur, 0 DOM/Three/aléa). Un maire ou un roi qui veut agrandir (ambition_mayor.grow,
// ambition_king.grow) n'ouvre que ce qui manque pour de bon : un puits au hameau qui va boire à la rivière (wells.js : les habitants y
// puisent dès qu'il est creusé), une réserve de bois, un panneau à l'entrée. La caisse paie, les planches sortent du stock du bourg, et
// l'ouvrage avance aux heures de travail tant qu'il y a des bras. Le héros peut y mettre la main : une heure de moins, un cuivre de plus.
// Sauvegardé : s.w.bld = { n, sites: [{ id, kind, x, y, tid, p }] } (p : heures faites). L'ouvrage fini est une structure ordinaire.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { heightAt } from './relief.js';
import { SETTLEMENTS, townCell, TC } from './settlement.js';
import { placeModule } from './building.js'; import { occupantAt } from './collide.js';
import { townOf, townTake, stockOf } from './economy.js'; import { mootAt } from './moot_spot.js';

const OCC = 1 << 20, N = {}, FL = MATH_CAPS.FLAGS;
// hours : durée en heures de travail ; plank : planches du bourg ; from, to : heures ouvrées ; sites : chantiers ouverts à la fois sur l'île ;
// slope : m de dénivelé au plus d'une case à l'autre ; tire : fatigue d'une heure donnée par le héros
export const BUILD_CFG = Object.freeze({ from: 8, to: 17, sites: 3, slope: 0.7, tire: 6, structCap: 200 });
export const BUILD_CATALOG = Object.freeze({
  well: Object.freeze({ label: 'Puits', hours: 32, plank: 3, has: 'prop_well', model: 'prop_well' }),
  wood_pile: Object.freeze({ label: 'Réserve de bois', hours: 9, plank: 1, has: 'woodpile', model: 'woodpile' }),
  signpost: Object.freeze({ label: 'Panneau', hours: 4, plank: 1, has: 'signpost', model: 'signpost' }) });

export const bldOf = (s) => { const w = s.w || (s.w = {}); return w.bld || (w.bld = { n: 0, sites: [] }); };
const sitesOf = (s) => (s.w && s.w.bld && s.w.bld.sites) || [];
export function buildInfo(s, x, y) { return sitesOf(s).find((q) => q.x === x && q.y === y) || null; }
export function siteOf(s, tid) { return sitesOf(s).find((q) => q.tid === tid) || null; }

function owns(s, T, kind) { // le bourg en a-t-il déjà un, du tracé ou bâti depuis ?
  const has = BUILD_CATALOG[kind].has, R = T.r + 6;
  return (T.props || []).some((p) => p.k === has) || s.structures.some((o) => o.kind === kind && !o.broken && !o.taken && Math.abs(o.x - T.x) <= R && Math.abs(o.y - T.y) <= R);
}
export function canBuildAt(s, x, y) { // case libre, sèche, à plat, ni chemin, ni jardin, ni champ
  const v = getCell(s.grid, x, y), h = heightAt(s.grid, x, y), t = townCell(x, y);
  if ((v & 15) === 4 || v & OCC || v >>> 24 || (v >> 22) & 1 || (v >> 10) & 3 || buildInfo(s, x, y) || (t !== TC.TOWN && t !== TC.PLAZA && t !== TC.CLEAR)) return false;
  if ((s.blocked && s.blocked(x, y)) || mootAt.kept(x, y)) return false; // ni sur l'estrade, ni là où la foule se tient (moot_spot.js)
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(heightAt(s.grid, x + a, y + b) - h) > BUILD_CFG.slope || (s.blocked && s.blocked(x + a, y + b))) return false; // on doit pouvoir en faire le tour
  return true;
}

// Ce qui manque au bourg T : { kind, x, y } (la case libre la plus proche de l'endroit voulu), ou null.
export function planWork(s, T) {
  if (!T || !(T.r > 0) || siteOf(s, T.id) || s.structures.length >= BUILD_CFG.structCap) return null;
  const kind = Object.keys(BUILD_CATALOG).find((k) => !owns(s, T, k)); if (!kind) return null;
  const g = T.gates && T.gates[0], at = kind === 'signpost' && g ? [g.x ?? g[0], g.y ?? g[1]] : [T.x, T.y], R = Math.max(5, Math.round(T.r)) + 3; // un peu au-delà : la place du bourg reste libre (mootAt.kept)
  for (let r = 1; r <= R; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = Math.round(at[0]) + dx, y = Math.round(at[1]) + dy; if (canBuildAt(s, x, y)) return { kind, x, y };
  }
  return null;
}

// Le bourg tid ouvre un chantier (la décision et la paie viennent de l'appelant) : le site, ou null s'il ne manque rien ou plus de planches.
export function openSite(s, tid) {
  if (sitesOf(s).length >= BUILD_CFG.sites) return null;
  const w = planWork(s, SETTLEMENTS[tid]); if (!w || !townTake(s, tid, 'plank', BUILD_CATALOG[w.kind].plank)) return null;
  const B = bldOf(s), q = { id: ++B.n, kind: w.kind, x: w.x, y: w.y, tid, p: 0 }; B.sites.push(q);
  s.events.push({ t: 'build_site', id: q.id, kind: q.kind, x: q.x, y: q.y, tid, tick: s.tick }); return q;
}

function finish(s, q) {
  const B = bldOf(s); B.sites = B.sites.filter((o) => o !== q);
  const r = placeModule(s, -1, q.kind, q.x, q.y, { free: true }); if (!r.ok) return null; // la place a été prise entre-temps
  const st = s.structures[r.sidx - 1]; st.town = q.tid; delete s.ext[-1];
  s.events.push({ t: 'built', kind: q.kind, x: q.x, y: q.y, tid: q.tid, tick: s.tick }); return st;
}
// Une heure d'ouvrage. Retourne { done, pct }.
export function advanceSite(s, id, h = 1) {
  const q = sitesOf(s).find((o) => o.id === id); if (!q) return { ok: false };
  const H = BUILD_CATALOG[q.kind].hours; q.p = Math.min(H, q.p + h);
  if (q.p >= H && occupantAt(s, q.x, q.y) >= 0) return { ok: true, done: false, pct: 99 }; // quelqu'un s'y tient : on attend qu'il s'écarte
  if (q.p >= H) { finish(s, q); return { ok: true, done: true, pct: 100 }; } return { ok: true, done: false, pct: Math.round(q.p * 100 / H) };
}
// Le héros donne une heure au chantier : la fatigue vient, la caisse paie un cuivre s'il lui en reste.
export function helpSite(s, idx, id) {
  const q = sitesOf(s).find((o) => o.id === id); if (!q) return { ok: false, text: 'Le chantier est fini.' };
  if (occupantAt(s, q.x, q.y) >= 0) return { ok: false, text: 'Il faut dégager la place d\'abord.' };
  const n = getNpc(s, idx, N); if (n.fatigue > 230) return { ok: false, text: 'Tu ne tiens plus debout.' };
  const t = townOf(s, q.tid), pay = t && t.c >= 1 ? 1 : 0, L = BUILD_CATALOG[q.kind].label.toLowerCase(); if (pay) t.c -= 1;
  setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + BUILD_CFG.tire), copper: n.copper + pay });
  const r = advanceSite(s, id); return { ok: true, clip: 'forge_hammer', text: (r.done ? `${BUILD_CATALOG[q.kind].label} : c'est fini !` : `Le chantier avance (${L}, ${r.pct} %).`) + (pay ? ' + 1 cuivre' : '') };
}

// À chaque heure pleine : les bras du bourg font avancer leur chantier (pas la nuit, ni sous l'orage). Retourne les chantiers actifs.
export function stepBuildSites(s, clk) {
  const L = sitesOf(s), h = Math.floor(s.minute / 60); if (!clk || !L.length || s.minute % 60 || h < BUILD_CFG.from || h >= BUILD_CFG.to || s.weather === 3) return 0;
  let k = 0; for (const q of [...L]) { const t = townOf(s, q.tid); if (t && t.pop > 0) { advanceSite(s, q.id); k++; } } return k;
}

const GHOST = /^(castle_wall|castle_gate|house|road)$/; // v22.4 et v22.5 semaient des pans de mur, des portails et des maisons pleines autour des bourgs
// Une partie d'avant la v22.6 : les chantiers et les morceaux posés pour rien s'en vont, le reste demeure. Retourne le nombre retiré.
export function sweepOldWorks(s) {
  const B = s.w && s.w.bld; if (!B || !B.reg) return 0; let k = 0;
  for (const st of s.structures) if (st.town !== undefined && GHOST.test(st.kind) && !st.taken) {
    st.taken = st.broken = true; delete st.text; const v = getCell(s.grid, st.x, st.y); k++;
    if (st.kind !== 'road') setCell(s.grid, st.x, st.y, (v & ~OCC & ~(1 << 21) & ~(3 << 10) & 0x00ffffff) >>> 0);
  }
  s.w.bld = { n: B.n | 0, sites: [] }; return k;
}
