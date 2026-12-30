// www/src/way_fx.js — Les chemins qu'on construit, à l'écran (rendu). Le héros qui trace voit ses piquets, sa corde et le sol qu'il réserve (vert,
// ou rouge si ça ne passe pas), un bandeau lui dit la longueur, le temps, les pierres. À l'ouvrage, son corps débroussaille, nivelle ou pose la
// dalle ; le pas fini, il avance de lui-même au suivant ; un coup de stick et il s'arrête là. Tout chantier proche montre ses piquets.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { heightAt, slopeAt } from './relief.js';
import { WAY, WAYS, waysOf, wayById, ptsOf, frontOf, openWay } from './ways.js';
import { startLay, stopLay } from './way_life.js';
import { traceStart, traceOf, traceTick, traceOpen, traceStop, standOf, useWay } from './way_hero.js';
import { syncDraft } from './gfx_draft.js';
import { playGesture } from './anim_live.js';
import { faceToward } from './loco.js';
import { spawnPuff } from './vfx_elem.js';
import { hapticTap } from './native_bridge.js';
import { SETTLEMENTS } from './settlement.js';
import { townWay } from './way_town.js';
import { stake } from './stake.js';

const N = {}, TILE = 400, POLE = 220, SEE = 34, SL = {}, UP = new THREE.Vector3(0, 1, 0);
const CSS = `.way-bar{position:fixed;left:50%;top:calc(var(--pad-t,10px) + 46px);transform:translateX(-50%);z-index:22;display:flex;align-items:center;gap:10px;max-width:min(92vw,560px);padding:6px 8px 6px 14px;border-radius:14px;
border:1px solid #8a6a3a;background:linear-gradient(#2a2016ee,#140f0aee);color:#f3e2c0;font:13px Georgia,serif;box-shadow:0 2px 12px #000b}.way-bar[hidden]{display:none}.way-bar p{margin:0;flex:1;line-height:1.3}.way-bar b{display:block;font-size:14px;color:#f0c878}
.way-bar.bad b{color:#ff9a7a}.way-bar button{min-height:44px;padding:0 12px;border-radius:10px;border:1px solid #8a6a3a;background:#3a2c1a;color:#f3e2c0;font:13px Georgia,serif}.way-bar button.go{background:#8a5a20;border-color:#e0a850;color:#fff4dc}.way-bar button:disabled{opacity:.4}`;
const G = { app: null, bar: null, sig: '', k: -1, gk: -1, hold: -1, mv: null, set: null, seen: '', tt: 0 };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
const cheb = (n, p) => Math.max(Math.abs(n.gridX - p[0]), Math.abs(n.gridY - p[1]));
const hm = (m) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`);

function toast(app, text) {
  const t = app.hud && app.hud.toast; if (!t || !text) return;
  t.textContent = text; t.classList.add('on'); clearTimeout(G.tt); G.tt = setTimeout(() => t.classList.remove('on'), 3600);
}

// --- le bandeau : le devis du tracé, puis l'avancement de l'ouvrage ---
function bar(app, mode, title, text, bad, B) {
  if (typeof document === 'undefined') return;
  if (!G.bar) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); G.bar = document.createElement('div'); G.bar.className = 'way-bar'; G.bar.hidden = true; document.body.appendChild(G.bar); }
  const sig = mode + '|' + title + '|' + text + '|' + bad; if (sig === G.sig) return; G.sig = sig; G.bar.hidden = !mode; if (!mode) return;
  G.bar.classList.toggle('bad', !!bad);
  if (G.bar.dataset.mode !== mode) { G.bar.dataset.mode = mode; G.bar.replaceChildren(document.createElement('p')); for (const [label, cls, fn] of B) { const b = document.createElement('button'); b.textContent = label; b.className = cls; b.onclick = (e) => { e.stopPropagation(); fn(); }; G.bar.appendChild(b); } }
  const p = G.bar.firstChild, b = document.createElement('b'); b.textContent = title; p.replaceChildren(b, text); const go = G.bar.querySelector('.go'); if (go) go.disabled = !!bad;
}
function drawBar(app, s) {
  const T = traceOf(s), L = startLay.of(s);
  if (T) {
    const Q = T.quote, K = WAY[T.k] || traceStart[T.k], have = openWay.stones(s, s.playerIdx), few = traceStart[T.k] ? false : T.k === 'court' ? Q.n < 4 : T.P.length < 2;
    const say = Q.say ? Q.say : few ? (T.k === 'court' ? 'Marche jusqu\'au coin opposé.' : 'Marche : le tracé te suit.') : !Q.ok ? Q.text : `${T.k === 'court' ? `${T.t.w} × ${T.t.h} cases` : Math.round(Q.m) + ' m'} · ${hm(Q.min)} d'ouvrage${Q.stone ? ` · ${Q.stone} pierres (tu en as ${have})` : ''}${Q.trees ? ` · ${Q.trees} arbre${Q.trees > 1 ? 's' : ''} à abattre` : ''}`;
    bar(app, 'trace', K.label, say, few || !Q.ok, [['Ouvrir', 'go', () => { const r = traceOpen(s); G.k = G.gk = G.hold = -1; app.move = app.tapAct = null; toast(app, r.text); hapticTap(r.ok ? 'medium' : 'light'); }], ['Annuler', '', () => traceStop(s)]]); return;
  }
  const q = L && wayById(s, L.id); if (!q || q.d !== undefined) { bar(app, ''); return; }
  const F = frontOf(s, q, L.end), n = ptsOf(q).length, st = F && F.stone ? ` · ${openWay.stones(s, s.playerIdx)} pierres en sac` : '';
  bar(app, 'work', `${WAY[q.k].label} : ${Math.floor((q.a + q.b) * 100 / n)} %`, `${q.a + q.b} pas sur ${n}${st}`, false, [['Arrêter', '', () => { stopLay(s, 'left'); app.move = null; }]]);
}

