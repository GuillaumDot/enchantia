#!/usr/bin/env node
// tools/pw/grip.mjs — Planche des prises en main : humains riggés (chaîne du jeu : gfx_human -> human_anim.upgradeHuman -> anim_flow,
// retouches ANIM_HOOKS) avec l'arme, le bouclier ou l'outil montés par gfx_carry (stepCarryGfx.show) et tenus par gfx_grip.
//   node tools/pw/grip.mjs planche.png                                cases par défaut (épée, lance, bouclier, arc, bêche, pelle…)
//   node tools/pw/grip.mjs planche.png --rank 0 --dpr 2 --side        rang de maîtrise (0 novice … 4 génie), vue de profil (--yaw a : tourné de a rad)
//   node tools/pw/grip.mjs planche.png --cells cells.json             [{ "t": "titre", "w": "spear_iron", "sh": "shield_wood", "clip": "guard_pole", "at": 0.5, "tool": "spade" }, …]
//   cellule : « idle »: n images de repos avant le geste ; « rest »: n images après une garde (retour au port de repos)
//   node tools/pw/grip.mjs planche.png --axes --dist 3 --info        (--info : positions monde des mains et des objets)                                       repères des mains (X rouge, Y vert, Z bleu)
//   node tools/pw/grip.mjs mains.png --hand R                        gros plan de la main (R, L ; case : « hand », « eye » [x, y, z] d'où l'on regarde)
//   node tools/pw/grip.mjs avant.png --root /tmp/mainwt               même planche sur un autre arbre (avant/après)
// « at » : instant du clip (0-1) ; « tool » : outil de travail forcé (sinon celui que gfx_grip tire du clip) ; « look » : champs du look ;
// « carry » : ce qui est porté en plus { "bag": 2, "long": ["pickaxe"], "belt": ["flask"], "roll": 1, "top": "wood" } ; « drawn »: 0 arme rangée ;
// « rank » : rang de la case ; « yaw » : angle de la case ; « id » : même personne d'une planche à l'autre (tenue, cadence du geste) ;
// « min » : nombre d'images au moins (12 ; 1 pour l'instant exact d'un geste court) ; « lit » : torche allumée en main ; « heft » : poids imposé { tau, droop, two } (gfx_grip_heft) ; look { tool: 'lantern' } : lanterne pendue.
import fs from 'fs';
import { launch, serve, shot } from './lib.mjs';

