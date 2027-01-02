// www/src/gfx_portrait.js — L'icône d'un personnage, c'est sa tête : on rend son vrai modèle (habits, casque, barbe, teint) dans une
// petite cible 3/4 face, éclairée comme un portrait (lumière chaude, liseré froid), fond transparent. Un rendu ~1 ms, au plus un toutes
// les 0,4 s, gardé par entité (ctx.faces) et refait quand le modèle change (pièces du rig arrivées, tenue changée). Le mesh passe le
// temps du rendu dans la scène du portrait puis revient. Sans WebGL (Node) : null, l'interface garde le portrait peint.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { createClothMaterial } from './gfx_cloth.js';

const SZ = 160, OUT = 96, GAP = 400, N = {}, _h = new THREE.Vector3(), _b = new THREE.Box3(), WIDE = /^(straw|hat)/; // bord large : recul
let R = null, lastShot = -1e9, _hb = null, _far = 1, _yaw = null; const BEAST = [0.38, 0.3, 1.1]; // tête d'une bête : en avant, au-dessus de l'encolure (x sa hauteur), recul

function rig() {
  if (R) return R;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, 0.05, 20);
  const key = new THREE.DirectionalLight(0xffdcb0, 2.4), rim = new THREE.DirectionalLight(0x9cb8ff, 1.6), fill = new THREE.HemisphereLight(0xffeedd, 0x302418, 1.1);
  sc.add(key, key.target, rim, rim.target, fill);
  const out = document.createElement('canvas'), tmp = document.createElement('canvas'); out.width = out.height = OUT; tmp.width = tmp.height = SZ;
  const lut = new Uint8ClampedArray(256); // linéaire -> sRGB, avec une épaule douce (pas de tone mapping hors écran)
  for (let i = 0; i < 256; i++) { const c = i / 255, t = c / (1 + 0.35 * c) * 1.35; lut[i] = Math.round(255 * (t <= 0.0031308 ? 12.92 * t : 1.055 * Math.pow(t, 1 / 2.4) - 0.055)); }
  R = { sc, cam, key, rim, out, tmp, oc: out.getContext('2d'), tc: tmp.getContext('2d'), rt: new THREE.WebGLRenderTarget(SZ, SZ), buf: new Uint8Array(SZ * SZ * 4), img: new ImageData(SZ, SZ), lut, clear: new THREE.Color() };
  return R;
}

function headOf(mesh) { // centre de la tête : l'os Head du LOD affiché s'il existe, sinon le haut de la silhouette
  const R = mesh.userData.rig, L = R && R.lods && R.lods[R.cur], hb = _hb = (L && L.root || mesh).getObjectByName('Head');
  _far = 1; _yaw = null; if (hb) { hb.getWorldPosition(_h); _h.y += 0.07; return _h; }
  const nk = mesh.getObjectByName('Neck'), p = mesh.position;
  if (nk) { // bête (cheval, loup) : pas d'os de tête, elle est au bout de l'encolure, devant ; on recule selon la taille
    nk.getWorldPosition(_h); const dx = _h.x - p.x, dz = _h.z - p.z, d = Math.hypot(dx, dz) || 1, hn = Math.max(0.3, _h.y - p.y);
    _far = Math.max(1, hn / 0.75) * BEAST[2]; _yaw = Math.atan2(dx, dz); return _h.set(_h.x + dx / d * hn * BEAST[0], _h.y + hn * BEAST[1], _h.z + dz / d * hn * BEAST[0]);
  }
  _b.setFromObject(mesh); const top = _b.max.y, ht = Math.max(0.6, top - _b.min.y);
  return _h.set(p.x, top - ht * 0.075, p.z);
}

