// www/src/ui_attack.js — Boutons « Attaquer » (arme équipée) et « Utiliser » (objet rapide : soin, potion, vivres) sous le pouce droit.
// Attaquer : toucher = frappe au torse sur la cible la plus pertinente (approche auto si trop loin) ; appui long = roue anatomique.
// Utiliser : toucher = consomme l'objet rapide ; appui long = objet suivant. Hors combat, frapper le premier donne l'initiative.
// Clavier F / R, manette X / Y. En combat, les deux actions passent dans l'arc d'actions (main ACTIONS -> onAction).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { enterCombat, previewAction } from './combat.js';
import { myTurn, combatApproach, combatDo } from './combat_flow.js'; import { combatName } from './ui_combat.js';
import { openAnatomy } from './ui_anatomy.js';
import { itemInfo, listInventory, useItem } from './inventory.js';
import { iconSvg } from './ui_icons.js';
import { pickAttackTarget, firstStrike } from './threat.js';
import { faceToward } from './loco.js';
import { aggress, foes } from './relations.js';

const C = MATH_CAPS, FL = C.FLAGS, N = {}, P = {}, LONG = 0.45;
const CSS = `.atk-b{position:absolute;display:flex;align-items:center;justify-content:center;padding:0;border-radius:50%;font-size:30px;color:#f3e2c0;touch-action:none}
.atk-b .atk-l{position:absolute;left:50%;bottom:-7px;transform:translateX(-50%);font-size:10px;white-space:nowrap;padding:1px 5px;border-radius:3px;background:rgba(8,6,5,.92);border:1px solid #3a2f24}
.atk-b .atk-n{position:absolute;top:-4px;right:-4px;font-size:10px;padding:1px 5px;border-radius:8px;background:#3a2810;border:1px solid #c9873a;color:#f0c060}
.atk-b .atk-n:empty{display:none}.atk-b.off{opacity:.6;filter:grayscale(.8) brightness(.8)}
.atk-hit{right:0;bottom:0;width:84px;height:84px;font-size:38px;border:3px solid #b8402a;background:radial-gradient(circle at 45% 35%,#5a1c12,#1a0a06 75%);
box-shadow:0 0 0 2px #120e0b,0 0 14px rgba(216,67,44,.55),0 6px 16px rgba(0,0,0,.9)}
.atk-hit.hot{animation:atk-p .5s ease-in-out infinite alternate}@keyframes atk-p{to{box-shadow:0 0 0 2px #120e0b,0 0 26px rgba(255,74,42,.95),0 6px 16px rgba(0,0,0,.9)}}
.atk-use{right:14px;bottom:102px;width:56px;height:56px;border:2px solid #c9873a;background:radial-gradient(circle at 45% 35%,#3a2c1c,#120e0a 75%);box-shadow:0 0 0 2px #120e0b,0 6px 14px rgba(0,0,0,.9)}
#hud.in-combat .hud-undo{left:-66px}#hud.in-combat .atk-b{display:none}`;

const toast = (app, msg) => { const t = app.hud && app.hud.toast; if (!t || !msg) return; t.textContent = msg; t.classList.add('on'); clearTimeout(app.atkT); app.atkT = setTimeout(() => t.classList.remove('on'), 2200); };
const alive = (s, i) => i >= 0 && (getNpc(s, i, N).bitFlags & FL.ALIVE) !== 0;
const foe = (s, i) => foes(s, s.playerIdx, i); // camps : relations.js (jamais sa bête apprivoisée, mais le garde rancunier oui)

function combatTarget(app) { // cible visée au tap, sinon l'ennemi vivant le plus proche dans la bulle
  const s = app.state, cb = s.combat, aim = app.cflow ? app.cflow.aim : -1;
  if (aim >= 0 && aim !== s.playerIdx && alive(s, aim) && foe(s, aim)) return aim; // jamais un des siens
  const p = getNpc(s, s.playerIdx, P); let best = -1, bd = 1e9;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k]; if (i === s.playerIdx || !alive(s, i) || !foe(s, i)) continue;
    const n = getNpc(s, i, N), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY));
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function faceFoe(app, t) { // le héros se tourne vers l'ennemi visé (même s'il lui tournait le dos)
  const s = app.state, M = app.ctx && app.ctx.entityMeshes; if (!M) return;
  const pm = M.get(getNpc(s, s.playerIdx, P).entityId), em = M.get(getNpc(s, t, N).entityId);
  if (pm && em) faceToward(pm, em.position.x, em.position.z);
}

