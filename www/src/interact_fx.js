// www/src/interact_fx.js — Lisibilité des interactions : props animés (coffre qui s'ouvre, porte sur gonds ; objets au sol : gfx_ground.js),
// anneau de surbrillance + étiquette flottante cliquable sur la cible, joueur et PNJ qui se font face, clips (talk, loot_chest, sit_ground).
import * as THREE from '../vendor/three.module.min.js';
import { getNpc } from './state.js';
import { getAssetSync } from './asset_manifest.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { spawnFloatingText } from './vfx_text.js';
import { interact } from './gameplay.js';
import { seedStarterLoot, useWorldObject } from './interact.js';
import { openDialog, closeDialog, stepDialog } from './ui_dialog.js'; import { greetTalk } from './ui_greet.js';
import { hapticTap, resolveSoundAsset } from './native_bridge.js';
import { faceToward, groundSmooth } from './loco.js'; import { playGesture } from './anim_live.js';
import { fireMenu } from './interact_env.js'; import { findWellAction } from './well_use.js';
import { fadeTransition } from './gfx_camera.js'; import { useAct } from './obj_use.js'; import { showUse } from './use_fx.js';
import { gainLoot } from './loot.js'; import { liveGhosts } from './ghosts.js'; import { ghostName } from './ghost_talk.js';
import { pileAt, stripCorpse, lookOf } from './ground.js'; import { stepGroundGfx, groundSpot, holdGround } from './gfx_ground.js';
import { plateOf, sideClass } from './ui_plate.js';
import { openLootWindow, stepLootWindow } from './ui_loot.js'; import { beastName } from './herd.js'; import { petOwner } from './npc_tame.js'; import { BUILT } from './thing_at.js'; import { useRoom } from './room_use.js'; import { openWindow } from './ui_menus.js'; import { openBoard } from './ui_board.js';
import { stepTalkBody } from './body_fx.js'; import { pickTry } from './pick_fx.js'; import { workTry } from './hero_work_fx.js'; import { wayRun } from './way_fx.js'; import { doAttack } from './ui_attack.js'; import { stairFx } from './stairs_fx.js'; import { mineFx } from './mine_fx.js'; import { findStair } from './stairs.js';

