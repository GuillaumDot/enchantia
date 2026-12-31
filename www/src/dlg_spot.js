// www/src/dlg_spot.js — La réplique du dialogue tient à celui qui parle : une bulle posée contre sa tête, à côté du visage d'abord (elle y reste
// d'une réplique à l'autre), au-dessus sinon, avec un trait vers lui, comme une parole dite hors dialogue (bark_spot.js : barkSpots.say). Le menu
// d'un objet tient de même à l'objet. Elle évite la colonne des réponses et la fiche du regard ; sans place (tête hors de l'écran) elle
// retombe en sous-titre, en bas à gauche. Toucher le nom déplie ce que le héros sait de lui et le fil des échanges (.wide). Elle suit la tête
// sans trembler : un jeu de quelques pixels avant de bouger, puis un glissement. Appelée après le dessin (ctx.after, interact_fx.js).
import * as THREE from '../vendor/three.module.min.js';
import { barkSpots, SPOT } from './bark_spot.js';
import { plateOf } from './ui_plate.js';
import { groundY } from './mark_spot.js';

const PIN = Object.freeze({ k: 7, dead: 5, glide: 9, re: 0.3, top: 1.25 }); // suivi de la tête (1/s), jeu avant de bouger (px), glissement (1/s), relecture des cadres (s), hauteur visée sur un objet (m)
const _v = new THREE.Vector3(), _h = {};
const box = (e) => { const r = e && e.getBoundingClientRect(); return r && r.width > 8 && r.height > 8 ? { x: r.left + r.width / 2, y: r.bottom, bw: r.width, bh: r.height, l: r.left } : null; };

function init(e) {
  const S = { src: null, off: null, key: '', t: 0, put: 0, go: 0, px: 0, py: 0, mw: 0, l: 0, r: 0, free: -1, B: [], pad: [SPOT.edge, SPOT.edge], b: { side: '' }, tl: document.createElement('i') };
  S.tl.className = 'dlg-tl'; e.appendChild(S.tl);
  e.querySelector('h4').addEventListener('click', () => { e.classList.toggle('wide'); S.t = 0; }); // ce qu'il sait de lui, le fil des échanges : à la demande
  return S;
}
function drop(S, e, ctx) { if (ctx) ctx.sayBox = null; if (S.put || e.classList.contains('pin')) { e.classList.remove('pin'); e.style.transform = ''; e.style.maxWidth = ''; S.put = 0; S.mw = 0; } }
// Les cadres à éviter et la bande libre, relus trois fois par seconde ; la taille de la bulle, dès que son texte change.
function frames(app, D, S, e, w, x, hr) {
  const c = box(D.el.lastElementChild), col = !!c && c.l > w / 2, p = getComputedStyle(D.el), K = app.ken;
  S.pad = [p.paddingLeft, p.paddingRight].map((v) => Math.max(SPOT.edge, parseFloat(v) || 0)); S.l = S.pad[0]; S.r = col ? c.l : w - S.pad[1];
  S.B = [c, K && K.classList.contains('on') && !D.el.contains(K) && box(K)].filter(Boolean); // l'annonce, elle, descend au bas de la bande libre le temps du dialogue (ui_book.css)
  const free = col ? Math.round(c.l) : 0; if (free !== S.free) { S.free = free; document.body.style.setProperty('--dlg-l', free ? free + 'px' : '100vw'); }
  const mw = barkSpots.room(x, hr, S.l, S.r); if (mw !== S.mw) { S.mw = mw; e.style.maxWidth = mw + 'px'; }
  e.classList.add('pin'); S.b.bw = e.offsetWidth || 1; S.b.bh = e.offsetHeight || 1;
}

export function placeSay(app, dt = 0.016) {
  const D = app.dlg, ctx = app.ctx, e = D && D.src && D.el && D.el.firstElementChild, cam = ctx && ctx.camera; if (!e || !cam) { if (ctx) ctx.sayBox = null; return; }
  const S = D.spot || (D.spot = init(e)), w = ctx.vw || innerWidth, h = ctx.vh || innerHeight, b = S.b;
  if (S.src !== D.src) { S.src = D.src; S.off = null; S.put = 0; S.t = 0; b.side = ''; e.classList.remove('wide'); }
  const m = D.idx >= 0 ? ctx.entityMeshes && ctx.entityMeshes.get(D.idx + 1) : null, at = D.idx < 0 && D.src.at; let x, y, hr = 9;
  if (m && m.visible) {
    const p = m.position, H = plateOf.head(m, _h), O = S.off || (S.off = { x: H.x - p.x, y: H.y - p.y, z: H.z - p.z }), a = Math.min(1, Math.max(0, dt) * PIN.k);
    O.x += (H.x - p.x - O.x) * a; O.y += (H.y - p.y - O.y) * a; O.z += (H.z - p.z - O.z) * a;
    _v.set(p.x + O.x, p.y + O.y - 0.34, p.z + O.z).project(cam); hr = (-_v.y * 0.5 + 0.5) * h; _v.set(p.x + O.x, p.y + O.y, p.z + O.z).project(cam);
  } else if (at && at.x === at.x) _v.set(at.x * 2, groundY(ctx, at.x, at.y) + PIN.top, at.y * 2).project(cam);
  else return drop(S, e, ctx);
  if (_v.z > 1) return drop(S, e, ctx);
  x = (_v.x * 0.5 + 0.5) * w; y = (-_v.y * 0.5 + 0.5) * h; hr = m ? Math.max(3, (hr - y) / 2) : 9;
  const key = D.full.length + (e.classList.contains('wide') ? 'w' : '') + (D.log ? D.log.length : 0);
  if ((S.t -= dt) <= 0 || S.key !== key) { S.t = PIN.re; S.key = key; frames(app, D, S, e, w, x, hr); }
  b.hx = x; b.hy = y; b.hr = hr; barkSpots.say(b, w, h, S.B, S.pad);
  if (!b.on && S.put && S.t < PIN.re) { S.t = PIN.re; frames(app, D, S, e, w, x, hr); barkSpots.say(b, w, h, S.B, S.pad); } // la caméra recadre, la tête a bougé depuis la mesure : la largeur se refait avant de renoncer
  if (!b.on) return drop(S, e, ctx);
  const tx = b.x - b.bw / 2, ty = b.y - b.bh, d = Math.hypot(tx - S.px, ty - S.py);
  if (!S.put) { S.put = 1; S.go = 0; S.px = tx; S.py = ty; } else { if (d > PIN.dead) S.go = 1; if (S.go) { const a = Math.min(1, Math.max(0, dt) * PIN.glide); S.px += (tx - S.px) * a; S.py += (ty - S.py) * a; if (d < 0.6) S.go = 0; } }
  e.style.transform = `translate3d(${S.px.toFixed(1)}px,${S.py.toFixed(1)}px,0)`;
  b.x = S.px + b.bw / 2; b.y = S.py + b.bh; const Q = ctx.sayBox || (ctx.sayBox = {}); Q.x = b.x; Q.y = b.y + 6; Q.bw = b.bw + 20; Q.bh = b.bh + 12; // les paroles des autres ne passent pas dessous (npc_barks.js) ; une marge : elles glissent, elle aussi
  const [ax, ay, l, an] = barkSpots.tail(b); // le trait part de la bulle telle qu'elle est posée
  S.tl.style.transform = `translate(${(ax - S.px).toFixed(1)}px,${(ay - S.py).toFixed(1)}px) rotate(${an.toFixed(2)}rad) scaleX(${(l / 10).toFixed(2)})`;
}
placeSay.PIN = PIN;
