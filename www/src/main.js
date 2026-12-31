// www/src/main.js — Composition root : GlobalCrashGuard, boucle rAF Zéro-GC, ports (rendu, audio, UI, stockage, Worker).
import { installCollide } from './collide.js'; import { feedProgressFx } from './progress_fx.js';
import { MATH_CAPS, I18N, MILESTONES } from './data_world.js';
import { getNpc, setNpc, getRenderSnapshot, drainSimEvents } from './state.js';
import { getCell } from './grid.js'; import { townCell } from './settlement.js'; import { bootSeed } from './boot.js';
import { stepTwin } from './gfx_twin.js'; import { initRenderer, renderFrame, syncChunks, setQualityTier, bindContextRecovery } from './render3d.js';
import { openTitle } from './ui_create.js'; import { introStart, stepIntro, introEnd } from './intro.js'; import { openDream } from './gfx_dream.js'; import { firstHint } from './hints.js'; import { stepLessons } from './ui_lessons.js'; import { feedDream } from './ui_dream_back.js'; import { installSim, simDay, simTick } from './sim_core.js'; import { makeWorld } from './world_gen.js'; import { createPerfMonitor, stepPerf } from './gfx_perf.js';
import { buildEntityMesh, playAction, playWakeUp } from './anim3d.js'; import { freeBody, stepReap } from './body_reap.js'; import { stepAutosave } from './autosave.js';
import { closeEyes, stepWake } from './wake_view.js'; import { netPlay } from './online_play.js'; // l'île en ligne
import { routeFxEvents } from './fx_router.js';
import { stepMoveInput } from './input_move.js'; import { handleTap, stepTapAct, pickAt } from './tap_pick.js'; import { initAnatomyPress } from './ui_anatomy.js'; import { feedBodyFx, stepBodyFx } from './combat_fx.js'; import { feedWoundFx, stepWoundFx } from './gfx_wounds.js';
import { unlock, wireGameAudio } from './audio.js';
import { initHud, updateHud, setTouchOffset } from './ui_hud.js';
import { openWindow } from './ui_menus.js'; import { applySettings } from './ui_system.js';
import { execAction, endTurn, undoMove } from './combat.js'; import { stepCombatFlow, feedCombatEvents, myTurn, dropAim, combatMoveTo } from './combat_flow.js'; import { sfKey } from './sf_keys.js'; import { doAttack, doUse } from './ui_attack.js'; import { combatActions, doTactic } from './ui_tactics.js';
import { useEnv } from './interact_env.js';
import { revealFog } from './explore.js'; import { stepNpcRoutines } from './npc_routine.js';
import { beastKind } from './herd.js';
import { feedLifeFx } from './life_fx.js'; import { feedNemesisFx } from './nemesis_fx.js'; import { feedDecorFx } from './gfx_decor.js'; import { feedWorldFx } from './world_fx.js'; import { feedHeftFx } from './gfx_heft.js'; import { feedBarFx } from './bar_fx.js'; import { feedWardFx } from './ward_fx.js'; import { feedNightFx } from './night_fx.js'; import { feedStealthFx } from './stealth_fx.js'; import { feedHomeFx } from './home_fx.js'; import { feedPickFx } from './pick_fx.js'; import { feedHailFx } from './hail_fx.js'; import { feedSpatFx } from './spat_fx.js'; import { feedDress } from './dress_fx.js';
import { feedFealtyFx } from './fealty_fx.js'; // la fidélité des tiens : mots, bulles, fiche, escouade
import { feedElemFx } from './vfx_elem.js'; import { feedWorkFx } from './hero_work_fx.js'; import { stepWayFx, feedWayFx } from './way_fx.js'; import { stepWorksFx, feedWorksFx } from './raise_fx.js'; import { stepTrainFx, feedTrainFx } from './train_fx.js'; import { feedMineFx } from './mine_fx.js'; import { feedDrainFx } from './drain_fx.js'; import { stepCareFx, feedCareFx } from './cart_care_fx.js'; // les éléments v22.2 : feu éteint, cendres, impact du travail
import { feedSocietyFx } from './ui_society.js'; import { openSquad, squadSelect, updateSquadHud } from './ui_squad.js';
import { saveLocalTlv, loadLocalTlv, exportSaveFile, importSaveFile, resetCampaign } from './save.js';
import { dozeOff, wakeUp } from './rest.js'; import { campResume } from './camp_set.js'; import { openRest, riseUp } from './rest_open.js'; import { restMenu } from './ui_rest.js'; import { readPrefs, savePrefs } from './prefs.js'; import { feedBody } from './ui_body.js'; import { openSuccession } from './ui_dynasty.js';
import { hapticTap, unlockAudio, resolveSoundAsset, requestPersistentStorage, lockLandscape, deleteCloudAccount } from './native_bridge.js';

