// www/src/gfx_ground.js — Objets laissés au sol, rendus visibles autour du héros (ground.js dit quoi montrer, gfx_ground_kit.js et
// gfx_ground_items.js donnent les volumes) : l'objet seul tel qu'il est, le sac quand il y en a plusieurs, le bois, la pierre et les
// autres matières en tas. L'arme d'un mort gît près de son corps tant qu'on ne l'a pas fouillé. Chaque tas est créé à l'approche,
// retiré au loin, refait quand son contenu change ; ce qu'on vient de poser tombe et rebondit, un éclat discret aide à le retrouver.
// Ce qu'on ramasse reste visible jusqu'à l'instant où la main le saisit (holdGround, relâché par le geste d'anim_live.js).
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { groundOf, lookOf, heldWeapon } from './ground.js';
import { buildParts, HEAPS, sack, level } from './gfx_ground_kit.js';
import { itemParts } from './gfx_ground_items.js';
import { gearShow } from './gfx_gear_show.js'; import { gearPack } from './gear_pack.js'; import { itemPack } from './item_pack.js'; // armes, boucliers, outils (à leur vraie taille) et objets modelés
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief
import { getAssetSync } from './asset_manifest.js'; import { LOOK } from './elem_look.js';

const FAR = 24, MAX = 48, SCALE = 1.45, HOLD = 5, LIFT = 0.14, FL = MATH_CAPS.FLAGS, P = {}, N = {}, TAU = Math.PI * 2;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const groundY = (ctx, x, y) => { const h = ctx.hmap ? groundSmooth.cell(ctx.hmap, x, y) : 0; return Number.isFinite(h) ? h : 0.1; };
const REV = () => (gearPack.rev ? '' : '~') + (itemPack.rev ? '' : '^'); // les deux packs arrivent chacun à son heure : l'objet se refait
const sigOf = (g) => (logsOn(g) && getAssetSync.ready('prop_fresh_logs_pile') ? 'glb:' : '') + g.shape + ':' + (g.shape === 'item' ? g.key + REV() : g.shape === 'sack' ? (g.n <= 3 ? 1 : g.n <= 8 ? 2 : 3) : Object.keys(g.mix).sort().map((k) => k + Math.min(g.mix[k], 8)).join(',') + ':' + level(g.n) + (itemPack.rev ? '' : '^'));
const itemObj = (k) => gearShow.group(k, 'ground') || itemPack(k, 1, SCALE) || buildParts('item:' + k, () => itemParts(k), SCALE);
const partObj = (g) => logsPile(g) || (g.shape === 'item' ? itemObj(g.key) : 0) || itemPack.heap(g, SCALE) || buildParts(sigOf(g), () => (g.shape === 'sack' ? sack(g.n) : HEAPS[g.shape](g)), SCALE);
// Six bûches et plus, sans planches : le tas de bûches fraîches du pack v22.2 (prop_fresh_logs_pile) ; tant que le .glb n'est pas là, la pyramide de main.
const logsOn = (g) => g.shape === 'wood' && (g.mix.log | 0) >= LOOK.logs && !(g.mix.plank | 0);
function logsPile(g) {
  if (!logsOn(g)) return null;
  const a = getAssetSync('prop_fresh_logs_pile'); if (!a || a.userData.procedural) return null;
  const o = new THREE.Group(); a.scale.setScalar(0.62 + 0.06 * level(g.n)); o.add(a); o.userData.glb = true;
  return o;
}

function state(ctx) {
  if (ctx.gnd) return ctx.gnd;
  const glint = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), MAX);
  glint.count = 0; glint.frustumCulled = false; glint.renderOrder = 5; glint.userData.below = 1; ctx.scene.add(glint);
  return (ctx.gnd = { objs: new Map(), seen: new Set(), hits: [], glint, t: 0, rev: -1, time: 0, live: false });
}

function place(ctx, R, id, sig, make, x, y, ox, oz, yaw, pop) { // crée / garde l'objet `id` ; refait s'il a changé d'aspect
  R.seen.add(id);
  let o = R.objs.get(id);
  if (o && o.userData.sig !== sig) { ctx.scene.remove(o); o = null; }
  if (!o) { o = make(); o.userData.sig = sig; o.userData.pop = pop ? 1 : 0; o.userData.sc = o.scale.x; ctx.scene.add(o); R.objs.set(id, o); }
  o.userData.y = groundY(ctx, x, y) + 0.02;
  o.position.set(x * 2 + ox, o.userData.y, y * 2 + oz); o.rotation.y = yaw;
  return o;
}

function pileObj(L) { // un tas = ses parts : seule au centre, ou le sac devant et les matières en vrac autour
  if (L.parts.length === 1) return partObj(L.parts[0]);
  const g = new THREE.Group();
  L.parts.forEach((q, i) => { const o = partObj(q), a = i * TAU / L.parts.length + 0.6, r = q.shape === 'wood' ? 0.52 : 0.42; o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = -a + (q.shape === 'wood' ? Math.PI / 2 : 0); g.add(o); });
  return g;
}