const N = {}, P = {}, PROP = { chest: 'int_chest', door_wood: 'prop_door_wood', grave: 'tombstone_01' }, FAR = 22;
const COL = { use: 0xf0c060, board: 0xe8c890, attack: 0xff5a3a, butcher: 0xd08a5a, talk: 0x8ec8ff, pickup: 0x9be07a, chest: 0xf0c060, door: 0xf0c060, rest: 0xffa040, nap: 0x8ea8d8, grave: 0xb8b0a0, search: 0xf0c060, room: 0xf0c060, env: 0x9be07a, well: 0x8ec8ff, beast: 0xc8a0ff, sign: 0xe8d8a8, halt: 0xff8a3a, store: 0xd8a860, site: 0xf0c060, way: 0xf0c060 };
const ICON = { sit: '🪑', seat: '🪑', sleep: '☾', look: '🔍', take: '✋', warm: '🔥', up: '🪑', board: '📜', attack: '⚔', butcher: '🔪', talk: '💬', pickup: '✋', chest: '🗝', door: '🚪', rest: '🔥', search: '🔍', env: '🌿', beast: '🐾', water: '💧', well: '💧', tree: '🪓', ore: '⛏', rock: '⛏', feed: '🍖', observe: '👁', sign: '🪧', spoor: '🐾', tracks: '🐾', bed: '🛏', nap: '☾', grave: '✝', hearth: '🔥', bar: '🍺', altar: '🕯', forge: '⚒', alch: '⚗', halt: '❗', pick: '🗝', store: '🪵', site: '🔨', way: '⛏', stup: '⬆', stdn: '⬇', fray: '✋' };
const MINE = { in: '⛏', out: '☀', down: '⬇', up: '⬆' }, icoOf = (it) => (it.kind === 'mine' ? MINE[it.sub] : ICON[it.sub] || ICON[it.kind]) || '';
const CLIP = { knock: 'post_notice', chop: 'forge_hammer', mine: 'forge_hammer', shore: 'forge_hammer', dig_in: 'forge_hammer', drink: 'drink_potion', rest: 'sit_ground', sleep: 'wake', shoo: 'war_cry', site: 'forge_hammer', store: 'loot_chest', take: 'loot_chest', attack: '', ko: 'punch_r', kill: 'stab' }; // coup silencieux (takedown.js)
const CSS = `.ia-tag{position:fixed;left:0;top:0;z-index:20;pointer-events:auto;display:none;white-space:nowrap;padding:4px 10px 4px 6px;border-radius:14px;
border:1px solid #c9873a;background:linear-gradient(#2a2016e6,#140f0ae6);color:#f3e2c0;font:13px Georgia,serif;box-shadow:0 2px 10px #000b;will-change:transform}
.ia-tag b{display:inline-block;min-width:20px;height:20px;line-height:20px;text-align:center;border-radius:10px;background:#c9873a;color:#1a130c;margin-right:6px;font:bold 12px system-ui}
.ia-tag i{font-style:normal;color:#f0c060;margin-right:5px}@media (hover:none){.ia-tag b{display:none}}.ia-tag{font-size:12px;padding:3px 10px;opacity:.92}
.joy-act[data-k]::before{content:attr(data-i);margin-right:6px}.joy-act[data-k=attack]{border-color:#ff5a3a;box-shadow:0 0 12px rgba(255,90,58,.5)}`;
const _v = new THREE.Vector3();
const yawTo = (a, x, z) => Math.atan2(x - a.position.x, z - a.position.z);
const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function setup(app) {
  if (app.ia) return app.ia;
  const ctx = app.ctx, s = app.state;
  const mk = (r0, r1, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0c060, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 6; m.visible = false; m.layers.set(5); ctx.scene.add(m); return m; };
  const I = app.ia = { props: new Map(), ring: mk(0.62, 0.78, 0.8), halo: mk(0.2, 0.62, 0.18), t: 0, sync: 0, face: [], key: '', tag: null, it: null };
  ctx.structSkip = (sidx) => { const st = app.state.structures[sidx - 1]; return !!(st && (PROP[st.kind] || BUILT[st.kind]) && !st.broken); }; // plus de cubes : vrais props
  if (seedStarterLoot(s)) ctx.needsResync = true;
  if (typeof document !== 'undefined') {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    I.tag = document.createElement('button'); I.tag.className = 'ia-tag'; document.body.appendChild(I.tag);
    I.tag.addEventListener('pointerup', (e) => { e.stopPropagation(); const m = actInteract(app, I.it); if (m && app.hud && app.hud.toast) toast(app, m); });
  }
  return I;
}

function toast(app, msg) { const t = app.hud.toast; t.textContent = msg; t.classList.add('on'); clearTimeout(app.ia.tt); app.ia.tt = setTimeout(() => t.classList.remove('on'), 3200); }

const UP = new THREE.Vector3(0, 1, 0), vN = new THREE.Vector3();
function tilt(hm, r, y) { const x = r.position.x, z = r.position.z, g = hm && groundSmooth(hm, x, z), e = 0.5; if (!Number.isFinite(g) || Math.abs(g - y) > 0.15) { r.quaternion.identity(); return; } vN.set(groundSmooth(hm, x - e, z) - groundSmooth(hm, x + e, z), 2 * e, groundSmooth(hm, x, z - e) - groundSmooth(hm, x, z + e)).normalize(); r.quaternion.setFromUnitVectors(UP, vN); } // posé sur le relief seulement (pas sur un plancher)
function groundY(ctx, x, y) { const h = ctx.hmap && groundSmooth.cell(ctx.hmap, x, y); return Number.isFinite(h) ? h : 0.1; }

function syncProps(app, p) {
  const ctx = app.ctx, s = app.state, I = app.ia, seen = new Set();
  for (let i = 0; i < s.structures.length; i++) {
    const st = s.structures[i];
    if (st.broken || st.taken || !PROP[st.kind]) continue;
    if (Math.abs(st.x - p.gridX) > FAR || Math.abs(st.y - p.gridY) > FAR) continue;
    seen.add(st.uid);
    let o = I.props.get(st.uid);
    if (!o) {
      o = getAssetSync(PROP[st.kind]); if (!o) continue;
      const wallX = (getCellOcc(s, st.x - 1, st.y) || getCellOcc(s, st.x + 1, st.y));
      o.rotation.y = st.kind === 'door_wood' ? (wallX ? 0 : Math.PI / 2) : st.kind === 'chest' ? ((st.uid * 1.7) % 6.28) : 0;
      if (st.kind === 'door_wood') o.scale.set(1.95, 1.5, 1.95); else if (st.kind === 'chest') o.scale.setScalar(1.15);
      o.userData.st = st; o.userData.pivot = o.getObjectByName(st.kind === 'chest' ? 'Pivot_Lid' : 'Pivot_Hinge');
      ctx.scene.add(o); I.props.set(st.uid, o);
    }
    o.position.set(st.x * 2, groundY(ctx, st.x, st.y), st.y * 2);
  }
  for (const [uid, o] of I.props) if (!seen.has(uid)) { ctx.scene.remove(o); I.props.delete(uid); }
}
function getCellOcc(s, x, y) { const st = s.structures.find((m) => m.x === x && m.y === y && !m.broken); return !!st && /wall/.test(st.kind); }

