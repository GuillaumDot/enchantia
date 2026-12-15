// www/src/ui_tactics.js — Le terrain rendu utilisable au toucher pendant le combat : arc d'actions contextuel (Attaquer, Pousser,
// Parade, Pierre, Soigner / Garrot sur soi ou un allié voisin, Utiliser, Porte), boutons grisés quand le geste est impossible, et cases
// atteignables peintes au sol pendant le tour du joueur (bleu : on peut y aller ; orange : au contact d'un ennemi ; vert : à couvert).
// Une seule passe de dessin (InstancedMesh), recalcul 4 fois par seconde. Les gestes passent par la file du rythme de combat (app.cflow).
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc } from './state.js';
import { getCell, getCover } from './grid.js';
import { previewAction, resolveDoorAction } from './combat.js';
import { reachable } from './combat_ai.js';
import { guarding, ENV } from './combat_env.js';

const C = MATH_CAPS, FL = C.FLAGS, P = {}, N = {}, MAXT = 96, _m = new THREE.Matrix4(), _c = new THREE.Color();
const svg = (d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E${d}%3C/svg%3E")`;
const ICO = {
  shove: svg("%3Cpath d='M5 19h21v-9l17 14-17 14v-9H5z' fill='%23e8d2a0' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E"),
  throw: svg("%3Cpath d='M9 30l6-13 12-5 11 8 2 11-9 7-15-1z' fill='%23b9ac98' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M17 22l8-4M30 33l5-4' stroke='%23efe6d6' stroke-width='2' stroke-linecap='round'/%3E"),
  door: svg("%3Cpath d='M12 43V7h24v36z' fill='%238a5a30' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M17 12h14v11H17zM17 28h14v10H17z' fill='none' stroke='%235a3a1c' stroke-width='2'/%3E%3Ccircle cx='31.5' cy='26' r='2.4' fill='%23e8d2a0'/%3E")
};
const WHY = { range: 'Trop loin', sight: 'Un obstacle vous sépare', ap: 'Pas assez de PA', target: 'Aucune cible', stone: 'Pas de pierre ici : il faut un sol de roche, de terre ou de route', done: 'Déjà en garde' };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t || !msg) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.tacT); app.tacT = setTimeout(() => t.classList.remove('on'), 2200); };
const foe = (n, e) => !(e && (e.follow || e.tamed)) && (n.faction >= 2 || (n.bitFlags & (FL.HOSTILE | FL.BEAST)) !== 0); // jamais une recrue ni une bête apprivoisée

function tac(app) { return app.tac || (app.tac = { list: [], t: 0, mesh: null, on: false, care: null, door: null, tg: -1 }); }

// Cible des gestes : l'ennemi visé au tap, sinon le plus proche.
export function tacticTarget(app) {
  const s = app.state, cb = s.combat, aim = app.cflow ? app.cflow.aim : -1; if (!cb) return -1;
  if (aim >= 0 && aim !== s.playerIdx && getNpc(s, aim, N).bitFlags & FL.ALIVE && foe(N, s.ext[aim])) return aim;
  const p = getNpc(s, s.playerIdx, P); let best = -1, bd = 1e9;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (i === s.playerIdx) continue; const n = getNpc(s, i, N);
    if (n.bitFlags & FL.ALIVE && foe(n, s.ext[i]) && cheb(n, p) < bd) { bd = cheb(n, p); best = i; }
  }
  return best;
}

// Qui panser : l'allié visé s'il est voisin, sinon soi, sinon un allié voisin. Hémorragie d'abord. { k: tourniquet|heal, t } ou null.
function careFor(app) {
  const s = app.state, me = s.playerIdx, e = s.ext[me] || {}, inv = e.inv || {}, p = getNpc(s, me, P), aim = app.cflow ? app.cflow.aim : -1, who = [];
  const band = inv.bandage | 0, tq = (inv.tourniquet | 0) + band; if (!tq) return null;
  for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (i !== me && n.bitFlags & FL.ALIVE && !foe(n, s.ext[i]) && !(n.bitFlags & FL.BEAST) && cheb(n, p) <= 1) who.push(i); }
  who.sort((a, b) => (b === aim) - (a === aim)); if (who[0] === aim) who.splice(1, 0, me); else who.unshift(me);
  for (const i of who) if (getNpc(s, i, N).injuryFlags & 32) return { k: 'tourniquet', t: i };
  for (const i of who) { const n = getNpc(s, i, N); if (band && n.hp < n.maxHp) return { k: 'heal', t: i }; }
  return null;
}

