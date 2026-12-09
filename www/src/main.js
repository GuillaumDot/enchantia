// www/src/main.js — Composition root : GlobalCrashGuard, boucle rAF Zéro-GC, ports (rendu, audio, UI, stockage, Worker).
import { MATH_CAPS, I18N, CLASSES } from './data_world.js';
import { createWorldState, getNpc, setNpc, dispatchIntent, getRenderSnapshot, drainSimEvents, hash2D } from './state.js';
import { getCell, checkClearance } from './grid.js';
import { generateUniqueNpcProfile } from './progression.js';
import { initRenderer, renderFrame, syncChunks, setQualityTier, bindContextRecovery } from './render3d.js';
import { consumeDrag, fadeTransition } from './gfx_camera.js';
import { startTitleDiorama } from './gfx_title.js';
import { buildEntityMesh, playAction, playWakeUp } from './anim3d.js';
import { routeFxEvents } from './fx_router.js';
import { stepMoveInput } from './input_move.js';
import { unlock, wireGameAudio } from './audio.js';
import { initHud, updateHud, showAnatomyWheel, setTouchOffset } from './ui_hud.js';
import { openWindow } from './ui_menus.js';
import { enterCombat, previewAction, execAction, endTurn, undoMove } from './combat.js'; import { stepCombatFlow, feedCombatEvents, myTurn, combatMoveTo, combatAim } from './combat_flow.js';
import { placeModule } from './building.js';
import { stepDayEcology, stepSpoilage, stepAging } from './ecology.js';
import { stepDomains } from './domain.js';
import { revealFog } from './explore.js'; import { stepNpcRoutines } from './npc_routine.js';
import { stepLocations } from './locations.js';
import { stepClockAndWeather, stepAmbientLife, stepDemography, stepEvents, stepCoinValve, stepCorpseCleanup } from './life.js';
import { stepChildrenGrowth } from './family.js';
import { saveLocalTlv, loadLocalTlv, exportSaveFile, importSaveFile, resolveSafeSpawn, resetCampaign, handleSuccession } from './save.js';
import { hapticTap, unlockAudio, resolveSoundAsset, requestPersistentStorage, lockLandscape, deleteCloudAccount } from './native_bridge.js';

const FL = MATH_CAPS.FLAGS, T = I18N.fr, PARTY = [{}, {}, {}, {}], VIEW = { party: PARTY, actions: [], ap: 10 }, N = {};
export const appState = { state: null, ctx: null, hud: null, worker: null, running: false, gpuPaused: false, hitstop: 0, last: 0, acc: 0, lod: 0, move: null, shake: 0 };
const $ = (id) => document.getElementById(id);

function crashGuard() { // GlobalCrashGuard
  const onErr = (msg) => { console.error(msg); const t = $('toast'); if (t) { t.textContent = T.crash; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3500); } if (appState.state) saveLocalTlv(appState.state).catch(() => {}); };
  window.addEventListener('error', (e) => onErr(e.message));
  window.addEventListener('unhandledrejection', (e) => onErr(String(e.reason)));
}

function populate(s) {
  const sp = resolveSafeSpawn(s, 8, 8);
  const p = dispatchIntent(s, { type: 'spawn', npc: { gridX: sp.x, gridY: sp.y, faction: 0, bitFlags: FL.PLAYER, copper: 60, zone: 1 } });
  generateUniqueNpcProfile(s, p); setNpc(s, p, { level: 3 });
  Object.assign(s.ext[p].inv, { bandage: 3, tourniquet: 1, bread: 4, plank: 6, wheat_seed: 4, campfire: 1 });
  placeModule(s, p, 'campfire', sp.x + 3, sp.y - 4, { free: true }); // DiegeticFirstHour : repère <= 25 m
  for (let i = 0; i < 60; i++) {
    const h = hash2D(i, 3, s.seed), x = sp.x + ((h & 63) - 32), y = sp.y + (((h >> 6) & 63) - 32);
    if (!checkClearance(s.grid, x, y, 1)) continue;
    const beast = i % 7 === 0, child = !beast && i % 9 === 1;
    const idx = dispatchIntent(s, { type: 'spawn', npc: { gridX: x, gridY: y, faction: beast ? 3 : i % 5 === 0 ? 2 : 1, zone: 1,
      bitFlags: beast ? FL.BEAST : i % 5 === 0 ? FL.HOSTILE : FL.CIVIL, copper: 10 + (h >> 20) % 50, beastVar: h % 4, stage: (h >> 4) % 2 } });
    if (!beast) generateUniqueNpcProfile(s, idx);
    if (child) setNpc(s, idx, { ageLife: 1, hp: 50, maxHp: 50 });
  }
  return p;
}