const argv = process.argv.slice(2), has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const RANK = +opt('--rank', 2), DIST = +opt('--dist', 4), YAW = +opt('--yaw', -0.45), DPR = +opt('--dpr', 1), COLS = +opt('--cols', 6), CELLS = opt('--cells'), ROOT = opt('--root'), SIDE = has('--side'), INFO = has('--info'), AXES = has('--axes'), HANDS = opt('--hand'), BACK = has('--back');
const out = argv[0] || 'grip.png';
const DEF = [
  { t: 'épée, garde', w: 'sword_iron', clip: 'guard_blade' }, { t: 'épée + bouclier', w: 'sword_iron', sh: 'shield_iron', clip: 'guard_blade' },
  { t: 'espadon, garde', w: 'greatsword_iron', clip: 'guard_heavy' }, { t: 'lance à deux mains', w: 'spear_iron', clip: 'guard_pole' },
  { t: 'lance + bouclier', w: 'spear_iron', sh: 'kite_iron', clip: 'guard_blade' }, { t: 'hallebarde', w: 'halberd_iron', clip: 'guard_pole' },
  { t: 'hache à deux mains', w: 'greataxe_iron', clip: 'guard_heavy' }, { t: 'arc', w: 'bow_wood', clip: 'fight_idle' },
  { t: 'arbalète', w: 'crossbow_wood', clip: 'fight_idle' }, { t: 'bâton', w: 'staff_wood', clip: 'guard_pole' },
  { t: 'bêche', clip: 'dig', at: 0.3 }, { t: 'pelle', clip: 'muck_out', at: 0.3 },
  { t: 'houe', clip: 'hoe', at: 0.3 }, { t: 'fourche', clip: 'pitch_hay', at: 0.3 }, { t: 'pioche', clip: 'mine', at: 0.3 },
  { t: 'faux', clip: 'harvest', at: 0.3 }, { t: 'marteau', clip: 'build', at: 0.3 }, { t: 'bocle', w: 'sword_iron', sh: 'buckler_iron', clip: 'guard_blade' },
];
const cells = CELLS ? JSON.parse(fs.readFileSync(CELLS, 'utf8')) : DEF;
const cw = +opt('--cw', 240), ch = 320, rows = Math.ceil(cells.length / COLS);
const g = await launch({ w: COLS * cw, h: rows * ch, dpr: DPR, touch: false });
await serve(g.page, ROOT, (p) => (p === '/__grip.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1c1612"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__grip.html');
const r = await g.page.evaluate(async ([cells, RANK, COLS, cw, ch, SIDE, AXES, BACK, DIST, INFO, YAW, HANDS]) => {
  const THREE = await import('./vendor/three.module.min.js'), GH = await import('./src/gfx_human.js'), HA = await import('./src/human_anim.js'), NL = await import('./src/npc_look.js');
  const GC = await import('./src/gfx_carry.js'), CA = await import('./src/carry.js'), CL = await import('./src/carry_links.js'), GG = await import('./src/gfx_grip.js'), AL = await import('./src/anim_lib.js'), HB = await import('./src/hand_bones.js').catch(() => null);
  await import('./src/anim_touch.js'); await import('./src/anim_inert.js'); CL.linkCarry('arms', await import('./src/arms.js'));
  const rows = Math.ceil(cells.length / COLS), W = COLS * cw, Hh = rows * ch, cv = document.getElementById('c');
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, stencil: true }); rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x1c1612); rd.setScissorTest(true);
  rd.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 5); scene.add(sun);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(1.6, 28), new THREE.MeshBasicMaterial({ color: 0x2a221b })); soil.rotation.x = -Math.PI / 2; soil.position.y = -0.005; scene.add(soil); // le sol : on voit si le fer y arrive
  const labels = [], errs = [], info = [];
  for (let k = 0; k < cells.length; k++) {
    const o = cells[k], L = { ...NL.deriveNpcLook({ entityId: o.id ?? 11 + k, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex: 0 }), head: 'none', back: 'none', tool: null, weapon: null, off: null, cloak: 0, ...(o.look || {}) };
    const mesh = GH.buildHumanModel(L), u = mesh.userData; u.look = L; u.entityId = o.id ?? 11 + k; u.lodNear = true; u.age = 3;
    const ok = await HA.upgradeHuman(mesh); if (!ok) { errs.push('pas de modèle : ' + o.t); continue; }
    const A = o.w ? CA.armInfo(o.w) : null, S = o.sh ? CA.shieldInfo(o.sh) : null;
    const c = { kid: 0, wk: A ? o.w : '', w: A ? A.base : '', at: A ? A.at : '', two: A ? A.two : false, sheath: A ? A.sheath : 0, len: A ? A.len : 0, sh: S ? o.sh : '', shAt: S ? S.at : '', lit: o.lit ? 1 : 0, bag: 0, roll: 0, quiv: 0, belt: [], long: [], top: '', kg: 0, ...(o.carry || {}) };
    if (A || S || o.lit || o.carry) await GC.stepCarryGfx.show(mesh, c, o.drawn ?? 1);
    u.gripRank = o.rank ?? RANK; if (o.heft) u.gripHeft = { tau: 0, droop: 0, two: 0, rate: 1, h: 0, ...o.heft }; if (o.tool) u.gripTool = o.tool;
    const R = u.rig, clip = o.clip || 'fight_idle'; for (let f = 0; f < (o.idle || 0); f++) { R.update(1 / 30, mesh); if (GG.stepGrip.one) GG.stepGrip.one(mesh, 1 / 30); } // « idle » : images de repos avant le geste (port de repos installé)
    if (/^(guard_|fight_idle)/.test(clip)) { u.fight = 1; u.guard = clip === 'fight_idle' ? null : clip; } else R.play(mesh, clip);
    const info0 = AL.libInfo(clip), d = info0 ? info0.d : 1, loop = info0 ? info0.loop : 1, dt = 1 / 30; // « at » : part du clip ; un tour d'abord pour les boucles (fondu fini)
    const n = Math.max(o.min ?? 12, Math.round(((loop ? d : 0) + (o.at ?? 0.5) * d) / dt)); for (let f = 0; f < n + (o.rest || 0); f++) { if (f === n) { u.fight = 0; u.guard = null; } R.update(dt, mesh); if (GG.stepGrip.one) GG.stepGrip.one(mesh, dt); } // « rest » : images après la garde, armes baissées
    mesh.rotation.y = SIDE ? Math.PI / 2 : BACK ? Math.PI + 0.4 : o.yaw ?? YAW; mesh.updateMatrixWorld(true);
    if (AXES) for (const nm of ['Socket_HandR', 'Socket_HandL']) { const so = R.lods[R.cur].sock[nm]; if (so) { const ax = new THREE.AxesHelper(0.25); ax.material.depthTest = false; ax.renderOrder = 9; so.add(ax); } }
    const cam = new THREE.PerspectiveCamera(30, cw / (ch - 30), 0.1, 50); cam.position.set(0, 1.25, DIST); cam.lookAt(0, 1.0, 0);
    const Lc = R.lods[R.cur]; if (HB) HB.poseHands(Lc.root, HB.handNow(u, Lc, 0), HB.handNow(u, Lc, 1)); mesh.updateMatrixWorld(true); // doigts fermés sur ce qu'ils tiennent
    if (HANDS) { const h = Lc.sock['Socket_Hand' + (o.hand || HANDS)], at = h.getWorldPosition(new THREE.Vector3()), out = new THREE.Vector3(...(o.eye || [(o.hand || HANDS) === 'R' ? -0.25 : 0.25, 0.1, 0.5])); cam.position.copy(at).add(out); cam.lookAt(at); cam.near = 0.02; cam.updateProjectionMatrix(); } // gros plan d'une main
    const x = (k % COLS) * cw, y = Math.floor(k / COLS) * ch; scene.add(mesh);
    rd.setViewport(x, Hh - y - ch + 30, cw, ch - 30); rd.setScissor(x, Hh - y - ch + 30, cw, ch - 30); rd.render(scene, cam); scene.remove(mesh);
    labels.push({ x, y: y + ch - 26, t: o.t + (u.gripKind ? ' · ' + u.gripKind : '') });
    if (INFO) { const P = (v) => v.toArray().map((a) => +a.toFixed(2)), Rl = R.lods[R.cur], row = { t: o.t };
      for (const nm of ['Socket_HandR', 'Socket_HandL']) { const so = Rl.sock[nm]; if (!so) continue; row[nm.slice(-5)] = P(so.getWorldPosition(new THREE.Vector3())); for (const it of so.children) if (it.isObject3D && !it.isAxesHelper) row[nm.slice(-5) + ':' + (it.name || '?')] = [P(it.getWorldPosition(new THREE.Vector3())), P(it.localToWorld(new THREE.Vector3(0, 0.5, 0))), P(mesh.worldToLocal(it.getWorldPosition(new THREE.Vector3()))), P(mesh.worldToLocal(it.localToWorld(new THREE.Vector3(0, 1, 0))).sub(mesh.worldToLocal(it.getWorldPosition(new THREE.Vector3()))).normalize())]; }
      if (u.reachS) row.reach = [+u.reachS.R.w.toFixed(2), +u.reachS.L.w.toFixed(2)]; row.kind = u.gripKind || ''; if (u.gripS && u.gripS.up) row.up = +u.gripS.up.toFixed(2); if (u.reachS) row.x = +Math.min(99, u.reachS.R.x).toFixed(2);
      row.arm = ['Chest', 'UpperArm_R', 'LowerArm_R', 'Hand_R'].map((nm) => { const bo = Rl.root.getObjectByName(nm); return bo ? P(mesh.worldToLocal(bo.getWorldPosition(new THREE.Vector3()))) : null; }); // buste, épaule, coude, poignet (repère du corps)
      const Hb = Rl.root.getObjectByName('Hips'); if (Hb) row.hips = P(mesh.worldToLocal(Hb.getWorldPosition(new THREE.Vector3()))); // os des hanches et boîtes des objets portés (repère du corps)
      if (u.carryS) row.carry = u.carryS.objs.map((it) => { const bx = new THREE.Box3().setFromObject(it); return [it.parent ? it.parent.name : '?', P(mesh.worldToLocal(bx.min.clone())), P(mesh.worldToLocal(bx.max.clone()))]; });
      info.push(row); }
  }
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:${cw}px;text-align:center;font:12px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  return { W, Hh, n: labels.length, errs, info };
}, [cells, RANK, COLS, cw, ch, SIDE, AXES, BACK, DIST, INFO, YAW, HANDS]);
await g.page.setViewportSize({ width: r.W, height: r.Hh });
console.log(await shot(g.page, out), r.n, 'cases', r.errs.length ? r.errs : '', r.info.length ? JSON.stringify(r.info) : '', g.errors.length ? g.errors : '');
await g.close();