// Rend la tête du mesh ; retourne une URL d'image (PNG) ou null.
export function headShot(ctx, mesh) {
  const r = ctx && ctx.renderer; if (!r || !mesh || !mesh.parent || typeof document === 'undefined') return null;
  const P = rig(), parent = mesh.parent, vis = mesh.visible, u = mesh.userData, wide = WIDE.test((u.look && u.look.head) || '');
  mesh.visible = true; mesh.updateWorldMatrix(true, true);
  const h = headOf(mesh), e = _hb && _hb.matrixWorld.elements; // l'axe Z de l'os Head = où regarde le visage (regard, geste, animation compris)
  const yaw = (e && Math.hypot(e[8], e[10]) > 0.3 ? Math.atan2(e[8], e[10]) : _yaw !== null ? _yaw : mesh.rotation.y + (u.gz || 0)) + 0.38, fx = Math.sin(yaw), fz = Math.cos(yaw), dist = (wide ? 1.3 : 0.95) * _far;
  P.cam.position.set(h.x + fx * dist, h.y + (wide ? -0.06 : 0.01), h.z + fz * dist); P.cam.lookAt(h.x, h.y + (wide ? 0.01 : -0.02), h.z); P.cam.updateMatrixWorld(); // à hauteur d'yeux ; chapeau large : un peu dessous
  P.key.position.set(h.x + Math.sin(yaw + 0.8) * 2, h.y + 1.6, h.z + Math.cos(yaw + 0.8) * 2); P.key.target.position.copy(h);
  P.rim.position.set(h.x - fx * 2, h.y + 0.9, h.z - fz * 2); P.rim.target.position.copy(h);
  const prev = r.getRenderTarget(), ca = r.getClearAlpha(), auto = r.autoClear, C = createClothMaterial.cut, c0 = C.value; r.getClearColor(P.clear);
  P.sc.add(mesh); C.value = 0.5; // un poil est là ou pas : la cible n'a qu'un point par pixel
  try {
    r.setRenderTarget(P.rt); r.setClearColor(0x000000, 0); r.autoClear = true; r.clear(); r.render(P.sc, P.cam);
    r.readRenderTargetPixels(P.rt, 0, 0, SZ, SZ, P.buf);
  } finally {
    C.value = c0; r.setRenderTarget(prev); r.setClearColor(P.clear, ca); r.autoClear = auto;
    parent.add(mesh); mesh.visible = vis;
  }
  const d = P.img.data, b = P.buf, L = P.lut; let any = 0;
  for (let y = 0; y < SZ; y++) { // la cible est à l'envers (origine en bas)
    const src = (SZ - 1 - y) * SZ * 4, dst = y * SZ * 4;
    for (let x = 0; x < SZ * 4; x += 4) { const a = b[src + x + 3] ? 255 : 0; d[dst + x] = L[b[src + x]]; d[dst + x + 1] = L[b[src + x + 1]]; d[dst + x + 2] = L[b[src + x + 2]]; d[dst + x + 3] = a; any |= a; }
  }
  if (!any) return null;
  P.tc.putImageData(P.img, 0, 0); P.oc.clearRect(0, 0, OUT, OUT); P.oc.imageSmoothingQuality = 'high'; P.oc.drawImage(P.tmp, 0, 0, OUT, OUT);
  return P.out.toDataURL('image/png');
}

const keyOf = (m) => m.uuid + ':' + m.children.length + ':' + (m.userData.rig ? 1 : 0);

// Tête du PNJ idx (URL ou null). Rendue si le mesh est là et visible, sinon la dernière gardée. now : sans attendre le délai.
export function portraitOf(app, idx, now0 = false) {
  const s = app && app.state, ctx = app && app.ctx; if (!s || !ctx || !ctx.renderer || idx == null || idx < 0 || idx >= s.npcCount) return null;
  const F = ctx.faces || (ctx.faces = new Map()), eid = getNpc(s, idx, N).entityId, m = ctx.entityMeshes && ctx.entityMeshes.get(eid), c = F.get(eid);
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (m && m.visible && (!c || (c.key !== keyOf(m) && now - c.t > 1500) || (idx === s.playerIdx && now - c.t > 30000)) && now - lastShot > (now0 ? 0 : GAP)) {
    lastShot = now; const url = headShot(ctx, m);
    F.set(eid, { url: url || (c && c.url) || null, key: url ? keyOf(m) : '', t: now }); if (url) return url; // rendu vide : pas de nouvel essai avant 1,5 s (chaque lecture fait attendre la puce graphique)
  }
  return c ? c.url : null;
}
portraitOf.has = (app, idx) => { const c = app && app.ctx && app.ctx.faces && app.state && app.ctx.faces.get(getNpc(app.state, idx, N).entityId); return !!(c && c.url); };
