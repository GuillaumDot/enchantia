// www/src/ui_tactics.js — Le terrain rendu utilisable au toucher pendant le combat : tous les gestes du tour, chacun dit avec ses chances
// (Frapper ; Parade au contact, sinon Vigilance ; la voix : intimider, raisonner, narguer, céder ; Relever, Garrot, Soigner ; Porte ;
// Lancer pierre, huile, torche ou eau ; Pousser, ou S'accrocher au cou de la wyrm (Grimpe 20) ; Utiliser), groupés pour act_pick qui n'en montre que quatre sous le pouce (ui_thumb),
// et cases atteignables peintes au sol pendant le tour du joueur, selon ce qu'il restera en y arrivant (LEGEND) : orange, on frappe de là ; bleu, il
// reste de quoi agir (vert : à couvert) ; gris, la marche prend tout ; or, le trajet visé. Coûts, marche comprise : ap_plan.js.
// Une seule passe de dessin (InstancedMesh), recalcul 4 fois par seconde. Les gestes passent par la file du rythme de combat (app.cflow).
import * as THREE from '../vendor/three.module.min.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell, getCover } from './grid.js';
import { previewAction, resolveDoorAction } from './combat.js';
import { reachable } from './combat_ai.js'; import { planStrike, planMove, worth } from './ap_plan.js';
import { guarding, ENV } from './combat_env.js';
import { armOf, BODY } from './combat_body.js';
import { reactState } from './combat_react.js';
import { lobItems, CHEM } from './combat_chem.js';
import { groundMatrix } from './gfx_terrain.js';
import { talkEntries, doTalk } from './ui_talk.js';
import { guardUp } from './guard_up.js';
import { CLING } from './cling.js'; import { stepBreath } from './sf_flow.js'; import { sfList, SF_LEGEND, pickBreath } from './sf_pick.js';
const mineOf = (s) => (s.combat.sfm ? stepBreath.open(s) : s.combat.slots[s.combat.turn] === s.playerIdx); // au Souffle, le héros répond pendant la lecture (sf_flow.js)

