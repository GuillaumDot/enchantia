#!/usr/bin/env node
// tools/pw/rig.mjs — Planche des humains riggés (human_rig.buildRiggedHuman) : corps .glb + pièces hm_*, posés par un clip, pour
// voir les conflits (peau qui perce, pièces qui se croisent, cheveux sous le casque) et l'effet des réglages de tenue.
//   node tools/pw/rig.mjs planche.png                                  combinaisons par défaut (corps maigre à gros, couches)
//   node tools/pw/rig.mjs planche.png --clip walk --t 0.4 --dpr 2 --back   (--back : vue de dos ; --side : de profil ; --bust : tête et épaules)
//   node tools/pw/rig.mjs avant.png --root /tmp/base               même planche sur un autre arbre (worktree de main : avant/après)
//   node tools/pw/rig.mjs planche.png --hide '^Mesh_'              cache des meshes (regex sur le nom) : pièces seules, corps seul
//   --nocaps : sans les capsules de l'étoffe (gfx_caps.js), pour l'avant/après
//   node tools/pw/rig.mjs planche.png --looks looks.json                [{ "t": "titre", "fat": 220, "armor": 2, "over": "robe", … }, …]
// Chaque entrée surcharge un look de base (npc_look.deriveNpcLook d'un paysan), puis passe par wear.wearLook si --wear (règles de couches).
//   { "age": 0 } : le nourrisson couché, vu de près ; { "age": 1 } : l'enfant
//   node tools/pw/rig.mjs gens.png --world 'guard@rochefer,trade:miller,unit,rank,rich,poor' [--seed 7 --days 2] [--root /tmp/mainwt]
// --world : tenues de vrais habitants d'un monde simulé sous Node avec le code de --root (tools/lib/world_looks.mjs) : avant/après.
import fs from 'fs';
import { launch, serve, shot } from './lib.mjs';
import { worldLooks } from '../lib/world_looks.mjs';

