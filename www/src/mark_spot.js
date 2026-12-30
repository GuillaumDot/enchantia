// www/src/mark_spot.js — Où est à l'écran ce que vise le bouton du contexte : son emprise dessinée (mark_at.js : objets, arbres, meubles ; corps
// debout, couchés, bêtes ; tas au sol ; ce qui glisse encore), le sol sous elle, et l'étiquette posée juste au-dessus. Lu par interact_fx.js.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { groundSmooth } from './loco.js';
import { groundSpot } from './gfx_ground.js';
import { plateOf } from './ui_plate.js';
import { markAt } from './mark_at.js';

const N = {}, P = {}, _v = new THREE.Vector3(), _h = {}, PROP = { chest: 'int_chest', door_wood: 'prop_door_wood', grave: 'tombstone_01' }; // props animés d'interact_fx
export function groundY(ctx, x, y) { const h = ctx.hmap && groundSmooth.cell(ctx.hmap, x, y); return Number.isFinite(h) ? h : 0.1; }

export function targetPos(app, it) { // [x, y, z, hauteur de l'étiquette, emprise] : là où la chose est dessinée, pas au centre de sa case (mark_at.js)
  const s = app.state, ctx = app.ctx, m = it.idx !== undefined && ctx.entityMeshes.get(getNpc(s, it.idx, N).entityId);
  if (m && (it.kind !== 'search' || m.visible)) {
    const p = m.position, H = plateOf.head(m, _h), lie = !m.userData.beast && H.y - p.y < 1 && Math.hypot(H.x - p.x, H.z - p.z) > 0.6, M = lie ? markAt.lying(p.x, p.z, H.x, H.z) : markAt.body(m.userData.beast ? m.userData.kind : 'human', m.scale.x, p.x, p.z, m.rotation.y);
    return [M.x, p.y, M.z, H.y - p.y + (it.top || 0), M]; // juste au-dessus de la tête (it.top : de celle du cavalier, steed.js)
  }
  const st = it.sidx && s.structures[it.sidx - 1], o = st && app.ia.props.get(st.uid), me = getNpc(s, s.playerIdx, P);
  const M = (o && st.kind !== 'door_wood' && markAt.box(PROP[st.kind], o.position.x, o.position.z, o.rotation.y, o.scale.x, o.scale.y, o.scale.z)) || markAt(s, it, { x: me.gridX, y: me.gridY }), y0 = o ? o.position.y : groundY(ctx, it.x, it.y);
  const g = !M && !it.sidx && groundSpot(app, it.x, it.y); if (g) return [g.x, g.y, g.z, it.kind === 'search' ? 1.1 : 0.9, markAt.round(g.x, g.z, 0.36)]; // objet au sol : là où il est posé
  const wy = !M && it.sub === 'water' && ctx.wmap ? groundSmooth.cell(ctx.wmap, it.x, it.y) : NaN; if (wy === wy) return [it.x * 2, wy, it.y * 2, 1.4, Object.assign(markAt.round(it.x * 2, it.y * 2), { flat: 1 })]; // l'eau : à sa surface, pas au fond
  if (!M) return [it.x * 2, y0, it.y * 2, it.kind === 'door' || it.sub === 'door' ? 2.6 : it.kind === 'pickup' ? 1.2 : it.kind === 'well' || it.kind === 'moot' ? it.top : 1.4, markAt.round(it.x * 2, it.y * 2)];
  const tw = it.id !== undefined && ctx.heft && ctx.heft.tw.find((q) => q.id === it.id); if (tw) { const w = tw.p || tw.a; M.x += w[0] - tw.b[0]; M.z += w[2] - tw.b[2]; } // il glisse encore vers sa case (gfx_heft.js)
  const gy = ctx.hmap ? groundSmooth(ctx.hmap, M.x, M.z) : NaN; return [M.x, Math.abs(gy - y0) < 0.8 ? gy : y0, M.z, it.kind === 'well' ? it.top : markAt.tag(M), M]; // puits : au-dessus du toit (well_use.js)
}
targetPos.PROP = PROP;

targetPos.tag = (app) => { // après le dessin : à la place exacte de la cible à l'écran, sans une image de retard
  const I = app.ia, A = I && I.at, ctx = app.ctx; if (!A || !I.tag || !I.it) { if (ctx) ctx.tagBox = null; return; }
  const m = I.it.idx !== undefined && ctx.entityMeshes.get(getNpc(app.state, I.it.idx, N).entityId), H = m && m.visible ? plateOf.head(m, _h) : null;
  _v.set(H ? H.x : A[0], H ? H.y + (I.it.top || 0) : A[1] + A[3], H ? H.z : A[2]).project(ctx.camera);
  const x = (_v.x * 0.5 + 0.5) * (ctx.vw || ctx.canvas.clientWidth), y = (-_v.y * 0.5 + 0.5) * (ctx.vh || ctx.canvas.clientHeight); I.tag.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
  if (I.boxKey !== I.key || !I.box.bw) { I.boxKey = I.key; I.box = { x: 0, y: 0, bw: I.tag.offsetWidth, bh: I.tag.offsetHeight }; }
  I.box.x = x; I.box.y = y; ctx.tagBox = I.it.idx === undefined && I.box.bw ? I.box : null; // une parole ne passe pas dessous (npc_barks.js) ; sur un être, elle monte au-dessus de son prénom
};