function doorNear(s, p) { // porte sur une case voisine : { x, y, mode, label, ap }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const v = getCell(s.grid, p.gridX + dx, p.gridY + dy), st = (v >>> 24) && (v >> 20) & 3 ? s.structures[(v >>> 24) - 1] : null;
    if (st && st.kind === 'door_wood' && !st.broken) return st.locked ? { x: p.gridX + dx, y: p.gridY + dy, mode: 'bash', label: 'Enfoncer', ap: 4 } : { x: p.gridX + dx, y: p.gridY + dy, mode: 'open', label: st.open ? 'Fermer' : 'Ouvrir', ap: 1 };
  }
  return null;
}

const tip = (pv, dmg) => (pv && pv.hit > 0 ? Math.round(pv.hit) + ' % de toucher' + (dmg && pv.max > 0 ? `, ${pv.min} à ${pv.max} dégâts` : '') : ''); // aperçu du 1er toucher (ui_hud.pressAct)
function refresh(app, T, mine) {
  const s = app.state, cb = s.combat, me = s.playerIdx, k = cb.slots.indexOf(me), ap = k < 0 ? 0 : cb.ap[k], p = getNpc(s, me, P), tg = (T.tg = tacticTarget(app));
  const pv = (kind) => (tg >= 0 ? previewAction(s, me, { kind, targetIdx: tg, part: 0 }) : null), e = s.ext[me], w = WEAPON_MATRIX[e && e.gear && e.gear.weapon] || WEAPON_MATRIX.fists;
  const a = pv('attack'), sh = pv('shove'), th = pv('throw'), g = guarding(s, me), care = (T.care = careFor(app)), door = (T.door = doorNear(s, p));
  T.list = [
    { key: 'attack', label: 'Attaquer', ap: a ? a.ap || w.ap : w.ap, icon: 'ui_order_attack', off: !mine || tg < 0, tip: tip(a, 1) },
    { key: 'shove', label: 'Pousser', ap: ENV.shoveAp, css: ICO.shove, off: !mine || !sh || (!sh.ok && sh.reason !== 'range'), tip: tip(sh) },
    { key: 'guard', label: g ? 'En garde' : 'Parade', ap: ENV.guardAp, icon: 'ui_order_guard', off: !mine || g || ap < ENV.guardAp },
    { key: 'throw', label: 'Pierre', ap: ENV.throwAp, css: ICO.throw, off: !mine || !th || !th.ok, tip: tip(th, 1) },
    { key: 'care', label: care && care.k === 'tourniquet' ? 'Garrot' : 'Soigner', ap: C.AP_FLOOR_ACTION, icon: care && care.k === 'tourniquet' ? 'icon_tourniquet_v2' : 'icon_heal_v2', off: !mine || !care || ap < C.AP_FLOOR_ACTION },
    { key: 'use', label: 'Utiliser', ap: C.AP_FLOOR_ACTION, icon: 'icon_bag', off: !mine || ap < C.AP_FLOOR_ACTION }
  ];
  if (door) T.list.push({ key: 'door', label: door.label, ap: door.ap, css: ICO.door, off: !mine || ap < door.ap });
  return T.list;
}

// Liste de l'arc d'actions en combat (main.hudView).
export function combatActions(app) { const T = tac(app); return T.list.length || !app.state.combat ? T.list : refresh(app, T, app.state.combat.slots[app.state.combat.turn] === app.state.playerIdx); }