const FL = MATH_CAPS.FLAGS, T = I18N.fr, PARTY = [{}, {}, {}, {}], VIEW = { party: PARTY, actions: [], ap: 10 }, N = {};
export const appState = { state: null, ctx: null, hud: null, worker: null, running: false, gpuPaused: false, hitstop: 0, last: 0, acc: 0, lod: 0, move: null, shake: 0, hudN: 0, creating: null, intro: null, hint: '', hintT: 0 };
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
    if (appState.state) keep(appState.state).catch(() => {}); // jamais le monde provisoire de la création, ni une reprise pas encore reprise
  };
  window.addEventListener('error', (e) => { if (e.message || e.error) onErr(e.message || e.error, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; onErr(r && r.message ? r.name + ': ' + r.message : r, r && r.stack); });
}

function buildMeshes(app) {
  const s = app.state, ctx = app.ctx;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (ctx.entityMeshes.has(n.entityId)) continue;
    const m = buildEntityMesh(n, { beast: !!(n.bitFlags & FL.BEAST), kind: beastKind(n, s.ext[i]), ext: s.ext[i], day: s.day, s });
    m.position.set(n.gridX * 2, 0, n.gridY * 2);
    m.userData.age = n.ageLife & 7; // enfants : modèles à leur taille (human_child / human_infant), repli procédural réduit (rig_child.js)
    ctx.scene.add(m); ctx.entityMeshes.set(n.entityId, m);
  }
}

function onEvents(app) {
  const s = app.state, ev = drainSimEvents(s); if (app.isle) netPlay.feed(app, ev);
  feedSocietyFx(app, ev); // bandeaux, interpellation, geôle (ui_society.js) ; les actes eux-mêmes sont jugés dans le cœur (sim_core.installSim)
  routeFxEvents(app, ev); feedCombatEvents(app, ev); feedLifeFx(app, ev); feedNemesisFx(app, ev); feedDecorFx(app, ev); feedBody(app, ev); feedBodyFx(app, ev); feedDream(app, ev); feedWoundFx(app, ev); feedProgressFx(app, ev); feedWorldFx(app, ev); feedHeftFx(app, ev); feedBarFx(app, ev); feedWardFx(app, ev); feedNightFx(app, ev); feedStealthFx(app, ev); feedHomeFx(app, ev); feedPickFx(app, ev); feedHailFx(app, ev); feedSpatFx(app, ev); feedDress(app, ev); // VFX, physique, textes flottants, anim, audio
  feedFealtyFx(app, ev); // paliers et actes de fidélité (fealty_fx.js)
  feedElemFx(app, ev); feedWorkFx(app, ev); feedWayFx(app, ev); feedWorksFx(app, ev); feedTrainFx(app, ev); feedCareFx(app, ev); feedMineFx(app, ev); feedDrainFx(app, ev); // feu éteint, cendres, impact du travail (vfx_elem.js, assets v22.2)
  for (const e of ev) {
    if (e.t === 'hitstop') appState.hitstop = e.ms / 1000;
    else if (e.t === 'shake') appState.shake = e.k;
    else if (e.t === 'haptic') hapticTap(e.style);
    else if (e.t === 'death' && e.idx === s.playerIdx && !s.net) openSuccession(app, e); // mort définitive : la partie continue avec un des siens, ou un inconnu (ui_dynasty.js)
    else if (e.t === 'spawn') { const id = s.dv.getUint32(e.idx * 64, true), m = e.again && app.ctx.entityMeshes.get(id); if (m) { freeBody(m); app.ctx.entityMeshes.delete(id); } buildMeshes(app); } // place de bête reprise (cause_acts.bring) : peut-être une autre espèce, modèle refait
    else if (e.t === 'placed' || e.t === 'collapse' || e.t === 'camp_take' || e.t === 'bash' || e.t === 'hearth' || (e.t === 'fire_out' && e.camp) || e.t === 'ice') app.ctx.needsResync = true; // feu mort ou rallumé : cendres ou flammes (hearth.js) ; la glace prend ou rompt : on marche dessus ou dans le lit (gfx_terrain.js)
    else if (e.t === 'day') newDay(s); // nuit dormie au feu (camp.js)
    else if (e.t === 'milestone') { app.hud.toast.textContent = MILESTONES.fr[e.key] || e.key; app.hud.toast.classList.add('on'); setTimeout(() => app.hud.toast.classList.remove('on'), 2500); }
  }
}

