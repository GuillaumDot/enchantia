// www/src/main.js — Composition root : GlobalCrashGuard, boucle rAF Zéro-GC, ports (rendu, audio, UI, stockage, Worker).
import { installCollide } from './collide.js';
import { MATH_CAPS, I18N } from './data_world.js';
import { createWorldState, getNpc, setNpc, getRenderSnapshot, drainSimEvents } from './state.js';
import { getCell } from './grid.js';
import { initRenderer, renderFrame, syncChunks, setQualityTier, bindContextRecovery } from './render3d.js';
import { openTitle } from './ui_create.js'; import { startLife } from './hero_start.js';
import { buildEntityMesh, playAction, playWakeUp } from './anim3d.js';
import { routeFxEvents } from './fx_router.js';
import { stepMoveInput } from './input_move.js'; import { handleTap, stepTapAct } from './tap_pick.js';
import { unlock, wireGameAudio } from './audio.js';
import { initHud, updateHud, setTouchOffset } from './ui_hud.js';
import { openWindow } from './ui_menus.js';
import { execAction, endTurn, undoMove } from './combat.js'; import { stepCombatFlow, feedCombatEvents, myTurn } from './combat_flow.js'; import { doAttack, doUse } from './ui_attack.js'; import { combatActions, doTactic } from './ui_tactics.js';
import { useEnv } from './interact_env.js';
import { stepDayEcology, stepSpoilage, stepAging } from './ecology.js';
import { stepDomains } from './domain.js';
import { revealFog } from './explore.js'; import { stepNpcRoutines } from './npc_routine.js'; import { stepCompanions } from './interact_beast.js';
import { stepLocations } from './locations.js'; import { populateTowns } from './town_life.js'; import { populateWild } from './wild_life.js'; import { populateHerds, beastKind } from './herd.js';
import { stepClockAndWeather, stepAmbientLife, stepDemography, stepEvents, stepCoinValve, stepCorpseCleanup } from './life.js';
import { stepNeeds } from './needs.js'; import { stepEcoHunt } from './eco_hunt.js'; import { stepReactions } from './npc_react.js'; import { stepBondsDay } from './npc_bonds.js'; import { feedLifeFx } from './life_fx.js'; import { feedDecorFx } from './gfx_decor.js';
import { stepChildrenGrowth } from './family.js'; import { openSquad, squadSelect, updateSquadHud } from './ui_squad.js';
import { saveLocalTlv, loadLocalTlv, exportSaveFile, importSaveFile, resetCampaign } from './save.js';
import { stepVitals, dozeOff, wakeUp } from './rest.js'; import { stepJustice } from './justice.js'; import { feedBody } from './ui_body.js'; import { openSuccession } from './ui_dynasty.js';
import { hapticTap, unlockAudio, resolveSoundAsset, requestPersistentStorage, lockLandscape, deleteCloudAccount } from './native_bridge.js';

const FL = MATH_CAPS.FLAGS, T = I18N.fr, PARTY = [{}, {}, {}, {}], VIEW = { party: PARTY, actions: [], ap: 10 }, N = {};
export const appState = { state: null, ctx: null, hud: null, worker: null, running: false, gpuPaused: false, hitstop: 0, last: 0, acc: 0, lod: 0, move: null, shake: 0 };
const $ = (id) => document.getElementById(id);

function crashGuard() { // GlobalCrashGuard
  const BENIGN = /ResizeObserver loop|^Script error\.?$|AbortError|NotAllowedError|NotSupportedError|play\(\) request|Load failed|Failed to fetch|NetworkError/; // bruit navigateur (iOS surtout) : pas une panne du jeu
  let last = '', lastT = 0;
  const onErr = (msg, stack) => {
    msg = String(msg || 'inconnue'); console.error(msg, stack || '');
    if (BENIGN.test(msg)) return;
    try { localStorage.setItem('enchantia.lastError', (msg + '\n' + (stack || '')).slice(0, 1500)); } catch (e) { /* stockage plein */ }
    const now = performance.now(); if (msg === last && now - lastT < 5000) return; last = msg; lastT = now; // pas de rafale à chaque frame
    const t = $('toast'); if (t) { t.textContent = T.crash; const d = document.createElement('small'); d.textContent = msg.slice(0, 90); t.appendChild(d); t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 4500); }
    if (appState.state) saveLocalTlv(appState.state).catch(() => {});
  };
  window.addEventListener('error', (e) => { if (e.message || e.error) onErr(e.message || e.error, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; onErr(r && r.message ? r.name + ': ' + r.message : r, r && r.stack); });
}

function populate(s, hero) {
  const p = startLife(s, hero), sp = s.start; // vagabond : strict minimum, départ tiré par la graine en zone 1 (hero_start.js)
  populateTowns(s); // habitants des villes, villages et hameaux (settlement.js)
  populateWild(s, sp.x, sp.y); // meutes, hardes, ours, camps de brigands et de chasseurs (wild_life.js)
  populateHerds(s, sp.x, sp.y); // bétail des fermes + repaire du wyrm (herd.js)
  return p;
}