function buildMeshes(app) {
  const s = app.state, ctx = app.ctx;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (ctx.entityMeshes.has(n.entityId)) continue;
    const m = buildEntityMesh(n, { beast: !!(n.bitFlags & FL.BEAST), kind: ['wolf', 'boar', 'bear', 'stag'][n.beastVar & 3], ext: s.ext[i] });
    m.position.set(n.gridX * 2, 0, n.gridY * 2);
    if ((n.ageLife & 7) < 3) m.scale.multiplyScalar(0.55 + (n.ageLife & 7) * 0.15);
    ctx.scene.add(m); ctx.entityMeshes.set(n.entityId, m);
  }
}

function onEvents(app) {
  const s = app.state, ev = drainSimEvents(s);
  routeFxEvents(app, ev); feedCombatEvents(app, ev); // VFX, physique, textes flottants, anim, audio
  for (const e of ev) {
    if (e.t === 'hitstop') appState.hitstop = e.ms / 1000;
    else if (e.t === 'shake') appState.shake = e.k;
    else if (e.t === 'haptic') hapticTap(e.style);
    else if (e.t === 'death' && e.idx === s.playerIdx) handleSuccession(s, e.idx);
    else if (e.t === 'spawn') buildMeshes(app);
    else if (e.t === 'placed' || e.t === 'collapse') app.ctx.needsResync = true;
    else if (e.t === 'milestone' || e.t === 'crisis') { app.hud.toast.textContent = e.key || e.crisis.replace(/_/g, ' '); app.hud.toast.classList.add('on'); setTimeout(() => app.hud.toast.classList.remove('on'), 2500); }
  }
}

function newDay(s) {
  stepDayEcology(s); stepSpoilage(s); stepAging(s); stepDomains(s); stepLocations(s); stepDemography(s);
  stepEvents(s); stepCoinValve(s); stepCorpseCleanup(s); stepChildrenGrowth(s);
  saveLocalTlv(s).catch(() => {});
}

function simStep(app) {
  const s = app.state;
  s.tick++;
  if (stepClockAndWeather(s, 1)) newDay(s);
  if (s.minute % 10 === 0) stepAmbientLife(s, 10); stepNpcRoutines(s); // routines PNJ
  if (!s.combat && app.move) stepMove(app); // en combat : rythme des tours piloté par combat_flow (temps réel)
}

function stepMove(app) {
  const s = app.state, p = getNpc(s, s.playerIdx, N), t = app.move;
  if (p.gridX === t.x && p.gridY === t.y) { app.move = null; return; }
  const dx = Math.sign(t.x - p.gridX), dy = Math.sign(t.y - p.gridY);
  const r = dispatchIntent(s, { type: 'move', idx: s.playerIdx, dx, dy });
  if (r.t === 'reject') app.move = null; else { revealFog(s, p.gridX + dx, p.gridY + dy, 8); resolveSoundAsset('step')(0.5); }
  const m = app.ctx.entityMeshes.get(p.entityId); if (m) playAction(m, app.move ? 'walk' : 'idle');
}

function hostileAt(s, x, y) {
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (n.gridX === x && n.gridY === y && n.bitFlags & FL.ALIVE && i !== s.playerIdx) return i; }
  return -1;
}

