// www/src/render3d.js — IRenderEngine Three.js r170 « Dark Diorama » (InstancedMeshPool fixe, Zéro-GC, X-Ray, caméra cinématique).
import * as THREE from '../vendor/three.module.min.js';
import { QUALITY_TIERS, MATH_CAPS, LOCATIONS } from './data_world.js';
import { getCell } from './grid.js'; import { townCell } from './settlement.js';
import { GLOBAL_UNIFORMS, patchDarkDioramaMaterial, createContactShadowMaterial, writeSurfCell, commitSurfMap, SURF_KIND } from './gfx_materials.js';
import { createXray, drawPasses, sleepWhenHidden } from './gfx_passes.js';
import { createLighting, setLightingTier, updateLighting, updateWorldUniforms } from './gfx_lighting.js';
import { createPostFx } from './gfx_postfx.js';
import { createCameraRig, updateCamera, setZoomTier, trackTransitions } from './gfx_camera.js';
import { createVfxEngine, stepVfx } from './vfx3d.js'; import { createElemFx, stepElemFx } from './vfx_elem.js'; import { createHeardVfx, stepHeardVfx } from './vfx_heard.js';
import { createPhysicsFx, stepPhysicsFx } from './vfx_physics.js';
import { createFloatingTexts, stepFloatingTexts } from './vfx_text.js';
import { createPerfMonitor, stepPerf } from './gfx_perf.js';
import { createFire, stepFire } from './gfx_fire.js';
import { playAction } from './anim3d.js';
import { upgradeHuman } from './human_anim.js';
import { updateNpcLife } from './npc_life.js'; import { viewFrame, stepSeen } from './view_fx.js'; import { stepDecor } from './gfx_decor.js'; import { stepFaces } from './face_fx.js'; import { stepHands } from './hand_bones.js';
import { createFlora, beginFlora, addFloraCell, commitFlora, upgradeFlora } from './gfx_flora.js';
import { preloadZone, placeLocationSets, updateSetPieces, attachGear, upgradeBeast } from './asset_manifest.js';
import { stepLocomotion, groundSmooth } from './loco.js';
import { stepBodySep } from './body_sep.js'; import { stepPassFx } from './pass_fx.js';
import { stepBuild } from './gfx_build.js'; import { stepWeatherFx } from './vfx_weather.js';

import { stepWorldGfx } from './gfx_world.js'; import { createTerrain, fillRelief, buildTerrain, groundMatrix } from './gfx_terrain.js';
import { stepHeftGfx } from './gfx_heft.js'; import { capsFrame } from './gfx_caps.js'; import './arm_clear.js'; import { stepStallGfx } from './gfx_stall.js'; import { stepSlateGfx } from './gfx_slate.js'; // la marchandise sur les étals, l'ardoise des commerces fermés
import { carryLook, stepCarryGfx } from './gfx_carry.js'; import { redressMesh } from './dress_fx.js';
redressMesh.carry = carryLook; // un habitant rhabillé (dress_fx) rend mains et dos à gfx_carry : fourreaux, arc, bouclier, sacs
const SHADOWS = 64, XRAY_MAX = 16, BUBBLE2 = 15 * 15, SHY = { stag: 1, roe: 1, chamois: 1, tarpan: 1, elk: 1 }, _sepM = [], _sepI = []; // gibier qui fuit : caché par les arbres, jamais en silhouette « ennemi »
const ZOOMS = [0.6, 0.85, 1.1, 1.4, 1.8];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
function inst(geo, mat, n, cast, recv) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = recv;
  return m;
}