// La cible entourée par le bouton du contexte, si c'est un ennemi ou une bête à attaquer (gameplay.findInteraction, act_rank.js) : -1 sinon.
const ringFoe = (app) => { const it = app.joy && app.joy.it; return it && it.idx !== undefined && (it.kind === 'attack' || (it.kind === 'beast' && it.menu && it.menu[0].k === 'attack')) ? it.idx : -1; };

// Frappe (part 0 = torse) ou roue anatomique (wheel). Hors combat : engage avec l'initiative ; at = la cible voulue (sinon celle qu'on
// entoure, sinon la plus pressante à 7 cases).
export function doAttack(app, wheel = false, at = -1) {
  const s = app.state; if (!s || s.playerIdx < 0) return false;
  if (!s.combat) {
    const r = at >= 0 ? at : ringFoe(app), t = r >= 0 && alive(s, r) ? r : pickAttackTarget(s, 7);
    if (t < 0) { toast(app, 'Aucun ennemi à portée'); return false; }
    if (s.net) { faceFoe(app, t); s.net.tell({ k: 'hit', idx: t }); return true; } // invité : il se bat comme les habitants, coup pour coup ; un pas, et il rompt (online_host.js)
    app.acted = 1; aggress(s, t); enterCombat(s, s.playerIdx); const first = firstStrike(s); s.th = {}; if (app.joy) app.joy.aw.wasCombat = true;
    if (app.cflow) app.cflow.aim = t;
    if (s.combat && s.combat.sfm) return true; // Le Souffle : on s'est mis en garde, la lecture s'ouvre
    if (!first && s.combat) { toast(app, `${combatName(s, s.combat.slots[s.combat.turn])} vous a vu venir : il agit le premier`); return false; } // plus vif que le héros (initiative.js)
  }
  if (!myTurn(app)) { toast(app, 'Attendez votre tour'); return false; }
  const t = combatTarget(app); if (t < 0) { toast(app, 'Plus d\'ennemi'); return false; }
  faceFoe(app, t);
  const pv = previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part: 0 });
  if (pv.reason === 'range' || pv.reason === 'sight') { // trop loin ou obstacle : on contourne jusqu'au contact, puis le coup part
    combatApproach(app, t, wheel ? null : { kind: 'attack', targetIdx: t, part: 0 });
    toast(app, pv.reason === 'sight' ? 'Un obstacle vous sépare : vous le contournez' : 'Trop loin : vous venez au contact'); return false;
  }
  if (wheel) {
    return openAnatomy(app, t); // silhouette à cinq zones (ui_anatomy.js)
  }
  if (!pv.ok) { toast(app, pv.reason === 'ap' ? `${pv.ap} PA requis` : 'Impossible'); return false; }
  return combatDo(app, { kind: 'attack', targetIdx: t, part: 0 });
}

// Objet rapide : celui choisi (ext.quick) s'il en reste, sinon la ceinture (ext.belt, Sac v2), sinon le premier soin / potion / vivre.
export function quickItem(s, idx = s.playerIdx) {
  const e = s.ext[idx] || {}, list = listInventory(s, idx).filter((r) => r.use);
  const b = e.belt || [];
  return list.find((r) => r.key === e.quick) || list.find((r) => r.key === b[0]) || list.find((r) => r.key === b[1]) || list.find((r) => !/^(torch$|rn_|sc_)/.test(r.key)) || list[0] || null; // la torche, un sort : seulement si on les a choisis
}

export function cycleQuick(app) {
  const s = app.state, e = s.ext[s.playerIdx], list = listInventory(s, s.playerIdx).filter((r) => r.use);
  if (!e || !list.length) return null;
  const i = list.findIndex((r) => r.key === (quickItem(s) || {}).key);
  e.quick = list[(i + 1) % list.length].key; toast(app, 'Objet rapide : ' + itemInfo(e.quick).label);
  return e.quick;
}