function animProps(app, dt) {
  const I = app.ia;
  for (const o of I.props.values()) {
    const st = o.userData.st, pv = o.userData.pivot, k = Math.min(1, dt * 6);
    if (!pv) continue;
    const ax = st.kind === 'chest' ? 'x' : 'y', to = st.open ? (ax === 'x' ? -1.15 : -1.6) : 0, d = Math.min(dt, 0.05); // ressort : le couvercle dépasse puis retombe, la porte bat
    pv.userData.v = ((pv.userData.v || 0) + (to - pv.rotation[ax]) * (ax === 'x' ? 90 : 40) * d) * Math.max(0, 1 - (ax === 'x' ? 9 : 7) * d); pv.rotation[ax] += pv.userData.v * d;
    if (!!st.open !== o.userData.was) { if (o.userData.was !== undefined) { spawnParticles(app.ctx.vfx, 'dust', o.position.x, o.position.y + 0.5, o.position.z, 5, 0.5, 0.7); if (st.open && ax === 'x') spawnParticles(app.ctx.vfx, 'light', o.position.x, o.position.y + 0.7, o.position.z, 8, 0.35, 1.5, { size: 0.3 }); o.userData.pop = 1; } o.userData.was = !!st.open; }
    if (o.userData.pop > 0) { o.userData.pop = Math.max(0, o.userData.pop - dt * 3.5); const b = Math.sin(o.userData.pop * Math.PI) * 0.07, s0 = ax === 'x' ? 1.15 : 1; if (ax === 'x') o.scale.set(s0 * (1 + b), s0 * (1 - b), s0 * (1 + b)); } // le coffre tressaute
  }
}

function targetPos(app, it) { // position monde + hauteur de l'étiquette
  if (it.idx !== undefined && it.kind !== 'search') { const n = getNpc(app.state, it.idx, N), m = app.ctx.entityMeshes.get(n.entityId); if (m) return [m.position.x, m.position.y, m.position.z, plateOf.headY(m) - m.position.y + (it.top || 0)]; } // juste au-dessus de la tête (it.top : de celle du cavalier, steed.js)
  const o = it.sidx && app.ia.props.get((app.state.structures[it.sidx - 1] || {}).uid), g = !it.sidx && groundSpot(app, it.x, it.y); // objet au sol : là où il est posé
  if (g) return [g.x, g.y, g.z, it.kind === 'search' ? 1.1 : 0.9];
  return [it.x * 2, o ? o.position.y : groundY(app.ctx, it.x, it.y), it.y * 2, it.kind === 'door' || it.sub === 'door' ? 2.6 : it.kind === 'pickup' ? 1.2 : it.kind === 'well' ? it.top : 1.4]; // puits : au-dessus du toit (well_use.js)
}

function itName(app, it) {
  if (it.name) return it.name;
  if (it.idx === undefined) return '';
  const s = app.state, n = getNpc(s, it.idx, N);
  if (n.bitFlags & 65536) { const r = liveGhosts(s).get(it.idx); return r ? 'Spectre · ' + ghostName(s, r) : 'Spectre'; } // FLAGS.GHOST : un mort, pas un brigand
  if (n.bitFlags & 256 || n.bitFlags & 32768) { const b = beastName(n, s.ext[it.idx]), m = n.bitFlags & 256 ? petOwner(s, it.idx) : -1, pm = m >= 0 && plateOf(s, m); return m < 0 ? b : pm && pm.known ? b + ' de ' + pm.name : b + ' apprivoisé'; } // la bête d'un PNJ (npc_tame.js)
  const pl = plateOf(s, it.idx), who = pl && pl.known ? pl.name : ''; // un inconnu n'a pas de nom : on le découvre en lui parlant (kin_know.js)
  if (it.kind === 'search') return who ? 'Dépouille de ' + who : 'Dépouille';
  return it.kind === 'talk' ? who || openDialog.roleFr(s, it.idx) : openDialog.roleFr(s, it.idx);
}

