// www/src/online_mirror.js — Le monde de l'hôte, reflété chez ses invités (pur). À l'entrée, l'invité reçoit la partie telle que l'hôte la
// sauverait (save.exportSaveFile) et la rouvre avec son corps à lui en main ; ensuite l'hôte n'envoie que ce qui a changé près d'un invité :
// êtres, activités, objets au sol, ouvrages, sol retouché, portes, charrettes, et ce qui vient de se passer (coups, cris, morts).
//   packSnap(s, i) -> [morceaux] · openSnap(morceaux) -> état ou null · packWorld(s) -> message ou null (hôte, deux fois par seconde)
//   applyWorld(s, m) (invité) · mirrorTick(s) : le temps qui passe entre deux nouvelles ; hôte muet, le monde retient son souffle
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { exportSaveFile, importSaveFile } from './save.js';
import { stepClockAndWeather } from './life.js';
import { getCell, setCell } from './grid.js';
import { groundOf } from './ground.js';
import { cartsOf } from './caravan.js';
import { stepHeroWork } from './work_hero.js';
import { stepWork } from './work_act.js';
import { openSock } from './online_sock.js';
import { realX } from './fold.js';
import { surfX } from './under.js';
import { setLevel } from './levels.js';
import { worksOf, installWorks } from './works.js'; import { ostW } from './ost.js';

const FL = MATH_CAPS.FLAGS, ST = 64, N = {}, P = {}, read = openSock.read, plain = (o) => { if (o && typeof o === 'object') for (const k in o) { const v = o[k]; if (typeof v === 'string') { if (/[<>]/.test(v)) o[k] = v.replace(/[<>]/g, ''); } else if (typeof v === 'object') plain(v); } return o; };
// see : cases autour d'un invité où tout lui est dit ; room : signes d'un message ; piece : signes d'un morceau de la partie ; ev : faits par
// message ; mute : pas sans nouvelles avant que le monde s'arrête ; jump : cases d'un coup qui ne se marchent pas
export const MIRROR = Object.freeze({ see: 34, room: 14000, piece: 30000, ev: 40, mute: 40, jump: 6 });
const RT = ['act', 'role', 'kind', 'base', 'in', 'tx', 'ty', 'hx', 'hy', 'face', 'fx', 'fy', 'drl', 'wat', 'sa', 'soc', 'stuck'];
const SAYS = new Set(('scuffle death down hit miss sever yield alarm rout growl howl mourn fray feud spawn door gate placed collapse camp_take bash hearth fire_out ice coin hand barter loot pickup obj_sit obj_up obj_look ' +
  'pilfer pilfer_cry pilfer_end pilfer_miss blood_seen stoop seek hail use equip gear move_obj heft tote drop crafted work_hit work_end felled mind_end patience cart_stop cart_break tumble uphand jostle nudge giveway fright shrug bar haul road_log work_open work_piece work_hit work_creak work_fall work_done ost').split(' ')); // ce qui se voit ou s'entend de n'importe qui ; le reste n'appartient qu'au héros de l'hôte
const OWN = /^(follow|tamed|order|hired|quest|mate)$/; // à la suite de l'hôte, pas de l'invité

const flat = (x) => realX(surfX(x)), lvOf = (s) => (s.settings && s.settings.lvl) || 0; // la case du jour : qui monte à l'étage ou descend à la mine, tout près, est toujours dit ; le niveau montré par l'hôte (levels.js)
const b64 = (u) => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(t); };
const unb = (t) => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const json = (o) => { try { return JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v)); } catch (e) { return ''; } };
const rtJson = (r) => (r ? json(RT.map((k) => (r[k] === undefined || typeof r[k] === 'object' ? 0 : r[k]))) : ''), pileJson = (p) => json({ ...p, taken: undefined });