export function doUse(app) {
  const s = app.state; if (!s) return false;
  const q = quickItem(s); if (!q) { toast(app, 'Rien à utiliser (soins, potions, vivres)'); return false; }
  const cb = s.combat;
  if (cb && !myTurn(app)) { toast(app, 'Attendez votre tour'); return false; }
  if (cb && cb.ap[cb.turn] < C.AP_FLOOR_ACTION) { toast(app, `${C.AP_FLOOR_ACTION} PA requis`); return false; }
  if (s.net && q.use !== 'Lancer') s.net.tell({ k: 'use', key: q.key }); const r = useItem(s, s.playerIdx, q.key); if (!r.ok) { if (r.text) toast(app, r.text); return false; } app.acted = 1;
  if (cb) cb.ap[cb.turn] -= C.AP_FLOOR_ACTION;
  toast(app, r.what && r.text ? r.text : `${q.use} : ${q.label}`); return true; // un sort dit ce qu'il a fait
}

function press(b, tap, hold) { // toucher court / appui long (sans menu contextuel iOS)
  let t0 = -1, timer = 0;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); t0 = e.timeStamp; timer = setTimeout(() => { t0 = -1; hold(); }, LONG * 1000); });
  const up = (e) => { clearTimeout(timer); if (t0 >= 0 && e.type === 'pointerup') tap(); t0 = -1; };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function initAttackUi(app) {
  if (app.atk !== undefined) return app.atk;
  const cl = typeof document !== 'undefined' && app.hud && app.hud.root.querySelector('.hud-cluster');
  if (!cl) return (app.atk = null);
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const mk = (cls, label) => { const b = document.createElement('button'); b.className = 'atk-b ' + cls; b.innerHTML = `<i></i><span class="atk-l">${label}</span><span class="atk-n"></span>`; cl.appendChild(b); return b; };
  const A = app.atk = { hit: mk('atk-hit', 'Attaquer'), use: mk('atk-use', 'Utiliser'), key: '', t: 0 };
  press(A.hit, () => doAttack(app), () => doAttack(app, true));
  press(A.use, () => doUse(app), () => cycleQuick(app));
  window.addEventListener('keydown', (e) => { if (e.repeat) return; if (e.code === 'KeyF') doAttack(app, e.shiftKey); else if (e.code === 'KeyR') (e.shiftKey ? cycleQuick : doUse)(app); });
  return A;
}

// Par frame : icônes (arme équipée, objet rapide), pulsation si un ennemi menace, manette X / Y.
export function stepAttackUi(app, dt) {
  const A = initAttackUi(app), s = app.state; if (!A || !s) return;
  const pads = navigator.getGamepads ? navigator.getGamepads() : null, g = pads && [...pads].find((x) => x && x.connected);
  if (g) { const x = !!(g.buttons[2] && g.buttons[2].pressed), y = !!(g.buttons[3] && g.buttons[3].pressed); if (x && !A.padX) doAttack(app); if (y && !A.padY) doUse(app); A.padX = x; A.padY = y; }
  if ((A.t -= dt) > 0) return; A.t = 0.25;
  const e = s.ext[s.playerIdx], w = (e && e.gear && e.gear.weapon) || 'fists', wi = w === 'fists' ? { icon: 'fists' } : itemInfo(w), q = quickItem(s);
  const hot = !!(s.th && Object.values(s.th).some((t) => t.st >= 2)), near = pickAttackTarget(s, 7) >= 0;
  const key = [w, q ? q.key + q.n : '', hot, near].join();
  if (key === A.key) return; A.key = key;
  A.hit.firstChild.innerHTML = iconSvg(wi.icon, wi.mat); A.hit.classList.toggle('hot', hot); A.hit.classList.toggle('off', !near);
  A.use.firstChild.innerHTML = q ? iconSvg(q.icon, q.mat) : ''; A.use.lastChild.textContent = q ? q.n : ''; A.use.classList.toggle('off', !q);
}