function buildMeshes(app) {
  const s = app.state, ctx = app.ctx;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (ctx.entityMeshes.has(n.entityId)) continue;
    const m = buildEntityMesh(n, { beast: !!(n.bitFlags & FL.BEAST), kind: beastKind(n, s.ext[i]), ext: s.ext[i] });
    m.position.set(n.gridX * 2, 0, n.gridY * 2);
    m.userData.age = n.ageLife & 7; // enfants : modèles à leur taille (human_child / human_infant), repli procédural réduit (rig_child.js)
    ctx.scene.add(m); ctx.entityMeshes.set(n.entityId, m);
  }
}

function onEvents(app) {
  const s = app.state, ev = drainSimEvents(s);
  routeFxEvents(app, ev); feedCombatEvents(app, ev); feedLifeFx(app, ev); feedDecorFx(app, ev); feedBody(app, ev); // VFX, physique, textes flottants, anim, audio
  for (const e of ev) {
    if (e.t === 'hitstop') appState.hitstop = e.ms / 1000;
    else if (e.t === 'shake') appState.shake = e.k;
    else if (e.t === 'haptic') hapticTap(e.style);
    else if (e.t === 'death' && e.idx === s.playerIdx) openSuccession(app, e); // mort définitive : la partie continue avec un des siens, ou un inconnu (ui_dynasty.js)
    else if (e.t === 'spawn') buildMeshes(app);
    else if (e.t === 'placed' || e.t === 'collapse' || e.t === 'camp_take') app.ctx.needsResync = true;
    else if (e.t === 'day') newDay(s); // nuit dormie au feu (camp.js)
    else if (e.t === 'milestone' || e.t === 'crisis') { app.hud.toast.textContent = e.key || e.crisis.replace(/_/g, ' '); app.hud.toast.classList.add('on'); setTimeout(() => app.hud.toast.classList.remove('on'), 2500); }
  }
}

function newDay(s) {
  stepDayEcology(s); stepSpoilage(s); stepAging(s); stepDomains(s); stepLocations(s); stepDemography(s);
  stepEvents(s); stepCoinValve(s); stepCorpseCleanup(s); stepChildrenGrowth(s); useEnv.regrow(s); stepBondsDay(s); populateHerds.breed(s);
  saveLocalTlv(s).catch(() => {});
}

function simStep(app) {
  const s = app.state;
  s.tick++;
  const clk = stepClockAndWeather.tick(s); // 1 min de jeu = 1 s réelle
  if (clk === 2) newDay(s);
  if (clk && s.minute % 10 === 0) stepAmbientLife(s, 10); stepNeeds.clock(s, clk); stepVitals(s, clk); // besoins des habitants (needs.js) ; loi du corps pour tous, héros compris (body.js, rest.js)
  stepJustice(s); stepReactions(s); stepEcoHunt(s); stepNpcRoutines(s); stepCompanions(s); // réactions au danger, chasse et fuite des bêtes, routines PNJ, compagnons
}

function frame(t) {
  const app = appState;
  if (!app.running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - app.last) / 1000 || 0); app.last = t;
  if (app.gpuPaused) return;
  if (app.hitstop > 0) { app.hitstop -= dt; return; } // TactileJuice hitstop 40 ms
  const s = app.state;
  if (!app.dead) { app.acc += dt; while (app.acc >= 0.1) { app.acc -= 0.1; simStep(app); } } // héros mort : le monde retient son souffle le temps de choisir qui continue
  onEvents(app); if (!app.dead) { stepMoveInput(app, dt); stepCombatFlow(app, dt); stepTapAct(app, dt); } // joystick / manette / clavier + détection + action contextuelle
  const p = getNpc(s, s.playerIdx, N), ctx = app.ctx;
  renderFrame.world(ctx, s, p, dt, s.settings.shake === false ? 0 : app.shake); app.shake *= 0.85; // caméra cinématique, lumière Z1-Z5, météo
  syncChunks(ctx, s.grid, p.gridX, p.gridY);
  renderFrame(ctx, getRenderSnapshot(s), dt);
  if ((app.lod += dt) > 2 && app.worker && !app.lodBusy) { app.lod = 0; app.lodBusy = true; const buf = s.npcBuf.slice(0), an = stepNpcRoutines.anchors(s).buffer; app.worker.postMessage({ cmd: 'stepOffscreenLod1', npcBuf: buf, count: s.npcCount, seed: s.seed, tick: s.tick, px: p.gridX, py: p.gridY, anchors: an }, [buf, an]); }
  hudView(app, p);
}