export function initRenderer(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: true }); // pochoir : silhouettes X-Ray jamais sur les corps (gfx_passes)
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new THREE.Scene(); scene.onBeforeRender = capsFrame; // os du monde à jour : capsules de l'étoffe des corps proches (gfx_caps.js)
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 260);
  const structs = inst(new THREE.BoxGeometry(1.8, 1, 1.8), patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 }), { windows: true, dither: 'hole' }), 256, true, true);
  const contact = inst(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), createContactShadowMaterial(), SHADOWS, false, false);
  structs.setColorAt(0, _c.set(0xffffff));
  scene.add(structs, contact); contact.userData.below = 1;
  const ctx = {
    renderer, scene, camera, terrain: null, water: null, structs, contact, canvas, zoom: 2, rot: 0, tier: 1, postFx: null, post: null, lost: false,
    focus: new THREE.Vector3(), entityMeshes: new Map(), view: 36, center: { x: 1e9, y: 1e9 }, needsResync: true, time: 0,
    fires: new Float32Array(32 * 3), fireCount: 0, ashes: new Float32Array(4 * 3), ashCount: 0, hmap: new Float32Array(64 * 64), grid: null, xray: null, xrayBits: 0
  };
  createTerrain(ctx); createLighting(ctx); createCameraRig(ctx); createXray(ctx); preloadZone(1); placeLocationSets(ctx, LOCATIONS); createFire(ctx);
  createFlora(ctx); createVfxEngine(ctx); createElemFx(ctx); createHeardVfx(ctx); createPhysicsFx(ctx); createPerfMonitor(ctx); createFloatingTexts(ctx, typeof document !== 'undefined' ? document.getElementById('hud') : null);
  ctx.onResize = () => resize(ctx);
  ctx.perf.apply = (k) => { renderer.setPixelRatio(ctx.basePR * k); resize(ctx); GLOBAL_UNIFORMS.uDetail.value = ctx.tier > 0 && k > 0.76 ? 1 : 0; }; // résolution adaptative ; sous 80 % le relief du sol (2 lectures d'atlas) ne se voit plus : coupé
  window.addEventListener('resize', ctx.onResize);
  ctx.want = opts.want ?? opts.tier ?? 1; setQualityTier(ctx, opts.tier ?? 1); // want : la qualité choisie par le joueur, plafond de la qualité automatique (gfx_pace.js)
  resize(ctx);
  return ctx;
}

function resize(ctx) {
  const w = ctx.canvas.clientWidth || innerWidth, h = ctx.canvas.clientHeight || innerHeight;
  ctx.renderer.setSize(w, h, false); ctx.vw = w; ctx.vh = h; // taille gardée : la relire à chaque image forçait une mise en page (ui_slate, npc_barks…)
  ctx.camera.aspect = w / Math.max(1, h); ctx.camera.updateProjectionMatrix(); // zoom = distance (gfx_camera)
}

export function setZoomStep(ctx, step) { // compat : 5 crans -> 3 paliers cinématiques
  ctx.zoom = Math.max(0, Math.min(ZOOMS.length - 1, step | 0));
  if (ctx.cam) setZoomTier(ctx, Math.round(ctx.zoom / 2)); else resize(ctx);
  return ctx.zoom;
}

export function rotate90(ctx, dir = 1) { ctx.rot = (ctx.rot + (dir < 0 ? 3 : 1)) & 3; return ctx.rot; }

export function setQualityTier(ctx, tier, keep = false) {
  const q = QUALITY_TIERS[Math.max(0, Math.min(2, tier | 0))];
  ctx.tier = q.id; ctx.view = q.viewCells;
  ctx.basePR = Math.min(keep ? Math.max(q.pixelRatio, ctx.basePR || 0) : q.pixelRatio, window.devicePixelRatio || 1); // keep : baisse automatique alors que le processeur est seul en cause, la netteté reste (gfx_pace.js)
  ctx.renderer.setPixelRatio(ctx.basePR * (ctx.perf ? ctx.perf.scale : 1)); // × échelle adaptative (gfx_perf.js)
  setLightingTier(ctx, q.id);
  createPostFx(ctx, q.id);
  ctx.needsResync = true;
  resize(ctx);
  return q;
}

export function setPostFxHook(ctx, fn) { ctx.postFx = typeof fn === 'function' ? fn : null; }

export function bindContextRecovery(ctx, onRestore) {
  ctx.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ctx.lost = true; if (ctx.onLost) ctx.onLost(); }, false); // souvent le dernier signe avant un arrêt : la partie est écrite
  ctx.canvas.addEventListener('webglcontextrestored', () => {
    ctx.lost = false; ctx.needsResync = true;
    if (onRestore) onRestore(ctx);
  }, false);
}