// Exécute l'interaction avec mise en scène ; retourne le texte du toast ('' si dialogue ouvert / roue).
export function actInteract(app, it) {
  const s = app.state; if (!it || !s) return ''; app.acted = 1; // première interaction : l'indice (hints.js)
  const I = setup(app), p = getNpc(s, s.playerIdx, P), pm = app.ctx.entityMeshes.get(p.entityId), [x, , z] = targetPos(app, it);
  faceToward(pm, x, z); // tient tant que le héros ne repart pas (loco.js)
  hapticTap('light'); resolveSoundAsset('ui_tap')();
  if (it.kind === 'talk') { // il dort, refuse, ignore, sursaute, se méfie ou sourit avant de parler (ui_greet.js, disposition.js)
    if (app.onInteract) app.onInteract('talk', it);
    return greetTalk(app, it, pm, (nm) => { if (pm) I.face.push({ m: nm, x: pm.position.x, z: pm.position.z, t: 1.2 }); });
  }
  closeDialog(app);
  if (it.kind === 'rest' && !it.menu) it.menu = fireMenu(s, s.playerIdx, it); // feu visé au doigt : même menu que le bouton
  if (it.kind === 'well' && !it.menu && !it.opt) it = findWellAction.of(s, s.playerIdx, it.id) || it; // puits visé au doigt : son menu à l'arrivée (well_use.js)
  if (it.menu && it.menu.length > 1 && typeof document !== 'undefined') { // plusieurs gestes possibles : menu (Boire / Pêcher, Apprivoiser / Attaquer…)
    const at = it.idx !== undefined ? getNpc(s, it.idx, N) : null;
    openDialog.sheet(app, { title: itName(app, it) || it.label, sub: '', text: it.text || 'Que fais-tu ?', x: at ? at.gridX : it.x, y: at ? at.gridY : it.y, menu: it.menu,
      onPick: (k) => (k === 'talk' && it.kind === 'shadow' ? actInteract(app, { kind: 'talk', idx: it.idx, label: 'Parler', dist: 1 }) : run(app, Object.assign({}, it, { opt: k }), pm, x, z)) });
    return '';
  }
  return run(app, it, pm, x, z);
}