function onTap(app, ev) {
  if (consumeDrag(app.ctx)) return; // glissement caméra, pas un tap
  const s = app.state, ctx = app.ctx, r = ctx.canvas.getBoundingClientRect();
  const V = ctx.focus.constructor, nx = ((ev.clientX - r.left) / r.width) * 2 - 1, ny = -(((ev.clientY - app.hud.offset - r.top) / r.height) * 2 - 1);
  const a = new V(nx, ny, -1).unproject(ctx.camera), b = new V(nx, ny, 1).unproject(ctx.camera), k = (0.1 - a.y) / (b.y - a.y);
  const cx = Math.round((a.x + (b.x - a.x) * k) / 2), cy = Math.round((a.z + (b.z - a.z) * k) / 2), target = hostileAt(s, cx, cy);
  initHud.tap(app.hud, ev.clientX, ev.clientY, cx + ',' + cy, () => { resolveSoundAsset('ui_tap')(); combatAim(app, target, cx, cy); }, () => {
    if (!myTurn(app)) return; // pas d'action pendant le tour adverse
    if (target >= 0 && (getNpc(s, target, N).ageLife & 7) >= 2) {
      if (!s.combat) enterCombat(s, s.playerIdx);
      showAnatomyWheel(app.hud, [0, 1, 2, 3, 4, 5].map((part) => previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: target, part })),
        (part) => execAction(s, s.playerIdx, { kind: 'attack', targetIdx: target, part }));
    } else if (s.combat) combatMoveTo(app, cx, cy);
    else app.move = { x: cx, y: cy };
  });
}

function frame(t) {
  const app = appState;
  if (!app.running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - app.last) / 1000 || 0); app.last = t;
  if (app.gpuPaused) return;
  if (app.hitstop > 0) { app.hitstop -= dt; return; } // TactileJuice hitstop 40 ms
  const s = app.state;
  app.acc += dt;
  while (app.acc >= 0.1) { app.acc -= 0.1; simStep(app); }
  onEvents(app); stepMoveInput(app, dt); stepCombatFlow(app, dt); // joystick / manette / clavier + détection + action contextuelle
  const p = getNpc(s, s.playerIdx, N), ctx = app.ctx;
  renderFrame.world(ctx, s, p, dt, s.settings.shake === false ? 0 : app.shake); app.shake *= 0.85; // caméra cinématique, lumière Z1-Z5, météo
  syncChunks(ctx, s.grid, p.gridX, p.gridY);
  renderFrame(ctx, getRenderSnapshot(s), dt);
  if ((app.lod += dt) > 2 && app.worker && !app.lodBusy) { app.lod = 0; app.lodBusy = true; const buf = s.npcBuf.slice(0); app.worker.postMessage({ cmd: 'stepOffscreenLod1', npcBuf: buf, count: s.npcCount, seed: s.seed, tick: s.tick, px: p.gridX, py: p.gridY }, [buf]); }
  hudView(app, p);
}

function hudView(app, p) {
  const s = app.state, cb = s.combat;
  PARTY[0].name = CLASSES[p.primaryDisc % 8].key; PARTY[0].hp = p.hp; PARTY[0].maxHp = p.maxHp; PARTY[0].selected = true;
  Object.assign(VIEW, { s, day: s.day, minute: s.minute, weather: ['☀', '🌫', '🌧', '⛈', '❄'][s.weather], facing: p.posture, noise: (p.fatigue >> 6) + (cb ? 2 : 0), inCombat: !!cb,
    ap: cb ? cb.ap[cb.slots.indexOf(s.playerIdx)] : 10, hint: s.tick < 600 ? T.hint_first : '' });
  VIEW.actions = cb ? ACTIONS : IDLE;
  updateHud(app.hud, VIEW);
}
const ACTIONS = [{ key: 'tourniquet', label: 'Garrot', ap: 2 }, { key: 'heal', label: 'Soigner', ap: 2 }, { key: 'wait', label: 'Attendre', ap: 0 }];
const IDLE = [{ key: 'map', label: 'Carte', ap: 0 }, { key: 'craft', label: 'Atelier', ap: 0 }, { key: 'book', label: 'Livre', ap: 0 }];

export function pauseGpuForMenu(on) { appState.gpuPaused = !!on; if (!on) appState.last = performance.now(); return appState.gpuPaused; }

export async function resumeFromSleep() {
  await unlockAudio();
  if (appState.ctx) appState.ctx.needsResync = true;
  appState.last = performance.now();
  return true;
}