const C = MATH_CAPS, FL = C.FLAGS, P = {}, N = {}, MAXT = 96, _m = new THREE.Matrix4(), _c = new THREE.Color(), _z = new THREE.Vector3(), DOT = 0.28;
const svg = (d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E${d}%3C/svg%3E")`;
const ICO = {
  walk: svg("%3Cg fill='%23f0d28a' stroke='%232a2018' stroke-width='2.2' stroke-linejoin='round'%3E%3Cpath d='M12 25c-3-5-3-13 1-17 4-3 9 0 9 6 0 5-2 7-2 11zM12.5 29h8c1 5-1 9-4 9s-5-4-4-9z'/%3E%3Cpath d='M28 32c0-4-2-6-2-11 0-6 5-9 9-6 4 4 4 12 1 17zM27.5 36h8c1 5-1 9-4 9s-5-4-4-9z'/%3E%3C/g%3E"),
  shove: svg("%3Cpath d='M5 19h21v-9l17 14-17 14v-9H5z' fill='%23e8d2a0' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E"),
  watch: svg("%3Cpath d='M4 24c6-9 13-13 20-13s14 4 20 13c-6 9-13 13-20 13S10 33 4 24z' fill='%23efe6d6' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Ccircle cx='24' cy='24' r='7' fill='%238a5a30' stroke='%232a2018' stroke-width='2'/%3E%3Ccircle cx='24' cy='24' r='2.6' fill='%232a2018'/%3E"),
  throw: svg("%3Cpath d='M9 30l6-13 12-5 11 8 2 11-9 7-15-1z' fill='%23b9ac98' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M17 22l8-4M30 33l5-4' stroke='%23efe6d6' stroke-width='2' stroke-linecap='round'/%3E"),
  cling: svg("%3Cpath d='M8 40c2-14 9-25 20-29 6-2 12 0 13 5-6-1-11 1-15 6-5 6-7 12-7 18z' fill='%235f7a4a' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M20 22l5 3M17 28l5 2M15 34l5 1' stroke='%23efe6d6' stroke-width='2' stroke-linecap='round'/%3E"),
  door: svg("%3Cpath d='M12 43V7h24v36z' fill='%238a5a30' stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'/%3E%3Cpath d='M17 12h14v11H17zM17 28h14v10H17z' fill='none' stroke='%235a3a1c' stroke-width='2'/%3E%3Ccircle cx='31.5' cy='26' r='2.4' fill='%23e8d2a0'/%3E")
};
const WHY = { range: 'Trop loin', sight: 'Un obstacle vous sépare', ap: 'Pas assez de PA', target: 'Aucune cible', stone: 'Pas de pierre ici : il faut un sol de roche, de terre ou de route', done: 'Déjà fait ce tour',
  spent: 'Votre réaction est déjà partie ce tour', item: 'Rien à lancer', supplies: 'Il faut un bandage',
  climb: 'Il faut Grimpe 20 pour s\'y accrocher', arms: 'Il faut deux bras sains et un sac léger' };
const TILE = { hit: 0xff5a1e, act: 0x6aa8ff, cover: 0x6fe050, spent: 0x59606c, path: 0xffd873 };
const dot = (c) => `<i style="background:#${c.toString(16)}"></i>`; // la légende du volet « Tout »
const LEGEND = (left) => `<b>${left}\u202fPA</b> à dépenser. Un pas\u00a0: 1 (montée, neige, eau\u00a0: 2).<br>${dot(TILE.hit)}je frappe de là ${dot(TILE.act)}j'agis encore ${dot(TILE.cover)}à couvert ${dot(TILE.spent)}tout y passe`;
const HIT_FR = { strike: 'Frapper', join: 'Aller frapper', near: 'S\'approcher', none: 'Frapper' };
const LOB_FR = { stone: 'Pierre', oil: 'Huile', torch: 'Torche', water: 'Eau' }, LOB_TIP = { stone: 'Une pierre ramassée', oil: 'On y glisse ; un brandon l\'embrase', torch: 'Met le feu à sa case', water: 'Noie le feu' };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t || !msg) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.tacT); app.tacT = setTimeout(() => t.classList.remove('on'), 2200); };
const foe = (n, e) => !(e && (e.follow || e.tamed)) && (n.faction >= 2 || (n.bitFlags & (FL.HOSTILE | FL.BEAST)) !== 0); // jamais une recrue ni une bête apprivoisée

function tac(app) { return app.tac || (app.tac = { list: [], t: 0, mesh: null, on: false, care: null, door: null, tg: -1, lobs: [], down: -1, plan: null, pk: '', ps: null }); }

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

function downNear(s, me, p) { // allié à terre le plus proche (combat_body) : -1 si aucun
  const dn = s.combat.down; let best = -1, bd = 1e9; if (!dn) return -1;
  for (const k in dn) { const n = getNpc(s, +k, N); if (!foe(n, s.ext[+k]) && cheb(n, p) < bd) { bd = cheb(n, p); best = +k; } }
  return best;
}

function doorNear(s, p) { // porte sur une case voisine : { x, y, mode, label, ap }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const v = getCell(s.grid, p.gridX + dx, p.gridY + dy), st = getCell.sidx(v) && (v >> 20) & 3 ? s.structures[getCell.sidx(v) - 1] : null;
    if (st && st.kind === 'door_wood' && !st.broken) return st.locked ? { x: p.gridX + dx, y: p.gridY + dy, mode: 'bash', label: 'Enfoncer', ap: 4 } : { x: p.gridX + dx, y: p.gridY + dy, mode: 'open', label: st.open ? 'Fermer' : 'Ouvrir', ap: 1 };
  }
  return null;
}