export function packSnap(s, i) { const t = b64(exportSaveFile(s)), n = Math.ceil(t.length / MIRROR.piece); return Array.from({ length: n }, (_, k) => ({ k, n, d: t.slice(k * MIRROR.piece, (k + 1) * MIRROR.piece), ...(k === n - 1 ? { me: i, rt: (s.rt || []).map((r, j) => (r ? [j, rtJson(r)] : 0)).filter((q) => q && s.dv.getUint32(q[0] * ST + 32, true) & FL.ALIVE && close(s, q[0], i)) } : null) })); }
const close = (s, a, b) => { const n = getNpc(s, a, N), p = getNpc(s, b, P); return Math.max(Math.abs(flat(n.gridX) - flat(p.gridX)), Math.abs(n.gridY - p.gridY)) <= MIRROR.see; };
export async function openSnap(L) {
  if (!L.length || L.length !== L[0].n) return null; let s = null; try { s = await importSaveFile(unb(L.map((m) => m.d).join(''))); } catch (e) { return null; }
  const last = L[L.length - 1]; if (!s || !(last.me >= 0 && last.me < s.npcCount)) return null;
  for (const o of [s.ext, s.structures, s.w, s.squad]) plain(o); s.playerIdx = last.me; s.rt = []; for (const [i, t] of last.rt || []) setRt(s, i, t); for (let i = 0; i < s.npcCount; i++) if (i !== last.me) mine(s.ext[i]); delete s.ext[last.me].aw;
  s.fog.fill(0); if (s.fogx) s.fogx.clear(); if (s.pins) s.pins.length = 0; s.quests = []; s.soc = undefined; s.arrest = null; s.net = { age: 0 }; if (s.settings) delete s.settings.les; s.guide = { herb: 0, beast: 0, fauna: 0 }; s.combat = null; delete s.keep; return s; // sa carte est blanche, son carnet vide, et les dettes de son hôte devant la loi ne sont pas les siennes
}
function mine(e) { if (e) for (const k in e) if (OWN.test(k)) delete e[k]; return e; }

// Ce que chaque invité sait déjà (une seule mémoire pour tous : un message va à tout le salon).
const ostJson = (s) => { const O = s.w && s.w.ost; return json(O ? { L: O.L, gt: O.gt, oc: O.oc } : 0); }; // ce que la guerre montre ; l'engagement du héros de l'hôte reste chez lui
export function knownAt(s) { const B = { rec: new Map(), ext: new Map(), rt: new Map(), st: s.structures.map(json), ed: new Map(s.grid.edits), gnd: new Map([...groundOf(s)].map(([k, p]) => [k, pileJson(p)])), cart: cartsOf(s).map(json), door: '', c: '', lv: json(lvOf(s)), wk: new Map(worksOf(s).map((q) => [q.i, json(q)])), wi: idsOf(s), lg: json((s.w && s.w.lg) || 0), ot: ostJson(s) }; for (let i = 0; i < s.npcCount; i++) { B.rec.set(i, rec(s, i).slice()); B.ext.set(i, extJson(s, i)); } return B; }
const rec = (s, i) => new Uint8Array(s.npcBuf, i * ST, ST), extJson = (s, i) => (s.ext[i] ? json(s.ext[i]) : '');
const blank = () => ({ rec: new Map(), ext: new Map(), rt: new Map(), st: [], ed: new Map(), gnd: new Map(), cart: [], door: '', c: '', wk: new Map(), wi: '' });
const idsOf = (s) => worksOf(s).map((q) => q.i).join();

