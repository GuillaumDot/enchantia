#!/usr/bin/env node
// tools/pw/visage.mjs — Planche des visages : chaque expression de face_mood.FACE sur l'homme, la femme et l'enfant, de près, dans la
// vraie chaîne de rendu (human_rig, gfx_cloth, gfx_face, étalonnage du jeu). Pour régler un trait, juger si une émotion se lit, comparer.
//   node tools/pw/visage.mjs planche.png                         toutes les expressions, homme / femme / enfant
//   node tools/pw/visage.mjs planche.png --only 'joy|anger|fear' --who m,f --dpr 2
//   node tools/pw/visage.mjs loin.png --dist 4 --cell 90         de loin (lisible à quelques mètres ?) ; --dist : recul de la caméra (m)
//   --ids 3,57,200 : plusieurs habitants (graine d'apparence) au lieu d'un
//   --front : de face (sinon trois quarts) · --turn 2.6 (rad : de dos) · --hs long (coiffure) · --beard full · --old (un vieux) · --skin 0xc68a5a · --hair 0x3a2a1a · --blink 1 (paupières closes) · --say 0.6 (bouche qui parle)
//   --gaze -1..1 (regard de côté) · --root <arbre> (avant/après) · --cols 8
//   node tools/pw/visage.mjs jeu.png --game [--at 40,52 --seed 7 --dpr 2]   en VRAIE partie : huit habitants reçoivent chacun un état réel (moral
//     au plus bas, blessé, ivre, transi, épuisé, aime ou déteste le héros), le héros se pose à deux cases ; gros plan de chaque visage, l'expression
//     lue (face_mood.faceOf) et les nombres envoyés au shader. Code 2 si l'état ne se lit pas sur le visage, ou si le visage n'a pas bougé.
import fs from 'fs';
import { launch, serve, shot, openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ONLY = opt('--only', ''), WHO = opt('--who', 'm,f,c').split(','), DPR = +opt('--dpr', 1), DIST = +opt('--dist', 0.62), CELL = +opt('--cell', 150), COLS = +opt('--cols', 9), TURN = opt('--turn'), FRONT = TURN !== undefined ? +TURN : has('--front') ? 0 : -0.42, OLD = has('--old'), IDS = opt('--ids', ''), HS = opt('--hs'), BEARD = opt('--beard'), ROOT = opt('--root');
const SKIN = opt('--skin'), HAIR = opt('--hair'), BLINK = +opt('--blink', 0), SAY = +opt('--say', 0), GAZE = +opt('--gaze', 0), out = argv[0] || 'visages.png';
if (has('--game')) {
  const AT = opt('--at', '40,52').split(',').map(Number), CASES = [['tel quel', null, ''], ['moral au plus bas', { moral: 15 }, 'sad'], ['blessé', { hpK: 0.2 }, 'ache'], ['ivre', { intox: 220 }, 'drunk'], ['aime le héros', { op: 95 }, 'joy'], ['déteste le héros', { op: -90 }, 'disgust'], ['transi', { cold: 230 }, 'cold'], ['épuisé', { fatigue: 240 }, 'tired']];
  const G = await openGame({ w: 640, h: 480, dpr: DPR, root: ROOT, seed: +opt('--seed', 7), wait: 240000 }), P = G.page; let bad = 0;
  await tp(P, ...AT); await hour(P, 11, 900); await sleep(8000); await openEyes(P);
  const who = await P.evaluate(async (n) => { // les n adultes dehors les plus proches du héros
    const S = await import('./src/state.js'), s = window.__app.state, A = {}, me = S.getNpc(s, s.playerIdx, {});
    const all = Array.from({ length: s.npcCount }, (_, i) => i).filter((i) => { const q = S.getNpc(s, i, A); return i !== s.playerIdx && q.hp > 0 && !(q.bitFlags & 6402) && (q.ageLife & 7) >= 3 && q.faction === 1 && !(s.rt && s.rt[i] && s.rt[i].in); });
    return all.map((i) => [i, S.getNpc(s, i, A) && Math.hypot(A.gridX - me.gridX, A.gridY - me.gridY)]).sort((p, q) => p[1] - q[1]).slice(0, n).map((e) => e[0]);
  }, CASES.length), rows = [], t0 = Date.now();
  for (let k = 0; k < who.length; k++) {
    rows.push(await P.evaluate(async ([i, C]) => {
      const [S, FM, FX, T] = await Promise.all(['./src/state.js', './src/face_mood.js', './src/face_fx.js', './vendor/three.module.min.js'].map((m) => import(m))), a = window.__app, s = a.state, x = a.ctx, nap = (ms) => new Promise((r) => setTimeout(r, ms));
      const o = C[1], c = S.getNpc(s, i, {});
      if (o) { if (o.hpK) S.setNpc(s, i, { hp: Math.max(1, Math.round(c.maxHp * o.hpK)) }); else if (o.op !== undefined) s.ext[i] = { ...(s.ext[i] || {}), op: o.op }; else S.setNpc(s, i, o); }
      for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [1, 2]]) if (!s.blocked(c.gridX + dx, c.gridY + dy)) { S.setNpc(s, s.playerIdx, { gridX: c.gridX + dx, gridY: c.gridY + dy }); break; }
      x.needsResync = true; let m = null, u = {}, f0 = -1; // sous swiftshader le jeu fait 3 images par seconde : on attend 1,5 s du temps du visage, pas de l'horloge
      for (let w = 0; w < 72 * C[3]; w++) { await nap(250); m = x.entityMeshes.get(i + 1); u = m ? m.userData : {}; const F = m && m.visible && FX.fxOf(u) && u.fcx && !u.fcx.rest ? u.fcx : null; if (!F) continue; if (f0 < 0) f0 = F.t; else if (F.t - f0 > 1.5) break; }
      const v = FX.fxOf(u), hd = v && u.rig.lods[0].root.getObjectByName('Head'); if (!hd || !m.visible) return { name: C[0], want: C[2], k: 'pas de visage à l\'écran' };
      const p = new T.Vector3(), f = new T.Vector3(0, 0, 1), q = new T.Quaternion(); hd.updateWorldMatrix(true, false); hd.getWorldPosition(p); hd.getWorldQuaternion(q); f.applyQuaternion(q); f.y = 0; f.normalize(); p.y += 0.085;
      const cam = new T.PerspectiveCamera(22, 1, 0.05, 200), cv = x.renderer.domElement, side = new T.Vector3(f.z, 0, -f.x); cam.aspect = cv.width / cv.height; cam.updateProjectionMatrix(); cam.position.copy(p).addScaledVector(f, 0.85).addScaledVector(side, 0.22); cam.lookAt(p);
      const dust = []; x.scene.traverse((ob) => { const un = ob.material && ob.material.uniforms; if (un && un.uDens && un.uSwirl && ob.visible) { ob.visible = false; dust.push(ob); } });
      x.renderer.setRenderTarget(null); x.renderer.clear(); x.renderer.render(x.scene, cam); for (const ob of dust) ob.visible = true; const img = cv.toDataURL('image/png');
      const hp = S.getNpc(s, s.playerIdx, {}), n = S.getNpc(s, i, {}), d2 = ((hp.gridX - n.gridX) * 2) ** 2 + ((hp.gridY - n.gridY) * 2) ** 2, eye = u.tkT > 0 || (!!u.gaze && d2 < 20.25), F = FM.faceOf(s, i, { anim: u.anim, mood: u.mood, toHero: eye });
      return { name: C[0], want: C[2], k: F.length ? F[0].k : 'calm', also: F[1] ? F[1].k : '', v: Array.from(v).slice(0, 6).map((z) => +z.toFixed(2)), img, fr: x.frame | 0, away: o && o.op !== undefined && !eye };
    }, [who[k], [...CASES[k], DPR > 1 ? 3 : 1]]));
    console.error(`  ${CASES[k][0]} : ${((Date.now() - t0) / 1000).toFixed(0)} s, image ${rows[k].fr}`);
  }
  for (const r of rows) { const still = r.v && Math.hypot(r.v[0], r.v[1], r.v[3], r.v[5]) < 0.05, hit = r.k === r.want || r.also === r.want, ko = !r.v || (r.want && !r.away && (!hit || still)); if (r.away) r.name += ' (occupé ailleurs : il ne regarde pas le héros)'; if (ko) bad++; console.log(`${ko ? '✗' : '✓'} ${r.name.padEnd(18)} lu : ${r.k}${r.also ? ' + ' + r.also : ''}${r.want && !hit && !r.away ? ' (attendu : ' + r.want + ')' : ''}  shader [sourcils, pente, yeux, sourire, mâchoire, teint] ${r.v ? r.v.join(' ') : ''}${still && r.want ? '  visage resté au repos' : ''}`); }
  const pg = await P.context().newPage(), seen = rows.filter((r) => r.img); await pg.setViewportSize({ width: 4 * 322, height: Math.ceil(seen.length / 4) * 262 });
  await pg.setContent('<body style="margin:0;background:#1c1612;display:flex;flex-wrap:wrap">' + seen.map((r) => `<div style="width:320px;margin:1px;position:relative"><img src="${r.img}" style="width:320px;height:240px;display:block"><div style="font:13px sans-serif;color:#e8dcc0;text-align:center;height:20px">${r.name} → ${r.k}</div></div>`).join('') + '</body>');
  await pg.screenshot({ path: out }); console.log(out, G.errors.length ? G.errors.slice(0, 5) : ''); await G.close(); process.exit(bad || G.errors.length ? 2 : 0);
}
const g = await launch({ w: COLS * CELL, h: 400, dpr: DPR, touch: false });
await serve(g.page, ROOT, (p) => (p === '/__face.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#2a2622"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__face.html');
const r = await g.page.evaluate(async ([ONLY, WHO, COLS, CELL, DIST, FRONT, SKIN, HAIR, BLINK, SAY, GAZE, HS, BEARD, IDS, OLD]) => {
  const THREE = await import('./vendor/three.module.min.js'), H = await import('./src/human_rig.js'), NL = await import('./src/npc_look.js');
  const FM = await import('./src/face_mood.js').catch(() => null), GF = await import('./src/gfx_face.js').catch(() => null), FB = await import('./src/face_bones.js').catch(() => null); // arbre d'avant : visage peint, sans expression
  const keys = FM ? Object.keys(FM.FACE).filter((k) => !ONLY || new RegExp('^(' + ONLY + ')$').test(k)) : ['calm'], cells = [];
  for (const w of WHO) for (const k of keys) { const n = IDS ? IDS.split(',').map(Number) : [0]; for (const id of n) cells.push({ w: n.length > 1 || id ? w + '#' + id : w, k }); } // --ids 3,57,200 : autant d'habitants (graine d'apparence, face_id.js)
  const ch = CELL + 16, rows = Math.ceil(cells.length / COLS), W = COLS * CELL, Hh = rows * ch, cv = document.getElementById('c');
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x2a2622); rd.setScissorTest(true);
  rd.outputColorSpace = THREE.SRGBColorSpace; (await import('/src/gfx_grade.js')).installGrade(rd); rd.toneMappingExposure = 0.9;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 5); scene.add(sun);
  const base = (sex) => NL.deriveNpcLook({ entityId: 11 + sex, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex });
  await H.buildRiggedHuman(base(0), 0); await H.buildRiggedHuman({ ...base(1), sex: 1 }, 0); for (const w of WHO) if (w[0] === 'c') await H.buildRiggedHuman({ ...base(0), age: 1, sex: w === 'cf' ? 1 : 0 }, 0); const tx = await import('./src/gfx_cloth_tex.js'); tx.hmUniforms(); for (let n = 0; n < 60 && !(n > 11 && tx.hmUniforms().uHmOn.value); n++) await new Promise((ok) => setTimeout(ok, 250)); // visages peints et atlas (grain de peau, mèches) chargés avant la planche, comme en jeu
  const labels = [], errs = [], bodies = {};
  for (let q = 0; q < cells.length; q++) {
    const { w, k } = cells[q], [wk, wi] = w.split('#'), sex = wk === 'f' ? 1 : 0, kid = wk === 'c' || wk === 'cf';
    if (!bodies[w]) {
      const L = { ...base(sex), head: 'none', over: 'none', back: 'none', tool: null, cloak: 0, armor: 0, gloves: 0, beard: 'none', sex, hair: { style: sex ? 'long' : 'short', color: HAIR ? +HAIR : sex ? 0x6a3a1c : 0x3a2a1a }, skin: SKIN ? +SKIN : sex ? 0xd9a17c : 0xc68a5a };
      if (wi !== undefined) { const r = (k, n) => NL.deriveNpcLook({ entityId: +wi * 7 + k, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex }); const P = r(1); L.seed = +wi; L.skin = P.skin; L.hair = { ...P.hair }; L.beard = sex || 'c' === wk[0] ? 'none' : P.beard; }
      if (kid) { L.age = 1; L.sex = wk === 'cf' ? 1 : 0; if (L.sex) L.hair = { style: 'long', color: HAIR ? +HAIR : 0x6a3a1c }; }
      if (OLD) L.old = 1; if (HS) L.hair.style = HS; if (BEARD && wk === 'm') L.beard = BEARD;
      const root = await H.buildRiggedHuman(L, 0); if (!root) { errs.push('pas de modèle : ' + w); continue; }
      const clips = root.userData.clips || [], c = clips.find((x) => x.name === 'idle'), mixer = new THREE.AnimationMixer(root); if (c) { mixer.clipAction(c).play(); mixer.setTime(0); }
      root.rotation.y = FRONT; root.updateMatrixWorld(true);
      const hd = root.getObjectByName('Head'), p = new THREE.Vector3(); if (hd) hd.getWorldPosition(p); bodies[w] = { root, y: p.y + (wk === 'cf' ? 0.115 : kid ? 0.075 : 0.085) };
    }
    const B = bodies[w], fx = B.root.userData.mats[0].userData.fx;
    if (fx && GF && FM) { const e = FM.FACE[k].slice(); e[2] *= 1 - BLINK; e[4] = Math.max(e[4], SAY); GF.setFx(fx.value, e, GAZE, 0); if (FB) FB.poseFace(B.root, e, GAZE, 0); }
    const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 50); cam.position.set(0, B.y + 0.02 * DIST, DIST); cam.lookAt(0, B.y, 0);
    const x = (q % COLS) * CELL, y = Math.floor(q / COLS) * ch; scene.add(B.root); scene.updateMatrixWorld(true);
    rd.setViewport(x, Hh - y - CELL, CELL, CELL); rd.setScissor(x, Hh - y - CELL, CELL, CELL); rd.render(scene, cam); scene.remove(B.root);
    labels.push({ x, y: y + CELL, t: k + ' · ' + w });
  }
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:${CELL}px;text-align:center;font:11px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  return { W, Hh, n: labels.length, errs };
}, [ONLY, WHO, COLS, CELL, DIST, FRONT, SKIN, HAIR, BLINK, SAY, GAZE, HS, BEARD, IDS, OLD]);
await g.page.setViewportSize({ width: r.W, height: r.Hh });
console.log(await shot(g.page, out), r.n, 'visages', r.errs.length ? r.errs : '', g.errors.length ? g.errors : '');
await g.close();
process.exit(r.errs.length || g.errors.length ? 1 : 0);