const tip = (pv, dmg) => (pv && pv.hit > 0 ? Math.round(pv.hit) + ' % de toucher' + (dmg && pv.max > 0 ? `, ${pv.min} à ${pv.max} dégâts` : '') : ''); // détail du volet « Tout »
const seenAt = (s, me, tg, ap, p) => { const t = tg >= 0 ? getNpc(s, tg, N) : null, e = s.ext[me]; return [tg, ap, p.gridX, p.gridY, p.injuryFlags, (e && e.gear && e.gear.weapon) || '', t ? [t.gridX, t.gridY, t.hp] : '', s.combat.round].join(); };
function strikePlan(s, T, me, tg, ap, p) { // relu seulement si quelqu'un a bougé, dépensé ou changé d'arme : le trajet se recherche à chaque fois
  const key = seenAt(s, me, tg, ap, p); if (key === T.pk && T.ps.k !== 'strike') return T.ps;
  T.pk = key; return (T.ps = planStrike(s, me, tg, ap));
}
// Ce que coûte un geste de contact en tout : les pas jusqu'à t, puis le geste (« Pousser », « Relever » de loin). Pas de chemin : hors de prix.
function withWalk(s, T, me, t, ap, p, cost) {
  const M = T.wk || (T.wk = {}), key = seenAt(s, me, t, ap, p); if (!M[t] || M[t].key !== key) { const n = getNpc(s, t, N), g = planMove(s, me, n.gridX, n.gridY, 99, 1); M[t] = { key, n: g.n, ap: g.done ? g.all : 99 }; }
  return { ap: M[t].ap + cost, far: M[t].ap > 90, tip: `${M[t].n} pas (${M[t].ap}\u202fPA), puis le geste (${cost}\u202fPA)` };
}
const hitOf = (pv) => (pv && pv.hit > 0 ? Math.round(pv.hit) : null);
function refresh(app, T, mine) {
  const s = app.state, cb = s.combat, me = s.playerIdx, k = cb.slots.indexOf(me), ap = k < 0 ? 0 : cb.ap[k], p = getNpc(s, me, P), tg = (T.tg = tacticTarget(app));
  const pv = (kind) => (tg >= 0 ? previewAction(s, me, { kind, targetIdx: tg, part: 0 }) : null), w = armOf(s, me, p);
  const a = pv('attack'), sh = pv('shove'), th = pv('throw'), g = guarding(s, me), gu = guardUp(s, me), care = (T.care = careFor(app)), door = (T.door = doorNear(s, p));
  const wa = previewAction(s, me, { kind: 'watch' }), rs = reactState(s, me), close = !!a && (!a.reason || a.reason === 'ap') && !w.ammo; // au contact : la parade ; sinon on guette
  const lobs = (T.lobs = lobItems(s, me).concat(th && th.reason !== 'stone' ? ['stone'] : [])), dn = (T.down = downNear(s, me, p)); // l'huile, la torche, l'eau d'abord : la pierre est toujours là
  const F = app.cflow, goal = mine && F && F.goal && (!app.hud || app.hud.pending) ? F.goal : null, ps = mine ? strikePlan(s, T, me, tg, ap, p) : { k: 'strike', ap: w.ap, strike: w.ap }; if (F && !goal) F.goal = null;
  T.plan = { legend: LEGEND, strike: ps.strike, kept: worth.kept(s, me, ap), goal, far: ps.k === 'near', aimed: !!(F && F.aim >= 0 && F.aim === tg && app.hud && app.hud.pending) };
  const L = [
    { key: 'attack', grp: 'strike', label: w.ammo && ps.k === 'strike' ? 'Tirer' : HIT_FR[ps.k], ap: ps.ap, hit: hitOf(a), icon: 'ui_order_attack', off: !mine || tg < 0 || ps.k === 'none', why: tg < 0 ? WHY.target : ps.k === 'none' ? 'Aucun chemin jusqu\'à lui' : '',
      tip: ps.k === 'join' ? `${ps.n} pas (${ps.walk}\u202fPA), puis le coup (${ps.strike}\u202fPA)` : ps.k === 'near' ? `${ps.n} pas : pas assez de PA pour frapper ce tour` : tip(a, 1) },
    close || g || rs === 2 || !wa.ok ? { key: 'guard', grp: 'guard', label: g ? gu.word : rs === 2 ? 'Aux aguets' : gu.label, ap: ENV.guardAp, icon: 'ui_order_guard', tip: `−${gu.pen} pour vous toucher, ${Math.round((1 - gu.keep) * 100)} % du coup arrêté`, off: !mine || g || rs === 2 || ap < ENV.guardAp, lit: g || rs === 2 }
      : { key: 'watch', grp: 'guard', label: w.ammo ? 'Tir de garde' : 'Vigilance', ap: wa.ap, css: ICO.watch, off: !mine, tip: 'Le premier ennemi qui vient prend un coup' }
  ].concat(talkEntries(s, me, tg, mine, ap));
  if (goal) L.unshift({ key: 'go', grp: 'go', label: goal.done ? 'Avancer' : 'Avancer un peu', ap: goal.ap, css: ICO.walk, off: false, tip: '' });
  const wd = mine && dn >= 0 && previewAction(s, me, { kind: 'revive', targetIdx: dn }).reason === 'range' ? withWalk(s, T, me, dn, ap, p, BODY.reviveAp) : null, ws = mine && sh && sh.reason === 'range' ? withWalk(s, T, me, tg, ap, p, ENV.shoveAp) : null;
  if (dn >= 0) L.push({ key: 'revive', grp: 'help', label: 'Relever', ap: wd && !wd.far ? wd.ap : BODY.reviveAp, icon: 'icon_heal_v2', off: !mine || !!(wd && wd.far), tip: wd && !wd.far ? wd.tip : 'Un allié est à terre' });
  if (care) L.push({ key: 'care', grp: 'help', label: care.k === 'tourniquet' ? 'Garrot' : 'Soigner', ap: C.AP_FLOOR_ACTION, icon: care.k === 'tourniquet' ? 'icon_tourniquet_v2' : 'icon_heal_v2', off: !mine || ap < C.AP_FLOOR_ACTION, tip: care.k === 'tourniquet' ? 'Arrête le sang' : 'Un bandage' });
  if (door) L.push({ key: 'door', grp: 'door', label: door.label, ap: door.ap, css: ICO.door, off: !mine || ap < door.ap, tip: door.mode === 'bash' ? 'Verrouillée : il faut la forcer' : '' });
  for (const it of lobs) L.push({ key: 'lob:' + it, grp: 'lob', label: LOB_FR[it], ap: it === 'stone' ? (th && th.ap) || CHEM.lobAp : CHEM.lobAp, hit: it === 'stone' ? hitOf(th) : null, css: ICO.throw, off: !mine || tg < 0 || ap < CHEM.lobAp, tip: LOB_TIP[it] });
  const cl = pv('cling'); if (cl && (cl.ok || cl.let || cl.reason === 'ap' || cl.reason === 'range')) L.push({ key: 'cling', grp: 'cling', label: cl.let ? 'Lâcher' : 'S\'accrocher', ap: cl.ap || CLING.ap, css: ICO.cling, off: !mine || cl.reason === 'ap', tip: cl.let ? 'Se laisser glisser au sol' : tip(cl) || 'Au cou de la wyrm : +25 pour la frapper' }); // geste du moment sous le pouce, après Relever (act_pick, cling.js)
  L.push({ key: 'shove', grp: 'shove', label: 'Pousser', ap: ws && !ws.far ? ws.ap : ENV.shoveAp, hit: hitOf(sh), css: ICO.shove, off: !mine || !sh || (!sh.ok && sh.reason !== 'range') || !!(ws && ws.far), tip: ws && !ws.far ? ws.tip : 'Dans le feu, l\'eau ou contre un mur : il le paie' });
  L.push({ key: 'use', grp: 'use', label: 'Utiliser', ap: C.AP_FLOOR_ACTION, icon: 'icon_bag', off: !mine || ap < C.AP_FLOOR_ACTION, tip: 'L\'objet rapide (soin, potion, vivres)' });
  if (!cb.sfm) return (T.list = L); T.plan.legend = SF_LEGEND; T.list = sfList(s, me, tg, L, { mine, ap, ps, ammo: !!w.ammo, shove: L.find((x) => x.key === 'shove') }); T.list.do = mine ? null : pickBreath.doing(s); return T.list; // les réponses du Souffle (sf_pick.js)
}