const keep = (s, calm) => { stepAutosave.done(appState); return (appState.creating || appState.leaving || s.net ? Promise.resolve() : saveLocalTlv(s, calm === true)).catch(() => {}); }; keep.calm = (s) => keep(s, true); // création ou reprise ouverte, partie remplacée (import, effacement), île en ligne : la partie gardée reste intacte
const leave = async (job) => { appState.leaving = true; try { await job(); location.reload(); } catch (e) { appState.leaving = false; throw e; } };
const newDay = (s) => { simDay(s); keep(s); }; // nuit dormie au feu : même passage de jour que minuit (sim_core.js)
const simStep = (app) => { if (simTick(app.state) === 2) keep(app.state); stepIntro.tick(app); }; // un pas de 100 ms du cœur headless

function frame(t) {
  const app = appState;
  if (!app.running) return;
  requestAnimationFrame(frame); if (app.ctx && app.ctx.pace && t - app.last < 25) return; // 30 images régulières (gfx_pace.js)
  const w0 = performance.now(); let dt = Math.min(0.05, (t - app.last) / 1000 || 0); app.last = t;
  app.tk = 1; if (app.fast) { if (!app.state.combat) app.fast = false; else if (!myTurn(app)) dt = Math.min(0.05, dt * 2.5); } // « Accélérer » : le tour des autres passe plus vite, jusqu'à la fin du combat
  if (app.slow > 0) { app.slow -= dt; dt *= app.tk = 0.3; } // ralenti du coup décisif (hit_mark.js)
  const hs = app.still ? 1 : dt; // l'arrêt sur le coup garde son temps : souffle retenu, il gèlerait l'écran des secondes
  if (app.still) dt = 0; else if (app.bk < 1 && !app.dead) dt *= app.bk; if (app.ctx) app.ctx.bk = app.dead ? 1 : app.bk || 1; // le monde retient son souffle pendant qu'on lit les corps (sf_flow.js) ; la caméra garde son temps ; app.still : image figée (captures)
  if (app.gpuPaused && !app.isle) return; // île ouverte : le monde continue sous la fenêtre (online_play.js)
  stepWake(app, dt); // paupières (wake_view.js)
  if (app.hitstop > 0) { app.hitstop -= hs; return; } // TactileJuice hitstop 40 ms
  const s = app.state;
  s.idleIn = (t - app.touchT) / 1000; // secondes sans toucher l'écran : au-delà de 45, les compagnons montent le camp (camp_set.js)
  if (!app.dead && !(app.creating && app.creating.hold)) { app.acc += dt; app.ticked = app.acc >= 0.1; if (app.ctx) app.ctx.ticked = app.ticked; while (app.acc >= 0.1) { app.acc -= 0.1; simStep(app); } } // héros mort : le monde retient son souffle le temps de choisir qui continue
  onEvents(app); if (app.gpuPaused) return netPlay.step(app);
  if (app.dead) app.move = null; else if (app.creating) stepIntro(app, dt); else { stepMoveInput(app, dt); stepCombatFlow(app, dt); stepTapAct(app, dt); stepWayFx(app, dt); stepWorksFx(app, dt); stepTrainFx(app, dt); stepCareFx(app, dt); } // joystick / manette / clavier + détection + action contextuelle
  stepBodyFx(app, dt); stepWoundFx(app, dt); // sol qui brûle, mots flottants du corps (combat_fx.js) ; sang, bandages, cicatrices à l'écran (gfx_wounds.js)
  const p = getNpc(s, s.playerIdx, N), ctx = app.ctx;
  renderFrame.world(ctx, s, p, dt, s.settings.shake === false ? 0 : app.shake); app.shake *= 0.85; // caméra cinématique, lumière Z1-Z5, météo
  syncChunks(ctx, s.grid, stepTwin.x(s, p), p.gridY); // au fond d'une mine, le pays du dessus reste chargé (gfx_twin.js)
  renderFrame(ctx, getRenderSnapshot(s), dt, s); stepReap(app, dt); stepAutosave(app, dt, p, keep.calm); // corps lointains rendus (body_reap.js) ; partie écrite toutes les deux minutes (autosave.js)
  if ((app.lod += dt) > 2 && app.worker && !app.lodBusy) { app.lod = 0; app.lodBusy = true; const buf = s.npcBuf.slice(0), an = stepNpcRoutines.anchors(s).buffer; app.worker.postMessage({ cmd: 'stepOffscreenLod1', npcBuf: buf, count: s.npcCount, seed: s.seed, tick: s.tick, px: p.gridX, py: p.gridY, anchors: an }, [buf, an]); }
  if (app.isle) netPlay.step(app); hudView(app, p); stepLessons(app, dt); // les gestes appris un à un (lessons.js)
  stepPerf.work(ctx, performance.now() - w0);
}