const argv = process.argv.slice(2), has = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const NOCAPS = has('--nocaps'), CLIP = opt('--clip', 'walk'), T = +opt('--t', 0.35), DPR = +opt('--dpr', 1), COLS = +opt('--cols', 8), LOOKS = opt('--looks'), HIDE = opt('--hide', ''), ROOT = opt('--root'), BACK = has('--back'), SIDE = has('--side'), WEAR = has('--wear'), BUST = has('--bust');
const WORLD = opt('--world'), SEED = +opt('--seed', 7), DAYS = +opt('--days', 2), out = argv[0] || 'rig.png';
const DEF = [
  { t: 'maigre, tunique', fat: 50, fit: 80, over: 'tunic' }, { t: 'gros, tunique', fat: 240, over: 'tunic' }, { t: 'athlète, gilet', fit: 220, over: 'vest' },
  { t: 'vieux, robe', old: 1, over: 'robe' }, { t: 'gros, robe', fat: 240, over: 'robe' }, { t: 'gambison + gilet', armor: 1, over: 'vest' },
  { t: 'mailles + tunique', armor: 2, over: 'tunic' }, { t: 'mailles + tabard', armor: 2, over: 'tabard' }, { t: 'plates + robe', armor: 3, over: 'robe' },
  { t: 'plates + cape', armor: 3, over: 'tabard', cloak: 0x5a2020 }, { t: 'cape + gros sac', cloak: 0x3a4a30, back: 'bigpack' }, { t: 'cape + panier', cloak: 0x3a4a30, back: 'basket' },
  { t: 'cape fourrure + carquois', cloak: 0x4a3a2a, fur: 1, back: 'quiver' }, { t: 'cheveux longs + nasal', hair: { style: 'long', color: 0x3a2010 }, head: 'nasal' },
  { t: 'hirsute + paille', hair: { style: 'wild', color: 0x3a2010 }, head: 'straw' }, { t: 'chignon + bonnet', sex: 1, hair: { style: 'bun', color: 0x6a4020 }, head: 'cap' },
  { t: 'barbe + capuche', beard: 'full', head: 'hood' }, { t: 'barbe + chapel', beard: 'full', head: 'kettle', armor: 2 }, { t: 'tablier + mailles', armor: 2, over: 'apron' },
  { t: 'haillons gros', fat: 230, over: 'rags' }, { t: 'femme grosse robe', sex: 1, fat: 230, over: 'robe' }, { t: 'femme mailles', sex: 1, armor: 2, over: 'tabard' },
  { t: 'lanterne + bouclier', tool: 'lantern', off: 'wpn_shield' }, { t: 'gants + plates', armor: 3, gloves: 1 },
];
const looks = WORLD ? await worldLooks({ root: ROOT, who: WORLD, seed: SEED, days: DAYS }) : LOOKS ? JSON.parse(fs.readFileSync(LOOKS, 'utf8')) : DEF;
const g = await launch({ w: COLS * 160, h: Math.ceil(looks.length / COLS) * 300, dpr: DPR, touch: false });
await serve(g.page, ROOT, (p) => (p === '/__rig.html' ? { body: '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1c1612"><canvas id="c"></canvas></body>' } : null));
await g.page.goto('http://g/__rig.html');
const r = await g.page.evaluate(async ([looks, CLIP, T, COLS, BACK, SIDE, WEAR, HIDE, BUST, NOCAPS]) => {
  const THREE = await import('./vendor/three.module.min.js'), H = await import('./src/human_rig.js'), NL = await import('./src/npc_look.js');
  const GLs = await import('./src/gfx_layers.js').catch(() => null); if (GLs) GLs.fitRig.sync = true; // rangement complet sur place, sans Worker : ce qu'on mesure est l'état final
  const W8 = WEAR ? await import('./src/wear.js').catch(() => null) : null, CP = NOCAPS ? null : await import('./src/gfx_caps.js').catch(() => null);
  const cw = 160, ch = 300, rows = Math.ceil(looks.length / COLS), W = COLS * cw, Hh = rows * ch, cv = document.getElementById('c');
  const rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); rd.setSize(W, Hh); rd.setPixelRatio(window.devicePixelRatio); rd.setClearColor(0x1c1612); rd.setScissorTest(true);
  rd.outputColorSpace = THREE.SRGBColorSpace; (await import('/src/gfx_grade.js')).installGrade(rd); rd.toneMappingExposure = 0.9; // même étalonnage que le jeu : la peau en plein soleil ne vire plus au jaune
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3028, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(2, 4, 5); scene.add(sun);
  const base = (sex) => NL.deriveNpcLook({ entityId: 11 + sex, bitFlags: 512, faction: 1, level: 3, ageLife: 3 }, { cls: 5, town: 0, sex });
  const labels = [], errs = [];
  await H.buildRiggedHuman(base(0), 0); await H.buildRiggedHuman({ ...base(1), sex: 1 }, 0); if (looks.some((o) => o.age === 0)) await H.buildRiggedHuman.infant(base(0)); await new Promise((ok) => setTimeout(ok, 3000)); // matières peintes v22 (atlas, visages) : chargées avant la planche
  for (let k = 0; k < looks.length; k++) {
    const o = looks[k], L = { ...base(o.sex | 0), head: 'none', over: 'none', back: 'none', tool: null, cloak: 0, armor: 0, gloves: 0, beard: 'none', sex: o.sex | 0, hair: { style: o.sex ? 'long' : 'short', color: 0x4a3020 }, ...o };
    if (W8) W8.wearLook(L);
    const baby = L.age === 0, root = baby ? await H.buildRiggedHuman.infant(L) : await H.buildRiggedHuman(L, 0); if (!root) { errs.push('pas de modèle : ' + o.t); continue; }
    if (HIDE) root.traverse((m) => { if (m.isMesh && new RegExp(HIDE).test(m.name)) m.visible = false; });
    const clips = root.userData.clips || [], c = clips.find((x) => x.name === CLIP) || clips.find((x) => x.name === 'idle');
    const mixer = new THREE.AnimationMixer(root); if (c) { mixer.clipAction(c).play(); mixer.setTime(T * c.duration); }
    const ao = root.userData.armOut; if (ao && c) for (const [n, sg] of [['UpperArm_L', -1], ['UpperArm_R', 1]]) root.getObjectByName(n).quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sg * ao)); // gros : bras écartés, comme en jeu (human_pose.postPose)
    root.updateMatrixWorld(true); root.rotation.y = SIDE ? Math.PI / 2 : BACK ? Math.PI + 0.35 : -0.35;
    const cam = new THREE.PerspectiveCamera(26, cw / (ch - 40), 0.1, 50); if (baby) { root.rotation.y = SIDE ? Math.PI / 2 : 0.5; cam.position.set(0, 1.25, 1); cam.lookAt(0, 0.05, 0); } else if (BUST) { const u = L.age === 1 ? 0.62 : 0; cam.position.set(0, 1.62 - u, 2.5 - u * 1.3); cam.lookAt(0, 1.5 - u, 0); } else { cam.position.set(0, 1.2, 5.4); cam.lookAt(0, 0.95, 0); }
    const x = (k % COLS) * cw, y = Math.floor(k / COLS) * ch; scene.add(root); scene.updateMatrixWorld(true); if (CP && !baby) CP.capsFrame.one(root); // capsules de l'étoffe (gfx_caps.js), comme en jeu près de la caméra
    rd.setViewport(x, Hh - y - ch + 40, cw, ch - 40); rd.setScissor(x, Hh - y - ch + 40, cw, ch - 40); rd.render(scene, cam); scene.remove(root);
    labels.push({ x, y: y + ch - 36, t: o.t + (W8 ? ' → ' + [L.over, L.armor, L.head, L.hair && L.hair.style, L.back, L.cloak ? 'cape' : ''].filter((v) => v && v !== 'none').join(' ') : '') });
  }
  for (const l of labels) { const d = document.createElement('div'); d.textContent = l.t; d.style.cssText = `position:absolute;left:${l.x}px;top:${l.y}px;width:${cw}px;text-align:center;font:11px sans-serif;color:#e8dcc0`; document.body.appendChild(d); }
  return { W, Hh, n: labels.length, errs };
}, [looks, CLIP, T, COLS, BACK, SIDE, WEAR, HIDE, BUST, NOCAPS]);
await g.page.setViewportSize({ width: r.W, height: r.Hh });
console.log(await shot(g.page, out), r.n, 'humains', r.errs.length ? r.errs : '', g.errors.length ? g.errors : '');
await g.close();
