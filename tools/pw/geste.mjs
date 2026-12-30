#!/usr/bin/env node
// tools/pw/geste.mjs — Le corps du jeu (tous ses crochets, les vrais modules) dans une scène vide, vu de près : 4 s au lieu des 2 min d'une vraie
// partie. Une rangée de vignettes par scène, le temps en secondes ; dessous, ce qui n'est pas naturel : os qui claquent, main ou coude en l'air
// chez un corps couché, main posée loin de son appui, pied dans l'obstacle ou dans le sol.
//   node tools/pw/geste.mjs out.png --scenes 'franchir:speed:.95:.25;franchir:safety:.95:.3:pas'   un geste par-dessus un obstacle (haut, épais ; :pas au pas, :pierre un muret)
//   --scenes 'posture:0,2,0' (debout, couché, debout ; +m : il avance, « 2m ») ; 'geste:sleep_curled,wake' (clips l'un après l'autre, 2 s chacun ou « nom/3 »)
//   --cam cote|jeu|face|dos (jeu : la plongée de la caméra du jeu) ; --n 12 vignettes ; --t 0.5,2.5 (de quand à quand) ; --dpr 2 ; --root /tmp/base ;
//   --cell 170x230 ; --seul : mesures sans image ; --look '{"sex":0}' : sa tenue ; --trace os : la place de l'os à chaque image, sa vitesse de rotation ; --kid, --age n
import { launch, serve, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const N = +opt('--n', 10), [CW, CH] = opt('--cell', '170x230').split('x').map(Number), O = { scenes: opt('--scenes', 'posture:0,2').split(';').map((s) => s.trim()).filter(Boolean), cam: opt('--cam', 'cote'), N, CW, CH, T: (opt('--t') || '').split(',').filter(Boolean).map(Number), seul: has('--seul'), trace: opt('--trace', ''), look: JSON.parse(opt('--look', '{}')), age: has('--kid') ? 1 : +opt('--age', 3) };
const DPR = +opt('--dpr', 1), ROOT = opt('--root'), out = argv[0] || 'geste.png', g = await launch({ w: N * CW, h: O.scenes.length * CH, dpr: DPR, touch: false });
await serve(g.page, ROOT, (p) => (p === '/__geste.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1c1612"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__geste.html');
const r = await g.page.evaluate(async (O) => {
  const I = (f) => import('./src/' + f + '.js'), THREE = await import('./vendor/three.module.min.js'), HA = await I('human_anim'), NL = await I('npc_look'), LO = await I('loco'), BU = await I('bumps');
  await I('anim_inert'); await I('foot_plant'); await I('phys_rig'); await I('ground_guard'); const VF = await I('vault_fx'), AL = await I('anim_lib'), { N, CW, CH } = O, out = [], errs = [];
  const hm = new Float32Array(4096); hm.bumps = BU.bumpReg(); const W = N * CW, H = O.scenes.length * CH, rd = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
  rd.setPixelRatio(window.devicePixelRatio); rd.setSize(W, H); rd.setClearColor(0x93a7b3); rd.setScissorTest(true); rd.shadowMap.enabled = true; rd.outputColorSpace = THREE.SRGBColorSpace; const labels = [];
  for (let row = 0; row < O.scenes.length; row++) {
    const [kind, ...A] = O.scenes[row].split(':'), scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff4e0, 2.6); scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x6b6048, 2.1), sun, sun.target); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); sun.shadow.mapSize.set(1024, 1024);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(80, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7d8656, roughness: 1 })); gm.receiveShadow = true; gm.userData.noGrip = 1; scene.add(gm); const grid = new THREE.GridHelper(80, 80, 0x6a7248, 0x6a7248); grid.position.y = 0.004; grid.userData.noGrip = 1; scene.add(grid);
    const look = NL.deriveNpcLook({ entityId: 11, bitFlags: 512, faction: 1, level: 3, ageLife: O.age }, { cls: 5, town: 0, sex: 0 }); look.back = 'none'; look.tool = null; look.cloak = 0; Object.assign(look, O.look);
    const mesh = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; mesh.add(body); mesh.userData = { look, entityId: 1, age: O.age, lodNear: true, anim: 'idle', parts: [] }; mesh.position.set(-10, 0, 0); mesh.rotation.y = Math.PI / 2; scene.add(mesh);
    if (!(await HA.upgradeHuman(mesh))) { errs.push('pas de modèle'); break; } const u = mesh.userData, R = u.rig, dt = 1 / 60, fast = kind === 'franchir' && !A.includes('pas'); mesh.traverse((c) => { if (c.isMesh) c.castShadow = true; });
    const app = { state: { playerIdx: 0, up: { vq: [] } }, ctx: { entityMeshes: new Map([[1, mesh]]), hmap: hm, scene, terrain: gm, vfx: null } }, ask = []; let tx = -5, end = 3, OB = null; // tx : la case (2 m) où la simulation le met
    if (kind === 'franchir') { // il vient de loin ; la case d'avant l'obstacle atteinte, la simulation le met derrière
      const mv = A[0] || 'speed', h = +(A[1] || 0.95), d = +(A[2] || 0.25), stone = A.includes('pierre'), m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), put = (sx, sy, sz, x, y, z, c) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m(c)); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; scene.add(b); };
      if (d < 0.35 && !stone) { for (const z of [-1.2, 1.2]) put(0.12, h + 0.1, 0.12, 0, (h + 0.1) / 2, z, 0x6b4a2c); for (const y of [h - 0.05, h * 0.52]) put(0.08, 0.1, 2.5, 0, y, 0, 0x80603c); } else put(d, h, 2.6, 0, h / 2, 0, stone ? 0x77716a : 0x7a5a38);
      const iv = fast ? 0.5 : 1.45, S = fast ? -3 : -2; for (let c = -4, k = 0; c <= S; c++, k++) ask.push([0.2 + k * iv, () => { tx = c; }]); const tg = 0.2 + (S + 4) * iv + iv * 0.9; OB = { h, d };
      if (S < -1) ask.push([tg - (fast ? 0 : 0.02), () => { tx = -1; }]); const t1 = tg + (fast ? iv * 0.8 : iv); ask.push([t1, () => { app.state.up.vq.push({ t: 'vault', idx: 0, from: [-1, 0], to: [1, 0], x: 0, y: 0, m: mv, md: stone ? 'ruin_wall_01' : 'fence_wood', h, d, a: 2 - d / 2, b: 2 + d / 2, side: 0, fall: 0, land: mv === 'over' || !fast ? 'soft' : 'run', run: fast ? 1 : 0, quiet: 0, T: 1 }); VF.stepVaultFx(app); tx = 1; }]);
      if (fast) for (let k = 1; k < 4; k++) ask.push([t1 + 0.55 + k * iv, () => { tx = 1 + k; }]); end = t1 + (mv === 'strad' ? 4.6 : mv === 'over' ? 3.2 : fast ? 1.9 : 2.6); if (!O.T.length) O.t0 = t1 - 0.1;
    } else if (kind === 'posture') { let t = 0.3; for (const p of (A[0] || '0,2').split(',')) { const k = +p[0], go = /m/.test(p), l = +(p.split('/')[1] || (go ? 3 : 1.8)); ask.push([t, () => { u.post = k; }]); if (go) for (let q = 0; q * 1.1 < l - 0.8; q++) ask.push([t + 0.8 + q * (k === 2 ? 2.2 : k ? 1.4 : 1.2), () => { tx++; }]); t += l; } end = t; }
    else { let t = 0.3; for (const c of A.join(':').split(',')) { const [n, l] = c.split('/'), J = AL.libInfo(n), d = +(l || (J ? J.d + 0.3 : 2)); ask.push([t, () => { R.play(mesh, n); u.anim = n; }]); t += d; } end = t; }
    ask.sort((a, b) => a[0] - b[0]); const t0 = O.T.length ? O.T[0] : O.t0 ?? 0.3, t1 = O.T.length ? O.T[1] : end, B = {}, wp = (n) => B[n].getWorldPosition(new THREE.Vector3()); O.t0 = undefined; R.root && 0; mesh.traverse((o) => { if (o.isBone && !B[o.name]) B[o.name] = o; });
    const LM = ['UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot'].flatMap((n) => [n + '_L', n + '_R']).concat('Hips', 'Spine', 'Chest', 'Head'), Q = {}, SP = {}, worst = {}, up = {}; let k = 0, i = 0, lowT = 0, airT = 0, inOb = 0, hand = 0, vy0 = 0, hy = null, kick = [0, 0], off = [0, 0, ''];
    scene.updateMatrixWorld(true); for (let t = 0; t <= t1 + 0.02; t += dt) {
      while (k < ask.length && t >= ask[k][0]) ask[k++][1](); LO.stepLocomotion(mesh, tx * 2, 0, dt, hm); if (kind !== 'franchir' || !u.vlt) { if (tx * 2 - mesh.position.x < 0.03 && u.anim === 'walk') { u.anim = 'idle'; R.play(mesh, 'idle'); } else if ((u.spd || 0) > 0.25 && u.anim === 'idle') { u.anim = 'walk'; R.play(mesh, 'walk'); } } mesh.updateMatrixWorld(true); R.update(dt, mesh); mesh.updateMatrixWorld(true);
      for (const n of LM) if (B[n]) { const q = B[n].getWorldQuaternion(new THREE.Quaternion()); if (Q[n] && t > t0) { const v = SP[n] = q.angleTo(Q[n]) / dt; if (!worst[n] || v > worst[n][0]) worst[n] = [v, t]; } Q[n] = q; }
      const P = Object.fromEntries(LM.map((n) => [n, wp(n)])), lying = P.Chest.y < 0.42 && P.Hips.y < 0.42; if (t > t0) { const v = hy === null ? 0 : (P.Hips.y - hy) / dt; if (hy !== null && Math.abs(v - vy0) > kick[0]) kick = [Math.abs(v - vy0), t]; vy0 = v; hy = P.Hips.y; }
      if (lying && t > t0) { lowT += dt; for (const s of ['_L', '_R']) for (const n of ['Hand', 'LowerArm']) { const y = P[n + s].y; if (!up[n + s] || y > up[n + s][0]) up[n + s] = [y, t]; } if (Math.max(P.Hand_L.y, P.Hand_R.y) > 0.3) airT += dt; }
      if (OB) for (const n of ['Foot_L', 'Foot_R', 'LowerLeg_L', 'LowerLeg_R', 'Hips', 'Hand_L', 'Hand_R', 'LowerArm_L', 'LowerArm_R']) { const p = P[n]; if (Math.abs(p.x) < OB.d / 2 && Math.abs(p.z) < 1.3) { const e = OB.h - p.y; if (e > inOb) { inOb = e; hand = [n, t]; } } }
      const V = u.vlt; if (V && V.ph === 1 && V.P) for (const h of V.P.hands) { const sd = V.mir ? 1 - h[0] : h[0], g = V['h' + sd]; if (!g || !(V['w' + sd] > 0.95)) continue; const p = P[sd ? 'Hand_R' : 'Hand_L'], e = Math.hypot((p.x - V.O.x) * V.ux + (p.z - V.O.z) * V.uz - g[0], p.y - V.y0 - g[1] - 0.075); if (e > off[0]) off = [e, t, sd ? 'D' : 'G']; }
      if (O.trace && B[O.trace] && t > t0) out.push(t.toFixed(3) + ' ' + wp(O.trace).toArray().map((v) => v.toFixed(3)).join(' ') + ' v ' + (u.spd || 0).toFixed(2) + ' tourne ' + (SP[O.trace] || 0).toFixed(1) + (u.vlt ? ` vol ${u.vlt.ph} ${(u.vlt.x || 0).toFixed(3)}` : ''));
      if (!O.seul && i < N && t >= t0 + (i * (t1 - t0)) / (N - 1) - 1e-6) {
        const p = mesh.position, cam = new THREE.PerspectiveCamera(30, CW / (CH - 18), 0.1, 80), y = p.y, cx = p.x, up0 = OB && OB.h > 1.3 ? OB.h * 0.4 : 0, x = i * CW, yy = row * CH, vh = CH - 18; if (O.cam === 'jeu') cam.position.set(cx - 2.6, y + 5.2, p.z + 5.1); else if (O.cam === 'face') cam.position.set(cx + 4.8 + up0, 1.3 + up0, p.z + 0.9); else if (O.cam === 'dos') cam.position.set(cx - 4.6 - up0, 1.9 + up0, p.z + 1.6); else cam.position.set(cx, 1.15 + up0, p.z + 5 + up0); cam.lookAt(cx, (O.cam === 'jeu' ? 0.7 : 0.9) + up0, p.z); sun.position.set(cx + 2, 6, 4); sun.target.position.set(cx, 0, 0);
        scene.updateMatrixWorld(true); rd.setViewport(x, H - yy - vh, CW, vh); rd.setScissor(x, H - yy - vh, CW, vh); rd.render(scene, cam); labels.push([x, yy + vh + 2, (i ? '' : O.scenes[row] + ' ') + t.toFixed(2)]); i++;
      }
    }
    const f1 = (v) => v.toFixed(1), W5 = Object.entries(worst).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5);
    out.push(`${O.scenes[row]} : os les plus vifs ${W5.map(([n, [v, t]]) => `${n} ${f1(v)} rad/s à ${t.toFixed(2)}`).join(', ')} ; à-coup du bassin ${kick[0].toFixed(2)} m/s à ${kick[1].toFixed(2)}${lowT > 0.1 ? ` ; couché ${f1(lowT)} s, main en l'air ${f1(airT)} s, au plus haut ${Object.entries(up).map(([n, [y, t]]) => `${n} ${(y * 100).toFixed(0)} cm (${t.toFixed(2)})`).join(', ')}` : ''}${OB ? ` ; dans l'obstacle ${(inOb * 100).toFixed(0)} cm${inOb ? ` (${hand[0]} à ${hand[1].toFixed(2)})` : ''}, main à ${(off[0] * 100).toFixed(0)} cm de son appui${off[0] ? ` (${off[2]} à ${off[1].toFixed(2)})` : ''}` : ''}`);
    scene.remove(mesh);
  }
  for (const [x, y, t] of labels) { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;left:${x + 3}px;top:${y}px;font:11px sans-serif;color:#e8dcc0;white-space:nowrap`; document.body.appendChild(d); }
  return { out, errs, W, H };
}, O);
console.log(r.out.join('\n')); if (r.errs.length) console.log(r.errs.join('\n'));
if (!O.seul) { await g.page.setViewportSize({ width: r.W, height: r.H }); console.log(await shot(g.page, out)); }
if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].slice(0, 6).join('\n  '));
await g.close(); process.exit(g.errors.length ? 2 : 0);