const LOOTY = { env: 1, butcher: 1, beast: 1 }; // récolte / dépeçage (+ feu ramassé, plat cuisiné) : le gain s'affiche dans la fenêtre de fouille ; objet au sol : pris d'un geste s'il est seul
const subOf = (m) => (m || '').replace(/^(Butin|Coffre) : .*$/, '').replace(/\+ [^(—]*/, '').replace(/[()—]|: *$/g, ' ').trim();

function run(app, it, pm, x, z) {
  const s = app.state, t0 = s.day * 1440 + s.minute, o = it.opt || (it.menu && it.menu[0] && it.menu[0].k) || it.kind, dom = typeof document !== 'undefined', ty = targetPos(app, it)[1];
  const clip = CLIP[o] ?? (it.kind === 'pickup' || it.kind === 'search' || it.kind === 'env' || it.kind === 'beast' || o.startsWith('cook') ? 'loot_chest' : '');
  if (o === 'attack' && it.kind === 'beast' && it.dist > 1) { doAttack(app, false, it.idx); return ''; } // bête à quelques pas : on court au contact, le coup part (ui_attack.js)
  const float = (got) => app.ctx.floatText && spawnFloatingText(app.ctx.floatText, 'xp', '+ ' + Object.keys(got).map((k) => got[k] + ' ' + useWorldObject.lootText({ [k]: 0 }).slice(2)).join(', '), x, 1.2, z);
  if (!s.combat && workTry(app, it, o, pm, x, ty, z)) return ''; // couper, miner : le moteur mène l'ouvrage coup par coup (hero_work_fx.js)
  if (it.kind === 'way') return wayRun(app, it); // sentier, route, parvis : le corps suit le front du chantier (way_fx.js)
  app.ia.sync = 0; app.ia.key = ''; if (app.onInteract) app.onInteract(o, it); // son du geste (audio_events.js)
  const st = it.kind === 'chest' && s.structures[(it.sidx | 0) - 1];
  if (dom && st && st.inv && Object.keys(st.inv).length && !s.combat) { // coffre : on voit le contenu avant de prendre
    st.open = true; s.events.push({ t: 'intent', type: 'chest', ok: true, tick: s.tick });
    openLootWindow(app, { title: 'Coffre', ref: st, x: st.x, y: st.y }, float); return '';
  }
  const pile = it.kind === 'search' ? stripCorpse(s, it.idx, itName(app, it)) : it.kind === 'pickup' ? pileAt(s, it.x, it.y) : null;
  if (dom && pile && !s.combat && lookOf(pile).units > 1) { // sac, tas, dépouille : on voit ce qu'il y a et on se sert ; ce qu'on laisse reste au sol
    const box = openLootWindow(app, { title: useWorldObject.pileName(pile), ref: pile, x: pile.x, y: pile.y }, float);
    if (pm) playGesture(app, pm, it, 'rummage', 'loot_chest', x, ty, z, { keep: () => app.lootUi.box === box }); // il va jusqu'au sac, met un genou à terre et y reste tant qu'il fouille (anim_live.js)
    return '';
  }
  if (dom && it.kind === 'board' && !it.opt) { openBoard(app, it.place); return ''; } // panneau d'affichage : les feuilles clouées (ui_board.js)
  if (pickTry(app, it, o)) return ''; // serrure fermée : le mini-jeu de crochetage, ou le refus dit (pick_fx.js)
  if (it.kind === 'use') return showUse(app, useAct(s, s.playerIdx, it, it.opt), t0); // s'asseoir, dormir, regarder dedans, prendre (obj_use.js, use_fx.js)
  if (it.kind === 'mine') return mineFx(app, it); // entrer dans la mine, en sortir, l'échelle (mine_fx.js)
  if (it.kind === 'room' && !it.staged) return roomRun(app, it, pm, x, z, float);
  let msg, items = null; const nm = itName(app, it) || it.label; // dit avant le geste : une bête dépecée n'a plus de fiche
  const held = pm && it.kind === 'pickup' ? holdGround(app, it.x, it.y) : null; // pris dans le sac tout de suite, mais visible au sol jusqu'à ce que la main y soit
  if (dom && (LOOTY[it.kind] || o === 'take' || o.startsWith('cook'))) { const g = gainLoot(s, s.playerIdx, () => interact(s, app.hud, it)); msg = g.res; items = g.items; }
  else msg = interact(s, app.hud, it);
  if ((o === 'sleep' || o === 'doze') && s.day * 1440 + s.minute !== t0) fadeTransition(() => { app.ctx.needsResync = true; }, '#000', 900); // nuit au feu : fondu au noir
  const got = items && Object.keys(items).length, say = !got && msg && /^(\+|Coffre : )/.test(msg) && app.ctx.floatText ? () => spawnFloatingText(app.ctx.floatText, 'xp', msg.replace(/^Coffre : /, '+ ').split(' (')[0].split(' — ')[0], x, 1.2, z) : null;
  const touch = held ? () => { held(); if (say) say(); } : say; // objet au sol : il quitte le sol et le gain s'affiche quand la main le prend
  const played = pm && playGesture(app, pm, it, o, clip, x, ty, z, held ? { touch } : null); // le pas vers la chose, le geste, la main sur la cible (anim_live.js)
  if (touch && !(held && played)) touch();
  if (got) {
    const at = it.idx !== undefined ? getNpc(s, it.idx, N) : null;
    openLootWindow(app, { title: it.kind === 'butcher' ? 'Dépouille · ' + nm : nm, sub: subOf(msg), items, x: at ? at.gridX : it.x, y: at ? at.gridY : it.y, live: it.kind === 'env' && /^(tree|rock|ore)$/.test(it.sub) }, float); // bois, pierre, minerai : au sol dès l'abattage
    return '';
  }
  return msg;
}

function roomRun(app, it, pm, x, z, float) { // maison : coffre -> fenêtre de fouille, forge -> Atelier, le reste suit la mise en scène commune
  if (findStair.is(it)) return stairFx(app, it, it.opt); // monter, descendre (stairs_fx.js)
  const s = app.state, r = /^(chest|forge|alch)$/.test(it.sub) ? useRoom(s, s.playerIdx, it, it.opt) : null;
  if (r && r.box && typeof document !== 'undefined') { if (pm) playAction(pm, 'loot_chest'); openLootWindow(app, { title: 'Coffre', ref: r.box, x: it.x, y: it.y }, float); return ''; }
  if (r && r.win && typeof document !== 'undefined') openWindow(app, r.win);
  if (it.sub === 'bed' || it.sub === 'seat') { const t0 = s.day * 1440 + s.minute; return showUse(app, useRoom(s, s.playerIdx, it, it.opt || (it.sub === 'bed' ? 'sleep' : '')), t0); } // dormir, sieste, s'allonger, s'asseoir : comme sur un banc (use_fx.js)
  if (r) return r.box ? 'Coffre : ' + useWorldObject.lootText(r.box.inv) : r.text;
  return run(app, Object.assign({}, it, { staged: 1, opt: it.opt || (it.sub === 'hearth' ? 'rest' : it.sub) }), pm, x, z);
}

// Par frame (appelé par input_move) : props, surbrillance de la cible courante, étiquette, regards, dialogue.
export function stepInteractFx(app, dt, it) {
  if (!app.ctx || !app.state) return;
  const I = setup(app), s = app.state, ctx = app.ctx, p = getNpc(s, s.playerIdx, P);
  I.t += dt;
  if ((I.sync -= dt) <= 0) { I.sync = 0.5; syncProps(app, p); }
  animProps(app, dt); stepGroundGfx(app, dt);
  for (let i = I.face.length - 1; i >= 0; i--) { const f = I.face[i]; f.m.rotation.y = lerpAng(f.m.rotation.y, yawTo(f.m, f.x, f.z), Math.min(1, dt * 10)); if ((f.t -= dt) <= 0) I.face.splice(i, 1); }
  stepLootWindow(app);
  const talking = stepDialog(app, dt);
  stepTalkBody(app, dt, talking); // il fait face au héros et parle avec le corps ; le héros l'écoute (body_fx.js)
  I.it = talking || s.combat ? null : it;
  if (ctx.barks) { ctx.barks.s = s; ctx.barks.tg = I.it && I.it.idx !== undefined ? I.it.idx : -1; } // bulles : le prénom de la cible est déjà sur l'étiquette
  if (talking && app.joy && app.joy.act) app.joy.act.hidden = true; // le dialogue porte déjà les choix
  const on = !!I.it, hr = typeof document !== 'undefined' && document.getElementById('hud'), photo = !!(hr && hr.classList.contains('photo'));
  I.ring.visible = I.halo.visible = on && !photo;
  if (I.tag) I.tag.style.display = on && !photo ? 'block' : 'none';
  if (!on) return;
  const [x, y, z, h] = targetPos(app, I.it), pulse = 1 + Math.sin(I.t * 5) * 0.06, col = COL[I.it.kind] || 0xf0c060;
  for (const r of [I.ring, I.halo]) { r.position.x += (x - r.position.x) * Math.min(1, dt * 14); r.position.z += (z - r.position.z) * Math.min(1, dt * 14); r.position.y = y + 0.06; r.material.color.setHex(col); }
  tilt(ctx.hmap, I.ring, y); I.halo.quaternion.copy(I.ring.quaternion); // l'anneau épouse la pente : rien sous le sol (sinon 15 cm enfouis sur une pente de 20 %)
  I.ring.scale.setScalar(pulse); I.halo.material.opacity = 0.14 + Math.sin(I.t * 5) * 0.06;
  const pl = (I.it.kind === 'talk' || I.it.kind === 'attack') && I.it.idx !== undefined ? plateOf(s, I.it.idx) : null, ic = icoOf(I.it);
  const key = I.it.kind + (I.it.idx ?? I.it.sidx ?? I.it.x + ',' + I.it.y) + I.it.label + (I.it.sidx ? '' : I.it.name) + (pl ? pl.lv + ':' + pl.side : '');
  if (I.tag && key !== I.key) {
    I.key = key; const nm = itName(app, I.it);
    I.tag.className = pl ? 'ia-tag np ' + (pl.known ? sideClass(pl.side) : 'unk') : I.it.idx !== undefined ? 'ia-tag be' : 'ia-tag'; // un habitant : son prénom, sans cadre ; inconnu : l'icône seule
    I.tag.innerHTML = pl ? (pl.known ? `<span>${pl.name}</span>` : `<i>${ic}</i>`) : `<b>E</b><i>${ic}</i>${nm || I.it.label}`; // le verbe est sur le bouton d'action (pas de doublon)
  }
  if (I.tag) {
    _v.set(x, y + h, z).project(ctx.camera);
    const w = ctx.canvas.clientWidth, hh = ctx.canvas.clientHeight;
    I.tag.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * w) | 0}px,${((-_v.y * 0.5 + 0.5) * hh) | 0}px,0) translate(-50%,-100%)`;
  }
  if (app.joy && app.joy.act) { app.joy.act.dataset.k = I.it.kind; app.joy.act.dataset.i = icoOf(I.it); }
}
