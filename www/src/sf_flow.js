// www/src/sf_flow.js — Le Souffle, 6 : le rythme à l'écran (pur, 0 DOM/Three). Quatre temps qui reviennent : on s'ouvre (chacun arme son geste),
// on lit (le monde ralentit, rien ne presse), on répond (un toucher), tout part ensemble ; puis les corps se reprennent.
//   stepBreath(app, dt, F, settled, dropAim)  par image, à la place du tour par tour (combat_flow.stepCombatFlow) quand cb.sfm vaut 1
//   sfAnswer(app, k, t, x)   la réponse du héros : un geste de sf_moves.js, 'wait' pour souffler ; sfPress(app) : l'appui juste au contact
// Tout ce qui savait lancer un geste sert encore : F.todo (un acte du moteur) et F.queue (un trajet, puis un acte) deviennent des réponses.
// app.bk : vitesse du monde pendant la lecture (main.frame) ; la caméra et les touches, elles, gardent leur temps réel.
import { getNpc } from './state.js';
import { openBreath, closeBreath, advance, answer, commit, heroIn } from './sf_core.js';
import { ATT, DEF } from './sf_moves.js';
import { intend } from './sf_mind.js';
import { inParty } from './relations.js';
import { orderOf } from './squad.js';

// s (secondes réelles) : entrée en combat, corps qui s'arment, corps qui se reprennent, souffle sans le héros ; ralenti de lecture et sa pente ; appui : parfait, bon, retard admis
export const SFF = Object.freeze({ start: 1.1, arm: 0.5, end: 0.55, auto: 0.7, slow: 0.16, down: 5, up: 14, best: 0.1, good: 0.24, late: 0.06 });
const T = {};
const state = (app) => app.sfw || (app.sfw = { cb: null, t: 0, pt: 0, wait: '', skip: 0, ord: '' });
const ordersOf = (s) => { const cb = s.combat; let r = ''; for (let k = 0; k < cb.n; k++) if (cb.slots[k] !== s.playerIdx && inParty(s, cb.slots[k])) r += cb.slots[k] + (orderOf(s, cb.slots[k]) || '') + ','; return r; };

// Est-ce au héros de répondre ? (combat_flow.myTurn)
stepBreath.open = (s) => { const cb = s.combat; return !!(cb && cb.br && cb.br.ph === 'read') && heroIn(s); };

// La réponse du héros. t : sa cible ; x : { act, path, to } pour un acte précis du moteur.
export function sfAnswer(app, k, t = -1, x = null) {
  const s = app.state; if (!stepBreath.open(s)) return false;
  const act = x && x.act ? x.act : !k || k === 'wait' ? null : ATT[k] ? (k === 'shove' ? { kind: 'shove', targetIdx: t } : { kind: 'attack', targetIdx: t, part: 0, sf: k }) : { kind: 'sf', sf: k, targetIdx: t };
  const ok = commit(s, answer(s, act, x && x.sp ? x : x && x.set ? { set: x.set } : x && x.path ? { path: x.path, to: x.to ?? -1 } : {})), W = state(app); if (ok) { W.pt = 0; W.press = 0; } return ok;
}

// L'appui facultatif : le bouton touché quand le coup va porter (ou quand celui d'en face arrive sur sa garde). Rend 2 parfait, 1 bon, 0 rien ; jamais puni.
export function sfPress(app) {
  const s = app.state, cb = s.combat, br = cb && cb.br, W = state(app), a = br && br.ph === 'play' && br.A[s.playerIdx]; if (!a || W.press || a.cut) return 0;
  const at = sfPress.beat(s); if (at < 0) return 0; const d = at - W.pt; if (d > 0.9) return 0; // bien trop tôt : l'essai ne compte pas
  W.press = 1; const p = d <= SFF.best ? 2 : d <= SFF.good ? 1 : 0; if (p) a.press = Math.max(a.press | 0, p);
  s.events.push({ t: 'sf_press', idx: s.playerIdx, p, tick: s.tick }); return p;
}
// Le prochain contact qui concerne le héros : son coup, ou celui qui vient sur sa défense. -1 : aucun.
sfPress.beat = (s) => {
  const br = s.combat && s.combat.br, me = s.playerIdx, a = br && br.ph === 'play' && br.A[me]; if (!a) return -1;
  if (ATT[a.k]) return a.st === 'blow' ? a.at : -1; if (!DEF[a.k]) return -1;
  let at = -1; for (const id in br.A) { const o = br.A[id]; if (+id !== me && o.t === me && o.st === 'blow' && ATT[o.k] && (at < 0 || o.at < at)) at = o.at; } return at;
};
sfPress.left = (app) => { const W = app.sfw, at = W ? sfPress.beat(app.state) : -1; return at < 0 || W.press ? -1 : Math.max(0, at - W.pt); }; // secondes avant le contact (l'anneau de sf_ui.js)