export async function startGame(mode = 'new') {
  const app = appState;
  let s = mode === 'resume' ? await loadLocalTlv() : null;
  if (!s) { s = createWorldState((Date.now() ^ 0x5eed) >>> 0); populate(s); } // graine seule source d'aléa, puis Mulberry32
  s.blocked = (x, y) => { const v = getCell(s.grid, x, y); return ((v >> 20) & 1) === 1 || (v & 15) === 4; };
  s.handlers.act = (st, it) => execAction(st, it.idx, it.act);
  app.state = s;
  app.ctx = initRenderer($('game'), { tier: s.settings.tier });
  bindContextRecovery(app.ctx); wireGameAudio(app); // Web Audio spatialisé + stems
  app.hud = initHud($('hud'), {
    onMenu: () => openWindow(app, 'character'), onUndo: () => undoMove(s), onEndTurn: () => s.combat && myTurn(app) && endTurn(s),
    onAction: (k) => (k === 'map' || k === 'craft' || k === 'book' ? openWindow(app, k) : k === 'wait' ? s.combat && myTurn(app) && endTurn(s) : myTurn(app) && execAction(s, s.playerIdx, { kind: k, targetIdx: s.playerIdx })),
    onPosture: (p) => setNpc(s, s.playerIdx, { posture: p })
  });
  setTouchOffset(app.hud, s.settings.touchOffset ?? 36);
  Object.assign(app, { pauseGpuForMenu, legacySound: (k) => resolveSoundAsset(k)(), setQuality: (q) => setQualityTier(app.ctx, q), setTouchOffset: (v) => setTouchOffset(app.hud, v),
    exportSave: () => exportSaveFile(s), importSave: async (f) => { const st = await importSaveFile(f); if (st) { await saveLocalTlv(st); location.reload(); } },
    reset: async () => { await resetCampaign(); location.reload(); }, deleteAccount: () => deleteCloudAccount(s.settings.bridgeUrl) });
  try {
    app.worker = new Worker(new URL('./sim_worker.js', import.meta.url), { type: 'module' });
    app.worker.onmessage = (e) => { // SingleWriterBoundary : seul le thread principal écrit
      app.lodBusy = false;
      if (e.data.cmd !== 'stepOffscreenLod1') return;
      const d = new Int16Array(e.data.deltas);
      for (let i = 0; i < e.data.n; i++) { const o = i * 6, n = getNpc(s, d[o], N); if (n.bitFlags & (FL.COMBAT | FL.PLAYER) || d[o] === app.talkIdx) continue; setNpc(s, d[o], { gridX: n.gridX + d[o + 1], gridY: n.gridY + d[o + 2], hunger: n.hunger + d[o + 3], thirst: n.thirst + d[o + 4], fatigue: n.fatigue + d[o + 5] }); }
    };
  } catch (e) { app.worker = null; }
  buildMeshes(app);
  const pm = app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, N).entityId); if (pm) playWakeUp(pm);
  resolveSoundAsset('wake')();
  revealFog(s, getNpc(s, s.playerIdx, N).gridX, getNpc(s, s.playerIdx, N).gridY, 10);
  app.ctx.canvas.addEventListener('pointerup', (ev) => onTap(app, ev));
  window.addEventListener('pagehide', () => saveLocalTlv(s));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveLocalTlv(s); else resumeFromSleep(); });
  app.running = true; app.last = performance.now();
  requestAnimationFrame(frame);
  return s;
}

async function boot() {
  crashGuard();
  const w = $('welcome');
  if (!w) return;
  const title = startTitleDiorama(w); // diorama 3D temps réel derrière le menu
  w.addEventListener('pointerup', async function first() {
    w.removeEventListener('pointerup', first);
    await unlock(); requestPersistentStorage(); lockLandscape(); hapticTap();
    $('tap').hidden = true; $('choices').hidden = false;
    const has = await loadLocalTlv().catch(() => null);
    $('resume').disabled = !has;
  });
  const go = (mode) => (e) => { e.stopPropagation(); fadeTransition(() => { title.stop(); w.remove(); startGame(mode); }); };
  $('create').onclick = go('new');
  $('resume').onclick = go('resume');
}
if (typeof document !== 'undefined' && !globalThis.__ENCHANTIA_TEST__) boot();