function hudView(app, p) { // par image, sans allocation : VIEW et PARTY sont réutilisés, l'escouade est relue 5 fois par seconde
  const s = app.state, cb = s.combat, V = VIEW, me = PARTY[0], turn = app.hudN = (app.hudN + 1) % 12; if (!cb && !(turn & 1)) return; // hors combat, une image sur deux suffit à l'œil
  me.name = openWindow.heroName(p, s); me.hp = p.hp; me.maxHp = p.maxHp; me.selected = true;
  V.s = s; V.day = s.day; V.minute = s.minute; V.weather = WEATHER[s.weather]; V.bearing = -((app.ctx && app.ctx.rotA) || 0); V.noise = (p.fatigue >> 6) + (cb ? 2 : 0); V.inCombat = !!cb;
  V.ap = cb ? cb.ap[cb.slots.indexOf(s.playerIdx)] : 10; V.hint = s.tick < app.hintT ? app.hint : '';
  V.actions = cb ? combatActions(app) : IDLE; V.plan = cb ? combatActions.plan(app) : null; V.undo = !!(cb && ((V.plan && V.plan.goal) || (cb.undo && cb.undo.idx === s.playerIdx))); V.mine = !cb || myTurn(app); V.fast = !!app.fast; // tous les gestes du tour (ui_tactics.js) ; ui_thumb n'en montre que quatre
  if (turn === 1) { // 5 fois par seconde : recrues dans l'équipe + badge d'ordre, le seul indice du jeu à la première interaction (hints.js)
    updateSquadHud(app, PARTY);
    if (app.talkIdx >= 0) app.acted = 1;
    const k = !app.tapAct && !s.combat && !(app.dlg && app.dlg.src) && !(app.ctx.cine && app.ctx.cine.on) && firstHint(s, app.acted); if (k) { app.hint = k; app.hintT = s.tick + 90; }
  }
  updateHud(app.hud, V);
}
const IDLE = [{ key: 'map', label: 'Carte', ap: 0 }, { key: 'craft', label: 'Atelier', ap: 0 }, { key: 'book', label: 'Livre', ap: 0 }], WEATHER = ['☀', '🌫', '🌧', '⛈', '❄'];

