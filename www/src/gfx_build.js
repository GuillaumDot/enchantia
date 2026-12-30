// www/src/gfx_build.js — Modèles Bloc 5 posés dans le monde autour du joueur (objets créés à l'approche, retirés au loin) :
// construction du joueur (murs, toits à +3 m, forge, moulin à bras, lit, table), cultures par stade, filons de minerai, cadavres par
// stade de décomposition, entrées de grotte découvertes, ponton + barque du port, barque du joueur sur l'eau, anguilles.
// Pivots animés : ailes du moulin (Pivot_Sails, Z), meule (Pivot_Stone, Y), rames (Pivot_OarL/R).
import { BUILT, thingAt } from './thing_at.js';
import { MATH_CAPS } from './data_world.js'; import { veinOf } from './zone_res.js';
import { getNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { syncTraces } from './trace_fx.js'; import { syncLogs } from './bar_fx.js'; // troncs couchés en travers des routes
import { getAssetSync } from './asset_manifest.js';
import { patchSegWave } from './beast_still.js';
import { SETTLEMENTS } from './settlement.js';
import { spawnDecal } from './vfx3d.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { workLook } from './elem_look.js';
import { stepPlots } from './gfx_plots.js';
import { BUILD_CATALOG } from './build_world.js';
import { syncRiver } from './gfx_river.js'; import { syncFoyers } from './gfx_foyer.js'; import { syncOsts } from './gfx_ost.js';
import { syncMercs } from './gfx_mercs.js'; import { findBoat } from './artery_use.js'; import { syncWorks } from './gfx_works.js'; import { syncYards } from './gfx_yard.js';

const FL = MATH_CAPS.FLAGS, FAR = 22, N = {};
const LIT = { forge_master: [0, 1.0, 0, 0.7] }; // foyer de la grande forge : flammes + lumière (gfx_fire)
const TAU = Math.PI * 2;

function state(ctx) { return ctx.build || (ctx.build = { objs: new Map(), seen: new Set(), t: 9, ore: 9, cx: 1e9, cy: 1e9, port: null, boat: null, time: 0, lf: 0, leaf: new Set(), mined: new Set() }); }
const groundY = (ctx, x, y) => { const h = groundSmooth.cell(ctx.hmap, x, y); return Number.isFinite(h) ? h : 0.1; };
const waterY = (ctx, x, y, d) => { const w = ctx.wmap ? groundSmooth.cell(ctx.wmap, Math.round(x), Math.round(y)) : NaN; return w === w ? w : d; }; // niveau de l'eau de la case (relief.js), d si elle est à sec

function want(ctx, B, id, key, x, y, z, rot = 0, sc = 1) { // crée / garde l'objet `id` ; retourne l'objet (null si le modèle manque)
  B.seen.add(id);
  let o = B.objs.get(id);
  if (o && o.userData.key !== key) { drop(ctx, B, id, o); o = null; }
  if (!o) {
    o = getAssetSync(key); if (!o) return null;
    o.userData.bid = id; ctx.scene.add(o); B.objs.set(id, o);
    if (LIT[key] && ctx.fireFx) ctx.fireFx.sp.push({ a: o, an: LIT[key] });
  } else if (o.userData.procedural) { // repli posé avant l'arrivée du .glb : on reprend le vrai modèle dès qu'il est en cache
    const g = getAssetSync(key); if (g && !g.userData.procedural) { o.clear(); for (const c of [...g.children]) o.add(c); o.userData.procedural = false; o.userData.piv = null; }
  }
  o.position.set(x, y, z); o.rotation.y = rot; o.scale.setScalar(sc);
  return o;
}
function drop(ctx, B, id, o) {
  ctx.scene.remove(o); B.objs.delete(id);
  if (ctx.fireFx) { const i = ctx.fireFx.sp.findIndex((q) => q.a === o); if (i >= 0) ctx.fireFx.sp.splice(i, 1); }
}


function syncStructures(ctx, B, s, p) {
  for (const st of s.structures) {
    const key = st.kind === 'roof' ? 'roof' : BUILT[st.kind];
    if (!key || st.broken || st.taken || Math.abs(st.x - p.gridX) > FAR || Math.abs(st.y - p.gridY) > FAR) continue;
    const y = groundY(ctx, st.x, st.y);
    const rot = thingAt.rot(s, st, key);
    const o = want(ctx, B, 's' + st.uid, key, st.x * 2, y + (key === 'roof' ? 3 : 0), st.y * 2, rot); // toit : égout à Y = 0 -> sol + 3,0 m
    if (o && key === 'roof') o.visible = Math.max(Math.abs(st.x - p.gridX), Math.abs(st.y - p.gridY)) > 3; // escamoté quand on est dessous
  }
}

function syncSites(ctx, B, s, p) { // chantier (build_world.js) : pierres et planches au bord, l'ouvrage qui monte heure par heure
  for (const q of (s.w && s.w.bld && s.w.bld.sites) || []) {
    const D = BUILD_CATALOG[q.kind]; if (!D || Math.abs(q.x - p.gridX) > FAR || Math.abs(q.y - p.gridY) > FAR) continue;
    const y = groundY(ctx, q.x, q.y), k = q.p / D.hours; want(ctx, B, 'sm' + q.id, q.kind === 'well' ? 'rubble_pile' : 'prop_fresh_logs_pile', q.x * 2 + 1.25, y, q.y * 2 + 0.9, q.id, 0.55);
    if (k > 0.1) { const o = want(ctx, B, 'sb' + q.id, D.model, q.x * 2, y, q.y * 2); if (o) o.scale.y = 0.15 + 0.7 * k; }
  }
}

function syncWork(ctx, B, s, p) { // travail en cours (job_world.js) : le filon s'ouvre sous la pioche, les bûches débitées attendent au pied de l'arbre
  B.mined.clear(); const W = s.wt && s.wt.workAct; if (!W || !W.size) return;
  for (const r of W.values()) {
    const k = workLook(r); if (!k || Math.abs(r.x - p.gridX) > FAR || Math.abs(r.y - p.gridY) > FAR) continue;
    if (k === 'prop_ore_vein_mined') { B.mined.add(r.x + ',' + r.y); continue; }
    const n = getNpc(s, r.idx, N), dx = Math.sign(n.gridX - r.x) * 0.95, dy = Math.sign(n.gridY - r.y) * 0.95;
    want(ctx, B, 'w' + r.idx, k, r.x * 2 + dx, groundY(ctx, r.x, r.y), r.y * 2 + dy, ((hash2D(r.x, r.y, 11) >>> 0) % 628) / 100, 0.7);
  }
}

function syncCorpses(ctx, B, s, p) { // life.js stepCorpseCleanup : stateTimer 0-1 frais, 2 décomposition, 3 ossements, puis enterré
  for (let i = 0; i < s.npcCount; i++) {
    const f = s.dv.getUint32(i * 64 + 32, true);
    if (!(f & FL.DEAD) || f & (FL.ALIVE | FL.BEAST)) continue;
    const n = getNpc(s, i, N);
    if ((n.ageLife & 7) < 2 || Math.abs(n.gridX - p.gridX) > FAR || Math.abs(n.gridY - p.gridY) > FAR) continue; // jamais de cadavre d'enfant
    const mesh = ctx.entityMeshes.get(n.entityId), fresh = n.stateTimer < 1 && mesh && mesh.userData.keepVisible === true; // tué sous nos yeux : le corps reste tel quel le jour même
    if (fresh) continue;
    if (mesh) mesh.userData.keepVisible = false;
    want(ctx, B, 'c' + n.entityId, 'corpse_stage' + Math.max(1, Math.min(3, n.stateTimer | 0)), n.gridX * 2, groundY(ctx, n.gridX, n.gridY), n.gridY * 2, ((n.entityId * 2.399) % TAU));
  }
}

function syncOres(ctx, B, s, p) { // un filon par case de minerai visible (même tirage que ecology.mineAction)
  const half = Math.min(FAR, ctx.view >> 1); let k = 0;
  B.ores = []; if (p.gridX < -1024) return; // au fond, le filon affleure dans la paroi (gfx_mine_kit.js)
  for (let y = p.gridY - half; y <= p.gridY + half && k < 32; y++) for (let x = p.gridX - half; x <= p.gridX + half && k < 32; x++) {
    if ((getCell(s.grid, x, y) & 15) !== 6) continue;
    const h = hash2D(x, y, s.seed ^ 0x0e); k++;
    B.ores.push(x, y, veinOf(s.seed, x, y).mesh, h);
  }
}
function placeOres(ctx, B) {
  const o = B.ores || [];
  for (let i = 0; i < o.length; i += 4) want(ctx, B, 'o' + o[i] + ',' + o[i + 1], B.mined.has(o[i] + ',' + o[i + 1]) ? 'prop_ore_vein_mined' : o[i + 2], o[i] * 2, groundY(ctx, o[i], o[i + 1]) - 0.05, o[i + 1] * 2, ((o[i + 3] >>> 8) % 628) / 100, 0.9 + ((o[i + 3] >>> 4) & 7) * 0.04);
}

function findPort(s) { // rive la plus proche de la taverne du port : ponton côté terre vers -Z, côté eau vers +Z
  for (const t of SETTLEMENTS) for (const l of t.lots) {
    if (l.loc !== 'tavern_port') continue;
    for (let r = 2; r < 26; r++) for (let a = 0; a < 32; a++) {
      const dx = Math.cos(a / 32 * TAU), dy = Math.sin(a / 32 * TAU), x = Math.round(l.x + dx * r), y = Math.round(l.y + dy * r);
      if ((getCell(s.grid, x, y) & 15) !== 4 || (getCell(s.grid, Math.round(x + dx * 2), Math.round(y + dy * 2)) & 15) !== 4) continue;
      return { x: l.x + dx * (r - 0.5), y: l.y + dy * (r - 0.5), dx, dy, rot: Math.atan2(dx, dy) };
    }
    return { none: true, x: l.x, y: l.y };
  }
  return { none: true, x: 1e9, y: 1e9 };
}
function syncPort(ctx, B, s, p) {
  if (!B.port) { const t = SETTLEMENTS.find((q) => q.lots.some((l) => l.loc === 'tavern_port')); if (!t || Math.hypot(t.x - p.gridX, t.y - p.gridY) > 40) return; B.port = findPort(s); }
  const P = B.port; if (P.none || Math.hypot(P.x - p.gridX, P.y - p.gridY) > 40) return;
  const bx = P.x + P.dx * 2.2 - P.dy * 1.1, by = P.y + P.dy * 2.2 + P.dx * 1.1, wy = waterY(ctx, bx, by, waterY(ctx, P.x + P.dx * 2, P.y + P.dy * 2, groundY(ctx, P.x, P.y) - 0.45)); // le ponton et la barque au niveau de l'eau du bassin
  want(ctx, B, 'dock', 'bldg_dock', P.x * 2, wy, P.y * 2, P.rot);
  want(ctx, B, 'moor', 'boat_barque', bx * 2, wy, by * 2, P.rot + 0.3);
}

function syncWater(ctx, B, s, p) { // barque du joueur (explore.craftWatercraft) + anguilles dans l'eau proche
  const e = s.ext[s.playerIdx], onWater = (getCell(s.grid, p.gridX, p.gridY) & 15) === 4, m = ctx.entityMeshes.get(p.entityId);
  B.boat = e && e.afloat && onWater && m ? want(ctx, B, 'boat', 'boat_barque', m.position.x, waterY(ctx, p.gridX, p.gridY, m.position.y), m.position.z, m.rotation.y) : null;
  const q = findBoat.rest(s); if (q && Math.hypot(q.x - p.gridX, q.y - p.gridY) < 40) want(ctx, B, 'boat0', 'boat_barque', q.x * 2, (getCell(s.grid, q.x, q.y) & 15) === 4 ? waterY(ctx, q.x, q.y, groundY(ctx, q.x, q.y)) : groundY(ctx, q.x, q.y) + 0.1, q.y * 2, ((q.x * 7 + q.y * 3) % 6)); // laissée au bord : elle y est, on la retrouve des yeux
  let k = 0;
  for (let y = p.gridY - 9; y <= p.gridY + 9 && k < 3; y += 3) for (let x = p.gridX - 9; x <= p.gridX + 9 && k < 3; x += 3) {
    const h = hash2D(x, y, s.seed ^ 0xee1); if (h % 7 || (getCell(s.grid, x, y) & 15) !== 4) continue;
    const o = want(ctx, B, 'e' + x + ',' + y, 'beast_eel', x * 2, waterY(ctx, x, y, 0) - 0.12, y * 2, (h >>> 4) % 6); k++;
    if (o && !o.userData.seg && !o.userData.procedural) { o.userData.seg = true; patchSegWave(o, 'eel'); o.userData.home = [x * 2, y * 2, (h >>> 4) % 6]; }
  }
}

function leafLitter(ctx, B, s, p) { // décalque narratif longue durée : tapis de feuilles en sous-bois (une case tirée par passe)
  const h = hash2D(++B.lf, 5, s.seed) >>> 0, x = p.gridX + (h % 15) - 7, y = p.gridY + ((h >>> 8) % 15) - 7, v = getCell(s.grid, x, y), id = x * 4096 + y;
  if ((v & 15) !== 0 || ((v >> 10) & 3) !== 2 || B.leaf.has(id) || (hash2D(x, y, 9) & 3)) return;
  if (B.leaf.size > 40) B.leaf.clear();
  B.leaf.add(id); spawnDecal(ctx.vfx, 8, x * 2 + ((h >>> 16) % 10) / 10 - 0.5, y * 2 + ((h >>> 20) % 10) / 10 - 0.5, 1.3 + ((h >>> 24) & 3) * 0.2, { y: groundY(ctx, x, y), life: 600 });
}

const pivot = (o, name) => (o.userData.piv && o.userData.piv.name === name ? o.userData.piv : (o.userData.piv = o.getObjectByName(name)));

export function stepBuild(ctx, s, p, dt) { // par frame : pivots ; 2 fois par seconde : objets autour du joueur
  const B = state(ctx); B.time += dt;
  if ((B.t += dt) > 0.5 && ctx.hmap) {
    B.t = 0; B.seen.clear(); const me = p; if (ctx.twin && ctx.twin.on) { p = ctx.twin.p; syncStructures(ctx, B, s, me); syncCorpses(ctx, B, s, me); syncWork(ctx, B, s, me); } // près de la bouche d'une mine : la galerie et le dehors (gfx_twin.js)
    if ((B.ore += 0.5) > 4 || Math.abs(B.cx - p.gridX) + Math.abs(B.cy - p.gridY) > 3) { B.ore = 0; B.cx = p.gridX; B.cy = p.gridY; syncOres(ctx, B, s, p); }
    syncStructures(ctx, B, s, p); syncLogs(ctx, B, s, p, want); syncTraces(ctx, s, p); syncCorpses(ctx, B, s, p); syncWork(ctx, B, s, p); syncSites(ctx, B, s, p); syncWorks(ctx, s, p); syncYards(ctx, s, p); placeOres(ctx, B); syncPort(ctx, B, s, p); syncWater(ctx, B, s, p); syncRiver(ctx, B, s, p, { want, waterY, groundY }); syncFoyers(ctx, B, s, p, { want, groundY }); syncMercs(ctx, B, s, p, { want, groundY }); syncOsts(ctx, B, s, p, { want }); leafLitter(ctx, B, s, p);
    for (const [id, o] of B.objs) if (!B.seen.has(id)) drop(ctx, B, id, o);
    B.mills = (ctx.setPieces || []).filter((a) => a.userData.key === 'bldg_mill');
  }
  stepPlots(ctx, s, p, dt); syncRiver.frame(ctx, B, s, dt); syncOsts.frame(ctx, s, dt);
 
  for (const a of B.mills || []) { if (!a.visible || a.userData.procedural) continue; const pv = pivot(a, 'Pivot_Sails'); if (pv) pv.rotation.z += dt * 0.6; } // ≈ 0,6 rad/s
  const m = ctx.entityMeshes.get(p.entityId);
  for (const o of B.objs.values()) {
    const k = o.userData.key;
    if (k === 'mill') { const pv = pivot(o, 'Pivot_Stone'); if (pv && Math.abs(o.position.x - p.gridX * 2) + Math.abs(o.position.z - p.gridY * 2) < 5) pv.rotation.y += dt * 1.4; } // la meule tourne quand on y travaille
    else if (k === 'boat_barque') {
      const row = o === B.boat && m ? Math.min(1, (m.userData.spd || 0) / 1.5) : 0, ph = B.time * 2.6;
      if (o === B.boat && m) { o.position.set(m.position.x, waterY(ctx, m.position.x / 2, m.position.z / 2, m.position.y) + Math.sin(B.time * 1.7) * 0.02, m.position.z); o.rotation.y = m.rotation.y; }
      else o.rotation.z = Math.sin(B.time * 0.9 + o.position.x) * 0.025; // amarrée : roulis léger
      for (const [nm, sd] of [['Pivot_OarL', 1], ['Pivot_OarR', -1]]) { const pv = o.getObjectByName(nm); if (pv) { pv.rotation.y = Math.sin(ph) * 0.5 * row * sd; pv.rotation.z = (Math.cos(ph) * 0.22 * row + 0.08) * sd; } }
    } else if (k === 'beast_eel' && o.userData.home) { const h = o.userData.home, a = B.time * 0.25 + h[2]; o.position.x = h[0] + Math.cos(a) * 1.4; o.position.z = h[1] + Math.sin(a) * 1.4; o.rotation.y = -a; }
  }
}
stepBuild.state = state;
