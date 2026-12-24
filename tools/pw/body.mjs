#!/usr/bin/env node
// tools/pw/body.mjs — Banc d'essai du corps physique (phys_rig.js) : un humain riggé du jeu (human_anim.upgradeHuman, tous ses
// crochets) marche sur un sol fait exprès (pente, rocher, rondin : loco.stepLocomotion, bumps.js), s'arrête, pivote, ramasse, donne,
// frappe à une porte. Pellicule d'images à intervalles réguliers, deux rangées : clips seuls (avant) puis corps physique (après).
//   node tools/pw/body.mjs out.png --scene pente            marche en montée, pied sur un rocher, rondin enjambé (plat : sur le plat)
//   node tools/pw/body.mjs out.png --scene arret|pivot|ramasser|donner|frapper|caresser [--dpr 2] [--cols 8] [--only after|before]
//   --film 'thrust,kindle,get_up_hurt' [--tool knife] : n'importe quel geste, du début à la fin, une rangée par geste (corps physique en marche)
//   --root /tmp/base : le code d'un autre arbre (worktree de main) ; --mesure : temps des crochets par image (ms), sans image ;
//   --sol [--poses 'sit_ground,kneel'] : chaque posture (assis, à genoux, couché, mort, gestes au sol) sur le plat, face à la pente, dos à
//   la pente, en travers, et sur le rocher ; enfoncement le plus profond du corps dans le sol (sommets du modèle déformé), en cm, et l'os
//   le plus proche ; pied le plus en l'air ; --clips : corps physique coupé.
//   --trace : toutes les 0,1 s, vitesse, cycle, phase, pieds (devant la hanche, en vol) et hauteur du bassin du corps physique.
import { launch, serve, shot } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const FILM = opt('--film', ''), TOOL = opt('--tool', ''), SCENE = opt('--scene', 'pente'), DPR = +opt('--dpr', 1); let COLS = +opt('--cols', 8); const ONLY = opt('--only', ''), ROOT = opt('--root'), MES = has('--mesure'), TR = has('--trace'), SOL = has('--sol'), POSES = opt('--poses', 'idle,crouch,sit_ground,sit_rest,sit_eat,kneel,pray,pain_kneel,harvest,dig,wash,gut_fish,sleep_curled,lie_hurt,prone,death_fall_1,death_fall_2,die_kneel'), out = argv[0] || 'body.png';
// Scènes : vmax (m/s), étapes [t, ordre] ; ordres : to [x, z] (marcher jusque-là), face [x, z], play [clip, x, y, z] ; images de t0 à t1 tous les dt.
const S = {
  pente: { vmax: 1.4, cam: 'side', tr: 2, steps: [[0.3, 'to', 9, 0]], t0: 1.2, t1: 6.2, n: 16 },
  plat: { vmax: 1.4, cam: 'side', tr: 2, x0: -12, steps: [[0.3, 'to', -1, 0]], t0: 2.2, t1: 3.3, n: 8 },
  arret: { vmax: 3.8, cam: 'side', steps: [[0.3, 'to', 5, 0]], t0: 1.4, t1: 4.4, n: 16 },
  pivot: { vmax: 1.4, cam: 'front', steps: [[0.5, 'face', -3, -3]], t0: 0.5, t1: 2.9, n: 8 },
  ramasser: { vmax: 1.4, cam: 'side3', steps: [[0.5, 'play', 'pickup', 0.55, 0.06, 0.12]], t0: 0.5, t1: 1.9, n: 8 },
  donner: { vmax: 1.4, cam: 'side3', steps: [[0.5, 'play', 'give', 0.6, 1.15, 0.05]], t0: 0.5, t1: 1.9, n: 8 },
  frapper: { vmax: 1.4, cam: 'side3', steps: [[0.5, 'play', 'knock', 0.5, 1.5, 0]], t0: 0.5, t1: 1.8, n: 8 },
  caresser: { vmax: 1.4, cam: 'side3', steps: [[0.5, 'play', 'pet', 0.6, 0.75, 0.05]], t0: 0.5, t1: 2.9, n: 8 }
}[SCENE];
if (FILM) Object.assign(S, { film: FILM.split(','), tool: TOOL, cam: 'film', vmax: 1.4, x0: -6, steps: [], n: COLS, t0: 0.5, t1: 2 });
if (SOL) { const P = POSES.split(','); Object.assign(S, { sol: P, n: P.length * 5, clips: has('--clips') }); COLS = 5; }
if (!S) { console.log('scène inconnue : ' + SCENE); process.exit(1); }
const passes = FILM ? S.film.map(() => true) : SOL || ONLY === 'after' ? [true] : ONLY === 'before' ? [false] : [false, true], CW = SOL ? 210 : FILM ? 170 : 150, CH = SOL ? 200 : 250, rows = passes.length * Math.ceil(S.n / COLS);
const g = await launch({ w: COLS * CW, h: rows * CH, dpr: DPR, touch: false });
await serve(g.page, ROOT, (p) => (p === '/__body.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1c1612"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__body.html');
const r = await g.page.evaluate(async ([S, passes, COLS, CW, CH, MES, TR, SOL]) => {
  const THREE = await import('./vendor/three.module.min.js'), HA = await import('./src/human_anim.js'), NL = await import('./src/npc_look.js'), LO = await import('./src/loco.js'), BU = await import('./src/bumps.js');
  await import('./src/anim_inert.js'); const AT = await import('./src/anim_touch.js'), AB = await import('./src/anim_blend.js'); await import('./src/foot_plant.js');
  const PB = await import('./src/phys_body.js').catch(() => null); await import('./src/phys_rig.js').catch(() => null); await import('./src/ground_guard.js').catch(() => null);
  const hm = new Float32Array(4096); hm.bumps = BU.bumpReg();
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) { const cx = x > 31 ? x - 64 : x; hm[(z << 6) | x] = cx < 1 ? 0 : cx < 4 ? (cx - 1) * 0.42 : 1.26; } // montée de 21 % entre x = 2 et 8 m
  BU.bumpAdd(hm.bumps, 'g', 0.6, 0.12, 0, 0.32, 0.3, 0.22, 'dome'); BU.bumpAdd(hm.bumps, 'g', 9.2, 0, Math.PI / 2, 0.9, 0.16, 0.3, 'log');
  const W = COLS * CW, rowsP = Math.ceil(S.n / COLS), Hh = passes.length * rowsP * CH, cv = document.getElementById('c');
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(S.film ? 0x8fa3b0 : 0x1c1612); if (S.film) rd.toneMappingExposure = 1.3; rd.setScissorTest(true); rd.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.0)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(3, 6, 5); scene.add(sun);
  const gg = new THREE.PlaneGeometry(30, 12, 150, 60); gg.rotateX(-Math.PI / 2); const pa = gg.attributes.position;
  for (let i = 0; i < pa.count; i++) pa.setY(i, LO.groundSmooth(hm, pa.getX(i) + 6, pa.getZ(i)) + BU.bumpTop(hm.bumps, pa.getX(i) + 6, pa.getZ(i)));
  gg.computeVertexNormals(); const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: 0x5f6b3c, roughness: 1, flatShading: true })); gm.position.x = 6; scene.add(gm);
  const grid = new THREE.GridHelper(30, 60, 0x2a2a20, 0x3a3a2a); grid.position.set(6, 0.003, 0); scene.add(grid);
  const labels = [], errs = [], ms = [], dbg = [];
  if (SOL && S.clips && PB) PB.PHYS.on = false; // --sol --clips : corps du jeu avec les clips seuls
  if (SOL) { // chaque posture sur le plat, en pente (trois sens) et sur le rocher : le sommet du corps le plus enfoncé
    const v = new THREE.Vector3(), gr = (x, z) => LO.groundSmooth(hm, x, z) + BU.bumpTop(hm.bumps, x, z), res = [];
    const bw = new THREE.Vector3(), near = (m, p) => { let bn = '', bd = 9; m.traverse((o) => { if (!o.isBone) return; const d = o.getWorldPosition(bw).distanceTo(p); if (d < bd) { bd = d; bn = o.name; } }); return bn + '+' + Math.round(bd * 100); };
    const sink = (m) => { let w = -1, at = '', pw = new THREE.Vector3(); const leg = {}; m.updateMatrixWorld(true); m.traverseVisible((c) => { const pos = c.isMesh && c.geometry.attributes.position; if (!pos) return; const st = Math.max(1, (pos.count / 900) | 0), lg = /Leg[LR]$/.test(c.name) ? c.name : null; for (let i = 0; i < pos.count; i += st) { if (c.isSkinnedMesh) c.getVertexPosition(i, v); else v.fromBufferAttribute(pos, i); v.applyMatrix4(c.matrixWorld); const d = gr(v.x, v.z) - v.y; if (d > w) { w = d; at = c.name || c.parent.name; pw.copy(v); } if (lg && !(leg[lg] <= -d)) leg[lg] = -d; } });
      return [w, at + '@' + near(m, pw), Math.max(0, ...Object.values(leg))]; }; // le plus enfoncé (où, os le plus proche) ; le pied le plus en l'air
    const SP = [['plat', -6, 0, Math.PI / 2], ['montée', 5, 0, Math.PI / 2], ['descente', 5, 0, -Math.PI / 2], ['travers', 5, 0, 0], ['rocher', 0.45, 0.12, Math.PI / 2]];
    let k = 0;
    for (const pose of S.sol) for (const [nm, x, z, yaw] of SP) {
      const look = NL.deriveNpcLook({ entityId: 11, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex: 0 }); look.back = 'none'; look.tool = null; look.cloak = 0;
      const mesh = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; mesh.add(body); mesh.userData = { look, entityId: 11, age: 3, lodNear: true, anim: 'idle', parts: [], vmax: 1.4 };
      mesh.position.set(x, 0, z); mesh.rotation.y = yaw; scene.add(mesh); if (!(await HA.upgradeHuman(mesh))) { errs.push('pas de modèle'); break; }
      const u = mesh.userData, dt = 1 / 30; LO.stepLocomotion(mesh, x, z, dt, hm); LO.faceToward(mesh, x + Math.sin(yaw), z + Math.cos(yaw));
      for (let t = 0; t < 3.2; t += dt) { if (t > 0.3 && u.anim !== pose) { u.rig.play(mesh, pose); u.anim = pose; } LO.stepLocomotion(mesh, x, z, dt, hm); mesh.updateMatrixWorld(true); u.rig.update(dt, mesh); }
      const [w, at, fl] = sink(mesh), p = mesh.position; res.push([pose, nm, Math.round(w * 100), at, fl > 0.02 ? 'pied en l\'air ' + Math.round(fl * 100) + ' cm' : '']);
      const row = Math.floor(k / COLS), cx = (k % COLS) * CW, cy = row * CH, cam = new THREE.PerspectiveCamera(30, CW / (CH - 22), 0.1, 60);
      cam.position.set(p.x, p.y + 1.1, p.z + 3.8); cam.lookAt(p.x, p.y + 0.45, p.z); scene.updateMatrixWorld(true);
      rd.setViewport(cx, Hh - cy - CH + 22, CW, CH - 22); rd.setScissor(cx, Hh - cy - CH + 22, CW, CH - 22); rd.render(scene, cam);
      labels.push({ x: cx, y: cy + CH - 20, t: pose + ' · ' + nm + ' : ' + (w > 0.015 ? Math.round(w * 100) + ' cm' : 'ok') }); k++; scene.remove(mesh);
    }
    dbg.push(...res.map((r) => r.join(' ')), 'enfoncés de plus de 2 cm : ' + res.filter((r) => r[2] > 2).length + '/' + res.length + ', pire ' + Math.max(...res.map((r) => r[2])) + ' cm ; pied en l\'air : ' + res.filter((r) => r[4]).length);
    passes.length = 0;
  }
  for (let pi = 0; pi < passes.length; pi++) { // (vide après --sol)
    if (PB) PB.PHYS.on = passes[pi];
    const look = NL.deriveNpcLook({ entityId: 11, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex: 0 });
    look.back = 'none'; look.tool = S.tool || null; look.cloak = 0; if (S.film) { const I = (await import('./src/anim_lib.js')).libInfo(S.film[pi]); S.steps = [[0.5, 'clip', S.film[pi]]]; S.t1 = 0.5 + (I ? I.d : 1.2) * (I && I.loop ? 1.5 : 1); }
    const mesh = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; mesh.add(body); mesh.userData = { look, entityId: 11, age: 3, lodNear: true, anim: 'idle', parts: [], vmax: S.vmax };
    mesh.position.set(S.x0 || -2, 0, 0); mesh.rotation.y = Math.PI / 2; scene.add(mesh);
    if (!(await HA.upgradeHuman(mesh))) { errs.push('pas de modèle'); break; }
    const u = mesh.userData, R = u.rig; let tx = mesh.position.x, tz = mesh.position.z, gx = tx, gz = tz, k = 0, shot = 0; const dt = 1 / 60, T = S.t1 + 0.05;
    for (let t = 0; t <= T; t += dt) {
      while (k < S.steps.length && t >= S.steps[k][0]) {
        const st = S.steps[k++];
        if (st[1] === 'to') { gx = st[2]; gz = st[3]; } else if (st[1] === 'face') LO.faceToward(mesh, st[2], st[3]); else if (st[1] === 'clip') { if (st[2].startsWith('attack_')) mesh.userData.strike = st[2]; R.play(mesh, st[2]); } // sans strike, le corps choisit lui-même son coup d'après l'arme
        else if (st[1] === 'play') { const x = mesh.position.x + st[3], y = st[4], z = mesh.position.z + st[5]; R.play(mesh, st[2]); AT.reachFor(mesh, x, LO.groundSmooth(hm, x, z) + y, z, { in: 0.6, hold: 0.15, out: 0.4 }); }
      }
      { const dx = gx - tx, dz = gz - tz, d = Math.hypot(dx, dz); if (d > 1e-3 && Math.hypot(tx - mesh.position.x, tz - mesh.position.z) < 1.1) { const s = Math.min(1, 2 / d); tx += dx * s; tz += dz * s; } } // une case de 2 m à la fois, comme la simulation
      LO.stepLocomotion(mesh, tx, tz, dt, hm); mesh.updateMatrixWorld(true);
      const c0 = performance.now(); R.update(dt, mesh); if (t > 0.5) ms.push(performance.now() - c0);
      if (TR && passes[pi] && R.phys && R.phys.G.on && Math.round(t * 60) % (S.tr || 6) === 0) { const ph = R.phys, f = ph.G.f, fx = Math.sin(mesh.rotation.y), fz = Math.cos(mesh.rotation.y), p = mesh.position, fw = (q) => ((q.x - p.x) * fx + (q.z - p.z) * fz).toFixed(2) + (q.sw ? '^' + q.s.toFixed(1) : ' '); dbg.push([t.toFixed(2), 'v', Math.hypot(ph.vx, ph.vz).toFixed(2), 'cyc', ph.cyc.toFixed(2), 'ph', R.flow.lc.ph.toFixed(2), 'm', R.flow.lc.m.toFixed(2), 'L', fw(f[0]), 'R', fw(f[1]), 'hip', (ph.py - LO.groundSmooth(hm, p.x, p.z)).toFixed(3), 'hy', (ph.hy - LO.groundSmooth(hm, p.x, p.z)).toFixed(3), 'pit', f[0].pit.toFixed(2), f[1].pit.toFixed(2), 'rx', mesh.rotation.x.toFixed(2)].join(' ')); }
      const at = S.t0 + (shot * (S.t1 - S.t0)) / Math.max(1, S.n - 1);
      if (!MES && shot < S.n && t >= at - 1e-6) {
        const row = pi * rowsP + Math.floor(shot / COLS), x = (shot % COLS) * CW, y = row * CH, p = mesh.position;
        const cam = new THREE.PerspectiveCamera(30, CW / (CH - 22), 0.1, 60);
        if (S.cam === 'film') cam.position.set(p.x + 1.3, p.y + 1.3, p.z + 4.7); else if (S.cam === 'front') { cam.position.set(p.x + 3.6, p.y + 1.25, p.z + 1.4); } else if (S.cam === 'side3') { cam.position.set(p.x + 0.55, p.y + 1.0, p.z + 3.4); } else cam.position.set(p.x, p.y + 1.0, p.z + 4.4);
        cam.lookAt(p.x + (S.cam === 'side3' ? 0.25 : 0), p.y + (S.cam === 'side3' ? 0.75 : 0.9), p.z); scene.updateMatrixWorld(true);
        rd.setViewport(x, Hh - y - CH + 22, CW, CH - 22); rd.setScissor(x, Hh - y - CH + 22, CW, CH - 22); rd.render(scene, cam);
        labels.push({ x, y: y + CH - 20, t: S.film ? S.film[pi] + ' ' + (at - S.t0).toFixed(2) + ' s' : (passes[pi] ? 'physique ' : 'clips ') + at.toFixed(2) + ' s' }); shot++;
      }
    }
    dbg.push(JSON.stringify({ w: R.phys && R.phys.w, ok: R.phys && R.phys.ok, x: +mesh.position.x.toFixed(2), fu: R.fu, lo: R.lo }));
    scene.remove(mesh);
  }
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:${CW}px;text-align:center;font:11px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  ms.sort((a, b) => a - b);
  return { dbg, W, Hh, errs, ms: ms.length ? [ms[ms.length >> 1], ms[Math.floor(ms.length * 0.95)]].map((v) => +v.toFixed(3)) : null, n: labels.length };
}, [S, passes, COLS, CW, CH, MES, TR, SOL]);
console.log(r.dbg.join('\n'));
if (MES) console.log('crochets + mixer par image (médiane, 95 %) :', r.ms, 'ms');
else { await g.page.setViewportSize({ width: r.W, height: r.Hh }); console.log(await shot(g.page, out), r.n, 'images', r.errs.length ? r.errs : ''); }
if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
await g.close();