export function packWorld(s, ev = []) {
  const H = s.host; if (!H || !H.ids.size) return null; const B = H.base || (H.base = blank()), eye = [...H.ids.values()].map((G) => { const n = getNpc(s, G.i, N); return [flat(n.gridX), n.gridY]; });
  const m = {}; let left = MIRROR.room; const far = (x, y) => { let d = 1e9; x = flat(x); for (const q of eye) d = Math.min(d, Math.max(Math.abs(q[0] - x), Math.abs(q[1] - y))); return d; };
  const put = (k, v, n) => { if (left < n) return false; left -= n; (m[k] || (m[k] = [])).push(...(Array.isArray(v) && k === 'mv' ? v : [v])); return true; };
  for (const G of H.ids.values()) if (G.fix) { G.fix = false; const n = getNpc(s, G.i, N); put('fix', [G.i, n.gridX, n.gridY, n.posture], 24); H.dirty.add(G.i); }
  for (const i of H.dirty) { B.ext.delete(i); B.rec.delete(i); } H.dirty.clear();
  if (H.wipe) { const [x, y] = H.wipe; H.wipe = null; m.wipe = []; for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const q = ekey(x + k, y + j); m.wipe.push([x + k, y + j, s.grid.edits.has(q) ? s.grid.edits.get(q) : -1]); B.gnd.delete(q); } B.st = []; left -= 900; } // un geste refusé : les alentours sont redits
  const lv = json(lvOf(s)); if (lv !== B.lv) { B.lv = lv; m.lv = lvOf(s); }
  const L = []; for (let i = 0; i < s.npcCount; i++) { const d = far(s.dv.getInt16(i * ST + 4, true), s.dv.getInt16(i * ST + 6, true)); if (d <= MIRROR.see || i === s.playerIdx || (s.ext[i] && s.ext[i].peer)) L.push([d, i]); } L.sort((a, b) => a[0] - b[0]);
  for (const [, i] of L) {
    const u = rec(s, i), o = B.rec.get(i); let dif = !o, pos = false; if (o) for (let k = 0; k < ST && !dif; k++) if (u[k] !== o[k]) { if (k > 3 && k < 8) pos = true; else dif = true; }
    if (dif ? put('rec', [i, b64(u)], 96) : pos && put('mv', [i, s.dv.getInt16(i * ST + 4, true), s.dv.getInt16(i * ST + 6, true)], 16)) B.rec.set(i, u.slice());
    const e = extJson(s, i); if (B.ext.get(i) !== e && put('ext', [i, e], e.length * 1.2)) B.ext.set(i, e); const r = rtJson(s.rt && s.rt[i]); if (B.rt.get(i) !== r && put('rt', [i, r], r.length * 1.2)) B.rt.set(i, r);
  }
  s.structures.forEach((q, k) => { const t = json(q); if (B.st[k] !== t && put('st', [k, t], t.length * 1.2)) B.st[k] = t; });
  for (const [k, v] of s.grid.edits) if (B.ed.get(k) !== v && put('ed', [k, v], 24)) B.ed.set(k, v); if (B.ed.size > s.grid.edits.size) for (const k of [...B.ed.keys()]) if (!s.grid.edits.has(k) && put('ed', [k, -1], 16)) B.ed.delete(k);
  const G = groundOf(s); for (const [k, p] of G) { if (far(p.x, p.y) > MIRROR.see) continue; const t = pileJson(p); if (B.gnd.get(k) !== t && put('gnd', [k, t], t.length * 1.2)) B.gnd.set(k, t); } for (const k of [...B.gnd.keys()]) if (!G.has(k) && put('gnd', [k, ''], 20)) B.gnd.delete(k);
  cartsOf(s).forEach((c, k) => { if (B.cart[k] && far(c.x | 0, c.y | 0) > MIRROR.see) return; const t = json(c); if (B.cart[k] !== t && put('cart', [k, t], t.length * 1.2)) B.cart[k] = t; }); const cn = cartsOf(s).length; if (B.cart.length > cn) B.cart.length = cn;
  const door = json((s.doors && s.doors.o) || {}); if (door !== B.door && put('door', door, door.length * 1.2)) B.door = door;
  for (const q of worksOf(s)) { const t = json(q); if (B.wk.get(q.i) !== t && put('wk', t, t.length * 1.2)) B.wk.set(q.i, t); } const wi = idsOf(s); if (B.wi !== wi && left > wi.length) { B.wi = wi; m.wi = wi; left -= wi.length; } // maisons en pièces et chantiers (works.js)
  const lg = json((s.w && s.w.lg) || 0); if (lg !== B.lg && left > lg.length) { B.lg = lg; m.lg = lg; left -= lg.length; } // troncs en travers des routes (road_log.js)
  const ot = ostJson(s); if (ot !== B.ot && left > ot.length) { B.ot = ot; m.ot = ot; left -= ot.length; } // camps, béliers, portes brisées, garnisons (gfx_ost.js)
  const Z = [...(s.frz || [])].filter(([k]) => { const y = ((k % 4096) + 6144) % 4096 - 2048; return far(Math.round((k - y) / 4096), y) <= MIRROR.see; }), fz = json(Z); if ((B.frz || '[]') !== fz && put('frz', Z.map(([k, t]) => [k, t - s.tick]), fz.length + 8)) B.frz = fz; // le pont de glace (spell_out.js) et ce qu'il lui reste à tenir
  for (const e of ev) { if (!SAYS.has(e.t) || (m.ev || []).length >= MIRROR.ev) continue; const w = e.idx >= 0 ? e.idx : e.a >= 0 ? e.a : -1, at = w >= 0 && w < s.npcCount ? getNpc(s, w, N) : null, x = at ? at.gridX : e.x, y = at ? at.gridY : e.y; if (!(far(x, y) <= MIRROR.see)) continue; const t = json(e); if (t && t.length < 500) put('ev', t, t.length * 1.2); }
  m.c = [s.minute, s.day, s.weather | 0, s.season | 0, s.year | 0, s.npcCount, s.sub | 0, cn, s.structures.length]; return m;
}
const ekey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, cellOf = (k) => [(k >> 16), (k << 16) >> 16];