// Tous les gestes du tour (main.hudView -> ui_hud -> act_pick.pickCombat).
export function combatActions(app) { const T = tac(app); return T.list.length || !app.state.combat ? T.list : refresh(app, T, mineOf(app.state)); }

combatActions.legend = LEGEND; combatActions.walk = ICO.walk; combatActions.plan = (app) => tac(app).plan; // { strike: coût d'un coup, kept: PA gardés si on finit là, goal: case visée, far: trop loin pour frapper ce tour, aimed: ennemi visé } (ui_ap.js)

// Un geste de l'arc ou du volet : garde, voix (talk:<mot>), relever, soins, porte, lancer (lob:<objet>), pousser. true si le geste est lancé.
export function doTactic(app, key) {
  const s = app.state, cb = s.combat, F = app.cflow, T = tac(app), me = s.playerIdx; if (!cb || !F) return false;
  if (!mineOf(s)) { toast(app, 'Attendez votre tour'); return false; }
  refresh(app, T, true);
  if (key === 'guard' || key === 'watch') { const pv = previewAction(s, me, { kind: key }); if (!pv.ok) { toast(app, WHY[pv.reason]); return false; } F.todo = { kind: key };
    const gu = guardUp(s, me); toast(app, key === 'guard' ? `${gu.word} jusqu'à votre prochain tour : −${gu.pen} pour vous toucher, le premier coup de face perd ${Math.round((1 - gu.keep) * 100)} %` : pv.ranged ? 'Vous guettez : votre flèche part sur le premier ennemi qui bouge à portée' : 'Vous guettez : le premier ennemi qui vient au contact prend un coup'); return true; }
  if (key === 'revive') { const t = T.down, pv = t >= 0 ? previewAction(s, me, { kind: 'revive', targetIdx: t }) : null, act = { kind: 'revive', targetIdx: t }; if (!pv) return false;
    if (pv.reason === 'range') { const n = getNpc(s, t, N); F.queue = { x: n.gridX, y: n.gridY, to: -1, near: 1, then: act, path: planMove(s, me, n.gridX, n.gridY, cb.ap[cb.turn], 1).path }; F.t = 0; toast(app, 'Vous courez vers votre allié à terre'); return true; }
    if (!pv.ok) { toast(app, WHY[pv.reason] || 'Impossible'); return false; } F.todo = act; toast(app, 'Vous relevez votre allié'); return true; }
  if (key.startsWith('lob')) return lob(app, T, key.split(':')[1] || T.lobs[0]);
  if (key === 'care') { const c = T.care; if (!c) { toast(app, 'Personne à panser, ou plus de bandage'); return false; } F.todo = { kind: c.k, targetIdx: c.t }; toast(app, c.t === me ? (c.k === 'heal' ? 'Vous pansez vos plaies' : 'Vous posez un garrot') : 'Vous soignez votre allié'); return true; }
  if (key === 'door') { const d = T.door; if (!d) return false; const r = resolveDoorAction(s, me, d.x, d.y, d.mode); toast(app, !r.ok ? (r.reason === 'ap' ? WHY.ap : 'Impossible') : r.broken ? 'La porte cède' : r.open ? 'Porte ouverte' : 'Porte fermée : elle barre le passage'); if (r.ok && app.ctx) app.ctx.needsResync = true; return r.ok; }
  if (key.startsWith('talk')) return doTalk(app, T.tg, toast, key.split(':')[1] || '');
  if (key !== 'shove' && key !== 'cling') return false;
  const tg = T.tg; if (tg < 0) { toast(app, WHY.target); return false; }
  const pv = previewAction(s, me, { kind: key, targetIdx: tg }), act = { kind: key, targetIdx: tg };
  if (pv.reason === 'range') { const t = getNpc(s, tg, N); F.queue = { x: t.gridX, y: t.gridY, to: tg, near: 1, then: act, path: planMove(s, me, t.gridX, t.gridY, cb.ap[cb.turn], 1).path }; F.t = 0; toast(app, 'Vous venez au contact'); return true; }
  if (!pv.ok) { toast(app, WHY[pv.reason] || 'Impossible'); return false; }
  F.todo = act; return true;
}

