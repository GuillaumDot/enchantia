// www/src/gfx_draft.js — La maison que le héros est en train de tracer (Three) : sa charpente en transparence, à sa vraie taille, qui suit chaque pas ; verte si elle
// tient là, rouge sinon. Une seule maille, refaite quand le tracé change.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './relief.js';
import { frameOf } from './frame.js';
import { carcass } from './frame_geo.js';
import { DIR4 } from './works.js';
import { traceOf } from './way_hero.js';

const MAT = {}, mat = (ok) => MAT[ok] || (MAT[ok] = new THREE.MeshBasicMaterial({ color: ok ? 0xbfe8a0 : 0xff7a5a, transparent: true, opacity: 0.42, depthWrite: false }));
export function syncDraft(ctx, s) { // à chaque image (gfx_build.js) : ne travaille que si le tracé a bougé
  const T = traceOf(s), q = T && T.plan, G = ctx.draftFx || (ctx.draftFx = { sig: '', m: null }), ok = !!(q && T.quote && T.quote.ok), sig = q ? [q.x, q.y, q.r, q.w, q.p, q.k, ok].join() : ''; if (sig === G.sig) return !!G.m; G.sig = sig;
  if (G.m) { ctx.scene.remove(G.m); G.m.geometry.dispose(); G.m = null; } if (!q || !ctx.grid) return false; const F = frameOf(q.k, q.w, q.p, q.c); if (!F) return false;
  const a = new Uint8Array(F.N).fill(3); for (const k of ['wall', 'roof', 'door']) for (let i = 0; i < F.len[k]; i++) a[F.off[k] + i] = 0; const C = carcass(F, a, { fresh: false, open: false, phase: 'wall' }), g = new THREE.BufferGeometry(), d = DIR4[q.r], x = q.x - d[0] * (q.p - 3) / 2, y = q.y - d[1] * (q.p - 3) / 2;
  if (!C.p.length) return false; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(C.p), 3)); const m = G.m = new THREE.Mesh(g, mat(ok)); m.position.set(x * 2, heightAt(ctx.grid, x, y), y * 2); m.rotation.y = Math.atan2(d[0], d[1]); m.renderOrder = 4; m.userData.noGrip = true; ctx.scene.add(m); return true;
}