export function syncChunks(ctx, cache, cx, cy, force = false) {
  if (!force && !ctx.needsResync && Math.abs(cx - ctx.center.x) < 4 && Math.abs(cy - ctx.center.y) < 4) return false;
  ctx.center.x = cx; ctx.center.y = cy; ctx.needsResync = false; ctx.grid = cache; // gfx_town lit les ponts
  const half = ctx.view >> 1, C = MATH_CAPS.CELL_M;
  let st = 0, fc = 0, ac = 0;
  _q.identity(); fillRelief(ctx, cache, cx, cy, half); beginFlora(ctx); // relief continu (relief.js) : hmap marche, gmap sol nu, wmap eau
  for (let y = cy - half; y < cy + half; y++) for (let x = cx - half; x < cx + half; x++) {
    const v = getCell(cache, x, y), surf = v & 15, i = ((y & 63) << 6) | (x & 63), hy = ctx.hmap[i], wet = ctx.wmap[i] === ctx.wmap[i];
    const el = (v >> 4) & 7, moist = (v >> 7) & 7;
    addFloraCell(ctx, cache.seed, x, y, v, ctx.gmap[i]); // décor du biome posé sur la surface lissée
    const kd = wet && surf !== 4 ? 1 : ctx.floraKind >= 0 ? ctx.floraKind : surf === 2 && (cache.ways && cache.ways.size && getCell.way(cache, x, y) ? getCell.way(cache, x, y) === 1 : townCell.lane(x, y)) ? SURF_KIND.lane : SURF_KIND[surf] ?? 2; // sous un pont : lit de rivière ; au-delà de l'atlas (11) : terre battue d'un sentier
    writeSurfCell(x, y, kd, moist / 7, wet, el === 5 ? 255 : el === 2 ? 160 : 0); writeSurfCell.hard(x, y, kd === 0 || kd === SURF_KIND.lane);
    if (surf !== 4 && getCell.sidx(v) && ((v >> 20) & 3) && st < 256 && !(ctx.structSkip && ctx.structSkip(getCell.sidx(v)))) { // structures (murs, portes, feu de camp, meubles)
      const fire = ((v >> 21) & 1) && !((v >> 20) & 1), tall = (v >> 20) & 1;
      const dead = fire && ctx.state && (ctx.state.structures[getCell.sidx(v) - 1] || {}).out; // feu mort (hearth.js) : cendres froides (vfx_elem), ni flamme ni lumière
      if (dead) { if (ac < 4) { ctx.ashes[ac * 3] = x * C; ctx.ashes[ac * 3 + 1] = hy; ctx.ashes[ac * 3 + 2] = y * C; ac++; } continue; }
      if (fire) { if (fc < 32) { ctx.fires[fc * 3] = x * C; ctx.fires[fc * 3 + 1] = hy + 0.5; ctx.fires[fc * 3 + 2] = y * C; fc++; } continue; } // feu : modèle + flammes (gfx_fire), plus de cube
      _p.set(x * C, hy + (tall ? 1.5 : 0.25), y * C); _s.set(1, tall ? 3 : 0.5, 1);
      _m.compose(_p, _q, _s); ctx.structs.setMatrixAt(st, _m); ctx.structs.setColorAt(st++, _c.setHex(0x6a5a48));
    }
  }
  commitSurfMap(cx - half, cy - half); commitFlora(ctx); buildTerrain(ctx, cx, cy, half);
  ctx.fireCount = ctx.fireBase = fc; ctx.ashCount = ac; ctx.structs.count = st;
  ctx.structs.instanceMatrix.needsUpdate = true; if (ctx.structs.instanceColor) ctx.structs.instanceColor.needsUpdate = true;
  return true;
}


function prepEntity(mesh) { // une seule fois par entité : ombres portées + liste des pièces pour les calques X-Ray
  const parts = [], u = mesh.userData;
  if (!u.beast && u.look) { if (u.look.weapon) attachGear(mesh, u.look.weapon); if (u.look.off) attachGear(mesh, u.look.off); } // arme selon rôle/équipement
  else if (!u.beast && mesh.getObjectByName('Socket_HandR')) attachGear(mesh, u.hostile ? 'wpn_axe' : 'wpn_sword');
  if (!u.glbTried) { u.glbTried = true; if (u.beast) upgradeBeast(mesh, u.kind || 'wolf'); else if (u.look) { carryLook(u); upgradeHuman(mesh); } } // .glb riggés, procédural en repli ; armes, sacs et objets portés : gfx_carry.js
  mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; parts.push(o); } });
  u.parts = parts;
  u.xrayBit = u.faction === 0 ? 2 : u.beast && SHY[u.kind] ? 0 : u.hostile ? 4 : 0; // 0 : pas de silhouette X-Ray ; les passants ne se voient plus à travers toits et murs (seuls le héros, les siens et l'ennemi)
  sleepWhenHidden(mesh); // hors champ : matrices et os au repos (gfx_passes.js)
  return parts;
}