// Tout passer d'un toucher : la fin de ce souffle va plus vite.
export function sfSkip(app) { const W = state(app), br = app.state.combat && app.state.combat.br; if (!br || br.ph !== 'play' || W.skip || app.fast) return false; W.skip = 1; app.fast = true; return true; }

// Le monde ralentit pendant la lecture, repart d'un trait. Un ami sur l'île (online_host.js) : il garde son heure.
function pace(app, slow, rdt) { const k = app.bk ?? 1, to = slow ? SFF.slow : 1; app.bk = Math.abs(to - k) < 0.01 ? to : k + (to - k) * (1 - Math.exp(-(slow ? SFF.down : SFF.up) * rdt)); }
stepBreath.off = (app) => { app.bk = 1; const W = app.sfw; if (W && W.cb) { if (W.skip) app.fast = false; W.cb = null; W.skip = 0; } };

export function stepBreath(app, dt, F, settled = () => true, dropAim = () => 0) {
  const s = app.state, cb = s.combat, W = state(app), rdt = dt / ((app.tk || 1) * (app.bk || 1)), me = s.playerIdx;
  if (W.cb !== cb) { W.cb = cb; W.t = SFF.start; W.skip = 0; F.phase = 'sf'; F.cur = me; F.todo = F.queue = null; if (!cb.br || cb.br.ph === 'play') cb.br = { n: 0, ph: '', A: {}, rd: {} }; }
  const br = cb.br, ph = br.ph; pace(app, ph === 'read' && W.t <= 0 && stepBreath.open(s) && !(s.host && s.host.ids.size), rdt); W.t -= rdt;
  if (ph === 'read') {
    if (!heroIn(s)) { F.phase = 'sf'; F.todo = F.queue = null; if (W.t > -SFF.auto) return F; W.pt = 0; commit(s, null); return F; }
    F.phase = 'play'; F.cur = me; F.round = cb.round;
    if (F.todo) { const a = F.todo; F.todo = F.queue = null; dropAim(app); sfAnswer(app, '', a.targetIdx ?? -1, { act: a }); F.phase = 'sf'; return F; }
    if (F.queue) { const q = F.queue; F.queue = null; dropAim(app); sfAnswer(app, '', q.to, { act: q.then || null, path: q.path || [[q.x, q.y]], to: q.to }); F.phase = 'sf'; return F; }
    const o = ordersOf(s); if (o !== W.ord) { W.ord = o; for (const id in br.A) if (inParty(s, +id) && +id !== me) br.A[id] = Object.assign(br.A[id], { plan: null }, intend(s, +id)); } // un ordre donné pendant la lecture : le compagnon change de geste
    return F;
  }
  F.phase = 'sf';
  if (ph === 'play') {
    F.todo = F.queue = null; W.pt += dt; if (!W.done && advance(s, W.pt - SFF.late, (i) => settled(app, i))) { W.done = 1; W.t = SFF.end; } if (s.combat !== cb) return F;
    if (W.done && W.t <= 0) { W.done = 0; if (W.skip) { W.skip = 0; app.fast = false; } closeBreath(s); W.t = 0; } return F;
  }
  if (W.t > 0) return F; if (!(getNpc(s, me, T).bitFlags & 1) && !cb.n) return F;
  openBreath(s); W.t = SFF.arm; W.ord = ordersOf(s); W.done = 0; W.pt = 0; F.aim = F.aim >= 0 && getNpc(s, F.aim, T).bitFlags & 1 ? F.aim : -1; return F;
}