function setRt(s, i, t) { const a = t ? read(t) : null, n = getNpc(s, i, N); if (!a) { delete s.rt[i]; return; } const r = s.rt[i] || (s.rt[i] = { id: n.entityId }); RT.forEach((k, j) => { r[k] = a[j]; }); r.id = n.entityId; r.seen = s.tick; }
const inPlace = (o, t) => { const q = read(t); for (const k in o) if (!(k in q)) delete o[k]; return Object.assign(o, q); }; // l'écran tient déjà cet objet : on le met à jour sur place
export function applyWorld(s, m) { // rien ne casse la partie : un message abîmé est laissé là
  const R = s.net, me = s.playerIdx, ev = s.events, far = (i, x, y) => { const n = getNpc(s, i, N); return Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) > MIRROR.jump; }; if (!m || !Array.isArray(m.c)) return false; R.age = 0;
  if (m.lv !== undefined) setLevel.show(s, m.lv || null); const [minute, day, weather, season, year, count, sub, carts, built] = m.c, dt = day * 1440 + minute - (s.day * 1440 + s.minute); if (Math.abs(dt) > 1) { s.minute = minute; s.day = day; s.sub = sub; } s.weather = weather; s.season = season; s.year = year;
  for (; s.npcCount < Math.min(count, s.cap); s.npcCount++) { rec(s, s.npcCount).fill(0); setNpc(s, s.npcCount, { entityId: s.npcCount + 1 }); }
  const pos = (i, x, y) => { if (i === me) return; if (far(i, x, y)) ev.push({ t: 'peer_jump', idx: i }); setNpc(s, i, { gridX: x, gridY: y }); };
  for (const [i, t] of m.rec || []) { if (!(i < s.npcCount)) continue; const n = getNpc(s, i, P), was = n.bitFlags, x = n.gridX, y = n.gridY, po = n.posture, u = unb(t); if (u.length !== ST) continue; const jump = far(i, new DataView(u.buffer).getInt16(4, true), new DataView(u.buffer).getInt16(6, true));
    rec(s, i).set(u); if (i === me) setNpc(s, i, { gridX: x, gridY: y, posture: po }); else { const f = getNpc(s, i, N).bitFlags; if (!(was & (FL.ALIVE | FL.DEAD)) && f & (FL.ALIVE | FL.DEAD)) ev.push({ t: 'spawn', idx: i }); if (jump) ev.push({ t: 'peer_jump', idx: i }); } }
  for (let k = 0; k + 2 < (m.mv || []).length; k += 3) pos(m.mv[k], m.mv[k + 1], m.mv[k + 2]);
  for (const [i, t] of m.ext || []) { const e = t ? read(t) : null; if (!e) s.ext[i] = undefined; else s.ext[i] = Object.assign(inPlace(s.ext[i] || {}, t), i === me ? null : {}); if (i !== me) mine(s.ext[i]); }
  for (const [i, t] of m.rt || []) if (i !== me) setRt(s, i, t); let redo = false;
  for (const [k, t] of m.st || []) { const o = s.structures[k]; if (o ? json(o) !== t : true) { s.structures[k] = inPlace(o || {}, t); redo = true; } } if (s.structures.length > built) { s.structures.length = built; redo = true; }
  const cell = (k, v) => { if ((s.grid.edits.has(k) ? s.grid.edits.get(k) : -1) === v) return; const [x, y] = cellOf(k); if (v >= 0) setCell(s.grid, x, y, v); else { s.grid.edits.delete(k); s.grid.active.delete(k); const b = getCell.base(s.grid, x, y); setCell(s.grid, x, y, b); s.grid.edits.delete(k); } redo = true; };
  for (const [k, v] of m.ed || []) cell(k, v); for (const [x, y, v] of m.wipe || []) cell(ekey(x, y), v);
  const G = groundOf(s); if (m.wipe) for (const [x, y] of m.wipe) if (G.delete(ekey(x, y))) G.rev = (G.rev | 0) + 1; for (const [k, t] of m.gnd || []) { if (!t) G.delete(k); else { const o = G.get(k); G.set(k, o ? inPlace(o, t) : read(t)); } G.rev = (G.rev | 0) + 1; }
  const C = cartsOf(s); for (const [k, t] of m.cart || []) C[k] = C[k] ? inPlace(C[k], t) : read(t); if (C.length > carts) C.length = carts; if (m.frz) s.frz = new Map(m.frz[0].map(([k, r]) => [k, s.tick + r])); if (m.door) (s.doors || (s.doors = { o: {}, n: 0 })).o = read(m.door[0]);
  for (const [i, x, y, po] of m.fix || []) if (i === me) { const n = getNpc(s, me, N); if (n.gridX !== x || n.gridY !== y) { if (far(me, x, y)) ev.push({ t: 'peer_jump', idx: me }); R.fixed = [x, y]; } setNpc(s, me, { gridX: x, gridY: y, posture: po }); }
  for (const t of m.wk || []) installWorks.put(s, read(t)); if (typeof m.wi === 'string') installWorks.only(s, m.wi.split(',').map(Number)); if (typeof m.lg === 'string' && s.w) { const l = read(m.lg); if (Array.isArray(l)) s.w.lg = l; else delete s.w.lg; } if (typeof m.ot === 'string' && s.w) { const o = read(m.ot); if (o && Array.isArray(o.L)) Object.assign(ostW(s), { L: o.L, gt: o.gt, oc: o.oc }); }
  for (const t of m.ev || []) { const e = read(t); if (e.pv === R.id) continue; delete e.pv; e.far = 1; ev.push(e); } if (redo) ev.push({ t: 'placed' }); return true;
}

export function mirrorTick(s) { // entre deux nouvelles : l'heure coule, mon ouvrage avance ; hôte muet, tout attend
  const R = s.net; s.tick++; if (++R.age > MIRROR.mute) return 0; const clk = stepClockAndWeather.tick(s); stepHeroWork(s); stepWork(s, s.playerIdx, 0.1); return clk;
}