export function renderFrame(ctx, snap, dt, s = null) {
  if (ctx.lost) return;
  ctx.time += dt; ctx.frame = (ctx.frame | 0) + 1;
  let cs = 0, xr = 0, xb = 0;
  const fx = ctx.cam ? ctx.cam.focusX : ctx.focus.x, fz = ctx.cam ? ctx.cam.focusZ : ctx.focus.z;
  const cull = (26 + 24 / ((ctx.cam && ctx.cam.zoomV) || 1.1)) * (ctx.tier === 0 ? 0.8 : 1), cull2 = cull * cull, far2 = cull2 * 1.45; ctx.cull2 = cull2; const fo = ctx.twin && ctx.twin.on ? fx + ctx.twin.dx : fx; // fo : vu de la bouche d'une mine, ceux du dehors se comptent depuis leur côté (gfx_twin.js) ; ~48 m en vue standard ; au-delà de ~58 m : au repos
  if (snap) {
    let sepN = 0; const SEEN = ctx.seen || (ctx.seen = []); SEEN.length = 0; const V = viewFrame(ctx, s, dt); // V : d'où et vers où le héros regarde (view_fx.js) ; SEEN : les êtres montrés à cette image : qui n'a affaire qu'à eux ne parcourt plus les 900 du monde (gfx_carry, gfx_grip, gfx_decor…)
    for (let i = 0; i < snap.count; i++) {
      const mesh = ctx.entityMeshes.get(snap.meta[i * 2]);
      if (!mesh) continue;
      const u = mesh.userData, tx = snap.pos[i * 3], tz = snap.pos[i * 3 + 2], ox = tx > -2048 ? fo : fx, ax = tx - ox, az = tz - fz;
      if ((!mesh.visible || !u.parts) && u.keepVisible !== true && !(u.vlt && u.vlt.W && u.vlt.W.folk) && ax * ax + az * az > far2) { if (mesh.visible || u.unseen) { sleepWhenHidden(mesh).visible = false; stepSeen.gone(u); } mesh.position.x = tx; mesh.position.z = tz; continue; } // hors champ : ni modèle riggé, ni inertie, ni animation ; dans un escalier (stair_folk.js), sa case est loin, pas lui
      const parts = u.parts || prepEntity(mesh);
      if (!u.unseen) stepLocomotion(mesh, tx, tz, dt, ctx.hmap); else if ((u.vlD = (u.vlD || 0) + dt) >= stepSeen.lag) { stepLocomotion(mesh, tx, tz, u.vlD, ctx.hmap); u.vlD = 0; } // hors de la vue du héros : par pas de 50 ms ; vitesse réelle, inertie, rotation lissée, pieds au sol
      const ex = mesh.position.x - ox, ez = mesh.position.z - fz, d2 = ex * ex + ez * ez; // au-delà de la vue (zoom) ou rentré chez soi (npc_life u.hide) : pas dessiné
      mesh.visible = u.keepVisible === true || (stepLocomotion.stays(u, (snap.meta[i * 2 + 1] >>> 24) & 1) && !u.hide && d2 < cull2); // tué ce tour-ci : le corps attend l'événement de sa mort, une image plus tard
      if (!mesh.visible) { if (u.seeS) stepSeen.gone(u); } else if (u.keepVisible !== true) mesh.visible = stepSeen(V, mesh, u, snap.meta[i * 2] - 1, d2, dt); // dans le dos du héros ou derrière un mur : il s'efface
      if (mesh.visible) SEEN.push(mesh.pair || (mesh.pair = [snap.meta[i * 2], mesh]));
      const post = Math.max((snap.meta[i * 2 + 1] >> 8) & 3, u.mood === 'stalk' && !u.beast ? 1 : 0), near = mesh.visible && d2 < BUBBLE2; // posture : couché -> prone, accroupi -> crouch (clips du prompt) ; le brigand qui guette marche accroupi (brigand_ambush)
      if (u.post !== post) { if (u.post !== undefined && u.anim !== 'die' && !(u.rig && u.rig.flow)) playAction(mesh, post === 2 ? 'prone' : post === 1 ? 'crouch' : 'idle'); u.post = post; } // humain riggé : anim_flow lit u.post (marche accroupie, reptation)
      u.lodNear = mesh.visible && d2 < (ctx.lean && !ctx.combatOn ? 100 : 225) && !u.thin; // LOD anim : < 15 m (10 m si l'appareil peine, gfx_pace.js) 60 Hz + pas, 15-22 m 1 image/2, au-delà 1/3 en marche, 1/6 au repos : personne ne glisse, jambes figées ; caché (chez soi, hors vue) : ni IK ni raycast
      if (near && !u.seat && !u.off && sepN < 64) { _sepM[sepN] = mesh; _sepI[sepN++] = snap.meta[i * 2] - 1; }
      let tk = false; if (u.tick && mesh.visible) { u.tkA = Math.min(0.2, (u.tkA || 0) + dt); if ((ctx.frame + i) % (u.lodNear ? 1 : u.thin ? 3 : d2 < 484 ? 2 : (u.spd || 0) > 0.1 ? 3 : 6) === 0) { tk = true; u.tick(u.lodNear ? Math.min(0.05, u.tkA) : u.tkA, mesh); u.tkA = 0; } } // un corps caché ne s'anime pas : sa pose reprend où elle était ; de près, jamais un pas de plus de 50 ms : les appuis au sol y partaient à l'infini (os NaN, image perdue)
      const mask = near && xr < XRAY_MAX && !(u.seeS && u.seeS.a < 1) ? 1 | u.xrayBit : 1;
      if (mask !== 1) { xr++; xb |= u.xrayBit; }
      if (u.mask !== mask) { u.mask = mask; if (u.thk !== undefined) u.thk = null; for (let j = 0; j < parts.length; j++) parts[j].layers.mask = mask; }
      sleepWhenHidden.crowd(mesh, u, tk, ctx.frame + i); // au fond d'une foule (npc_life.budget) : ni ombre portée, ni os recalculés entre deux poses
      if (mesh.visible && cs < SHADOWS && ex * ex + ez * ez < 900 && !u.ghost && !(u.seeS && u.seeS.a < 0.5) && !(ctx.hmap.lv && mesh.position.y < groundSmooth(ctx.hmap, mesh.position.x, mesh.position.z) - 0.9)) { // un mort apparu ne fait pas d'ombre (gfx_ghost.js) ; qui est sous le plancher montré non plus
        ctx.contact.setMatrixAt(cs++, groundMatrix(ctx, _m, mesh.position.x, mesh.position.z, 0.03, 0, mesh.scale.x)); // ombre de contact couchée sur la pente
      }
    }
  if (sepN > 1) { stepBodySep(s, _sepM, _sepI, sepN, dt, ctx.hmap.bumps); stepPassFx(_sepM, sepN, dt); } // les corps se croisent sans se traverser, épaules tournées (pass_fx.js)
  }
  const fl = ctx.hmap && ctx.hmap.lv; if (ctx.herds && !ctx.below) for (const M of ctx.herds) for (let i = 0, U = M.userData, a = U.sh; i < U.sn && cs < SHADOWS; i++) if (!fl || a[i * 3] < fl.x0 || a[i * 3] > fl.x1 || a[i * 3 + 1] < fl.z0 || a[i * 3 + 1] > fl.z1) ctx.contact.setMatrixAt(cs++, groundMatrix(ctx, _m, a[i * 3], a[i * 3 + 1], 0.03, 0, a[i * 3 + 2])); // petite faune : posée, ou son ombre qui glisse au sol (gfx_small_kit.js)
  ctx.contact.count = cs; ctx.contact.instanceMatrix.needsUpdate = true; ctx.xrayCount = xr; ctx.xrayBits = xb;
  const rotA = ctx.rot * Math.PI / 2 + Math.PI / 4;
  updateCamera.place(ctx, rotA);
  if (ctx.postFx) ctx.postFx(ctx.renderer, ctx.scene, ctx.camera, dt);
  else if (ctx.post) ctx.post.render(() => drawPasses(ctx));
  else drawPasses(ctx);
  if (ctx.after) for (const k in ctx.after) ctx.after[k](dt); // ce que la page pose sur les corps (bulles, étiquette) : avec la caméra et les têtes de CETTE image
}