function hudView(app, p) {
  const s = app.state, cb = s.combat;
  PARTY[0].name = openWindow.heroName(p, s); PARTY[0].hp = p.hp; PARTY[0].maxHp = p.maxHp; PARTY[0].selected = true;
  Object.assign(VIEW, { s, day: s.day, minute: s.minute, weather: ['☀', '🌫', '🌧', '⛈', '❄'][s.weather], bearing: -((app.ctx && app.ctx.rotA) || 0), noise: (p.fatigue >> 6) + (cb ? 2 : 0), inCombat: !!cb,
    ap: cb ? cb.ap[cb.slots.indexOf(s.playerIdx)] : 10, hint: s.tick < 600 ? s.settings.hint || T.hint_first : '' });
  VIEW.actions = cb ? combatActions(app) : IDLE; // arc contextuel : pousser, parade, pierre, soins, porte (ui_tactics.js)
  updateSquadHud(app, PARTY); // recrues dans l'équipe + badge d'ordre
  updateHud(app.hud, VIEW);
}
const IDLE = [{ key: 'map', label: 'Carte', ap: 0 }, { key: 'craft', label: 'Atelier', ap: 0 }, { key: 'book', label: 'Livre', ap: 0 }];

export function pauseGpuForMenu(on) { appState.gpuPaused = !!on; if (!on) appState.last = performance.now(); return appState.gpuPaused; }

export async function resumeFromSleep() {
  if (appState.state && !appState.dead) wakeUp(appState.state); // le héros et les siens se relèvent là où ils se sont endormis : 3 s de grâce (rest.js)
  await unlockAudio();
  if (appState.ctx) appState.ctx.needsResync = true;
  appState.last = performance.now();
  return true;
}

export async function startGame(mode = 'new', hero = null) {
  const app = appState;
  let s = mode === 'resume' ? await loadLocalTlv() : null;
  if (mode === 'resume' && !s) throw new Error('Sauvegarde illisible'); // jamais de monde neuf à la place d'une reprise (l'autosauvegarde écraserait la partie)
  const fresh = !s; if (fresh) s = createWorldState((Date.now() ^ 0x5eed) >>> 0); // graine seule source d'aléa, puis Mulberry32
  installCollide(s, getCell); // s.blocked : décor solide + êtres vivants + coins (collide.js)
  if (fresh) populate(s, hero); // après s.blocked : personne ne naît dans un mur ni dans une maison
  s.handlers.act = (st, it) => execAction(st, it.idx, it.act);
  app.state = s;
  app.ctx = initRenderer($('game'), { tier: s.settings.tier });
  bindContextRecovery(app.ctx); wireGameAudio(app); // Web Audio spatialisé + stems
  app.hud = initHud($('hud'), {
    onMenu: () => openWindow(app, 'character'), onUndo: () => undoMove(s), onEndTurn: () => s.combat && myTurn(app) && endTurn(s),
    onAction: (k) => (/^(inv|map|craft|book)$/.test(k) ? openWindow(app, k) : k === 'attack' ? doAttack(app) : k === 'use' ? doUse(app) : k === 'wait' ? s.combat && myTurn(app) && endTurn(s) : doTactic(app, k)),
    onPosture: (p) => setNpc(s, s.playerIdx, { posture: p }), onOrders: () => openSquad(app), onDrawer: () => openSquad(app, false),
    onSelectMember: (i) => (i ? squadSelect(app, i) : openWindow(app, 'character'))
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
      for (let i = 0; i < e.data.n; i++) { const o = i * 6, n = getNpc(s, d[o], N); if (n.bitFlags & (FL.COMBAT | FL.PLAYER) || d[o] === app.talkIdx || (s.ext[d[o]] && s.ext[d[o]].follow)) continue; const mv = (d[o + 1] || d[o + 2]) && !s.blocked(n.gridX + d[o + 1], n.gridY + d[o + 2], d[o]); setNpc(s, d[o], { gridX: n.gridX + (mv ? d[o + 1] : 0), gridY: n.gridY + (mv ? d[o + 2] : 0) }); } // besoins : body.js / needs.js seuls (le Worker ajoutait ~30 de faim par heure aux PNJ lointains)
    };
  } catch (e) { app.worker = null; }
  buildMeshes(app); app.buildMeshes = () => buildMeshes(app);
  if (!fresh) wakeUp(s);
  const pm = app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, N).entityId); if (pm) playWakeUp(pm);
  if (!(getNpc(s, s.playerIdx, N).bitFlags & FL.ALIVE)) openSuccession(app, null); // partie quittée devant l'écran de succession
  resolveSoundAsset('wake')();
  revealFog(s, getNpc(s, s.playerIdx, N).gridX, getNpc(s, s.playerIdx, N).gridY, 10);
  app.ctx.canvas.addEventListener('pointerup', (ev) => handleTap(app, ev));
  const sleepSave = () => { dozeOff(s); return saveLocalTlv(s); }; // quitter le jeu endort le groupe sur place
  window.addEventListener('pagehide', sleepSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sleepSave(); else resumeFromSleep(); });
  app.running = true; app.last = performance.now();
  requestAnimationFrame(frame);
  return s;
}

async function boot() {
  crashGuard();
  const w = $('welcome');
  if (!w) return;
  const has = await loadLocalTlv().catch(() => null);
  openTitle(w, { resume: !!has, start: async (mode, hero) => { await unlock(); requestPersistentStorage(); lockLandscape(); hapticTap(); return startGame(mode, hero); } }); // écran titre -> création -> chargement (ui_create.js)
}
if (typeof document !== 'undefined' && !globalThis.__ENCHANTIA_TEST__) boot();