function lob(app, T, item) { // pierre sur l'ennemi visé ; huile, torche, eau sur sa case
  const s = app.state, me = s.playerIdx, tg = T.tg, act = item === 'stone' ? { kind: 'throw', targetIdx: tg } : { kind: 'lob', item, targetIdx: tg };
  if (!item || tg < 0) { toast(app, item ? WHY.target : WHY.item); return false; }
  const pv = previewAction(s, me, act); if (!pv.ok) { toast(app, pv.reason === 'range' ? `Trop loin : ${CHEM.lobR} cases au plus` : WHY[pv.reason] || 'Impossible'); return false; }
  app.cflow.todo = act; toast(app, item === 'oil' ? 'Huile répandue : on y glisse, et elle s\'embrase au premier brandon' : item === 'torch' ? (pv.notes[0] || 'Le brandon vole') : item === 'water' ? 'L\'eau noie le feu : un mur de vapeur' : ''); return true;
}

function build(app, T) {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false });
  T.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), mat, MAXT);
  T.mesh.frustumCulled = false; T.mesh.renderOrder = 4; T.mesh.count = 0; T.mesh.visible = false; T.mesh.userData.below = 1; app.ctx.scene.add(T.mesh);
}

function paint(app, T) { // cases atteignables avec les PA restants, et ce qu'il en restera là-bas : pleines là où je frappe et sur le trajet, un simple point ailleurs (le sol se voit)
  const s = app.state, cb = s.combat, me = s.playerIdx, k = cb.slots.indexOf(me), ctx = app.ctx, foes = [];
  for (let j = 0; j < cb.n; j++) { const i = cb.slots[j], n = getNpc(s, i, N); if (i !== me && n.bitFlags & FL.ALIVE && foe(n, s.ext[i])) foes.push(n.gridX, n.gridY); }
  const ap = cb.ap[k], cells = reachable(s, me, ap), strike = T.plan ? T.plan.strike : C.AP_FLOOR_ACTION, way = T.plan && T.plan.goal ? T.plan.goal.path : []; let c = 0;
  for (const [x, y, cost] of cells) {
    if (c >= MAXT) break;
    let touch = false, cov = false; const left = ap - cost, act = left >= C.AP_FLOOR_ACTION;
    for (let j = 0; j < foes.length; j += 2) { const d = Math.max(Math.abs(foes[j] - x), Math.abs(foes[j + 1] - y)); if (d <= 1) touch = true; else if (getCover(s.grid, x, y, foes[j], foes[j + 1]) >= 25) cov = true; }
    if (ctx.hmap) groundMatrix(ctx, _m, x * 2, y * 2, 0.08); else _m.makeTranslation(x * 2, 0.08, y * 2); // case couchée sur la pente
    const col = way.some((q) => q[0] === x && q[1] === y) ? TILE.path : touch && left >= strike ? TILE.hit : !act ? TILE.spent : cov ? TILE.cover : TILE.act;
    T.mesh.setMatrixAt(c, _m.scale(_z.setScalar(col === TILE.path || (col === TILE.hit && !cb.sfm) ? 1 : DOT))); // au Souffle, seul le trajet est plein : le sol reste aux corps
    T.mesh.setColorAt(c++, _c.setHex(col));
  }
  T.mesh.count = c; T.mesh.instanceMatrix.needsUpdate = true; if (T.mesh.instanceColor) T.mesh.instanceColor.needsUpdate = true;
}

// Chaque frame (combat_flow.stepCombatFlow) : liste d'actions et cases au sol, rafraîchies 4 fois par seconde.
export function drawTactics(app, dt, F) {
  const s = app.state, cb = s && s.combat, T = tac(app);
  if (!cb) { if (T.on || T.list.length) { T.on = false; T.list = []; T.t = 0; if (T.mesh) T.mesh.visible = false; } return false; }
  const mine = mineOf(s), show = mine && F.phase === 'play' && !F.queue && !F.todo && !!app.ctx && typeof document !== 'undefined';
  if (T.mesh && !show) T.mesh.visible = false;
  if ((T.t -= dt) > 0 && T.on === show) return show;
  T.t = 0.25; T.on = show; refresh(app, T, mine);
  if (!show) return false;
  if (!T.mesh) build(app, T);
  paint(app, T); T.mesh.visible = T.mesh.count > 0;
  return true;
}