// Bouton de l'arc : pousser, parade, pierre, soins, porte. Retourne true si le geste est lancé.
export function doTactic(app, key) {
  const s = app.state, cb = s.combat, F = app.cflow, T = tac(app), me = s.playerIdx; if (!cb || !F) return false;
  if (cb.slots[cb.turn] !== me) { toast(app, 'Attendez votre tour'); return false; }
  refresh(app, T, true);
  if (key === 'guard') { const pv = previewAction(s, me, { kind: 'guard' }); if (!pv.ok) { toast(app, WHY[pv.reason]); return false; } F.todo = { kind: 'guard' }; toast(app, 'En garde jusqu\'à votre prochain tour'); return true; }
  if (key === 'care') { const c = T.care; if (!c) { toast(app, 'Personne à panser, ou plus de bandage'); return false; } F.todo = { kind: c.k, targetIdx: c.t }; toast(app, c.t === me ? (c.k === 'heal' ? 'Vous pansez vos plaies' : 'Vous posez un garrot') : 'Vous soignez votre allié'); return true; }
  if (key === 'door') { const d = T.door; if (!d) return false; const r = resolveDoorAction(s, me, d.x, d.y, d.mode); toast(app, !r.ok ? (r.reason === 'ap' ? WHY.ap : 'Impossible') : r.broken ? 'La porte cède' : r.open ? 'Porte ouverte' : 'Porte fermée : elle barre le passage'); if (r.ok && app.ctx) app.ctx.needsResync = true; return r.ok; }
  if (key !== 'shove' && key !== 'throw') return false;
  const tg = T.tg; if (tg < 0) { toast(app, WHY.target); return false; }
  const pv = previewAction(s, me, { kind: key, targetIdx: tg }), act = { kind: key, targetIdx: tg };
  if (key === 'shove' && pv.reason === 'range') { const t = getNpc(s, tg, N); F.queue = { x: t.gridX, y: t.gridY, to: tg, then: act }; F.t = 0; toast(app, 'Vous venez au contact'); return true; }
  if (!pv.ok) { toast(app, WHY[pv.reason] || 'Impossible'); return false; }
  F.todo = act; return true;
}

function build(app, T) {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, depthWrite: false });
  T.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), mat, MAXT);
  T.mesh.frustumCulled = false; T.mesh.renderOrder = 4; T.mesh.count = 0; T.mesh.visible = false; app.ctx.scene.add(T.mesh);
}

function paint(app, T) { // cases atteignables avec les PA restants
  const s = app.state, cb = s.combat, me = s.playerIdx, k = cb.slots.indexOf(me), ctx = app.ctx, foes = [];
  for (let j = 0; j < cb.n; j++) { const i = cb.slots[j], n = getNpc(s, i, N); if (i !== me && n.bitFlags & FL.ALIVE && foe(n, s.ext[i])) foes.push(n.gridX, n.gridY); }
  const cells = reachable(s, me, cb.ap[k]); let c = 0;
  for (const [x, y] of cells) {
    if (c >= MAXT) break;
    let touch = false, cov = false;
    for (let j = 0; j < foes.length; j += 2) { const d = Math.max(Math.abs(foes[j] - x), Math.abs(foes[j + 1] - y)); if (d <= 1) touch = true; else if (getCover(s.grid, x, y, foes[j], foes[j + 1]) >= 25) cov = true; }
    const h = ctx.hmap ? ctx.hmap[((y & 63) << 6) | (x & 63)] : 0;
    _m.makeTranslation(x * 2, (Number.isFinite(h) ? h : 0) + 0.08, y * 2); T.mesh.setMatrixAt(c, _m);
    T.mesh.setColorAt(c++, _c.setHex(touch ? 0xff5a1e : cov ? 0x6fe050 : 0x8ab8ff));
  }
  T.mesh.count = c; T.mesh.instanceMatrix.needsUpdate = true; if (T.mesh.instanceColor) T.mesh.instanceColor.needsUpdate = true;
}

// Chaque frame (combat_flow.stepCombatFlow) : liste d'actions et cases au sol, rafraîchies 4 fois par seconde.
export function drawTactics(app, dt, F) {
  const s = app.state, cb = s && s.combat, T = tac(app);
  if (!cb) { if (T.on || T.list.length) { T.on = false; T.list = []; T.t = 0; if (T.mesh) T.mesh.visible = false; } return false; }
  const mine = cb.slots[cb.turn] === s.playerIdx, show = mine && F.phase === 'play' && !F.queue && !F.todo && !!app.ctx && typeof document !== 'undefined';
  if (T.mesh && !show) T.mesh.visible = false;
  if ((T.t -= dt) > 0 && T.on === show) return show;
  T.t = 0.25; T.on = show; refresh(app, T, mine);
  if (!show) return false;
  if (!T.mesh) build(app, T);
  paint(app, T); T.mesh.visible = T.mesh.count > 0;
  return true;
}