// --- piquets, corde et sol réservé ---
function setup(ctx) {
  const im = (geo, mat, n) => { const o = new THREE.InstancedMesh(geo, mat, n); o.count = 0; o.frustumCulled = false; ctx.scene.add(o); return o; };
  const tile = im(new THREE.PlaneGeometry(1.86, 1.86).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), TILE); tile.renderOrder = 3; tile.setColorAt(0, _c.setHex(0xffffff));
  const pole = im(new THREE.CylinderGeometry(0.032, 0.042, 0.95, 6).translate(0, 0.32, 0), new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.9 }), POLE), rope = im(new THREE.BoxGeometry(1, 0.022, 0.022), new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 1 }), POLE);
  pole.castShadow = true; return { tile, pole, rope, nt: 0, np: 0, nr: 0, ctx };
}
function tileAt(s, x, y, hex) {
  const S = G.set; if (S.nt >= TILE) return; slopeAt(s.grid, x, y, SL); _n.set(-SL.dx * SL.slope, 1, -SL.dy * SL.slope).normalize(); _q.setFromUnitVectors(UP, _n);
  _m.compose(_p.set(x * 2, heightAt(s.grid, x, y) + 0.05, y * 2), _q, _s.set(1, 1, 1)); S.tile.setMatrixAt(S.nt, _m); S.tile.setColorAt(S.nt++, _c.setHex(hex));
}
function poleAt(s, x, z) { const S = G.set, y = heightAt(s.grid, x / 2, z / 2); if (S.np < POLE) { _m.compose(_p.set(x, y, z), _q.identity(), _s.set(1, 1, 1)); S.pole.setMatrixAt(S.np++, _m); } return [x, y + 0.66, z]; }
function ropeAt(a, b) { const S = G.set; if (S.nr >= POLE || !a) return; const l = _n.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).length(); if (l < 0.1) return; _n.divideScalar(l); _q.setFromUnitVectors(_p.set(1, 0, 0), _n); _m.compose(_p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q, _s.set(l, 1, 1)); S.rope.setMatrixAt(S.nr++, _m); }
function side(s, k, P, i0, i1, n) { // une ligne de piquets de chaque côté du tracé, tous les 3 pas, reliés par la corde
  if (k === 'court') { const [a, b, c, d] = P; const o = [[a, b], [c, b], [c, d], [a, d]].map((e) => poleAt(s, e[0], e[1])); for (let j = 0; j < 4; j++) ropeAt(o[j], o[(j + 1) % 4]); return; }
  const w = k === 'road' ? [-3.2, 3.2] : [-1.2, 3.2]; let A = null, B = null;
  for (let i = i0; i <= i1; i++) {
    if ((i - i0) % 3 && i !== i1) continue; const p = P[i]; if (cheb(n, p) > SEE) { A = B = null; continue; }
    const u = P[Math.min(P.length - 1, i + 1)], v = P[Math.max(0, i - 1)], dx = u[0] - v[0], dy = u[1] - v[1], l = Math.hypot(dx, dy) || 1, ox = k === 'road' ? 0 : 1, r = k === 'road' ? w[1] : 2.3;
    const a = poleAt(s, p[0] * 2 + ox - dy / l * r, p[1] * 2 + ox + dx / l * r), b = poleAt(s, p[0] * 2 + ox + dy / l * r, p[1] * 2 + ox - dx / l * r); ropeAt(A, a); ropeAt(B, b); A = a; B = b;
  }
}
const edge = (t) => [t.x * 2 - 1.2, t.y * 2 - 1.2, (t.x + t.w - 1) * 2 + 1.2, (t.y + t.h - 1) * 2 + 1.2];
function rebuild(app, s, n) {
  const S = G.set || (G.set = setup(app.ctx)), T = traceOf(s); S.nt = S.np = S.nr = 0;
  if (T && T.t) {
    const hex = T.quote.ok || T.quote.why === 'short' ? 0x7ed06a : 0xff6a4a, B = T.t.k === 'court' ? 1 : WAY[T.k].w, seen = new Set();
    for (const p of [...(T.t.pts || ptsOf(T.t))].reverse()) for (let j = T.k === 'road' ? -1 : 0; j < (T.k === 'road' ? 2 : B); j++) for (let i = T.k === 'road' ? -1 : 0; i < (T.k === 'road' ? 2 : B); i++) { const x = p[0] + i, y = p[1] + j, k = x * 8192 + y; if (!seen.has(k) && cheb(n, [x, y]) < SEE) { seen.add(k); tileAt(s, x, y, hex); } }
    if (T.door) tileAt(s, T.door[0], T.door[1], 0xffd27a); // le seuil
    if (T.t.k === 'court') side(s, 'court', edge(T.t), 0, 0, n); else side(s, T.k, T.P, 0, T.P.length - 1, n);
  }
  for (const q of waysOf(s)) if (q.d === undefined && cheb(n, [q.x, q.y]) < SEE + (q.c ? q.c.length : 12)) { const P = ptsOf(q); if (q.k === 'court') side(s, 'court', edge(q), 0, 0, n); else side(s, q.k, P, q.a, P.length - 1 - q.b, n); }
  for (const [o, c] of [[S.tile, S.nt], [S.pole, S.np], [S.rope, S.nr]]) { o.count = c; o.visible = c > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
}

// --- le corps à l'ouvrage ---
export function wayRun(app, it) { const r = useWay(app.state, it); G.k = G.gk = G.hold = -1; app.move = null; return r.text; }
function follow(app, s, n) {
  const L = startLay.of(s), J = app.joy || null, q = L && wayById(s, L.id), F = q && frontOf(s, q, L.end); if (!F) { G.k = G.gk = -1; return; }
  const pm = app.ctx.entityMeshes.get(n.entityId), at = standOf(q, F.k, L.end), here = n.gridX === at[0] && n.gridY === at[1], stick = app.move ? app.move !== G.mv : J && J.walking;
  if (stick) { stopLay(s, 'left'); return; } // le pouce ou un toucher ailleurs reprend la main
  if (!here && G.hold !== F.k) {
    if (G.k !== F.k) { G.k = F.k; if (s.blocked && s.blocked(at[0], at[1], s.playerIdx) && cheb(n, [F.x, F.y]) <= WAYS.reach) G.hold = F.k; else app.move = G.mv = { x: at[0], y: at[1] }; return; }
    if (app.move === G.mv && app.move) return; if (cheb(n, [F.x, F.y]) <= WAYS.reach) G.hold = F.k; else stopLay(s, 'far', 'Le chantier est hors d\'atteinte.'); return;
  }
  G.k = F.k; if (!pm || G.gk === F.k) return; G.gk = F.k; const X = F.x * 2, Z = F.y * 2, x0 = n.gridX, y0 = n.gridY; faceToward(pm, X, Z);
  playGesture(app, pm, { kind: 'job', sub: startLay.clip(q, F.k), x: F.x, y: F.y }, 'job', 'forge_hammer', X, heightAt(s.grid, F.x, F.y), Z, { keep: () => { const l = startLay.of(s), o = l && l.id === q.i && frontOf(s, q, l.end); return !!o && o.k === F.k && n.gridX === x0 && n.gridY === y0; } });
}

// À chaque image, après le pas du héros (main.js).
export function stepWayFx(app, dt) {
  const s = app.state; if (!app.ctx || s.playerIdx < 0) return; const T = traceTick(s), live = T || startLay.of(s); syncDraft(app.ctx, s); if (!live && !waysOf(s).length && !G.seen) return;
  const n = getNpc(s, s.playerIdx, N); follow(app, s, n); drawBar(app, s);
  let sig = (T ? T.k + T.v : '') + '|' + (n.gridX >> 3) + ',' + (n.gridY >> 3); for (const q of waysOf(s)) if (q.d === undefined) sig += '|' + q.i + ':' + q.a + ':' + q.b;
  if (sig !== G.seen) { G.seen = sig; rebuild(app, s, n); }
}
// Événements du cœur (main.onEvents) : le sol change, la poussière vole, ce qui se dit.
export function feedWayFx(app, ev) {
  const s = app.state; let k = 0;
  for (const e of ev) {
    if (e.t === 'lay_end') { if (app.move === G.mv) app.move = null; toast(app, e.text + (e.pay ? ` + ${e.pay} cuivre${e.pay > 1 ? 's' : ''}` : '')); if (e.why === 'done') hapticTap('success'); k++; continue; }
    if (!/^way_/.test(e.t) || s.playerIdx < 0) continue; const n = getNpc(s, s.playerIdx, N), d = cheb(n, [e.x, e.y]); if (d > 44) continue; k++; app.ctx.needsResync = true;
    if (e.t === 'way_lay' && app.ctx.elemFx) spawnPuff(app.ctx.elemFx, 'dust', e.x * 2, heightAt(s.grid, e.x, e.y) + 0.12, e.y * 2, 5, 0.8);
    if (e.t === 'way_open' && e.tid !== undefined && e.who < 0 && stake(s, e)) { const T = SETTLEMENTS[e.tid], q = wayById(s, e.id), w = q && townWay.why(q); if (T) toast(app, `${T.name} ouvre ${e.kind === 'trail' ? 'un sentier' : e.kind === 'road' ? 'une route' : 'un parvis'}${w ? ' vers ' + w : ''}.`); }
  }
  return k;
}