function sync(ctx, s, p, R, G) {
  R.seen.clear(); R.hits.length = 0; let n = 0;
  for (const q of G.values()) {
    if (n >= MAX || Math.abs(q.x - p.gridX) > FAR || Math.abs(q.y - p.gridY) > FAR) continue;
    const L = lookOf(q); if (!L.parts.length) continue;
    const h = hash2D(q.x, q.y, 0x9d) >>> 0, a = (h & 255) / 255 * TAU, r = L.parts.length > 1 ? 0.1 : L.parts[0].shape === 'wood' ? 0.6 : 0.5; // hors du centre de la case : le héros ne le cache pas
    const o = place(ctx, R, 'p' + q.x + ',' + q.y, L.parts.map(sigOf).join('|'), () => pileObj(L), q.x, q.y, Math.cos(a) * r, Math.sin(a) * r, ((h >>> 8) & 255) / 255 * TAU, R.live && Math.abs(q.x - p.gridX) < 7 && Math.abs(q.y - p.gridY) < 7);
    R.hits.push({ x: q.x, y: q.y, w: o.position, top: L.one && L.one.shape !== 'sack' && L.one.shape !== 'wood' ? 0.3 : 0.7, it: { kind: 'pickup', x: q.x, y: q.y, label: '', name: '' } }); n++;
  }
  for (let i = 0; i < s.npcCount; i++) { // dépouilles pas encore fouillées : l'arme est tombée à côté
    const f = s.dv.getUint32(i * 64 + 32, true); if (!(f & FL.DEAD) || f & (FL.ALIVE | FL.BEAST) || i === s.playerIdx) continue;
    const c = getNpc(s, i, N); if (Math.abs(c.gridX - p.gridX) > FAR || Math.abs(c.gridY - p.gridY) > FAR || (c.ageLife & 7) < 2) continue;
    const w = heldWeapon(s, i), a = ((c.entityId * 2.399) % TAU) + 1.9;
    const o = w ? place(ctx, R, 'c' + i, 'item:' + w + REV(), () => itemObj(w), c.gridX, c.gridY, Math.cos(a) * 0.75, Math.sin(a) * 0.75, a * 3, false) : null;
    if (s.ext[i] && !s.ext[i].bare) R.hits.push({ x: c.gridX, y: c.gridY, w: o ? o.position : _p.set(c.gridX * 2, groundY(ctx, c.gridX, c.gridY), c.gridY * 2).clone(), top: 0.5, it: { kind: 'search', idx: i, x: c.gridX, y: c.gridY, label: 'Fouiller' } });
  }
  for (const [id, o] of R.objs) if (!R.seen.has(id) && !(o.userData.held > 0)) { ctx.scene.remove(o); R.objs.delete(id); }
  const hud = typeof document !== 'undefined' && document.getElementById('hud'); R.glint.visible = !(hud && hud.classList.contains('photo')); // mode photo : pas d'éclat
  R.live = true;
}

// Par image (appelé par interact_fx) : synchronise deux fois par seconde ou dès qu'un tas change, anime la chute et les éclats.
export function stepGroundGfx(app, dt) {
  const ctx = app.ctx, s = app.state; if (!ctx || !ctx.scene || !s || s.playerIdx < 0) return;
  const R = state(ctx), G = groundOf(s), p = getNpc(s, s.playerIdx, P);
  R.time += dt;
  if ((R.t -= dt) <= 0 || R.rev !== G.rev) { R.t = 0.5; R.rev = G.rev; sync(ctx, s, p, R, G); }
  let k = 0;
  for (const [id, o] of R.objs) {
    const u = o.userData;
    if (u.pop > 0) { u.pop = Math.max(0, u.pop - dt * 2.6); const t = 1 - u.pop, drop = Math.max(0, 1 - t * 1.6), b = t > 0.62 ? Math.sin((t - 0.62) / 0.38 * Math.PI) * 0.1 : 0; o.position.y = u.y + drop * drop * 0.9 + b; o.scale.setScalar(u.sc * (0.85 + 0.15 * Math.min(1, t * 2))); } // lâché : il tombe, touche, rebondit
    if (u.held > 0) { u.held -= dt; if (u.held < LIFT) { const t = Math.max(0, u.held / LIFT); o.position.y = u.y + (1 - t) * 0.55; o.scale.setScalar(u.sc * (0.25 + 0.75 * t)); } if (u.held <= 0) R.rev = -1; continue; } // saisi : il part avec la main
    if (id[0] !== 'p' || k >= MAX) continue;
    const tw = Math.max(0, Math.sin(R.time * 1.7 + o.position.x * 1.3 + o.position.z)) ** 6; // un éclat bref, de loin en loin
    _m.compose(_p.set(o.position.x, u.y + 0.55 + tw * 0.08, o.position.z), _q.setFromEuler(_e.set(0, R.time * 1.5, 0)), _s.setScalar(0.25 + tw));
    R.glint.setMatrixAt(k++, _m);
  }
  R.glint.count = k; R.glint.instanceMatrix.needsUpdate = true;
}

// Ce que le doigt peut désigner (tap_pick.js) : [{ x, y, w: position monde, top: hauteur visée, it: intention }].
export function groundHits(app) { return app.ctx && app.ctx.gnd ? app.ctx.gnd.hits : []; }
// Position monde de ce qui est posé sur la case (anneau et étiquette d'interact_fx), ou null.
export function groundSpot(app, x, y) { for (const h of groundHits(app)) if (h.x === x && h.y === y) return h.w; return null; }
// Le tas de la case (x, y) va être pris : son image reste au sol jusqu'à l'appel de la fonction rendue (la main le saisit), HOLD s au plus.
export function holdGround(app, x, y) {
  const R = app.ctx && app.ctx.gnd, o = R && R.objs.get('p' + x + ',' + y); if (!o) return null;
  o.userData.held = HOLD; o.userData.pop = 0; return () => { if (o.userData.held > LIFT) o.userData.held = LIFT; };
}
stepGroundGfx.stats = (app) => { const R = app.ctx && app.ctx.gnd; return R ? { objs: R.objs.size, hits: R.hits.length, shapes: buildParts.stats().shapes } : null; };