export function pauseGpuForMenu(on) { appState.gpuPaused = !!on; if (!on) appState.last = performance.now(); return appState.gpuPaused; }

const awayOf = (s) => { const t = s.settings.napAt; delete s.settings.napAt; return t ? (Date.now() - t) / 1000 : 0; }; // secondes passées hors du jeu (téléphone verrouillé, partie quittée)
export async function resumeFromSleep() {
  if (appState.state && !appState.dead && !appState.creating && !appState.state.net) { const away = awayOf(appState.state); wakeUp(appState.state); campResume(appState.state, away); } // le héros et les siens se relèvent là où ils se sont endormis : 3 s de grâce (rest.js) ; absent longtemps : le camp est monté (camp_set.js)
  appState.touchT = performance.now();
  unlockAudio.wake(); // sans l'attendre : hors d'un geste, l'iPhone ne rend jamais la main (le prochain toucher le relance, native_bridge.js)
  if (appState.ctx) appState.ctx.needsResync = true;
  appState.last = performance.now();
  return true;
}

export async function startGame(mode = 'new', hero = null, born = null) { // born : le monde neuf, déjà demandé pendant la chute du rêve
  const app = appState, net = mode === 'net', fresh = !net && mode !== 'resume', s = net ? await netPlay.world() : fresh ? await (born || makeWorld(townCell.seed, hero)) : await loadLocalTlv(); // graine : celle dont les bourgs sont nés (boot.js l'a tirée avant le chargement) ; seule source d'aléa, puis Mulberry32
  if (!s) throw new Error('Sauvegarde illisible'); // jamais de monde neuf à la place d'une reprise (l'autosauvegarde écraserait la partie)
  if (!fresh && !net) { installCollide(s, getCell); installSim(s); netPlay.sweep(s); } // décor solide + êtres vivants + coins (collide.js), puis les règles (sim_core.js) ; un monde neuf arrive avec les siennes (world_gen.js)
  s.handlers.act = (st, it) => execAction(st, it.idx, it.act);
  app.state = s; Object.assign(s.settings, app.prefs); s.settings.souffle ??= true; sfKey.app = app; // les réglages de l'appareil suivent le joueur d'une partie à l'autre (prefs.js)
  openStage(s.settings); app.ctx.onLost = () => keep(app.state); wireGameAudio(app); // Web Audio spatialisé + stems
  app.hud = initHud($('hud'), {
    onMenu: () => openWindow(app, 'sheet'), onUndo: () => dropAim(app) || undoMove(s), onEndTurn: () => s.combat && myTurn(app) && (sfKey(app, 'wait') || endTurn(s)),
    onAction: (k) => { if (sfKey(app, k)) return true; const g = k !== 'fast' && dropAim(app); return k === 'go' ? g && combatMoveTo(app, g.x, g.y) : /^(inv|map|craft|book|quests|sheet|kin|sys)$/.test(k) ? openWindow(app, k) : k === 'attack' ? doAttack(app) : k === 'aim' ? doAttack(app, true) : k === 'use' ? doUse(app) : k === 'fast' ? (app.fast = !app.fast) : k === 'wait' ? s.combat && myTurn(app) && endTurn(s) : doTactic(app, k); },
    onPosture: (p) => setNpc(s, s.playerIdx, { posture: p }), onOrders: () => net || openSquad(app), onDrawer: () => net || openSquad(app, false),
    onSelectMember: (i) => (i && !net ? squadSelect(app, i) : openWindow(app, 'sheet'))
  });
  setTouchOffset(app.hud, s.settings.touchOffset ?? 36); applySettings(app); // lecture du monde (Diorama / Guidé), son, vibrations (ui_system.js)
  Object.assign(app, { pauseGpuForMenu, legacySound: (k) => resolveSoundAsset(k)(), setQuality: (q) => { app.ctx.want = q; setQualityTier(app.ctx, q); }, setTouchOffset: (v) => setTouchOffset(app.hud, v),
    exportSave: () => exportSaveFile(s), importSave: async (f) => { const st = await importSaveFile(f); if (st) { st.saveSeq = Math.max(st.saveSeq | 0, s.saveSeq | 0); await leave(() => saveLocalTlv(st)); } }, // au numéro suivant, et la partie en cours ne s'écrit plus par-dessus
    reset: () => leave(resetCampaign), deleteAccount: () => deleteCloudAccount(s.settings.bridgeUrl) });
  if (!net) try {
    app.worker = new Worker(new URL('./sim_worker.js', import.meta.url), { type: 'module' });
    app.worker.onmessage = (e) => { // SingleWriterBoundary : seul le thread principal écrit
      app.lodBusy = false;
      if (e.data.cmd !== 'stepOffscreenLod1') return;
      const d = new Int16Array(e.data.deltas);
      for (let i = 0; i < e.data.n; i++) { const o = i * 6, n = getNpc(s, d[o], N); if (n.bitFlags & (FL.COMBAT | FL.PLAYER) || n.gridX > 1024 || d[o] === app.talkIdx || (s.ext[d[o]] && s.ext[d[o]].follow)) continue; const mv = (d[o + 1] || d[o + 2]) && !s.blocked(n.gridX + d[o + 1], n.gridY + d[o + 2], d[o]); setNpc(s, d[o], { gridX: n.gridX + (mv ? d[o + 1] : 0), gridY: n.gridY + (mv ? d[o + 2] : 0) }); } // besoins : body.js / needs.js seuls (le Worker ajoutait ~30 de faim par heure aux PNJ lointains)
    };
  } catch (e) { app.worker = null; }
  if (fresh) introStart(app); const how = fresh || net ? '' : openRest(s, awayOf(s)); // il est couché là où il s'éveille (intro.js) ; ou bien les siens et lui dorment où on les a laissés, ou le combat est figé à son tour (rest_open.js)
  buildMeshes(app); app.buildMeshes = () => buildMeshes(app); if (fresh) introStart.lie(app);
  { const p = getNpc(s, s.playerIdx, N); renderFrame.world(app.ctx, s, p, 1 / 60, 0); syncChunks(app.ctx, s.grid, stepTwin.x(s, p), p.gridY); await closeEyes.ready(app); } // lumière, ciel, terrain, puis les programmes compilés ensemble (wake_view.js)
  if (net) netPlay.start(app); closeEyes(app, fresh ? { pm: heroMesh(app), then: () => { introEnd(app); keep(s); } } : { soft: true }); // monde neuf : ses yeux s'ouvrent, il se relève, et la partie s'écrit ; reprise : le noir se lève (wake_view.js)
  if (how === 'dead') openSuccession(app, null); // partie quittée devant l'écran de succession
  else if (how) introStart.rest(app, how);
  revealFog(s, getNpc(s, s.playerIdx, N).gridX, getNpc(s, s.playerIdx, N).gridY, 10);
  app.ctx.canvas.addEventListener('pointerup', (ev) => { if (!app.creating) handleTap(app, ev); }); // création ou reprise ouverte : le monde se regarde, on n'y agit pas
  initAnatomyPress(app, pickAt); // appui long sur un ennemi : viser un membre
  const sleepSave = () => { savePrefs(s.settings); if (!appState.creating && !net) { dozeOff(s); s.settings.napAt = Date.now(); } return keep(s); }; // quitter le jeu endort le groupe sur place (rest.js) ; création ouverte : rien n'est écrit
  window.addEventListener('pagehide', sleepSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sleepSave(); else resumeFromSleep(); });
  app.running = true; app.last = app.touchT = performance.now();
  for (const k of ['pointerdown', 'keydown']) window.addEventListener(k, () => { app.touchT = performance.now(); }, { capture: true, passive: true }); // le joueur a-t-il lâché l'écran ? (s.idleIn, lu par npc_wait)
  requestAnimationFrame(frame);
  return s;
}

