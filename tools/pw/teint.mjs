#!/usr/bin/env node
// tools/pw/teint.mjs — Couleur de peau telle qu'elle sort à l'écran, dans une vraie partie : le héros (ou des habitants) reçoit tour à tour
// les six teints du jeu sous la lumière de chaque heure ; on mesure les seuls pixels de peau (rendu peau noire contre peau blanche).
//   node tools/pw/teint.mjs planche.png                       héros, 9 h, 12 h 30, 16 h, 19 h, 22 h ; tableau + planche des portraits
//   node tools/pw/teint.mjs planche.png --who 4 --own         les 4 habitants les plus proches, chacun avec SON teint (celui de son look) ; un être caché par un mur est passé
// Options : --hours 9,12.5 · --at 40,52 · --seed 7 · --dist 1 · --wait 5 (s avant chaque mesure) · --tier 0 · --dpr 2 (image pour l'user) · --root <arbre> (avant/après)
//   --face : caméra devant l'être ; sinon côté soleil (là où la peau brûle)
//   --create : l'écran de création, vrais boutons « Peau » touchés l'un après l'autre (812×375), une vignette du héros par teint
//   --puce : un nombre invalide (NaN) dans un modèle est lu comme sur la puce de l'iPhone (dernière matière, blanche) et non comme sous Chromium (0, la peau)
// Lecture : « vu » = médiane des pixels de peau, « au soleil » = leur 85e centile, L = sa clarté (0 à 100, CIELAB) ; « blanc » = part des
// pixels clairs et sans teinte ; « écart » = clarté entre le teint le plus clair et le plus sombre : proche de 0, tous ont la même peau.
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const hours = opt('--hours', '9,12.5,16,19,22').split(',').map(Number), at = opt('--at', '40,52').split(',').map(Number), seed = +opt('--seed', 7), dist = +opt('--dist', 1), wait = +opt('--wait', 5), root = opt('--root'), who = +opt('--who', 0), tier = opt('--tier', null), own = has('--own'), create = has('--create'), shade = has('--face') || create, chip = has('--puce'), dpr = +opt('--dpr', 1), W = 200 * dpr, H = 260 * dpr;
const out = argv[0]; if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n')); process.exit(1); }
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const lab = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; };
const t0 = Date.now(), lap = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s', CHIP = () => { const f = WebGL2RenderingContext.prototype.shaderSource; WebGL2RenderingContext.prototype.shaderSource = function (o, t) { return f.call(this, o, t.replace(/clamp\(vReg \+ \.5, 0\., 13\.\)/, '(isnan(vReg) ? 13. : clamp(vReg + .5, 0., 13.))')); }; };
const g = await openGame({ ...(create ? { w: 812, h: 375, create: true } : { w: 420, h: 300 }), dpr, root, seed, init: chip ? CHIP : null }), P = g.page; let bad = 0;
const measure = () => P.evaluate(async ([who, own, dist, W, H, shade]) => {
  const T = await import('./vendor/three.module.min.js'), S = await import('./src/state.js'), HS = await import('./src/hero_start.js'), a = window.__app, x = a.ctx, dr = x.dream, s = a.state || { npcCount: 0, playerIdx: 0, ext: [{}], tick: 0 }, R = x.renderer, me = dr ? {} : S.getNpc(s, s.playerIdx, {}), A = {}, res = [], scene = dr ? dr.scene : x.scene; let seen = 0; if (dr) scene.traverse((o) => { if (o.material && o.material.isShaderMaterial) o.visible = false; }); // le rêve : son héros, sa lumière, sans les voiles de brume
  const tintOf = (m) => { let t = null; m && m.traverse((o) => { const q = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material); if (q && q.userData.tint && !t) t = q.userData.tint; }); return t; };
  const near = Array.from({ length: s.npcCount }, (_, i) => i).filter((i) => i !== s.playerIdx && S.getNpc(s, i, A).hp > 0 && tintOf(x.entityMeshes.get(i + 1)) && x.entityMeshes.get(i + 1).visible)
    .map((i) => [i, S.getNpc(s, i, A) && Math.hypot(A.gridX - me.gridX, A.gridY - me.gridY)]).sort((p, q) => p[1] - q[1]).slice(0, who * 3).map((e) => e[0]);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g2 = cv.getContext('2d', { willReadFrequently: true }), el = R.domElement;
  const snap = (cam) => { R.setRenderTarget(null); R.clear(); R.render(scene, cam); const k = Math.min(el.width / W, el.height / H), sw = W * k, sh = H * k; g2.drawImage(el, (el.width - sw) / 2, (el.height - sh) / 2, sw, sh, 0, 0, W, H); return g2.getImageData(0, 0, W, H).data; };
  for (const i of who ? near : [s.playerIdx]) {
    const m = dr ? dr.mesh : x.entityMeshes.get(i + 1), t = tintOf(m); if (!t) continue;
    const sd = dr ? new T.Vector3(-1.4, 2.2, 3.4) : x.lighting.sun.position.clone().sub(x.lighting.sun.target.position), keep = t[0].clone(), ang = shade ? m.rotation.y + 0.5 : Math.atan2(sd.x, sd.z) + 0.45, cam = new T.PerspectiveCamera(30, el.width / el.height, 0.1, 200), y = m.position.y + 1.15;
    cam.position.set(m.position.x + Math.sin(ang) * 3.6 * dist, y + 0.7, m.position.z + Math.cos(ang) * 3.6 * dist); cam.lookAt(m.position.x, y, m.position.z); cam.updateMatrixWorld();
    t[0].setRGB(0, 0, 0); const b0 = Uint8ClampedArray.from(snap(cam)); t[0].setRGB(1, 1, 1); const b1 = Uint8ClampedArray.from(snap(cam)), mask = [];
    for (let p = 0; p < b0.length; p += 4) if (b1[p] + b1[p + 1] + b1[p + 2] - b0[p] - b0[p + 1] - b0[p + 2] > 150) mask.push(p);
    const head = mask.length < 60 && m.getObjectByName('Head'); // la peau ne change pas avec sa teinte : on regarde quand même le visage
    if (head && shade) { const v = head.getWorldPosition(new T.Vector3()); v.y += 0.07; v.project(cam); const cx = Math.round((v.x * cam.aspect * H / 2) + W / 2), cy = Math.round((1 - v.y) / 2 * H), q = Math.round(H / 65); mask.length = 0; for (let b = -q; b <= q; b++) for (let a1 = -q; a1 <= q; a1++) mask.push(((cy + b) * W + cx + a1) * 4); }
    if (mask.length < (head ? 9 : 60) || (who && seen >= who)) { t[0].copy(keep); continue; } seen++;
    for (const c of own ? [keep.getHex()] : HS.HERO_OPTS.skin) {
      t[0].setHex(c); const d = snap(cam); let burnt = 0;
      for (const p of mask) { const hi = Math.max(d[p], d[p + 1], d[p + 2]); if (hi > 225 && hi - Math.min(d[p], d[p + 1], d[p + 2]) < 60) burnt++; }
      mask.sort((p, q) => d[p] * 0.3 + d[p + 1] * 0.6 + d[p + 2] * 0.1 - d[q] * 0.3 - d[q + 1] * 0.6 - d[q + 2] * 0.1); const at = (f) => { const lo = Math.floor(mask.length * (f - 0.06)), hi = Math.max(lo + 1, Math.floor(mask.length * (f + 0.06))), r = [0, 0, 0]; for (let q = lo; q < hi; q++) for (let k = 0; k < 3; k++) r[k] += (d[mask[q] + k] || 0) / (hi - lo); return r; }, med = at(0.5), sun = at(0.85); res.push({ i, name: s.ext[i] && s.ext[i].name, want: c, seen: med, sun, burnt: burnt / Math.max(1, mask.length), n: mask.length, png: cv.toDataURL('image/png') });
    }
    t[0].copy(keep);
  }
  return res;
}, [who, own || create, dist, W, H, shade]);
const rows = [];
try {
  console.log('partie ouverte : ' + lap()); if (!create) await tp(P, ...at); if (tier !== null) await P.evaluate(async (k) => (await import('./src/render3d.js')).setQualityTier(window.__app.ctx, k), +tier); await sleep(4000); await openEyes(P); console.log('héros posé : ' + lap());
  const say = (h, r) => {
    rows.push([h, r]); const L = r.map((e) => lab(e.sun)), gap = Math.max(...L) - Math.min(...L), dark = r.map((e) => lab([e.want >> 16, (e.want >> 8) & 255, e.want & 255])), flat = gap < 0.4 * (Math.max(...dark) - Math.min(...dark)); if (flat) bad++;
    console.log(`${h} · écart ${gap.toFixed(0)}${flat ? '  ✗ la peau ne suit pas le teint' : ''}`); r.forEach((e, k) => console.log(`   voulu ${hex([e.want >> 16, (e.want >> 8) & 255, e.want & 255])}  vu ${hex(e.seen)}  au soleil ${hex(e.sun)}  L ${L[k].toFixed(0).padStart(3)}  blanc ${(e.burnt * 100).toFixed(0).padStart(3)} %  (${e.n} px)${e.name ? '  ' + e.name : ''}`));
  };
  if (create) { const r = [];
    for (let k = 1; k <= 6; k++) {
      await P.evaluate((k) => { document.querySelector('.dr-s[data-s="skin"]').click(); document.querySelector(`[aria-label="Peau ${k}"]`).click(); }, k);
      await P.waitForFunction(() => { const m = window.__app.ctx.dream.mesh; return m && m.getObjectByName('Rig0'); }, null, { timeout: 60000 }); await sleep(1500); r.push(...await measure());
    }
    say('création', r);
  } else for (const h of hours) {
    await P.evaluate(() => { for (let i = 1; i < 2e4; i += 1) clearInterval(i); }).catch(() => {}); await hour(P, h, 900); await sleep(wait * 1000); await openEyes(P);
    const r = await measure(); if (!r.length) { console.log(`✗ ${h} h : personne à l'écran`); bad++; continue; }
    say(h + ' h', r);
  }
  const p2 = await g.context.newPage(), cols = Math.max(1, ...rows.map((r) => r[1].length)); await p2.setViewportSize({ width: cols * W + 60, height: Math.max(1, rows.length) * H });
  await p2.setContent(`<body style="margin:0;background:#111;color:#ddd;font:16px sans-serif">${rows.map(([h, r]) => `<div style="display:flex;height:${H}px"><b style="width:60px;align-self:center;text-align:center">${h}</b>${r.map((e) => `<div style="position:relative"><img src="${e.png}"><i style="position:absolute;left:6px;bottom:8px;width:30px;height:30px;border:2px solid #fff;background:${hex([e.want >> 16, (e.want >> 8) & 255, e.want & 255])}"></i></div>`).join('')}</div>`).join('')}</body>`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); await p2.screenshot({ path: out }); console.log(out);
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log('fait en ' + lap()); process.exit(g.errors.length || bad ? 2 : 0);