// Environnement par frame (appelé par main) : uniforms globaux, caméra cinématique, lumière Z1-Z5, fondus. Hors liste d'exports figée.
renderFrame.world = (ctx, s, p, dt, shake = 0) => {
  ctx.grid = s.grid; ctx.state = s; ctx.combatOn = !!s.combat; // ctx.state : l'humidité du sol nourrit la flore (flora_hydro.js, lu par gfx_flora au prochain syncChunks)
  const rdt = dt / (ctx.bk || 1); stepPerf(ctx, rdt, (t) => { setQualityTier(ctx, t, ctx.perf.cpu); delete s.settings.low; if (t < ctx.want) s.settings.auto = t; else delete s.settings.auto; }); // garde 60 FPS : qualité automatique, relevée dès que l'appareil a de la marge (le choix du joueur, settings.tier, ne bouge pas) ; settings.low, d'avant la v24.1, ne remontait jamais : il n'est plus lu
  updateWorldUniforms(s, dt);
  updateCamera.frame(ctx, s, p); if (updateCamera(ctx, p.gridX * 2, p.gridY * 2, rdt, shake)) resize(ctx); // temps réel même quand le monde ralentit (Le Souffle)
  updateLighting(ctx, s, p.zone || 1, dt);
  if ((p.zone | 0) !== ctx.lastZone) { ctx.lastZone = p.zone | 0; preloadZone(ctx.lastZone || 1); } // décors .glb de la nouvelle région
  const g = ctx.terrain.material.userData.uGrid.value; g.w += ((s.combat ? (ctx.cine && ctx.cine.on ? 0.08 : s.combat.slots[s.combat.turn] === s.playerIdx ? 0.28 : 0.08) : 0) - g.w) * Math.min(1, dt * 6 / ((ctx.cine && ctx.cine.app.tk) || 1)); g.x = p.gridX * 2; g.y = p.gridY * 2; GLOBAL_UNIFORMS.uFocus.value.copy(ctx.focus); // grille orange en combat, légère à mon tour, presque rien pendant celui des autres, effacée le temps d'un plan, au rythme de la caméra même au ralenti
  trackTransitions(ctx, p.zone || 1, (getCell(s.grid, p.gridX, p.gridY) >> 23) & 1);
  const q = ctx.twin && ctx.twin.on ? ctx.twin.p : p; updateSetPieces(ctx, q.gridX * 2, q.gridY * 2, dt, ctx.onIndoor); stepFire(ctx); // feux vivants : flammes, braises, fumée
  if (ctx.onAudioFrame) ctx.onAudioFrame(s, dt, p.gridX * 2, p.gridY * 2);
  stepVfx(ctx.vfx, dt, ctx.tier, s.weather, GLOBAL_UNIFORMS.uWinterFactor.value); stepHeardVfx(ctx.heardVfx, dt, s); stepElemFx(ctx.elemFx, dt, s); stepPhysicsFx(ctx.phys, dt, s.blocked); stepFloatingTexts(ctx.floatText, dt);
  updateNpcLife(ctx, s, p, dt); stepFaces(ctx, s, p, dt); stepHands(ctx, s, p, dt); // PNJ : routines -> clips, regard, barks ; visages (face_fx.js)
  stepCarryGfx(ctx, s, p, dt); // ce que chacun porte se voit : fourreau, dos, bandoulière, sac, outils ; lame tirée ou rangée (gfx_carry.js)
  stepWeatherFx(ctx, s, dt); stepBuild(ctx, s, p, dt); stepWorldGfx(ctx, s, p, dt); stepHeftGfx(ctx, s, p, dt); stepStallGfx(ctx, s, p, dt); stepSlateGfx(ctx, s, p, dt); stepDecor(ctx, dt); // modèles Bloc 5 : construction, cultures, filons, cadavres, port (gfx_build.js)
  upgradeFlora(ctx); // .glb Grok arrivés : remplacent les replis procéduraux de la végétation
};