const openStage = (set) => { const app = appState; if (!app.ctx) { app.ctx = initRenderer($('game'), { tier: set.auto ?? set.tier, want: set.tier }); bindContextRecovery(app.ctx); } return app.ctx; }; // un seul moteur : le rêve l'ouvre, le monde le garde
const heroMesh = (app) => app.ctx.entityMeshes.get(getNpc(app.state, app.state.playerIdx, N).entityId);
function openRestMenu(app) { // reprise : trois mots sur les dormeurs (ui_rest.js)
  if (!app.creating) return null;
  return restMenu({ friend: () => bootSeed.again('friend'), settings: () => openWindow(app, 'sys'), again: () => bootSeed.again(), resume: () => { introEnd.rest(app); if (riseUp(app.state)) { playWakeUp(heroMesh(app)); resolveSoundAsset('wake')(); } } }); // ils se relèvent sous nos yeux, 3 s de grâce ; en combat : on reprend au même tour
}

async function boot() {
  crashGuard(); unlockAudio.arm(); // le son naît au premier geste et repart à chaque geste s'il s'est tu (iPhone : appel, autre appli)
  const w = $('welcome');
  if (!w) return;
  let n = 0, t0 = 0; const ds = [], tick = (t) => { if (t0) ds.push(t - t0); t0 = t; if (++n < 24) requestAnimationFrame(tick); else createPerfMonitor.hz = 1000 / ds.sort((a, b) => a - b)[ds.length >> 1]; };
  requestAnimationFrame(tick); // cadence réelle de l'écran, mesurée sur le titre : 30 = mode économie d'énergie (gfx_perf.js)
  const net = !!globalThis.ENCHANTIA_NET, has = net ? null : await loadLocalTlv().catch(() => null), again = !!globalThis.ENCHANTIA_NEW; // again : monde neuf redemandé, la page vient d'être rechargée (boot.js)
  if ((appState.prefs = readPrefs(has && has.settings)).sound === false) unlockAudio.off = true; // son du jeu coupé : aucun contexte audio, la musique du téléphone continue
  appState.ver = ($('ver') || {}).textContent; if (!net) (has && !again ? makeWorld.graph : makeWorld.warm)(townCell.seed); // pendant le titre, le Worker apprend les règles, ou bâtit le graphe des zones de la partie gardée (world_gen.js)
  const sound = async () => { if (!unlockAudio.off) await Promise.race([unlock(), new Promise((r) => setTimeout(r, again || net ? 300 : 1500))]); requestPersistentStorage(); lockLandscape(); hapticTap(); }; // la partie n'attend jamais le son : sans geste (rechargement, appel en cours), il naît au toucher suivant
  appState.intro = openTitle(w, { net, resume: !!has, stale: !has && !net && await loadLocalTlv.stale().catch(() => false), rest: () => openRestMenu(appState), again: () => bootSeed.again(), join: netPlay.knock, friend: again && globalThis.ENCHANTIA_NEW === 'friend', code: netPlay.memo().code, // titre -> rêve (ui_dream.js) -> réveil dans le monde ; ou titre -> reprise
    dream: async () => { if (has && has.seed === townCell.seed && bootSeed.again()) return new Promise(() => {}); await sound(); return openDream(openStage(appState.prefs)); }, // les bourgs chargés sont ceux de la partie gardée : un autre monde demande une autre graine
    bear: (hero) => makeWorld(townCell.seed, hero), // le monde naît dans le Worker pendant qu'il tombe
    begin: async (hero, born) => { const s = await startGame('new', hero, born); if (has) s.saveSeq = has.saveSeq; return s; }, // la suite des sauvegardes continue : sinon l'ancienne partie, au numéro plus haut, reviendrait au prochain lancement
    start: async (mode = 'resume') => { await sound(); return startGame(mode); } }); // la partie gardée, ou l'île d'un ami
  if (bootSeed.ready) bootSeed.ready(); // titre armé : boot.js retire sa ligne d'état et ses secours (un boot.js d'avant ne l'a pas)
  if (again) $('create').click(); // pas de geste : le son attend le premier toucher (unlockAudio.arm)
}
if (typeof document !== 'undefined' && !globalThis.__ENCHANTIA_TEST__) boot().catch((e) => bootSeed.fail && bootSeed.fail(e)); // une panne avant le titre se voit (boot.js)
